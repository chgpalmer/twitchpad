// How long the bot really takes over a message, for a setup (core/setups.js; the active one unless given another): the
// listed times plus what the setup says each word costs. Fixed delays (the glue into the emulator, the stream) don't
// change it; the game reads the controller once a frame (about 50 ms), which is the noise in the measurements.
(function (TP) {
  const { interpret } = TP;
  const costs = new WeakMap();

  /** A setup's cost function: the bot's real time over one step of interpret's. */
  function timing(setup = TP.setup) {
    if (!costs.has(setup)) {
      costs.set(setup, (st) => {
        if (st.kind === "press") return st.prefix === "" && st.name in setup.own ? setup.own[st.name] : st.d + setup.press;
        if (st.kind === "wait") return st.d + (setup.pressLike.includes(st.word) ? setup.press : setup.wait);
        return setup.key;   // hold, release, stop: keys going up or down
      });
    }
    return costs.get(setup);
  }

  /** interpret, in a setup's real time: [timeline, duration, held after, steps]. */
  const interpretReal = (message, held0 = new Set(), setup = TP.setup) => interpret(message, held0, timing(setup));
  /** Seconds the bot really takes over a message (from what is held before it). */
  const botTime = (message, held0 = new Set(), setup = TP.setup) => interpretReal(message, held0, setup)[1];

  Object.assign(TP, { timing, interpretReal, botTime });
})(globalThis.TP = globalThis.TP || {});
