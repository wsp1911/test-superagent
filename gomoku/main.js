const { GomokuGame, BLACK, WHITE } = window.GomokuGameApi;

const canvas = document.querySelector('#board');
const ctx = canvas.getContext('2d');
const turnDotEl = document.querySelector('#turn-dot');
const turnTextEl = document.querySelector('#turn-text');
const moveCountEl = document.querySelector('#move-count');
const resultEl = document.querySelector('#result');
const resultTitleEl = document.querySelector('#result-title');
const resultTextEl = document.querySelector('#result-text');
const undoBtn = document.querySelector('#undo');
const restartBtn = document.querySelector('#restart');
const playAgainBtn = document.querySelector('#play-again');

const BOARD_SIZE = 600;
const PADDING = 34;
const STAR_POINTS = [
  [3, 3],
  [11, 3],
  [7, 7],
  [3, 11],
  [11, 11],
];

const game = new GomokuGame();
const cell = (BOARD_SIZE - PADDING * 2) / (game.size - 1);
const stoneRadius = cell * 0.43;

let hover = null;

function pointFor(x, y) {
  return {
    x: PADDING + x * cell,
    y: PADDING + y * cell,
  };
}

function playerName(player) {
  return player === BLACK ? '黑棋' : '白棋';
}

function resizeCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const pixelSize = Math.round(BOARD_SIZE * dpr);
  if (canvas.width === pixelSize && canvas.height === pixelSize) return;
  canvas.width = pixelSize;
  canvas.height = pixelSize;
}

function drawBoardBackground() {
  const bg = ctx.createLinearGradient(0, 0, BOARD_SIZE, BOARD_SIZE);
  bg.addColorStop(0, '#e4bb84');
  bg.addColorStop(0.5, '#d8a76b');
  bg.addColorStop(1, '#c28d53');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, BOARD_SIZE, BOARD_SIZE);

  // 淡淡的木纹，增加棋盘质感但不干扰棋子与网格。
  ctx.save();
  ctx.globalAlpha = 0.07;
  ctx.strokeStyle = '#4b2a12';
  ctx.lineWidth = 1;
  for (let i = 0; i < 16; i += 1) {
    const y = 18 + i * 38;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(
      BOARD_SIZE * 0.3,
      y + ((i % 3) - 1) * 8,
      BOARD_SIZE * 0.7,
      y - ((i % 4) - 1.5) * 6,
      BOARD_SIZE,
      y + ((i % 2) - 0.5) * 10,
    );
    ctx.stroke();
  }
  ctx.restore();

  const vignette = ctx.createRadialGradient(
    BOARD_SIZE / 2,
    BOARD_SIZE / 2,
    BOARD_SIZE * 0.2,
    BOARD_SIZE / 2,
    BOARD_SIZE / 2,
    BOARD_SIZE * 0.72,
  );
  vignette.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
  vignette.addColorStop(1, 'rgba(72, 38, 12, 0.18)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, BOARD_SIZE, BOARD_SIZE);
}

