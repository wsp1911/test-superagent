const { GomokuGame, BOARD_SIZE, BLACK, WHITE, EMPTY } = window.GomokuGameApi;

const canvas = document.querySelector('#board');
const ctx = canvas.getContext('2d');
const turnStoneEl = document.querySelector('#turn-stone');
const turnLabelEl = document.querySelector('#turn-label');
const turnMetaEl = document.querySelector('#turn-meta');
const undoBtn = document.querySelector('#undo');
const restartBtn = document.querySelector('#restart');

const VIEW = 640;
const PADDING = 40;
const TAU = Math.PI * 2;
const game = new GomokuGame({ size: BOARD_SIZE });
const cellSize = (VIEW - PADDING * 2) / (game.size - 1);
const stoneRadius = cellSize * 0.42;
const starPoints = [
  [3, 3], [11, 3], [7, 7], [3, 11], [11, 11],
];

const center = Math.floor(game.size / 2);
let selected = { x: center, y: center };
let hover = null;
let keyboardMode = false;

function setupCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(VIEW * dpr);
  canvas.height = Math.round(VIEW * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  draw();
}

function pointAt(x, y) {
  return {
    x: PADDING + x * cellSize,
    y: PADDING + y * cellSize,
  };
}

function roundRect(x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

function drawBoardBackground() {
  const wood = ctx.createLinearGradient(0, 0, VIEW, VIEW);
  wood.addColorStop(0, '#e8c185');
  wood.addColorStop(0.5, '#d6a462');
  wood.addColorStop(1, '#c58f50');
  ctx.fillStyle = wood;
  ctx.fillRect(0, 0, VIEW, VIEW);

  // 细微木纹，让棋盘更有质感。
  ctx.save();
  ctx.lineWidth = 1;
  for (let i = 0; i < 20; i += 1) {
    const y = (i + 0.5) * (VIEW / 20);
    const spread = Math.sin(i * 2.37) * 7;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(96, 56, 18, 0.055)' : 'rgba(255, 244, 215, 0.075)';
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(VIEW * 0.3, y + spread, VIEW * 0.68, y - spread, VIEW, y + spread * 0.4);
    ctx.stroke();
  }
  ctx.restore();

  const light = ctx.createRadialGradient(VIEW * 0.32, VIEW * 0.22, 20, VIEW * 0.5, VIEW * 0.5, VIEW * 0.78);
  light.addColorStop(0, 'rgba(255, 248, 226, 0.25)');
  light.addColorStop(1, 'rgba(73, 38, 8, 0.16)');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, VIEW, VIEW);
}

