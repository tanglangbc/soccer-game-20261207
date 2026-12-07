// Sunset Strikers — keyboard + mouse input.
// One job: read the devices, expose a clean per-frame input state.

export function createInput() {
  return {
    up: false,
    down: false,
    left: false,
    right: false,
    pass: false, // Space, edge-triggered by the game
    shootHeld: false, // J or left mouse button: hold to charge
    shootReleased: false, // set on keyup / mouseup, consumed by the game
    tackle: false, // K, edge-triggered
    sprint: false, // Shift
    start: false, // Enter, edge-triggered
    restart: false, // R, edge-triggered
    pause: false, // P, edge-triggered
    mute: false, // M, edge-triggered
    switchPlayer: false, // Tab, edge-triggered
    difficulty: 0, // 1 / 2 / 3 pressed on the title screen
    mouseX: 640,
    mouseY: 360,
    mouseMovedAt: 0,
    clicked: false, // left click on a screen button, edge-triggered
    clickX: 0,
    clickY: 0,
  };
}

const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'sprint', ShiftRight: 'sprint',
  KeyJ: 'shootHeld',
  Space: 'pass',
  KeyK: 'tackle',
  Enter: 'start',
  KeyR: 'restart',
  KeyP: 'pause',
  KeyM: 'mute',
  Tab: 'switchPlayer',
  Digit1: 'difficulty1',
  Digit2: 'difficulty2',
  Digit3: 'difficulty3',
};

export function attachInput(canvas, input) {
  const onKeyDown = (event) => {
    const action = KEYMAP[event.code];
    if (!action) return;
    if (action === 'difficulty1' || action === 'difficulty2' || action === 'difficulty3') {
      input.difficulty = Number(action.slice(-1));
      event.preventDefault();
      return;
    }
    if (action === 'switchPlayer' || action === 'pass' || action === 'start' ||
        action === 'restart' || action === 'pause' || action === 'mute' || action === 'tackle') {
      if (!event.repeat) input[action] = true;
    } else {
      input[action] = true;
    }
    if (event.code === 'Space' || event.code === 'Tab' || event.code.startsWith('Arrow')) {
      event.preventDefault();
    }
  };
  const onKeyUp = (event) => {
    const action = KEYMAP[event.code];
    if (!action) return;
    // Only held-state keys release here. Edge-triggered flags (pass,
    // start, restart, pause, mute, tackle, switchPlayer) are cleared by
    // consumeEdges() once the game loop has read them — a keyup must
    // never erase a press before the next frame sees it.
    if (action === 'shootHeld') {
      input.shootHeld = false;
      input.shootReleased = true;
    } else if (action === 'up' || action === 'down' || action === 'left' ||
               action === 'right' || action === 'sprint') {
      input[action] = false;
    }
  };
  const updateMouse = (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = ((event.clientX - rect.left) / rect.width) * 1280;
    input.mouseY = ((event.clientY - rect.top) / rect.height) * 720;
    input.mouseMovedAt = performance.now();
  };
  const onMouseDown = (event) => {
    updateMouse(event);
    if (event.button === 0) {
      input.shootHeld = true;
      input.clicked = true;
      input.clickX = input.mouseX;
      input.clickY = input.mouseY;
    }
  };
  const onMouseUp = (event) => {
    if (event.button === 0) {
      input.shootHeld = false;
      input.shootReleased = true;
    }
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', updateMouse);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
}

// Edge-triggered flags are consumed once per frame by the game loop.
export function consumeEdges(input) {
  const edges = {
    pass: input.pass,
    shootReleased: input.shootReleased,
    tackle: input.tackle,
    start: input.start,
    restart: input.restart,
    pause: input.pause,
    mute: input.mute,
    switchPlayer: input.switchPlayer,
    difficulty: input.difficulty,
    clicked: input.clicked,
    clickX: input.clickX,
    clickY: input.clickY,
  };
  input.pass = false;
  input.shootReleased = false;
  input.tackle = false;
  input.start = false;
  input.restart = false;
  input.pause = false;
  input.mute = false;
  input.switchPlayer = false;
  input.difficulty = 0;
  input.clicked = false;
  return edges;
}

// Movement vector from held keys, normalised.
export function moveVector(input) {
  let x = 0;
  let y = 0;
  if (input.left) x -= 1;
  if (input.right) x += 1;
  if (input.up) y -= 1;
  if (input.down) y += 1;
  const len = Math.hypot(x, y);
  if (len > 0) {
    x /= len;
    y /= len;
  }
  return { x, y };
}
