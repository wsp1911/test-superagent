import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { TetrisGame, TYPES } = require('./tetris.js');

const emptyBoard = (game) =>
  Array.from({ length: game.rows }, () => Array(game.cols).fill(null));

test('reset：初始状态正确，棋盘为空', () => {
  const game = new TetrisGame({ rng: () => 0 });
  assert.equal(game.status, 'ready');
  assert.equal(game.score, 0);
  assert.equal(game.lines, 0);
  assert.equal(game.level, 1);
  assert.equal(game.cols, 10);
  assert.equal(game.rows, 20);
  assert.equal(game.board.length, 20);
  assert.ok(game.board.every((row) => row.length === 10 && row.every((cell) => cell === null)));
  assert.ok(TYPES.includes(game.active.type));
  assert.ok(TYPES.includes(game.nextType));
  assert.equal(game.getCells().length, 4);
});

test('形状：每种方块的四个朝向都恰好占四个不重复的格子', () => {
  const game = new TetrisGame({ rng: () => 0 });
  for (const type of TYPES) {
    for (let rotation = 0; rotation < 4; rotation += 1) {
      const cells = game.getCells({ type, rotation, x: 0, y: 0 });
      assert.equal(cells.length, 4, `${type} 朝向 ${rotation} 应占 4 格`);
      const keys = new Set(cells.map(({ x, y }) => `${x},${y}`));
      assert.equal(keys.size, 4, `${type} 朝向 ${rotation} 不应重叠`);
    }
  }
});

test('七袋随机：每连续七个方块包含全部七种类型', () => {
  const game = new TetrisGame({ rng: () => 0 });
  game.bag = [];
  const firstBag = Array.from({ length: 7 }, () => game.drawFromBag());
  assert.deepEqual([...firstBag].sort(), [...TYPES].sort());
  const secondBag = Array.from({ length: 7 }, () => game.drawFromBag());
  assert.deepEqual([...secondBag].sort(), [...TYPES].sort());
});

test('start 与 move：开始后可移动，撞墙时停止', () => {
  const game = new TetrisGame({ rng: () => 0 });
  assert.equal(game.move(-1), false, '准备状态不能移动');
  assert.equal(game.start(), true);
  assert.equal(game.start(), false, '不能重复开始');

  game.active = { type: 'O', rotation: 0, x: 0, y: 5 };
  assert.equal(game.move(-1), false, '不能越过左墙');
  assert.equal(game.move(1), true);
  assert.equal(game.active.x, 1);

  game.active = { type: 'O', rotation: 0, x: game.cols - 2, y: 5 };
  assert.equal(game.move(1), false, '不能越过右墙');
});

test('rotate：贴墙旋转会踢墙，四次旋转回到原位', () => {
  const game = new TetrisGame({ rng: () => 0 });
  game.start();

  game.active = { type: 'T', rotation: 1, x: -1, y: 5 };
  assert.equal(game.rotate(-1), true);
  assert.equal(game.active.rotation, 0);
  assert.equal(game.active.x, 0, '应向右踢一格避免越界');
  assert.ok(game.getCells().every(({ x }) => x >= 0));

  game.active = { type: 'T', rotation: 0, x: 3, y: 5 };
  const before = game.getCells();
  for (let i = 0; i < 4; i += 1) {
    assert.equal(game.rotate(1), true);
  }
  assert.deepEqual(game.getCells(), before);

  game.active = { type: 'O', rotation: 0, x: 4, y: 5 };
  const squareBefore = game.getCells();
  assert.equal(game.rotate(1), true);
  assert.deepEqual(game.getCells(), squareBefore, 'O 方块旋转后位置不变');
});

test('tick：自然下落一格；到底后锁定并生成下一个方块', () => {
  const game = new TetrisGame({ rng: () => 0 });
  game.start();
  const startY = game.active.y;

  assert.deepEqual(game.tick(), { type: 'move' });
  assert.equal(game.active.y, startY + 1);

  game.board = emptyBoard(game);
  game.active = { type: 'O', rotation: 0, x: 4, y: 18 };
  game.nextType = 'I';
  game.bag = ['T'];
  const result = game.tick();

  assert.equal(result.type, 'lock');
  assert.equal(result.cleared, 0);
  assert.equal(game.board[18][4], 'O');
  assert.equal(game.board[19][5], 'O');
  assert.equal(game.active.type, 'I');
  assert.equal(game.active.y, 0);
  assert.equal(game.nextType, 'T');
});

test('softDrop：加速一格加 1 分', () => {
  const game = new TetrisGame({ rng: () => 0 });
  game.start();
  game.active = { type: 'T', rotation: 0, x: 3, y: 0 };

  const result = game.softDrop();
  assert.equal(result.type, 'move');
  assert.equal(game.active.y, 1);
  assert.equal(game.score, 1);
});

test('hardDrop：直接落底，每格加 2 分并锁定', () => {
  const game = new TetrisGame({ rng: () => 0 });
  game.start();
  game.board = emptyBoard(game);
  game.active = { type: 'O', rotation: 0, x: 4, y: 0 };
  game.nextType = 'I';
  game.bag = ['T'];

  const result = game.hardDrop();
  assert.equal(result.dropped, 18);
  assert.equal(result.type, 'lock');
  assert.equal(game.score, 36);
  assert.equal(game.board[18][4], 'O');
  assert.equal(game.board[18][5], 'O');
  assert.equal(game.board[19][4], 'O');
  assert.equal(game.board[19][5], 'O');
  assert.equal(game.active.type, 'I');
});

