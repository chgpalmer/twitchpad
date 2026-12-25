// twitchpad's own shorthand, expanded into the channel's language before sending (the bot never sees it):
//   x(…)   let go of a held x around what's inside, then hold it again:  r(sw sw) → r sw sw hr
//   hx(…)  hold x around what's inside, then let go:                     hzl(zr) → hzl zr zl
//   …*n    the word or ( group ) just before, n times:                   (b w)*2 → b w b w
// A word directly followed by "(" makes a block; a "(" on its own only groups. A message with any word that isn't a
// command is chat, and goes as typed.
(function (TP) {
  const { Lang, isCommand } = TP;

  /** {text}: what to send; {text, error}: a mistake (text is as typed). */
  function expand(typed) {
    if (!/[()*]/.test(typed)) return { text: typed };
    const toks = typed.match(/\s+|\(|\)|\*\d*|[^\s()*]+/g) || [];
    if (toks.some((t) => !/^(\s+|\(|\)|\*\d*)$/.test(t) && !isCommand(t))) return { text: typed };   // chat
    const fail = (error) => ({ text: typed, error });
    let i = 0;
    /** Words up to a ")" (inside a block or group) or the end. */
    function seq(inside) {
      const out = [];
      let last = null;   // the words the last item made, for *n; null: nothing to repeat
      while (i < toks.length) {
        const t = toks[i];
        if (/^\s+$/.test(t)) { i++; last = null; continue; }
        if (t === ")") { if (!inside) throw new Error("a ) with no ( before it"); i++; return out; }
        if (t[0] === "*") {
          const n = Number(t.slice(1));
          if (!last) throw new Error(`${t} needs a word or ( ) just before it`);
          if (!(n >= 1 && n <= 99)) throw new Error(`${t}: repeat 1 to 99 times`);
          for (let k = 1; k < n; k++) out.push(...last);
          last = null; i++; continue;
        }
        if (t === "(") { i++; last = seq(true); out.push(...last); continue; }
        i++;
        if (toks[i] !== "(") { last = [t]; out.push(t); continue; }
        const low = t.toLowerCase(), held = low[0] === "h" && Lang.canon(low.slice(1)) !== null;
        if (!held && Lang.canon(low) === null) throw new Error(`${t}( : a block needs an input (r) or a hold (hzl)`);
        i++;
        const inner = seq(true);
        last = held ? [t, ...inner, low.slice(1)] : [t, ...inner, "h" + low];
        out.push(...last);
      }
      if (inside) throw new Error("a ( that isn't closed");
      return out;
    }
    try { return { text: seq(false).join(" ") }; } catch (e) { return fail(e.message); }
  }

  /** The words of a message as typed, shorthand taken out (for completing). */
  const words = (text) => text.split(/[\s()]+|\*\d*/).filter(Boolean);

  Object.assign(TP, { expand, words });
})(globalThis.TP = globalThis.TP || {});
