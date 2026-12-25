// Sticks as the channel's 8 directions, and smooth turns.
(function (TP) {
  const { minus, eq } = TP;
  const LEFT = ["up", "down", "left", "right"];
  const RIGHT = ["upC", "downC", "leftC", "rightC"];
  /** The 8 directions from 0° (right), counterclockwise, as (up, down, left, right) names */
  const SECTORS = [["right"], ["up", "right"], ["up"], ["up", "left"], ["left"], ["down", "left"], ["down"], ["down", "right"]];
  const roundAway = (x) => Math.sign(x) * Math.round(Math.abs(x));

  /** A stick (each axis -1..1, y down positive) as 8 directions; names: its up, down, left, right. */
  function stickDirs(x, y, names, dead = 0.5) {
    if (Math.hypot(x, y) < dead) return new Set();
    let sector = roundAway(Math.atan2(-y, x) * 180 / Math.PI / 45) % 8;
    if (sector < 0) sector += 8;
    return new Set(SECTORS[sector].map((d) => names[LEFT.indexOf(d)]));
  }

  const LSET = new Set(LEFT);
  function sectorOf(s) {
    const d = new Set([...s].filter((n) => LSET.has(n)));
    if (!d.size) return null;
    const i = SECTORS.findIndex((x) => eq(new Set(x), d));
    return i < 0 ? null : i;
  }

  /** Smooth turns: a quick sweep of the left stick passes through every 45° direction on its way; those passing directions
   * cost tokens and say little. Drop one only if it lasted under minHold, nothing else changed with it, and the directions
   * before and after it are at most 90° apart: a sweep keeps a point at least every quarter turn, so its way round, its start
   * and its end are kept (a full circle still passes all four quadrants: spin attacks). */
  function smoothSticks(b, minHold) {
    if (minHold <= 0) return b;
    const ch = b.changes, out = [];
    for (let i = 0; i < ch.length; i++) {
      const c = ch[i], prev = out[out.length - 1];
      if (i + 1 < ch.length && prev) {
        const sp = sectorOf(prev.s), sn = sectorOf(ch[i + 1].s);
        if (sp !== null && sectorOf(c.s) !== null && sn !== null && ch[i + 1].t - c.t < minHold) {
          const rest = minus(c.s, LSET), d = Math.abs(sp - sn) % 8;
          if (eq(rest, minus(prev.s, LSET)) && eq(rest, minus(ch[i + 1].s, LSET)) && Math.min(d, 8 - d) <= 2) continue;   // passing
        }
      }
      if (prev && eq(prev.s, c.s)) continue;   // dropping one left the same direction twice in a row (a flick out and back)
      out.push(c);
    }
    return { ...b, changes: out };
  }

  Object.assign(TP, { LEFT, RIGHT, SECTORS, stickDirs, smoothSticks });
})(globalThis.TP = globalThis.TP || {});
