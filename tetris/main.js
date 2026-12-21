const { TetrisGame, SHAPES, COLS, ROWS } = window.TetrisGameApi;

const canvas = document.querySelector('#board');
const nextCanvas = document.querySelector('#next');
const holdCanvas = document.querySelector('#hold');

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
const BOARD_W = COLS * CELL;
const BOARD_H = ROWS * CELL;
const NEXT_SLOTS = 3;
const PREVIEW_W = 96;
const PREVIEW_H = 120;
const HOLD_H = 40;
const PREVIEW_CELL = 12;
const BEST_KEY = 'tetris-best-score';

const COLORS = {
  I: '#22d3ee',
  O: '#facc15',
  T: '#a78bfa',
  S: '#4ade80',
  Z: '#f87171',
  J: '#60a5fa',
  L: '#fb923c',
};

const game = new TetrisGame();
let best = readBestScore();
let accumulator = 0;
let lastFrame = performance.now();
let lastSnapshot = '';

let ctx = fitCanvas(canvas, BOARD_W, BOARD_H);
let nextCtx = fitCanvas(nextCanvas, PREVIEW_W, PREVIEW_H);
let holdCtx = fitCanvas(holdCanvas, PREVIEW_W, HOLD_H);

function fitCanvas(el, width, height) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  el.width = Math.round(width * dpr);
  el.height = Math.round(height * dpr);
  const context = el.getContext('2d');
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  return context;
}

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

function roundedRect(context, x, y, width, height, radius) {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.arcTo(x + width, y, x + width, y + height, radius);
  context.arcTo(x + width, y + height, x, y + height, radius);
  context.arcTo(x, y + height, x, y, radius);
  context.arcTo(x, y, x + width, y, radius);
  context.closePath();
}

function drawBlock(context, px, py, size, color, ghost = false) {
  const inset = Math.max(1, size * 0.05);
  const x = px + inset;
  const y = py + inset;
  const w = size - inset * 2;
  const h = size - inset * 2;
  const radius = Math.max(2, size * 0.18);

  if (ghost) {
    context.save();
    context.globalAlpha = 0.2;
    context.fillStyle = color;
    roundedRect(context, x, y, w, h, radius);
    context.fill();
    context.globalAlpha = 0.6;
    context.strokeStyle = color;
    context.lineWidth = Math.max(1, size * 0.05);
    roundedRect(context, x, y, w, h, radius);
    context.stroke();
    context.restore();
    return;
  }

  context.fillStyle = color;
  roundedRect(context, x, y, w, h, radius);
  context.fill();

  // 顶部高光
  context.fillStyle = 'rgba(255, 255, 255, 0.24)';
  roundedRect(context, x + w * 0.16, y + h * 0.12, w * 0.68, h * 0.2, radius * 0.5);
  context.fill();

  context.strokeStyle = 'rgba(4, 10, 18, 0.55)';
  context.lineWidth = 1;
  roundedRect(context, x, y, w, h, radius);
  context.stroke();
}

function drawMatrix(context, matrix, originX, originY, size, ghost = false) {
  for (let row = 0; row < matrix.length; row += 1) {
    for (let col = 0; col < matrix[row].length; col += 1) {
      const cell = matrix[row][col];
      if (!cell) continue;
      drawBlock(
        context,
        (originX + col) * size,
        (originY + row) * size,
        size,
        COLORS[cell] || '#94a3b8',
        ghost,
      );
    }
  }
}

function drawBoard() {
  ctx.clearRect(0, 0, BOARD_W, BOARD_H);
  ctx.fillStyle = '#081726';
  ctx.fillRect(0, 0, BOARD_W, BOARD_H);

  // 网格
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
  ctx.lineWidth = 1;
  for (let x = 1; x < COLS; x += 1) {
    ctx.beginPath();
    ctx.moveTo(x * CELL + 0.5, 0);
    ctx.lineTo(x * CELL + 0.5, BOARD_H);
    ctx.stroke();
  }
  for (let y = 1; y < ROWS; y += 1) {
    ctx.beginPath();
    ctx.moveTo(0, y * CELL + 0.5);
    ctx.lineTo(BOARD_W, y * CELL + 0.5);
    ctx.stroke();
  }

  // 已固定的方块
  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      const cell = game.board[y][x];
      if (cell) drawBlock(ctx, x * CELL, y * CELL, CELL, COLORS[cell] || '#94a3b8');
    }
  }

  const showPiece = game.active && game.status !== 'over';
  if (showPiece) {
    if (game.status !== 'ready') {
      const ghostY = game.ghostY();
      if (ghostY !== game.active.y) {
        drawMatrix(ctx, game.active.matrix, game.active.x, ghostY, CELL, true);
      }
    }
    drawMatrix(ctx, game.active.matrix, game.active.x, game.active.y, CELL);
  }
}

