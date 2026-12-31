// The command set (core/lang.js) as a control profile for Null Reality's Twitch Plays Controller Hub, the format its
// "Save/Load Control Profile" uses (github.com/VexEverdaunt/TwitchPlaysControllerHub, Form1.cs): one command a line,
// name|word|key|enabled|mod only|case sensitive|type|seconds.
// The key a word presses is the streamer's own setup, so it is "?"; Direct vs Simulated is theirs too ("Direct" here);
// holds have no documented time (0.02, as in the bot's own examples).
// usage: node tools/profile.js > profiles/twitch-plays.txt   (test/profile.test.js checks the file matches)
const TP = require("../test/load.js");
const NAMES = { t: "Tap", "": "Press", s: "Short", l: "Long" };

function profileLines() {
  const line = (name, word, type, secs) => [name, word, "?", "True", "False", "False", type, String(secs)].join("|");
  const out = [];
  for (const input of TP.Lang.inputs) {
    for (const [prefix, secs] of TP.Lang.press) out.push(line(`${NAMES[prefix]} ${input}`, TP.tokenFor(input, prefix), "Direct Press", secs));
    out.push(line(`Hold ${input}`, TP.tokenFor(input, "h"), "Direct Hold", 0.02));
  }
  for (const [word, secs] of Object.entries(TP.Lang.waits).sort((a, b) => a[1] - b[1])) out.push(line(`Wait ${word}`, word, "Delay", secs));
  out.push(line("Stop", "stop", "Stop", 0));
  return out;
}

if (require.main === module) process.stdout.write(profileLines().join("\r\n") + "\r\n");   // Windows line ends, as the bot writes them
module.exports = { profileLines };
