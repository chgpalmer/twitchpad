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

  /** A short bit repeated back to back over many characters, which the bot ignores the whole message for (the setup's
   * shortRepeat, if it knows one). {chunk (trimmed), times} for the longest such run, or null. */
  function shortRepeat(text, setup = TP.setup) {
    if (!setup.shortRepeat) return null;
    const { bit, run } = setup.shortRepeat;
    let best = null;
    for (let n = 1; n <= bit; n++) {
      for (const m of text.matchAll(new RegExp(`([^]{${n}})\\1{${Math.ceil(run / n) - 1},}`, "g"))) {
        if (m[1].trim() && (!best || m[0].length > best.len)) best = { chunk: m[1].trim(), times: m[0].length / n, len: m[0].length };
      }
    }
    return best && { chunk: best.chunk, times: best.times };
  }

  /** {unknown: words the bot skips, duration: the bot's real time (s), listed: the time the channel's lists add up to,
   * heldAfter: inputs still held when it ends, tooLong, repeat: see shortRepeat, words, tooManyWords: more than the bot
   * plays (the setup's maxWords)}. For a setup (core/setups.js; the active one unless given another). */
  function checkMessage(text, setup = TP.setup) {
    const [, listed, held] = interpret(text), words = tokens(text).filter((t) => t !== "\u034f").length;
    return { unknown: tokens(text).filter((t) => !known(t)), duration: TP.botTime(text, new Set(), setup), listed, heldAfter: [...held].sort(),
      tooLong: text.length > 498, repeat: shortRepeat(text, setup), words, tooManyWords: words > setup.maxWords };
  }

  /** One kind of press of one input or several together (a diagonal): several are held, then let go together. */
  function pressTokens(inputs, prefix, setup = TP.setup) {
    if (inputs.length === 1) return tokenFor(inputs[0], prefix);
    if (prefix === "h") return [...inputs].sort().map((n) => "h" + n.toLowerCase()).join(" ");
    const d = TP.timing(setup)({ kind: "press", prefix, d: Lang.pressDuration(prefix) });   // as long as one press of it really is
    return TP.compileBatch({ t0: 0, t1: d, held0: new Set(), changes: [{ t: 0, s: new Set(inputs) }, { t: d, s: new Set() }], carry: false }, 0, setup).join(" ");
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

  /** The channel's other bot starts or stops you on a !play or !lurk anywhere in a message: "play", "lurk" (the last one,
   * if both), or null. */
  function playWord(text) {
    const m = String(text).toLowerCase().match(/(?<!\S)!(play|lurk)(?!\S)/g);
    return m ? m[m.length - 1].slice(1) : null;
  }

  Object.assign(TP, { KINDS, playWord, tokenFor, pressTokens, checkMessage, isCommand: known, wordKind, fuzzy });
})(globalThis.TP = globalThis.TP || {});
