import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { SnakeGame } = require('./snake.js');

test('reset：初始状态正确，食物不在蛇身上', () => {
  const game = new SnakeGame({ rng: () => 0 });
  assert.equal(game.status, 'ready');
  assert.equal(game.score, 0);
  assert.equal(game.direction, 'right');
  assert.equal(game.snake.length, 3);
  assert.deepEqual(game.snake[0], { x: 10, y: 10 });
  assert.deepEqual(game.food, { x: 0, y: 0 });
  assert.ok(!game.snake.some((s) => s.x === game.food.x && s.y === game.food.y));
});

test('turn：接受有效转向，拒绝反向与重复方向', () => {
  const game = new SnakeGame({ rng: () => 0 });
  assert.equal(game.turn('left'), false, '不能直接反向');
  assert.equal(game.turn('right'), false, '同向无需转向');
  assert.equal(game.turn('up'), true);
  assert.equal(game.status, 'running');
  assert.equal(game.turn('down'), false, '不能对排队中的方向反向');
  assert.equal(game.turn('left'), true, '可以先上再左');

  game.step();
  assert.equal(game.direction, 'up');
  assert.deepEqual(game.snake[0], { x: 10, y: 9 });

  game.step();
  assert.equal(game.direction, 'left');
  assert.deepEqual(game.snake[0], { x: 9, y: 9 });
  assert.equal(game.snake.length, 3);
});

test('step：前进时长度不变，尾巴被移除', () => {
  const game = new SnakeGame({ rng: () => 0 });
  game.turn('up');
  const before = game.snake.map((s) => ({ ...s }));

  const result = game.step();
  assert.equal(result.type, 'move');
  assert.equal(game.snake.length, before.length);
  assert.deepEqual(game.snake[0], { x: 10, y: 9 });
  assert.deepEqual(game.snake.at(-1), before.at(-2));
});

test('吃食物：加 1 分、变长，并重新生成食物', () => {
  const game = new SnakeGame({ rng: () => 0 });
  game.turn('up');
  game.food = { x: 10, y: 9 };

  const result = game.step();
  assert.equal(result.type, 'eat');
  assert.equal(game.score, 1);
  assert.equal(game.snake.length, 4);
  assert.deepEqual(game.snake[0], { x: 10, y: 9 });
  assert.ok(game.food);
  assert.ok(!game.snake.some((s) => s.x === game.food.x && s.y === game.food.y));
});

test('撞墙：游戏结束', () => {
  const game = new SnakeGame({ rng: () => 0 });
  game.status = 'running';
  game.snake = [
    { x: 19, y: 5 },
    { x: 18, y: 5 },
    { x: 17, y: 5 },
  ];
  game.direction = 'right';

  const result = game.step();
  assert.deepEqual(result, { type: 'over', reason: 'wall' });
  assert.equal(game.status, 'over');
});

test('撞到自己：游戏结束', () => {
  const game = new SnakeGame({ rng: () => 0 });
  game.status = 'running';
  game.snake = [
    { x: 5, y: 5 },
    { x: 4, y: 5 },
    { x: 4, y: 6 },
    { x: 5, y: 6 },
    { x: 6, y: 6 },
  ];
  game.direction = 'down';
  game.food = { x: 0, y: 0 };

  const result = game.step();
  assert.deepEqual(result, { type: 'over', reason: 'self' });
  assert.equal(game.status, 'over');
  assert.equal(game.turn('up'), false, '结束后不能再转向');
});

test('追尾：尾巴移走的格子可以进入', () => {
  const game = new SnakeGame({ rng: () => 0 });
  game.status = 'running';
  game.snake = [
    { x: 5, y: 5 },
    { x: 4, y: 5 },
    { x: 4, y: 6 },
    { x: 5, y: 6 },
  ];
  game.direction = 'down';
  game.food = { x: 0, y: 0 };

  const result = game.step();
  assert.equal(result.type, 'move');
  assert.deepEqual(game.snake[0], { x: 5, y: 6 });
  assert.equal(game.status, 'running');
});

test('暂停与恢复：暂停时不前进', () => {
  const game = new SnakeGame({ rng: () => 0 });
  game.turn('up');

  assert.equal(game.togglePause(), true);
  assert.equal(game.status, 'paused');
  const head = { ...game.snake[0] };
  assert.equal(game.step().type, 'idle');
  assert.deepEqual(game.snake[0], head);

  assert.equal(game.togglePause(), true);
  assert.equal(game.status, 'running');
  game.step();
  assert.deepEqual(game.snake[0], { x: 10, y: 9 });
});

test('填满棋盘：获胜', () => {
  const game = new SnakeGame({ cols: 4, rows: 4, rng: () => 0 });
  game.status = 'running';
  game.direction = 'left';
  game.food = { x: 0, y: 3 };
  game.snake = [
    { x: 1, y: 3 },
    { x: 2, y: 3 },
    { x: 3, y: 3 },
    { x: 3, y: 2 },
    { x: 2, y: 2 },
    { x: 1, y: 2 },
    { x: 0, y: 2 },
    { x: 0, y: 1 },
    { x: 1, y: 1 },
    { x: 2, y: 1 },
    { x: 3, y: 1 },
    { x: 3, y: 0 },
    { x: 2, y: 0 },
    { x: 1, y: 0 },
    { x: 0, y: 0 },
  ];

  const result = game.step();
  assert.equal(result.type, 'won');
  assert.equal(game.status, 'won');
  assert.equal(game.score, 1);
  assert.equal(game.snake.length, 16);
  assert.equal(game.food, null);
  assert.equal(game.spawnFood(), null);
});

test('分数越高速度越快，但有下限', () => {
  const game = new SnakeGame();
  assert.equal(game.tickMs, 150);
  game.score = 1;
  assert.equal(game.tickMs, 145);
  game.score = 1000;
  assert.equal(game.tickMs, 70);
});

test('棋盘尺寸非法时抛错', () => {
  assert.throws(() => new SnakeGame({ cols: 3, rows: 3 }), RangeError);
  assert.throws(() => new SnakeGame({ cols: 5.5, rows: 5 }), RangeError);
});

test('页面引用的资源存在', () => {
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  assert.match(html, /id="board"/);
  assert.match(html, /src="\.\/snake\.js"/);
  assert.match(html, /src="\.\/main\.js"/);
  assert.match(html, /href="\.\/style\.css"/);
  assert.ok(existsSync(new URL('./snake.js', import.meta.url)));
  assert.ok(existsSync(new URL('./main.js', import.meta.url)));
  assert.ok(existsSync(new URL('./style.css', import.meta.url)));
});
