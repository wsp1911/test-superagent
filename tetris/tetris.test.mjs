import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { TetrisGame, SHAPES, TYPES, COLS, ROWS } = require('./tetris.js');

/** 把一个指定的方块放进当前活动方块。 */
function place(game, type, rotation, x, y) {
  game.active = { type, rotation, matrix: SHAPES[type][rotation], x, y };
  return game.active;
}

/** 填满某一行，except 中的列留空。 */
function fillRow(game, y, except = []) {
  for (let x = 0; x < game.cols; x += 1) {
    if (!except.includes(x)) game.board[y][x] = 'I';
  }
}

test('reset：初始状态正确', () => {
  const game = new TetrisGame({ rng: () => 0 });
  assert.equal(game.status, 'ready');
  assert.equal(game.score, 0);
  assert.equal(game.lines, 0);
  assert.equal(game.level, 1);
  assert.equal(game.board.length, ROWS);
  assert.ok(game.board.every((row) => row.length === COLS && row.every((cell) => cell === null)));
  assert.ok(game.active);
  assert.equal(game.active.rotation, 0);
  assert.equal(game.active.y, 0);
  assert.ok(game.queue.length >= 5);
  assert.equal(game.holdType, null);
  assert.equal(game.canHold, true);
});

test('7-bag：每连续 7 个方块中 7 种各出现一次', () => {
  const game = new TetrisGame();
  const drawn = [game.active.type];
  for (let i = 0; i < 13; i += 1) {
    game.spawnNext();
    drawn.push(game.active.type);
  }
  for (let bag = 0; bag < 2; bag += 1) {
    const slice = drawn.slice(bag * 7, bag * 7 + 7);
    assert.equal(new Set(slice).size, 7);
    assert.ok(slice.every((type) => TYPES.includes(type)));
  }
  const a = new TetrisGame({ rng: () => 0 });
  const b = new TetrisGame({ rng: () => 0 });
  assert.deepEqual([a.active.type, ...a.queue], [b.active.type, ...b.queue], '同一随机序列可复现');
});

test('7 种方块的 4 个朝向都恰好 4 格，出生位置不越界也不重叠', () => {
  for (const type of TYPES) {
    for (const matrix of SHAPES[type]) {
      assert.equal(matrix.flat().filter(Boolean).length, 4, type);
    }
    const game = new TetrisGame({ rng: () => 0 });
    game.start();
    place(game, type, 0, Math.floor((COLS - SHAPES[type][0].length) / 2), 0);
    assert.equal(game.collides(game.active.matrix, game.active.x, 0), false, type);
  }
});

test('start 与暂停、恢复', () => {
  const game = new TetrisGame({ rng: () => 0 });
  assert.equal(game.moveLeft(), false, '未开始时不能移动');
  assert.equal(game.tick().type, 'idle');
  assert.equal(game.start(), true);
  assert.equal(game.status, 'running');
  assert.equal(game.start(), false, '不能重复开始');

  assert.equal(game.togglePause(), true);
  assert.equal(game.status, 'paused');
  const x = game.active.x;
  const y = game.active.y;
  assert.equal(game.moveLeft(), false);
  assert.equal(game.tick().type, 'idle');
  assert.equal(game.active.x, x);
  assert.equal(game.active.y, y);

  assert.equal(game.togglePause(), true);
  assert.equal(game.status, 'running');
  assert.equal(game.togglePause(), true);
  assert.equal(game.togglePause(), true);
  assert.equal(game.status, 'running');
});

test('左右移动与撞墙', () => {
  const game = new TetrisGame({ rng: () => 0 });
  game.start();
  place(game, 'T', 0, 3, 0);

  assert.equal(game.moveLeft(), true);
  assert.equal(game.active.x, 2);
  for (let i = 0; i < 10; i += 1) game.moveLeft();
  assert.equal(game.active.x, 0, '被左墙挡住');
  assert.equal(game.moveLeft(), false);

  for (let i = 0; i < 20; i += 1) game.moveRight();
  assert.equal(game.active.x, 7, 'T 宽 3 格，最右到第 7 列');
  assert.equal(game.moveRight(), false);
});

