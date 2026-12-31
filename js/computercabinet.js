'use strict';

// What is in the controller of an elevator with a computer, besides its few
// relays: the computer's board with a lamp for each input and output, the
// safety processor beside it, the board the hall buttons are wired to, each
// display showing what the programmer's tool does; and for the traction
// elevator the drive, with its keypad.
class ComputerBoards {
  static Wide = 0.86;
  static High = 0.4;

  // On this face, their middle there and their top edge so high. In a narrow cabinet the
  // smaller two go under the computer's own.
  constructor(root, controller, face, cx, top, stacked = false) {
    const { box, disc } = Shapes, P = Hoistway.Paint, { boards } = controller, still = new Part(root), left = cx - (stacked ? 0.55 : ComputerBoards.Wide) / 2;
    this.fine = new Part(root);
    this.middle = [cx, top - (stacked ? 0.31 : 0.2), face];
    this.lamps = { in: {}, out: {} };
    this.face = face;
    const z = (this.z = face + 0.014);
    const board = (x0, y0, x1, y1) => {
      still.put(P.Board, box(x0, y0, face + 0.01, x1, y1, z, 0.0006));
      for (const x of [x0 + 0.008, x1 - 0.008]) for (const y of [y0 + 0.008, y1 - 0.008]) still.put(P.Zinc, disc(0.0036, face, z + 0.003, { segments: 10 }).move(x, y));
    };
    const terminals = (x0, x1, y) => {
      still.put(P.PlugGreen, box(x0, y - 0.0085, z, x1, y + 0.0085, z + 0.014, 0.001));
      for (let x = x0 + 0.006; x < x1; x += 0.0105) still.put(P.Zinc, disc(0.0028, z + 0.014, z + 0.0148, { segments: 8 }).move(x, y));
    };
    this.still = still;

    // The computer's own.
    const mr = left + 0.55, mb = top - ComputerBoards.High;
    board(left, mb, mr, top);
    terminals(left + 0.02, mr - 0.02, top - 0.016);
    terminals(left + 0.02, mr - 0.02, mb + 0.016);
    this.lcd = this.display(left + 0.03, top - 0.095, 24, 0.0145);
    this.lcdAt = [left + 0.15, top - 0.095, z];
    this.keys(left + 0.322, top - 0.103, 0.036);
    // Its processor, and the chips and capacitors by it.
    still.put(P.Phenolic, box(left + 0.46, top - 0.13, z, left + 0.51, top - 0.08, z + 0.004, 0.0006), ...[0, 1, 2].map((k) => box(left + 0.43 + 0.036 * k, top - 0.19, z, left + 0.448 + 0.036 * k, top - 0.153, z + 0.004, 0.0006)));
    for (const k of [0, 1, 2]) still.put(P.BlackSteel, disc(0.0075, z, z + 0.02, { segments: 20, bevel: 0.001 }).move(left + 0.45 + 0.02 * k, top - 0.052));
    const { inputs, outputs } = boards['Main I/O'], pitch = 0.0385, row = 13;
    still.put(P.WhitePlastic, Displays.print('OUTPUTS', left + 0.055, top - 0.158, 0.008, z + 0.0004), Displays.print('INPUTS', left + 0.052, top - 0.238, 0.008, z + 0.0004));
    outputs.forEach((name, k) => this.lamp('out', name, left + 0.045 + pitch * k, top - 0.185));
    // Each output works a little relay on the board, that works a real one.
    outputs.forEach((name, k) => still.put(P.BoardBlue, box(left + 0.034 + pitch * k, top - 0.218, z, left + 0.056 + pitch * k, top - 0.206, z + 0.011, 0.0008)));
    inputs.forEach((name, k) => this.lamp('in', name, left + 0.045 + pitch * (k % row), top - 0.265 - 0.047 * Math.floor(k / row)));

    // The safety processor.
    const [x0, y0, hx, hy, wide] = stacked ? [left, mb - 0.02, left + 0.28, mb - 0.02, 0.27] : [left + 0.575, top, left + 0.575, top - 0.21, 0.285];
    board(x0, y0 - 0.19, x0 + wide, y0);
    terminals(x0 + 0.02, x0 + wide - 0.02, y0 - 0.016);
    this.guard = this.display(x0 + 0.025, y0 - 0.08, 8, 0.0145);
    this.guardAt = [x0 + 0.06, y0 - 0.08, z];
    this.keys(x0 + 0.14, y0 - 0.088, 0.036);
    still.put(P.WhitePlastic, Displays.print('SAFETY PROCESSOR', x0 + 0.085, y0 - 0.15, 0.0085, z + 0.0004));
    this.lamp('guard', 'OK', x0 + 0.2, y0 - 0.148);
    this.lamp('guard', 'TRIP', x0 + 0.245, y0 - 0.148);

    // The hall board.
    board(hx, hy - 0.19, hx + wide, hy);
    terminals(hx + 0.02, hx + wide - 0.02, hy - 0.174);
    // With more than so many buttons, those for up go over those for down.
    const many = boards.Hall.inputs.length > 8, up = (name) => /U|^FS$/.test(name);
    const rows = (names) => (many ? [names.filter(up), names.filter((name) => !up(name))] : [names]);
    this.hallAt = [hx + wide / 2, hy - (many ? 0.008 : 0.02), z];
    for (const [kind, names, y] of [['in', boards.Hall.inputs, many ? 0.026 : 0.035], ['out', boards.Hall.outputs, many ? 0.096 : 0.09]])
      rows(names).forEach((row, j) => row.forEach((name, k) => this.lamp(kind, name, hx + 0.025 + ((wide - 0.05) / (row.length - 1)) * k, hy - y - 0.034 * j)));
    // The cable between them.
    if (stacked) still.put(P.GrayPaint, box(left + 0.12, mb - 0.024, z + 0.002, left + 0.14, mb + 0.004, z + 0.004, 0.0006));
    else still.put(P.GrayPaint, box(mr - 0.004, top - 0.245, z + 0.002, x0 + 0.004, top - 0.225, z + 0.004, 0.0006));
  }

