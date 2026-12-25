// Settings, shared by the Twitch tab and the side panel. The timing is fixed here (tuned by playing; not for players to
// change); only what a player keeps (their saved commands) and the channels are stored, in chrome.storage.local.
(function (TP) {
  const TUNING = { idle: 0.4, maxLen: 1.5, precision: 0.05, buffer: 1.5, smooth: true };
  const DEFAULTS = { mine: [], controller: true, keyboard: false, keymap: null, toggles: [], channels: ["twitchplays_zeldagames"] };   // stored
  /** The settings: the fixed tuning, the stored defaults, and what was stored (only the keys that may be). */
  function settings(saved = {}) {
    const s = { ...TUNING, ...DEFAULTS };
    for (const k in DEFAULTS) if (k in saved) s[k] = saved[k];
    return s;
  }
  TP.Settings = { TUNING, DEFAULTS, settings };
})(globalThis.TP = globalThis.TP || {});
