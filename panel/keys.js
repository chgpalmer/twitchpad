// The keyboard as a pad, while its switch is on; keys held are inputs held, fed to the tab with the on-screen controls. By
// physical key (any layout). The map is the player's (bound on the on-screen pad) or, by default, the oot keymap from
// nxnative with IJKL as the face buttons in their places.
(function (TP) {
  const KEYMAP_DEFAULT = {
    KeyW: "up", KeyS: "down", KeyA: "left", KeyD: "right",                    // left stick
    ArrowUp: "upC", ArrowDown: "downC", ArrowLeft: "leftC", ArrowRight: "rightC",   // right stick
    KeyI: "X", KeyJ: "Y", KeyK: "B", KeyL: "A",                               // face buttons, as on the pad
    KeyU: "L", KeyO: "R", ShiftLeft: "ZL", Space: "ZR",
    Enter: "start", Tab: "select", Semicolon: "C",
    Digit1: "upD", Digit2: "downD", Digit3: "leftD", Digit4: "rightD",
    Backspace: "stop",                                                        // stop: let go of everything
  };
  const NAMES = { up: "L↑", down: "L↓", left: "L←", right: "L→", upC: "R↑", downC: "R↓", leftC: "R←", rightC: "R→",
                  start: "+", select: "−", C: "RS press", stop: "stop", upD: "D↑", downD: "D↓", leftD: "D←", rightD: "D→" };
  const SHORT = { ShiftLeft: "lshift", ShiftRight: "rshift", ControlLeft: "lctrl", ControlRight: "rctrl", AltLeft: "lalt",
                  AltRight: "ralt", Space: "space", Enter: "enter", Tab: "tab", Backspace: "bksp", CapsLock: "caps",
                  ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→", Semicolon: ";", Quote: "'", Comma: ",",
                  Period: ".", Slash: "/", Backslash: "\\", BracketLeft: "[", BracketRight: "]", Minus: "-", Equal: "=", Backquote: "`" };
  /** A key's short label (as on the key). */
  const keyLabel = (code) => SHORT[code] || code.replace(/^Key|^Digit|^Numpad/, "");
  /** An input's name for people. */
  const inputName = (input) => NAMES[input] || input;
  /** The keys bound to an input. */
  const keysFor = (map, input) => Object.keys(map).filter((c) => map[c] === input);
  /** Listens on the document while on() and nothing is being typed into. held() has the inputs down now and raw() the
   * sticks they push ([lx, ly, rx, ry], y down). Everything is let go when focus leaves. */
  function keyboardPad(on, map) {
    const down = new Map();   // key code → input
    const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || "");
    const clear = () => down.clear();
    document.addEventListener("keydown", (e) => {
      const input = map()[e.code];
      if (!input || !on() || typing() || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      if (!e.repeat) down.set(e.code, input);
    });
    document.addEventListener("keyup", (e) => { down.delete(e.code); });
    addEventListener("blur", clear);
    document.addEventListener("visibilitychange", clear);
    const held = () => new Set(down.values());
    function raw() {
      const h = held(), axis = (neg, pos) => (h.has(pos) ? 1 : 0) - (h.has(neg) ? 1 : 0);
      const unit = (x, y) => { const n = Math.hypot(x, y) || 1; return [x / n, y / n]; };
      return [...unit(axis("left", "right"), axis("up", "down")), ...unit(axis("leftC", "rightC"), axis("upC", "downC"))];
    }
    return { held, raw, clear };
  }

  Object.assign(TP, { keyboardPad, KEYMAP_DEFAULT, keyLabel, keysFor, inputName });
})(globalThis.TP = globalThis.TP || {});
