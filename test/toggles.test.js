const test = require("node:test");
const assert = require("node:assert");
const TP = require("./load.js");
const S = (...x) => new Set(x);

test("tap to hold: a press toggles on, the next press off", () => {
  const t = new TP.Toggles();
  assert.ok(t.apply(S("ZL"), ["ZL"]).has("ZL"));
  assert.ok(t.apply(S(), ["ZL"]).has("ZL"));          // let go of the button: still held
  assert.ok(!t.apply(S("ZL"), ["ZL"]).has("ZL"));     // pressed again: let go
  assert.ok(!t.apply(S(), ["ZL"]).has("ZL"));
});

test("tap to hold: other inputs pass through", () => {
  const t = new TP.Toggles();
  assert.deepStrictEqual([...t.apply(S("A", "ZL"), ["ZL"])].sort(), ["A", "ZL"]);
  assert.deepStrictEqual([...t.apply(S(), ["ZL"])], ["ZL"]);
  assert.deepStrictEqual([...t.apply(S("B"), [])], ["B"]);
});

test("tap to hold: unticking lets go", () => {
  const t = new TP.Toggles();
  t.apply(S("ZL"), ["ZL"]); t.apply(S(), ["ZL"]);
  assert.ok(!t.apply(S(), []).has("ZL"));
});

test("tap to hold: cleared while the button is down, it doesn't come back on by itself", () => {
  const t = new TP.Toggles();
  t.apply(S("ZL"), ["ZL"]);
  t.clear();
  assert.ok(!t.apply(S("ZL"), ["ZL"]).has("ZL"));     // still down: no new press
  t.apply(S(), ["ZL"]);
  assert.ok(t.apply(S("ZL"), ["ZL"]).has("ZL"));      // a new press
});

test("tap to hold: ticked while already held, no toggle until the next press", () => {
  const t = new TP.Toggles();
  t.apply(S("R"), []);
  assert.ok(!t.apply(S("R"), ["R"]).has("R"));
  t.apply(S(), ["R"]);
  assert.ok(t.apply(S("R"), ["R"]).has("R"));
});
