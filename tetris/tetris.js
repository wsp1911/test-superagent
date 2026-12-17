// 俄罗斯方块游戏逻辑：不依赖 DOM，浏览器（经典脚本）和 Node（require）都能用。
(function (global) {
  const COLS = 10;
  const ROWS = 20;
  const TYPES = Object.freeze(['I', 'O', 'T', 'S', 'Z', 'J', 'L']);
  const LINE_SCORES = Object.freeze([0, 100, 300, 500, 800]);

  // 以出生朝向为基准的方块形状；其余 3 个朝向由 rotateCW 自动生成。
  const BASE_SHAPES = {
    I: [
      [0, 0, 0, 0],
      [1, 1, 1, 1],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ],
    O: [
      [1, 1],
      [1, 1],
    ],
    T: [
      [0, 1, 0],
      [1, 1, 1],
      [0, 0, 0],
    ],
    S: [
      [0, 1, 1],
      [1, 1, 0],
      [0, 0, 0],
    ],
    Z: [
      [1, 1, 0],
      [0, 1, 1],
      [0, 0, 0],
    ],
    J: [
      [1, 0, 0],
      [1, 1, 1],
      [0, 0, 0],
    ],
    L: [
      [0, 0, 1],
      [1, 1, 1],
      [0, 0, 0],
    ],
  };

  function rotateMatrixCW(matrix) {
    const size = matrix.length;
    return matrix.map((row, y) =>
      row.map((_, x) => (matrix[size - 1 - x][y] ? 1 : 0)),
    );
  }

  // SHAPES[type][rotation]：由 0 或类型字母组成的方阵
  const SHAPES = {};
  for (const type of TYPES) {
    const states = [];
    let current = BASE_SHAPES[type];
    for (let i = 0; i < 4; i += 1) {
      states.push(current.map((row) => row.map((cell) => (cell ? type : 0))));
      current = rotateMatrixCW(current);
    }
    SHAPES[type] = states;
  }

  // SRS 墙踢表，坐标为 [x, y]（y 向上为正）；使用时把 y 取反换成棋盘坐标。
  const JLSTZ_KICKS = {
    '0>1': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
    '1>0': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
    '1>2': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
    '2>1': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
    '2>3': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
    '3>2': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
    '3>0': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
    '0>3': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  };

  const I_KICKS = {
    '0>1': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
    '1>0': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
    '1>2': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
    '2>1': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
    '2>3': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
    '3>2': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
    '3>0': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
    '0>3': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
  };

  class TetrisGame {
    /**
     * @param {{ cols?: number, rows?: number, rng?: () => number }} [options]
     */
    constructor({ cols = COLS, rows = ROWS, rng = Math.random } = {}) {
      if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols < 4 || rows < 4) {
        throw new RangeError('棋盘尺寸必须是至少 4x4 的整数');
      }
      if (typeof rng !== 'function') throw new TypeError('rng 必须是函数');

      this.cols = cols;
      this.rows = rows;
      this.rng = rng;
      this.reset();
    }

    reset() {
      this.board = Array.from({ length: this.rows }, () => Array(this.cols).fill(null));
      this.queue = [];
      this.holdType = null;
      this.canHold = true;
      this.score = 0;
      this.lines = 0;
      this.status = 'ready'; // ready | running | paused | over
      this.active = null;
      this.fillQueue(5);
      this.spawnNext();
    }

    /** 当前等级：每消除 10 行升 1 级。 */
    get level() {
      return 1 + Math.floor(this.lines / 10);
    }

    /** 每自动下落一格所需的毫秒数，等级越高越快，最快 100ms。 */
    get dropMs() {
      return Math.max(100, 800 - (this.level - 1) * 70);
    }

    /** 洗出一个 7-bag（7 种方块各出现一次）。 */
    makeBag() {
      const bag = TYPES.slice();
      for (let i = bag.length - 1; i > 0; i -= 1) {
        const j = Math.min(i, Math.floor(this.rng() * (i + 1)));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
      return bag;
    }

    fillQueue(min = 5) {
      while (this.queue.length < min) {
        this.queue.push(...this.makeBag());
      }
    }

    /** 棋盘坐标 (x, y) 为方阵左上角；允许方阵在顶部以上。 */
    collides(matrix, x, y) {
      for (let row = 0; row < matrix.length; row += 1) {
        for (let col = 0; col < matrix[row].length; col += 1) {
          if (!matrix[row][col]) continue;
          const bx = x + col;
          const by = y + row;
          if (bx < 0 || bx >= this.cols || by >= this.rows) return true;
          if (by >= 0 && this.board[by][bx]) return true;
        }
      }
      return false;
    }

    spawnPiece(type) {
      const matrix = SHAPES[type][0];
      this.active = {
        type,
        rotation: 0,
        matrix,
        x: Math.floor((this.cols - matrix.length) / 2),
        y: 0,
      };
      if (this.collides(matrix, this.active.x, 0)) {
        this.status = 'over';
        return false;
      }
      return true;
    }

    spawnNext() {
      this.fillQueue(1);
      const type = this.queue.shift();
      this.fillQueue(5);
      this.active = null;
      this.canHold = true;
      return this.spawnPiece(type);
    }

    canMoveDown() {
      if (!this.active) return false;
      return !this.collides(this.active.matrix, this.active.x, this.active.y + 1);
    }

    start() {
      if (this.status !== 'ready') return false;
      this.status = 'running';
      return true;
    }

    togglePause() {
      if (this.status === 'running') {
        this.status = 'paused';
        return true;
      }
      if (this.status === 'paused') {
        this.status = 'running';
        return true;
      }
      return false;
    }

    move(dx) {
      if (this.status !== 'running' || !this.active) return false;
      if (this.collides(this.active.matrix, this.active.x + dx, this.active.y)) return false;
      this.active.x += dx;
      return true;
    }

    moveLeft() {
      return this.move(-1);
    }

    moveRight() {
      return this.move(1);
    }

    /**
     * 顺时针（direction=1）或逆时针（direction=-1）旋转，带 SRS 墙踢。
     * @returns {boolean} 是否旋转成功
     */
    rotate(direction = 1) {
      const piece = this.active;
      if (this.status !== 'running' || !piece) return false;
      if (piece.type === 'O') return false; // 方形旋转后形状不变

      const from = piece.rotation;
      const to = (from + (direction < 0 ? 3 : 1)) % 4;
      const matrix = SHAPES[piece.type][to];
      const table = piece.type === 'I' ? I_KICKS : JLSTZ_KICKS;
      const offsets = table[`${from}>${to}`] || [[0, 0]];

      for (const [dx, dy] of offsets) {
        const nx = piece.x + dx;
        const ny = piece.y - dy;
        if (this.collides(matrix, nx, ny)) continue;
        piece.rotation = to;
        piece.matrix = matrix;
        piece.x = nx;
        piece.y = ny;
        return true;
      }
      return false;
    }

    rotateCW() {
      return this.rotate(1);
    }

    rotateCCW() {
      return this.rotate(-1);
    }

    /** 重力下落一格；到底则锁定。 */
    tick() {
      if (this.status !== 'running' || !this.active) return { type: 'idle' };
      if (this.canMoveDown()) {
        this.active.y += 1;
        return { type: 'move' };
      }
      return this.lockPiece();
    }

    /** 软降：向下移动一格并加 1 分；到底则锁定。 */
    softDrop() {
      if (this.status !== 'running' || !this.active) return { type: 'idle' };
      if (this.canMoveDown()) {
        this.active.y += 1;
        this.score += 1;
        return { type: 'move', score: this.score };
      }
      return this.lockPiece();
    }

    /** 硬降：直接落到底并锁定，每格 2 分。 */
    hardDrop() {
      if (this.status !== 'running' || !this.active) return { type: 'idle' };
      let distance = 0;
      while (this.canMoveDown()) {
        this.active.y += 1;
        distance += 1;
      }
      this.score += distance * 2;
      const result = this.lockPiece();
      result.distance = distance;
      return result;
    }

    /** 把当前方块写进棋盘、消行计分，然后生成下一块。 */
    lockPiece() {
      const piece = this.active;
      if (!piece) return { type: 'idle' };

      let aboveTop = false;
      for (let row = 0; row < piece.matrix.length; row += 1) {
        for (let col = 0; col < piece.matrix[row].length; col += 1) {
          const cell = piece.matrix[row][col];
          if (!cell) continue;
          const bx = piece.x + col;
          const by = piece.y + row;
          if (by < 0) {
            aboveTop = true;
            continue;
          }
          if (bx < 0 || bx >= this.cols || by >= this.rows) continue;
          this.board[by][bx] = cell;
        }
      }

      const cleared = this.clearLines();
      if (cleared > 0) {
        const points = LINE_SCORES[Math.min(cleared, 4)] || 0;
        this.score += points * this.level;
        this.lines += cleared;
      }

      this.active = null;

      if (aboveTop) {
        this.status = 'over';
        return {
          type: 'lock',
          cleared,
          lines: this.lines,
          score: this.score,
          level: this.level,
          over: true,
        };
      }

      this.spawnNext();
      return {
        type: 'lock',
        cleared,
        lines: this.lines,
        score: this.score,
        level: this.level,
        over: this.status === 'over',
      };
    }

    /** 删除填满的行并在顶部补空行，返回消除的行数。 */
    clearLines() {
      const remaining = this.board.filter((row) => row.some((cell) => cell === null));
      const cleared = this.rows - remaining.length;
      if (cleared === 0) return 0;
      while (remaining.length < this.rows) {
        remaining.unshift(Array(this.cols).fill(null));
      }
      this.board = remaining;
      return cleared;
    }

    /** 当前方块硬降后会落在的最上面的 y 坐标（不修改状态）。 */
    ghostY() {
      if (!this.active) return 0;
      let y = this.active.y;
      while (!this.collides(this.active.matrix, this.active.x, y + 1)) y += 1;
      return y;
    }

    /** 暂存当前方块或与暂存的方块交换；每块只能暂存一次。 */
    hold() {
      if (this.status !== 'running' || !this.active || !this.canHold) return false;

      const current = this.active.type;
      if (this.holdType === null) {
        this.holdType = current;
        this.active = null;
        this.spawnNext();
      } else {
        const swapped = this.holdType;
        this.holdType = current;
        this.active = null;
        this.spawnPiece(swapped);
      }
      this.canHold = false;
      return true;
    }
  }

  const api = { COLS, ROWS, TYPES, SHAPES, LINE_SCORES, TetrisGame };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (typeof window !== 'undefined') {
    window.TetrisGameApi = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
