// Timed controller input -> the channel's chat commands, timed so the bot plays them back as they were played: in the
// bot's real time for a setup (core/setups.js, the active one unless given another: every word costs a little more than
// it lists, a hold or a release too).
// A batch: {t0, t1, held0: Set, changes: [{t, s: Set (the full state from t on)}], carry}
//   t0: when it starts (the bot's time 0), t1: when it ends, held0: held when it starts (by an earlier message's holds),
//   carry: holds go on into the next batch; else everything is let go at t1.
(function (TP) {
  const { Lang, eq, minus, sorted, timing } = TP;
  /** The bot's real time (in a setup) over a wait, a press (prefix, input), a hold or a release. */
  const waitTime = (w, setup) => timing(setup)({ kind: "wait", word: w, d: Lang.waits[w] });
  const pressTime = (prefix, name, setup) => timing(setup)({ kind: "press", name, prefix, d: Lang.pressDuration(prefix) });
  const keyTime = (setup) => timing(setup)({ kind: "hold" });
  /** Half the shortest wait (w1: 0.017 s listed, really 0.044 in OoT's setup): what waits round to at the finest. */
  const finest = (setup = TP.setup) => Math.min(...Object.keys(Lang.waits).map((w) => waitTime(w, setup))) / 2;
  const SNAP = 0.012;    // at the finest, a press this close to a timed variation's real length becomes that variation
  // With a coarser precision, a press with nothing else changing becomes a timed variation over these lengths (around
  // their real ones: a tap 0.08, plain 0.255, short 0.805, long 2.055; taps and plain presses widely, as only the press
  // counts; short and long presses only within 0.1 s, as their length does)
  const COARSE = [["t", 0, 0.16], ["", 0.16, 0.36], ["s", 0.7, 0.9], ["l", 1.95, 2.15]];
  const perSetup = new WeakMap();   // setup -> {desc: its waits by real ms, longest first; cache}
  function waitsOf(setup) {
    if (!perSetup.has(setup)) perSetup.set(setup, {
      desc: Object.keys(Lang.waits).map((name) => ({ name, ms: Math.round(waitTime(name, setup) * 1000) })).sort((a, b) => b.ms - a.ms),
      cache: new Map() });
    return perSetup.get(setup);
  }

  /** The fewest waits adding up to gap (in the setup's real time) within half, longest first. */
  function waitsFor(gap, half = finest(), setup = TP.setup) {
    if (gap < half) return [];
    const { desc, cache } = waitsOf(setup), g = Math.round(gap * 1000), h = Math.round(half * 1000), key = g * 10000 + h;
    if (!cache.has(key)) cache.set(key, fewest(g, h, desc));
    return cache.get(key);
  }

  function fewest(gap, half, desc) {
    for (let n = 1; n <= 4; n++) {
      let best = null;
      const combo = new Array(n).fill(0);
      const walk = (pos, from) => {   // combinations with replacement, in order
        if (pos === n) {
          const err = Math.abs(combo.reduce((a, i) => a + desc[i].ms, 0) - gap);
          if (err <= half && (best === null || err < best.err)) best = { err, combo: [...combo] };
          return;
        }
        for (let i = from; i < desc.length; i++) { combo[pos] = i; walk(pos + 1, i); }
      };
      walk(0, 0);
      if (best) return best.combo.map((i) => desc[i].name);
    }
    const out = [];   // long gaps: greedy
    let rest = gap;
    while (rest >= half) {
      const w = desc.find((w) => w.ms <= rest + half);
      out.push(w.name); rest -= w.ms;
    }
    return out;
  }

  function variation(length, precision, name, setup) {
    if (precision <= finest(setup) * 2) { const p = Lang.press.find(([pre]) => Math.abs(length - pressTime(pre, name, setup)) <= SNAP); return p ? p[0] : null; }
    const c = COARSE.find(([, lo, hi]) => lo <= length && length <= hi);
    return c ? c[0] : null;
  }

  /** precision: how close timing has to be (s); 0 is the finest (the shortest wait). Coarser means fewer tokens. */
  function compileBatch(b, precision = 0, setup = TP.setup) {
    if (b.carry && b.changes.length === 0) return [];   // nothing changed: whatever is held stays held on the bot by itself
    const half = Math.max(finest(setup), precision / 2);
    const toks = [];
    let cursor = b.t0, cur = b.held0;   // how far into the batch the bot's time has got; what it holds
    const waitTo = (t) => { for (const w of waitsFor(t - cursor, half, setup)) { toks.push(w); cursor += waitTime(w, setup); } };
    const key = (tok) => { toks.push(tok); cursor += keyTime(setup); };   // a hold or a release: 16 ms on the bot
    const ch = b.changes;
    let i = 0;
    while (i < ch.length) {
      const { t, s } = ch[i];
      waitTo(t);
      for (const n of sorted(minus(cur, s))) key("t" + n.toLowerCase());
      const added = sorted(minus(s, cur));
      if (added.length === 1 && i + 1 < ch.length && eq(ch[i + 1].s, minus(s, new Set(added)))) {
        const pre = variation(ch[i + 1].t - t, precision, added[0], setup);   // a press with nothing else changing: a timed variation
        if (pre !== null) {
          toks.push(pre + added[0].toLowerCase()); cursor += pressTime(pre, added[0], setup);
          cur = ch[i + 1].s; i += 2; continue;
        }
      }
      for (const n of added) key("h" + n.toLowerCase());
      cur = s; i += 1;
    }
    if (!b.carry && cur.size) waitTo(b.t1);   // let go at the end; carrying, holds simply go on
    if (!b.carry) for (const n of sorted(cur)) toks.push("t" + n.toLowerCase());
    return toks;
  }

  /** Messages of at most limit characters, cut between tokens (holds carry over the cut). */
  function splitMessage(tokens, limit = 500) {
    const parts = [];
    let cur = "";
    for (const tok of tokens) {
      if (cur && cur.length + 1 + tok.length > limit) { parts.push(cur); cur = tok; }
      else cur = cur ? cur + " " + tok : tok;
    }
    if (cur) parts.push(cur);
    return parts;
  }

  /** Batches one after another as one timeline (each starts where the one before left what was held). */
  function mergeBatches(bs) {
    return { t0: bs[0].t0, t1: bs[bs.length - 1].t1, held0: bs[0].held0, changes: bs.flatMap((b) => b.changes), carry: bs[bs.length - 1].carry };
  }

  Object.assign(TP, { finest, waitsFor, compileBatch, splitMessage, mergeBatches });
})(globalThis.TP = globalThis.TP || {});
