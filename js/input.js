// Keyboard + mouse state.
// isDown(code)     -> key is held right now
// wasPressed(code) -> key went down since the last rendered frame (for toggles like Esc / F3)
const Input = (() => {
  const held = new Set();
  const pressed = new Set();
  const mouse = { x: 0, y: 0, down: false, clicked: false, wheel: 0 };

  // Keys whose browser default (scrolling, focus change, devtools) we don't want in-game.
  const BLOCK = new Set(['Tab', 'F3', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

  function init() {
    window.addEventListener('keydown', (e) => {
      if (BLOCK.has(e.code)) e.preventDefault();
      if (!held.has(e.code)) pressed.add(e.code);
      held.add(e.code);
    });
    window.addEventListener('keyup', (e) => held.delete(e.code));

    window.addEventListener('mousemove', (e) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
    });
    // Only clicks on the game canvas count, so clicking menu buttons doesn't shoot.
    window.addEventListener('mousedown', (e) => {
      if (e.button !== 0 || e.target.id !== 'game') return;
      mouse.down = true;
      mouse.clicked = true;
    });
    window.addEventListener('mouseup', (e) => { if (e.button === 0) mouse.down = false; });
    window.addEventListener('wheel', (e) => {
      if (e.target.id === 'game') mouse.wheel += Math.sign(e.deltaY);
    }, { passive: true });
    window.addEventListener('contextmenu', (e) => e.preventDefault());

    // Releasing keys while the window is unfocused never fires keyup, so forget everything.
    window.addEventListener('blur', clear);
  }

  function clear() {
    held.clear();
    pressed.clear();
    mouse.down = false;
    mouse.clicked = false;
    mouse.wheel = 0;
  }

  return {
    init,
    clear,
    mouse,
    isDown: (code) => held.has(code),
    wasPressed: (code) => pressed.has(code),
    endFrame: () => {
      pressed.clear();
      mouse.clicked = false;
      mouse.wheel = 0;
    },
  };
})();
