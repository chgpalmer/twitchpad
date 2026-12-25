// The side panel: twitchpad's controls. The Twitch tab on the channel connects here; this sends it the on-screen
// controls and the pad as read here (the panel has focus while you click in it) and shows what the tab reports.
(function (TP) {
  const $ = (q) => document.querySelector(q);
  const p = $(".p");
  const store = chrome.storage.local;
  let s = TP.Settings.settings();
  store.get(TP.Settings.DEFAULTS).then((v) => { s = TP.Settings.settings(v); fillCommands(); });
  store.onChanged.addListener((ch) => { for (const k in ch) if (k in TP.Settings.DEFAULTS) s[k] = ch[k].newValue; fillCommands(); });

  // The tab played: the channel tab in front, else the last one (looking at another tab doesn't let go of it).
  // A tab that isn't on the channel turns the connection down.
  let port = null, portTab = null, trying = null, state = null;
  const RELEASE = { type: "input", held: [], raw: [0, 0, 0, 0], pad: null };
  function tryTab(id) {
    if (id == null || id === portTab || id === trying) return;
    let p;
    try { p = chrome.tabs.connect(id, { name: "twitchpad-panel" }); } catch { return; }
    trying = id;
    p.onMessage.addListener((m) => {
      if (m.type !== "state") return;
      if (p !== port) {   // the first word from a channel tab: play this one
        if (port) { try { port.postMessage(RELEASE); } catch {} port.disconnect(); }
        port = p; portTab = id; trying = null; lastInput = "";
      }
      if (state && state.live && !m.live) latched.clear();   // stopped (Stop, or a !lurk typed): what is held is left for whoever plays next
      state = m;
      if (m.history) showHistory(m.history);
    });
    p.onDisconnect.addListener(() => {
      void chrome.runtime.lastError;
      if (trying === id) trying = null;
      if (p === port) { port = null; portTab = null; state = null; }
    });
  }
  const look = () => chrome.tabs.query({ active: true, lastFocusedWindow: true }).then(([t]) => tryTab(t ? t.id : null), () => {});
  chrome.tabs.onActivated.addListener(look);
  chrome.tabs.onUpdated.addListener((id, ch) => { if (ch.status === "complete" || ch.url) { if (id === portTab) return; look(); } });
  setInterval(look, 1500);
  look();
  const send = (m) => {
    if (m.type === "send" && m.text) {   // what it leaves held on the bot, from what was held (shift-click)
      const after = TP.interpret(m.text, new Set(latched))[2];
      latched.clear(); for (const n of after) latched.add(n);
    }
    if (port) try { port.postMessage(m); } catch {}
  };

  // controls
  $(".play").onclick = () => {
    const playing = state && state.live;
    send({ type: playing ? "stop" : "play" });
  };
  $(".hclear").onclick = () => { send({ type: "clearHistory" }); queued = []; histAt = null; showHistory([]); };
  const stopNow = () => { send({ type: "panic" }); latched.clear(); queued = []; showHistory(); };   // stop now: let go of everything, drop what is queued
  $(".stopb").onclick = () => (binding ? pick("stop") : stopNow());
  // Colours, as an editor colours code: each input its own (all its variations alike); a trigger is a deeper shade of its
  // shoulder (L lilac / ZL purple, R pink / ZR rose); left stick cyan, right stick (and c) orange; waits sand; stop red.
  const INK = { A: "120,200,120", B: "235,110,110", X: "110,160,240", Y: "230,200,90", L: "205,170,245", ZL: "150,105,230",
    R: "245,170,210", ZR: "220,85,150", start: "205,205,212", select: "205,205,212", wait: "205,185,140", stop: "245,90,90",
    chat: "112,118,128", mark: "112,118,128" };
  for (const n of TP.LEFT) INK[n] = "100,205,215";
  for (const n of [...TP.RIGHT, "C"]) INK[n] = "240,160,90";
  for (const n of ["upD", "downD", "leftD", "rightD", "D"]) INK[n] = "175,175,240";
  /** A message as HTML, each word in its colour; the shorthand's *n and paired ( ) light, a bracket without its pair plain
   * grey (as an editor shows them). Spaces kept, so it lines up with the editor's text. */
  const colourize = (text, at = -1, extra = "") => {   // extra: HTML put in at character `at` (the grey of Tab's word)
    const parts = text.split(/(\s+|[()]|\*\d*)/), open = [], paired = new Set();
    parts.forEach((t, i) => { if (t === "(") open.push(i); else if (t === ")" && open.length) { paired.add(open.pop()); paired.add(i); } });
    let off = 0, stopped = false;   // after a stop: grey (the bot plays nothing after it)
    const word = (t) => {
      const k = TP.wordKind(t);
      if (k === "stop") stopped = true;
      return `<span style="color:rgb(${INK[k] || INK.chat})${k === "stop" ? ";font-weight:bold" : ""}">${esc(t)}</span>`;
    };
    const html = parts.map((t, i) => {
      const from = off; off += t.length;
      if (at > from && at < off && /^\s+$/.test(t)) return esc(t.slice(0, at - from)) + extra + esc(t.slice(at - from));
      return (at === from && t ? extra : "") + (!t || /^\s+$/.test(t) ? esc(t)
    : stopped ? `<span class="nosyn">${esc(t)}</span>`
    : /^[()]$/.test(t) ? `<span class="${paired.has(i) ? "syn" : "nosyn"}">${esc(t)}</span>`
    : /^\*\d*$/.test(t) ? `<span class="syn">${esc(t)}</span>`
    : word(t));
    }).join("");
    return at >= text.length ? html + extra : html;
  };

  // the sequences: yours, then the built-in ones; click to send, ⧉ to copy into the box (shift-click too)
  const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  // Each group is a dropdown: its button opens a scrollable list over the panel; typing in find opens the matches instead.
  // Picking one sends it and closes the list; ⧉ copies it into the box, ✕ deletes one of yours; outside or Escape closes it.
  let open = null;          // the group whose list is open, "find", or null
  let firstMatch = null;    // what Enter in find sends: the highlighted one
  let popItems = [], popSel = 0;   // the list shown, and which one ↑/↓ in find have got to
  const groupsNow = () => {
    const gs = [["Mine", (s.mine || []).map((c) => ({ ...c, mine: true }))]];
    for (const g of new Set(TP.COMMANDS.map((c) => c.group))) gs.push([g, TP.COMMANDS.filter((c) => c.group === g)]);
    return gs;
  };
  let recent = [];   // the last few named commands in the history (queued ones too: at once), newest first
  /** The last few saved commands sent (named in the history), as one row: click sends again, shift-click copies. */
  function fillRecent() {
    const el = $(".recent"), all = [...(s.mine || []), ...TP.COMMANDS];
    el.innerHTML = "";
    for (const name of recent) {
      const c = all.find((x) => x.name === name);
      if (!c) continue;
      const b = document.createElement("button");
      b.className = "rc"; b.textContent = c.name; b.title = `send: ${c.message}  ·  shift-click: copy into the box`;
      b.onclick = (e) => (e.shiftKey ? load(c.message, s.mine?.some((x) => x.name === c.name) ? c.name : "") : sendText(c.message, c.name));
      el.appendChild(b);
    }
    el.hidden = !el.children.length;
  }
  function fillCommands() {
    fillRecent();
    const gs = groupsNow(), dds = $(".dds");
    dds.innerHTML = "";
    for (const [g, cs] of gs) {
      const b = document.createElement("button");
      b.className = "dd" + (open === g ? " on" : "");
      b.innerHTML = `${g === "Mine" ? "saved" : "game"} <span class="n">${cs.length}</span> ▾`;   // yours, and the built-in ones for the game
      b.title = g === "Mine" ? "your saved commands" : g;
      b.onclick = () => { open = open === g ? null : g; fillCommands(); };
      dds.appendChild(b);
    }
    showPop(gs);
  }
  function showPop(gs = groupsNow()) {
    const pop = $(".pop"), q = $(".find").value.trim();
    let items;
    if (open === "find") {
      const score = (c) => TP.fuzzy(q, `${c.name} ${c.message}`);
      items = gs.flatMap(([, cs]) => cs).filter((c) => score(c) !== null).sort((x, y) => score(x) - score(y));
    } else items = open ? (gs.find(([g]) => g === open) || [, []])[1] : [];
    popItems = items; popSel = Math.max(0, Math.min(popSel, items.length - 1));
    firstMatch = open === "find" || $(".find") === document.activeElement ? items[popSel] || null : null;
    pop.hidden = !open;
    if (!open) return;
    pop.innerHTML = items.length ? "" : `<div class="dim empty">${open === "find" ? "nothing matches" : "none yet: ☆ Save keeps one here"}</div>`;
    if (open !== "find" && open !== "Mine") pop.insertAdjacentHTML("afterbegin", `<div class="dim empty">${esc(open)}</div>`);
    for (const c of items) {
      const row = document.createElement("div"); row.className = "seqrow" + (c === firstMatch ? " top" : "");
      if (c === firstMatch) requestAnimationFrame(() => row.scrollIntoView({ block: "nearest" }));
      row.innerHTML = `<button class="go" title="send: ${esc(c.message)}"><span class="sn">${esc(c.name)}</span><span class="sm">${colourize(c.message)}</span></button><button class="ed" title="copy into the box, to change it (☆ Save under the same name replaces it)">⧉</button>` +
        (c.mine ? `<button class="rm" title="delete">✕</button>` : "");
      row.querySelector(".go").onclick = (e) => { if (e.shiftKey) load(c.message, c.mine ? c.name : ""); else sendText(c.message, c.name); closePop(); };
      row.querySelector(".ed").onclick = () => { load(c.message, c.mine ? c.name : ""); closePop(); };
      if (c.mine) row.querySelector(".rm").onclick = () => store.set({ mine: s.mine.filter((x) => x.name !== c.name) });
      pop.appendChild(row);
    }
    const r = $(".pick").getBoundingClientRect(), below = innerHeight - r.bottom - 12, above = r.top - 12;
    if (below >= Math.min(above, 300)) { pop.style.top = r.bottom + 4 + "px"; pop.style.bottom = ""; pop.style.maxHeight = below + "px"; }
    else { pop.style.top = ""; pop.style.bottom = innerHeight - r.top + 4 + "px"; pop.style.maxHeight = above + "px"; }   // more room above
  }
  function closePop() { open = null; if ($(".find").value) $(".find").value = ""; fillCommands(); }
  document.addEventListener("pointerdown", (e) => { if (open && !e.target.closest(".pop, .pick")) closePop(); }, true);

  // the sequence box: build, send, tweak, send again; save as one of yours
  const box = $(".box"), MARK = "\u034f";
  let boxUsed = false;   // the cursor is where you left it; until you click in, tokens go at the end
  let editing = "";      // the name of the saved sequence being edited (saving overwrites it)
  const showEditing = () => { $(".editing").textContent = editing ? `${editing} · ` : ""; $(".editing").title = editing ? `editing ${editing}: ☆ Save overwrites it` : ""; };
  box.addEventListener("focus", () => { boxUsed = true; });
  const hl = $(".hl");
  box.addEventListener("scroll", () => { hl.scrollTop = box.scrollTop; });
  // completing and predicting words (completer.js): Tab takes the grey
  const completer = TP.completer(box, { sent: () => histTexts, changed: () => check(), repaint: () => paint() });
  function paint() {   // the coloured words behind the (transparent) text, and the grey of what Tab would put in
    const g = completer.ghost();
    hl.innerHTML = colourize(box.value, g ? box.selectionStart : -1, g ? `<span class="ghost">${esc(g)}</span>` : "") + "\n";
    hl.scrollTop = box.scrollTop;
    const m = document.activeElement === box ? completer.matches() : null;   // what Tab chooses from, the one it gives in bold
    $(".matches").innerHTML = m && (m.list.length > 1 || g) ? m.list.slice(0, 6).map((w, i) => (i === m.i ? `<b>${esc(w)}</b>` : esc(w))).join(" ") : "";
  }
  function check() {
    paint();
    box.style.height = "auto"; box.style.height = Math.max(box.scrollHeight + 2, $(".boxbtns").offsetHeight) + "px";   // as tall as its buttons, growing as it wraps
    hl.scrollTop = box.scrollTop;
    const typed = box.value.trim(), ex = TP.expand(typed), text = ex.text;   // the shorthand expanded: what would go
    const c = TP.checkMessage(text), bad = c.tooLong || !!ex.error;
    const words = TP.tokens(text).filter((t) => t !== MARK), chat = words.length > 0 && c.unknown.length === words.length;
    const bits = !text ? [] : ex.error ? [ex.error] : chat ? ["chat"] : [`${c.duration.toFixed(2)}s`];
    if (!chat && c.unknown.length) bits.push(`skipped: ${c.unknown.slice(0, 3).join(" ")}${c.unknown.length > 3 ? " …" : ""}`);   // words the bot doesn't know (chat)
    if (c.tooLong) bits.push(`too long (${text.length}/498)`);
    if (c.tooManyWords) bits.push(`bot drops: over 93 words (${c.words})`);
    if (c.repeat) bits.push(`bot drops: \u22644-char bit repeated >47 chars (${c.repeat.chunk} \u00d7${c.repeat.times})`);   // the bot ignores a short bit repeated over 48 characters (core/check.js)
    $(".check").textContent = bits.join(" · ");
    $(".check").title = !ex.error && text !== typed ? `sends: ${text}` : "";   // the shorthand expanded, on hover
    $(".check").classList.toggle("warn", c.tooLong || !!c.repeat || c.tooManyWords);   // a shorthand mistake is only noted (the bracket shows it too)
    $(".sendb").disabled = !text || bad;
    $(".sendb").title = ex.error ? `not sent: ${ex.error}` : "";
    $(".save").disabled = !text || bad;
  }
  function insert(tok) {
    const v = box.value;
    let a = boxUsed ? box.selectionStart : v.length, b = boxUsed ? box.selectionEnd : v.length;
    const before = v.slice(0, a), after = v.slice(b);
    const pre = before && !/\s$/.test(before) ? " " : "", post = after && !/^\s/.test(after) ? " " : "";
    box.value = before + pre + tok + post + after;
    const pos = (before + pre + tok + post).length;
    box.setSelectionRange(pos, pos); boxUsed = true; check();
  }
  function load(text, name = "") {
    box.value = text.split(MARK).join("").trim(); boxUsed = false; editing = name; showEditing(); check();
    box.focus(); box.setSelectionRange(box.value.length, box.value.length);
  }
  $(".clear").onclick = () => load("");
  // History (the footer): what went out, then what is still queued (sent from here, waiting its turn), newest last.
  // Up/down in the box walk it, the row being on highlighted; Enter sends it.
  let lastHistory = [], queued = [];   // queued: [{text, t}] sent from the panel, not in the history yet
  let histTexts = [], histAt = null, draft = "";   // the rows' texts; histAt: the row being on (null: not walking)
  /** A finished message (a saved command, a history line, the box's) goes now; the box keeps the keys. */
  function sendText(text, label = "") {
    const as = text.split(MARK).join("").replace(/\s+/g, " ").trim(), ex = TP.expand(as);   // the shorthand: as it goes
    text = ex.text;
    if (!text || ex.error) return;
    const typed = as !== text ? as : "";   // kept for the history, which shows it as written
    send({ type: "send", text, label, typed });
    queued.push({ text, label, typed, t: Date.now() });
    histAt = null; showHistory(); box.focus();
  }
  /** The last messages, newest at the bottom (followed unless you scrolled up): click one to edit it. */
  function showHistory(h = lastHistory) {
    const clean = (t) => t.split(MARK).join("").replace(/\s+/g, " ").trim();
    if (h !== lastHistory) {   // new history: what it now has has stopped being queued
      const fresh = h.slice(Math.max(0, lastHistory.length >= 30 ? h.length - 5 : lastHistory.length)).map((x) => clean(x.text));
      for (const t of fresh) { const i = queued.findIndex((q) => q.text === t); if (i >= 0) queued.splice(i, 1); }
      lastHistory = h;
    }
    queued = queued.filter((q) => Date.now() - q.t < 120000);
    h = [...h, ...queued.map((q) => ({ text: q.text, label: q.label, typed: q.typed, sent: false, queued: true }))];
    histTexts = h.map((x) => clean(x.typed || x.text));   // as written: shorthand kept
    const el = $(".hrows"), atEnd = el.scrollTop + el.clientHeight >= el.scrollHeight - 4;
    el.innerHTML = "";
    const byText = new Map([...TP.COMMANDS, ...(s.mine || [])].map((c) => [TP.expand(c.message.replace(/\s+/g, " ").trim()).text, c.name]));
    h = h.map((x) => (x.label ? x : { ...x, label: byText.get(x.text.split(MARK).join("").replace(/\s+/g, " ").trim()) || "" }));
    el.classList.toggle("named", h.some((x) => x.label));
    const names = [...new Set(h.filter((x) => x.label).map((x) => x.label).reverse())].slice(0, 5);
    if (names.join("\n") !== recent.join("\n")) { recent = names; fillRecent(); }
    h.forEach((x, i) => {
      const text = (x.typed || x.text).split(MARK).join("").trim();
      const row = document.createElement("div");
      row.className = "hrow" + (x.queued ? " queued" : x.sent ? "" : " not") + (i === histAt ? " sel" : "");
      const tick = x.seen ? "✓✓" : x.posted ? "✓" : "";   // sent to Twitch; seen in the chat (the bot has it too)
      const s1 = (ms) => (ms / 1000).toFixed(1) + "s";
      const tip = x.seen ? `in chat ${s1(x.seen - x.posted)} after sending; you ${s1(x.posted - x.since)} before that` : x.posted ? "sent; not seen in the chat yet" : "";
      const tipAll = (x.typed ? `sent as: ${clean(x.text)}${tip ? "\n" : ""}` : "") + tip;
      row.innerHTML = `<button class="hgo" title="${esc(tipAll)}"><span class="hn">${esc(x.label || "")}</span><span class="ht">${colourize(text)}</span><span class="tick${x.seen ? " seen" : ""}">${tick}</span></button>`
        + `<button class="hed" title="copy into the box, to change it">⧉</button><button class="hst" title="save as one of yours">☆</button>`;
      row.querySelector(".hgo").onclick = (e) => (e.shiftKey ? load(text, "") : sendText(text, x.label));
      row.querySelector(".hed").onclick = () => load(text, "");
      row.querySelector(".hst").onclick = () => { load(text, ""); $(".save").click(); };
      if (x.queued) row.title = "queued: waiting its turn";
      el.appendChild(row);
    });
    const sel = el.querySelector(".sel");
    if (sel) sel.scrollIntoView({ block: "nearest" }); else if (atEnd) el.scrollTop = el.scrollHeight;
  }
  box.addEventListener("input", check);
  box.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {   // shift+enter: a new line
      e.preventDefault();
      if (box.value.trim()) $(".sendb").click();
      else if (histTexts.length) send({ type: "send", text: histTexts[histTexts.length - 1] });   // empty: the last message again
      return;
    }
    const atStart = box.selectionStart === 0 && box.selectionEnd === 0, atEnd = box.selectionStart === box.value.length;
    if ((e.key === "ArrowUp" && (atStart || !box.value.includes("\n"))) || (e.key === "ArrowDown" && histAt !== null && (atEnd || !box.value.includes("\n")))) {
      if (!histTexts.length) return;
      e.preventDefault();
      if (histAt === null) { draft = box.value; histAt = histTexts.length; }
      histAt = Math.max(0, Math.min(histTexts.length, histAt + (e.key === "ArrowUp" ? -1 : 1)));
      box.value = histAt === histTexts.length ? draft : histTexts[histAt];
      if (histAt === histTexts.length) histAt = null;
      check(); box.setSelectionRange(box.value.length, box.value.length);
      showHistory();   // the row being on, highlighted
    }
  });
  box.addEventListener("input", () => { if (histAt !== null) { histAt = null; showHistory(); } });
  box.addEventListener("blur", () => { if (histAt !== null) { histAt = null; showHistory(); } });
  $(".sendb").onclick = () => {
    if (!box.value.trim()) return;
    const cmd = box.value.trim().toLowerCase();
    if (cmd === "!play" || cmd === "!lurk") {   // typed by habit: as the Play button (start, or stop playing)
      if ((cmd === "!play") !== !!(state && state.live)) $(".play").click();
      load(""); return;
    }
    sendText(box.value, editing);
    load("");   // sent: the box empties (↑ brings it back)
  };
  $(".save").onclick = () => {
    $(".naming").hidden = false; $(".nameasnew").hidden = !editing;
    $(".name").value = editing; $(".name").focus(); $(".name").select();
  };
  /** Save under the name given. Editing one of yours, it is updated in place (renamed if the name changed); asNew keeps it
   * and adds another. A name already taken by another of yours is replaced. */
  const saveAs = (asNew = false) => {
    const name = $(".name").value.trim(), message = box.value.trim().replace(/\s+/g, " ");
    if (!name || !message) return;
    let mine = [...(s.mine || [])];
    const at = !asNew && editing ? mine.findIndex((c) => c.name === editing) : -1;
    if (at >= 0) { mine[at] = { name, message }; mine = mine.filter((c, j) => j === at || c.name !== name); }
    else { const i = mine.findIndex((c) => c.name === name); if (i >= 0) mine[i] = { name, message }; else mine.push({ name, message }); }
    store.set({ mine });
    editing = name; showEditing();
    $(".naming").hidden = true;
  };
  $(".nameok").onclick = () => saveAs();
  $(".nameasnew").onclick = () => saveAs(true);
  $(".name").addEventListener("keydown", (e) => { if (e.key === "Enter") saveAs(); if (e.key === "Escape") $(".naming").hidden = true; });
  $(".namecancel").onclick = () => { $(".naming").hidden = true; };
  // the finder: type to narrow the sequences (fuzzy, by name or words); Enter sends the best; Escape clears; / gets here
  const find = $(".find");
  find.addEventListener("input", () => { open = find.value.trim() ? "find" : null; popSel = 0; fillCommands(); });
  find.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && firstMatch) { e.preventDefault(); const m = firstMatch.message; closePop(); if (e.shiftKey) load(m); else sendText(m, firstMatch?.name); }
    if (e.key === "Escape") { closePop(); box.focus(); }
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && open && popItems.length) {   // move through the list
      e.preventDefault(); popSel = (popSel + (e.key === "ArrowDown" ? 1 : -1) + popItems.length) % popItems.length; showPop();
    }
  });
  find.addEventListener("focus", () => { if (!open) { open = find.value.trim() ? "find" : null; } });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && open) closePop(); });
  document.addEventListener("keydown", (e) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || "");
    if ((e.key === "/" && !typing) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f")) { e.preventDefault(); find.focus(); find.select(); }   // ctrl-f, ⌘F or /
  });
  check();
  new ResizeObserver(() => check()).observe($(".boxbtns"));   // fonts and the panel's width settle after load

  // The inputs' switches (pills, top right): the keyboard plays while on, the panel has focus and nothing is being typed
  // (Esc leaves the box); the controller is read while on. One at a time: turning one on turns the other off.
  const keymap = () => s.keymap || TP.KEYMAP_DEFAULT;
  let binding = null;   // changing keys: { target: the input being bound, or null }
  const keys = TP.keyboardPad(() => s.keyboard && !binding, keymap);
  const kbd = $(".kbd"), ctl = $(".ctl");
  // Changing keys ("keys", or right-click "keyboard"): the on-screen pad is the map. Click a control (a stick's main direction, RS),
  // press its key; the key leaves what it was on, the control's other keys go; right-click clears it; Esc, done: back.
  function showBinding() {
    p.classList.toggle("binding", !!binding); $(".foot").classList.toggle("binding", !!binding); $(".keysb").classList.toggle("on", !!binding);
    $(".bindbar").hidden = !binding;
    if (binding) $(".bt").textContent = binding.target ? `Keyboard mapping: ${TP.inputName(binding.target)}…` : "Keyboard mapping:";
  }
  function startBinding() { binding = { target: null }; keys.clear(); if (!s.keyboard) store.set({ keyboard: true, controller: false }); showBinding(); }
  function endBinding() { binding = null; showBinding(); }
  const pick = (input) => { binding.target = input; showBinding(); };
  /** Changing keys: right-click on a control clears its keys. */
  const clearKeys = (input) => { binding.target = input; bindKey(null); };
  function bindKey(code) {
    const m = { ...keymap() };
    for (const c of TP.keysFor(m, binding.target)) delete m[c];
    if (code) m[code] = binding.target;
    store.set({ keymap: m }); binding.target = null; showBinding();
  }
  kbd.addEventListener("contextmenu", (e) => { e.preventDefault(); binding ? endBinding() : startBinding(); });
  $(".keysb").onclick = () => (binding ? endBinding() : startBinding());
  $(".bdone").onclick = endBinding;
  $(".breset").onclick = () => { store.set({ keymap: null }); if (binding) { binding.target = null; showBinding(); } };
  document.addEventListener("keydown", (e) => {
    if (!binding) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.key === "Escape") { if (binding.target) pick(null); else endBinding(); return; }
    if (!binding.target || e.repeat) return;
    bindKey(e.code);
  }, true);
  /** Each on-screen control's keys, in its corner (while the keyboard is on); the control being bound, outlined. */
  function showKeyLabels() {
    const show = s.keyboard || binding;
    p.classList.toggle("keyson", !!show);
    for (const b of document.querySelectorAll("[data-in], [data-key]")) {
      const input = b.dataset.in || b.dataset.key;
      let kl = b.querySelector(".kl");
      if (!kl) { kl = document.createElement("span"); kl.className = "kl"; b.appendChild(kl); }
      kl.textContent = show ? TP.keysFor(keymap(), input).map(TP.keyLabel).join(" ") : "";
      b.classList.toggle("bindme", !!binding && binding.target === input);
    }
  }
  kbd.onclick = () => { if (binding) return;  store.set(s.keyboard ? { keyboard: false } : { keyboard: true, controller: false }); keys.clear(); if (document.activeElement === box) box.blur(); };
  ctl.onclick = () => ctl.disabled || store.set(s.controller ? { controller: false } : { controller: true, keyboard: false });
  box.addEventListener("keydown", (e) => { if (e.key === "Escape") box.blur(); });

  // after a click on the controller (a button, a stick), the box has the keys: Enter sends, ↑ walks the history
  // (with keyboard play on, the keys stay with the pad)
  document.addEventListener("pointerup", (e) => {
    if (s.keyboard || binding || e.button !== 0 || e.target.closest("input, textarea, select, .pick, .pop, .foot")) return;
    if (e.target.closest("button, canvas, .menu")) box.focus({ preventScroll: true });
  });

  // right-click a button (or a stick, towards a direction): exactly one kind of press, sent now or added to the sequence
  const menu = $(".menu");
  function place(x, y) {
    menu.hidden = false;
    const r = menu.getBoundingClientRect();
    menu.style.left = Math.max(4, Math.min(innerWidth - r.width - 4, x)) + "px";
    menu.style.top = Math.max(4, Math.min(innerHeight - r.height - 4, y)) + "px";
  }
  function openMenu(x, y, inputs, label) {
    menu.classList.remove("words");
    menu.innerHTML = `<div class="mh">${esc(label)}</div>` + TP.KINDS.map(([kind, pre]) => {
      const tok = TP.pressTokens(inputs, pre);
      return `<div class="mi" data-tok="${tok}" title="send ${tok} now"><span class="go">${kind}</span><code>${tok}</code><button class="add" title="add to the sequence">+</button></div>`;
    }).join("") + (inputs.length === 1 && !TP.LEFT.includes(inputs[0]) && !TP.RIGHT.includes(inputs[0])
      ? `<label class="mt" title="on the controller and keyboard: a press keeps ${esc(label)} held, the next lets go"><input type="checkbox" data-tog="${inputs[0]}"${(s.toggles || []).includes(inputs[0]) ? " checked" : ""}> tap to hold</label>` : "");
    place(x, y);
  }
  menu.addEventListener("change", (e) => {   // the menu's "tap to hold": the button toggles (core/toggles.js)
    const n = e.target.dataset.tog; if (!n) return;
    const t = new Set(s.toggles || []); if (e.target.checked) t.add(n); else t.delete(n);
    store.set({ toggles: [...t] });
  });
  // ? (top right): help, the language's words, each in its colour (hover one: what it does); ? again, Escape or a click
  // elsewhere closes it.
  function openWords(x, y) {
    const word = (tok, tip) => `<span class="wd" title="${esc(tip)}" style="color:rgb(${INK[TP.wordKind(tok)] || INK.chat})">${esc(tok)}</span>`;
    const press = (n) => word(n.toLowerCase(), `${n.toLowerCase()}: press ${n} (${TP.Lang.pressDuration("")} s)`);
    const line = (label, toks) => `<div class="wl"><span class="wh">${label}</span><span class="ws">${toks.join("")}</span></div>`;
    menu.classList.add("words");
    menu.innerHTML = `<div class="mh">cheatsheet</div>`
      + line("L stick", ["up", "down", "left", "right"].map(press))
      + line("R stick", ["upC", "downC", "leftC", "rightC", "C"].map(press))
      + line("D-pad", ["upD", "downD", "leftD", "rightD", "D"].map(press))
      + line("buttons", ["A", "B", "X", "Y", "L", "R", "ZL", "ZR", "start", "select"].map(press))
      + line("wait", Object.entries(TP.Lang.waits).map(([w, sec]) => word(w, `${w}: wait ${sec} s (the bot takes ≈${TP.botTime(w).toFixed(2)} s)`)))
      + line("", [word("stop", "stop: let go of everything held")])
      + line("shorthand", [`<table class="durs">${[["r(sw sw)", "let go of R around"], ["hzl(zr)", "hold ZL around"], ["(b w)*2", "twice"]].map(([t, k]) =>
        `<tr title="${k}"><td class="mono">${colourize(t)}</td><td>→</td><td class="mono">${colourize(TP.expand(t).text)}</td></tr>`).join("")}</table>`])
      + line("duration", [`<table class="durs">${[["t", "tap"], ["", "press"], ["s", "short"], ["l", "long"], ["h", "hold"]].map(([p, k]) =>
        `<tr><td>${word(p + "b", "")}</td><td>${k}</td><td>${p === "h" ? "∞" : TP.Lang.pressDuration(p) + "s"}</td>`
        + `<td class="real" title="what the bot really takes (timed on stream)">${p === "h" ? "" : "≈" + TP.botTime(p + "b").toFixed(2) + "s"}</td></tr>`).join("")}</table>`]);
    place(x, y);
  }
  const helpb = $(".helpb");
  helpb.onclick = () => {
    if (!menu.hidden && menu.classList.contains("words")) { menu.hidden = true; return; }
    const r = helpb.getBoundingClientRect(); openWords(r.right, r.bottom + 4);
  };
  menu.addEventListener("click", (e) => {
    const row = e.target.closest(".mi");
    if (!row) return;
    if (e.target.classList.contains("add")) insert(row.dataset.tok);   // +: into the box
    else send({ type: "send", text: row.dataset.tok });
    menu.hidden = true;
  });
  document.addEventListener("pointerdown", (e) => { if (!menu.contains(e.target) && !e.target.closest(".helpb")) menu.hidden = true; }, true);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") menu.hidden = true; });

  // on-screen buttons: held while pressed (several at once with touch)
  const vheld = new Set();
  for (const b of document.querySelectorAll("[data-in]")) {
    const n = b.dataset.in;
    b.addEventListener("pointerdown", (e) => {
      if (binding) { if (e.button === 0) { e.preventDefault(); pick(n); } return; }   // changing keys: this one
      if (e.button !== 0) return;
      e.preventDefault();
      if (e.shiftKey) { holdOrLetGo([n]); return; }   // shift-click: hold (latched) / let go
      try { b.setPointerCapture(e.pointerId); } catch {} vheld.add(n);
    });
    b.addEventListener("contextmenu", (e) => { e.preventDefault(); if (binding) return clearKeys(n); openMenu(e.clientX, e.clientY, [n], b.title || b.textContent); });
    for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(ev, () => vheld.delete(n));
  }

  // The sticks: 8 directions. Drag to push the stick, as on a pad (recorded and timed like the pad). Shift-click a direction
  // to hold it (sent at once; shift-click again lets go; lit while held); right-click for every kind of press (sent at once).
  // The centre is the stick's press (RS: held as long as the mouse is). The direction being sent lights up; the line is
  // where the pad's stick really is.
  const cv = $("canvas"), ctx = cv.getContext("2d");
  const vraw = [0, 0, 0, 0];   // the sticks as dragged here (Auto), sent to the tab with the rest of the input
  const INNER = 0.2;             // the drawn centre (of the radius): the dead zone, and RS
  let hover = null;              // [stick, direction or -1 for the centre]
  const latched = new Set();     // inputs this panel has left held with a hold (Auto): its next click lets go
  const geo = () => { const w = cv.width, hh = cv.height, d = devicePixelRatio || 1, r = Math.min(w / 4 - 12 * d, hh / 2 - 8 * d); return { r, c: [[w / 4, hh / 2], [w * 3 / 4, hh / 2]] }; };
  /** [stick, direction (0 = right, counterclockwise; -1 the centre)] under a pointer; null outside. */
  function spot(e) {
    const box = cv.getBoundingClientRect(), ox = e.clientX - box.left, oy = e.clientY - box.top;   // (offsetX isn't reliable here)
    const k = ox < box.width / 2 ? 0 : 1;
    const { r, c } = geo(), sx = cv.width / box.width, sy = cv.height / box.height;
    const x = (ox * sx - c[k][0]) / r, y = (oy * sy - c[k][1]) / r, d = Math.hypot(x, y);
    if (d > 1.04) return null;
    if (d < INNER) return [k, -1];
    return [k, ((Math.round(Math.atan2(-y, x) / (Math.PI / 4)) % 8) + 8) % 8];
  }
  const dirInputs = (k, w) => TP.SECTORS[w].map((d) => (k ? TP.RIGHT : TP.LEFT)[TP.LEFT.indexOf(d)]);
  /** A hold of inputs, or, when this panel holds them already, letting go. */
  function holdTokens(inputs) {
    const heldNow = latched;
    return inputs.every((n) => heldNow.has(n)) ? [...inputs].sort().map((n) => "t" + n.toLowerCase()).join(" ") : TP.pressTokens(inputs, "h");
  }
  function describe(at) {
    if (!at) return "";
    const [k, w] = at;
    if (w < 0) return k ? "RS: press the right stick in (c), as long as you hold the mouse" : "";
    const where = `${k ? "R" : "L"} stick ${TP.SECTORS[w].join("-")}`;
    return `${where}: drag to push the stick · shift-click: hold (${holdTokens(dirInputs(k, w))}) · right-click: exact presses`;
  }
  /** Shift-click: hold inputs, sent now (remembered as latched), or let go of them if held that way. */
  function holdOrLetGo(inputs) {
    send({ type: "send", text: holdTokens(inputs) });   // (send keeps track of what is left held)
  }
  cv.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    const at = spot(e);
    if (!at) return;
    const [k, w] = at;
    if (binding) { if (w < 0 ? k === 1 : TP.SECTORS[w].length === 1) pick(w < 0 ? "C" : dirInputs(k, w)[0]); return; }   // changing keys
    if (w < 0) {   // RS: held while the mouse is (shift-click: latched)
      if (k !== 1) return;
      if (e.shiftKey) { holdOrLetGo(["C"]); return; }
      try { cv.setPointerCapture(e.pointerId); } catch {}
      vheld.add("C");
      const end = () => { vheld.delete("C"); cv.removeEventListener("pointerup", end); cv.removeEventListener("pointercancel", end); };
      cv.addEventListener("pointerup", end); cv.addEventListener("pointercancel", end);
      return;
    }
    if (e.shiftKey) { holdOrLetGo(dirInputs(k, w)); cv.title = describe(spot(e)); return; }   // shift: a hold that stays on
    // auto: a live stick, as on a pad: pushed where the pointer is while it's down (drag to steer), back to the centre after
    try { cv.setPointerCapture(e.pointerId); } catch {}
    const follow = (ev) => {
      const { r, c } = geo(), box = cv.getBoundingClientRect(), sx = cv.width / box.width, sy = cv.height / box.height;
      let x = ((ev.clientX - box.left) * sx - c[k][0]) / r, y = ((ev.clientY - box.top) * sy - c[k][1]) / r;
      const m = Math.hypot(x, y);   // the drawn centre (INNER) is the dead zone: on a wedge, the stick is past the pad's half-way
      const to = m < INNER ? m * (0.45 / INNER) : Math.min(1, 0.5 + ((m - INNER) / (1 - INNER)) * 0.5);
      if (m > 0) { x *= to / m; y *= to / m; }
      vraw[2 * k] = x; vraw[2 * k + 1] = y;
    };
    follow(e);
    const end = () => { vraw[2 * k] = 0; vraw[2 * k + 1] = 0; cv.removeEventListener("pointermove", follow); cv.removeEventListener("pointerup", end); cv.removeEventListener("pointercancel", end); };
    cv.addEventListener("pointermove", follow); cv.addEventListener("pointerup", end); cv.addEventListener("pointercancel", end);
  });
  cv.addEventListener("pointermove", (e) => { hover = spot(e); cv.title = describe(hover); });
  cv.addEventListener("pointerleave", () => { hover = null; });
  cv.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    if (binding) { const at = spot(e); if (at && (at[1] < 0 ? at[0] === 1 : TP.SECTORS[at[1]].length === 1)) clearKeys(at[1] < 0 ? "C" : dirInputs(at[0], at[1])[0]); return; }
    const at = spot(e);
    if (!at) return;
    const [k, w] = at;
    if (w < 0) { if (k === 1) openMenu(e.clientX, e.clientY, ["C"], "R stick press (RS: c)"); return; }
    openMenu(e.clientX, e.clientY, dirInputs(k, w), `${k ? "R" : "L"} stick ${TP.SECTORS[w].join("-")}`);
  });
  function draw(raw, held) {
    const dpr = devicePixelRatio || 1, W = Math.round(cv.clientWidth * dpr), H = Math.round(cv.clientHeight * dpr);
    if (!W || !H) return;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const { r, c } = geo();
    const latchedNow = latched;
    ctx.clearRect(0, 0, W, H);
    [TP.LEFT, TP.RIGHT].forEach((names, k) => {
      const [cx, cy] = c[k];
      const dirs = new Set(names.map((n, i) => (held.has(n) ? TP.LEFT[i] : null)).filter(Boolean));
      const sent = TP.SECTORS.findIndex((x) => x.length === dirs.size && x.every((d) => dirs.has(d)));
      for (let w = 0; w < 8; w++) {
        const a0 = -(w * 45 + 22.5) * Math.PI / 180, a1 = -(w * 45 - 22.5) * Math.PI / 180;   // canvas angles run clockwise
        const isLatched = dirInputs(k, w).every((n) => latchedNow.has(n));
        ctx.beginPath(); ctx.arc(cx, cy, r, a0, a1); ctx.arc(cx, cy, r * INNER, a1, a0, true); ctx.closePath();   // the wedge
        const isHover = hover && hover[0] === k && hover[1] === w;
        const bindMe = binding && TP.SECTORS[w].length === 1 && binding.target === dirInputs(k, w)[0];
        const lit = bindMe ? "rgb(70,120,200)" : w === sent ? "rgb(240,200,90)" : isLatched ? "rgb(235,150,70)" : null;
        ctx.fillStyle = lit ? lit : binding && TP.SECTORS[w].length > 1 ? "rgb(26,29,35)"   // changing keys: diagonals are two keys
          : isHover ? "rgb(70,78,94)" : "rgb(40,45,54)";
        ctx.fill();
        ctx.lineWidth = 1.5 * dpr; ctx.strokeStyle = "rgb(18,20,24)"; ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(cx, cy, r * INNER - 2 * dpr, 0, 2 * Math.PI);   // the centre
      const press = k === 1 && held.has("C"), hc = k === 1 && hover && hover[0] === 1 && hover[1] === -1;
      ctx.fillStyle = press ? "rgb(240,200,90)" : hc ? "rgb(70,78,94)" : "rgb(30,34,41)"; ctx.fill();
      ctx.font = `${10 * dpr}px ui-monospace, monospace`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      if (k === 1) { ctx.fillStyle = press ? "rgb(18,20,24)" : "rgb(130,136,146)"; ctx.fillText("RS", cx, cy); }
      if (s.keyboard || binding) {   // each main direction's keys, near its edge (RS: under its name)
        ctx.font = `${12 * dpr}px ui-monospace, monospace`; ctx.fillStyle = "rgb(100,205,130)";
        for (const w of [0, 2, 4, 6]) {
          const t = TP.keysFor(keymap(), dirInputs(k, w)[0]).map(TP.keyLabel).join(" "), a = -w * 45 * Math.PI / 180;
          if (t) ctx.fillText(t, cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8);
        }
        const tc = k === 1 ? TP.keysFor(keymap(), "C").map(TP.keyLabel).join(" ") : "";
        if (tc) ctx.fillText(tc, cx, cy + 13 * dpr);
        if (k === 1 && binding && binding.target === "C") { ctx.strokeStyle = "rgb(70,120,200)"; ctx.lineWidth = 2 * dpr; ctx.beginPath(); ctx.arc(cx, cy, r * INNER - 3 * dpr, 0, 2 * Math.PI); ctx.stroke(); }
      }
      ctx.fillStyle = "rgb(130,136,146)"; ctx.fillText(k ? "R" : "L", cx - r + 4 * dpr, cy - r + 6 * dpr);
      ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
      const px = raw[2 * k], py = raw[2 * k + 1];   // where the pad's stick really is
      if (Math.hypot(px, py) > 0.05) {
        const dx = cx + px * r * 0.92, dy = cy + py * r * 0.92;
        ctx.strokeStyle = "rgb(100,205,130)"; ctx.lineWidth = 3 * dpr; ctx.lineCap = "round";   // from the centre to the stick
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(dx, dy); ctx.stroke();
        ctx.fillStyle = "rgb(100,205,130)"; ctx.strokeStyle = "rgb(18,20,24)"; ctx.lineWidth = 2 * dpr;
        ctx.beginPath(); ctx.arc(dx, dy, 6 * dpr, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
      }
    });
  }

  // ~60 times a second: send what changed, show the latest state
  let lastInput = "", shownNext = null, padWas = false, shownKeys = "", stopKeyWas = false, padPressWas = false;
  setInterval(() => {
    const c = port;
    const gp = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find((g) => g && g.connected);
    let pad = null;
    if (gp && s.controller && document.hasFocus()) { const ps = TP.padState(gp); pad = { held: [...ps.held], raw: ps.raw.slice(0, 4), home: ps.home, name: gp.id.replace(/\s*\(.*$/, "") }; }
    const kr = keys.raw(), raw = vraw.map((v, i) => v || kr[i]), kh = keys.held();
    if (kh.has("stop") && !stopKeyWas) stopNow();   // the stop key: as the stop button
    stopKeyWas = kh.has("stop"); kh.delete("stop");
    const input = { type: "input", held: [...vheld, ...kh], raw, pad };
    const key = JSON.stringify(input);
    if (c && key !== lastInput) { lastInput = key; send(input); }

    p.classList.toggle("connected", !!(c && state)); $(".foot").classList.toggle("connected", !!(c && state));
    const v = state || { live: false, held: [], raw: vraw, padName: "", notice: null, building: "" };
    const held = new Set(v.held);
    $(".play").textContent = v.live ? "■" : "▶";
    $(".play").title = v.live ? "playing: stop (says !lurk)" : "play (says !play)";
    $(".play").classList.toggle("on", !!v.live);
    const padName = v.padName || pad?.name || "";
    const padHere = !!(padName || gp);
    const padPress = !!gp && gp.buttons.some((b) => b.pressed);   // a button (not a stick: they drift)
    if ((padHere && !padWas) || (padPress && !padPressWas && !s.controller)) store.set({ controller: true, keyboard: false });   // a pad turning up, or pressed while off: it's what you'll play with
    padWas = padHere; padPressWas = padPress;
    ctl.disabled = !padHere; ctl.classList.toggle("on", padHere && !!s.controller);
    ctl.title = !padHere ? "no controller: connect one and press a button on it (the browser shows a pad only after a press)"
              : s.controller ? `controller on: ${padName || gp.id}. Click to turn it off.` : `controller off: ${padName || gp.id}. Click to play with it.`;
    kbd.classList.toggle("on", !!s.keyboard);
    kbd.title = (s.keyboard ? "keyboard on: keys play while this panel has focus (not while typing in the box; Esc leaves it). Click to turn it off."
                            : "keyboard off: click to play with the keys (⚙ changes them)");
    const sig = JSON.stringify([s.keyboard, binding, keymap()]);
    if (sig !== shownKeys) { shownKeys = sig; showKeyLabels(); }
    const d = v.delay || {};   // how long from your input to seeing it on stream, as far as can be measured
    if (d.chat != null) {   // measured: from your input until it shows in chat (when the bot has it too)
      $(".delay").textContent = `to chat ${(d.you + d.chat).toFixed(1)}s`;
      $(".delay").title = `you ${d.you.toFixed(1)}s (batching, your turn) · chat ${d.chat.toFixed(1)}s (until it shows in chat: the bot has it)`;
    } else $(".delay").textContent = "";
    if (v.building !== shownNext) { shownNext = v.building; $(".next").innerHTML = colourize(v.building || ""); }

    $(".notice").textContent = v.notice ? v.notice.replace(/^[✗✓] /, "") : "";
    $(".notice").className = "notice" + (v.notice && v.notice.startsWith("✓") ? " ok" : "");
    for (const n of held) latched.delete(n);   // pressed live (a click, the pad): that lets go of a hold on the bot
    for (const b of document.querySelectorAll("[data-in]")) {
      b.classList.toggle("held", held.has(b.dataset.in));
      b.classList.toggle("latched", latched.has(b.dataset.in));
      b.classList.toggle("tog", (s.toggles || []).includes(b.dataset.in));
    }
    draw(v.raw, held);
  }, 1000 / 60);

  // Development (loaded unpacked) only: when files change on disk, the panel reloads itself in place (so the side panel
  // stays open) and the Twitch tabs get the new content scripts; a changed manifest or background reloads the extension.
  (chrome.management?.getSelf?.() || Promise.reject()).then((me) => {
    if (me.installType !== "development") return;
    const mf = chrome.runtime.getManifest(), tabFiles = mf.content_scripts[0].js;
    const pageFiles = ["panel/panel.html", "panel/panel.css", ...[...document.scripts].map((x) => x.getAttribute("src")).filter(Boolean).map((x) => "panel/" + x)];
    const read = (fs) => Promise.all(fs.map((f) => fetch(chrome.runtime.getURL(f), { cache: "no-store" }).then((r) => r.text(), () => ""))).then((t) => t.join("\u0000"));
    Promise.all([read(["manifest.json", "background.js"]), read(tabFiles), read(pageFiles)]).then(([m0, t0, p0]) => {
      let tab = t0;
      setInterval(async () => {
        if ((await read(["manifest.json", "background.js"])) !== m0) { chrome.runtime.reload(); return; }
        const t = await read(tabFiles);
        if (t !== tab) { tab = t; chrome.runtime.sendMessage({ type: "reinject" }).catch(() => {}); }
        if ((await read(pageFiles)) !== p0) location.reload();
      }, 1000);
    });
  }).catch(() => {});
})(globalThis.TP);
