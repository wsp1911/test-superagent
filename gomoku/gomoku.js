// 五子棋游戏逻辑：不依赖 DOM，浏览器（经典脚本）和 Node（require）都能用。
(function (global) {
  const BOARD_SIZE = 15;
  const WIN_LENGTH = 5;
  const EMPTY = 0;
  const BLACK = 1;
  const WHITE = 2;

  const DIRECTIONS = Object.freeze([
    Object.freeze({ dx: 1, dy: 0 }), // 横
    Object.freeze({ dx: 0, dy: 1 }), // 竖
    Object.freeze({ dx: 1, dy: 1 }), // 主对角线
    Object.freeze({ dx: 1, dy: -1 }), // 副对角线
  ]);

  class GomokuGame {
    /**
     * @param {{ size?: number }} [options]
     */
    constructor({ size = BOARD_SIZE } = {}) {
      if (!Number.isInteger(size) || size < WIN_LENGTH) {
        throw new RangeError(`棋盘尺寸必须是不小于 ${WIN_LENGTH} 的整数`);
      }
      this.size = size;
      this.reset();
    }

    reset() {
      this.board = Array.from({ length: this.size }, () => Array(this.size).fill(EMPTY));
      this.currentPlayer = BLACK;
      this.status = 'playing'; // playing | won | draw
      this.winner = null;
      this.winningLine = [];
      this.moves = [];
    }

    /**
     * 在 (x, y) 落子，x 向右、y 向下，从 0 开始。
     * 非法落子不会改变当前玩家。
     * @returns {{ type: 'invalid', reason: 'out-of-bounds' | 'occupied' | 'finished' }
     *   | { type: 'move' | 'draw', player: number, x: number, y: number }
     *   | { type: 'win', player: number, x: number, y: number, winningLine: { x: number, y: number }[] }}
     */
    place(x, y) {
      if (this.status !== 'playing') {
        return { type: 'invalid', reason: 'finished' };
      }
      if (
        !Number.isInteger(x) ||
        !Number.isInteger(y) ||
        x < 0 ||
        y < 0 ||
        x >= this.size ||
        y >= this.size
      ) {
        return { type: 'invalid', reason: 'out-of-bounds' };
      }
      if (this.board[y][x] !== EMPTY) {
        return { type: 'invalid', reason: 'occupied' };
      }

      const player = this.currentPlayer;
      this.board[y][x] = player;
      this.moves.push({ x, y, player });

      const winningLine = this.findWinningLine(x, y, player);
      if (winningLine) {
        this.status = 'won';
        this.winner = player;
        this.winningLine = winningLine;
        return {
          type: 'win',
          player,
          x,
          y,
          winningLine: winningLine.map((cell) => ({ ...cell })),
        };
      }

      if (this.moves.length === this.size * this.size) {
        this.status = 'draw';
        return { type: 'draw', player, x, y };
      }

      this.currentPlayer = player === BLACK ? WHITE : BLACK;
      return { type: 'move', player, x, y };
    }

    /**
     * 撤回最后一手。获胜或平局后撤棋会回到对局状态。
     * @returns {{ x: number, y: number, player: number } | null}
     */
    undo() {
      const move = this.moves.pop();
      if (!move) return null;

      this.board[move.y][move.x] = EMPTY;
      this.currentPlayer = move.player;
      this.status = 'playing';
      this.winner = null;
      this.winningLine = [];
      return move;
    }

    /**
     * 检查刚落下的棋子所在的四条线，有五颗或以上连续同色棋子即获胜。
     * @returns {{ x: number, y: number }[] | null} 连成一线的棋子坐标
     */
    findWinningLine(x, y, player) {
      for (const { dx, dy } of DIRECTIONS) {
        const before = [];
        const after = [];

        for (const sign of [-1, 1]) {
          const cells = sign === -1 ? before : after;
          let nx = x + dx * sign;
          let ny = y + dy * sign;
          while (
            nx >= 0 &&
            ny >= 0 &&
            nx < this.size &&
            ny < this.size &&
            this.board[ny][nx] === player
          ) {
            cells.push({ x: nx, y: ny });
            nx += dx * sign;
            ny += dy * sign;
          }
        }

        if (before.length + 1 + after.length >= WIN_LENGTH) {
          return [...before.reverse(), { x, y }, ...after];
        }
      }
      return null;
    }
  }

  const api = { BOARD_SIZE, WIN_LENGTH, EMPTY, BLACK, WHITE, DIRECTIONS, GomokuGame };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (typeof window !== 'undefined') {
    window.GomokuGameApi = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