  // A liquid crystal of two lines, its lit pane and its bezel.
  display(x, y, across, high) {
    const { box } = Shapes, P = Hoistway.Paint, { still, z } = this, wide = 0.75 * high * across, back = Look.lamp([0.36, 0.5, 0.09]);
    still.put(P.BlackSteel, box(x - 0.011, y - 0.0285, z, x + wide + 0.009, y + 0.0245, z + 0.007, 0.001));
    still.put(back, box(x - 0.006, y - 0.0225, z + 0.007, x + wide + 0.004, y + 0.0185, z + 0.0076, 0.0003));
    return { back, screen: new Displays.Screen(this.fine, { across, down: 2, high, x, y: y + 0.001, z: z + 0.0081, ink: P.DisplayInk }) };
  }
  // The four buttons under or beside it.
  keys(x, y, step) {
    const { box, disc } = Shapes, P = Hoistway.Paint, { still, z } = this;
    ['MODE', 'UP', 'DOWN', 'ENTER'].forEach((name, k) => {
      still.put(P.BlackSteel, box(x + step * k - 0.0065, y - 0.0065, z, x + step * k + 0.0065, y + 0.0065, z + 0.005, 0.0006)).put(P.Tag, disc(0.0038, z + 0.005, z + 0.0085, { segments: 18, bevel: 0.0005 }).move(x + step * k, y));
      still.put(P.WhitePlastic, Displays.print(name, x + step * k, y + 0.017, 0.0068, z + 0.0004));
    });
  }
  // One lamp with its name under it. Only while it is lit is it drawn as such.
  lamp(kind, name, x, y) {
    const { disc } = Shapes, P = Hoistway.Paint, { still, z } = this;
    const lens = P[{ in: 'LampGreen', out: 'LampAmber', guard: name === 'OK' ? 'LampGreen' : 'LampRed' }[kind]];
    still.put(P.LampOff, disc(0.0038, z, z + 0.004, { segments: 12 }).move(x, y)).put(P.WhitePlastic, Displays.print(name === 'DEL' ? 'DELTA' : name, x, y - 0.0125, 0.0082, z + 0.0004));
    const part = new Part(this.fine).put(lens, disc(0.0042, z, z + 0.0045, { segments: 12 }).move(x, y));
    (this.lamps[kind] = this.lamps[kind] || {})[name] = part;
  }