test('tick：下落一格；到底后锁定并生成下一块', () => {
  const game = new TetrisGame({ rng: () => 0 });
  game.start();
  place(game, 'T', 0, 3, 0);

  assert.deepEqual(game.tick(), { type: 'move' });
  assert.equal(game.active.y, 1);

  place(game, 'T', 0, 3, 18);
  const nextType = game.queue[0];
  const result = game.tick();
  assert.equal(result.type, 'lock');
  assert.equal(result.cleared, 0);
  assert.equal(result.over, false);
  assert.equal(game.board[18][4], 'T');
  assert.equal(game.board[19][3], 'T');
  assert.equal(game.board[19][5], 'T');
  assert.equal(game.active.type, nextType);
  assert.equal(game.active.y, 0);
  assert.equal(game.active.rotation, 0);
});

test('softDrop：下落一格加 1 分，到底锁定', () => {
  const game = new TetrisGame({ rng: () => 0 });
  game.start();
  place(game, 'T', 0, 3, 0);

  const result = game.softDrop();
  assert.equal(result.type, 'move');
  assert.equal(result.score, 1);
  assert.equal(game.score, 1);
  assert.equal(game.active.y, 1);

  place(game, 'T', 0, 3, 18);
  const locked = game.softDrop();
  assert.equal(locked.type, 'lock');
  assert.equal(locked.cleared, 0);
  assert.equal(game.board[19][4], 'T');
});

test('hardDrop：落到底、按距离计分并锁定', () => {
  const game = new TetrisGame({ rng: () => 0 });
  game.start();
  place(game, 'I', 0, 3, 0); // 初始朝向占据方阵第 1 行

  const result = game.hardDrop();
  assert.equal(result.type, 'lock');
  assert.equal(result.distance, 18);
  assert.equal(result.score, 36);
  assert.deepEqual(game.board[19].slice(3, 7), ['I', 'I', 'I', 'I']);
  assert.ok(game.board.slice(0, 19).every((row) => row.every((cell) => cell === null)));
  assert.notEqual(game.active, null);
});

test('消除一行：加 100 分并下移上方方块', () => {
  const game = new TetrisGame({ rng: () => 0 });
  game.start();
  fillRow(game, 19, [4, 5]);
  game.board[17][0] = 'T'; // 上面一行留一个方块，验证消行后整体下移
  place(game, 'O', 0, 4, 18);

  const result = game.tick();
  assert.equal(result.type, 'lock');
  assert.equal(result.cleared, 1);
  assert.equal(game.lines, 1);
  assert.equal(game.score, 100);
  assert.equal(game.level, 1);
  assert.equal(game.board[18][0], 'T', '消行后上面一行下移');
  assert.equal(game.board[19][4], 'O');
  assert.equal(game.board[19][5], 'O');
  assert.equal(game.board[18].slice(1).every((cell) => cell === null), true);
});

test('一次消除四行：加 800 分（Tetris 计分）', () => {
  const game = new TetrisGame({ rng: () => 0 });
  game.start();
  for (let y = 16; y < 20; y += 1) fillRow(game, y, [0]);
  place(game, 'I', 1, -2, 16); // 竖放的 I，占据第 0 列的第 16~19 行

  const result = game.tick();
  assert.equal(result.type, 'lock');
  assert.equal(result.cleared, 4);
  assert.equal(game.lines, 4);
  assert.equal(game.score, 800);
  assert.equal(game.level, 1);
  assert.ok(game.board.every((row) => row.every((cell) => cell === null)));
});

test('等级与下落速度：每 10 行升一级，速度递减并有上限', () => {
  const game = new TetrisGame();
  assert.equal(game.level, 1);
  assert.equal(game.dropMs, 800);
  game.lines = 9;
  assert.equal(game.level, 1);
  game.lines = 10;
  assert.equal(game.level, 2);
  assert.equal(game.dropMs, 730);
  game.lines = 100;
  assert.equal(game.level, 11);
  assert.equal(game.dropMs, 100);
  game.lines = 1000;
  assert.equal(game.dropMs, 100);
});

test('等级越高，消行得分越高', () => {
  const game = new TetrisGame({ rng: () => 0 });
  game.start();
  game.lines = 10; // 等级 2
  fillRow(game, 19, [4, 5]);
  place(game, 'O', 0, 4, 18);

  const result = game.tick();
  assert.equal(result.cleared, 1);
  assert.equal(game.score, 200);
  assert.equal(game.lines, 11);
  assert.equal(game.level, 2);
});

