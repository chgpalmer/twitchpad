// The core, loaded as the extension loads it (in order, onto globalThis.TP).
for (const f of ["lang", "setups", "bot", "duration", "compile", "batcher", "sticks", "pad", "toggles", "commands", "check", "complete", "expand", "paced"]) require(`../core/${f}.js`);
module.exports = globalThis.TP;
