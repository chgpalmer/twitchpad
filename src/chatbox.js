// Twitch's own chat box: what twitchpad sends is typed in and sent as you, as if you had typed it.
// The box is a rich text editor (Slate): text goes in as a paste, else as typed text, else by execCommand; then the send
// button. One message at a time; whatever was in the box is replaced.
(function (TP) {
  const INPUT = '[data-a-target="chat-input"]';
  const SEND = '[data-a-target="chat-send-button"]';
  const later = (ms) => new Promise((r) => setTimeout(r, ms));
  const box = () => document.querySelector(INPUT);
  const textOf = (el) => (el.tagName === "TEXTAREA" || el.tagName === "INPUT" ? el.value : el.innerText) || "";
  const norm = (s) => s.replace(/͏/g, "").replace(/\s+/g, " ").trim();
  const holds = (el, text) => norm(textOf(el)) === norm(text);

  function selectAll(el) {
    const r = document.createRange(); r.selectNodeContents(el);
    const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
  }

  /** Put text in the box (replacing what is there); how it went in, or null. */
  async function fill(el, text) {
    el.focus();
    if (el.tagName === "TEXTAREA" || el.tagName === "INPUT") {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value").set.call(el, text);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      return "value";
    }
    const tries = [
      ["paste", () => { const dt = new DataTransfer(); dt.setData("text/plain", text);
                        el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true })); }],
      ["beforeinput", () => el.dispatchEvent(new InputEvent("beforeinput", { inputType: "insertText", data: text, bubbles: true, cancelable: true }))],
      ["execCommand", () => document.execCommand("insertText", false, text)],
    ];
    for (const [how, put] of tries) {
      selectAll(el); await later(15);   // the editor picks the selection up on its own time
      put(); await later(25);
      if (holds(el, text)) return how;
    }
    return null;
  }

  // Twitch's chat doesn't count itself connected for sending until it has been on screen once since the page loaded
  // (measured 28 Dec 2026, chat collapsed from the start as in theatre mode: its chatConnectionState stays 0, Send stays
  // disabled, the text goes in but Enter and Send do nothing; forcing the button on doesn't send). Showing the chat for a
  // couple of frames with its own expand button, as you would, and collapsing it again is enough: it then sends while
  // collapsed. If Send is still off after that, something else is stopping it: not tried again on this page.
  const TOGGLE = '[data-a-target="right-column__toggle-collapse-btn"]';
  let wakeUseless = false;
  async function wake(el) {
    const b = document.querySelector(SEND), t = document.querySelector(TOGGLE);
    if (wakeUseless || !b || !b.disabled || el.offsetWidth || !t) return;
    t.click(); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); t.click();
    await later(300);   // Send turns on a moment after
    if (document.querySelector(SEND)?.disabled) wakeUseless = true;
  }

  /** Sent once Twitch has caught up with what is in the box: Enter (as you would press it), then, if the text is still
   * there, the Send button; then it is reported. Pressing at once raced Twitch's own state and sometimes sent nothing. */
  // Read receipts: once sent, watch the page's chat for the message coming back (under your name, if Twitch's login cookie
  // says who you are), so a sent message can be marked as having made it, and the round trip timed.
  const login = (() => { try { const m = document.cookie.match(/(?:^|;\s*)login=([^;]+)/); return m ? decodeURIComponent(m[1]).toLowerCase() : ""; } catch { return ""; } })();
  /** Watch from now for the message to show in the chat; done(time) once (or done(null) after 15 s); returns a stopper. */
  function watchEcho(text, done) {
    const want = norm(text);
    const root = document.querySelector('[role="log"]') || document.body;
    const matches = (n) => {
      if (n.nodeType !== 1 || n.closest?.(INPUT) || n.querySelector?.(INPUT)) return false;
      const s = norm(n.textContent || "");
      return s.includes(want) && s.length < want.length + 120 && (!login || s.toLowerCase().includes(login));
    };
    const ob = new MutationObserver((ms) => {
      for (const m of ms) for (const n of m.addedNodes) if (matches(n)) { ob.disconnect(); clearTimeout(give); done(Date.now()); return; }
    });
    ob.observe(root, { childList: true, subtree: true });
    const give = setTimeout(() => { ob.disconnect(); done(null); }, 15000);   // never seen: no second tick
    return () => { ob.disconnect(); clearTimeout(give); };
  }

  // Twitch refuses a second message within a second ("…sending messages too quickly"), timed on its side, after up to
  // ~0.45 s of wobble. The queue spaces messages 1.5 s apart, but typing one in takes a varying time, so the presses
  // themselves are kept 1.5 s apart here too; a refusal that gets through anyway is noticed and the message sent again.
  const GAP = 1500;   // as the queue's spacing (see paced.js)
  let lastPress = 0;
  // After a refusal Twitch's page won't send anything for a few seconds (measured: still refusing 4 s on, sending again by
  // 6.8 s; pressing meanwhile may only prolong it): nothing is pressed until lockedUntil, then the refused one goes first.
  const LOCK = 5000;
  let lastAttempt = null, lockedUntil = 0, retryFirst = null;   // lastAttempt: the latest press, which a refusal is about
  const watcher = new MutationObserver((ms) => {
    if (TP.chatbox !== api) { watcher.disconnect(); return; }   // a newer copy of twitchpad has taken over this page
    for (const m of ms) for (const n of m.addedNodes) {
      if (n.nodeType !== 1 || !/sending messages too quickly/i.test(n.textContent || "")) continue;
      const a = lastAttempt; lastAttempt = null;
      if (!a || Date.now() - a.at > 2000) return;
      lockedUntil = a.at + LOCK;
      if (a.retried) { a.say("✗ Twitch refused it: sent too quickly"); return; }
      a.say("✗ Twitch: sent too quickly; sending it again shortly"); retryFirst = a;
      return;
    }
  });
  watcher.observe(document.documentElement, { childList: true, subtree: true });

  async function sendNow(text, say, hooks = {}, retried = false) {
    if (!retried && retryFirst) { const r = retryFirst; retryFirst = null; await sendNow(r.text, r.say, r.hooks, true); }   // the refused one first
    const el = box();
    if (!el) { say("✗ no chat box on the page (is chat open?)"); hooks.failed?.(); return; }
    const prev = document.activeElement;
    const how = await fill(el, text);
    if (!how) { say("✗ the chat box wouldn't take the text"); hooks.failed?.(); return; }
    await wake(el);
    const still = () => { const b = box(); return !!b && norm(textOf(b)).includes(norm(text)); };
    const enter = () => el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true }));
    const click = () => { const b = document.querySelector(SEND); if (b && !b.disabled) b.click(); };
    await later(120);   // Twitch takes a moment to see what was put in the box
    let sent = false, pressedAt = 0, seenAt = null, onSeen = null;
    const unwatch = watchEcho(text, (t) => { seenAt = t; if (t && onSeen) onSeen(t); });   // from before the press: a quick echo isn't missed
    for (const press of [enter, click, enter]) {
      const wait = Math.max(lastPress + GAP, lockedUntil) - Date.now();
      if (wait > 0) await later(wait);   // a second since the last send, as Twitch wants
      if (!still()) { sent = true; break; }
      pressedAt = lastPress = Date.now();
      lastAttempt = { text, say, hooks, retried, at: pressedAt };
      press();
      await later(350);
      if (!still()) { sent = true; break; }
    }
    if (document.activeElement === el) el.blur();
    if (prev && prev !== el && prev !== document.body && prev.focus) prev.focus();
    if (!sent) { unwatch(); say("✗ still in the chat box: Twitch didn't send it (chat rules to accept, followers-only, or too fast?)"); hooks.failed?.(); return; }
    hooks.sent?.(pressedAt);
    if (seenAt) hooks.seen?.(seenAt); else onSeen = (t) => hooks.seen?.(t);
  }

  let chain = Promise.resolve();
  /** Type text into the chat box and send it (after anything still being sent). */
  function send(text, say, hooks, retried = false) { chain = chain.then(() => sendNow(text, say, hooks, retried)).catch((e) => say("✗ chat box: " + e.message)); }

  const api = { send };
  TP.chatbox = api;
})(globalThis.TP = globalThis.TP || {});
