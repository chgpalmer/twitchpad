const test = require("node:test");
const assert = require("node:assert/strict");
const TP = require("./load.js");
const { S, Lang, interpret, compileBatch, waitsFor, splitMessage, Batcher, smoothSticks, SECTORS, LEFT, padState, COMMANDS, tokens } = TP;
const E = new Set();
const names = (s) => TP.sorted(s);
const states = (xs) => xs.map((x) => names(x.s));
const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} not within ${tol} of ${b}`);
const waitSum = (toks) => toks.reduce((a, t) => a + (Lang.waits[t] ?? 0), 0);
const B = (t0, t1, held0, changes, carry) => ({ t0, t1, held0, changes: changes.map(([t, s]) => ({ t, s })), carry });
const run = (b, p = 0) => interpret(compileBatch(b, p).join(" "), b.held0);

test("bot: plain press, hold and release, holds survive", () => {
  let [tl, dur, after] = interpret("a");
  assert.deepEqual(states(tl), [["A"], []]); near(dur, 0.2, 1e-9); assert.equal(after.size, 0);
  [tl, dur] = interpret("hup w4 tup");
  assert.deepEqual(states(tl), [["up"], []]); near(tl[1].t, 1.5, 1e-9); near(dur, 1.5, 1e-9);
  assert.deepEqual(names(interpret("hup")[2]), ["up"]);
});
test("bot: held before, stop, variations, case, chat and the mark", () => {
  const [tl, , after] = interpret("w a", S("up"));
  assert.deepEqual(states(tl), [["up"], ["A", "up"], ["up"]]); assert.deepEqual(names(after), ["up"]);
  assert.equal(interpret("hup hA w stop")[2].size, 0);
  near(interpret("sb")[1], 0.75, 1e-9); near(interpret("lb")[1], 2.0, 1e-9);
  assert.deepEqual(names(interpret("hl")[2]), ["L"]); assert.deepEqual(names(interpret("left")[0][0].s), ["left"]);
  near(interpret("lw")[1], 2.0, 1e-9); near(interpret("ta")[1], 0.025, 1e-9);
  near(interpret("w1 w2 w3 w4 w5 tw w sw lw")[1], 0.017 + 0.1 + 0.5 + 1.5 + 3.0 + 0.025 + 0.2 + 0.75 + 2.0, 1e-9);
  const r = interpret("hb sb"); assert.equal(r[2].size, 0); near(r[1], 0, 1e-9);
  assert.deepEqual(names(interpret("HUPC")[2]), ["upC"]); assert.deepEqual(names(interpret("hZr")[2]), ["ZR"]);
  assert.deepEqual(states(interpret("hello a")[0]), [["A"], []]);
  assert.deepEqual(interpret("a ͏")[0], interpret("a")[0]);
});

test("compile: taps become variations, long holds use waits", () => {
  assert.deepEqual(compileBatch(B(10, 10.2, E, [[10, S("A")], [10.2, E]], false)), ["a"]);
  assert.deepEqual(compileBatch(B(0, 0.76, E, [[0, S("B")], [0.76, E]], false)), ["sb"]);
  const toks = compileBatch(B(0, 1.3, E, [[0, S("up")], [1.3, E]], false));
  assert.equal(toks[0], "hup"); assert.equal(toks.at(-1), "tup"); near(waitSum(toks.slice(1, -1)), 1.3, 0.009);
});
test("compile: round trip through the bot", () => {
  const ch = [[0, S("up")], [0.35, S("up", "right")], [0.9, S("right")], [1.0, S("right", "A")], [1.2, S("right")], [2.05, E],
              [2.6, S("B")], [2.625, E], [3.3, S("ZL")], [3.9, S("ZL", "leftC")], [5.4, S("ZL")], [6.0, E]];
  const [tl, , after] = run(B(0, 6, E, ch, false));
  assert.equal(after.size, 0); assert.deepEqual(states(tl), ch.map(([, s]) => names(s)));
  tl.forEach((x, i) => near(x.t, ch[i][0], 0.0125));
});
test("compile: simultaneous sorted, carry keeps holds, nothing changed sends nothing, end lets go", () => {
  const toks = compileBatch(B(0, 1, E, [[0, S("B", "A")], [1, E]], false));
  assert.deepEqual(toks.slice(0, 2), ["ha", "hb"]); assert.deepEqual(toks.slice(-2), ["ta", "tb"]);
  const b = B(0, 2, E, [[0.5, S("up")]], true);
  assert.equal(compileBatch(b).at(-1), "hup"); assert.ok(!compileBatch(b).includes("tup"));
  const [, dur, after] = run(b); assert.deepEqual(names(after), ["up"]); near(dur, 0.5, 0.009);
  const t2 = compileBatch(B(2, 3, S("up"), [[2.4, E]], false)); assert.ok(!t2.includes("hup")); assert.equal(t2.at(-1), "tup");
  assert.deepEqual(compileBatch(B(0, 0.25, S("R"), [], true)), []);
  const [tl, , a2] = run(B(0, 1, E, [[0.2, S("A")]], false)); assert.equal(a2.size, 0); near(tl.at(-1).t, 1.0, 0.009);
});
test("compile: split at 500, coarse waits, mashes, press lengths snap", () => {
  const toks = Array.from({ length: 80 }, () => ["hup", "w4", "tup", "a"]).flat();
  const parts = splitMessage(toks);
  assert.ok(parts.length > 1 && parts.every((p) => p.length <= 500)); assert.equal(parts.join(" "), toks.join(" "));
  const w = waitsFor(0.35, 0.025); assert.ok(w.length <= 3); near(waitSum(w), 0.35, 0.025);
  assert.deepEqual(waitsFor(0.02, 0.025), []); near(waitSum(waitsFor(1.3, 0.0085)), 1.3, 0.0085);
  const ch = []; for (let k = 0; k < 6; k++) ch.push([k * 0.2, S("Y")], [k * 0.2 + 0.08, E]);
  const m = compileBatch(B(0, 1.1, E, ch, false), 0.05);
  assert.equal(m.filter((t) => t.endsWith("y")).length, 6); assert.ok(m.filter((t) => t.endsWith("y")).every((t) => t === "ty")); assert.ok(m.length <= 14);
  for (const [len, tok] of [[0.05, "ta"], [0.15, "a"], [0.28, "a"], [0.72, "sa"], [0.82, "sa"], [1.95, "la"], [2.08, "la"]])
    assert.deepEqual(compileBatch(B(0, len, E, [[0, S("A")], [len, E]], false), 0.05), [tok], `${len}`);
  for (const len of [0.4, 0.55, 1.0, 1.6, 2.5]) {
    const t = compileBatch(B(0, len, E, [[0, S("up")], [len, E]], false), 0.05);
    assert.equal(t[0], "hup"); assert.equal(t.at(-1), "tup"); near(waitSum(t.slice(1, -1)), len, 0.0251);
  }
});

/** Feeds samples every 1/120 s up to `until`; samples: [t, state] changes. */
function drive(b, samples, until) {
  const out = []; let i = 0, cur = E;
  for (let k = 0; ; k++) {
    const t = k / 120; if (t > until + 1e-9) break;
    while (i < samples.length && samples[i][0] <= t + 1e-9) cur = samples[i++][1];
    out.push(...b.feed(t, cur));
  }
  return out;
}
test("batcher: idle ends, steady holds, steering, resting on R", () => {
  let out = drive(new Batcher(), [[1, S("A")], [1.2, E], [1.5, S("B")], [1.7, E]], 3);
  assert.equal(out.length, 1); near(out[0].t0, 1, 0.01); near(out[0].t1, 1.7, 0.01); assert.ok(!out[0].carry);
  assert.deepEqual(states(out[0].changes), [["A"], [], ["B"], []]);
  out = drive(new Batcher(), [[1, S("up")], [5, E]], 7);
  assert.equal(out.length, 2); assert.ok(out[0].carry); near(out[0].t1, 1, 0.01);
  assert.deepEqual(names(out[1].held0), ["up"]); assert.ok(!out[1].carry); assert.deepEqual(states(out[1].changes), [[]]);
  out = drive(new Batcher(), [[1, S("up")], [2, S("up", "right")], [3, S("right")], [4, E]], 6);
  assert.equal(out.length, 4); assert.ok(out.slice(0, 3).every((b) => b.carry) && !out[3].carry);
  out = drive(new Batcher(), [[1, S("A")], [1.2, S("R")], [3, E], [3.1, S("A")], [3.3, E]], 5);
  assert.equal(out.length, 2); assert.deepEqual(names(out[0].changes.at(-1).s), ["R"]);
  assert.deepEqual(states(out[1].changes), [[], ["A"], []]);
});
test("batcher: max length carries, changes live, bounces, peek, reset", () => {
  const steps = Array.from({ length: 10 }, (_, i) => [0.5 + 0.3 * i, i % 2 === 0 ? S("up") : S("up", "A")]); steps.push([3.5, E]);
  let out = drive(new Batcher({ idle: 0.5, maxLen: 2 }), steps, 5);
  assert.ok(out.length >= 2 && out[0].carry && Math.abs(out[0].t1 - out[1].t0) < 1e-9 && out[1].held0.size > 0);
  const b = new Batcher({ idle: 0.5, maxLen: 10, grace: 0 }); b.maxLen = 1;
  out = drive(b, Array.from({ length: 20 }, (_, i) => [0.2 * i, i % 2 === 0 ? S("up") : S("left")]), 3.9);
  assert.ok(out.length >= 3 && out.every((x) => x.t1 - x.t0 <= 1 + 1e-6));
  out = drive(new Batcher(), [[1, S("start")], [1.1, E], [1.15, S("start")], [1.27, E]], 3);
  assert.equal(out.length, 1); assert.deepEqual(states(out[0].changes), [["start"], []]); near(out[0].changes[1].t, 1.27, 0.01);
  out = drive(new Batcher(), [[1, S("A")], [1.1, E], [1.3, S("A")], [1.4, E]], 3);
  assert.deepEqual(states(out[0].changes), [["A"], [], ["A"], []]);
  const p = new Batcher(); assert.equal(p.peek(0), null);
  p.feed(1.0, S("up")); p.feed(1.4, E);
  const pk = p.peek(1.45); assert.equal(pk.t0, 1); assert.equal(pk.t1, 1.45); assert.deepEqual(states(pk.changes), [["up"], []]);
  p.reset(); assert.equal(p.peek(2), null);
  out = drive(p, [[3, S("up")], [3.2, E]], 5); assert.equal(out[0].held0.size, 0);
});
test("batcher: grace keeps a fresh press whole, up to max plus grace", () => {
  const tap = [[0.1, S("A")], [0.2, E], [1.0, S("up")], [1.2, E]];
  let out = drive(new Batcher({ idle: 1, maxLen: 1, grace: 0.3 }), tap, 3);
  near(out[0].t1, 1.2, 0.01); assert.deepEqual(states(out[0].changes), [["A"], [], ["up"], []]);
  out = drive(new Batcher({ idle: 1, maxLen: 1, grace: 0.3 }), [[0.1, S("A")], [0.2, E], [1.0, S("up")], [3, E]], 4);
  assert.ok(out[0].carry); near(out[0].t1, 1.3, 0.01);
  out = drive(new Batcher({ idle: 1, maxLen: 1, grace: 0.3 }), [[0.1, S("up")], [0.4, S("up", "A")], [0.5, S("up")], [3, E]], 4);
  near(out[0].t1, 1.1, 0.01);
  out = drive(new Batcher({ idle: 0.5, maxLen: 1, grace: 0.3 }), Array.from({ length: 20 }, (_, i) => [0.2 * i, i % 2 === 0 ? S("up") : S("left")]), 3.9);
  assert.ok(out.length >= 3 && out.every((x) => x.t1 - x.t0 <= 1.3 + 1e-6));
  out = drive(new Batcher({ idle: 1, maxLen: 1, grace: 0 }), tap, 3); near(out[0].t1, 1.1, 0.01);
});

const sweep = (sectors, each, other = E) => {
  const ch = []; let t = 0;
  for (const i of sectors) { ch.push({ t, s: TP.union(new Set(SECTORS[i]), other) }); t += each; }
  ch.push({ t, s: other });
  return { t0: 0, t1: t, held0: E, changes: ch, carry: false };
};
const dirs = (b) => b.changes.map((c) => names(new Set([...c.s].filter((n) => LEFT.includes(n)))));
test("smooth turns", () => {
  assert.deepEqual(dirs(smoothSticks(sweep([0, 1, 2, 3, 4], 0.04), 0.08)), [["right"], ["up"], ["left"], []]);
  const slow = sweep([0, 1, 2, 3, 4], 0.15); assert.deepEqual(smoothSticks(slow, 0.08).changes, slow.changes);
  const circle = sweep([0, 1, 2, 3, 4, 5, 6, 7, 0], 0.03), kept = dirs(smoothSticks(circle, 0.08));
  for (const q of ["right", "up", "left", "down"]) assert.ok(kept.some((k) => k.length === 1 && k[0] === q));
  assert.ok(kept.length < dirs(circle).length);
  const flip = dirs(smoothSticks(sweep([2, 1, 0, 7, 6], 0.03), 0.08));
  assert.deepEqual(flip[0], ["up"]); assert.deepEqual(flip.at(-2), ["down"]); assert.ok(flip.some((k) => k.length === 1 && k[0] === "right"));
  const other = sweep([0, 1, 2], 0.03); other.changes[1] = { t: other.changes[1].t, s: TP.union(other.changes[1].s, S("A")) };
  assert.deepEqual(smoothSticks(other, 0.08).changes, other.changes);
  const off = sweep([0, 1, 2, 3, 4], 0.04); assert.equal(smoothSticks(off, 0), off);
});

test("pad: by position, triggers, sticks, home", () => {
  const gp = (pressed, axes = [0, 0, 0, 0], values = {}) => ({
    buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: values[i] ?? (pressed.includes(i) ? 1 : 0) })), axes });
  assert.deepEqual(names(padState(gp([1, 0, 3, 2])).held), ["A", "B", "X", "Y"]);
  assert.deepEqual(names(padState(gp([4, 5, 8, 9, 11, 12])).held), ["C", "L", "R", "select", "start", "upD"]);
  assert.deepEqual(names(padState(gp([6, 7], undefined, { 6: 0.3, 7: 0.9 })).held), ["ZR"]);
  assert.deepEqual(names(padState(gp([], [0, -1, 0.7, 0.7])).held), ["down" + "C", "right" + "C", "up"].sort());
  assert.deepEqual(names(padState(gp([], [0.3, 0.3, 0, 0])).held), []);
  assert.ok(padState(gp([16])).home);
});

test("commands: as the chat plays them, every token known, nothing left held", () => {
  const msg = (n) => COMMANDS.find((c) => c.name === n).message;
  assert.equal(msg("Sun's Song"), "ta tr tx ta tr tx"); assert.equal(msg("Song of Storms"), "tl tr tx tl tr tx");
  assert.equal(msg("Bolero of Fire"), "tr tl tr tl ta tr ta tr");
  assert.equal(msg("Save"), "start sw r w r w r w r sw a sw up a lw b w b");
  assert.equal(COMMANDS.length, 15); assert.ok(COMMANDS.every((c) => c.group === "Ocarina of Time"));
  const known = (tok) => { const l = tok.toLowerCase(); return l === "stop" || Lang.isWait(l) || Lang.canon(tok) || (tok.length > 1 && "tslh".includes(l[0]) && Lang.canon(tok.slice(1))); };
  for (const c of COMMANDS) { assert.ok(tokens(c.message).every(known), c.name); assert.equal(interpret(c.message)[2].size, 0, c.name); }
});

test("batcher: flush ends now and lets go of everything, recording or not", () => {
  const b = new Batcher({ idle: 0.4, maxLen: 1.5 });
  b.feed(1.0, S("up")); b.feed(1.2, S("up", "A"));
  let out = b.flush(1.3);
  assert.equal(out.length, 1); assert.ok(!out[0].carry);
  assert.equal(interpret(compileBatch(out[0]).join(" "))[2].size, 0);   // nothing left held on the bot
  assert.equal(b.recording, false); assert.deepEqual(b.flush(1.4), []);
  const c = new Batcher({ idle: 0.4, maxLen: 1.5 });
  drive(c, [[0, S("up")]], 1);   // a steady hold: sent, carried, not recording
  assert.equal(c.recording, false);
  out = c.flush(2);
  assert.deepEqual(compileBatch(out[0]), ["tup"]);
});

test("sequences: one token per kind of press, checking what the bot will make of a message", () => {
  assert.deepEqual(TP.KINDS.map(([, p]) => TP.tokenFor("A", p)), ["ta", "a", "sa", "la", "ha"]);
  assert.equal(TP.tokenFor("upC", "h"), "hupc");
  let c = TP.checkMessage("hzr r w tw left w hr");
  assert.deepEqual(c.unknown, []); near(c.duration, 0.2 + 0.2 + 0.025 + 0.2 + 0.2, 1e-9); assert.deepEqual(c.heldAfter, ["R", "ZR"]);
  c = TP.checkMessage("ha w a foo  w9 ͏");
  assert.deepEqual(c.unknown, ["foo", "w9"]); assert.deepEqual(c.heldAfter, []);
  assert.equal(TP.checkMessage("a".repeat(600)).tooLong, true);
  assert.deepEqual(["a", "HUPC", "lw", "stop", "sleft", "idea", "that's"].map(TP.isCommand), [true, true, true, true, true, false, false]);
});

test("presses of several inputs at once (a diagonal) are holds let go together", () => {
  assert.equal(TP.pressTokens(["A"], "s"), "sa");
  assert.equal(TP.pressTokens(["up", "right"], "h"), "hright hup");
  assert.equal(TP.pressTokens(["up", "right"], ""), "hright hup w tright tup");
  const [tl, dur, after] = interpret(TP.pressTokens(["upC", "leftC"], "s"));
  assert.deepEqual(names(tl[0].s), ["leftC", "upC"]); near(dur, 0.75, 0.01); assert.equal(after.size, 0);
});

test("each word's kind for colouring: the input it presses (any variation), a wait, stop, or chat", () => {
  assert.deepEqual(["ta", "a", "HA", "sa", "la"].map(TP.wordKind), ["A", "A", "A", "A", "A"]);
  assert.deepEqual(["hupc", "c", "tleftd", "zr", "w4", "stop", "idea", "͏"].map(TP.wordKind), ["upC", "C", "leftD", "ZR", "wait", "stop", "chat", "mark"]);
});

test("fuzzy finding: the letters in order, closer together and earlier is better", () => {
  assert.equal(TP.fuzzy("zlu", "zelda's lullaby") !== null, true);
  assert.equal(TP.fuzzy("xyz", "zelda's lullaby"), null);
  assert.equal(TP.fuzzy("", "anything"), 0);
  assert.ok(TP.fuzzy("slow", "fish slow") < TP.fuzzy("slow", "song of storms with lows"));
  assert.ok(TP.fuzzy("sun", "sun's song") < TP.fuzzy("sun", "saria's song unused"));
  assert.ok(TP.fuzzy("Song", "Song of Time") !== null);   // any case
});
test("completing a word: recent ones first, then the language", () => {
  assert.deepEqual(TP.completions("tdo", ["tdownc", "hello", "tup"]).slice(0, 2), ["tdownc", "tdown"]);   // recent, then the rest
  assert.equal(TP.completions("t", ["a", "tupc", "tup"])[0], "tupc");   // the most recent with that start
  assert.deepEqual(TP.completions("he", ["hello"]).includes("hello"), false);   // chat isn't offered
  assert.equal(TP.completions("tup", ["tup", "tupc"])[0], "tup");   // a whole word can be the best match
  assert.equal(TP.completions("TD", ["Tdown"])[0], "tdown");   // any case; offered as the language spells it
});
test("completing a word: with nothing recent, plain inputs first; waits and stop; no match", () => {
  assert.equal(TP.completions("u", [])[0], "up");
  assert.equal(TP.completions("le", [])[0], "left");
  assert.deepEqual(TP.completions("w", []).slice(0, 3), ["w", "w3", "w4"]);   // the common waits first
  assert.equal(TP.completions("td", [])[0], "tdown");   // not td (a tap of D): the common ones first
  assert.equal(TP.completions("d", [])[0], "down");
  assert.equal(TP.completions("st", [])[0], "start");
  assert.ok(TP.completions("st", []).includes("stop"));
  assert.deepEqual(TP.completions("q", []), []);
  assert.deepEqual(TP.completions("", ["a"]), []);
  assert.equal(new Set(TP.completions("t", ["tup", "tup"])).size, TP.completions("t", ["tup", "tup"]).length);   // no repeats
});
test("predicting the next word: what followed it last, in the box, then in what was sent", () => {
  const W = (t) => t.split(" ");
  assert.equal(TP.predictions(W("w y w y"), [])[0], "w");
  assert.equal(TP.predictions(W("w y w y w"), [])[0], "y");
  assert.deepEqual(TP.predictions(W("a"), [W("a b"), W("a c")]), ["c", "b"]);   // newest first
  assert.deepEqual(TP.predictions(W("a x a"), [W("a c")]), ["x", "c"]);       // the box first
  assert.deepEqual(TP.predictions(W("a"), [W("a hello")]), []);                // chat isn't offered
  assert.deepEqual(TP.predictions([], [W("a b")]), []);
  assert.deepEqual(TP.predictions(W("A"), [W("a B")]), ["b"]);                 // any case
});
test("expanding: blocks let go of (or hold) an input around what's inside", () => {
  const x = (t) => TP.expand(t).text;
  assert.equal(x("r(sw sw)"), "r sw sw hr");
  assert.equal(x("r()"), "r hr");
  assert.equal(x("hzl(zr)"), "hzl zr zl");
  assert.equal(x("hleft r(sw sw)"), "hleft r sw sw hr");
  assert.equal(x("r(hzl((zr w)*2))"), "r hzl zr w zr w zl hr");   // nested
  assert.equal(x("R(a)"), "R a hr");
});
test("expanding: *n repeats the word or group just before it", () => {
  const x = (t) => TP.expand(t).text;
  assert.equal(x("tupc*2"), "tupc tupc");
  assert.equal(x("(b w)*4 b"), "b w b w b w b w b");
  assert.equal(x("r((tw ty)*7 tw)"), "r " + "tw ty ".repeat(7) + "tw hr");
  assert.equal(x("(a b)"), "a b");
});
test("expanding: plain messages and chat are left as they are", () => {
  for (const t of ["hup w4 tup", "lol (jk)", "nice :)", "hello (", "2*3 is 6"]) {
    const r = TP.expand(t);
    assert.equal(r.text, t); assert.equal(r.error, undefined);
  }
});
test("expanding: mistakes are reported, not sent", () => {
  for (const t of ["r(sw", "sw)", "*3", "a *3", "tr(a)", "w(a)", "stop(a)", "a*0"]) assert.ok(TP.expand(t).error, t);
});
