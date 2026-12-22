import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { COLS, ROWS, TYPES, SHAPES, TetrisGame, rotateMatrix } = require('./tetris.js');

function seededRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function cloneMatrix(matrix) {
  return matrix.map((row) => row.slice());
}

test('reset：初始状态正确，方块位于棋盘顶部', () => {
  const game = new TetrisGame({ rng: seededRng(1) });
  assert.equal(game.status, 'ready');
  assert.equal(game.score, 0);
  assert.equal(game.lines, 0);
  assert.equal(game.level, 1);
  assert.equal(game.board.length, ROWS);
  assert.ok(game.board.every((row) => row.length === COLS && row.every((cell) => cell === null)));
  assert.ok(TYPES.includes(game.current.type));
  assert.ok(TYPES.includes(game.nextType));
  assert.equal(game.current.y, 0);
  const ghostY = game.getGhostY();
  assert.ok(ghostY >= game.current.y);
  assert.equal(
    game.collides(game.current.matrix, game.current.x, ghostY),
    false,
    '落点本身必须合法',
  );
  assert.equal(
    game.collides(game.current.matrix, game.current.x, ghostY + 1),
    true,
    '落点再往下一格应被阻挡',
  );
});

test('7-bag 随机：每七个方块恰好包含七种类型', () => {
  const game = new TetrisGame({ rng: seededRng(7) });
  game.bag = [];
  const firstBag = Array.from({ length: 7 }, () => game.drawType());
  const secondBag = Array.from({ length: 7 }, () => game.drawType());
  assert.deepEqual([...firstBag].sort(), [...TYPES].sort());
  assert.deepEqual([...secondBag].sort(), [...TYPES].sort());
});

test('rotateMatrix：顺逆时针旋转可以还原', () => {
  const t = SHAPES.T;
  const clockwise = rotateMatrix(t, 1);
  assert.deepEqual(clockwise, [
    [0, 1, 0],
    [0, 1, 1],
    [0, 1, 0],
  ]);
  assert.deepEqual(rotateMatrix(t, -1), [
    [0, 1, 0],
    [1, 1, 0],
    [0, 1, 0],
  ]);
  assert.deepEqual(rotateMatrix(clockwise, -1), cloneMatrix(t));
});

test('start 与 move：开始前不能移动，左右边界会阻挡', () => {
  const game = new TetrisGame({ rng: seededRng(2) });
  assert.equal(game.move(1), false, '开始前不能移动');
  assert.equal(game.start(), true);
  assert.equal(game.start(), false, '不能重复开始');
  assert.equal(game.status, 'running');

  game.current.x = 0;
  assert.equal(game.move(-1), false);
  assert.equal(game.move(1), true);
  assert.equal(game.current.x, 1);

  game.current.x = game.cols - game.current.matrix[0].length;
  assert.equal(game.move(1), false);
  assert.equal(game.move(0), false, '只接受左右移动');
});

test('rotate：贴墙旋转时通过踢墙保持合法', () => {
  const game = new TetrisGame({ rng: seededRng(3) });
  game.start();
  const verticalI = rotateMatrix(SHAPES.I, 1);
  game.current = { type: 'I', matrix: verticalI, x: -2, y: 5 };
  assert.equal(game.collides(verticalI, -2, 5), false, '竖条应位于最左列');

  assert.equal(game.rotate(1), true);
  assert.equal(game.collides(game.current.matrix, game.current.x, game.current.y), false);
  assert.ok(game.current.x >= 0, '旋转后被踢回棋盘内');
});

test('softDrop：下落一格并加 1 分，触底锁定', () => {
  const game = new TetrisGame({ rng: seededRng(4) });
  game.start();
  game.current = { type: 'O', matrix: cloneMatrix(SHAPES.O), x: 4, y: 0 };

  const result = game.softDrop();
  assert.equal(result.type, 'move');
  assert.equal(game.current.y, 1);
  assert.equal(game.score, 1);

  game.current.y = game.rows - 2;
  const locked = game.softDrop();
  assert.ok(locked.type === 'lock' || locked.type === 'clear');
  assert.ok(game.board.some((row) => row.some((cell) => cell === 'O')));
});

test('hardDrop：直接落到底并锁定，按距离计分', () => {
  const game = new TetrisGame({ rng: seededRng(5) });
  game.start();
  const type = game.current.type;
  const nextType = game.nextType;

  const result = game.hardDrop();
  assert.ok(result.dropped > 0);
  assert.ok(result.type === 'lock' || result.type === 'clear');
  assert.equal(game.score, result.dropped * 2);
  assert.equal(game.current.type, nextType);
  assert.ok(game.nextType, '锁定后应生成新的下一个方块');
  assert.ok(game.board[ROWS - 1].some((cell) => cell === type), '方块应贴住底部');
});

