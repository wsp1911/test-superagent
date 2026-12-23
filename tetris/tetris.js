// 俄罗斯方块游戏逻辑：不依赖 DOM，浏览器（经典脚本）和 Node（require）都能用。
(function (global) {
  const COLS = 10;
  const ROWS = 20;
  const TYPES = Object.freeze(['I', 'J', 'L', 'O', 'S', 'T', 'Z']);

  const COLORS = Object.freeze({
    I: '#22d3ee',
    J: '#60a5fa',
    L: '#fb923c',
    O: '#facc15',
    S: '#4ade80',
    T: '#c084fc',
    Z: '#f87171',
  });

  // 每个方块 4 个朝向，用固定大小的矩阵表示，便于整体旋转和踢墙。
  const SHAPES = Object.freeze({
    I: Object.freeze([
      Object.freeze(['IIII', '....', '....', '....']),
      Object.freeze(['..I.', '..I.', '..I.', '..I.']),
      Object.freeze(['....', '....', 'IIII', '....']),
      Object.freeze(['.I..', '.I..', '.I..', '.I..']),
    ]),
    J: Object.freeze([
      Object.freeze(['J..', 'JJJ', '...']),
      Object.freeze(['.JJ', '.J.', '.J.']),
      Object.freeze(['...', 'JJJ', '..J']),
      Object.freeze(['.J.', '.J.', 'JJ.']),
    ]),
    L: Object.freeze([
      Object.freeze(['..L', 'LLL', '...']),
      Object.freeze(['.L.', '.L.', '.LL']),
      Object.freeze(['...', 'LLL', 'L..']),
      Object.freeze(['LL.', '.L.', '.L.']),
    ]),
    O: Object.freeze([
      Object.freeze(['OO', 'OO']),
      Object.freeze(['OO', 'OO']),
      Object.freeze(['OO', 'OO']),
      Object.freeze(['OO', 'OO']),
    ]),
    S: Object.freeze([
      Object.freeze(['.SS', 'SS.', '...']),
      Object.freeze(['.S.', '.SS', '..S']),
      Object.freeze(['...', '.SS', 'SS.']),
      Object.freeze(['S..', 'SS.', '.S.']),
    ]),
    T: Object.freeze([
      Object.freeze(['.T.', 'TTT', '...']),
      Object.freeze(['.T.', '.TT', '.T.']),
      Object.freeze(['...', 'TTT', '.T.']),
      Object.freeze(['.T.', 'TT.', '.T.']),
    ]),
    Z: Object.freeze([
      Object.freeze(['ZZ.', '.ZZ', '...']),
      Object.freeze(['..Z', '.ZZ', '.Z.']),
      Object.freeze(['...', 'ZZ.', '.ZZ']),
      Object.freeze(['.Z.', 'ZZ.', 'Z..']),
    ]),
  });

  const LINE_SCORES = Object.freeze([0, 100, 300, 500, 800]);
  const ROTATION_KICKS = Object.freeze([
    Object.freeze([0, 0]),
    Object.freeze([-1, 0]),
    Object.freeze([1, 0]),
    Object.freeze([-2, 0]),
    Object.freeze([2, 0]),
    Object.freeze([0, -1]),
    Object.freeze([-1, -1]),
    Object.freeze([1, -1]),
  ]);

  const createBoard = (cols, rows) =>
    Array.from({ length: rows }, () => Array(cols).fill(null));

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
      this.board = createBoard(this.cols, this.rows);
      this.score = 0;
      this.lines = 0;
      this.level = 1;
      this.status = 'ready'; // ready | running | paused | over
      this.bag = [];
      this.nextType = this.drawFromBag();
      this.active = null;
      this.spawnPiece();
    }

    /** 开始游戏。只有准备状态可以开始。 */
    start() {
      if (this.status !== 'ready') return false;
      this.status = 'running';
      return true;
    }

    /** 在运行和暂停之间切换。游戏开始前或结束后无效。 */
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

    /** 从七袋中取出下一个方块类型，保证每七个方块包含全部七种。 */
    drawFromBag() {
      if (this.bag.length === 0) {
        const bag = [...TYPES];
        for (let i = bag.length - 1; i > 0; i -= 1) {
          const j = Math.min(i, Math.floor(this.rng() * (i + 1)));
          [bag[i], bag[j]] = [bag[j], bag[i]];
        }
        this.bag = bag;
      }
      return this.bag.pop();
    }

    /** 当前方块每个格子的绝对坐标。 */
    getCells(piece = this.active) {
      if (!piece) return [];
      const states = SHAPES[piece.type];
      const matrix = states[((piece.rotation % states.length) + states.length) % states.length];
      const cells = [];
      for (let y = 0; y < matrix.length; y += 1) {
        for (let x = 0; x < matrix[y].length; x += 1) {
          if (matrix[y][x] !== '.') {
            cells.push({ x: piece.x + x, y: piece.y + y, type: piece.type });
          }
        }
      }
      return cells;
    }

    /** 判断某个方块位置是否越界或与已固定的方块重叠。 */
    collides(piece = this.active) {
      if (!piece) return true;
      return this.getCells(piece).some(({ x, y }) => {
        if (x < 0 || x >= this.cols || y >= this.rows) return true;
        return y >= 0 && this.board[y][x] !== null;
      });
    }

    /** 在顶部生成下一个方块；如果出生点被占满则游戏结束。 */
    spawnPiece() {
      const type = this.nextType;
      const size = SHAPES[type][0].length;
      this.active = {
        type,
        rotation: 0,
        x: Math.floor((this.cols - size) / 2),
        y: 0,
      };
      this.nextType = this.drawFromBag();
      if (this.collides(this.active)) {
        this.status = 'over';
        return false;
      }
      return true;
    }

    /** 左右移动一格。 */
    move(dx) {
      if (this.status !== 'running' || !dx) return false;
      const moved = { ...this.active, x: this.active.x + dx };
      if (this.collides(moved)) return false;
      this.active = moved;
      return true;
    }

    /** 旋转方块。direction 为 1 时顺时针，为 -1 时逆时针。 */
    rotate(direction = 1) {
      if (this.status !== 'running' || !this.active) return false;
      const states = SHAPES[this.active.type];
      const step = direction < 0 ? -1 : 1;
      const rotation = (this.active.rotation + step + states.length) % states.length;

      for (const [dx, dy] of ROTATION_KICKS) {
        const candidate = {
          ...this.active,
          rotation,
          x: this.active.x + dx,
          y: this.active.y + dy,
        };
        if (!this.collides(candidate)) {
          this.active = candidate;
          return true;
        }
      }
      return false;
    }

    /** 当前方块落下后落点的 y 坐标，用于绘制落点提示。 */
    ghostY() {
      if (!this.active) return 0;
      let y = this.active.y;
      while (!this.collides({ ...this.active, y: y + 1 })) {
        y += 1;
      }
      return y;
    }

    /** 落点提示的格子坐标。 */
    ghostCells() {
      if (!this.active) return [];
      return this.getCells({ ...this.active, y: this.ghostY() });
    }

    /** 自然下落一格；无法下落时锁定并生成下一个方块。 */
    tick() {
      if (this.status !== 'running') return { type: 'idle' };
      const moved = { ...this.active, y: this.active.y + 1 };
      if (!this.collides(moved)) {
        this.active = moved;
        return { type: 'move' };
      }
      return this.lockPiece();
    }

    /** 手动加速下落一格，每下落一格加 1 分；到底后锁定。 */
    softDrop() {
      if (this.status !== 'running') return { type: 'idle' };
      const moved = { ...this.active, y: this.active.y + 1 };
      if (!this.collides(moved)) {
        this.active = moved;
        this.score += 1;
        return { type: 'move', score: this.score };
      }
      return this.lockPiece();
    }

    /** 直接落到底并锁定，每下落一格加 2 分。 */
    hardDrop() {
      if (this.status !== 'running') return { type: 'idle' };
      let dropped = 0;
      while (!this.collides({ ...this.active, y: this.active.y + 1 })) {
        this.active = { ...this.active, y: this.active.y + 1 };
        dropped += 1;
      }
      this.score += dropped * 2;
      const result = this.lockPiece();
      return { ...result, dropped };
    }

    /** 固定当前方块、消行计分并生成下一个方块。 */
    lockPiece() {
      const piece = this.active;
      for (const cell of this.getCells(piece)) {
        if (cell.y >= 0) this.board[cell.y][cell.x] = cell.type;
      }

      const cleared = this.clearLines();
      if (cleared > 0) {
        this.score += LINE_SCORES[cleared] * this.level;
        this.lines += cleared;
        this.level = Math.floor(this.lines / 10) + 1;
      }

      this.spawnPiece();
      return {
        type: cleared > 0 ? 'clear' : 'lock',
        cleared,
        score: this.score,
        lines: this.lines,
        level: this.level,
        gameOver: this.status === 'over',
      };
    }

    /** 删除填满的行并在顶部补空行。 */
    clearLines() {
      const kept = this.board.filter((row) => row.some((cell) => cell === null));
      const cleared = this.rows - kept.length;
      while (kept.length < this.rows) {
        kept.unshift(Array(this.cols).fill(null));
      }
      this.board = kept;
      return cleared;
    }

    /** 自动下落间隔（毫秒），等级越高越快，最快 100ms。 */
    get dropIntervalMs() {
      return Math.max(100, 800 - (this.level - 1) * 70);
    }
  }

  const api = { COLS, ROWS, TYPES, COLORS, SHAPES, TetrisGame };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (typeof window !== 'undefined') {
    window.TetrisGameApi = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
