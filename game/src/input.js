// Sunset Strikers — keyboard + mouse input.
// WASD/arrows move, Space pass, J/K/L or 1/2/3 shoot (hold to charge), X tackle,
// Shift sprint, P pause, R restart, Enter start, M mute.

export function makeInput() {
  const keys = new Set();
  const pressed = new Set(); // edge-triggered, consumed once per frame
  const mouse = { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0, down: false };
  const handlers = [];

  function onKey(e, down) {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) e.preventDefault();
    if (down) {
      if (!keys.has(k)) pressed.add(k);
      keys.add(k);
    } else keys.delete(k);
  }
  const kd = (e) => onKey(e, true);
  const ku = (e) => onKey(e, false);
  window.addEventListener('keydown', kd);
  window.addEventListener('keyup', ku);
  handlers.push(() => { window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); });

  function toGame(e, canvas) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (canvas.width / r.width), y: (e.clientY - r.top) * (canvas.height / r.height) };
  }
  function attachMouse(canvas) {
    const mv = (e) => { const p = toGame(e, canvas); mouse.x = p.x; mouse.y = p.y; };
    const dn = (e) => { const p = toGame(e, canvas); mouse.x = p.x; mouse.y = p.y; mouse.down = true; mouse.clicked = true; mouse.clickX = p.x; mouse.clickY = p.y; };
    const up = () => { mouse.down = false; };
    canvas.addEventListener('mousemove', mv);
    canvas.addEventListener('mousedown', dn);
    window.addEventListener('mouseup', up);
    handlers.push(() => {
      canvas.removeEventListener('mousemove', mv);
      canvas.removeEventListener('mousedown', dn);
      window.removeEventListener('mouseup', up);
    });
  }

  return {
    keys, pressed, mouse, attachMouse,
    down(...names) { return names.some((n) => keys.has(n)); },
    wasPressed(...names) { return names.some((n) => pressed.has(n)); },
    consume(...names) { let hit = false; for (const n of names) if (pressed.has(n)) { pressed.delete(n); hit = true; } return hit; },
    moveVector() {
      let x = 0, y = 0;
      if (keys.has('a') || keys.has('ArrowLeft')) x -= 1;
      if (keys.has('d') || keys.has('ArrowRight')) x += 1;
      if (keys.has('w') || keys.has('ArrowUp')) y -= 1;
      if (keys.has('s') || keys.has('ArrowDown')) y += 1;
      const d = Math.hypot(x, y) || 1;
      return { x: x / d, y: y / d, active: x !== 0 || y !== 0 };
    },
    endFrame() { pressed.clear(); mouse.clicked = false; },
    destroy() { handlers.forEach((h) => h()); },
  };
}
