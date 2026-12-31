// The Twitch tab: read the pad ~120 times a second, add what the side panel sends (its on-screen controls, and the pad as it
// reads it while it has focus), batch, pace, and send (live: typed into the chat box). The side panel is the remote
// control: it connects to this tab, gets its state ~30 times a second and sends input and commands. Closing the panel
// while live stops live. Any channel page can be played (the bot is the channel's: a word it doesn't know does nothing);
// leaving the channel (Twitch changes pages without reloading) stops playing and drops everything queued.
(function (TP) {
  // A newer copy of twitchpad injected into this page (the extension was reloaded or updated) takes over: the older one stops.
  if (globalThis.__twitchpadStop) globalThis.__twitchpadStop();
  let stopped = false, timer = null;
  globalThis.__twitchpadStop = () => { stopped = true; clearInterval(timer); if (port) try { port.disconnect(); } catch {} port = null; };
  const orphaned = () => { try { return !chrome.runtime?.id; } catch { return true; } };   // the extension went away under this copy
  const store = globalThis.chrome?.storage?.local;
  let s = TP.Settings.settings();

  const toggles = new TP.Toggles();   // tap to hold (core/toggles.js)
  let notice = null;   // the last problem (✗) or check (✓), shown in the panel for a while
  const say = (line) => {   // from the chat box: only its problems (✗) are shown
    if (line.startsWith("✗") || line.startsWith("✓")) notice = { line, t: Date.now() / 1000 };
  };
  const channel = () => (location.pathname.split("/")[1] || "").toLowerCase();
  let at = channel();   // the channel this page is on; another one is a new start
  const here = () => at !== "";

  let live = false;   // playing: typed into chat
  // Playing survives this copy being replaced (the extension reloaded or updated): the new copy carries on, no second !play.
  const remember = (on) => { try { if (on) sessionStorage.setItem("twitchpad-live", at); else sessionStorage.removeItem("twitchpad-live"); } catch {} };
  try { live = !!at && sessionStorage.getItem("twitchpad-live") === at; } catch {}
  // A !play that didn't get through: not playing after all (else the panel says playing while the bot ignores you).
  const playFailed = (text) => () => { if (live && TP.playWord(text.replace(/\u034f/g, " ")) === "play") { live = false; remember(false); toggles.clear(); paced.clear(); labels = []; batcher.reset(); } };
  let history = [], historyVersion = 0;  // the last 30 messages, sent or not: {text, sent, label, typed}
  let labels = [];                       // names (and the shorthand typed) of sequences on their way: [{text, label, typed}], in order
  let trips = [];                        // the last round trips seen: {you, chat} in ms
  const batcher = new TP.Batcher({ idle: s.idle, maxLen: s.maxLen });
  const paced = new TP.Paced({
    precision: s.precision,
    deliver: (m, _note, info = {}) => {
      if (!here()) return;
      const clean = m.replace(/\s*\u034f\s*/g, " ").trim();
      let label = "", typed = "";
      const li = labels.findIndex((x) => x.text === clean);   // a named sequence, as it goes (any before it were dropped)
      if (li >= 0) { ({ label, typed } = labels[li]); labels.splice(0, li + 1); }
      const entry = { text: m, sent: live, label, typed, since: (info.since ?? Date.now() / 1000) * 1000 };
      history = [...history.slice(-29), entry]; historyVersion++;
      if (live) {
        TP.chatbox.send(m, say, {   // ✓ when sent, ✓✓ when it shows in the chat; timed
          failed: playFailed(m),
          sent: (t) => { entry.posted = t; historyVersion++; },
          seen: (t) => { entry.seen = t; historyVersion++; trips = [...trips.slice(-4), { you: entry.posted - entry.since, chat: t - entry.posted }]; },
        });
      }
      if (live && TP.playWord(clean) === "lurk") {   // a !lurk in it (lup !lurk): the bot stops you, so as Stop
        live = false; remember(false); toggles.clear(); paced.clear(); labels = []; batcher.reset();
      }
    },
    deliverChat: (m, _note, info = {}) => {   // !play / !lurk from Play and Stop: sent, and in the history like the rest
      if (!here()) return;
      const entry = { text: m, sent: true, label: "", typed: "", since: (info.since ?? Date.now() / 1000) * 1000 };
      history = [...history.slice(-29), entry]; historyVersion++;
      TP.chatbox.send(m, say, {
        failed: playFailed(m),
        sent: (t) => { entry.posted = t; historyVersion++; },
        seen: (t) => { entry.seen = t; historyVersion++; },
      });
    },
  });
  /** A batch played: it goes, paced. */
  function out(b) { paced.send({ batch: s.smooth ? TP.smoothSticks(b, 0.08) : b }); }
  const apply = () => { batcher.idle = s.idle; batcher.maxLen = s.maxLen; paced.precision = s.precision; paced.buffer = s.buffer || 0; };

  const h = {
    play() {
      if (live) return;
      live = true; remember(true); notice = null; paced.send({ chat: "!play" });
    },
    clearHistory() { history = []; trips = []; historyVersion++; },
    stop() {
      if (!live) return;
      live = false; remember(false); toggles.clear();
      paced.clear(); labels = []; batcher.reset();   // only !lurk: nothing still to go, nothing let go
      paced.send({ chat: "!lurk" });
    },
    panic() { toggles.clear(); paced.clear(); labels = []; batcher.reset(); paced.send({ text: "stop" }); },
    /** A message from the panel as is: a command, a sequence, one press. Off, it is shown as not sent. */
    send(m) {
      const text = (m.text || "").replace(/\u034f/g, "").replace(/\s+/g, " ").trim();
      if (!text || text.length > TP.LIMIT) return;
      if (!live && TP.playWord(text) === "play") { live = true; remember(true); notice = null; }   // a !play in it starts you: it goes
      if (m.label || m.typed) labels.push({ text, label: m.label || "", typed: m.typed || "" });   // first: it may go at once
      paced.send({ text });
    },
  };

  // the side panel connects to this tab (only while it is on a channel)
  const NONE = { held: [], raw: [0, 0, 0, 0], pad: null };
  let port = null, fromPanel = NONE, sentHistory = -1;
  globalThis.chrome?.runtime?.onConnect?.addListener((p) => {
    if (p.name !== "twitchpad-panel" || stopped) return;
    if (!here()) { p.disconnect(); return; }
    if (port) port.disconnect();
    port = p; fromPanel = NONE; sentHistory = -1; lastShow = 0;
    p.onMessage.addListener((m) => {
      if (m.type === "input") fromPanel = m;
      else if (h[m.type]) h[m.type](m);
    });
    p.onDisconnect.addListener(() => {   // the panel closed, or moved to another tab
      if (port !== p) return;
      port = null; fromPanel = NONE;
      if (!stopped && !orphaned()) h.stop();   // the panel closed; not this copy being replaced
    });
  });

  let homeWas = false, padName = "", lastShow = 0;
  function tick() {
    if (orphaned()) { globalThis.__twitchpadStop(); return; }
    if (channel() !== at) {   // moved to another channel (or off one): not playing there
      if (live || paced.pending()) { live = false; remember(false); paced.clearAll(); batcher.reset(); }
      if (port) { port.disconnect(); port = null; fromPanel = NONE; }
      at = channel();
    }
    if (!here()) {
      if (live || paced.pending()) { live = false; remember(false); paced.clearAll(); batcher.reset(); }
      if (port) { port.disconnect(); port = null; fromPanel = NONE; }
      return;
    }
    const t = Date.now() / 1000;
    const vraw = fromPanel.raw;
    let held = TP.union(TP.union(new Set(fromPanel.held), TP.stickDirs(vraw[0], vraw[1], TP.LEFT)), TP.stickDirs(vraw[2], vraw[3], TP.RIGHT));
    const raw = [...vraw];
    const pads = [];
    const there = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find((g) => g && g.connected);
    padName = there ? there.id.replace(/\s*\(.*$/, "") || there.id : "";   // reported even while it's switched off
    const gp = s.controller ? there : null;
    if (gp) pads.push(TP.padState(gp));
    if (fromPanel.pad) { pads.push({ held: new Set(fromPanel.pad.held), raw: fromPanel.pad.raw, home: fromPanel.pad.home }); padName = padName || fromPanel.pad.name; }
    let home = false;
    for (const p of pads) {
      held = TP.union(held, p.held); home = home || p.home;
      for (const k of [0, 1]) if (raw[2 * k] === 0 && raw[2 * k + 1] === 0) { raw[2 * k] = p.raw[2 * k]; raw[2 * k + 1] = p.raw[2 * k + 1]; }
    }
    if (document.hidden) held = new Set();   // not watching: let go
    held = toggles.apply(held, s.toggles || []);
    if (home && !homeWas) h.panic();
    homeWas = home;
    for (const b of batcher.feed(t, held)) out(b);
    if (port && t - lastShow >= 1 / 30) {
      lastShow = t;
      if (notice && t - notice.t > 12) notice = null;
      const pk = batcher.peek(t);
      const m = { type: "state", live, channel: channel(), padName, held: [...held], raw, notice: notice && notice.line,
                  building: pk ? TP.compileBatch(pk, s.precision).join(" ") : "" };
      if (sentHistory !== historyVersion) { m.history = history.map((x) => ({ ...x })); sentHistory = historyVersion; }
      const mid = (k) => { const a = trips.map((x) => x[k]).sort((x, y) => x - y); return a.length ? a[a.length >> 1] / 1000 : null; };
      m.delay = { you: mid("you"), chat: mid("chat") };   // to chat, where the bot has it (it acts at once); the stream adds ~2.3 s after
      try { port.postMessage(m); } catch { port = null; }
    }
  }

  const start = (saved) => {
    s = TP.Settings.settings(saved); apply();
    store?.onChanged?.addListener((ch) => { for (const k in ch) if (k in TP.Settings.DEFAULTS) s[k] = ch[k].newValue; });
    if (!stopped) timer = setInterval(tick, 1000 / 120);
  };
  if (store) store.get(TP.Settings.DEFAULTS).then(start, () => start({})); else start({});
})(globalThis.TP);
