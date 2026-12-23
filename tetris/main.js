const { TetrisGame, COLORS } = window.TetrisGameApi;

const canvas = document.querySelector('#board');
const ctx = canvas.getContext('2d');
const nextCanvas = document.querySelector('#next');
const nextCtx = nextCanvas.getContext('2d');
const scoreEl = document.querySelector('#score');
const bestEl = document.querySelector('#best');
const levelEl = document.querySelector('#level');
const linesEl = document.querySelector('#lines');
const overlayEl = document.querySelector('#overlay');
const overlayTitleEl = document.querySelector('#overlay-title');
const overlayTextEl = document.querySelector('#overlay-text');
const pauseBtn = document.querySelector('#pause');
const restartBtn = document.querySelector('#restart');

const CELL = 30;
const PREVIEW_CELL = 20;
const PREVIEW_WIDTH = 120;
const PREVIEW_HEIGHT = 90;
const BEST_KEY = 'tetris-best-score';

const game = new TetrisGame();
const boardWidth = game.cols * CELL;
const boardHeight = game.rows * CELL;

let best = readBestScore();
let accumulator = 0;
let lastFrame = performance.now();
let lastSnapshot = '';
let lastNextType = null;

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

function configureCanvas(targetCanvas, targetCtx, width, height) {
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  targetCanvas.width = Math.round(width * ratio);
  targetCanvas.height = Math.round(height * ratio);
  targetCtx.setTransform(ratio, 0, 0, ratio, 0, 0);
}

function resizeCanvases() {
  configureCanvas(canvas, ctx, boardWidth, boardHeight);
  configureCanvas(nextCanvas, nextCtx, PREVIEW_WIDTH, PREVIEW_HEIGHT);
  lastNextType = null;
}

function roundedRect(targetCtx, x, y, width, height, radius) {
  targetCtx.beginPath();
  targetCtx.moveTo(x + radius, y);
  targetCtx.arcTo(x + width, y, x + width, y + height, radius);
  targetCtx.arcTo(x + width, y + height, x, y + height, radius);
  targetCtx.arcTo(x, y + height, x, y, radius);
  targetCtx.arcTo(x, y, x + width, y, radius);
  targetCtx.closePath();
}

function drawBlock(targetCtx, x, y, size, color, glow = false) {
  const inset = size >= 28 ? 2 : 1.5;
  const radius = Math.max(3, size * 0.16);

  targetCtx.save();
  if (glow) {
    targetCtx.shadowColor = color;
    targetCtx.shadowBlur = 14;
  }
  targetCtx.fillStyle = color;
  roundedRect(targetCtx, x + inset, y + inset, size - inset * 2, size - inset * 2, radius);
  targetCtx.fill();
  targetCtx.restore();

  targetCtx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  roundedRect(
    targetCtx,
    x + inset + 3,
    y + inset + 3,
    Math.max(2, size - inset * 2 - 6),
    Math.max(2, size * 0.12),
    2,
  );
  targetCtx.fill();

  targetCtx.strokeStyle = 'rgba(3, 10, 18, 0.45)';
  targetCtx.lineWidth = 1;
  roundedRect(targetCtx, x + inset, y + inset, size - inset * 2, size - inset * 2, radius);
  targetCtx.stroke();
}

function drawGhostCell(targetCtx, x, y, size, color) {
  const inset = 4;
  const radius = 5;
  targetCtx.save();
  targetCtx.globalAlpha = 0.12;
  targetCtx.fillStyle = color;
  roundedRect(targetCtx, x + inset, y + inset, size - inset * 2, size - inset * 2, radius);
  targetCtx.fill();

  targetCtx.globalAlpha = 0.55;
  targetCtx.strokeStyle = color;
  targetCtx.lineWidth = 1.5;
  roundedRect(targetCtx, x + inset, y + inset, size - inset * 2, size - inset * 2, radius);
  targetCtx.stroke();
  targetCtx.restore();
}

function drawBoard() {
  ctx.clearRect(0, 0, boardWidth, boardHeight);

  ctx.fillStyle = '#07111f';
  ctx.fillRect(0, 0, boardWidth, boardHeight);

  for (let y = 0; y < game.rows; y += 1) {
    for (let x = 0; x < game.cols; x += 1) {
      if ((x + y) % 2 === 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.022)';
        ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
      }
    }
  }

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.055)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 1; x < game.cols; x += 1) {
    ctx.moveTo(x * CELL + 0.5, 0);
    ctx.lineTo(x * CELL + 0.5, boardHeight);
  }
  for (let y = 1; y < game.rows; y += 1) {
    ctx.moveTo(0, y * CELL + 0.5);
    ctx.lineTo(boardWidth, y * CELL + 0.5);
  }
  ctx.stroke();

  if (game.status !== 'over' && game.active) {
    for (const cell of game.ghostCells()) {
      if (cell.y < 0) continue;
      drawGhostCell(
        ctx,
        cell.x * CELL,
        cell.y * CELL,
        CELL,
        COLORS[cell.type],
      );
    }
  }

  for (let y = 0; y < game.rows; y += 1) {
    for (let x = 0; x < game.cols; x += 1) {
      const type = game.board[y][x];
      if (type) drawBlock(ctx, x * CELL, y * CELL, CELL, COLORS[type]);
    }
  }

  if (game.status !== 'over' && game.active) {
    for (const cell of game.getCells()) {
      if (cell.y < 0) continue;
      drawBlock(ctx, cell.x * CELL, cell.y * CELL, CELL, COLORS[cell.type], true);
    }
  }
}

