// A local stand-in for the bot (Null Reality's Twitch Plays Controller Hub: nullreality.com; source of its v1.5 at
// github.com/VexEverdaunt/TwitchPlaysControllerHub): what a chat message does to the
// controller, over time, in the times the channel lists (core/duration.js has the bot's real times). Where each rule
// comes from: DOCUMENTED by the channel: holds (h) last until let go, stop lets go of everything. Read in the bot's
// PUBLIC SOURCE (an older version than the one running): words run back to back, any press of a held input lets it go,
// holds survive the end of a message, words it doesn't know are skipped, stop ends the message. MEASURED live: letting
// go of a held input takes (almost) no time, whatever else is held.
(function (TP) {
  const { Lang, union, eq } = TP;

  /** A message's tokens, split at spaces. */
  const tokens = (message) => message.split(" ").filter((t) => t.length > 0);

  /** The time a step takes as the channel lists it: a press or a wait its length, the rest none. */
  const listed = (st) => st.d;

  /** [timeline of {t, s} from t=0, the message's duration, what is held after it, the steps: what each word the bot acts
   * on did, {kind: "press" | "wait" | "hold" | "release" | "stop", word, name, prefix, d (s, as listed)}].
   * cost(step): the seconds a step takes; by default as listed (core/duration.js has the bot's real ones). */
  function interpret(message, held0 = new Set(), cost = listed) {
    let t = 0;
    const held = new Set(held0), pressed = new Set(), tl = [], steps = [];
    const mark = () => {
      const s = union(held, pressed), last = tl[tl.length - 1];
      if (last && Math.abs(last.t - t) < 1e-9) tl[tl.length - 1] = { t, s };
      else if (!last || !eq(last.s, s)) tl.push({ t, s });
    };
    const step = (kind, word, name = null, prefix = "", d = 0) => { const st = { kind, word: word.toLowerCase(), name, prefix, d }; steps.push(st); return st; };
    mark();
    for (const tok of tokens(message)) {
      const low = tok.toLowerCase();
      if (low === "stop") { held.clear(); mark(); t += cost(step("stop", tok)); break; }   // and the message ends: nothing after it plays
      if (Lang.isWait(low)) { t += cost(step("wait", tok, null, "", Lang.waits[low])); continue; }
      let name = Lang.canon(tok), prefix = "";
      if (name === null && tok.length > 1 && "tslh".includes(low[0])) { name = Lang.canon(tok.slice(1)); prefix = low[0]; }
      if (name === null) continue;                                   // not a command: chat
      if (held.has(name)) { held.delete(name); mark(); t += cost(step("release", tok, name, prefix)); continue; }   // any variation of a held input lets it go
      if (prefix === "h") { held.add(name); mark(); t += cost(step("hold", tok, name, prefix)); continue; }
      pressed.add(name); mark();
      t += cost(step("press", tok, name, prefix, Lang.pressDuration(prefix)));
      pressed.delete(name); mark();
    }
    return [tl, t, held, steps];
  }

  Object.assign(TP, { tokens, interpret });
})(globalThis.TP = globalThis.TP || {});
