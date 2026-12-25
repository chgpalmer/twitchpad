// Ready-made messages for the dropdown. Ocarina of Time's songs as this channel plays them (worked out from its chat:
// Sun's Song "ta tr tx ta tr tx", Song of Storms "tl tr tx tl tr tx"): note A is L, C-down R, C-up X, C-right A;
// C-left is Y by elimination.
(function (TP) {
  const NOTE = { A: "l", v: "r", "^": "x", ">": "a", "<": "y" };
  /** The songs in N64 notation: A, and the C buttons as v ^ < > */
  const OOT_SONGS = [
    ["Zelda's Lullaby", "<^><^>"], ["Epona's Song", "^<>^<>"], ["Saria's Song", "v><v><"], ["Sun's Song", ">v^>v^"],
    ["Song of Time", ">Av>Av"], ["Song of Storms", "Av^Av^"], ["Minuet of Forest", "A^<><>"], ["Bolero of Fire", "vAvA>v>v"],
    ["Serenade of Water", "Av>><"], ["Nocturne of Shadow", "<>>A<>v"], ["Requiem of Spirit", "AvA>vA"], ["Prelude of Light", "^>^><^"],
  ];
  /** A song as one message: a tap for each note, back to back (as the chat plays them). */
  const songMessage = (notes) => [...notes].map((c) => "t" + NOTE[c]).join(" ");

  const GAME = "Ocarina of Time";   // the built-in sequences: one group per game
  const COMMANDS = [
    ...OOT_SONGS.map(([name, notes]) => ({ group: GAME, name, message: songMessage(notes) })),
    // Majora's Mask's Elegy of Emptiness, the one taught to the scarecrow on this channel
    { group: GAME, name: "Scarecrow's Song", message: "ha sw w ta tw sy sa hr w tw r ha w tw ta hx w w tw tw tw tx sy" },
    { group: GAME, name: "Save", message: "start sw r w r w r w r sw a sw up a lw b w b" },
    { group: GAME, name: "Load", message: "start sw r w r w r w r sw down a sw a sw up a" },
  ];

  Object.assign(TP, { COMMANDS });
})(globalThis.TP = globalThis.TP || {});
