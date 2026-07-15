import {
  GRID,
  beginGame,
  createInitialState,
  moveEnemy,
  pauseGame,
  queueDirection,
  restartGame,
  spawnEnemy,
  stepSnake,
} from './snake-core.js';

const STORAGE_KEY = 'cbspower-stack-snake-high-score';
const STEP_MS = 130;
const ENEMY_MOVE_MS = 360;
const ENEMY_SPAWN_MS = 5000;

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
  ctx.fillStyle = color;
  ctx.fillRect(x * size + 1, y * size + 1, size - 2, size - 2);
  ctx.restore();
}

function renderBoard(canvas, state) {
  const ctx = canvas.getContext('2d');
  const width = GRID.cols * GRID.cellSize;
  const height = GRID.rows * GRID.cellSize;
  ctx.clearRect(0, 0, width, height);

  const grid = ctx.createLinearGradient(0, 0, width, height);
  grid.addColorStop(0, '#071307');
  grid.addColorStop(1, '#020502');
  ctx.fillStyle = grid;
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

  state.food && drawCell(ctx, state.food.x, state.food.y, '#ffd35a');
  state.enemy && drawCell(ctx, state.enemy.x, state.enemy.y, '#ff4d6d');

  state.snake.forEach((segment, index) => {
    drawCell(ctx, segment.x, segment.y, index === 0 ? '#4dff80' : '#1f8f42');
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

export function initSnakeGame(root) {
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
