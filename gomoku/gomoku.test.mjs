import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { GomokuGame, BLACK, WHITE, SIZE, WIN_LENGTH } = require('./gomoku.js');

function play(game, moves) {
  let result = null;
  for (const [x, y] of moves) {
    result = game.place(x, y);
    assert.equal(result.ok, true, `落子 (${x}, ${y}) 应当成功`);
  }
  return result;
}

test('reset：15x15 空棋盘，黑棋先行', () => {
  const game = new GomokuGame();
  assert.equal(game.size, SIZE);
  assert.equal(game.size, 15);
  assert.equal(WIN_LENGTH, 5);
  assert.equal(game.board.length, 15);
  assert.ok(game.board.every((row) => row.length === 15 && row.every((cell) => cell === null)));
  assert.equal(game.currentPlayer, BLACK);
  assert.equal(game.status, 'playing');
  assert.equal(game.winner, null);
  assert.deepEqual(game.winningLine, []);
  assert.deepEqual(game.moves, []);
});

test('place：黑白交替落子，并记录手数', () => {
  const game = new GomokuGame();

  const first = game.place(7, 7);
  assert.deepEqual(first, { ok: true, type: 'move', player: BLACK, x: 7, y: 7 });
  assert.equal(game.getCell(7, 7), BLACK);
  assert.equal(game.currentPlayer, WHITE);

  const second = game.place(7, 8);
  assert.deepEqual(second, { ok: true, type: 'move', player: WHITE, x: 7, y: 8 });
  assert.equal(game.getCell(7, 8), WHITE);
  assert.equal(game.currentPlayer, BLACK);

  assert.deepEqual(game.moves, [
    { x: 7, y: 7, player: BLACK },
    { x: 7, y: 8, player: WHITE },
  ]);
});

test('place：拒绝越界、非整数坐标和已有棋子的位置', () => {
  const game = new GomokuGame();
  assert.deepEqual(game.place(-1, 0), { ok: false, reason: 'out-of-bounds' });
  assert.deepEqual(game.place(15, 0), { ok: false, reason: 'out-of-bounds' });
  assert.deepEqual(game.place(0, 15), { ok: false, reason: 'out-of-bounds' });
  assert.deepEqual(game.place(1.5, 2), { ok: false, reason: 'out-of-bounds' });

  game.place(3, 3);
  assert.deepEqual(game.place(3, 3), { ok: false, reason: 'occupied' });
  assert.equal(game.moves.length, 1);
  assert.equal(game.currentPlayer, WHITE);
});

test('横向五子连珠：黑棋获胜并返回完整连线', () => {
  const game = new GomokuGame();
  const result = play(game, [
    [3, 7], [3, 8],
    [4, 7], [4, 8],
    [5, 7], [5, 8],
    [6, 7], [6, 8],
    [7, 7],
  ]);

  assert.equal(result.type, 'win');
  assert.equal(result.player, BLACK);
  assert.equal(game.status, 'won');
  assert.equal(game.winner, BLACK);
  assert.deepEqual(game.winningLine, [
    { x: 3, y: 7 },
    { x: 4, y: 7 },
    { x: 5, y: 7 },
    { x: 6, y: 7 },
    { x: 7, y: 7 },
  ]);
  assert.equal(game.currentPlayer, BLACK, '获胜后不再切换回合');
});

test('纵向五子连珠：白棋获胜', () => {
  const game = new GomokuGame();
  const result = play(game, [
    [0, 0], [8, 2],
    [1, 0], [8, 3],
    [2, 0], [8, 4],
    [3, 0], [8, 5],
    [0, 9], [8, 6],
  ]);

  assert.equal(result.type, 'win');
  assert.equal(result.player, WHITE);
  assert.equal(game.winner, WHITE);
  assert.deepEqual(game.winningLine, [
    { x: 8, y: 2 },
    { x: 8, y: 3 },
    { x: 8, y: 4 },
    { x: 8, y: 5 },
    { x: 8, y: 6 },
  ]);
});

test('主对角线五子连珠：黑棋获胜', () => {
  const game = new GomokuGame();
  const result = play(game, [
    [2, 2], [10, 0],
    [3, 3], [10, 1],
    [4, 4], [10, 2],
    [5, 5], [10, 3],
    [6, 6],
  ]);

  assert.equal(result.type, 'win');
  assert.equal(game.winner, BLACK);
  assert.deepEqual(game.winningLine, [
    { x: 2, y: 2 },
    { x: 3, y: 3 },
    { x: 4, y: 4 },
    { x: 5, y: 5 },
    { x: 6, y: 6 },
  ]);
});

test('副对角线五子连珠：白棋获胜', () => {
  const game = new GomokuGame();
  const result = play(game, [
    [0, 0], [4, 0],
    [1, 0], [5, 1],
    [2, 0], [6, 2],
    [3, 0], [7, 3],
    [0, 9], [8, 4],
  ]);

  assert.equal(result.type, 'win');
  assert.equal(game.winner, WHITE);
  assert.deepEqual(game.winningLine, [
    { x: 4, y: 0 },
    { x: 5, y: 1 },
    { x: 6, y: 2 },
    { x: 7, y: 3 },
    { x: 8, y: 4 },
  ]);
});

