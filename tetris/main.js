const { TetrisGame, COLORS, SHAPES } = window.TetrisGameApi;

const boardCanvas = document.querySelector('#board');
const boardCtx = boardCanvas.getContext('2d');
const nextCanvas = document.querySelector('#next');
const nextCtx = nextCanvas.getContext('2d');
const scoreEl = document.querySelector('#score');
const bestEl = document.querySelector('#best');
const linesEl = document.querySelector('#lines');
const levelEl = document.querySelector('#level');
const overlayEl = document.querySelector('#overlay');
const overlayTitleEl = document.querySelector('#overlay-title');
const overlayTextEl = document.querySelector('#overlay-text');
const pauseBtn = document.querySelector('#pause');
const restartBtn = document.querySelector('#restart');

const CELL = 30;
const PREVIEW_SIZE = 112;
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

function setupCanvas(canvas, ctx, width, height) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function resizeCanvases() {
  setupCanvas(boardCanvas, boardCtx, boardWidth, boardHeight);
  setupCanvas(nextCanvas, nextCtx, PREVIEW_SIZE, PREVIEW_SIZE);
  lastNextType = null;
}

function roundedRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function drawBlock(ctx, px, py, size, color, { alpha = 1, ghost = false } = {}) {
  const pad = size >= 24 ? 1.5 : 1.2;
  const x = px + pad;
  const y = py + pad;
  const width = size - pad * 2;
  const height = size - pad * 2;
  const radius = Math.min(6, width / 5);

  ctx.save();
  ctx.globalAlpha = alpha;
  if (ghost) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    roundedRect(ctx, x + 1, y + 1, width - 2, height - 2, radius);
    ctx.stroke();
  } else {
    ctx.fillStyle = color;
    roundedRect(ctx, x, y, width, height, radius);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    roundedRect(ctx, x + 3, y + 3, Math.max(0, width - 6), Math.max(0, height * 0.28), 3);
    ctx.fill();

    ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.lineWidth = 1;
    roundedRect(ctx, x + 0.5, y + 0.5, width - 1, height - 1, radius);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBoard() {
  boardCtx.clearRect(0, 0, boardWidth, boardHeight);
  boardCtx.fillStyle = '#0b1022';
  boardCtx.fillRect(0, 0, boardWidth, boardHeight);

  boardCtx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
  boardCtx.lineWidth = 1;
  for (let x = 1; x < game.cols; x += 1) {
    boardCtx.beginPath();
    boardCtx.moveTo(x * CELL + 0.5, 0);
    boardCtx.lineTo(x * CELL + 0.5, boardHeight);
    boardCtx.stroke();
  }
  for (let y = 1; y < game.rows; y += 1) {
    boardCtx.beginPath();
    boardCtx.moveTo(0, y * CELL + 0.5);
    boardCtx.lineTo(boardWidth, y * CELL + 0.5);
    boardCtx.stroke();
  }

  // 已落下的方块
  for (let y = 0; y < game.rows; y += 1) {
    for (let x = 0; x < game.cols; x += 1) {
      const type = game.board[y][x];
      if (type) drawBlock(boardCtx, x * CELL, y * CELL, CELL, COLORS[type]);
    }
  }

  if (!game.current || game.status === 'over') return;

  const { type, matrix, x: pieceX, y: pieceY } = game.current;
  const color = COLORS[type];

  // 落点提示
  const ghostY = game.getGhostY();
  if (ghostY !== null && ghostY > pieceY) {
    for (let row = 0; row < matrix.length; row += 1) {
      for (let col = 0; col < matrix[row].length; col += 1) {
        if (!matrix[row][col]) continue;
        drawBlock(
          boardCtx,
          (pieceX + col) * CELL,
          (ghostY + row) * CELL,
          CELL,
          color,
          { alpha: 0.42, ghost: true },
        );
      }
    }
  }

  // 当前方块
  for (let row = 0; row < matrix.length; row += 1) {
    for (let col = 0; col < matrix[row].length; col += 1) {
      if (!matrix[row][col]) continue;
      drawBlock(boardCtx, (pieceX + col) * CELL, (pieceY + row) * CELL, CELL, color);
    }
  }
}

function drawNext() {
  nextCtx.clearRect(0, 0, PREVIEW_SIZE, PREVIEW_SIZE);
  const type = game.nextType;
  if (!type || !SHAPES[type]) return;

  const matrix = SHAPES[type];
  const cells = [];
  let minCol = Infinity;
  let maxCol = -Infinity;
  let minRow = Infinity;
  let maxRow = -Infinity;

  for (let row = 0; row < matrix.length; row += 1) {
    for (let col = 0; col < matrix[row].length; col += 1) {
      if (!matrix[row][col]) continue;
      cells.push({ row, col });
      minCol = Math.min(minCol, col);
      maxCol = Math.max(maxCol, col);
      minRow = Math.min(minRow, row);
      maxRow = Math.max(maxRow, row);
    }
  }
  if (cells.length === 0) return;

  const previewCell = 22;
  const width = (maxCol - minCol + 1) * previewCell;
  const height = (maxRow - minRow + 1) * previewCell;
  const offsetX = (PREVIEW_SIZE - width) / 2;
  const offsetY = (PREVIEW_SIZE - height) / 2;

  for (const { row, col } of cells) {
    drawBlock(
      nextCtx,
      offsetX + (col - minCol) * previewCell,
      offsetY + (row - minRow) * previewCell,
      previewCell,
      COLORS[type],
    );
  }
}

function overlayInfo() {
  switch (game.status) {
    case 'ready':
      return { title: '俄罗斯方块', text: '按方向键开始 · P 暂停' };
    case 'paused':
      return { title: '已暂停', text: '按 P / Enter 或点击“继续”' };
    case 'over':
      return { title: '游戏结束', text: `得分 ${game.score} · 按 Enter 或 R 重新开始` };
    default:
      return null;
  }
}

function syncUI() {
  const snapshot = `${game.status}|${game.score}|${best}|${game.lines}|${game.level}`;
  if (snapshot !== lastSnapshot) {
    lastSnapshot = snapshot;

    scoreEl.textContent = String(game.score);
    bestEl.textContent = String(best);
    linesEl.textContent = String(game.lines);
    levelEl.textContent = String(game.level);
    document.body.dataset.status = game.status;

    const info = overlayInfo();
    if (info) {
      overlayTitleEl.textContent = info.title;
      overlayTextEl.textContent = info.text;
      overlayEl.hidden = false;
    } else {
      overlayEl.hidden = true;
    }

    const pauseLabels = {
      ready: '开始',
      running: '暂停',
      paused: '继续',
      over: '已结束',
    };
    pauseBtn.textContent = pauseLabels[game.status];
    pauseBtn.disabled = game.status === 'over';
    pauseBtn.setAttribute('aria-label', pauseLabels[game.status]);
  }

  if (game.nextType !== lastNextType) {
    lastNextType = game.nextType;
    drawNext();
  }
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
      game.step();
    }
    if (game.status !== 'running') accumulator = 0;
  } else {
    accumulator = 0;
  }

  updateBest();
  drawBoard();
  syncUI();
  requestAnimationFrame(frame);
}

