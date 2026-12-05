// AURELIA DRIFT — keyboard and mouse. Keys are tracked by code so layouts
// do not matter; a mouse click sets an autopilot waypoint in world space,
// and clicking a site targets the site itself.

export function makeInput() {
  return {
    thrust: false,
    brake: false,
    left: false,
    right: false,
    scanHeld: false,
    // The last click, in screen pixels, waiting to be turned into a waypoint.
    click: null,
    // A key pressed and not yet consumed (Enter, P, M, R, E taps).
    pressed: new Set(),
  };
}

const KEYMAP = {
  KeyW: 'thrust',
  ArrowUp: 'thrust',
  KeyS: 'brake',
  ArrowDown: 'brake',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  KeyE: 'scanHeld',
};

export function attachInput(input, canvas, onFirstGesture) {
  const down = (event) => {
    const field = KEYMAP[event.code];
    if (field) {
      input[field] = true;
      event.preventDefault();
    }
    input.pressed.add(event.code);
    if (onFirstGesture) onFirstGesture();
  };
  const up = (event) => {
    const field = KEYMAP[event.code];
    if (field) input[field] = false;
  };
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', () => {
    input.thrust = input.brake = input.left = input.right = input.scanHeld = false;
  });
  canvas.addEventListener('mousedown', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.click = {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
    if (onFirstGesture) onFirstGesture();
  });
}

// Was this key pressed since the last check? Consumes the press.
export function consumePress(input, code) {
  if (input.pressed.has(code)) {
    input.pressed.delete(code);
    return true;
  }
  return false;
}

// Clear one-off presses at the end of each frame.
export function clearPresses(input) {
  input.pressed.clear();
}
