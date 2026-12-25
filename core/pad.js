// A browser gamepad (the "standard" layout) as the channel's inputs. Face buttons go by position, as on a Switch pad:
// right A, bottom B, top X, left Y (Switch pads report their buttons by position too).
(function (TP) {
  const { stickDirs, LEFT, RIGHT, union } = TP;
  const BUTTONS = [[1, "A"], [0, "B"], [3, "X"], [2, "Y"], [4, "L"], [5, "R"], [9, "start"], [8, "select"], [11, "C"],
                   [12, "upD"], [13, "downD"], [14, "leftD"], [15, "rightD"]];
  const TRIGGERS = [[6, "ZL"], [7, "ZR"]];
  const HOME = 16;

  /** {held: Set, home: bool, raw: [lx, ly, rx, ry, zl, zr] (y down)} */
  function padState(gp) {
    const btn = (i) => gp.buttons[i] || { pressed: false, value: 0 };
    const held = new Set();
    for (const [i, n] of BUTTONS) if (btn(i).pressed) held.add(n);
    for (const [i, n] of TRIGGERS) if (btn(i).value > 0.5) held.add(n);
    const ax = (i) => gp.axes[i] || 0;
    const raw = [ax(0), ax(1), ax(2), ax(3), btn(6).value, btn(7).value];
    return { held: union(union(held, stickDirs(raw[0], raw[1], LEFT)), stickDirs(raw[2], raw[3], RIGHT)), home: btn(HOME).pressed, raw };
  }

  Object.assign(TP, { padState });
})(globalThis.TP = globalThis.TP || {});