  pose(lift, eye) {
    const { controller: c, tool } = lift, near = Math.hypot(...eye.map((v, i) => v - this.middle[i])) < 9, { live } = c;
    this.fine.visible = near;
    for (const { back } of [this.lcd, this.guard]) back.glow = live ? 0.42 : 0;
    if (!near) return;
    const out = live ? c.outputs() : {}, seen = live ? c.io : {}, { trip } = c.guard;
    for (const [name, part] of Object.entries(this.lamps.in)) part.visible = !!seen[name];
    for (const [name, part] of Object.entries(this.lamps.out)) part.visible = !!out[name];
    this.lamps.guard.OK.visible = live && !trip;
    this.lamps.guard.TRIP.visible = live && !!trip;
    this.lcd.screen.show(live ? tool.screen.lines.join('') : '');
    this.guard.screen.show(live ? tool.guard.lines.join('') : '');
  }

  labels(lift) {
    const { trip } = lift.controller.guard;
    return [
      { text: 'display', at: this.lcdAt }, { text: trip ? `safety processor: ${trip}` : 'safety processor', at: this.guardAt, tone: trip ? 'open' : 'made' },
      { text: 'outputs', at: this.near('out', 'RUN') }, { text: 'inputs', at: this.near('in', 'DLM') }, { text: 'hall board', at: this.hallAt },
    ];
  }
  near(kind, name) { const m = this.lamps[kind][name].shapes.values().next().value.points; return [m[0], m[1], this.z + 0.01]; }
}

// The drive: silicon controlled rectifiers that turn the building's three
// phases straight into the direct current the hoist motor is given, and the
// other way about when the car drives the motor. No generator, and only its fan
// goes round.
class DriveBox {
  static Wide = 0.36;
  static High = 0.74;
  static Says = ['DIGITAL DC DRIVE', 'SCR, SIX PULSE, REGENERATIVE'];
  static Terminals = ['L1', 'L2', 'L3', 'A1', 'A2'];