function drawPreviewPiece(context, type, centerX, centerY, cell) {
  const matrix = SHAPES[type][0];
  let minX = matrix[0].length;
  let maxX = -1;
  let minY = matrix.length;
  let maxY = -1;

  for (let y = 0; y < matrix.length; y += 1) {
    for (let x = 0; x < matrix[y].length; x += 1) {
      if (!matrix[y][x]) continue;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  }
  if (maxX < 0) return;

  const width = (maxX - minX + 1) * cell;
  const height = (maxY - minY + 1) * cell;
  const originX = centerX - width / 2 - minX * cell;
  const originY = centerY - height / 2 - minY * cell;

  for (let y = 0; y < matrix.length; y += 1) {
    for (let x = 0; x < matrix[y].length; x += 1) {
      if (!matrix[y][x]) continue;
      drawBlock(context, originX + x * cell, originY + y * cell, cell, COLORS[type]);
    }
  }
}

function drawSide() {
  nextCtx.clearRect(0, 0, PREVIEW_W, PREVIEW_H);
  const slotHeight = PREVIEW_H / NEXT_SLOTS;
  for (let i = 0; i < NEXT_SLOTS; i += 1) {
    const type = game.queue[i];
    if (!type) continue;
    drawPreviewPiece(nextCtx, type, PREVIEW_W / 2, slotHeight * i + slotHeight / 2, PREVIEW_CELL);
  }

  holdCtx.clearRect(0, 0, PREVIEW_W, HOLD_H);
  if (game.holdType) {
    const showDim = game.status === 'running' && !game.canHold;
    holdCtx.save();
    holdCtx.globalAlpha = showDim ? 0.45 : 1;
    drawPreviewPiece(holdCtx, game.holdType, PREVIEW_W / 2, HOLD_H / 2, PREVIEW_CELL);
    holdCtx.restore();
  } else {
    holdCtx.fillStyle = 'rgba(138, 163, 155, 0.55)';
    holdCtx.font = '13px ui-sans-serif, system-ui, sans-serif';
    holdCtx.textAlign = 'center';
    holdCtx.textBaseline = 'middle';
    holdCtx.fillText('空', PREVIEW_W / 2, HOLD_H / 2);
  }
}

function overlayInfo() {
  switch (game.status) {
    case 'ready':
      return { title: '俄罗斯方块', text: '按 Enter 或方向键开始' };
    case 'paused':
      return { title: '已暂停', text: '按 P 或点击“继续”' };
    case 'over':
      return { title: '游戏结束', text: `得分 ${game.score} · 按 Enter 重新开始` };
    default:
      return null;
  }
}

function syncUI() {
  const snapshot = [game.status, game.score, best, game.level, game.lines].join('|');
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
}

function startGame() {
  if (game.status === 'ready') {
    game.start();
    accumulator = 0;
  }
}

function softDrop() {
  const result = game.softDrop();
  if (result.type === 'lock') accumulator = 0;
  return result;
}

function hardDrop() {
  const result = game.hardDrop();
  if (result.type === 'lock') accumulator = 0;
  return result;
}

function togglePause() {
  if (game.togglePause()) accumulator = 0;
}

function frame(now) {
  const delta = Math.max(0, Math.min(now - lastFrame, 250));
  lastFrame = now;

  if (game.status === 'running') {
    accumulator += delta;
    while (accumulator >= game.dropMs && game.status === 'running') {
      accumulator -= game.dropMs;
      game.tick();
    }
    if (game.status !== 'running') accumulator = 0;
  } else {
    accumulator = 0;
  }

  updateBest();
  drawBoard();
  drawSide();
  syncUI();
  requestAnimationFrame(frame);
}

window.addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;

  // 聚焦按钮时把 Enter / Space 留给按钮自己的激活行为。
  const onButton =
    event.target instanceof Element && event.target.closest('button') !== null;
  if (onButton && (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar')) {
    return;
  }

  const key = event.key.toLowerCase();

  switch (key) {
    case 'arrowleft':
    case 'a':
      event.preventDefault();
      startGame();
      game.moveLeft();
      break;
    case 'arrowright':
    case 'd':
      event.preventDefault();
      startGame();
      game.moveRight();
      break;
    case 'arrowdown':
    case 's':
      event.preventDefault();
      startGame();
      softDrop();
      break;
    case 'arrowup':
    case 'w':
    case 'x':
      event.preventDefault();
      if (event.repeat) return;
      startGame();
      game.rotateCW();
      break;
    case 'z':
      event.preventDefault();
      if (event.repeat) return;
      startGame();
      game.rotateCCW();
      break;
    case ' ':
    case 'spacebar':
      event.preventDefault();
      if (event.repeat) return;
      if (game.status === 'ready') {
        startGame();
        return;
      }
      if (game.status === 'over') {
        restart();
        startGame();
        return;
      }
      if (game.status === 'running') hardDrop();
      break;
    case 'c':
    case 'shift':
      event.preventDefault();
      if (event.repeat) return;
      startGame();
      game.hold();
      break;
    case 'enter':
      event.preventDefault();
      if (event.repeat) return;
      if (game.status === 'ready') startGame();
      else if (game.status === 'over') {
        restart();
        startGame();
      }
      break;
    case 'p':
    case 'escape':
      event.preventDefault();
      if (event.repeat) return;
      togglePause();
      break;
    case 'r':
      event.preventDefault();
      if (event.repeat) return;
      restart();
      break;
    default:
      break;
  }
});

pauseBtn.addEventListener('click', () => {
  togglePause();
  pauseBtn.blur();
});

restartBtn.addEventListener('click', () => {
  restart();
  restartBtn.blur();
});

document.querySelectorAll('[data-action]').forEach((button) => {
  button.addEventListener('click', () => {
    const action = button.dataset.action;
    startGame();
    if (action === 'left') game.moveLeft();
    else if (action === 'right') game.moveRight();
    else if (action === 'rotate') game.rotateCW();
    else if (action === 'down') softDrop();
    else if (action === 'drop') hardDrop();
    else if (action === 'hold') game.hold();
    button.blur();
  });
});

window.addEventListener('resize', () => {
  ctx = fitCanvas(canvas, BOARD_W, BOARD_H);
  nextCtx = fitCanvas(nextCanvas, PREVIEW_W, PREVIEW_H);
  holdCtx = fitCanvas(holdCanvas, PREVIEW_W, HOLD_H);
});

// 方便在控制台调试和做自动化检查。
window.tetrisGame = game;

document.body.dataset.status = game.status;
requestAnimationFrame(frame);
