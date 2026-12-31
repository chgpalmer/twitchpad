# twitchpad

Sidebar browser extension for twitch plays channels, adding quality-of-life features for manually typed commands, plus a controller mode that converts your inputs live into commands.

Generates commands compatible with [Null Reality TwitchPlaysControllerHub](https://nullreality.com/#work) (also on [GitHub](https://github.com/VexEverdaunt/TwitchPlaysControllerHub)), which use the command format from [profiles/twitch-plays.txt](profiles/twitch-plays.txt), used by:
- https://twitch.tv/twitchplays_zeldagames
- https://twitch.tv/twitchchat_gaming

## Install (desktop Edge or Chrome)

0. Download the zip from [Releases](https://github.com/chgpalmer/twitchpad/releases) and unzip it (or clone the repo).
1. `edge://extensions` (or `chrome://extensions`): turn on **Developer mode**, **Load unpacked**, pick this folder.
2. Open the channel and click twitchpad's toolbar button: it opens in the side panel.

**Normal input mode:**
- syntax highlighting
- tab-complete
- saved commands (save/load, songs, custom commands)
- history (e.g for redoing last command quickly)
- extra syntax for repeats/holds, e.g:

```
(sw a)*10            -> sw a sw a sw a ...     // 10s of text box mash
hr r(tupc trightc)   -> hr r tupc trightc hr   // pause buffer camera movement
hup(hright(sw))      -> hup hright sw right up // move diagonally up-right
```

**Controller/keyboard/virtual controller mode:**
- converts inputs into commands live (respecting various twitch limits)
- shows pressed buttons on virtual controller
- keyboard mapping

**Misc:**
- help sheet to show all commands
- play/stop button for !play/!lurk

https://github.com/user-attachments/assets/6ab565c6-a6ce-46ae-b176-304c720e79af
