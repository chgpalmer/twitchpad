// The command language of Null Reality's Twitch Plays Controller Hub bot (nullreality.com; source of its v1.5 at
// github.com/VexEverdaunt/TwitchPlaysControllerHub) as
// twitchplays_zeldagames DOCUMENTS it (!commands, !variations, !waiting, !duration),
// and set helpers. Only what the channel says belongs here; what was measured or guessed is in core/setups.js.
(function (TP) {
  const inputs = ["up", "down", "left", "right", "upC", "leftC", "rightC", "downC", "C",
                  "upD", "leftD", "rightD", "downD", "D",
                  "A", "B", "X", "Y", "start", "select", "L", "R", "ZL", "ZR"];
  /** A timed press: prefix -> seconds ("" is the plain input). "h" holds until released. */
  const press = [["t", 0.025], ["", 0.2], ["s", 0.75], ["l", 2.0]];
  const waits = { w1: 0.017, tw: 0.025, w2: 0.1, w: 0.2, w3: 0.5, sw: 0.75, w4: 1.5, lw: 2.0, w5: 3.0 };
  const canonMap = new Map(inputs.map((n) => [n.toLowerCase(), n]));

  /** The canonical spelling of an input name, any case; null if it is no input. */
  const canon = (name) => canonMap.get(name.toLowerCase()) ?? null;
  const pressDuration = (prefix) => press.find((p) => p[0] === prefix)[1];
  const isWait = (tok) => Object.prototype.hasOwnProperty.call(waits, tok);

  // states are Sets of input names
  const S = (...names) => new Set(names);
  const eq = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));
  const minus = (a, b) => new Set([...a].filter((x) => !b.has(x)));
  const union = (a, b) => new Set([...a, ...b]);
  const sorted = (s) => [...s].sort();   // code point order, as Swift sorts

  TP.Lang = { inputs, press, waits, canon, pressDuration, isWait };
  Object.assign(TP, { S, eq, minus, union, sorted });
})(globalThis.TP = globalThis.TP || {});
