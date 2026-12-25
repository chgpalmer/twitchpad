const test = require("node:test"), assert = require("node:assert");
const TP = require("./load.js");

// Sections of messages timed on stream recordings (27 Dec 2026), jump to jump: each is the words from one x (a jump) to
// the next, so the time is what the bot took over them. The stream adds about a game frame (0.05 s) of noise per jump.
const MEASURED = [
  ["x (ta tw)*45 tw", 7.31], ["x (w1 w2)*20", 3.667], ["x (a w)*11", 6.367], ["x w4 (hup up)*20", 2.41], ["x (sa w2)*5", 4.767],
  ["x w5", 3.267], ["x ta*12 w3", 1.733], ["x a*6 w3", 2.467], ["x sa sa", 1.833], ["x la", 2.3], ["x (w1 w2)*10 w4", 3.5],
  ["x (ha a)*12 w4", 2.167], ["x w5", 3.317], ["x w4 (tb w4)*6", 11.433], ["x (a w)*6 w3", 4.133], ["x a*6 w*6 w3", 4.133],
  ["x (ta tw)*10 w3", 2.367],
];

test("botTime: within 0.1 s (or 4%) of every section measured on stream", () => {   // the bot's pace varies a few % between runs
  for (const [typed, secs] of MEASURED) {
    const t = TP.botTime(TP.expand(typed).text);
    assert.ok(Math.abs(t - secs) <= Math.max(0.1, 0.04 * secs), `${typed}: ${t.toFixed(3)} s, measured ${secs}`);
  }
});

test("botTime: a press runs 55 ms over, a wait 27 ms (w and tw act as presses), a hold or release takes 16 ms", () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);
  near(TP.botTime("b"), 0.255); near(TP.botTime("tb"), 0.08); near(TP.botTime("sb"), 0.805); near(TP.botTime("lb"), 2.055);
  near(TP.botTime("w3"), 0.527); near(TP.botTime("w"), 0.255); near(TP.botTime("tw"), 0.08);
  near(TP.botTime("hzl zl"), 0.032); near(TP.botTime("hzl stop"), 0.032);
  near(TP.botTime("a"), 0.29);                        // plain A: its own, longer timer on the bot
  near(TP.botTime("foo bar"), 0);                     // chat: the bot skips it
  near(TP.botTime("zl", new Set(["ZL"])), 0.016);     // a press of something held lets it go
  near(TP.botTime("hup stop up"), 0.032);             // nothing after a stop
});
