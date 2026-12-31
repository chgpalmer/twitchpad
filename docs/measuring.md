# Measuring the bot

twitchpad separates what the channel **documents** (`!commands`, `!duration`, `!waiting`: in `core/lang.js`) from what
was **measured, read elsewhere or guessed** (`core/setups.js`, each fact marked with where it came from). Each **setup**
is one game the streamer has set up; the active one is Ocarina of Time on Null Reality's [Twitch Plays Controller Hub](https://nullreality.com/#work)
(source of its v1.5 on [GitHub](https://github.com/VexEverdaunt/TwitchPlaysControllerHub); the channel runs v1.5.3),
December 2026. When the streamer sets up another game or updates the bot, measure again and add a setup. It takes one
recording.

## The recording

Send this as one message while recording the stream (macOS: ⇧⌘5), from a couple of seconds before until the last jump
has landed (about 25 s):

```
x w5 x ta*12 w3 x a*6 w3 x sa sa x la x w*8 w3 x (w1 w2)*10 w4 x (ha a)*12 w4 x
```

- `x` must be a quick move you can see from standing (in OoT: jump). Each one marks a section; the time from one to the
  next is what the bot took over the words between.
- `a` must do nothing while standing still (in OoT: action/roll). Swap both letters for the new game's if needed.
- It's 88 words and avoids the short-repeat rule, so the bot plays it (the setup's maxWords, shortRepeat).

## Timing it

```
python3 tools/jumptimes.py RECORDING.mov W:H:X:Y 9 > jumps.txt   # a box around the character, in the recording's pixels
node tools/fit.js "x w5 x ta*12 w3 x a*6 w3 x sa sa x la x w*8 w3 x (w1 w2)*10 w4 x (ha a)*12 w4 x" < jumps.txt
```

`jumptimes.py` (needs ffmpeg) finds the 9 jumps and lines each up against the first, frame by frame. Pick the box from a
frame of the recording (`ffmpeg -ss 3 -i RECORDING.mov -frames:v 1 frame.png`). `fit.js` prints the cost of a press, a
wait and a key (hold or release) that fit best, how far each section is from it and from the active setup, and the fit
as a setup entry to paste into `core/setups.js`.

- A section well off both (more than about 0.1 s) is a word the bot treats differently: `x w*8 w3` off means `w` isn't
  (or is no longer) run as a press (`pressLike`); `x a*6 w3` off means plain `a` has its own timer (`own`).
- Paste the entry into `SETUPS` in `core/setups.js` (name it for the game and month), fix `pressLike` and `own` if a
  section said so, and make it the active `setup` at the bottom. Put the sections with their times in
  `test/duration.test.js` (they test the active setup).

The game reads the controller once a frame (about 50 ms in OoT), so each jump can be up to a frame late; the bot's pace
also varies a few % between runs. Sections agree with the fit to about ±0.05 s.

## Other things worth checking on a new setup

- Messages the bot ignores: more than `maxWords` words (`x (ta tw)*45 tw x` is 93), or a short bit repeated
  (`x ta*15 x` plays, `x ta*16 x` shouldn't).
- Letting go of a held input while another is held: `hup hleft lup left` should only twitch.
- A tap reaches the game: `(ty w4)*6` (OoT: y is the sword) should give 6 swings.