function drawGrid() {
  const first = PADDING;
  const last = PADDING + (game.size - 1) * cellSize;

  ctx.save();
  ctx.strokeStyle = 'rgba(62, 38, 16, 0.72)';
  ctx.lineWidth = 1.1;
  for (let i = 0; i < game.size; i += 1) {
    const offset = PADDING + i * cellSize;

    ctx.beginPath();
    ctx.moveTo(first, offset);
    ctx.lineTo(last, offset);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(offset, first);
    ctx.lineTo(offset, last);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(52, 30, 10, 0.82)';
  ctx.lineWidth = 2;
  ctx.strokeRect(first, first, last - first, last - first);

  ctx.fillStyle = 'rgba(48, 27, 9, 0.9)';
  for (const [sx, sy] of starPoints) {
    if (sx >= game.size || sy >= game.size) continue;
    const p = pointAt(sx, sy);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.4, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawStone(x, y, player, alpha = 1) {
  const { x: cx, y: cy } = pointAt(x, y);

  ctx.save();
  ctx.globalAlpha = alpha;

  if (alpha === 1) {
    ctx.shadowColor = 'rgba(34, 18, 5, 0.45)';
    ctx.shadowBlur = 9;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = player === BLACK ? '#0b0d10' : '#e7e1d5';
    ctx.beginPath();
    ctx.arc(cx, cy, stoneRadius, 0, TAU);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
  }

  const gradient = ctx.createRadialGradient(
    cx - stoneRadius * 0.36,
    cy - stoneRadius * 0.4,
    stoneRadius * 0.08,
    cx,
    cy,
    stoneRadius * 1.06,
  );
  if (player === BLACK) {
    gradient.addColorStop(0, '#68717f');
    gradient.addColorStop(0.34, '#272c34');
    gradient.addColorStop(1, '#080a0d');
  } else {
    gradient.addColorStop(0, '#ffffff');
    gradient.addColorStop(0.56, '#f3eee3');
    gradient.addColorStop(1, '#b8b0a0');
  }

  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(cx, cy, stoneRadius, 0, TAU);
  ctx.fill();

  ctx.strokeStyle = player === BLACK ? 'rgba(0, 0, 0, 0.72)' : 'rgba(92, 80, 61, 0.58)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, stoneRadius - 0.5, 0, TAU);
  ctx.stroke();

  ctx.restore();
}

function drawWinBand() {
  if (game.winningLine.length === 0) return;

  // 连线底层光带：画在棋子下面，避免把黑白棋子染色。
  const start = pointAt(game.winningLine[0].x, game.winningLine[0].y);
  const end = pointAt(game.winningLine.at(-1).x, game.winningLine.at(-1).y);
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 200, 56, 0.5)';
  ctx.lineWidth = stoneRadius * 2 + 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(start.x, start.y);
  ctx.lineTo(end.x, end.y);
  ctx.stroke();
  ctx.restore();
}

function drawWinRings() {
  if (game.winningLine.length === 0) return;

  ctx.save();
  ctx.strokeStyle = '#ffd24a';
  ctx.lineWidth = 3.5;
  ctx.shadowColor = 'rgba(255, 183, 0, 0.95)';
  ctx.shadowBlur = 14;
  for (const cell of game.winningLine) {
    const p = pointAt(cell.x, cell.y);
    ctx.beginPath();
    ctx.arc(p.x, p.y, stoneRadius + 4, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
}

function drawLastMoveMarker() {
  const last = game.moves.at(-1);
  if (!last) return;
  const p = pointAt(last.x, last.y);

  ctx.save();
  ctx.fillStyle = '#ef4444';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 4.3, 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawCursor() {
  if (!keyboardMode || game.status !== 'playing') return;

  const { x, y } = selected;
  const p = pointAt(x, y);
  const half = cellSize * 0.5 - 3.5;

  if (game.board[y][x] === EMPTY) {
    drawStone(x, y, game.currentPlayer, 0.34);
  }

  ctx.save();
  ctx.strokeStyle = '#0b3b5a';
  ctx.lineWidth = 3;
  ctx.shadowColor = 'rgba(255, 246, 214, 0.75)';
  ctx.shadowBlur = 3;
  roundRect(p.x - half, p.y - half, half * 2, half * 2, 8);
  ctx.stroke();
  ctx.restore();
}

function draw() {
  ctx.clearRect(0, 0, VIEW, VIEW);
  drawBoardBackground();
  drawGrid();

  // 悬停预览：只在空位且对局进行中显示。
  if (hover && game.status === 'playing' && game.board[hover.y][hover.x] === EMPTY) {
    drawStone(hover.x, hover.y, game.currentPlayer, 0.36);
  }

  drawWinBand();
  for (const move of game.moves) {
    drawStone(move.x, move.y, move.player);
  }

  drawWinRings();
  drawLastMoveMarker();
  drawCursor();
}

function statusInfo() {
  if (game.status === 'won') {
    const name = game.winner === BLACK ? '黑方' : '白方';
    return {
      stone: game.winner === BLACK ? 'black' : 'white',
      label: `${name}获胜`,
      meta: '五子连珠',
    };
  }
  if (game.status === 'draw') {
    return { stone: 'none', label: '平局', meta: '棋盘已满' };
  }
  const blackTurn = game.currentPlayer === BLACK;
  return {
    stone: blackTurn ? 'black' : 'white',
    label: `${blackTurn ? '黑方' : '白方'}落子`,
    meta: `第 ${game.moves.length + 1} 手`,
  };
}

function syncUI() {
  const info = statusInfo();
  turnStoneEl.className = `stone-preview ${info.stone}`;
  turnLabelEl.textContent = info.label;
  turnMetaEl.textContent = info.meta;
  document.body.dataset.status = game.status;
  undoBtn.disabled = game.moves.length === 0;
  canvas.setAttribute(
    'aria-label',
    `五子棋棋盘，${game.size}×${game.size}，${info.label}，${info.meta}`,
  );
}

function refresh() {
  draw();
  syncUI();
}

function attemptPlace(x, y) {
  const result = game.place(x, y);
  if (result.type === 'invalid') return false;

  hover = null;
  selected = { x, y };
  refresh();
  return true;
}

function restart() {
  game.reset();
  hover = null;
  keyboardMode = false;
  selected = { x: center, y: center };
  canvas.style.cursor = 'default';
  refresh();
}

function undo() {
  const move = game.undo();
  if (!move) return;
  hover = null;
  selected = { x: move.x, y: move.y };
  refresh();
}

function eventToGrid(event) {
  const rect = canvas.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return null;

  const px = ((event.clientX - rect.left) / rect.width) * VIEW;
  const py = ((event.clientY - rect.top) / rect.height) * VIEW;
  const x = Math.round((px - PADDING) / cellSize);
  const y = Math.round((py - PADDING) / cellSize);
  if (x < 0 || y < 0 || x >= game.size || y >= game.size) return null;

  const nearest = pointAt(x, y);
  if (Math.hypot(px - nearest.x, py - nearest.y) > cellSize * 0.74) return null;
  return { x, y };
}

function updateHover(event) {
  if (event.pointerType === 'touch' || game.status !== 'playing') {
    if (hover) {
      hover = null;
      draw();
    }
    canvas.style.cursor = 'default';
    return;
  }

  const point = eventToGrid(event);
  const nextHover =
    point && game.board[point.y][point.x] === EMPTY ? point : null;
  const changed =
    (nextHover === null) !== (hover === null) ||
    (nextHover && hover && (nextHover.x !== hover.x || nextHover.y !== hover.y));

  keyboardMode = false;
  canvas.style.cursor = nextHover ? 'pointer' : 'default';
  if (changed) {
    hover = nextHover;
    draw();
  }
}

canvas.addEventListener('pointermove', updateHover);

canvas.addEventListener('pointerleave', () => {
  if (hover) {
    hover = null;
    draw();
  }
  if (!keyboardMode) canvas.style.cursor = 'default';
});

canvas.addEventListener('click', (event) => {
  keyboardMode = false;
  const point = eventToGrid(event);
  if (!point) return;
  attemptPlace(point.x, point.y);
  canvas.style.cursor = 'default';
});

canvas.addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;

  const moves = {
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
  };
  const move = moves[event.key];

  if (move) {
    event.preventDefault();
    keyboardMode = true;
    hover = null;
    selected = {
      x: Math.max(0, Math.min(game.size - 1, selected.x + move[0])),
      y: Math.max(0, Math.min(game.size - 1, selected.y + move[1])),
    };
    canvas.style.cursor = 'default';
    draw();
    return;
  }

  if (event.key === 'Enter' || event.key === ' ' || event.code === 'Space') {
    event.preventDefault();
    if (event.repeat) return;
    keyboardMode = true;
    attemptPlace(selected.x, selected.y);
  }
});

window.addEventListener('keydown', (event) => {
  if (event.altKey) return;

  const key = event.key.toLowerCase();
  if ((event.ctrlKey || event.metaKey) && key === 'z') {
    event.preventDefault();
    undo();
    return;
  }
  if (event.ctrlKey || event.metaKey) return;

  if (key === 'u') {
    event.preventDefault();
    undo();
  } else if (key === 'r') {
    event.preventDefault();
    restart();
  }
});

undoBtn.addEventListener('click', () => {
  undo();
  undoBtn.blur();
});

restartBtn.addEventListener('click', () => {
  restart();
  restartBtn.blur();
});

window.addEventListener('resize', setupCanvas);

// 方便在控制台调试和做自动化检查。
window.gomokuGame = game;

setupCanvas();
syncUI();