function drawNext() {
  nextCtx.clearRect(0, 0, PREVIEW_WIDTH, PREVIEW_HEIGHT);
  if (!game.nextType) return;

  const cells = game.getCells({ type: game.nextType, rotation: 0, x: 0, y: 0 });
  const minX = Math.min(...cells.map((cell) => cell.x));
  const maxX = Math.max(...cells.map((cell) => cell.x));
  const minY = Math.min(...cells.map((cell) => cell.y));
  const maxY = Math.max(...cells.map((cell) => cell.y));
  const width = (maxX - minX + 1) * PREVIEW_CELL;
  const height = (maxY - minY + 1) * PREVIEW_CELL;
  const offsetX = (PREVIEW_WIDTH - width) / 2 - minX * PREVIEW_CELL;
  const offsetY = (PREVIEW_HEIGHT - height) / 2 - minY * PREVIEW_CELL;

  for (const cell of cells) {
    drawBlock(
      nextCtx,
      offsetX + cell.x * PREVIEW_CELL,
      offsetY + cell.y * PREVIEW_CELL,
      PREVIEW_CELL,
      COLORS[cell.type],
    );
  }
}

function overlayInfo() {
  switch (game.status) {
    case 'ready':
      return { title: '俄罗斯方块', text: '按方向键或 WASD 开始' };
    case 'paused':
      return { title: '已暂停', text: '按 P / Esc 或点击“继续”' };
    case 'over':
      return { title: '游戏结束', text: `得分 ${game.score} · 按 R 重新开始` };
    default:
      return null;
  }
}

function syncUI() {
  const snapshot = `${game.status}|${game.score}|${best}|${game.level}|${game.lines}|${game.nextType}`;
  if (snapshot === lastSnapshot) return;
  lastSnapshot = snapshot;

  scoreEl.textContent = String(game.score);
  bestEl.textContent = String(best);
  levelEl.textContent = String(game.level);
  linesEl.textContent = String(game.lines);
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
  lastNextType = null;
}

function startIfReady() {
  if (game.status !== 'ready') return;
  game.start();
  accumulator = 0;
}

function frame(now) {
  const delta = Math.max(0, Math.min(now - lastFrame, 250));
  lastFrame = now;

  if (game.status === 'running') {
    accumulator += delta;
    while (accumulator >= game.dropIntervalMs && game.status === 'running') {
      accumulator -= game.dropIntervalMs;
      game.tick();
    }
    if (game.status !== 'running') accumulator = 0;
  } else {
    accumulator = 0;
  }

  updateBest();
  drawBoard();
  if (game.nextType !== lastNextType) {
    drawNext();
    lastNextType = game.nextType;
  }
  syncUI();
  requestAnimationFrame(frame);
}

window.addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;

  const key = event.key.toLowerCase();

  if (key === 'r') {
    event.preventDefault();
    if (!event.repeat) restart();
    return;
  }

  if (key === 'p' || key === 'escape') {
    event.preventDefault();
    if (!event.repeat && (game.status === 'running' || game.status === 'paused')) {
      game.togglePause();
      accumulator = 0;
    }
    return;
  }

  if (key === ' ' || key === 'spacebar' || event.code === 'Space') {
    event.preventDefault();
    if (event.repeat) return;
    if (game.status === 'ready') {
      startIfReady();
    } else if (game.status === 'paused') {
      game.togglePause();
      accumulator = 0;
    } else if (game.status === 'running') {
      game.hardDrop();
      accumulator = 0;
      updateBest();
    } else if (game.status === 'over') {
      restart();
    }
    return;
  }

  if (game.status === 'over') return;

  let handled = true;
  switch (key) {
    case 'arrowleft':
    case 'a':
      startIfReady();
      game.move(-1);
      break;
    case 'arrowright':
    case 'd':
      startIfReady();
      game.move(1);
      break;
    case 'arrowdown':
    case 's':
      startIfReady();
      game.softDrop();
      accumulator = 0;
      updateBest();
      break;
    case 'arrowup':
    case 'w':
    case 'x':
      startIfReady();
      game.rotate(1);
      break;
    case 'z':
      startIfReady();
      game.rotate(-1);
      break;
    default:
      handled = false;
  }

  if (handled) event.preventDefault();
});

pauseBtn.addEventListener('click', () => {
  game.togglePause();
  accumulator = 0;
  pauseBtn.blur();
});

restartBtn.addEventListener('click', () => {
  restart();
  restartBtn.blur();
});

window.addEventListener('resize', resizeCanvases);

// 方便在控制台调试和做自动化检查。
window.tetrisGame = game;

resizeCanvases();
drawNext();
syncUI();
requestAnimationFrame(frame);
