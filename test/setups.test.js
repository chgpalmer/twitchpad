const test = require("node:test"), assert = require("node:assert");
const TP = require("./load.js");
const { S, SETUPS, DOCUMENTED, compileBatch, botTime, checkMessage, interpretReal } = TP;
const E = new Set();
const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} not within ${tol} of ${b}`);
const B = (t1, changes) => ({ t0: 0, t1, held0: E, changes: changes.map(([t, s]) => ({ t, s })), carry: false });

test("setups: the active one is the measured OoT setup; documented is the channel's lists alone", () => {
  assert.strictEqual(TP.setup, SETUPS["oot-2026-12"]);
  near(botTime("ta", E, DOCUMENTED), 0.025); near(botTime("hzl w zl", E, DOCUMENTED), 0.2); near(botTime("a", E, DOCUMENTED), 0.2);
  near(botTime("ta"), 0.08); near(botTime("a"), 0.29);
  assert.deepEqual(compileBatch(B(0.2, [[0, S("A")], [0.2, E]]), 0, DOCUMENTED), ["a"]);   // as the channel lists it
  const long = Array(100).fill("x").join(" ");
  assert.equal(checkMessage(long, DOCUMENTED).tooManyWords, false); assert.equal(checkMessage(long, DOCUMENTED).repeat, null);
  assert.equal(checkMessage(long).tooManyWords, true); assert.ok(checkMessage(long).repeat);
});

test("setups: a new one is the old one with what changed, and everything follows it", () => {
  const slow = { ...SETUPS["oot-2026-12"], name: "slower keys", key: 0.05 };
  near(botTime("hzl zl", E, slow), 0.1);
  const b = B(1.3, [[0, S("up")], [1.3, E]]), toks = compileBatch(b, 0, slow);
  const [tl] = interpretReal(toks.join(" "), E, slow);
  near(tl[1].t - tl[0].t, 1.3, 0.023);                       // held as long as played, in that setup's time
  assert.notDeepEqual(toks, compileBatch(b, 0));              // and written differently from the active one
});

test("setups: sending paces by the setup it's given", () => {
  const sent = [];
  let t = 1000; const timers = [];
  const p = new TP.Paced({ setup: DOCUMENTED, minGap: 0, botMargin: 0, now: () => t, setTimer: (fn, s) => timers.push({ at: t + s, fn }),
    clearTimer: () => {}, deliver: (m) => sent.push(t) });
  p.send({ text: "ta tb ta tb" }); p.send({ text: "hello" });
  for (let k = 0; k < 50 && timers.length; k++) { timers.sort((a, b) => a.at - b.at); const h = timers.shift(); t = h.at; h.fn(); }
  near(sent[1] - sent[0], 0.1, 1e-6);   // 4 taps as listed: 0.1 s
});
