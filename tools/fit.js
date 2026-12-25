#!/usr/bin/env node
// What each kind of word really costs on the bot, from a recording of the measuring message (docs/measuring.md).
// usage: node tools/fit.js "MESSAGE" < jump-times.txt    (jump times: one per line, from tools/jumptimes.py)
// The message is split into sections at each x (a jump, the marker); each section's time is from its jump to the next.
// Fits the cost of a press, a wait and a key (hold, release) to them, keeping the active setup's pressLike and own
// (core/setups.js; an input with its own timer is taken as it is there), shows how far each section is from the fit and
// from the active setup, and prints the fit as a setup entry to paste into core/setups.js.
const TP = require("../test/load.js"), T = TP.setup;
const message = process.argv[2], marker = process.argv[3] || "x";
const times = require("fs").readFileSync(0, "utf8").split(/\s+/).filter((l) => /^[\d.]+$/.test(l)).map(Number);
const words = TP.expand(message).text.split(" ");
const sections = [];
for (const w of words) { if (w === marker) sections.push([]); if (sections.length) sections[sections.length - 1].push(w); }
const rows = [];
for (let i = 0; i + 1 < times.length && i < sections.length; i++) {
  const text = sections[i].join(" "), steps = TP.interpret(text)[3];
  let fixed = 0; const n = [0, 0, 0];   // presses, waits, keys
  for (const st of steps) {
    if (st.kind === "press" && st.prefix === "" && st.name in T.own) fixed += T.own[st.name];
    else if (st.kind === "press" || (st.kind === "wait" && T.pressLike.includes(st.word))) { fixed += st.d; n[0]++; }
    else if (st.kind === "wait") { fixed += st.d; n[1]++; }
    else n[2]++;
  }
  rows.push({ text, measured: times[i + 1] - times[i], fixed, n });
}
if (sections.length !== times.length) console.log(`# ${sections.length} sections but ${times.length} jump times: check the recording`);
// least squares, over the costs the sections can tell apart
const used = [0, 1, 2].filter((k) => rows.some((r) => r.n[k]));
const A = used.map((j) => used.map((k) => rows.reduce((s, r) => s + r.n[j] * r.n[k], 0)));
const b = used.map((j) => rows.reduce((s, r) => s + r.n[j] * (r.measured - r.fixed), 0));
for (let i = 0; i < used.length; i++) for (let k = i + 1; k < used.length; k++) {
  const f = A[k][i] / A[i][i]; A[k] = A[k].map((v, c) => v - f * A[i][c]); b[k] -= f * b[i];
}
const x = Array(used.length).fill(0);
for (let i = used.length - 1; i >= 0; i--) x[i] = (b[i] - used.slice(i + 1).reduce((s, _, c) => s + A[i][i + 1 + c] * x[i + 1 + c], 0)) / A[i][i];
const fit = [T.press, T.wait, T.key]; used.forEach((k, i) => { fit[k] = x[i]; });
const names = ["press", "wait", "key"];
console.log("fit:      " + names.map((k, i) => `${k} +${(fit[i] * 1000).toFixed(0)} ms`).join(", "));
console.log(`${T.name}: `.padEnd(10) + names.map((k, i) => `${k} +${([T.press, T.wait, T.key][i] * 1000).toFixed(0)} ms`).join(", "));
for (const r of rows) {
  const at = (c) => r.fixed + r.n[0] * c[0] + r.n[1] * c[1] + r.n[2] * c[2];
  console.log(`${r.measured.toFixed(3)} s  fit ${(r.measured - at(fit) >= 0 ? "+" : "") + (r.measured - at(fit)).toFixed(2)}`
    + `  ${T.name} ${(r.measured - at([T.press, T.wait, T.key]) >= 0 ? "+" : "") + (r.measured - at([T.press, T.wait, T.key])).toFixed(2)}  ${r.text}`);
}
const r3 = (v) => Math.round(v * 1000) / 1000;
console.log(`\n// paste into SETUPS in core/setups.js (and check pressLike, own, maxWords, shortRepeat by hand):
"NAME": {
  ...SETUPS["${T.name}"], name: "NAME", source: "measured on stream, DATE (GAME)",
  press: ${r3(fit[0])}, wait: ${r3(fit[1])}, key: ${r3(fit[2])},
},`);
