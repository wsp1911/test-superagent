const { TetrisGame, COLORS } = window.TetrisGameApi;

const canvas = document.querySelector('#board');
const ctx = canvas.getContext('2d');
const scoreEl = document.querySelector('#score');
const linesEl = document.querySelector('#lines');
const overlayEl = document.querySelector('#overlay');
const overlayTitleEl = document.querySelector('#overlay-title');
const overlayTextEl = document.querySelector('#overlay-text');
const pauseBtn = document.querySelector('#pause');
const restartBtn = document.querySelector('#restart');

const CELL = 26;

const game = new TetrisGame();
const boardWidth = game.cols * CELL;
const boardHeight = game.rows * CELL;

let accumulator = 0;
let lastFrame = performance.now();
let lastSnapshot = '';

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

function drawCell(x, y, type) {
  const inset = 1.5;
  ctx.fillStyle = COLORS[type];
  roundedRect(
    x * CELL + inset,
    y * CELL + inset,
    CELL - inset * 2,
    CELL - inset * 2,
    5,
  );
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
  roundedRect(
    x * CELL + inset + 1,
    y * CELL + inset + 1,
    CELL - inset * 2 - 2,
    4,
    2,
  );
  ctx.fill();
}

function draw() {
  ctx.clearRect(0, 0, boardWidth, boardHeight);

  ctx.fillStyle = '#0b1420';
  ctx.fillRect(0, 0, boardWidth, boardHeight);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
  ctx.lineWidth = 1;
  for (let x = 1; x < game.cols; x += 1) {
    ctx.beginPath();
    ctx.moveTo(x * CELL + 0.5, 0);
    ctx.lineTo(x * CELL + 0.5, boardHeight);
    ctx.stroke();
  }
  for (let y = 1; y < game.rows; y += 1) {
    ctx.beginPath();
    ctx.moveTo(0, y * CELL + 0.5);
    ctx.lineTo(boardWidth, y * CELL + 0.5);
    ctx.stroke();
  }

  for (let y = 0; y < game.rows; y += 1) {
    for (let x = 0; x < game.cols; x += 1) {
      const type = game.board[y][x];
      if (type) drawCell(x, y, type);
    }
  }

  if (game.piece) {
    const { matrix, x: px, y: py, type } = game.piece;
    for (let row = 0; row < matrix.length; row += 1) {
      for (let col = 0; col < matrix[row].length; col += 1) {
        if (matrix[row][col]) drawCell(px + col, py + row, type);
      }
    }
  }
}

function overlayInfo() {
  switch (game.status) {
    case 'ready':
      return { title: '俄罗斯方块', text: '按方向键开始' };
    case 'paused':
      return { title: '已暂停', text: '按 P 键或点击“继续”' };
    case 'over':
      return { title: '游戏结束', text: `得分 ${game.score} · 按 R 键重新开始` };
    default:
      return null;
  }
}

function syncUI() {
  const snapshot = `${game.status}|${game.score}|${game.lines}`;
  if (snapshot === lastSnapshot) return;
  lastSnapshot = snapshot;

  scoreEl.textContent = String(game.score);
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

  draw();
  syncUI();
  requestAnimationFrame(frame);
}

window.addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;

  const key = event.key.toLowerCase();

  if (key === 'arrowleft' || key === 'a') {
    event.preventDefault();
    game.move(-1);
    return;
  }

  if (key === 'arrowright' || key === 'd') {
    event.preventDefault();
    game.move(1);
    return;
  }

  if (key === 'arrowdown' || key === 's') {
    event.preventDefault();
    game.softDrop();
    accumulator = 0;
    return;
  }

  if (key === 'arrowup' || key === 'w' || key === 'x') {
    event.preventDefault();
    game.rotate();
    return;
  }

  if (key === 'p') {
    event.preventDefault();
    if (!event.repeat) game.togglePause();
    return;
  }

  if (key === 'r') {
    event.preventDefault();
    if (!event.repeat) restart();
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

window.addEventListener('resize', resizeCanvas);

// 方便在控制台调试和做自动化检查。
window.tetrisGame = game;

resizeCanvas();
requestAnimationFrame(frame);
