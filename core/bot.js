// A local stand-in for the channel's bot (Null Reality's Twitch Plays Controller Hub): what a chat message does to the
// controller, over time. Tokens run back to back, a release takes no time, holds survive the end of a message,
// any variation of a held input lets it go, words it doesn't know are skipped (chat).
(function (TP) {
  const { Lang, union, eq } = TP;

  /** A message's tokens, split at spaces. */
  const tokens = (message) => message.split(" ").filter((t) => t.length > 0);

  /** [timeline of {t, s} from t=0, the message's duration, what is held after it]. */
  function interpret(message, held0 = new Set()) {
    let t = 0;
    const held = new Set(held0), pressed = new Set(), tl = [];
    const mark = () => {
      const s = union(held, pressed), last = tl[tl.length - 1];
      if (last && Math.abs(last.t - t) < 1e-9) tl[tl.length - 1] = { t, s };
      else if (!last || !eq(last.s, s)) tl.push({ t, s });
    };
    mark();
    for (const tok of tokens(message)) {
      const low = tok.toLowerCase();
      if (low === "stop") { held.clear(); mark(); continue; }
      if (Lang.isWait(low)) { t += Lang.waits[low]; continue; }
      let name = Lang.canon(tok), prefix = "";
      if (name === null && tok.length > 1 && "tslh".includes(low[0])) { name = Lang.canon(tok.slice(1)); prefix = low[0]; }
      if (name === null) continue;                                   // not a command: chat
      if (held.has(name)) { held.delete(name); mark(); continue; }   // any variation of a held input lets it go
      if (prefix === "h") { held.add(name); mark(); continue; }
      pressed.add(name); mark();
      t += Lang.pressDuration(prefix);
      pressed.delete(name); mark();
    }
    return [tl, t, held];
  }

  Object.assign(TP, { tokens, interpret });
})(globalThis.TP = globalThis.TP || {});
