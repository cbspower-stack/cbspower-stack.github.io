export const GRID = {
  cols: 20,
  rows: 20,
  cellSize: 24,
};

export const DIRECTIONS = {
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

export function sameCell(a, b) {
  return Boolean(a && b && a.x === b.x && a.y === b.y);
}

export function isInside(cell, cols = GRID.cols, rows = GRID.rows) {
  return cell.x >= 0 && cell.y >= 0 && cell.x < cols && cell.y < rows;
}

export function isOpposite(nextDirection, currentDirection) {
  return OPPOSITES[nextDirection?.name] === currentDirection?.name;
}

export function randomInt(max, rng = Math.random) {
  return Math.floor(rng() * max);
}

export function randomCell(rng = Math.random, cols = GRID.cols, rows = GRID.rows) {
  return {
    x: randomInt(cols, rng),
    y: randomInt(rows, rng),
  };
}

export function createInitialState(options = {}) {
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

export function placeFood(state, rng = Math.random) {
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

export function placeEnemy(state, rng = Math.random) {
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

export function queueDirection(state, directionName) {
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

export function beginGame(state) {
  return {
    ...state,
    running: true,
    paused: false,
    gameOver: false,
    status: 'Playing',
  };
}

export function pauseGame(state) {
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

export function finishGame(state, reason = 'Game over') {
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

export function restartGame(state, rng = Math.random) {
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

export function stepSnake(state, rng = Math.random) {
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

export function spawnEnemy(state, rng = Math.random, now = 0) {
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

export function moveEnemy(state, rng = Math.random, now = 0) {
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
