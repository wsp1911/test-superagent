// 五子棋游戏逻辑：不依赖 DOM，浏览器（经典脚本）和 Node（require）都能用。
(function (global) {
  const SIZE = 15;
  const WIN_LENGTH = 5;
  const BLACK = 'black';
  const WHITE = 'white';

  const DIRECTIONS = [
    { x: 1, y: 0 }, // 横
    { x: 0, y: 1 }, // 竖
    { x: 1, y: 1 }, // 主对角线
    { x: 1, y: -1 }, // 副对角线
  ];

  const otherPlayer = (player) => (player === BLACK ? WHITE : BLACK);

  class GomokuGame {
    /**
     * @param {{ size?: number }} [options]
     */
    constructor({ size = SIZE } = {}) {
      if (!Number.isInteger(size) || size < WIN_LENGTH) {
        throw new RangeError(`棋盘尺寸必须是不小于 ${WIN_LENGTH} 的整数`);
      }
      this.size = size;
      this.reset();
    }

    reset() {
      this.board = Array.from({ length: this.size }, () =>
        Array.from({ length: this.size }, () => null),
      );
      this.currentPlayer = BLACK; // 黑棋先行
      this.status = 'playing'; // playing | won | draw
      this.winner = null;
      this.winningLine = [];
      this.moves = [];
    }

    inBounds(x, y) {
      return Number.isInteger(x) && Number.isInteger(y) &&
        x >= 0 && x < this.size && y >= 0 && y < this.size;
    }

    getCell(x, y) {
      return this.inBounds(x, y) ? this.board[y][x] : null;
    }

    /**
     * 在指定交叉点落子。
     * @param {number} x
     * @param {number} y
     * @returns {{ ok: true, type: 'move' | 'win' | 'draw', player: string, x: number, y: number, line?: Array<{ x: number, y: number }> } | { ok: false, reason: string }}
     */
    place(x, y) {
      if (this.status !== 'playing') return { ok: false, reason: 'finished' };
      if (!this.inBounds(x, y)) return { ok: false, reason: 'out-of-bounds' };
      if (this.board[y][x] !== null) return { ok: false, reason: 'occupied' };

      const player = this.currentPlayer;
      this.board[y][x] = player;
      this.moves.push({ x, y, player });

      const line = this.findWinningLine(x, y, player);
      if (line) {
        this.status = 'won';
        this.winner = player;
        this.winningLine = line;
        return { ok: true, type: 'win', player, x, y, line };
      }

      if (this.moves.length === this.size * this.size) {
        this.status = 'draw';
        return { ok: true, type: 'draw', player, x, y };
      }

      this.currentPlayer = otherPlayer(player);
      return { ok: true, type: 'move', player, x, y };
    }

    /**
     * 悔棋：撤销最近一手。空棋盘返回 null。
     * @returns {{ x: number, y: number, player: string } | null}
     */
    undo() {
      const move = this.moves.pop();
      if (!move) return null;

      this.board[move.y][move.x] = null;
      this.currentPlayer = move.player;
      this.status = 'playing';
      this.winner = null;
      this.winningLine = [];
      return move;
    }

    /**
     * 检查落子后是否形成五子连珠，并返回整条连线（从一端到另一端）。
     * @param {number} x
     * @param {number} y
     * @param {string} player
     * @returns {Array<{ x: number, y: number }> | null}
     */
    findWinningLine(x, y, player) {
      for (const { x: dx, y: dy } of DIRECTIONS) {
        const before = [];
        const after = [];

        for (const sign of [-1, 1]) {
          const target = sign === -1 ? before : after;
          let cx = x + dx * sign;
          let cy = y + dy * sign;
          while (this.inBounds(cx, cy) && this.board[cy][cx] === player) {
            target.push({ x: cx, y: cy });
            cx += dx * sign;
            cy += dy * sign;
          }
        }

        if (before.length + 1 + after.length >= WIN_LENGTH) {
          return [...before.reverse(), { x, y }, ...after];
        }
      }
      return null;
    }
  }

  const api = { SIZE, WIN_LENGTH, BLACK, WHITE, DIRECTIONS, GomokuGame };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (typeof window !== 'undefined') {
    window.GomokuGameApi = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
