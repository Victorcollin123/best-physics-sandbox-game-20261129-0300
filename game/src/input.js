// Tumbleworks — keyboard and mouse: pointer tracking, drag state,
// wheel rotation, and the key map. Behaviour lives in main.js; this
// module only reports what the player did, in canvas coordinates.

export function hitRect(x, y, rect) {
  return x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h;
}

// Keyboard shortcuts for the tools: 1–9, 0, Delete.
export function keyToTool(code) {
  const map = {
    Digit1: 'block',
    Digit2: 'plank',
    Digit3: 'ball',
    Digit4: 'wheel',
    Digit5: 'spring',
    Digit6: 'rope',
    Digit7: 'pin',
    Digit8: 'bomb',
    Digit9: 'wind',
    Digit0: 'grab',
    Delete: 'delete',
    Backspace: 'delete',
  };
  return map[code] || null;
}

export function keyToChallenge(code) {
  const map = { Digit1: 'tower', Digit2: 'demolition', Digit3: 'roll', Digit4: 'free' };
  return map[code] || null;
}

// Attach listeners to the canvas and report events through handlers.
// Returns the live pointer state (x, y, down, drag distance).
export function attachInput(canvas, handlers) {
  const pointer = { x: 0, y: 0, down: false, downX: 0, downY: 0, moved: 0 };

  function toCanvas(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
  }

  canvas.addEventListener('mousedown', (event) => {
    const p = toCanvas(event);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.down = true;
    pointer.downX = p.x;
    pointer.downY = p.y;
    pointer.moved = 0;
    if (handlers.onDown) handlers.onDown(p.x, p.y, event.button);
  });

  canvas.addEventListener('mousemove', (event) => {
    const p = toCanvas(event);
    const dx = p.x - pointer.x;
    const dy = p.y - pointer.y;
    pointer.x = p.x;
    pointer.y = p.y;
    if (pointer.down) pointer.moved += Math.abs(dx) + Math.abs(dy);
    if (handlers.onMove) handlers.onMove(p.x, p.y, dx, dy, pointer.down);
  });

  window.addEventListener('mouseup', (event) => {
    if (!pointer.down) return;
    const p = toCanvas(event);
    pointer.down = false;
    if (handlers.onUp) handlers.onUp(p.x, p.y, pointer.moved);
  });

  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    const p = toCanvas(event);
    if (handlers.onWheel) handlers.onWheel(p.x, p.y, event.deltaY);
  }, { passive: false });

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    if (handlers.onKey) handlers.onKey(event.code, event.key);
  });

  return pointer;
}
