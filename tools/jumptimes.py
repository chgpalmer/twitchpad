#!/usr/bin/env python3
"""When each jump starts in a screen recording of the stream, to about a frame: for re-measuring the bot (docs/measuring.md).

usage: jumptimes.py RECORDING CROP [JUMPS]
  CROP: w:h:x:y in the recording's pixels, a box around the player character (not the chat or anything else that moves)
  JUMPS: how many jumps there should be (it warns if it finds another number)
Prints one time (s) per line. Needs ffmpeg. Each jump is lined up against the first, frame by frame, so all must look
alike (the same move, from standing), and come at least 1.4 s apart."""
import subprocess, sys

W, H = 250, 150
path, crop = sys.argv[1], sys.argv[2]
want = int(sys.argv[3]) if len(sys.argv) > 3 else None
raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-vf", f"crop={crop},scale={W}:{H},format=gray", "-f", "rawvideo", "-"],
                     capture_output=True, check=True).stdout
num, _, den = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v", "-show_entries", "stream=r_frame_rate",
                              "-of", "csv=p=0", path], capture_output=True, text=True, check=True).stdout.strip().partition("/")
fps = float(num) / float(den or 1)
n = W * H; F = len(raw) // n
fr = lambda i: raw[i * n:(i + 1) * n]
diff = lambda a, b, step=3: sum(abs(x - y) for x, y in zip(a[::step], b[::step])) / (n / step)

# movement, frame to frame (two frames apart: a 30 fps stream in a 60 fps recording repeats frames)
gap = 2 if fps > 45 else 1
m = [0.0] * F
for i in range(gap, F): m[i] = diff(fr(i), fr(i - gap))
starts, last, before = [], -1e9, False
for i in range(F):
    on = 1.5 < m[i] < 20             # over 20: the whole picture changed (a window, a menu), not a jump
    if on and not before and (i - last) / fps > 1.4: starts.append(i); last = i   # a jump and its landing take ~1.2 s
    before = on
if want is not None and len(starts) != want:
    print(f"# found {len(starts)} jumps, not {want}: {[round(s / fps, 2) for s in starts]}", file=sys.stderr)

# line each up against the first: the offset where its first 0.8 s matches best
a0 = max(0, starts[0] - int(0.1 * fps)); A = range(a0, min(F, a0 + int(0.8 * fps)), gap)
times = [starts[0] / fps]
for s in starts[1:]:
    c = s - starts[0]; span = int(0.2 * fps)
    best = min((sum(diff(fr(i), fr(i + o)) for i in A if i + o < F) / len(A), o) for o in range(c - span, c + span + 1))
    times.append((starts[0] + best[1]) / fps)
for t in times: print(f"{t:.3f}")
