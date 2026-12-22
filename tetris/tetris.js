// 俄罗斯方块游戏逻辑：不依赖 DOM，浏览器（经典脚本）和 Node（require）都能用。
(function (global) {
  const COLS = 10;
  const ROWS = 20;

  const SHAPES = Object.freeze({
    I: Object.freeze([[1, 1, 1, 1]]),
    O: Object.freeze([
      [1, 1],
      [1, 1],
    ]),
    T: Object.freeze([
      [0, 1, 0],
      [1, 1, 1],
    ]),
    S: Object.freeze([
      [0, 1, 1],
      [1, 1, 0],
    ]),
    Z: Object.freeze([
      [1, 1, 0],
      [0, 1, 1],
    ]),
    J: Object.freeze([
      [1, 0, 0],
      [1, 1, 1],
    ]),
    L: Object.freeze([
      [0, 0, 1],
      [1, 1, 1],
    ]),
  });

  const TYPES = Object.freeze(Object.keys(SHAPES));

  const COLORS = Object.freeze({
    I: '#38bdf8',
    O: '#facc15',
    T: '#c084fc',
    S: '#4ade80',
    Z: '#f87171',
    J: '#60a5fa',
    L: '#fb923c',
  });

  const LINE_SCORES = [0, 100, 300, 500, 800];
  const WALL_KICKS = [0, -1, 1, -2, 2, -3, 3];

  function rotateClockwise(matrix) {
    return matrix[0].map((_, col) => matrix.map((row) => row[col]).reverse());
  }

  class TetrisGame {
    /**
     * @param {{ cols?: number, rows?: number, rng?: () => number }} [options]
     */
    constructor({ cols = COLS, rows = ROWS, rng = Math.random } = {}) {
      if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols < 4 || rows < 4) {
        throw new RangeError('棋盘尺寸必须是至少 4x4 的整数');
      }
      this.cols = cols;
      this.rows = rows;
      this.rng = rng;
      this.reset();
    }

    reset() {
      this.board = Array.from({ length: this.rows }, () => Array(this.cols).fill(null));
      this.score = 0;
      this.lines = 0;
      this.status = 'ready'; // ready | running | paused | over
      this.piece = null;
      this.spawnPiece();
    }

    /** 每下落一格的间隔（毫秒），消行越多下落越快。 */
    get tickMs() {
      return Math.max(100, 700 - Math.floor(this.lines / 5) * 60);
    }

    /** 生成下一块方块。若出生位置被占用则游戏结束。 */
    spawnPiece(type = TYPES[Math.min(TYPES.length - 1, Math.floor(this.rng() * TYPES.length))]) {
      const matrix = SHAPES[type].map((row) => row.slice());
      const x = Math.floor((this.cols - matrix[0].length) / 2);
      this.piece = { type, matrix, x, y: 0 };
      if (!this.isValid(x, 0, matrix)) {
        this.status = 'over';
        return false;
      }
      return true;
    }

    /** 检查方块矩阵放在指定位置是否合法。 */
    isValid(x, y, matrix = this.piece.matrix) {
      for (let row = 0; row < matrix.length; row += 1) {
        for (let col = 0; col < matrix[row].length; col += 1) {
          if (!matrix[row][col]) continue;
          const bx = x + col;
          const by = y + row;
          if (bx < 0 || bx >= this.cols || by < 0 || by >= this.rows) return false;
          if (this.board[by][bx] !== null) return false;
        }
      }
      return true;
    }

    /** 左移或右移当前方块。 */
    move(dx) {
      if (!this.canAct()) return false;
      if (this.status === 'ready') this.status = 'running';
      if (!this.isValid(this.piece.x + dx, this.piece.y)) return false;
      this.piece.x += dx;
      return true;
    }

    /** 顺时针旋转当前方块，必要时做简单踢墙。 */
    rotate() {
      if (!this.canAct()) return false;
      if (this.status === 'ready') this.status = 'running';

      const rotated = rotateClockwise(this.piece.matrix);
      for (const offset of WALL_KICKS) {
        if (this.isValid(this.piece.x + offset, this.piece.y, rotated)) {
          this.piece.matrix = rotated;
          this.piece.x += offset;
          return true;
        }
      }
      return false;
    }

    /** 加速下落一格；落地时立即锁定并生成新方块。 */
    softDrop() {
      if (!this.canAct()) return { type: 'idle' };
      if (this.status === 'ready') this.status = 'running';
      return this.step();
    }

    /** 自动下落一格；不能继续下落时锁定当前方块。 */
    step() {
      if (this.status !== 'running') return { type: 'idle' };

      if (this.isValid(this.piece.x, this.piece.y + 1)) {
        this.piece.y += 1;
        return { type: 'move' };
      }

      this.lockPiece();
      const cleared = this.clearLines();
      const spawned = this.spawnPiece();
      if (!spawned) {
        return { type: 'over', cleared, score: this.score };
      }
      return { type: 'lock', cleared, score: this.score };
    }

    /** 把当前方块写入棋盘。 */
    lockPiece() {
      const { matrix, x, y, type } = this.piece;
      for (let row = 0; row < matrix.length; row += 1) {
        for (let col = 0; col < matrix[row].length; col += 1) {
          if (matrix[row][col]) this.board[y + row][x + col] = type;
        }
      }
    }

    /** 消除已填满的行并计分，返回消除的行数。 */
    clearLines() {
      const remaining = this.board.filter((row) => row.some((cell) => cell === null));
      const cleared = this.rows - remaining.length;
      if (cleared === 0) return 0;

      this.board = [
        ...Array.from({ length: cleared }, () => Array(this.cols).fill(null)),
        ...remaining,
      ];
      this.lines += cleared;
      this.score += LINE_SCORES[Math.min(cleared, LINE_SCORES.length - 1)];
      return cleared;
    }

    canAct() {
      return this.status === 'ready' || this.status === 'running';
    }

    /** 暂停或恢复游戏。 */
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
  }

  const api = { COLS, ROWS, SHAPES, TYPES, COLORS, TetrisGame };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (typeof window !== 'undefined') {
    window.TetrisGameApi = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
