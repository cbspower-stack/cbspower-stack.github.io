const GRID = {
  cols: 20,
  rows: 20,
  cellSize: 24,
};

const DIRECTIONS = {
  up: { x: 0, y: -1, name: 'up' },
  down: { x: 0, y: 1, name: 'down' },
  left: { x: -1, y: 0, name: 'left' },
  right: { x: 1, y: 0, name: 'right' },
};

const OPPOSITES = {
  up: 'down',
  down: 'up',
  left: 'right',
  right: 'left',
};

const STORAGE_KEY = 'cbspower-stack-snake-high-score';
const STEP_MS = 130;
const ENEMY_MOVE_MS = 360;
const ENEMY_SPAWN_MS = 5000;

function sameCell(a, b) {
  return Boolean(a && b && a.x === b.x && a.y === b.y);
}

function isInside(cell, cols = GRID.cols, rows = GRID.rows) {
  return cell.x >= 0 && cell.y >= 0 && cell.x < cols && cell.y < rows;
}

function isOpposite(nextDirection, currentDirection) {
  return OPPOSITES[nextDirection?.name] === currentDirection?.name;
}

function randomInt(max, rng = Math.random) {
  return Math.floor(rng() * max);
}

function randomCell(rng = Math.random, cols = GRID.cols, rows = GRID.rows) {
  return {
    x: randomInt(cols, rng),
    y: randomInt(rows, rng),
  };
}

function createInitialState(options = {}) {
  const cols = options.cols ?? GRID.cols;
  const rows = options.rows ?? GRID.rows;
  const head = {
    x: Math.floor(cols / 2),
    y: Math.floor(rows / 2),
  };
  const snake = [head, { x: head.x - 1, y: head.y }, { x: head.x - 2, y: head.y }];
  const state = {
    cols,
    rows,
    snake,
    direction: DIRECTIONS.right,
    queuedDirection: null,
    food: { x: 3, y: 3 },
    enemy: null,
    burst: null,
    score: 0,
    highScore: options.highScore ?? 0,
    running: false,
    paused: false,
    gameOver: false,
    status: 'Ready',
  };

  return {
    ...state,
    food: placeFood(state, options.rng ?? Math.random),
  };
}

function placeFood(state, rng = Math.random) {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const candidate = randomCell(rng, state.cols, state.rows);
    const collidesWithSnake = state.snake.some((segment) => sameCell(segment, candidate));
    const collidesWithEnemy = sameCell(state.enemy, candidate);
    if (!collidesWithSnake && !collidesWithEnemy) {
      return candidate;
    }
  }

  return { x: 0, y: 0 };
}

function placeEnemy(state, rng = Math.random) {
  for (let attempt = 0; attempt < 300; attempt += 1) {
    const candidate = randomCell(rng, state.cols, state.rows);
    const collidesWithSnake = state.snake.some((segment) => sameCell(segment, candidate));
    const collidesWithFood = sameCell(state.food, candidate);
    if (!collidesWithSnake && !collidesWithFood) {
      return {
        x: candidate.x,
        y: candidate.y,
        spawnedAt: 0,
        lastMoveAt: 0,
      };
    }
  }

  return null;
}

function queueDirection(state, directionName) {
  const nextDirection = DIRECTIONS[directionName];
  if (!nextDirection) {
    return state;
  }
  if (state.gameOver) {
    return state;
  }
  if (state.direction && isOpposite(nextDirection, state.direction)) {
    return state;
  }
  return {
    ...state,
    queuedDirection: nextDirection,
  };
}

function beginGame(state) {
  return {
    ...state,
    running: true,
    paused: false,
    gameOver: false,
    status: 'Playing',
  };
}

function pauseGame(state) {
  if (!state.running || state.gameOver) {
    return state;
  }
  const paused = !state.paused;
  return {
    ...state,
    paused,
    status: paused ? 'Paused' : 'Playing',
  };
}

function finishGame(state, reason = 'Game over') {
  const highScore = Math.max(state.highScore, state.score);
  return {
    ...state,
    highScore,
    running: false,
    paused: false,
    gameOver: true,
    status: reason,
  };
}

function restartGame(state, rng = Math.random) {
  return {
    ...createInitialState({
      cols: state.cols,
      rows: state.rows,
      highScore: Math.max(state.highScore, state.score),
      rng,
    }),
    running: true,
    paused: false,
    status: 'Playing',
  };
}

