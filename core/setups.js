// What the bot is like, one setup per game the streamer sets up: how long each word really takes and which messages it
// ignores. The channel documents only its language (core/lang.js); DOCUMENTED is that alone. Everything else was
// measured, read in the bot's source or guessed, and each setup says which. A new game: copy a setup, change what
// re-measuring says (docs/measuring.md; tools/fit.js prints an entry), and make it the active one below.
(function (TP) {
  /** The channel's lists alone: every word takes exactly what it lists, and no limits are known. */
  const DOCUMENTED = {
    name: "documented", source: "the channel's !commands, !duration and !waiting only",
    press: 0,        // what a press (t, plain, s, l) takes beyond its listed time
    wait: 0,         // what a wait takes beyond its listed time
    key: 0,          // a hold, a release or a stop
    pressLike: [],   // waits the bot runs as presses (they cost what a press does)
    own: {},         // inputs whose plain press the bot times its own way: input -> seconds
    maxWords: Infinity,   // more words than this, and the bot ignores the message
    shortRepeat: null,    // {bit, run}: a bit of up to `bit` characters repeated over `run`+ characters, likewise
  };

  const SETUPS = {
    // Ocarina of Time on twitchplays_zeldagames, Null Reality's Twitch Plays Controller Hub v1.5.3, December 2026.
    "oot-2026-12": {
      ...DOCUMENTED, name: "oot-2026-12",
      // MEASURED 27 Dec 2026 on stream recordings, jump to jump: 17 sections (test/duration.test.js), about ±0.05 s (a
      // game frame); the bot's pace varies a few % between runs.
      source: "measured on stream, 27 Dec 2026 (Ocarina of Time, Twitch Plays Controller Hub 1.5.3)",
      press: 0.055, wait: 0.027, key: 0.016,
      pressLike: ["w", "tw"],   // run as presses of a spare key, it seems
      own: { A: 0.29 },         // plain A: 0.29 s, not 0.255
      // MEASURED 27 Dec 2026, live: messages it ignores (they still show in chat)
      maxWords: 93,             // 93 words played; 94 and 96 didn't
      shortRepeat: { bit: 4, run: 48 },   // " a w" x11 and " ta" x15 played; " a w" x12, " ta" x16, " a" x24 didn't
      // Also MEASURED: a tap (25 ms) always reaches the game (6 of 6 sword swings); `hup hleft lup left` only twitched,
      // so letting go of a held input is instant whatever else is held (the bot's old source said otherwise).
    },
  };

  // Chat and sending, whatever the game: MEASURED 24 Dec 2026, from twitchpad delivering a message until the bot has it
  // (typing it in, and chat); GUESSED: how long after the bot should be done to send the next.
  const CHAT = { transit: 0.65, botMargin: 0.1 };

  /** The active setup: the one everything uses unless it's given another. */
  const setup = SETUPS["oot-2026-12"];

  Object.assign(TP, { DOCUMENTED, SETUPS, CHAT, setup });
})(globalThis.TP = globalThis.TP || {});
