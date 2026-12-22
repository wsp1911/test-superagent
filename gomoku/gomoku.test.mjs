import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { GomokuGame, BLACK, WHITE, EMPTY } = require('./gomoku.js');

/** 黑白交替落子，返回最后一手的结果。 */
function play(game, moves) {
  let result = null;
  for (const [x, y] of moves) {
    result = game.place(x, y);
    assert.notEqual(result.type, 'invalid', `落子 (${x}, ${y}) 应当有效`);
  }
  return result;
}

function points(line) {
  return line.map(({ x, y }) => `${x},${y}`);
}

test('reset：15x15 空棋盘，黑棋先行', () => {
  const game = new GomokuGame();
  assert.equal(game.size, 15);
  assert.equal(game.status, 'playing');
  assert.equal(game.currentPlayer, BLACK);
  assert.equal(game.winner, null);
  assert.equal(game.moves.length, 0);
  assert.deepEqual(game.winningLine, []);
  assert.equal(game.board.length, 15);
  assert.ok(game.board.every((row) => row.length === 15 && row.every((cell) => cell === EMPTY)));
});

test('place：黑白交替落子，占用的位置不能再下', () => {
  const game = new GomokuGame();

  assert.deepEqual(game.place(7, 7), { type: 'move', player: BLACK, x: 7, y: 7 });
  assert.equal(game.currentPlayer, WHITE);
  assert.equal(game.board[7][7], BLACK);

  assert.deepEqual(game.place(7, 7), { type: 'invalid', reason: 'occupied' });
  assert.equal(game.currentPlayer, WHITE, '非法落子不切换玩家');

  assert.deepEqual(game.place(8, 7), { type: 'move', player: WHITE, x: 8, y: 7 });
  assert.equal(game.currentPlayer, BLACK);
  assert.equal(game.moves.length, 2);
});

test('place：越界与非整数坐标被拒绝', () => {
  const game = new GomokuGame();

  for (const [x, y] of [[-1, 0], [0, -1], [15, 0], [0, 15], [1.5, 2], [NaN, 3]]) {
    assert.deepEqual(game.place(x, y), { type: 'invalid', reason: 'out-of-bounds' });
  }
  assert.equal(game.moves.length, 0);
  assert.equal(game.currentPlayer, BLACK);
});

test('横向五连：黑棋获胜并返回连线', () => {
  const game = new GomokuGame();
  const result = play(game, [
    [0, 0], [0, 1],
    [1, 0], [1, 1],
    [2, 0], [2, 1],
    [3, 0], [3, 1],
    [4, 0],
  ]);

  assert.equal(result.type, 'win');
  assert.equal(result.player, BLACK);
  assert.equal(game.status, 'won');
  assert.equal(game.winner, BLACK);
  assert.deepEqual(points(game.winningLine), ['0,0', '1,0', '2,0', '3,0', '4,0']);
  assert.deepEqual(game.place(10, 10), { type: 'invalid', reason: 'finished' });
});

test('纵向五连：白棋获胜', () => {
  const game = new GomokuGame();
  const result = play(game, [
    [0, 14], [4, 0],
    [2, 14], [4, 1],
    [4, 14], [4, 2],
    [6, 14], [4, 3],
    [8, 14], [4, 4],
  ]);

  assert.equal(result.type, 'win');
  assert.equal(result.player, WHITE);
  assert.equal(game.winner, WHITE);
  assert.deepEqual(points(game.winningLine), ['4,0', '4,1', '4,2', '4,3', '4,4']);
});

test('斜向五连：主对角线与副对角线都能识别', () => {
  const main = new GomokuGame();
  const mainResult = play(main, [
    [0, 14], [0, 0],
    [2, 14], [1, 1],
    [4, 14], [2, 2],
    [6, 14], [3, 3],
    [8, 14], [4, 4],
  ]);
  assert.equal(mainResult.type, 'win');
  assert.equal(mainResult.player, WHITE);
  assert.deepEqual(points(main.winningLine), ['0,0', '1,1', '2,2', '3,3', '4,4']);

  const anti = new GomokuGame();
  const antiResult = play(anti, [
    [0, 14], [0, 4],
    [2, 14], [1, 3],
    [4, 14], [2, 2],
    [6, 14], [3, 1],
    [8, 14], [4, 0],
  ]);
  assert.equal(antiResult.type, 'win');
  assert.equal(antiResult.player, WHITE);
  assert.deepEqual(points(anti.winningLine), ['0,4', '1,3', '2,2', '3,1', '4,0']);
});

