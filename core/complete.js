// Completing and predicting words in the sequence box, from what is in it and what was sent: the most recent first.
(function (TP) {
  const { Lang, tokenFor, isCommand } = TP;
  const low = (w) => w.toLowerCase();

  /** Every word of the language, in the order completing offers them: plain inputs, then taps, shorts, longs and holds,
   * then the waits (the common ones first) and stop. */
  const WAITS = ["w", "w3", "w4", "w5", "w2", "w1", "sw", "lw", "tw"];
  const VOCAB = [...["", "t", "s", "l", "h"].flatMap((p) => Lang.inputs.map((n) => tokenFor(n, p))), ...WAITS, "stop"];

  /** The words that complete what was typed (any case): the recent ones (nearest first) that are commands, then the
   * language's; each once, spelt as the language spells them. */
  function completions(prefix, recent) {
    const p = low(prefix);
    if (!p) return [];
    const out = [...recent.filter(isCommand).map(low), ...VOCAB].filter((w) => w.startsWith(p));
    return [...new Set(out)];
  }

  /** Where a word was followed by another, nearest first: in the words before the cursor (from the end), then in what was
   * sent (newest message first, each from its end). Yields [index in its sequence, the sequence]. */
  function* places(before, sent) {
    for (const seq of [before, ...[...sent].reverse()]) for (let i = seq.length - 2; i >= 0; i--) yield [i, seq];
  }

  /** The words likely to come next, best first (commands only, each once), after `before` (the words before the cursor,
   * oldest first): what followed the last of them, most recently first. sent: what was sent, as word lists, oldest first. */
  function predictions(before, sent) {
    const b = before.map(low), last = b[b.length - 1], out = [];
    if (last === undefined) return [];
    for (const [i, seq] of places(b, sent.map((m) => m.map(low)))) if (seq[i] === last) out.push(seq[i + 1]);
    return [...new Set(out.filter(isCommand))];
  }

  Object.assign(TP, { VOCAB, completions, predictions });
})(globalThis.TP = globalThis.TP || {});
