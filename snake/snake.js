// 贪吃蛇游戏逻辑：不依赖 DOM，浏览器（经典脚本）和 Node（require）都能用。
(function (global) {
  const COLS = 20;
  const ROWS = 20;

  const DIRECTIONS = Object.freeze({
    up: Object.freeze({ x: 0, y: -1 }),
    down: Object.freeze({ x: 0, y: 1 }),
    left: Object.freeze({ x: -1, y: 0 }),
    right: Object.freeze({ x: 1, y: 0 }),
  });

  const OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' };
  const sameCell = (a, b) => a.x === b.x && a.y === b.y;

  class SnakeGame {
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
      const cx = Math.floor(this.cols / 2);
      const cy = Math.floor(this.rows / 2);
      // 头在前：头部在棋盘中央，身体向左延伸，初始朝右。
      this.snake = [
        { x: cx, y: cy },
        { x: cx - 1, y: cy },
        { x: cx - 2, y: cy },
      ];
      this.direction = 'right';
      this.pendingDirections = [];
      this.score = 0;
      this.status = 'ready'; // ready | running | paused | over | won
      this.food = this.spawnFood();
    }

    /** 每走一步的间隔（毫秒），分数越高走得越快。 */
    get tickMs() {
      return Math.max(70, 150 - this.score * 5);
    }

    /**
     * 尝试转向。连续按下的方向会依次排队，反向或同向会被忽略。
     * @param {keyof typeof DIRECTIONS} name
     * @returns {boolean} 是否接受这次转向
     */
    turn(name) {
      if (!(name in DIRECTIONS)) return false;
      if (this.status === 'over' || this.status === 'won') return false;

      const last = this.pendingDirections.length
        ? this.pendingDirections[this.pendingDirections.length - 1]
        : this.direction;
      if (name === last || name === OPPOSITE[last]) return false;

      this.pendingDirections.push(name);
      if (this.status === 'ready') this.status = 'running';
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

    /**
     * 前进一步。
     * @returns {{type: 'idle' | 'move' | 'eat' | 'over' | 'won', score?: number, reason?: string}}
     */
    step() {
      if (this.status !== 'running') return { type: 'idle' };

      if (this.pendingDirections.length) {
        this.direction = this.pendingDirections.shift();
      }

      const delta = DIRECTIONS[this.direction];
      const head = this.snake[0];
      const next = { x: head.x + delta.x, y: head.y + delta.y };

      if (next.x < 0 || next.x >= this.cols || next.y < 0 || next.y >= this.rows) {
        this.status = 'over';
        return { type: 'over', reason: 'wall' };
      }

      const willEat = this.food !== null && sameCell(next, this.food);
      // 不吃食物时尾巴会移走，所以尾巴所在格可以进入。
      const body = willEat ? this.snake : this.snake.slice(0, -1);
      if (body.some((segment) => sameCell(segment, next))) {
        this.status = 'over';
        return { type: 'over', reason: 'self' };
      }

      this.snake.unshift(next);

      if (willEat) {
        this.score += 1;
        this.food = this.spawnFood();
        if (this.food === null) {
          this.status = 'won';
          return { type: 'won' };
        }
        return { type: 'eat', score: this.score };
      }

      this.snake.pop();
      return { type: 'move' };
    }

    /** 在空白格中随机生成食物；棋盘填满时返回 null。 */
    spawnFood() {
      const occupied = new Set(this.snake.map(({ x, y }) => `${x},${y}`));
      const free = [];
      for (let y = 0; y < this.rows; y += 1) {
        for (let x = 0; x < this.cols; x += 1) {
          if (!occupied.has(`${x},${y}`)) free.push({ x, y });
        }
      }
      if (free.length === 0) return null;
      const index = Math.min(free.length - 1, Math.floor(this.rng() * free.length));
      return free[index];
    }
  }

  const api = { COLS, ROWS, DIRECTIONS, SnakeGame };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (typeof window !== 'undefined') {
    window.SnakeGameApi = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
