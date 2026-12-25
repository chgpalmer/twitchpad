# twitchpad

Play [Twitch Plays Zelda](https://www.twitch.tv/twitchplays_zeldagames) from a controller or on-screen controls, in the
browser's side panel. What you play is timed, turned into the channel's chat commands (`hup w4 w3 tup a`) and typed
into Twitch's chat box as you. No login or keys: it uses the chat you're signed in to.

![Playing on the channel: finding a song with ⌃F, sending it, and the game playing it](docs/demo.gif)

<img src="docs/panel.png" alt="The twitchpad side panel: sticks, buttons, saved commands, history and the sequence box" width="360">

## Install (desktop Edge or Chrome)

1. `edge://extensions` (or `chrome://extensions`): turn on **Developer mode**, **Load unpacked**, pick this folder.
2. Open the channel and click twitchpad's toolbar button: it opens in the side panel.

## Use

- **▶ Play** says `!play` and starts sending; pressing it again sends what's left, lets go and says `!lurk`.
- **Playing goes out as you play:** the pad, the on-screen buttons, dragging a stick. Right-click anything for an exact
  press; shift-click holds until you shift-click again. Home on the pad lets go of everything.
- **Keyboard / controller:** the pills at the top switch one of them on (or neither); a controller switches itself on when it turns up. Keys play
  while the panel has focus: WASD left stick, arrows right stick, IJKL the face buttons where they sit on the pad,
  U L, O R, left Shift ZL, Space ZR, Return +, Tab −, `;` RS press, 1–4 the D-pad, Backspace stop. Click the box to type; Esc goes back.
  ⚙ (top right) changes them on the pad: click a control, press its key (right-click clears it); the pad shows each key.
- **The box is for writing:** a sequence or chat; Enter sends and empties it, ↑/↓ walk the history (↑ Enter resends).
  Tab completes the word in grey (after a space, it guesses the next from what followed last time); on a whole word
  like `w`, Tab steps through the others (`w3`, `w4` …). Typing `!play` or `!lurk` starts or stops playing.
  **?** (top right) is a cheatsheet of the commands and how long each kind of press lasts.
  The right-click menu's + writes an exact press into it.
- **Shorthand** in the box, expanded as it's sent (history and saved commands keep it as you wrote it):
  `r(sw sw)` → `r sw sw hr` (let go of a held R around it), `hzl(zr)` → `hzl zr zl` (hold ZL around it),
  `(b w)*3` → `b w b w b w`. Hover the duration under the box to see what it sends.
- **Finished messages send when clicked:** a saved command (⌃F finds one, Enter sends it) or a history row. ⧉, or
  shift-click, copies one into the box to change first; ☆ Save keeps the box's sequence.
  The last five named commands in the history sit in a row under the finder, one click away.
- **History:** ✓ sent, ✓✓ seen in chat; "to chat" is how long your input took to get there (the stream adds ~2 s more).

Messages go at least 1.5 s apart, within Twitch's limits (a refused one is sent again). A steady delay of 1.5 s
keeps holds their real length when they span two messages.

## Develop

`node --test test/` tests `core/`. `src/` runs in the Twitch tab; `panel/` is the side panel.