test('消行：填满一行后清除并计分', () => {
  const game = new TetrisGame({ rng: seededRng(6) });
  game.start();
  for (let x = 0; x < COLS; x += 1) {
    if (x < 3 || x > 6) game.board[ROWS - 1][x] = 'T';
  }
  game.current = { type: 'I', matrix: cloneMatrix(SHAPES.I), x: 3, y: ROWS - 2 };

  const result = game.hardDrop();
  assert.equal(result.type, 'clear');
  assert.equal(result.linesCleared, 1);
  assert.equal(game.lines, 1);
  assert.equal(game.score, 100);
  assert.ok(game.board[ROWS - 1].every((cell) => cell === null), '满行被清除，空行补到顶部');
  assert.ok(game.board[0].every((cell) => cell === null), '顶部补入新的空行');
});

test('一次消除四行：按 800 分计分', () => {
  const game = new TetrisGame({ rng: seededRng(8) });
  game.start();
  for (let y = ROWS - 4; y < ROWS; y += 1) {
    for (let x = 1; x < COLS; x += 1) game.board[y][x] = 'J';
  }
  const verticalI = rotateMatrix(SHAPES.I, 1);
  game.current = { type: 'I', matrix: verticalI, x: -2, y: ROWS - 4 };

  const result = game.hardDrop();
  assert.equal(result.type, 'clear');
  assert.equal(result.linesCleared, 4);
  assert.equal(game.lines, 4);
  assert.equal(game.score, 800);
  assert.ok(game.board.every((row) => row.every((cell) => cell === null)));
});

test('等级：每消除十行升一级，加速有下限', () => {
  const game = new TetrisGame({ rng: seededRng(9) });
  assert.equal(game.tickMs, 800);
  game.score = 0;
  game.lines = 9;
  game.start();
  for (let x = 0; x < COLS; x += 1) {
    if (x < 3 || x > 6) game.board[ROWS - 1][x] = 'T';
  }
  game.current = { type: 'I', matrix: cloneMatrix(SHAPES.I), x: 3, y: ROWS - 2 };

  const result = game.hardDrop();
  assert.equal(result.type, 'clear');
  assert.equal(game.lines, 10);
  assert.equal(game.level, 2);
  assert.equal(game.score, 100, '按消除时的等级 1 计分');
  assert.equal(game.tickMs, 730);

  game.level = 100;
  assert.equal(game.tickMs, 100, '下落间隔有 100ms 下限');
});

test('新方块生成位置被占用时游戏结束', () => {
  const game = new TetrisGame({ rng: seededRng(10) });
  game.start();
  game.nextType = 'O';
  game.board[0][4] = 'T';
  game.board[1][5] = 'T';
  game.current = { type: 'I', matrix: cloneMatrix(SHAPES.I), x: 3, y: ROWS - 2 };

  const result = game.hardDrop();
  assert.deepEqual(result, {
    type: 'over',
    reason: 'spawn',
    linesCleared: 0,
    score: 0,
    dropped: 0,
  });
  assert.equal(game.status, 'over');
  assert.equal(game.current, null);
  assert.equal(game.move(1), false, '结束后不能移动');
  assert.equal(game.getGhostY(), null);
  assert.equal(game.step().type, 'idle');
});

test('暂停与恢复：暂停时不接受操作也不下落', () => {
  const game = new TetrisGame({ rng: seededRng(11) });
  game.start();
  assert.equal(game.togglePause(), true);
  assert.equal(game.status, 'paused');
  const before = { x: game.current.x, y: game.current.y };

  assert.equal(game.move(1), false);
  assert.equal(game.step().type, 'idle');
  assert.deepEqual({ x: game.current.x, y: game.current.y }, before);

  assert.equal(game.togglePause(), true);
  assert.equal(game.status, 'running');
  assert.equal(game.step().type, 'move');
  assert.equal(game.current.y, before.y + 1);
});

test('棋盘尺寸或随机函数非法时抛错', () => {
  assert.throws(() => new TetrisGame({ cols: 3, rows: 20 }), RangeError);
  assert.throws(() => new TetrisGame({ cols: 10, rows: 5.5 }), RangeError);
  assert.throws(() => new TetrisGame({ rng: null }), TypeError);
});

test('页面引用的资源存在', () => {
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  assert.match(html, /id="board"/);
  assert.match(html, /id="next"/);
  assert.match(html, /src="\.\/tetris\.js"/);
  assert.match(html, /src="\.\/main\.js"/);
  assert.match(html, /href="\.\/style\.css"/);
  assert.ok(existsSync(new URL('./tetris.js', import.meta.url)));
  assert.ok(existsSync(new URL('./main.js', import.meta.url)));
  assert.ok(existsSync(new URL('./style.css', import.meta.url)));
});
