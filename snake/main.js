const { SnakeGame, DIRECTIONS } = window.SnakeGameApi;

const canvas = document.querySelector('#board');
const ctx = canvas.getContext('2d');
const scoreEl = document.querySelector('#score');
const bestEl = document.querySelector('#best');
const overlayEl = document.querySelector('#overlay');
const overlayTitleEl = document.querySelector('#overlay-title');
const overlayTextEl = document.querySelector('#overlay-text');
const pauseBtn = document.querySelector('#pause');
const restartBtn = document.querySelector('#restart');

const CELL = 24;
const BEST_KEY = 'snake-best-score';

const game = new SnakeGame();
const boardWidth = game.cols * CELL;
const boardHeight = game.rows * CELL;

let best = readBestScore();
let accumulator = 0;
let lastFrame = performance.now();
let lastSnapshot = '';

function readBestScore() {
  try {
    const value = Number(localStorage.getItem(BEST_KEY));
    return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
  } catch {
    return 0;
  }
}

function saveBestScore(value) {
  try {
    localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // 无痕模式等禁用 localStorage 的环境下忽略即可。
  }
}

function updateBest() {
  if (game.score > best) {
    best = game.score;
    saveBestScore(best);
  }
}

function resizeCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(boardWidth * dpr);
  canvas.height = Math.round(boardHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function roundedRect(x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

function draw(time) {
  ctx.clearRect(0, 0, boardWidth, boardHeight);

  ctx.fillStyle = '#0b1b14';
  ctx.fillRect(0, 0, boardWidth, boardHeight);

  for (let y = 0; y < game.rows; y += 1) {
    for (let x = 0; x < game.cols; x += 1) {
      if ((x + y) % 2 === 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
        ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
      }
    }
  }

  // 食物
  if (game.food) {
    const cx = game.food.x * CELL + CELL / 2;
    const cy = game.food.y * CELL + CELL / 2;
    const pulse = 1 + Math.sin(time / 220) * 0.07;

    ctx.save();
    ctx.shadowColor = 'rgba(248, 113, 113, 0.75)';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#f87171';
    ctx.beginPath();
    ctx.arc(cx, cy, (CELL / 2 - 4) * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#4ade80';
    ctx.beginPath();
    ctx.ellipse(cx + 4, cy - CELL / 2 + 3, 4, 2, -Math.PI / 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // 蛇：从尾到头绘制，让头部在最上层
  for (let i = game.snake.length - 1; i >= 0; i -= 1) {
    const segment = game.snake[i];
    const ratio = game.snake.length > 1 ? i / (game.snake.length - 1) : 0;
    const lightness = 62 - ratio * 24;
    const inset = i === 0 ? 1.5 : 2.5;

    ctx.fillStyle = i === 0 ? '#86efac' : `hsl(142, 55%, ${lightness}%)`;
    roundedRect(
      segment.x * CELL + inset,
      segment.y * CELL + inset,
      CELL - inset * 2,
      CELL - inset * 2,
      6,
    );
    ctx.fill();

    if (i === 0) {
      const dir = DIRECTIONS[game.direction];
      const centerX = segment.x * CELL + CELL / 2;
      const centerY = segment.y * CELL + CELL / 2;
      const perpendicularX = -dir.y;
      const perpendicularY = dir.x;

      ctx.fillStyle = '#0b1b14';
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(
          centerX + dir.x * 5 + perpendicularX * 4.5 * side,
          centerY + dir.y * 5 + perpendicularY * 4.5 * side,
          2.1,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
  }
}

function overlayInfo() {
  switch (game.status) {
    case 'ready':
      return { title: '贪吃蛇', text: '按方向键或 WASD 开始' };
    case 'paused':
      return { title: '已暂停', text: '按空格键或点击“继续”' };
    case 'over':
      return { title: '游戏结束', text: `得分 ${game.score} · 按空格键重新开始` };
    case 'won':
      return { title: '你赢了！', text: '棋盘已填满 · 按空格键重新开始' };
    default:
      return null;
  }
}

function syncUI() {
  const snapshot = `${game.status}|${game.score}|${best}`;
  if (snapshot === lastSnapshot) return;
  lastSnapshot = snapshot;

  scoreEl.textContent = String(game.score);
  bestEl.textContent = String(best);
  document.body.dataset.status = game.status;

  const info = overlayInfo();
  if (info) {
    overlayTitleEl.textContent = info.title;
    overlayTextEl.textContent = info.text;
    overlayEl.hidden = false;
  } else {
    overlayEl.hidden = true;
  }

  pauseBtn.textContent = game.status === 'paused' ? '继续' : '暂停';
  pauseBtn.disabled = !(game.status === 'running' || game.status === 'paused');
  pauseBtn.setAttribute('aria-label', game.status === 'paused' ? '继续游戏' : '暂停游戏');
}

function restart() {
  game.reset();
  accumulator = 0;
  lastFrame = performance.now();
}

function frame(now) {
  const delta = Math.max(0, Math.min(now - lastFrame, 250));
  lastFrame = now;

  if (game.status === 'running') {
    accumulator += delta;
    while (accumulator >= game.tickMs && game.status === 'running') {
      accumulator -= game.tickMs;
      const outcome = game.step();
      if (outcome.type === 'eat' || outcome.type === 'over' || outcome.type === 'won') {
        updateBest();
      }
    }
    if (game.status !== 'running') accumulator = 0;
  } else {
    accumulator = 0;
  }

  draw(now);
  syncUI();
  requestAnimationFrame(frame);
}

const KEY_DIRECTIONS = {
  arrowup: 'up',
  arrowdown: 'down',
  arrowleft: 'left',
  arrowright: 'right',
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
};

window.addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;

  const key = event.key.toLowerCase();
  const direction = KEY_DIRECTIONS[key];

  if (direction) {
    event.preventDefault();
    if (game.status === 'over' || game.status === 'won') restart();
    game.turn(direction);
    return;
  }

  if (key === ' ' || key === 'spacebar' || event.code === 'Space') {
    event.preventDefault();
    if (event.repeat) return;
    if (game.status === 'running' || game.status === 'paused') game.togglePause();
    else if (game.status === 'over' || game.status === 'won') restart();
    return;
  }

  if (key === 'r') {
    event.preventDefault();
    restart();
  }
});

pauseBtn.addEventListener('click', () => {
  game.togglePause();
  pauseBtn.blur();
});

restartBtn.addEventListener('click', () => {
  restart();
  restartBtn.blur();
});

// 触摸滑动 / 鼠标拖动也可以转向
let swipeStart = null;

canvas.addEventListener('pointerdown', (event) => {
  swipeStart = { x: event.clientX, y: event.clientY };
});

window.addEventListener('pointerup', (event) => {
  if (!swipeStart) return;
  const dx = event.clientX - swipeStart.x;
  const dy = event.clientY - swipeStart.y;
  swipeStart = null;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;

  let direction;
  if (Math.abs(dx) > Math.abs(dy)) direction = dx > 0 ? 'right' : 'left';
  else direction = dy > 0 ? 'down' : 'up';

  if (game.status === 'over' || game.status === 'won') restart();
  game.turn(direction);
});

window.addEventListener('resize', resizeCanvas);

// 方便在控制台调试和做自动化检查。
window.snakeGame = game;

resizeCanvas();
requestAnimationFrame(frame);
