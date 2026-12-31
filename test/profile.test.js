const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { profileLines } = require("../tools/profile.js");

test("profiles/twitch-plays.txt is the command set in core/lang.js (regenerate: node tools/profile.js > profiles/twitch-plays.txt)", () => {
  const file = fs.readFileSync(path.join(__dirname, "../profiles/twitch-plays.txt"), "utf8").split(/\r?\n/).filter(Boolean);
  assert.deepEqual(file, profileLines());
});

test("each profile line has the bot's 8 fields and a type it acts on", () => {
  const TYPES = ["Direct Press", "Direct Hold", "Simulated Press", "Simulated Hold", "Stop", "Delay", "Disable"];
  for (const l of profileLines()) {
    const f = l.split("|");
    assert.equal(f.length, 8, l);
    assert.ok(TYPES.includes(f[6]), l);
    assert.ok(!Number.isNaN(Number(f[7])), l);
  }
});
