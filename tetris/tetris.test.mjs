import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { TetrisGame, COLS, ROWS } = require('./tetris.js');

const emptyBoard = () => Array.from({ length: ROWS }, () => Array(COLS).fill(null));

test('reset：初始状态正确', () => {
  const game = new TetrisGame({ rng: () => 0 });
  assert.equal(game.status, 'ready');
  assert.equal(game.score, 0);
  assert.equal(game.lines, 0);
  assert.equal(game.board.length, ROWS);
  assert.ok(game.board.every((row) => row.length === COLS && row.every((cell) => cell === null)));
  assert.equal(game.piece.type, 'I');
  assert.equal(game.piece.x, 3);
  assert.equal(game.piece.y, 0);
});

test('move：左右移动并开始游戏，越界时不动', () => {
  const game = new TetrisGame({ rng: () => 0 });
  assert.equal(game.move(-1), true);
  assert.equal(game.status, 'running');
  assert.equal(game.piece.x, 2);

  assert.equal(game.move(-1), true);
  assert.equal(game.move(-1), true);
  assert.equal(game.piece.x, 0);
  assert.equal(game.move(-1), false);
  assert.equal(game.piece.x, 0);

  assert.equal(game.move(1), true);
  assert.equal(game.piece.x, 1);
});

test('rotate：顺时针旋转，靠墙时踢墙', () => {
  const game = new TetrisGame({ rng: () => 0 });
  assert.equal(game.rotate(), true);
  assert.equal(game.status, 'running');
  assert.deepEqual(game.piece.matrix, [[1], [1], [1], [1]]);
  assert.equal(game.piece.x, 3);

  const kicked = new TetrisGame({ rng: () => 0 });
  kicked.status = 'running';
  kicked.piece = { type: 'I', matrix: [[1], [1], [1], [1]], x: 9, y: 5 };
  assert.equal(kicked.rotate(), true);
  assert.deepEqual(kicked.piece.matrix, [[1, 1, 1, 1]]);
  assert.equal(kicked.piece.x, 6);
});

test('step：下落，到底后锁定并生成新方块', () => {
  const game = new TetrisGame({ rng: () => 0 });
  game.status = 'running';
  game.piece = { type: 'O', matrix: [[1, 1], [1, 1]], x: 0, y: 18 };

  const result = game.step();
  assert.deepEqual(result, { type: 'lock', cleared: 0, score: 0 });
  assert.equal(game.board[18][0], 'O');
  assert.equal(game.board[18][1], 'O');
  assert.equal(game.board[19][0], 'O');
  assert.equal(game.board[19][1], 'O');
  assert.equal(game.piece.type, 'I');
  assert.equal(game.piece.y, 0);
  assert.equal(game.status, 'running');
});

test('消行：填满一行后消除并计分', () => {
  const game = new TetrisGame({ rng: () => 0 });
  game.status = 'running';
  game.board = emptyBoard();
  game.board[19] = [null, null, 'I', 'I', 'I', 'I', 'I', 'I', 'I', 'I'];
  game.piece = { type: 'O', matrix: [[1, 1], [1, 1]], x: 0, y: 18 };

  const result = game.step();
  assert.deepEqual(result, { type: 'lock', cleared: 1, score: 100 });
  assert.equal(game.lines, 1);
  assert.equal(game.score, 100);
  assert.equal(game.board[19][0], 'O');
  assert.equal(game.board[19][1], 'O');
  assert.equal(game.board[0].every((cell) => cell === null), true);
  assert.equal(game.board.flat().filter(Boolean).length, 2);
});

test('一次消除多行按标准分数计分', () => {
  const game = new TetrisGame({ rng: () => 0 });
  game.board = emptyBoard();
  for (let row = ROWS - 4; row < ROWS; row += 1) {
    game.board[row] = Array(COLS).fill('T');
  }

  assert.equal(game.clearLines(), 4);
  assert.equal(game.lines, 4);
  assert.equal(game.score, 800);
  assert.equal(game.board.flat().filter(Boolean).length, 0);

  game.board[ROWS - 1] = Array(COLS).fill('T');
  assert.equal(game.clearLines(), 1);
  assert.equal(game.lines, 5);
  assert.equal(game.score, 900);
});

test('softDrop：开始游戏并下落一格', () => {
  const game = new TetrisGame({ rng: () => 0 });
  assert.deepEqual(game.softDrop(), { type: 'move' });
  assert.equal(game.status, 'running');
  assert.equal(game.piece.y, 1);
});

test('出生位置被占用：游戏结束', () => {
  const game = new TetrisGame({ rng: () => 0 });
  game.status = 'running';
  game.board = emptyBoard();
  game.board[0][3] = 'Z';
  game.piece = { type: 'O', matrix: [[1, 1], [1, 1]], x: 0, y: 18 };

  const result = game.step();
  assert.deepEqual(result, { type: 'over', cleared: 0, score: 0 });
  assert.equal(game.status, 'over');
  assert.equal(game.move(1), false);
  assert.equal(game.rotate(), false);
  assert.deepEqual(game.softDrop(), { type: 'idle' });
  assert.equal(game.togglePause(), false);
});

test('暂停与恢复：暂停时不能操作', () => {
  const game = new TetrisGame({ rng: () => 0 });
  assert.equal(game.togglePause(), false);
  game.move(-1);
  assert.equal(game.togglePause(), true);
  assert.equal(game.status, 'paused');
  const x = game.piece.x;
  assert.equal(game.move(1), false);
  assert.equal(game.rotate(), false);
  assert.deepEqual(game.step(), { type: 'idle' });
  assert.equal(game.piece.x, x);

  assert.equal(game.togglePause(), true);
  assert.equal(game.status, 'running');
  assert.equal(game.move(1), true);
});

test('消行越多下落越快，但有下限', () => {
  const game = new TetrisGame({ rng: () => 0 });
  assert.equal(game.tickMs, 700);
  game.lines = 5;
  assert.equal(game.tickMs, 640);
  game.lines = 1000;
  assert.equal(game.tickMs, 100);
});

test('棋盘尺寸非法时抛错', () => {
  assert.throws(() => new TetrisGame({ cols: 3, rows: 3 }), RangeError);
  assert.throws(() => new TetrisGame({ cols: 5.5, rows: 5 }), RangeError);
});

test('页面引用的资源存在', () => {
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  assert.match(html, /id="board"/);
  assert.match(html, /src="\.\/tetris\.js"/);
  assert.match(html, /src="\.\/main\.js"/);
  assert.match(html, /href="\.\/style\.css"/);
  assert.ok(existsSync(new URL('./tetris.js', import.meta.url)));
  assert.ok(existsSync(new URL('./main.js', import.meta.url)));
  assert.ok(existsSync(new URL('./style.css', import.meta.url)));
});