function performAction(action) {
  if (action === 'restart') {
    restart();
    return;
  }

  if (game.status === 'over') {
    if (action === 'confirm' || action === 'hardDrop') restart();
    return;
  }

  if (game.status === 'ready') {
    if (action === 'confirm') {
      game.start();
      return;
    }
    const gameplayActions = ['left', 'right', 'softDrop', 'rotateCW', 'rotateCCW', 'hardDrop'];
    if (!gameplayActions.includes(action)) return;
    game.start();
  }

  if (game.status === 'paused') {
    if (action === 'pause' || action === 'confirm') game.togglePause();
    return;
  }

  switch (action) {
    case 'left':
      game.move(-1);
      break;
    case 'right':
      game.move(1);
      break;
    case 'softDrop':
      game.softDrop();
      break;
    case 'hardDrop':
      game.hardDrop();
      break;
    case 'rotateCW':
      game.rotate(1);
      break;
    case 'rotateCCW':
      game.rotate(-1);
      break;
    case 'pause':
      game.togglePause();
      break;
    case 'confirm':
      break;
    default:
      break;
  }

  updateBest();
}

const KEY_ACTIONS = {
  arrowleft: 'left',
  a: 'left',
  arrowright: 'right',
  d: 'right',
  arrowdown: 'softDrop',
  s: 'softDrop',
  arrowup: 'rotateCW',
  w: 'rotateCW',
  x: 'rotateCW',
  z: 'rotateCCW',
  ' ': 'hardDrop',
  spacebar: 'hardDrop',
  p: 'pause',
  escape: 'pause',
  enter: 'confirm',
  r: 'restart',
};

window.addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;

  const key = event.key.toLowerCase();
  let action = KEY_ACTIONS[key];
  if (!action && event.code === 'Space') action = 'hardDrop';

  if (!action) return;
  event.preventDefault();

  const repeatable = action === 'left' || action === 'right' || action === 'softDrop';
  if (event.repeat && !repeatable) return;

  performAction(action);
});

pauseBtn.addEventListener('click', () => {
  if (game.status === 'ready') game.start();
  else game.togglePause();
  updateBest();
  pauseBtn.blur();
});

restartBtn.addEventListener('click', () => {
  restart();
  restartBtn.blur();
});

document.querySelectorAll('[data-action]').forEach((button) => {
  button.addEventListener('click', () => {
    performAction(button.dataset.action);
    button.blur();
  });
});

window.addEventListener('resize', resizeCanvases);

// 方便在控制台调试和做自动化检查。
window.tetrisGame = game;

resizeCanvases();
requestAnimationFrame(frame);
