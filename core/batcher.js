// Where batches end: once nothing has changed for `idle` seconds (what is held carries on), or at most every maxLen seconds;
// at maxLen, a press younger than `grace` waits to be let go (up to `grace`), so it isn't split across two messages
// (the bot would hold it until the next one arrives, 1.5 s on).
(function (TP) {
  const { eq, minus } = TP;
  const BOUNCE = 0.06;   // a button let go and pressed again within this is one press (a bounce, or a double read)

  class Batcher {
    constructor({ idle = 0.5, maxLen = 10.0, grace = 0.3 } = {}) {
      this.idle = idle; this.maxLen = maxLen; this.grace = grace;
      this.recording = false; this.t0 = 0;
      this.state = new Set();     // the latest sample
      this.held0 = new Set();
      this.changes = [];
      this.lastChange = 0;
      this.carried = new Set();   // held on the bot after the last batch, while not recording
      this.pressedAt = new Map(); // when each input now held went down
    }

    _start(t, h) { this.recording = true; this.t0 = t; this.held0 = h; this.changes = []; this.lastChange = t; }

    /** End the batch at t1. Carrying, its holds go on: into a new batch from t1, or (stop) held while idle. */
    _cut(t1, carry, stop = false) {
      const b = { t0: this.t0, t1, held0: this.held0, changes: this.changes, carry };
      if (carry && !stop) this._start(t1, this.state);
      else { this.recording = false; this.carried = carry ? this.state : new Set(); }
      return b;
    }

    /** An input pressed again within BOUNCE of its release in this batch: it was never let go. */
    _mergeBounces(t, s) {
      const ch = this.changes;
      const prev = ch.length ? ch[ch.length - 1].s : this.held0;
      for (const n of minus(s, prev)) {
        let j = ch.length - 1;
        while (j >= 0 && !ch[j].s.has(n)) j--;
        if (j < 0 || j + 1 >= ch.length || t - ch[j + 1].t > BOUNCE) continue;
        for (let k = j + 1; k < ch.length; k++) ch[k] = { t: ch[k].t, s: new Set([...ch[k].s, n]) };
      }
      const merged = [];
      for (const c of ch) if (!eq(merged.length ? merged[merged.length - 1].s : this.held0, c.s)) merged.push(c);
      this.changes = merged;
    }

    /** Forget everything (panic): nothing recording, nothing held on the bot. */
    reset() { this.recording = false; this.changes = []; this.carried = new Set(); this.held0 = new Set(); }

    /** End now and let go of everything (stopping): the batch so far, or, while idle, a release of what is held on the bot. */
    flush(t) {
      let b = null;
      if (this.recording) b = { t0: this.t0, t1: t, held0: this.held0, changes: this.changes, carry: false };
      else if (this.carried.size) b = { t0: t, t1: t, held0: this.carried, changes: [], carry: false };
      this.reset();
      return b ? [b] : [];
    }

    /** The batch so far, as it would be cut now; null when not recording. */
    peek(t) { return this.recording ? { t0: this.t0, t1: t, held0: this.held0, changes: this.changes, carry: false } : null; }

    /** A sample of what is held at t; returns the batches that end. */
    feed(t, s) {
      let changed = !eq(s, this.state);
      for (const n of minus(s, this.state)) this.pressedAt.set(n, t);
      for (const n of minus(this.state, s)) this.pressedAt.delete(n);
      this.state = s;
      if (!this.recording) {
        if (eq(s, this.carried)) return [];
        this._start(t, this.carried); changed = true;
      }
      if (changed) {
        this._mergeBounces(t, s);
        const last = this.changes[this.changes.length - 1];
        if (!last || !eq(last.s, s)) this.changes.push({ t, s });
        this.lastChange = t;
      }
      if (t - this.lastChange >= this.idle) return [this._cut(this.lastChange, s.size > 0, true)];   // still for a while: send it
      const fresh = [...s].some((n) => t - (this.pressedAt.get(n) ?? 0) < this.grace - 1e-9);         // pressed only just now
      if (t - this.t0 >= this.maxLen + (fresh ? this.grace : 0) - 1e-9) return [this._cut(t, true)];
      return [];
    }
  }

  Object.assign(TP, { Batcher, BOUNCE });
})(globalThis.TP = globalThis.TP || {});
