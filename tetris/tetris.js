// 俄罗斯方块游戏逻辑：不依赖 DOM，浏览器（经典脚本）和 Node（require）都能用。
(function (global) {
  const COLS = 10;
  const ROWS = 20;

  const SHAPES = Object.freeze({
    I: Object.freeze([
      Object.freeze([0, 0, 0, 0]),
      Object.freeze([1, 1, 1, 1]),
      Object.freeze([0, 0, 0, 0]),
      Object.freeze([0, 0, 0, 0]),
    ]),
    O: Object.freeze([
      Object.freeze([1, 1]),
      Object.freeze([1, 1]),
    ]),
    T: Object.freeze([
      Object.freeze([0, 1, 0]),
      Object.freeze([1, 1, 1]),
      Object.freeze([0, 0, 0]),
    ]),
    S: Object.freeze([
      Object.freeze([0, 1, 1]),
      Object.freeze([1, 1, 0]),
      Object.freeze([0, 0, 0]),
    ]),
    Z: Object.freeze([
      Object.freeze([1, 1, 0]),
      Object.freeze([0, 1, 1]),
      Object.freeze([0, 0, 0]),
    ]),
    J: Object.freeze([
      Object.freeze([1, 0, 0]),
      Object.freeze([1, 1, 1]),
      Object.freeze([0, 0, 0]),
    ]),
    L: Object.freeze([
      Object.freeze([0, 0, 1]),
      Object.freeze([1, 1, 1]),
      Object.freeze([0, 0, 0]),
    ]),
  });

  const COLORS = Object.freeze({
    I: '#22d3ee',
    O: '#facc15',
    T: '#c084fc',
    S: '#4ade80',
    Z: '#f87171',
    J: '#60a5fa',
    L: '#fb923c',
  });

  const TYPES = Object.freeze(Object.keys(SHAPES));
  const LINE_POINTS = [0, 100, 300, 500, 800];

  /** 将方阵顺时针（1）或逆时针（-1）旋转。 */
  function rotateMatrix(matrix, direction = 1) {
    const size = matrix.length;
    if (direction < 0) {
      return Array.from({ length: size }, (_, y) =>
        Array.from({ length: size }, (_, x) => matrix[x][size - 1 - y]),
      );
    }
    return Array.from({ length: size }, (_, y) =>
      Array.from({ length: size }, (_, x) => matrix[size - 1 - x][y]),
    );
  }

  class TetrisGame {
    /**
     * @param {{ cols?: number, rows?: number, rng?: () => number }} [options]
     */
    constructor({ cols = COLS, rows = ROWS, rng = Math.random } = {}) {
      if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols < 4 || rows < 4) {
        throw new RangeError('棋盘尺寸必须是至少 4x4 的整数');
      }
      if (typeof rng !== 'function') {
        throw new TypeError('rng 必须是函数');
      }
      this.cols = cols;
      this.rows = rows;
      this.rng = rng;
      this.reset();
    }

    reset() {
      this.board = Array.from({ length: this.rows }, () => Array(this.cols).fill(null));
      this.bag = [];
      this.score = 0;
      this.lines = 0;
      this.level = 1;
      this.status = 'ready'; // ready | running | paused | over
      this.current = null;
      this.nextType = this.drawType();
      this.spawnPiece(this.drawType());
    }

    /** 每下落一格的间隔（毫秒），等级越高越快。 */
    get tickMs() {
      return Math.max(100, 800 - (this.level - 1) * 70);
    }

    /** 7-bag 随机：每七个方块中每种类型各出现一次。 */
    drawType() {
      if (this.bag.length === 0) {
        this.bag = [...TYPES];
        for (let i = this.bag.length - 1; i > 0; i -= 1) {
          const j = Math.max(0, Math.min(i, Math.floor(this.rng() * (i + 1))));
          [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
        }
      }
      return this.bag.pop();
    }

    createPiece(type) {
      const matrix = SHAPES[type].map((row) => row.slice());
      const x = Math.floor((this.cols - matrix[0].length) / 2);
      return { type, matrix, x, y: 0 };
    }

    spawnPiece(type) {
      const piece = this.createPiece(type);
      if (this.collides(piece.matrix, piece.x, piece.y)) {
        this.current = null;
        this.status = 'over';
        return false;
      }
      this.current = piece;
      return true;
    }

    /** 开始游戏。只有准备状态有效。 */
    start() {
      if (this.status !== 'ready') return false;
      this.status = 'running';
      return true;
    }

    /** 在运行和暂停之间切换。开始前或结束后无效。 */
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

    /** 判断方块在指定位置是否越界或与已落下的方块重叠。 */
    collides(matrix, x, y) {
      for (let row = 0; row < matrix.length; row += 1) {
        for (let col = 0; col < matrix[row].length; col += 1) {
          if (!matrix[row][col]) continue;
          const bx = x + col;
          const by = y + row;
          if (bx < 0 || bx >= this.cols || by >= this.rows) return true;
          if (by >= 0 && this.board[by][bx] !== null) return true;
        }
      }
      return false;
    }

    /** 左右移动一格。 */
    move(dx) {
      if (this.status !== 'running' || !this.current) return false;
      if (dx !== -1 && dx !== 1) return false;
      if (this.collides(this.current.matrix, this.current.x + dx, this.current.y)) return false;
      this.current.x += dx;
      return true;
    }

    /** 旋转方块，撞墙或贴边时尝试简单的水平/向上踢墙。 */
    rotate(direction = 1) {
      if (this.status !== 'running' || !this.current) return false;
      if (direction !== 1 && direction !== -1) return false;

      const rotated = rotateMatrix(this.current.matrix, direction);
      const kicks = [
        [0, 0],
        [-1, 0],
        [1, 0],
        [-2, 0],
        [2, 0],
        [0, -1],
      ];

      for (const [dx, dy] of kicks) {
        const x = this.current.x + dx;
        const y = this.current.y + dy;
        if (!this.collides(rotated, x, y)) {
          this.current.matrix = rotated;
          this.current.x = x;
          this.current.y = y;
          return true;
        }
      }
      return false;
    }

    /** 重力下落一格，触底则锁定并生成下一个方块。 */
    step() {
      if (this.status !== 'running' || !this.current) return { type: 'idle' };
      if (!this.collides(this.current.matrix, this.current.x, this.current.y + 1)) {
        this.current.y += 1;
        return { type: 'move' };
      }
      return this.lockPiece();
    }

    /** 手动加速下落：每下落一格加 1 分，触底立即锁定。 */
    softDrop() {
      if (this.status !== 'running' || !this.current) return { type: 'idle' };
      if (!this.collides(this.current.matrix, this.current.x, this.current.y + 1)) {
        this.current.y += 1;
        this.score += 1;
        return { type: 'move', score: this.score };
      }
      return this.lockPiece();
    }

    /** 直接落到底：每下降一格加 2 分，然后锁定。 */
    hardDrop() {
      if (this.status !== 'running' || !this.current) return { type: 'idle' };
      let dropped = 0;
      while (!this.collides(this.current.matrix, this.current.x, this.current.y + 1)) {
        this.current.y += 1;
        dropped += 1;
      }
      this.score += dropped * 2;
      return { ...this.lockPiece(), dropped };
    }

    /** 把当前方块写入棋盘，清除满行并生成下一个方块。 */
    lockPiece() {
      if (!this.current) return { type: 'idle' };
      const { type, matrix, x, y } = this.current;

      for (let row = 0; row < matrix.length; row += 1) {
        for (let col = 0; col < matrix[row].length; col += 1) {
          if (!matrix[row][col]) continue;
          const by = y + row;
          const bx = x + col;
          if (by < 0) {
            this.current = null;
            this.status = 'over';
            return { type: 'over', reason: 'top', linesCleared: 0, score: this.score };
          }
          this.board[by][bx] = type;
        }
      }

      const remaining = this.board.filter((row) => row.some((cell) => cell === null));
      const linesCleared = this.rows - remaining.length;

      if (linesCleared > 0) {
        const points = LINE_POINTS[linesCleared] ?? 0;
        this.score += points * this.level;
        this.lines += linesCleared;
        this.level = Math.floor(this.lines / 10) + 1;
        while (remaining.length < this.rows) {
          remaining.unshift(Array(this.cols).fill(null));
        }
        this.board = remaining;
      }

      const next = this.nextType;
      const spawned = this.spawnPiece(next);
      if (spawned) {
        this.nextType = this.drawType();
        return {
          type: linesCleared > 0 ? 'clear' : 'lock',
          linesCleared,
          score: this.score,
        };
      }
      return {
        type: 'over',
        reason: 'spawn',
        linesCleared,
        score: this.score,
      };
    }

    /** 当前方块落到底时的纵坐标，用于绘制落点提示。 */
    getGhostY() {
      if (!this.current) return null;
      let y = this.current.y;
      while (!this.collides(this.current.matrix, this.current.x, y + 1)) y += 1;
      return y;
    }
  }

  const api = { COLS, ROWS, TYPES, COLORS, SHAPES, TetrisGame, rotateMatrix };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (typeof window !== 'undefined') {
    window.TetrisGameApi = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