test('长连：六颗连续棋子也算获胜', () => {
  const game = new GomokuGame();
  const result = play(game, [
    [0, 0], [0, 14],
    [1, 0], [2, 14],
    [3, 0], [4, 14],
    [4, 0], [6, 14],
    [5, 0], [8, 14],
    [2, 0], // 补上中间一颗，连成六颗
  ]);

  assert.equal(result.type, 'win');
  assert.equal(result.player, BLACK);
  assert.deepEqual(points(game.winningLine), ['0,0', '1,0', '2,0', '3,0', '4,0', '5,0']);
});

test('四连或中间有断点不算获胜', () => {
  const game = new GomokuGame();
  const result = play(game, [
    [0, 0], [0, 1],
    [1, 0], [1, 1],
    [2, 0], [2, 1],
    [4, 0], [4, 1],
  ]);

  assert.equal(result.type, 'move');
  assert.equal(game.status, 'playing');
  assert.deepEqual(game.winningLine, []);
});

test('棋盘填满且无人五连：平局', () => {
  const game = new GomokuGame({ size: 5 });
  // 最终棋盘（B=黑，W=白），行内和两条对角线上都没有五颗同色棋子。
  // BWWBW
  // WWBBW
  // BWBBB
  // BBWWB
  // BBWWW
  const blackMoves = [
    [0, 0], [3, 0], [2, 1], [3, 1], [0, 2], [2, 2], [3, 2],
    [4, 2], [0, 3], [1, 3], [4, 3], [0, 4], [1, 4],
  ];
  const whiteMoves = [
    [1, 0], [2, 0], [4, 0], [0, 1], [1, 1], [4, 1], [1, 2],
    [2, 3], [3, 3], [2, 4], [3, 4], [4, 4],
  ];

  let result = null;
  for (let i = 0; i < blackMoves.length; i += 1) {
    const [bx, by] = blackMoves[i];
    result = game.place(bx, by);
    assert.notEqual(result.type, 'win', `第 ${i + 1} 手黑棋不应提前获胜`);
    if (i < whiteMoves.length) {
      const [wx, wy] = whiteMoves[i];
      result = game.place(wx, wy);
      assert.notEqual(result.type, 'win', `第 ${i + 1} 手白棋不应提前获胜`);
    }
  }

  assert.equal(result.type, 'draw');
  assert.equal(game.status, 'draw');
  assert.equal(game.winner, null);
  assert.equal(game.moves.length, 25);
  assert.deepEqual(game.place(0, 0), { type: 'invalid', reason: 'finished' });
});

test('undo：撤回落子、恢复玩家，并可在获胜后继续', () => {
  const game = new GomokuGame();
  assert.equal(game.undo(), null);

  play(game, [
    [0, 0], [0, 1],
    [1, 0], [1, 1],
    [2, 0], [2, 1],
    [3, 0], [3, 1],
    [4, 0],
  ]);
  assert.equal(game.status, 'won');

  assert.deepEqual(game.undo(), { x: 4, y: 0, player: BLACK });
  assert.equal(game.status, 'playing');
  assert.equal(game.winner, null);
  assert.deepEqual(game.winningLine, []);
  assert.equal(game.board[0][4], EMPTY);
  assert.equal(game.currentPlayer, BLACK);
  assert.equal(game.moves.length, 8);

  // 重新落子仍然可以获胜。
  const replay = game.place(4, 0);
  assert.equal(replay.type, 'win');
  assert.equal(game.winner, BLACK);
});

test('棋盘尺寸非法时抛错', () => {
  assert.throws(() => new GomokuGame({ size: 4 }), RangeError);
  assert.throws(() => new GomokuGame({ size: 5.5 }), RangeError);
  assert.throws(() => new GomokuGame({ size: '15' }), RangeError);
});

test('页面引用的资源存在', () => {
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  assert.match(html, /id="board"/);
  assert.match(html, /src="\.\/gomoku\.js"/);
  assert.match(html, /src="\.\/main\.js"/);
  assert.match(html, /href="\.\/style\.css"/);
  assert.ok(existsSync(new URL('./gomoku.js', import.meta.url)));
  assert.ok(existsSync(new URL('./main.js', import.meta.url)));
  assert.ok(existsSync(new URL('./style.css', import.meta.url)));
});
