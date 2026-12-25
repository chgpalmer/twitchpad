const test = require("node:test");
const assert = require("node:assert/strict");
const TP = require("./load.js");
const { Paced, S, dedupe, MARK } = TP;
const E = new Set();

/** A fake clock: timers run as time is advanced. */
function clock(start = 1000) {
  const c = { t: start, timers: [] };
  c.now = () => c.t;
  c.setTimer = (fn, s) => { const h = { at: c.t + s, fn }; c.timers.push(h); return h; };
  c.advance = (dt) => {
    const end = c.t + dt;
    for (;;) {
      c.timers.sort((a, b) => a.at - b.at);
      const h = c.timers[0];
      if (!h || h.at > end) break;
      c.timers.shift(); c.t = h.at; h.fn();
    }
    c.t = end;
  };
  return c;
}
function sender(o = {}) {
  const c = clock(), sent = [];
  const p = new Paced({ now: c.now, setTimer: c.setTimer, clearTimer: () => {},
    deliver: (m) => sent.push({ t: c.t, m, chat: false }), deliverChat: (m) => sent.push({ t: c.t, m, chat: true }), ...o });
  return { c, p, sent };
}
const tap = (t, n) => ({ batch: { t0: t, t1: t + 0.25, held0: E, changes: [{ t, s: S(n) }, { t: t + 0.25, s: E }], carry: false } });   // a plain press (0.255 s on the bot)

test("dedupe alternates", () => {
  const once = dedupe("hup w tup", "hup w tup", 9, 10);
  assert.equal(once, `hup w tup ${MARK}`);
  assert.equal(dedupe("hup w tup", once, 9.5, 10), "hup w tup");
  assert.equal(dedupe("hup w tup", "hup w tup", 0, 40), "hup w tup");
});
test("first goes at once, the next at least minGap (1.5 s: room for Twitch's wobble) later; repeats marked", () => {
  const { c, p, sent } = sender();
  p.send({ text: "a" }); p.send({ text: "a" });
  assert.equal(sent.length, 1);
  c.advance(1.45); assert.equal(sent.length, 1);
  c.advance(0.1); assert.equal(sent.length, 2);
  assert.ok(sent[1].t - sent[0].t >= 1.5 - 1e-9); assert.equal(sent[1].m, `a ${MARK}`);
  assert.equal(p.budget(), 2);
});
test("batches waiting for their turn are merged into one message", () => {
  const { c, p, sent } = sender();
  p.send({ text: "x" }); p.send(tap(c.t, "A")); p.send(tap(c.t + 0.3, "R")); p.send(tap(c.t + 0.6, "X"));
  c.advance(5);
  assert.equal(sent.length, 2); assert.equal(sent[1].m, "a r w1 x");   // plain A runs 0.29 s on the bot, so R follows at once
});
test("never more than the window allows", () => {
  const { c, p, sent } = sender({ minGap: 0, botMargin: 0, windowCount: 3, windowSeconds: 0.6, softCount: 99 });
  for (let i = 0; i < 5; i++) p.send({ text: `hello${i}` });
  c.advance(3);
  for (let i = 3; i < sent.length; i++) assert.ok(sent[i].t - sent[i - 3].t >= 0.6 - 1e-9);
  assert.equal(sent.length, 5);
});
test("waits for the bot to finish the previous message", () => {
  const { c, p, sent } = sender({ minGap: 0, botMargin: 0 });
  p.send({ text: "w3" }); p.send({ text: "hello" }); c.advance(2);
  assert.ok(sent[1].t - sent[0].t >= 0.5 - 1e-9);
});
test("waits for the bot's real time, not the listed one (taps take 80 ms on the bot, not 25)", () => {
  const { c, p, sent } = sender({ minGap: 0, botMargin: 0 });
  p.send({ text: "ta tb ta tb" }); p.send({ text: "hello" }); c.advance(2);
  assert.ok(sent[1].t - sent[0].t >= 4 * 0.08 - 1e-9, `${sent[1].t - sent[0].t}`);
});
test("slows down before the window fills", () => {
  const { c, p, sent } = sender({ minGap: 0.05, botMargin: 0, windowCount: 10, windowSeconds: 5, softCount: 3, slowGap: 0.15 });
  for (let i = 0; i < 5; i++) p.send({ text: `m${i}` });
  c.advance(3);
  assert.ok(sent[1].t - sent[0].t < 0.1); assert.ok(sent[4].t - sent[3].t >= 0.15 - 1e-9);
});
test("too long splits, the rest following in turn", () => {
  const { c, p, sent } = sender();
  const changes = []; for (let i = 0; i < 150; i++) changes.push({ t: 1000 + i * 0.4, s: S("A") }, { t: 1000 + i * 0.4 + 0.3, s: E });
  p.send({ batch: { t0: 1000, t1: 1060, held0: E, changes, carry: false } });
  assert.equal(sent.length, 1); assert.ok(sent[0].m.length <= 498); assert.ok(p.pending() >= 1);
});
test("chat: to the chat only, paced and counted, never merged, kept by clear", () => {
  const { c, p, sent } = sender();
  p.send({ text: "x" }); p.send(tap(c.t, "A")); p.send({ chat: "!play" }); p.send(tap(c.t + 0.3, "B"));
  c.advance(10);
  assert.deepEqual(sent.map((x) => [x.m, x.chat]), [["x", false], ["a", false], ["!play", true], ["b", false]]);
  assert.ok(sent[2].t - sent[1].t >= 1.1 - 1e-9);
  const q = sender();
  q.p.send({ text: "a" }); q.p.send({ text: "b" }); q.p.send({ chat: "!lurk" }); q.p.clear(); q.c.advance(5);
  assert.deepEqual(q.sent.map((x) => x.m), ["a", "!lurk"]);
  q.p.send({ text: "c" }); q.p.send({ chat: "!lurk" }); q.p.clearAll(); q.c.advance(5);
  assert.deepEqual(q.sent.map((x) => x.m), ["a", "!lurk", "c"]);   // c went at once; the !lurk behind it was dropped
});
test("deliver is told when what it sends began: the first input of a batch, or when a text was queued", () => {
  const c = clock(), got = [];
  const p = new Paced({ now: c.now, setTimer: c.setTimer, clearTimer: () => {}, deliver: (m, note, info) => got.push(info.since) });
  p.send({ text: "x" }); p.send(tap(c.t - 0.5, "A")); c.advance(5);
  assert.equal(got[0], 1000); assert.equal(got[1], 999.5);
});
test("steady delay: a batch done recently gets waits in front so it plays `buffer` after it was done; older ones and texts as they are", () => {
  const sum = (m) => TP.botTime(m);   // the waits' real time on the bot
  const c = clock(), sent = [];
  const p = new Paced({ buffer: 1.5, transit: 0.65, now: c.now, setTimer: c.setTimer, clearTimer: () => {}, deliver: (m) => sent.push(m) });
  p.send(tap(c.t - 0.4, "A"));                        // done 0.4 s ago: 1.5 - 0.65 - 0.4 = 0.45 s of waits in front
  c.advance(3); p.send(tap(c.t - 2.0, "B"));          // done 2 s ago: already later than that, nothing added
  c.advance(3); p.send({ text: "x" });                // typed: as it is
  c.advance(3);
  assert.ok(Math.abs(sum(sent[0].replace(/ a$/, "")) - 0.45) <= 0.026, sent[0]); assert.ok(sent[0].endsWith(" a"));
  assert.equal(sent[1], "b"); assert.equal(sent[2], "x");
});
