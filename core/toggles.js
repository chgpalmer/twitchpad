// Tap to hold: buttons the player has chosen (right-click one, "tap to hold") toggle: a press keeps the button held, the
// next press lets it go. Applied to what the controller, keyboard and on-screen buttons hold together, before batching, so
// the bot just sees a long hold (hzl … zl).
(function (TP) {
  class Toggles {
    constructor() { this.on = new Set(); this.down = new Set(); }
    /** What is held, with the toggling buttons replaced by whether they're toggled on. toggles: the buttons that toggle. */
    apply(held, toggles) {
      const T = new Set(toggles);
      for (const n of T) if (held.has(n) && !this.down.has(n)) { if (this.on.has(n)) this.on.delete(n); else this.on.add(n); }   // a press
      for (const n of [...this.on]) if (!T.has(n)) this.on.delete(n);   // no longer toggling: let go
      this.down = new Set(held);
      const out = new Set([...held].filter((n) => !T.has(n)));
      for (const n of this.on) out.add(n);
      return out;
    }
    /** Forget what is toggled on (stop, panic). */
    clear() { this.on.clear(); }
  }
  Object.assign(TP, { Toggles });
})(globalThis.TP = globalThis.TP || {});