function stepSnake(state, rng = Math.random) {
  if (!state.running || state.paused || state.gameOver) {
    return state;
  }

  const direction = state.queuedDirection ?? state.direction;
  const head = state.snake[0];
  const nextHead = {
    x: head.x + direction.x,
    y: head.y + direction.y,
  };

  if (!isInside(nextHead, state.cols, state.rows)) {
    return finishGame(state, 'Crashed into wall');
  }

  if (state.snake.some((segment) => sameCell(segment, nextHead))) {
    return finishGame(state, 'Crashed into self');
  }

  if (state.enemy && sameCell(state.enemy, nextHead)) {
    return finishGame({
      ...state,
      burst: {
        x: state.enemy.x,
        y: state.enemy.y,
        until: 220,
      },
    }, 'Hit enemy');
  }

  const snake = [nextHead, ...state.snake];
  let score = state.score;
  let food = state.food;

  if (sameCell(nextHead, state.food)) {
    score += 1;
    food = placeFood({ ...state, snake }, rng);
  } else {
    snake.pop();
  }

  return {
    ...state,
    snake,
    direction,
    queuedDirection: null,
    food,
    score,
    highScore: Math.max(state.highScore, score),
    status: 'Playing',
  };
}

function spawnEnemy(state, rng = Math.random, now = 0) {
  const nextEnemy = placeEnemy(state, rng);
  if (!nextEnemy) {
    return state;
  }

  return {
    ...state,
    burst: state.enemy
      ? {
          x: state.enemy.x,
          y: state.enemy.y,
          until: now + 220,
        }
      : null,
    enemy: {
      ...nextEnemy,
      spawnedAt: now,
      lastMoveAt: now,
    },
  };
}

function moveEnemy(state, rng = Math.random, now = 0) {
  if (!state.enemy || state.gameOver || state.paused || !state.running) {
    return state;
  }

  const options = Object.values(DIRECTIONS)
    .map((direction) => ({
      x: state.enemy.x + direction.x,
      y: state.enemy.y + direction.y,
    }))
    .filter((cell) => isInside(cell, state.cols, state.rows));

  if (options.length === 0) {
    return state;
  }

  const nextCell = options[randomInt(options.length, rng)];

  if (state.snake.some((segment) => sameCell(segment, nextCell))) {
    return finishGame({
      ...state,
      enemy: {
        ...state.enemy,
        ...nextCell,
        lastMoveAt: now,
      },
      burst: {
        x: nextCell.x,
        y: nextCell.y,
        until: now + 220,
      },
    }, 'Enemy caught snake');
  }

  if (sameCell(state.food, nextCell)) {
    return {
      ...state,
      enemy: {
        ...state.enemy,
        ...nextCell,
        lastMoveAt: now,
      },
      food: placeFood({ ...state, enemy: { ...state.enemy, ...nextCell } }, rng),
    };
  }

  return {
    ...state,
    enemy: {
      ...state.enemy,
      ...nextCell,
      lastMoveAt: now,
    },
  };
}

function loadHighScore() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const value = raw ? Number(raw) : 0;
    return Number.isFinite(value) ? value : 0;
  } catch {
    return 0;
  }
}

function saveHighScore(value) {
  try {
    window.localStorage.setItem(STORAGE_KEY, String(value));
  } catch {
    // Ignore storage failures.
  }
}

function drawCell(ctx, x, y, color, alpha = 1) {
  const size = GRID.cellSize;
  ctx.save();
  ctx.globalAlpha = alpha;
  const px = x * size + 1;
  const py = y * size + 1;
  const cell = size - 2;
  const base = ctx.createLinearGradient(px, py, px + cell, py + cell);
  base.addColorStop(0, 'rgba(255, 255, 255, 0.38)');
  base.addColorStop(0.22, color);
  base.addColorStop(1, 'rgba(0, 0, 0, 0.42)');
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetX = 2;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = base;
  ctx.fillRect(px, py, cell, cell);
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.fillRect(px + 2, py + 2, cell - 6, Math.max(2, cell * 0.2));
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.fillRect(px + cell - 4, py + 3, 2, cell - 6);
  ctx.restore();
}