test('消行：填满一行后消除并加分', () => {
  const game = new TetrisGame({ rng: () => 0 });
  game.start();
  game.board = emptyBoard(game);
  for (const x of [0, 1, 2, 7, 8, 9]) game.board[19][x] = 'T';
  game.active = { type: 'I', rotation: 0, x: 3, y: 19 };
  game.nextType = 'O';
  game.bag = ['T'];

  const result = game.tick();
  assert.equal(result.type, 'clear');
  assert.equal(result.cleared, 1);
  assert.equal(game.score, 100);
  assert.equal(game.lines, 1);
  assert.equal(game.level, 1);
  assert.ok(game.board.every((row) => row.every((cell) => cell === null)));
  assert.equal(game.active.type, 'O');
});

test('一次消四行：按当前等级计分并升级提速', () => {
  const game = new TetrisGame({ rng: () => 0 });
  game.start();
  game.board = emptyBoard(game);
  for (let y = 16; y < 20; y += 1) {
    for (let x = 1; x < 10; x += 1) game.board[y][x] = 'T';
  }
  game.lines = 9;
  game.level = 1;
  game.score = 0;
  game.active = { type: 'I', rotation: 1, x: -2, y: 16 };
  game.nextType = 'O';
  game.bag = ['T'];

  const result = game.hardDrop();
  assert.equal(result.cleared, 4);
  assert.equal(game.score, 800, '按消除前的 1 级计分');
  assert.equal(game.lines, 13);
  assert.equal(game.level, 2);
  assert.equal(game.dropIntervalMs, 730);
  assert.ok(game.board.every((row) => row.every((cell) => cell === null)));
});

test('下落间隔随等级加快，但有下限', () => {
  const game = new TetrisGame({ rng: () => 0 });
  assert.equal(game.dropIntervalMs, 800);
  game.level = 2;
  assert.equal(game.dropIntervalMs, 730);
  game.level = 100;
  assert.equal(game.dropIntervalMs, 100);
});

test('游戏结束：出生点被占满后停止操作', () => {
  const game = new TetrisGame({ rng: () => 0 });
  game.start();
  game.board = emptyBoard(game);
  game.board[0][4] = 'T';
  game.board[0][5] = 'T';
  game.active = { type: 'O', rotation: 0, x: 4, y: 18 };
  game.nextType = 'O';
  game.bag = ['T'];

  const result = game.tick();
  assert.equal(result.gameOver, true);
  assert.equal(game.status, 'over');
  assert.deepEqual(game.tick(), { type: 'idle' });
  assert.deepEqual(game.softDrop(), { type: 'idle' });
  assert.deepEqual(game.hardDrop(), { type: 'idle' });
  assert.equal(game.move(-1), false);
  assert.equal(game.rotate(1), false);
});

test('暂停与恢复：暂停时不能移动或下落', () => {
  const game = new TetrisGame({ rng: () => 0 });
  game.start();
  assert.equal(game.togglePause(), true);
  assert.equal(game.status, 'paused');
  const { x, y } = game.active;

  assert.deepEqual(game.tick(), { type: 'idle' });
  assert.deepEqual(game.softDrop(), { type: 'idle' });
  assert.deepEqual(game.hardDrop(), { type: 'idle' });
  assert.equal(game.move(-1), false);
  assert.equal(game.rotate(1), false);
  assert.equal(game.active.x, x);
  assert.equal(game.active.y, y);

  assert.equal(game.togglePause(), true);
  assert.equal(game.status, 'running');
  assert.equal(game.tick().type, 'move');
});

test('落点提示：ghostY 返回不碰撞的最低位置', () => {
  const game = new TetrisGame({ rng: () => 0 });
  game.start();
  game.board = emptyBoard(game);
  game.active = { type: 'O', rotation: 0, x: 4, y: 0 };
  assert.equal(game.ghostY(), 18);
  const ghost = game.ghostCells();
  assert.ok(ghost.every(({ y }) => y === 18 || y === 19));
});

test('参数非法时抛错', () => {
  assert.throws(() => new TetrisGame({ cols: 3, rows: 20 }), RangeError);
  assert.throws(() => new TetrisGame({ cols: 10, rows: 3.5 }), RangeError);
  assert.throws(() => new TetrisGame({ rng: 'random' }), TypeError);
});

test('页面引用的资源存在', () => {
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  for (const id of ['board', 'next', 'score', 'best', 'level', 'lines', 'overlay', 'pause', 'restart']) {
    assert.match(html, new RegExp(`id="${id}"`));
  }
  assert.match(html, /src="\.\/tetris\.js"/);
  assert.match(html, /src="\.\/main\.js"/);
  assert.match(html, /href="\.\/style\.css"/);
  assert.ok(existsSync(new URL('./tetris.js', import.meta.url)));
  assert.ok(existsSync(new URL('./main.js', import.meta.url)));
  assert.ok(existsSync(new URL('./style.css', import.meta.url)));
});