  constructor(root, face, x, top) {
    const { box, disc } = Shapes, P = Hoistway.Paint, still = new Part(root), { Wide, High, Says: [says, how], Terminals } = this.constructor, pitch = 0.3 / Terminals.length, x1 = x + Wide, foot = top - High, f = face + 0.16, middle = x + Wide / 2;
    this.fine = new Part(root);
    this.at = [middle, top, f];
    this.middle = [middle, (top + foot) / 2, f];
    // Its case, the heat sink showing either side of the cover, and the fan's
    // grille over it.
    still.put(P.BlackSteel, box(x, foot, face, x1, top, face + 0.09, 0.003));
    for (let y = foot + 0.02; y < top - 0.02; y += 0.0125) still.put(P.Bright, box(x - 0.006, y, face + 0.012, x1 + 0.006, y + 0.0035, face + 0.08, 0.0006));
    still.put(P.DriveCover, box(x + 0.018, foot + 0.13, face + 0.09, x1 - 0.018, top - 0.02, f, 0.006));
    for (let k = 0; k < 9; ++k) still.put(P.BlackSteel, box(x + 0.06, top - 0.055 - 0.011 * k, f - 0.001, x1 - 0.06, top - 0.05 - 0.011 * k, f + 0.0006, 0.0004));
    still.put(P.DialInk, Displays.print(says, middle, top - 0.18, 0.017, f + 0.0006), Displays.print(how, middle, top - 0.205, 0.0095, f + 0.0006));

    // The keypad: six lit figures, lamps that tell a number from what is in it,
    // and its buttons.
    const ky = top - 0.33;
    this.keypadAt = [middle, ky, f + 0.012];
    still.put(P.BlackSteel, box(middle - 0.085, ky - 0.115, f, middle + 0.085, ky + 0.075, f + 0.01, 0.003)).put(P.Phenolic, box(middle - 0.068, ky + 0.008, f + 0.01, middle + 0.068, ky + 0.058, f + 0.0115, 0.0006));
    this.screen = new Displays.Screen(this.fine, { across: 6, high: 0.03, x: middle - 0.057, y: ky + 0.018, z: f + 0.0122, ink: P.LampRed, kind: Displays.bars, step: 0.021 / 0.03 });
    this.lamps = Object.fromEntries([['READY', P.LampGreen], ['RUN', P.LampGreen], ['DATA', P.LampAmber], ['FAULT', P.LampRed]].map(([name, lit], k) => {
      const lx = middle - 0.054 + 0.036 * k, ly = ky - 0.012;
      still.put(P.LampOff, disc(0.0034, f + 0.01, f + 0.013, { segments: 12 }).move(lx, ly)).put(P.WhitePlastic, Displays.print(name, lx, ly - 0.012, 0.0062, f + 0.0104));
      return [name, new Part(this.fine).put(lit, disc(0.0038, f + 0.01, f + 0.0135, { segments: 12 }).move(lx, ly))];
    }));
    [['MODE', -0.046, -0.052], ['UP', 0, -0.052], ['ENTER', 0.046, -0.052], ['RESET', -0.046, -0.088], ['DOWN', 0, -0.088]].forEach(([name, dx, dy]) => {
      still.put(P.SetPaint, box(middle + dx - 0.019, ky + dy - 0.013, f + 0.01, middle + dx + 0.019, ky + dy + 0.013, f + 0.0145, 0.002)).put(P.WhitePlastic, Displays.print(name, middle + dx, ky + dy, 0.0078, f + 0.0149));
    });

    // Where the phases come in and the motor's leads go out, and its cables.
    Terminals.forEach((name, k) => {
      const tx = x + 0.03 + pitch * (k + 0.5), half = 0.4 * pitch;
      still.put(P.Phenolic, box(tx - half, foot + 0.05, face + 0.09, tx + half, foot + 0.11, face + 0.11, 0.002)).put(P.Copper, box(tx - 0.012, foot + 0.056, face + 0.11, tx + 0.012, foot + 0.09, face + 0.116, 0.001));
      still.put(P.Zinc, disc(0.0075, face + 0.116, face + 0.123, { segments: 6 }).move(tx, foot + 0.074)).put(P.WhitePlastic, Displays.print(name, tx, foot + 0.101, 0.01, face + 0.1104));
      still.put(k < 3 ? P.Insulator : P.StopRed, Shapes.tube([[tx, foot + 0.06, face + 0.115], [tx, foot + 0.01, face + 0.115], [tx, foot - 0.05, face + 0.05], [tx, foot - 0.07, face + 0.012]], 0.0075, 10));
    });
  }

  pose({ drive, tool, contacts: c }, eye) {
    this.fine.visible = Math.hypot(...eye.map((v, i) => v - this.middle[i])) < 9;
    if (!this.fine.visible) return;
    const { shown } = tool.keypad, { live } = drive;
    this.screen.show(live ? Displays.figures(shown.text, 6) : '');
    this.lamps.READY.visible = live && !drive.fault;
    this.lamps.RUN.visible = live && !!drive.gating;
    this.lamps.DATA.visible = live && !!shown.data;
    this.lamps.FAULT.visible = live && !!drive.fault;
  }

  labels({ drive }) {
    const [x, y, z] = this.keypadAt, foot = this.at[1] - DriveBox.High;
    return [
      { text: drive.fault ? `${drive.constructor.Title}: ${drive.fault.toLowerCase()}` : drive.constructor.Title, at: [x + 0.1, this.at[1] - 0.12, z], tone: drive.fault ? 'open' : undefined }, { text: 'drive’s keypad', at: [x + 0.06, y - 0.07, z] },
      { text: 'three phases in', at: [x - 0.12, foot + 0.07, z - 0.04] }, { text: 'to the motor', at: [x + 0.12, foot + 0.07, z - 0.04] }, { text: 'heat sink', at: [x - 0.18, y - 0.1, z - 0.1] },
    ];
  }
}

// The one for a motor with permanent magnets.
class InverterBox extends DriveBox {
  static Says = ['DIGITAL AC DRIVE', 'IGBT, WITH DYNAMIC BRAKING'];
  static Terminals = ['L1', 'L2', 'L3', 'U', 'V', 'W'];
}