test('旋转：顺时针、逆时针，O 形不变', () => {
  const game = new TetrisGame({ rng: () => 0 });
  game.start();
  place(game, 'T', 0, 3, 0);

  assert.equal(game.rotateCW(), true);
  assert.equal(game.active.rotation, 1);
  assert.deepEqual(game.active.matrix, SHAPES.T[1]);

  assert.equal(game.rotateCCW(), true);
  assert.equal(game.active.rotation, 0);
  assert.deepEqual(game.active.matrix, SHAPES.T[0]);

  place(game, 'O', 0, 4, 0);
  assert.equal(game.rotateCW(), false);
  assert.equal(game.active.rotation, 0);
});

test('墙踢：贴左墙的竖 I 可以顺时针旋转并右移', () => {
  const game = new TetrisGame({ rng: () => 0 });
  game.start();
  place(game, 'I', 1, -2, 0); // 竖 I 位于第 0 列

  assert.equal(game.rotateCW(), true);
  assert.equal(game.active.rotation, 2);
  assert.equal(game.active.x, 0);
  assert.equal(game.collides(game.active.matrix, game.active.x, game.active.y), false);
});

test('旋转被挡住时保持原状', () => {
  const game = new TetrisGame({ rng: () => 0 });
  game.start();
  place(game, 'T', 0, 3, 17);
  // 堵住旋转后的落点：SRS 的 5 个墙踢候选位置都会碰撞或越界
  game.board[19][3] = 'X';
  game.board[19][4] = 'X';
  game.board[16][3] = 'X';
  assert.equal(game.collides(game.active.matrix, game.active.x, game.active.y), false);

  assert.equal(game.rotateCW(), false);
  assert.equal(game.active.rotation, 0);
  assert.equal(game.active.x, 3);
  assert.equal(game.active.y, 17);
});

test('ghostY：返回落点但不改变方块位置', () => {
  const game = new TetrisGame({ rng: () => 0 });
  game.start();
  place(game, 'T', 0, 3, 0);

  assert.equal(game.ghostY(), 18);
  assert.equal(game.active.y, 0);

  place(game, 'I', 0, 3, 0);
  assert.equal(game.ghostY(), 18);
});

test('hold：暂存、每块只能暂存一次、锁定后可再次暂存', () => {
  const game = new TetrisGame({ rng: () => 0 });
  game.start();
  const first = game.active.type;
  const upcoming = game.queue[0];

  assert.equal(game.hold(), true);
  assert.equal(game.holdType, first);
  assert.equal(game.active.type, upcoming);
  assert.equal(game.canHold, false);
  assert.equal(game.hold(), false);

  game.hardDrop();
  assert.equal(game.canHold, true);
  const beforeHold = game.active.type;

  assert.equal(game.hold(), true);
  assert.equal(game.holdType, beforeHold);
  assert.equal(game.active.type, first);
  assert.equal(game.active.rotation, 0);
  assert.equal(game.active.y, 0);
});

test('出生位置被占用时游戏结束', () => {
  const game = new TetrisGame({ rng: () => 0 });
  game.start();
  for (let y = 0; y < 4; y += 1) game.board[y].fill('X');

  game.spawnNext();
  assert.equal(game.status, 'over');
  assert.equal(game.moveLeft(), false);
  assert.equal(game.tick().type, 'idle');
  assert.equal(game.togglePause(), false);
});

test('锁定方块后若下一块无处可放也会结束', () => {
  const game = new TetrisGame({ rng: () => 0 });
  game.start();
  game.queue[0] = 'I'; // 下一块 I 的出生格（第 1 行第 3~6 列）被占用
  game.board[1][3] = 'X';
  place(game, 'T', 0, 3, 18);

  const result = game.tick();
  assert.equal(result.type, 'lock');
  assert.equal(result.over, true);
  assert.equal(game.status, 'over');
  assert.equal(game.moveLeft(), false);
});

test('非法棋盘尺寸或 rng 抛错', () => {
  assert.throws(() => new TetrisGame({ cols: 3, rows: 3 }), RangeError);
  assert.throws(() => new TetrisGame({ cols: 5.5, rows: 5 }), RangeError);
  assert.throws(() => new TetrisGame({ rng: 42 }), TypeError);
});

test('页面引用的资源存在', () => {
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  assert.match(html, /id="board"/);
  assert.match(html, /id="next"/);
  assert.match(html, /id="hold"/);
  assert.match(html, /src="\.\/tetris\.js"/);
  assert.match(html, /src="\.\/main\.js"/);
  assert.match(html, /href="\.\/style\.css"/);
  assert.ok(existsSync(new URL('./tetris.js', import.meta.url)));
  assert.ok(existsSync(new URL('./main.js', import.meta.url)));
  assert.ok(existsSync(new URL('./style.css', import.meta.url)));
});
