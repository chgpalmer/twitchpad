// Sending within Twitch's limits for an account that isn't the broadcaster, a mod or a VIP (1 message a second in a
// channel, 20 in 30 s; over either, Twitch ignores you for an hour), with margins: at least minGap apart, at most
// windowCount in any windowSeconds; from softCount in the window on, slowGap apart (the rate the window can sustain), so a
// busy stretch slows down instead of using the window up and then stalling. And never before the bot has played the one
// before (plus botMargin). Batches that pile up while waiting for a turn are merged into one timeline; a repeat of the
// previous message gets the invisible mark (Twitch refuses an identical message within 30 s).
// Outgoing: {batch}, {text} (a message as is), {chat} (for the channel's other bot: !play, !lurk; never merged, kept by clear).
(function (TP) {
  const { compileBatch, mergeBatches, splitMessage, waitsFor, finest } = TP;
  const LIMIT = 498;          // Twitch takes 500 characters; 2 kept for the repeat mark
  const MARK = "͏";      // invisible: what Twitch Plays chats add so a repeat isn't refused (the bot ignores it)

  function dedupe(text, last, lastTime, now) { return text === last && now - lastTime < 30 ? `${text} ${MARK}` : text; }

  class Paced {
    constructor(o = {}) {
      // 1.5 s, not 1.1: Twitch passes messages on with 0.3–0.75 s of wobble (measured 24 Dec), so two sent closer could
      // reach it under a second apart and the second be refused ("sending messages too quickly")
      this.minGap = o.minGap ?? 1.5;
      this.windowCount = o.windowCount ?? 20; this.windowSeconds = o.windowSeconds ?? 30.5;
      this.softCount = o.softCount ?? 10; this.slowGap = o.slowGap ?? 1.55;
      this.setup = o.setup ?? TP.setup;   // what the bot is like (core/setups.js): how long it really takes, so when it's done
      this.botMargin = o.botMargin ?? TP.CHAT.botMargin;
      // Steady delay: what you played goes `buffer` s after you did it (waits padded in front), so a release that has to
      // wait for the next message still lands on time. A floor: anything already later goes as it is; typed text too.
      // transit: from delivering a message until the bot has it (measured: TP.CHAT).
      this.buffer = o.buffer ?? 0; this.transit = o.transit ?? TP.CHAT.transit;
      this.precision = o.precision ?? 0.05;
      this.deliver = o.deliver ?? (() => {});          // (text, note): a game message
      this.deliverChat = o.deliverChat ?? this.deliver; // (text, note): chat for the channel
      this.now = o.now ?? (() => Date.now() / 1000);
      this.setTimer = o.setTimer ?? ((fn, s) => setTimeout(fn, s * 1000));
      this.clearTimer = o.clearTimer ?? ((h) => clearTimeout(h));
      this.items = [];   // {o, queued}
      this.times = [];
      this.last = -Infinity; this.lastText = null;
      this.botEnd = -Infinity;   // when the bot will have played everything sent so far
      this.timer = null;
    }

    send(o) { this.items.push({ o, queued: this.now() }); this._kick(); }
    /** Drop everything not yet sent but chat (!lurk still goes). */
    clear() { this.items = this.items.filter((x) => x.o.chat !== undefined); }
    /** Drop everything, chat too (leaving the channel). */
    clearAll() { this.items = []; }
    pending() { return this.items.length; }
    /** Messages sent in the last `window` seconds. */
    budget(window = 30) { const n = this.now(); return this.times.filter((x) => n - x < window).length; }

    _dueAt() {
      const n = this.now();
      const recent = this.times.filter((x) => n - x < this.windowSeconds).length;
      let until = Math.max(this.last + (recent >= this.softCount ? this.slowGap : this.minGap), this.botEnd + this.botMargin);
      if (this.times.length >= this.windowCount) until = Math.max(until, this.times[this.times.length - this.windowCount] + this.windowSeconds);
      return until;
    }

    _kick() {
      while (this.timer === null && this.items.length) {
        const wait = this._dueAt() - this.now();
        if (wait > 1e-9) { this.timer = this.setTimer(() => { this.timer = null; this._kick(); }, wait); return; }
        this._step();
      }
    }

    /** The next message from the front of the queue: {text, n (items used), queued, chat}; null if it says nothing. */
    _takeNext() {
      const { o, queued } = this.items[0];
      if (o.text !== undefined) { this.items.shift(); return { text: o.text, n: 1, queued, since: o.since ?? queued, chat: false, played: o.since !== undefined }; }
      if (o.chat !== undefined) { this.items.shift(); return { text: o.chat, n: 1, queued, since: queued, chat: true }; }
      const run = [];
      for (const { o: x } of this.items) { if (x.batch) run.push(x.batch); else break; }
      let k = run.length, toks = [];
      while (k >= 1) {   // as many as fit in one message
        toks = compileBatch(mergeBatches(run.slice(0, k)), this.precision, this.setup);
        if (toks.join(" ").length <= LIMIT - (this.buffer ? 14 : 0) || k === 1) break;   // room for the steady delay's waits
        k--;
      }
      this.items.splice(0, k);
      if (!toks.length) return null;
      const parts = splitMessage(toks, LIMIT - (this.buffer ? 14 : 0));
      for (const part of parts.slice(1).reverse()) this.items.unshift({ o: { text: part, since: run[0].t0 }, queued });   // the rest follows in turn
      return { text: parts[0], n: k, queued, since: run[0].t0, chat: false, played: true };
    }

    _step() {
      const next = this._takeNext();
      if (!next) return;
      const now = this.now(), start = Math.max(now, this.botEnd);
      let body = next.text;
      if (this.buffer > 0 && next.played) {   // played live, not long ago: waits in front, so it plays `buffer` after it was done
        const lead = waitsFor(next.since + this.buffer - this.transit - start, Math.max(finest(this.setup), this.precision / 2), this.setup);
        if (lead.length) body = [...lead, body].join(" ");
      }
      const text = dedupe(body, this.lastText, this.last, now);
      const note = `+${(now - next.queued).toFixed(1)}s` + (next.n > 1 ? ` ×${next.n}` : "");
      // since: when what it sends began (its first input, or when it was queued)
      try { (next.chat ? this.deliverChat : this.deliver)(text, note, { since: next.since }); } catch (e) { console.error("twitchpad", e); }
      this.last = this.now(); this.lastText = text;
      this.times.push(this.last); if (this.times.length > 200) this.times.shift();
      this.botEnd = start + TP.botTime(text, new Set(), this.setup);   // the bot's real time over it (core/duration.js)
    }
  }

  Object.assign(TP, { Paced, dedupe, LIMIT, MARK });
})(globalThis.TP = globalThis.TP || {});
