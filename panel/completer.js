// Completing in the sequence box: what Tab would put in shows in grey after the cursor (when only closing brackets follow), and the
// next word is predicted from what came after the last one. Tab takes the grey (and a space). On a word already whole,
// with others starting so (w: w3, w4 …), Tab swaps it for the next of them, Shift+Tab back; a space or anything else keeps
// it. Backspace straight after Tab undoes it; Escape hides the grey. Brackets pair as in a code editor: ( puts in () with
// the cursor between, ) steps over a ) already there, Backspace between () takes both.
(function (TP) {
  TP.completer = function (box, { sent, changed, repaint }) {
    let comp = null;   // what Tab last put in: {start, end, at (the cursor after it), prefix, list, i, swap}
    let off = false;   // the grey hidden (Escape), until the next thing typed

    /** What Tab would choose from here: {start, prefix, list}; null when the cursor isn't at the end of a word or a space. */
    function candidates() {
      const v = box.value, c = box.selectionStart;
      if (c !== box.selectionEnd || /^[^\s()*]/.test(v.slice(c))) return null;   // ( ) *n (the shorthand) end words too
      const start = v.slice(0, c).search(/[^\s()*]*$/), prefix = v.slice(start, c);
      const texts = sent(), before = TP.words(v.slice(0, start));
      const preds = TP.predictions(before, texts.map((t) => TP.words(t)));
      if (!prefix) return before.length ? { start, prefix, list: preds } : null;
      const recent = [...before.reverse(), ...TP.words(v.slice(c))];
      for (let i = texts.length - 1; i >= 0; i--) recent.push(...TP.words(texts[i]).reverse());
      return { start, prefix, list: TP.completions(prefix, [...preds, ...recent]) };
    }

    /** The grey text: the rest of what Tab would put in. */
    function ghost() {
      if (off || document.activeElement !== box || !/^[\s)]*$/.test(box.value.slice(box.selectionStart))) return "";
      const k = candidates();
      return k && k.list.length && k.list[0].length > k.prefix.length ? k.list[0].slice(k.prefix.length) : "";
    }

    /** What Tab chooses from, for the line under the box: {list, i (the one it gives)}; null if nothing. */
    function matches() {
      if (comp && comp.swap && box.selectionStart === comp.at) return { list: comp.list, i: comp.i };
      const k = candidates();
      return k && k.list.length ? { list: k.list, i: 0 } : null;
    }

    /** Put the i-th of k.list in place of what was typed; swap: the word alone (no space), the cursor at its end. */
    function put(k, i, swap) {
      const v = box.value, end = box.selectionStart, word = k.list[i];
      const space = !swap && !/^\s/.test(v.slice(end));
      box.value = v.slice(0, k.start) + word + (space ? " " : "") + v.slice(end);
      const at = k.start + word.length + (swap ? 0 : 1);
      comp = { start: k.start, end: k.start + word.length + (space ? 1 : 0), at, prefix: k.prefix, list: k.list, i, swap };
      box.setSelectionRange(at, at); changed();
    }
    /** Back to what was typed before Tab. */
    function undo() {
      const v = box.value, pos = comp.start + comp.prefix.length;
      box.value = v.slice(0, comp.start) + comp.prefix + v.slice(comp.end);
      box.setSelectionRange(pos, pos);
    }

    function tab(back) {
      if (comp && comp.swap && box.selectionStart === comp.at && box.selectionEnd === comp.at) {   // the next (or previous) of them
        const k = comp; undo();
        put(k, (k.i + (back ? -1 : 1) + k.list.length) % k.list.length, true);
        return true;
      }
      const k = candidates();
      if (!k || (!k.list.length && !k.prefix)) return false;   // nothing to do: Tab as usual
      if (!k.list.length) return true;
      if (k.prefix && k.list.length > 1 && k.list[0] === k.prefix.toLowerCase()) {   // already whole: the others
        put(k, back ? k.list.length - 1 : 1, true);
        return true;
      }
      if (back) return false;
      put(k, 0, false);
      return true;
    }

    /** Brackets, as an editor pairs them; true if it did something. */
    function bracket(key) {
      const v = box.value, a = box.selectionStart, b = box.selectionEnd, next = v[b] || "";
      if (key === "(" && a === b && !/[^\s)]/.test(next)) { box.value = v.slice(0, a) + "()" + v.slice(b); box.setSelectionRange(a + 1, a + 1); }
      else if (key === ")" && a === b && next === ")") box.setSelectionRange(a + 1, a + 1);
      else if (key === "Backspace" && a === b && v[a - 1] === "(" && next === ")") { box.value = v.slice(0, a - 1) + v.slice(a + 1); box.setSelectionRange(a - 1, a - 1); }
      else return false;
      comp = null; off = false; changed(); return true;
    }

    box.addEventListener("keydown", (e) => {
      if (!e.ctrlKey && !e.metaKey && !e.altKey && !(comp && e.key === "Backspace") && bracket(e.key)) { e.preventDefault(); return; }
      if (e.key === "Tab" && !e.ctrlKey && !e.altKey && !e.metaKey) { if (tab(e.shiftKey)) e.preventDefault(); return; }
      if (e.key === "Backspace" && comp && box.selectionStart === comp.at && box.selectionEnd === comp.at) {
        e.preventDefault(); undo(); comp = null; changed(); return;
      }
      if (e.key === "Shift") return;
      comp = null;
      if (e.key === "Escape" && ghost()) { off = true; repaint(); }
    });
    for (const ev of ["keyup", "mouseup", "focus", "blur"]) box.addEventListener(ev, repaint);
    box.addEventListener("mousedown", () => { comp = null; });
    box.addEventListener("input", () => { comp = null; off = false; });

    return { ghost, matches };
  };
})(globalThis.TP = globalThis.TP || {});