test('四子不算获胜，长连（六子）也算获胜', () => {
  const four = new GomokuGame();
  play(four, [
    [3, 3], [3, 4],
    [4, 3], [4, 4],
    [5, 3], [5, 4],
    [6, 3],
  ]);
  assert.equal(four.status, 'playing');
  assert.equal(four.winner, null);

  const overline = new GomokuGame();
  const result = play(overline, [
    [1, 9], [10, 0],
    [2, 9], [10, 2],
    [3, 9], [10, 4],
    [5, 9], [10, 6],
    [6, 9], [10, 8],
    [4, 9],
  ]);
  assert.equal(result.type, 'win');
  assert.equal(overline.winner, BLACK);
  assert.equal(overline.winningLine.length, 6);
  assert.deepEqual(overline.winningLine[0], { x: 1, y: 9 });
  assert.deepEqual(overline.winningLine.at(-1), { x: 6, y: 9 });
});

test('终局后不能继续落子', () => {
  const game = new GomokuGame();
  play(game, [
    [3, 7], [3, 8],
    [4, 7], [4, 8],
    [5, 7], [5, 8],
    [6, 7], [6, 8],
    [7, 7],
  ]);

  assert.deepEqual(game.place(10, 10), { ok: false, reason: 'finished' });
  assert.equal(game.moves.length, 9);
});

test('棋盘填满且无人五连：平局', () => {
  const game = new GomokuGame({ size: 5 });
  // 5x5 的平局图案：除中心外按棋盘格交替，中心由黑棋占据。
  const blackCells = [];
  const whiteCells = [];
  for (let y = 0; y < 5; y += 1) {
    for (let x = 0; x < 5; x += 1) {
      const isBlack = (x + y) % 2 === 1 || (x === 2 && y === 2);
      (isBlack ? blackCells : whiteCells).push([x, y]);
    }
  }
  assert.equal(blackCells.length, 13);
  assert.equal(whiteCells.length, 12);

  let result = null;
  for (let i = 0; i < 12; i += 1) {
    result = game.place(...blackCells[i]);
    assert.equal(result.type, 'move');
    result = game.place(...whiteCells[i]);
    assert.equal(result.type, 'move');
  }
  result = game.place(...blackCells[12]);

  assert.equal(result.type, 'draw');
  assert.equal(game.status, 'draw');
  assert.equal(game.winner, null);
  assert.equal(game.moves.length, 25);
  assert.equal(game.getCell(2, 2), BLACK);
  assert.deepEqual(game.winningLine, []);
  assert.deepEqual(game.place(0, 0), { ok: false, reason: 'finished' });
});

test('undo：撤销最近一手并恢复回合', () => {
  const game = new GomokuGame();
  game.place(7, 7);
  game.place(7, 8);

  const undone = game.undo();
  assert.deepEqual(undone, { x: 7, y: 8, player: WHITE });
  assert.equal(game.getCell(7, 8), null);
  assert.equal(game.getCell(7, 7), BLACK);
  assert.equal(game.currentPlayer, WHITE);
  assert.equal(game.moves.length, 1);

  assert.deepEqual(game.undo(), { x: 7, y: 7, player: BLACK });
  assert.equal(game.currentPlayer, BLACK);
  assert.equal(game.undo(), null);
});

test('undo：终局后可以悔棋并继续对局', () => {
  const game = new GomokuGame();
  play(game, [
    [3, 7], [3, 8],
    [4, 7], [4, 8],
    [5, 7], [5, 8],
    [6, 7], [6, 8],
    [7, 7],
  ]);

  assert.deepEqual(game.undo(), { x: 7, y: 7, player: BLACK });
  assert.equal(game.status, 'playing');
  assert.equal(game.winner, null);
  assert.deepEqual(game.winningLine, []);
  assert.equal(game.currentPlayer, BLACK);
  assert.equal(game.getCell(7, 7), null);

  assert.equal(game.place(7, 7).type, 'win');
});

test('reset：清空棋盘和终局状态', () => {
  const game = new GomokuGame();
  play(game, [
    [3, 7], [3, 8],
    [4, 7], [4, 8],
    [5, 7], [5, 8],
    [6, 7], [6, 8],
    [7, 7],
  ]);
  game.reset();

  assert.equal(game.status, 'playing');
  assert.equal(game.currentPlayer, BLACK);
  assert.equal(game.winner, null);
  assert.deepEqual(game.winningLine, []);
  assert.deepEqual(game.moves, []);
  assert.ok(game.board.every((row) => row.every((cell) => cell === null)));
});

test('棋盘尺寸非法时抛错', () => {
  assert.throws(() => new GomokuGame({ size: 4 }), RangeError);
  assert.throws(() => new GomokuGame({ size: 5.5 }), RangeError);
  assert.throws(() => new GomokuGame({ size: 0 }), RangeError);
});

test('页面引用的资源存在', () => {
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  assert.match(html, /id="board"/);
  assert.match(html, /id="result"/);
  assert.match(html, /id="result-title"/);
  assert.match(html, /id="result-text"/);
  assert.match(html, /id="turn-text"/);
  assert.match(html, /id="move-count"/);
  assert.match(html, /id="undo"/);
  assert.match(html, /id="restart"/);
  assert.match(html, /id="play-again"/);
  assert.match(html, /src="\.\/gomoku\.js"/);
  assert.match(html, /src="\.\/main\.js"/);
  assert.match(html, /href="\.\/style\.css"/);
  assert.ok(existsSync(new URL('./gomoku.js', import.meta.url)));
  assert.ok(existsSync(new URL('./main.js', import.meta.url)));
  assert.ok(existsSync(new URL('./style.css', import.meta.url)));
});