function drawGrid() {
  const start = PADDING;
  const end = PADDING + (game.size - 1) * cell;

  ctx.save();
  ctx.strokeStyle = 'rgba(54, 33, 15, 0.7)';
  ctx.lineWidth = 1.15;

  for (let i = 0; i < game.size; i += 1) {
    const pos = start + i * cell;
    ctx.beginPath();
    ctx.moveTo(start, pos);
    ctx.lineTo(end, pos);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(pos, start);
    ctx.lineTo(pos, end);
    ctx.stroke();
  }

  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(48, 28, 12, 0.78)';
  ctx.strokeRect(start, start, end - start, end - start);

  ctx.fillStyle = 'rgba(45, 27, 12, 0.82)';
  for (const [sx, sy] of STAR_POINTS) {
    if (sx >= game.size || sy >= game.size) continue;
    const point = pointFor(sx, sy);
    ctx.beginPath();
    ctx.arc(point.x, point.y, 3.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawStone(cx, cy, player, alpha = 1) {
  const r = stoneRadius;

  ctx.save();
  ctx.globalAlpha = alpha;

  ctx.save();
  ctx.shadowColor = 'rgba(41, 23, 7, 0.48)';
  ctx.shadowBlur = 7;
  ctx.shadowOffsetY = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = player === BLACK ? '#17181b' : '#e8e2d5';
  ctx.fill();
  ctx.restore();

  const gradient = ctx.createRadialGradient(
    cx - r * 0.36,
    cy - r * 0.42,
    r * 0.08,
    cx,
    cy,
    r * 1.08,
  );
  if (player === BLACK) {
    gradient.addColorStop(0, '#777d89');
    gradient.addColorStop(0.34, '#2b2d33');
    gradient.addColorStop(1, '#050506');
  } else {
    gradient.addColorStop(0, '#ffffff');
    gradient.addColorStop(0.56, '#f3eee3');
    gradient.addColorStop(1, '#c3b8a4');
  }

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = gradient;
  ctx.fill();

  ctx.lineWidth = 1;
  ctx.strokeStyle = player === BLACK
    ? 'rgba(255, 255, 255, 0.16)'
    : 'rgba(72, 55, 34, 0.28)';
  ctx.stroke();
  ctx.restore();
}

function drawWinningLine() {
  if (game.winningLine.length < 2) return;
  const first = pointFor(game.winningLine[0].x, game.winningLine[0].y);
  const lastPoint = game.winningLine.at(-1);
  const last = pointFor(lastPoint.x, lastPoint.y);

  ctx.save();
  ctx.shadowColor = 'rgba(255, 208, 102, 0.85)';
  ctx.shadowBlur = 16;
  ctx.strokeStyle = 'rgba(255, 214, 117, 0.88)';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(first.x, first.y);
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
  ctx.restore();
}

function drawWinningRings() {
  ctx.save();
  ctx.strokeStyle = '#ffd66f';
  ctx.lineWidth = 2.6;
  ctx.shadowColor = 'rgba(255, 203, 88, 0.9)';
  ctx.shadowBlur = 10;
  for (const stone of game.winningLine) {
    const point = pointFor(stone.x, stone.y);
    ctx.beginPath();
    ctx.arc(point.x, point.y, stoneRadius + 3.2, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function draw() {
  ctx.setTransform(canvas.width / BOARD_SIZE, 0, 0, canvas.height / BOARD_SIZE, 0, 0);
  ctx.clearRect(0, 0, BOARD_SIZE, BOARD_SIZE);

  drawBoardBackground();
  drawGrid();

  if (game.winningLine.length) drawWinningLine();

  for (let y = 0; y < game.size; y += 1) {
    for (let x = 0; x < game.size; x += 1) {
      const player = game.board[y][x];
      if (!player) continue;
      const point = pointFor(x, y);
      drawStone(point.x, point.y, player);
    }
  }

  if (game.winningLine.length) drawWinningRings();

  const lastMove = game.moves.at(-1);
  if (lastMove) {
    const point = pointFor(lastMove.x, lastMove.y);
    ctx.save();
    ctx.fillStyle = lastMove.player === BLACK
      ? 'rgba(255, 255, 255, 0.92)'
      : 'rgba(52, 38, 22, 0.85)';
    ctx.beginPath();
    ctx.arc(point.x, point.y, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  if (hover && game.status === 'playing' && game.board[hover.y][hover.x] === null) {
    const point = pointFor(hover.x, hover.y);
    drawStone(point.x, point.y, game.currentPlayer, 0.38);
  }
}

function syncUI() {
  document.body.dataset.status = game.status;
  moveCountEl.textContent = String(game.moves.length);
  undoBtn.disabled = game.moves.length === 0;

  if (game.status === 'won') {
    const winnerName = playerName(game.winner);
    turnDotEl.hidden = false;
    turnDotEl.dataset.player = game.winner;
    turnTextEl.textContent = `${winnerName}获胜`;
    resultTitleEl.textContent = `${winnerName}获胜`;
    resultTextEl.textContent = `五子连珠 · 共 ${game.moves.length} 手`;
    resultEl.hidden = false;
    return;
  }

  if (game.status === 'draw') {
    turnDotEl.hidden = true;
    turnTextEl.textContent = '平局';
    resultTitleEl.textContent = '平局';
    resultTextEl.textContent = `棋盘已满 · 共 ${game.moves.length} 手`;
    resultEl.hidden = false;
    return;
  }

  turnDotEl.hidden = false;
  turnDotEl.dataset.player = game.currentPlayer;
  turnTextEl.textContent = `${playerName(game.currentPlayer)}落子`;
  resultEl.hidden = true;
}

function refresh() {
  draw();
  syncUI();
}

function restart() {
  game.reset();
  hover = null;
  refresh();
  restartBtn.blur();
  playAgainBtn.blur();
}

function undo() {
  if (!game.undo()) return;
  hover = null;
  refresh();
  undoBtn.blur();
}

function locateIntersection(event) {
  const rect = canvas.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return null;

  const px = ((event.clientX - rect.left) / rect.width) * BOARD_SIZE;
  const py = ((event.clientY - rect.top) / rect.height) * BOARD_SIZE;
  const x = Math.round((px - PADDING) / cell);
  const y = Math.round((py - PADDING) / cell);

  if (x < 0 || x >= game.size || y < 0 || y >= game.size) return null;
  const point = pointFor(x, y);
  if (Math.hypot(px - point.x, py - point.y) > cell * 0.62) return null;
  return { x, y };
}

function updateHover(event) {
  if (event.pointerType === 'touch' || game.status !== 'playing') {
    if (!hover) return;
    hover = null;
    draw();
    return;
  }

  const point = locateIntersection(event);
  const next = point && game.board[point.y][point.x] === null ? point : null;
  if (
    (next === null && hover === null) ||
    (next && hover && next.x === hover.x && next.y === hover.y)
  ) {
    return;
  }
  hover = next;
  draw();
}

canvas.addEventListener('click', (event) => {
  const point = locateIntersection(event);
  if (!point) return;
  if (!game.place(point.x, point.y).ok) return;
  hover = null;
  refresh();
});

canvas.addEventListener('pointermove', updateHover);
canvas.addEventListener('pointerleave', () => {
  if (!hover) return;
  hover = null;
  draw();
});

undoBtn.addEventListener('click', undo);
restartBtn.addEventListener('click', restart);
playAgainBtn.addEventListener('click', restart);

window.addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;

  const key = event.key.toLowerCase();
  if (key === 'u') {
    event.preventDefault();
    undo();
  } else if (key === 'r') {
    event.preventDefault();
    restart();
  }
});

window.addEventListener('resize', () => {
  resizeCanvas();
  draw();
});

// 方便在控制台调试和做自动化检查。
window.gomokuGame = game;

resizeCanvas();
refresh();
