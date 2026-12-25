// Timed controller input -> the channel's chat commands.
// A batch: {t0, t1, held0: Set, changes: [{t, s: Set (the full state from t on)}], carry}
//   t0: when it starts (the bot's time 0), t1: when it ends, held0: held when it starts (by an earlier message's holds),
//   carry: holds go on into the next batch; else everything is let go at t1.
(function (TP) {
  const { Lang, eq, minus, sorted } = TP;
  const HALF = 0.0085;   // half the shortest wait (w1, 0.017 s): what waits round to at the finest
  const SNAP = 0.012;    // at the finest, a press this close to a timed variation's length becomes that variation
  // With a coarser precision, a press with nothing else changing becomes a timed variation over these lengths
  // (taps and short presses widely, as only the press counts; 0.75 s and 2.0 s presses only within 0.1 s, as their length does)
  const COARSE = [["t", 0, 0.1], ["", 0.1, 0.3], ["s", 0.65, 0.85], ["l", 1.9, 2.1]];
  const WAITS_DESC = Object.entries(Lang.waits).sort((a, b) => b[1] - a[1]).map(([name, v]) => ({ name, ms: Math.round(v * 1000) }));
  const cache = new Map();

  /** The fewest waits adding up to gap within half, longest first. */
  function waitsFor(gap, half = HALF) {
    if (gap < half) return [];
    const g = Math.round(gap * 1000), h = Math.round(half * 1000), key = g * 10000 + h;
    if (!cache.has(key)) cache.set(key, fewest(g, h));
    return cache.get(key);
  }

  function fewest(gap, half) {
    for (let n = 1; n <= 4; n++) {
      let best = null;
      const combo = new Array(n).fill(0);
      const walk = (pos, from) => {   // combinations with replacement, in order
        if (pos === n) {
          const err = Math.abs(combo.reduce((a, i) => a + WAITS_DESC[i].ms, 0) - gap);
          if (err <= half && (best === null || err < best.err)) best = { err, combo: [...combo] };
          return;
        }
        for (let i = from; i < WAITS_DESC.length; i++) { combo[pos] = i; walk(pos + 1, i); }
      };
      walk(0, 0);
      if (best) return best.combo.map((i) => WAITS_DESC[i].name);
    }
    const out = [];   // long gaps: greedy
    let rest = gap;
    while (rest >= half) {
      const w = WAITS_DESC.find((w) => w.ms <= rest + half);
      out.push(w.name); rest -= w.ms;
    }
    return out;
  }

  function variation(length, precision) {
    if (precision <= HALF * 2) { const p = Lang.press.find(([, d]) => Math.abs(length - d) <= SNAP); return p ? p[0] : null; }
    const c = COARSE.find(([, lo, hi]) => lo <= length && length <= hi);
    return c ? c[0] : null;
  }

  /** precision: how close timing has to be (s); 0 is the finest (the shortest wait). Coarser means fewer tokens. */
  function compileBatch(b, precision = 0) {
    if (b.carry && b.changes.length === 0) return [];   // nothing changed: whatever is held stays held on the bot by itself
    const half = Math.max(HALF, precision / 2);
    const toks = [];
    let cursor = b.t0, cur = b.held0;   // how far into the batch the bot's time has got; what it holds
    const waitTo = (t) => { for (const w of waitsFor(t - cursor, half)) { toks.push(w); cursor += Lang.waits[w]; } };
    const ch = b.changes;
    let i = 0;
    while (i < ch.length) {
      const { t, s } = ch[i];
      waitTo(t);
      for (const n of sorted(minus(cur, s))) toks.push("t" + n.toLowerCase());
      const added = sorted(minus(s, cur));
      if (added.length === 1 && i + 1 < ch.length && eq(ch[i + 1].s, minus(s, new Set(added)))) {
        const pre = variation(ch[i + 1].t - t, precision);   // a press with nothing else changing: a timed variation
        if (pre !== null) {
          toks.push(pre + added[0].toLowerCase()); cursor += Lang.pressDuration(pre);
          cur = ch[i + 1].s; i += 2; continue;
        }
      }
      for (const n of added) toks.push("h" + n.toLowerCase());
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

  Object.assign(TP, { HALF, waitsFor, compileBatch, splitMessage, mergeBatches });
})(globalThis.TP = globalThis.TP || {});
