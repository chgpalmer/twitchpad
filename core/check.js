// Sequences: the token for each kind of press, and what the bot will make of a message (for the sequence box).
(function (TP) {
  const { Lang, tokens, interpret } = TP;
  /** The kinds of press the right-click menu offers: [name, prefix] */
  const KINDS = [["tap", "t"], ["press", ""], ["short", "s"], ["long", "l"], ["hold", "h"]];
  const tokenFor = (input, prefix) => prefix + input.toLowerCase();

  function known(tok) {
    const low = tok.toLowerCase();
    return tok === "͏" || low === "stop" || Lang.isWait(low) || Lang.canon(tok) !== null
      || (tok.length > 1 && "tslh".includes(low[0]) && Lang.canon(tok.slice(1)) !== null);
  }

  /** {unknown: words the bot skips, duration: s, heldAfter: inputs still held when it ends, tooLong} */
  function checkMessage(text) {
    const [, duration, held] = interpret(text);
    return { unknown: tokens(text).filter((t) => !known(t)), duration, heldAfter: [...held].sort(), tooLong: text.length > 498 };
  }

  /** One kind of press of one input or several together (a diagonal): several are held, then let go together. */
  function pressTokens(inputs, prefix) {
    if (inputs.length === 1) return tokenFor(inputs[0], prefix);
    if (prefix === "h") return [...inputs].sort().map((n) => "h" + n.toLowerCase()).join(" ");
    const d = Lang.pressDuration(prefix);
    return TP.compileBatch({ t0: 0, t1: d, held0: new Set(), changes: [{ t: 0, s: new Set(inputs) }, { t: d, s: new Set() }], carry: false }).join(" ");
  }

  /** What a word is, for colouring: the input it presses (whatever the variation), "wait", "stop", "mark" or "chat". */
  function wordKind(tok) {
    const low = tok.toLowerCase();
    if (tok === "\u034f") return "mark";
    if (low === "stop") return "stop";
    if (Lang.isWait(low)) return "wait";
    const n = Lang.canon(tok) ?? (tok.length > 1 && "tslh".includes(low[0]) ? Lang.canon(tok.slice(1)) : null);
    return n ?? "chat";
  }

  /** Fuzzy finding: null if the query's letters don't all appear in order (any case, spaces ignored); else a score, lower is
   * better: how spread out they are and how late they start, with a bonus when the query appears as it is. */
  function fuzzy(query, text) {
    const q = query.toLowerCase().replace(/\s+/g, ""), t = text.toLowerCase();
    if (!q) return 0;
    let at = -1, first = -1, gaps = 0;
    for (const ch of q) {
      const i = t.indexOf(ch, at + 1);
      if (i < 0) return null;
      if (first < 0) first = i; else gaps += i - at - 1;
      at = i;
    }
    return gaps + first * 0.1 - (t.includes(query.toLowerCase().trim()) ? 100 : 0);
  }

  Object.assign(TP, { KINDS, tokenFor, pressTokens, checkMessage, isCommand: known, wordKind, fuzzy });
})(globalThis.TP = globalThis.TP || {});