function renderBoard(canvas, state) {
  const ctx = canvas.getContext('2d');
  const width = GRID.cols * GRID.cellSize;
  const height = GRID.rows * GRID.cellSize;
  ctx.clearRect(0, 0, width, height);

  const grid = ctx.createLinearGradient(0, 0, width, height);
  grid.addColorStop(0, '#0d1f14');
  grid.addColorStop(0.5, '#050a07');
  grid.addColorStop(1, '#010201');
  ctx.fillStyle = grid;
  ctx.fillRect(0, 0, width, height);

  const glow = ctx.createRadialGradient(width * 0.5, height * 0.35, 10, width * 0.5, height * 0.35, width * 0.7);
  glow.addColorStop(0, 'rgba(77, 255, 128, 0.09)');
  glow.addColorStop(1, 'rgba(77, 255, 128, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(77, 255, 128, 0.06)';
  for (let x = 0; x <= GRID.cols; x += 1) {
    ctx.beginPath();
    ctx.moveTo(x * GRID.cellSize + 0.5, 0);
    ctx.lineTo(x * GRID.cellSize + 0.5, height);
    ctx.stroke();
  }
  for (let y = 0; y <= GRID.rows; y += 1) {
    ctx.beginPath();
    ctx.moveTo(0, y * GRID.cellSize + 0.5);
    ctx.lineTo(width, y * GRID.cellSize + 0.5);
    ctx.stroke();
  }

  if (state.burst && state.burst.until > performance.now()) {
    ctx.save();
    ctx.globalAlpha = 0.8;
    ctx.fillStyle = 'rgba(255, 211, 90, 0.3)';
    ctx.beginPath();
    ctx.arc(
      state.burst.x * GRID.cellSize + GRID.cellSize / 2,
      state.burst.y * GRID.cellSize + GRID.cellSize / 2,
      GRID.cellSize * 0.75,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.restore();
  }

  if (state.food) {
    drawCell(ctx, state.food.x, state.food.y, '#ffd35a');
  }
  if (state.enemy) {
    drawCell(ctx, state.enemy.x, state.enemy.y, '#ff4d6d');
  }

  state.snake.forEach((segment, index) => {
    drawCell(ctx, segment.x, segment.y, index === 0 ? '#78ff9c' : '#2e9f4d');
  });

  if (state.gameOver) {
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#f1fff1';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 28px Arial, sans-serif';
    ctx.fillText('Game Over', width / 2, height / 2 - 14);
    ctx.font = '16px Arial, sans-serif';
    ctx.fillText('Press Restart to try again', width / 2, height / 2 + 18);
    ctx.restore();
  }
}

function updateHud(elements, state) {
  elements.score.textContent = String(state.score);
  elements.highScore.textContent = String(state.highScore);
  elements.status.textContent = state.status;
  elements.status.classList.toggle('game-over', state.gameOver);
}

function clampStatus(state) {
  if (state.gameOver) {
    return state;
  }
  if (state.paused) {
    return {
      ...state,
      status: 'Paused',
    };
  }
  if (state.running) {
    return {
      ...state,
      status: 'Playing',
    };
  }
  return {
    ...state,
    status: 'Ready',
  };
}

function initSnakeGame(root) {
  if (root.dataset.snakeInitialized === 'true') {
    return window.__snakeGameApi;
  }
  root.dataset.snakeInitialized = 'true';

  const canvas = root.querySelector('#snake-canvas');
  const score = root.querySelector('[data-score]');
  const highScore = root.querySelector('[data-high-score]');
  const status = root.querySelector('[data-game-status]');
  const livePill = root.querySelector('[data-live-pill]');
  const actionButtons = root.querySelectorAll('[data-action]');
  const directionButtons = root.querySelectorAll('[data-direction]');

  const elements = { score, highScore, status };
  let state = createInitialState({ highScore: loadHighScore() });
  let frameAccumulator = 0;
  let enemyMoveAccumulator = 0;
  let enemySpawnAt = performance.now() + ENEMY_SPAWN_MS;
  let lastFrameAt = performance.now();

  const persist = () => saveHighScore(state.highScore);

  const syncGameShell = () => {
    root.classList.toggle('is-running', state.running && !state.paused && !state.gameOver);
    if (livePill) {
      if (state.gameOver) {
        livePill.textContent = 'Game over';
      } else if (state.paused) {
        livePill.textContent = 'Paused';
      } else if (state.running) {
        livePill.textContent = 'Snake is running';
      } else {
        livePill.textContent = 'Ready to launch';
      }
    }
  };

  const startGame = () => {
    if (state.gameOver) {
      state = restartGame(state);
    } else {
      state = beginGame(state);
    }
    frameAccumulator = 0;
    enemyMoveAccumulator = 0;
    enemySpawnAt = performance.now() + ENEMY_SPAWN_MS;
    lastFrameAt = performance.now();
    state = clampStatus(state);
    syncGameShell();
    updateHud(elements, state);
    renderBoard(canvas, state);
  };

  const pauseOrResume = () => {
    state = clampStatus(pauseGame(state));
    syncGameShell();
    updateHud(elements, state);
    renderBoard(canvas, state);
  };

  const restart = () => {
    state = restartGame(state);
    frameAccumulator = 0;
    enemyMoveAccumulator = 0;
    enemySpawnAt = performance.now() + ENEMY_SPAWN_MS;
    lastFrameAt = performance.now();
    updateHud(elements, state);
    syncGameShell();
    renderBoard(canvas, state);
  };

  const queue = (direction) => {
    state = queueDirection(state, direction);
    updateHud(elements, state);
  };

  const tick = () => {
    const now = performance.now();
    const delta = now - lastFrameAt;
    lastFrameAt = now;

    if (!state.running || state.paused || state.gameOver) {
      if (state.highScore > Number(highScore.textContent || '0')) {
        persist();
      }
      renderBoard(canvas, state);
      return;
    }

    frameAccumulator += delta;
    enemyMoveAccumulator += delta;

    while (frameAccumulator >= STEP_MS) {
      state = stepSnake(state);
      frameAccumulator -= STEP_MS;
      if (state.gameOver) {
        break;
      }
    }

    if (!state.gameOver && now >= enemySpawnAt) {
      state = spawnEnemy(state, Math.random, now);
      enemySpawnAt = now + ENEMY_SPAWN_MS;
      enemyMoveAccumulator = 0;
    }

    while (!state.gameOver && enemyMoveAccumulator >= ENEMY_MOVE_MS) {
      state = moveEnemy(state, Math.random, now);
      enemyMoveAccumulator -= ENEMY_MOVE_MS;
    }

    if (state.highScore > Number(highScore.textContent || '0')) {
      persist();
    }

    state = clampStatus(state);
    syncGameShell();
    updateHud(elements, state);
    renderBoard(canvas, state);
  };

  actionButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const action = button.dataset.action;
      if (action === 'start') {
        startGame();
      } else if (action === 'pause') {
        pauseOrResume();
      } else if (action === 'restart') {
        restart();
      }
    });
  });

  directionButtons.forEach((button) => {
    button.addEventListener('click', () => {
      queue(button.dataset.direction);
    });
  });

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (key === ' ' || key === 'spacebar') {
      event.preventDefault();
      pauseOrResume();
      return;
    }

    const directionMap = {
      arrowup: 'up',
      w: 'up',
      arrowdown: 'down',
      s: 'down',
      arrowleft: 'left',
      a: 'left',
      arrowright: 'right',
      d: 'right',
    };

    const direction = directionMap[key];
    if (direction) {
      event.preventDefault();
      queue(direction);
    }
  });

  state = clampStatus(state);
  syncGameShell();
  updateHud(elements, state);
  renderBoard(canvas, state);

  if (window.__snakeGameTimer) {
    window.clearInterval(window.__snakeGameTimer);
  }
  window.__snakeGameTimer = window.setInterval(tick, 50);

  window.__snakeGameApi = {
    startGame,
    pauseOrResume,
    restart,
    getState: () => state,
  };

  return window.__snakeGameApi;
}

function initSite() {
  const navToggle = document.querySelector('.nav-toggle');
  const siteNav = document.querySelector('.site-nav');
  const navLinks = document.querySelectorAll('.site-nav a');
  const gameRoot = document.querySelector('[data-snake-app]');

  if (navToggle && siteNav) {
    const closeNav = () => {
      siteNav.classList.remove('is-open');
      navToggle.setAttribute('aria-expanded', 'false');
    };

    navToggle.addEventListener('click', () => {
      const isOpen = siteNav.classList.toggle('is-open');
      navToggle.setAttribute('aria-expanded', String(isOpen));
    });

    navLinks.forEach((link) => {
      link.addEventListener('click', () => {
        if (window.matchMedia('(max-width: 760px)').matches) {
          closeNav();
        }
      });
    });
  }

  if (gameRoot) {
    initSnakeGame(gameRoot);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initSite, { once: true });
} else {
  initSite();
}
