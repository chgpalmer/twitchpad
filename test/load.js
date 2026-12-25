// The core, loaded as the extension loads it (in order, onto globalThis.TP).
for (const f of ["lang", "bot", "compile", "batcher", "sticks", "pad", "commands", "check", "complete", "expand", "paced"]) require(`../core/${f}.js`);
module.exports = globalThis.TP;
