'use strict';

// The top of the hoistway of the elevator with no machine room, and what is up
// there: a flat gearless machine on a frame that stands on the ends of the
// counterweight's rails and the car's left one, with its drive on the wall by it;
// and on the car's right rail the governor and where the car's ropes are made fast.
// Its controller is in the wall beside the top landing's door, facing the landing.
//
// The brakes' plates come farther off their disk than the hair they really do, so
// that it can be seen.
class MrlRoom extends TractionRoom {
  static Beyond = 0.2;
  static Governor = 'MachineGray';
  // How far over the frame's foot the sheave's middle is, and how thick the frame.
  static Up = 0.48;
  static Beam = 0.1;
  // The cabinet's width, how high it goes, and its satin steel.
  static Cabinet = { wide: 0.64, foot: 0.06, top: 2.13 };
  static Steel = { color: [0.6, 0.605, 0.61], metal: 0.62, rough: 0.42 };

  // Up from the car's side, half round the sheave, and down to the counterweight's, with
  // a little of either run, that marks on the ropes can be seen to go by.
  layRopes(building) {
    const { PI, cos, sin } = Math, { drop, lead } = building, r = Gearless.Sheave, x = (drop[0] + lead[0]) / 2, y = this.floor + MrlRoom.Up, run = 0.4, round = PI * r;
    this.sheaveAt = [x, y, drop[1]];
    this.lanes = building.ropeLanes;
    this.path = {
      length: run + round + run,
      at: (s) => (s < run ? [x + r, y - run + s, 0] : s > run + round ? [x - r, y - (s - run - round), PI] : [x + r * cos((s - run) / r), y + r * sin((s - run) / r), (s - run) / r]),
    };
    this.round = Array.from({ length: 41 }, (_, k) => this.path.at(run + (round * k) / 40));
  }

  build(building, z0) {
    const P = Hoistway.Paint, { box } = Shapes, { root, back } = building, { x0, x1 } = this, top = building.top;
    // The hoistway's roof, seen only from under it.
    this.roof = new Part(root).put(P.Concrete, box(x0, top, z0, x1, top + 0.2, back + 0.1, 0.004));
    this.roof.airy = true;
    this.buildFrame(building);
    this.buildMachine();
    this.buildBrakes();
    this.floor += MrlRoom.Beam + 0.012;
    this.buildGovernor(building.governor);
    this.floor -= MrlRoom.Beam + 0.012;
    this.buildDrive(building);
    this.buildCabinet(building);
  }

  // ---- What it all stands on. ----

  // An H beam, along x or along z.
  beam(part, [x0, x1], [z0, z1]) {
    const { box } = Shapes, P = Hoistway.Paint, F = this.floor, H = F + MrlRoom.Beam, t = 0.008, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    part.put(P.PipePaint, box(x0, F, z0, x1, F + t, z1, 0.001), box(x0, H - t, z0, x1, H, z1, 0.001), x1 - x0 > z1 - z0 ? box(x0, F, mz - 0.004, x1, H, mz + 0.004, 0) : box(mx - 0.004, F, z0, mx + 0.004, H, z1, 0));
  }

  buildFrame({ rails, counterX: cx, counterZ: cz, anchor, last, governor: g, right }) {
    const { box, disc } = Shapes, P = Hoistway.Paint, { root, mz, floor: F } = this, H = F + MrlRoom.Beam, still = new Part(root), [sx, , sz] = this.sheaveAt;
    // Over the counterweight's rails, over the car's, and two between them for the
    // machine. At the right one over the car's other rail, braced from the wall.
    this.beam(still, [cx - 0.045, cx + 0.045], [cz - 0.62, cz + 0.62]);
    this.beam(still, [rails[0] - 0.075, rails[0] + 0.005], [sz - 0.36, mz + 0.1]);
    for (const z of [sz - 0.275, sz - 0.115]) this.beam(still, [cx + 0.045, rails[0] - 0.075], [z - 0.03, z + 0.03]);
    this.beam(still, [rails[1] - 0.005, rails[1] + 0.075], [mz - 0.12, mz + 0.64]);
    for (const z of [mz - 0.08, mz + 0.6]) still.put(P.PipePaint, box(rails[1] + 0.07, F, z - 0.025, right, F + 0.05, z + 0.025, 0.002));
    still.put(P.GrayPaint, box(g.x - g.r + 0.02, H, g.z - 0.11, g.x + g.r - 0.02, H + 0.012, g.z + 0.09, 0.001));
    // Rubber under the machine's base, bolted through.
    for (const [x, z] of [[sx - 0.13, sz - 0.275], [sx + 0.03, sz - 0.275], [sx - 0.13, sz - 0.115], [sx + 0.03, sz - 0.115]]) {
      still.put(P.Rubber, box(x - 0.045, H, z - 0.028, x + 0.045, H + 0.026, z + 0.028, 0.003));
      still.put(P.Zinc, Hoistway.upright(0.009, H + 0.02, H + 0.062, x, z, { segments: 6 }));
    }
    // Where the ropes are made fast: the car's on a plate that rests on a load cell, by
    // which the computer knows what is in it, and the counterweight's.
    this.hitch(still, anchor, rails[1] - 0.005, 0.032);
    this.hitch(still, last, cx, 0);
    const [ax, az] = anchor, y = H + 0.012;
    still.put(P.Bright, disc(0.021, y, y + 0.02, { segments: 24 }).alongY().move(ax + 0.055, 0, az), disc(0.021, y, y + 0.02, { segments: 24 }).alongY().move(ax - 0.055, 0, az));
    still.put(P.Insulator, Shapes.tube([[ax + 0.07, y + 0.01, az], [ax + 0.12, y + 0.006, az - 0.05], [rails[1] + 0.05, H + 0.006, az - 0.2], [rails[1] + 0.05, H + 0.006, mz - 0.1]], 0.0035, 8));
    this.cellAt = [ax + 0.05, y + 0.01, az + 0.02];
    this.hitchAt = { car: [ax, H + 0.2, az], counter: [last[0], H + 0.17, last[1]] };
    this.frameAt = [cx, H, cz + 0.5];
  }

  // The ropes' ends at one place: a socket on each under the plate, every other one lower,
  // and over it their rods, with a spring and nuts on each. The plate is held out from a
  // beam at x, or lies on what is so far over that.
  hitch(still, [x, z], beam, over) {
    const { box, lathe, coil } = Shapes, P = Hoistway.Paint, { upright } = Hoistway, H = this.floor + MrlRoom.Beam, way = Math.sign(beam - x), y = H + over, wide = this.lanes[this.lanes.length - 1] + 0.03;
    still.put(P.GrayPaint, box(Math.min(x - way * 0.05, beam), H, z - wide - 0.012, Math.max(x - way * 0.05, beam), H + 0.012, z - 0.045, 0.001), box(Math.min(x - way * 0.05, beam), H, z + 0.045, Math.max(x - way * 0.05, beam), H + 0.012, z + wide + 0.012, 0.001));
    still.put(P.GrayPaint, box(x - 0.075, y, z - wide, x + 0.075, y + 0.016, z + wide, 0.0015));
    this.lanes.forEach((dz, k) => {
      const low = k % 2 ? 0.075 : 0, up = k % 2 ? 0.085 : 0;
      still.put(P.Casting, lathe([[0, 0], [0.0052, 0], [0.0052, 0.012], [0.0118, 0.045], [0.0085, 0.068], [0, 0.068]], 16).alongY().move(x, y - 0.13 - low, z + dz));
      still.put(P.Zinc, upright(0.0045, y - 0.07 - low, y + 0.13 + up, x, z + dz, { segments: 10 }), upright(0.0095, y + 0.106 + up, y + 0.115 + up, x, z + dz, { segments: 6 }), upright(0.0115, y + 0.1 + up, y + 0.103 + up, x, z + dz, { segments: 16 }));
      if (up) still.put(P.Tag, upright(0.0066, y + 0.016, y + 0.016 + up, x, z + dz, { segments: 12 }));
      still.put(P.Bright, coil(0.0092, 0.0022, 0.08, 6, 8).alongY().move(x, y + 0.018 + up, z + dz));
    });
  }

  // ---- The machine. ----

  // All about the sheave's axis, which is along z: the sheave toward us, the brakes'
  // disk behind it, and behind that the motor, whose magnets are on the same shaft.
  buildMachine() {
    const { box, disc, plate, circle, lathe, tube } = Shapes, P = Hoistway.Paint, { PI, cos, sin } = Math, { root, floor: F } = this, [x, y, z] = this.sheaveAt, r = Gearless.Sheave;
    const sheave = (this.sheave = new Part(root)), still = new Part(root).at(x, y, z), wide = this.lanes[this.lanes.length - 1] + 0.012, rope = Gearless.RopeDiameter / 2;
    const rim = [[0.8 * r, -wide], [r + 0.006, -wide]];
    for (const at of this.lanes) rim.push([r + 0.004, at - 0.0055], [r - rope, at], [r + 0.004, at + 0.0055]);
    rim.push([r + 0.006, wide], [0.8 * r, wide], [0.8 * r, -wide]);
    sheave.put(P.Casting, lathe(rim, 72, 0.2), plate(circle(0, 0, 0.82 * r, 56), -0.012, 0.012, { holes: Array.from({ length: 5 }, (_, k) => circle(0.5 * r * cos(1.2566 * k), 0.5 * r * sin(1.2566 * k), 0.17 * r, 20)) }));
    sheave.put(P.Bright, disc(0.036, -0.1, 0.03), disc(0.028, 0.03, 0.036)).put(P.Zinc, ...Array.from({ length: 6 }, (_, k) => disc(0.0055, 0.03, 0.037, { segments: 6 }).move(0.021 * cos(k * 1.0472), 0.021 * sin(k * 1.0472))));
    sheave.put(P.Tag, box(0.84 * r, -0.007, wide, r + 0.004, 0.007, wide + 0.0012, 0.0003));
    // The disk, drilled, that both brakes hold.
    const D = (this.disk = { r: 0.262, z0: -0.082, z1: -0.07 });
    sheave.put(P.Bright, plate(circle(0, 0, D.r, 72), D.z0, D.z1, { holes: Array.from({ length: 12 }, (_, k) => circle(0.15 * cos((k * PI) / 6), 0.15 * sin((k * PI) / 6), 0.016, 14)), bevel: 0.001 }));

    // The motor: a flat drum with cooling ribs round it, and its end bell.
    const R = 0.262, front = -0.11, back = -0.285;
    still.put(P.GearlessBlue, disc(R, back, front, { bevel: 0.006, segments: 64 }), disc(0.09, front, front + 0.014, { bevel: 0.003, segments: 40 }), disc(0.12, back - 0.02, back, { bevel: 0.005, segments: 40 }));
    for (let k = 0; k < 40; ++k) { const a = (k * PI) / 20; if (sin(a) > -0.75 && sin(a) < 0.93) still.put(P.GearlessBlue, box(R - 0.004, -0.0025, back + 0.018, R + 0.02, 0.0025, front - 0.018, 0.0008).turnZ(a)); }
    for (let k = 0; k < 8; ++k) still.put(P.Zinc, disc(0.0075, front, front + 0.007, { segments: 6 }).move(0.235 * cos((k + 0.5) * 0.7854), 0.235 * sin((k + 0.5) * 0.7854)));
    // Its feet and the base under them.
    const low = F + MrlRoom.Beam + 0.026 - y;
    still.put(P.GearlessBlue, box(-0.2, low, back - 0.03, 0.1, low + 0.016, front + 0.035, 0.002));
    for (const at of [-0.16, 0.05]) still.put(P.GearlessBlue, box(at - 0.02, low + 0.016, back + 0.02, at + 0.02, -0.19, front - 0.02, 0.003));
    still.put(P.Tag, box(-0.16, low + 0.0165, front + 0.004, 0.06, low + 0.0172, front + 0.03, 0.0002));
    // The box its leads go into, with its plate.
    still.put(P.GearlessBlue, box(-0.1, R - 0.01, back + 0.03, 0.1, R + 0.1, front - 0.01, 0.004)).put(P.NamePlate, box(-0.082, R + 0.012, front - 0.01, 0.082, R + 0.088, front - 0.0085, 0.0004));
    const print = (text, dy, high) => still.put(P.DialInk, Displays.print(text, 0, R + dy, high, front - 0.0081));
    print('GEARLESS MACHINE', 0.078, 0.0098); print('2500 LB   200 FPM   2:1', 0.061, 0.0078); print('10.7 HP  121 RPM  20 POLES', 0.0475, 0.0078); print('340 V  17 A  20.2 HZ', 0.034, 0.0078); print('SHEAVE 12.6 IN  6 X 8 MM', 0.0205, 0.0078);
    // The encoder on the shaft's other end, and rods that keep the ropes in their grooves.
    still.put(P.BlackSteel, disc(0.036, back - 0.075, back - 0.02, { bevel: 0.003 })).put(P.Insulator, tube([[0, 0.035, back - 0.05], [0.02, 0.09, back - 0.06], [0.07, R + 0.03, back - 0.02], [0.07, R + 0.04, back + 0.03]], 0.004, 8));
    for (const a of [-0.35, PI / 2, PI + 0.35]) still.put(P.Zinc, disc(0.005, front, wide + 0.01).move((r + 0.014) * cos(a), (r + 0.014) * sin(a)));
    this.encoderAt = [x, y + 0.02, z + back - 0.05];
    this.boxAt = [x + 0.09, y + R + 0.05, z - 0.19];
    this.wormAt = [x, y, z - 0.2];
  }

  // The two brakes, each on its own arm of the motor's case: a yoke round the disk's rim
  // with a coil in it, and before the disk a plate that springs draw onto it and the coil
  // lets go. Each has a switch, and a lever that a cable from the cabinet pulls.
  buildBrakes() {
    const { box, disc, plate, hull } = Shapes, P = Hoistway.Paint, { root } = this, [x, y, z] = this.sheaveAt, { z0, z1 } = this.disk;
    this.brakes = [2.45, 0.69].map((a) => {
      // Drawn out along x from the axis, then turned to where it is.
      const still = new Part(root).at(x, y, z, a), moving = new Part(still), lever = new Part(still), lamp = Look.lamp([0.9, 0.1, 0.05]);
      still.put(P.BlackSteel, box(0.196, -0.062, z0 - 0.026, 0.292, 0.062, z0 - 0.004, 0.003), box(0.272, -0.062, z0 - 0.026, 0.318, 0.062, -0.02, 0.003));
      still.put(P.Lining, box(0.2, -0.055, z0 - 0.004, 0.258, 0.055, z0 - 0.0002, 0.0006));
      still.put(P.StopRed, box(0.194, -0.058, -0.034, 0.296, 0.058, 0.012, 0.005));
      still.put(P.CoilWrap, disc(0.0305, -0.036, 0.0145, { segments: 28 }).move(0.243, 0)).put(P.Zinc, disc(0.012, 0.0145, 0.018, { segments: 6 }).move(0.243, 0));
      moving.put(P.Bright, box(0.2, -0.056, z1 + 0.005, 0.29, 0.056, z1 + 0.016, 0.0015)).put(P.Lining, box(0.2, -0.055, z1 + 0.0002, 0.258, 0.055, z1 + 0.005, 0.0006));
      for (const s of [-1, 1]) still.put(P.Zinc, disc(0.006, z0 - 0.03, 0.018, { segments: 6 }).move(0.284, s * 0.046));
      still.put(P.Tag, box(0.3, -0.018, -0.014, 0.33, 0.018, 0.012, 0.002)).put(lamp, disc(0.0055, 0.012, 0.0155, { segments: 14 }).move(0.316, 0));
      // Its lever, and the cable's end on it.
      lever.put(P.Zinc, plate(hull([[0, 0, 0.009], [0.062, 0, 0.006]]), 0, 0.006, { bevel: 0.0008 }));
      still.put(P.Zinc, disc(0.0055, 0.01, 0.024).move(0.286, -0.03));
      const c = Math.cos(a), s = Math.sin(a), at = (u, v) => [x + u * c - v * s, y + u * s + v * c];
      return { still, moving, lever, lamp, switchAt: [...at(0.316, 0), z + 0.015], at: [...at(0.243, 0), z + 0.014], end: [...at(0.347, -0.03), z + 0.018] };
    });
  }

  // ---- The drive. ----

  // On the wall over the landing's doors, with the resistor that takes what the car gives
  // back, and the cables between them, the machine and the cabinet.
  buildDrive({ cab, works }) {
    const { box, disc } = Shapes, P = Hoistway.Paint, { root, z1, floor: F } = this, still = new Part(root), top = F + 0.86, x = cab.x0 + 0.24, foot = top - DriveBox.High;
    this.drive = new InverterBox(root, z1, x, top);
    this.setMiddle = null;
    const rx = x + 0.6, y0 = foot + 0.2, y1 = y0 + 0.36, f = z1 + 0.13;
    still.put(P.CabinetGray, box(rx, y0, z1, rx + 0.34, y1, f, 0.004));
    for (let j = 0; j < 9; ++j) for (let k = 0; k < 11; ++k) still.put(P.BlackSteel, disc(0.0075, f - 0.001, f + 0.0004, { segments: 8 }).move(rx + 0.045 + 0.025 * k + (j % 2 ? 0.0125 : 0) - 0.006, y0 + 0.04 + 0.022 * j));
    still.put(P.Tag, box(rx + 0.045, y1 - 0.095, f, rx + 0.295, y1 - 0.03, f + 0.0012, 0.0004));
    still.put(P.DialInk, Displays.print('BRAKING RESISTOR', rx + 0.17, y1 - 0.05, 0.0145, f + 0.0016), Displays.print('60 OHM  3 KW   HOT', rx + 0.17, y1 - 0.075, 0.011, f + 0.0016));
    this.resistorsAt = [rx + 0.17, y1, f];
    // From the drive to the resistor, down to the cabinet through the wall, and across to
    // the machine.
    const under = foot - 0.09, z = z1 + 0.025;
    still.put(P.Zinc, Hoistway.pipe([[x + 0.3, foot + 0.02, z], [x + 0.3, under, z], [rx + 0.1, under, z], [rx + 0.1, y0, z]], 0.011));
    still.put(P.Zinc, Hoistway.pipe([[x + 0.09, foot + 0.02, z], [x + 0.09, works.top + 2.86, z], [x + 0.09, works.top + 2.86, z1 - 0.03]], 0.016));
    const [bx, by, bz] = this.boxAt, up = F + 0.94;
    still.put(P.Insulator, Hoistway.pipe([[x + 0.24, foot - 0.03, z1 + 0.03], [x + 0.2, foot - 0.06, z1 + 0.05], [x - 0.05, foot - 0.02, z1 + 0.05], [x - 0.09, foot + 0.12, z1 + 0.05], [x - 0.09, up - 0.12, z1 + 0.05], [x - 0.12, up - 0.02, z1 + 0.09], [bx + 0.12, up, bz - 0.05], [bx + 0.05, by + 0.03, bz], [bx, by, bz]], 0.0115, 0.07));
    // The brakes' release cables, up over the machine and down through the wall.
    this.brakes.forEach(({ end: [ex, ey, ez] }, k) => {
      const zz = z1 + 0.018, xx = x - 0.14 - 0.02 * k;
      still.put(P.StopRed, Hoistway.pipe([[ex, ey, ez], [ex + 0.01, ey + 0.05, ez + 0.005], [ex + 0.06, up - 0.06 + 0.012 * k, ez - 0.05], [xx, up - 0.06 + 0.012 * k, this.sheaveAt[2] - 0.2], [xx, up - 0.12, zz + 0.05], [xx, up - 0.3, zz], [xx, works.top + 2.86, zz], [xx, works.top + 2.83, z1 - 0.03]], 0.0032, 0.06));
    });
  }

  // ---- The controller, by the top landing's door. ----

  // Everything in it is drawn as if it faced us, up from the landing's floor, and then
  // turned to face the landing.
  buildCabinet(building) {
    const { box, disc, plate, rect } = Shapes, P = Hoistway.Paint, { controller, works: { top: floor }, cabinetX } = building, C = MrlRoom.Cabinet, half = C.wide / 2, deep = 0.182, face = 0.022;
    const root = (this.inside = new Part(this.root)), still = new Part(root), far = this.z1 - 0.004;
    root.local = [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, cabinetX, floor, far, 1];
    this.cabinet = { cx: cabinetX, half, foot: C.foot, top: C.top, face, z: far };
    // From a place on it to one in the building.
    this.outside = ([x, y, z]) => [cabinetX - x, floor + y, far - z];
    // The case, in the wall, its trim, and the panel at its back.
    still.put(P.CabinetGray, box(-half, C.foot, 0, half, C.top, 0.004), box(-half, C.foot, 0, -half + 0.004, C.top, deep), box(half - 0.004, C.foot, 0, half, C.top, deep), box(-half, C.foot, 0, half, C.foot + 0.004, deep), box(-half, C.top - 0.004, 0, half, C.top, deep));
    still.put(MrlRoom.Steel, plate(rect(-half - 0.022, C.foot - 0.022, half + 0.022, C.top + 0.022), deep - 0.001, deep + 0.006, { holes: [rect(-half + 0.004, C.foot + 0.004, half - 0.004, C.top - 0.004)], bevel: 0.0012 }));
    still.put(P.PanelWhite, box(-half + 0.012, C.foot + 0.012, 0.004, half - 0.012, C.top - 0.012, face, 0.001));

    // Down it: the computer's boards, its relays, its contactors, and the disconnect.
    const high = C.top - 0.035, first = high - 0.7, second = first - 0.325;
    this.boards = new ComputerBoards(root, controller, face, 0, high, true);
    this.rack = new RelayRack(root, controller, face, (i, j) => [((i % 4) - 1.5) * 0.107 - 0.02, first - 0.137 * (Math.floor(i / 4) + 2 * j)], (i) => [-0.19 + 0.17 * i, second]);
    this.rackAt = [0, first - 0.15, face];
    root.airy = true;
    still.put(P.GrayPaint, box(-half + 0.02, second + 0.1, face, half - 0.02, second + 0.118, face + 0.03, 0.001), box(-half + 0.02, second - 0.13, face, half - 0.02, second - 0.112, face + 0.03, 0.001));
    // The transformer for its boards, their fuses, and terminals.
    const tx = 0.215;
    still.put(P.BlackSteel, box(tx - 0.06, second - 0.06, face, tx + 0.06, second + 0.04, face + 0.07, 0.003)).put(P.CoilWrap, box(tx - 0.045, second - 0.034, face + 0.018, tx + 0.045, second + 0.016, face + 0.084, 0.008));
    for (let k = 0; k < 5; ++k) still.put(P.Phenolic, box(0.225, first - 0.19 + 0.034 * k, face, 0.29, first - 0.164 + 0.034 * k, face + 0.018)).put(P.WhitePlastic, disc(0.008, 0.234, 0.281, { segments: 14 }).alongX().move(0, first - 0.177 + 0.034 * k, face + 0.025));
    this.fusesAt = [0.257, first - 0.109, face + 0.03];
    const strip = second - 0.175;
    still.put(P.Phenolic, box(-half + 0.035, strip - 0.015, face, half - 0.035, strip + 0.015, face + 0.015));
    for (let k = 0; k < 30; ++k) {
      const x = -half + 0.05 + 0.0186 * k;
      still.put(P.Brass, disc(0.0043, face + 0.015, face + 0.019, { segments: 10 }).move(x, strip)).put([P.StopRed, P.Insulator, P.KeyBlue, P.WhitePlastic][(k * 7) % 4], box(x - 0.0012, strip - 0.055, face + 0.005, x + 0.0012, strip - 0.011, face + 0.0076, 0.0004));
    }
    this.terminalsAt = [0.1, strip, face + 0.018];

    // What is worked by hand from here: the brakes' lever, by the cables up to them, and
    // the cord that trips the governor and the one that resets it.
    const hand = strip - 0.2;
    still.put(P.Tag, box(-0.28, hand - 0.12, face, -0.02, hand + 0.12, face + 0.006, 0.002)).put(P.DialInk, Displays.print('BRAKE RELEASE', -0.15, hand + 0.1, 0.0125, face + 0.0066), Displays.print('RESCUE ONLY', -0.15, hand - 0.106, 0.0105, face + 0.0066));
    still.put(P.BlackSteel, box(-0.18, hand - 0.03, face + 0.006, -0.12, hand + 0.03, face + 0.04, 0.003));
    this.lever = new Part(root).put(P.Bright, disc(0.0075, 0, 0.2).alongX()).put(P.StopRed, disc(0.0135, 0.115, 0.205, { bevel: 0.004 }).alongX()).put(P.Zinc, disc(0.018, -0.008, 0.012));
    this.leverAt = [-0.15, hand, face + 0.05];
    for (const s of [-1, 1]) still.put(P.StopRed, Hoistway.pipe([[-0.17, hand + 0.012 * s, face + 0.018], [-0.215, hand + 0.012 * s, face + 0.014], [-half + 0.026 - 0.008 * s, hand + 0.05 + 0.012 * s, face + 0.01], [-half + 0.026 - 0.008 * s, C.top - 0.01, face + 0.01]], 0.0032, 0.05));
    still.put(P.Tag, box(0.02, hand - 0.12, face, 0.28, hand + 0.12, face + 0.006, 0.002)).put(P.DialInk, Displays.print('GOVERNOR', 0.15, hand + 0.1, 0.0125, face + 0.0066), Displays.print('TRIP', 0.085, hand - 0.09, 0.0105, face + 0.0066), Displays.print('RESET', 0.215, hand - 0.09, 0.0105, face + 0.0066));
    this.pulls = [['StopRed', 0.085], ['KeyBlue', 0.215]].map(([paint, x]) => {
      still.put(P.BlackSteel, box(x - 0.022, hand + 0.03, face + 0.006, x + 0.022, hand + 0.07, face + 0.03, 0.002));
      return new Part(root).put(P.Rope, Hoistway.upright(0.0022, -0.05, 0.05, 0, 0, { segments: 8 })).put(P[paint], disc(0.009, -0.032, 0.032, { bevel: 0.003 }).alongX().move(0, -0.055)).at(x, hand, face + 0.02);
    });
    this.pullsAt = [0.15, hand, face + 0.02];

    // The disconnect: a breaker with a handle that turns.
    const by = hand - 0.31, d = face + 0.085;
    still.put(P.PanelBlack, box(-0.2, by - 0.12, face, 0.02, by + 0.12, d, 0.005)).put(P.SafetyYellow, disc(0.052, d, d + 0.003, { segments: 40 }).move(-0.09, by));
    still.put(P.WhitePlastic, Displays.print('MAINLINE', -0.09, by + 0.095, 0.014, d + 0.0004), Displays.print('DISCONNECT', -0.09, by + 0.074, 0.0125, d + 0.0004), Displays.print('ON', -0.09, by - 0.066, 0.0115, d + 0.0004), Displays.print('480 V  3 PH  40 A', -0.09, by - 0.1, 0.0095, d + 0.0004));
    const handle = new Part(root).put(P.StopRed, disc(0.026, 0, 0.018, { bevel: 0.003 }), box(-0.011, -0.043, 0.012, 0.011, 0.043, 0.032, 0.004));
    this.disconnect = { at: this.outside([-0.09, by, d + 0.03]), set: (on) => handle.at(-0.09, by, d + 0.003, on ? 0 : Math.PI / 2) };
    // The filter where the supply comes in, and the brakes' own supply.
    still.put(P.NamePlate, box(0.07, by - 0.12, face, 0.28, by + 0.02, face + 0.07, 0.003)).put(P.DialInk, Displays.print('LINE FILTER', 0.175, by - 0.05, 0.0135, face + 0.0704));
    still.put(P.CabinetGray, box(0.07, by + 0.045, face, 0.28, by + 0.125, face + 0.05, 0.003)).put(P.WhitePlastic, Displays.print('BRAKE SUPPLY 90/50 VDC', 0.175, by + 0.085, 0.0092, face + 0.0504));
    this.brakeLamp = Look.lamp([1, 0.45, 0.08]);
    still.put(this.brakeLamp, disc(0.0055, face + 0.05, face + 0.054, { segments: 14 }).move(0.262, by + 0.063));
    this.filterAt = [0.175, by - 0.02, face + 0.07];
    this.supplyAt = [0.175, by + 0.11, face + 0.05];

    // Its door, hung on the side away from the landing's, with its handle and lock at the
    // other.
    const side = (this.hung = Math.sign(-cabinetX)), door = (this.door = new Part(root)), w = 2 * half - 0.012, t = 0.0022;
    const b = (a, c, ...rest) => box(Math.min(-side * a, -side * c), rest[0], rest[1], Math.max(-side * a, -side * c), rest[2], rest[3], rest[4] || 0.0008);
    door.put(MrlRoom.Steel, b(0, w, C.foot + 0.006, 0.016, C.top - 0.006, 0.02), b(0, 0.0025, C.foot + 0.006, 0, C.top - 0.006, 0.02), b(w - 0.0025, w, C.foot + 0.006, 0, C.top - 0.006, 0.02), b(0, w, C.foot + 0.006, 0, C.foot + 0.0085, 0.02), b(0, w, C.top - 0.0085, 0, C.top - 0.006, 0.02));
    for (const at of [0.2, C.top - 0.23]) for (let k = 0; k < 6; ++k) door.put(P.BlackSteel, b(w / 2 - 0.13, w / 2 + 0.13, at + 0.018 * k, 0.0195, at + 0.018 * k + 0.006, 0.0206, 0.0003));
    const hx = -side * (w - 0.045);
    door.put(P.BlackSteel, box(hx - 0.013, 0.98, 0.02, hx + 0.013, 1.12, 0.024, 0.002)).put(P.Zinc, box(hx - 0.007, 0.995, 0.024, hx + 0.007, 1.075, 0.034, 0.002), disc(0.009, 0.02, 0.028).move(hx, 1.1));
    const mid = -side * (w / 2);
    door.put(P.SafetyYellow, box(mid - 0.12, 1.5, 0.02, mid + 0.12, 1.62, 0.0212, 0.0003)).put(P.DialInk, Displays.print('ELEVATOR CONTROLLER', mid, 1.588, 0.0155, 0.0216), Displays.print('480 VOLTS', mid, 1.56, 0.0145, 0.0216), Displays.print('AUTHORIZED PERSONNEL ONLY', mid, 1.53, 0.011, 0.0216));
    this.hinge = [side * (half - 0.006), deep - 0.012];
    this.openDoor(0);
  }
  // As far open as this, from 0 to 1.
  openDoor(open) {
    const a = this.hung * 1.95 * open, c = Math.cos(a), s = Math.sin(a), [x, z] = this.hinge;
    this.opened = open;
    this.door.local = [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, x, 0, z, 1];
  }

  // ---- As the elevator has it. ----

  pose(lift, eye, { walls = true, camera = null } = {}) {
    const { works: y, controller, settings } = lift, F = this.floor, pulled = lift.manned && lift.held.lever;
    this.roof.visible = walls && eye[1] < F + 0.9;
    this.sheave.at(...this.sheaveAt, y.sheaveTurn);
    this.brakes.forEach(({ moving, lever, lamp }, k) => {
      const off = y.lifts[k];
      moving.at(0, 0, 0.0065 * off);
      lever.at(0.286, -0.03, 0.018, pulled ? 0.4 : 0);
      lamp.color = off > 0.7 ? [0.1, 0.8, 0.25] : [0.9, 0.08, 0.05];
      lamp.glow = 0.8;
    });
    this.brakeLamp.glow = y.brakeCurrent;
    this.poseGovernor(y);
    this.drive.pose(lift, eye);

    // The cabinet, and whoever looks at it as its things see them. Its door swings
    // open as one turns to it.
    const { cx, z } = this.cabinet, seen = [cx - eye[0], eye[1] - y.top, z - eye[2]];
    this.openDoor(this.regarded(camera));
    const inside = this.opened > 0;
    if (inside) { this.boards.pose({ controller, tool: lift.tool }, seen); this.rack.pose(controller, seen, this.rackAt); }
    this.boards.fine.visible = this.boards.fine.visible && inside;
    this.rack.fine.visible = this.rack.fine.visible && inside;
    this.lever.at(...this.leverAt, pulled ? 0.75 : -0.35);
    this.pulls.forEach((pull, k) => pull.at(this.pullsAt[0] + (k ? 0.065 : -0.065), this.pullsAt[1] - (k ? 0 : y.jaws ? 0.02 : 0), this.pullsAt[2]));
    this.disconnect.set(settings.power);
  }

  // ---- Names, and the places to look from. ----

  get machineAt() { const [x, y, z] = this.sheaveAt; return [x + 0.1, y + 0.3, z - 0.12]; }
  get controllerAt() { return this.outside([0, 1.5, 0.19]); }

  labels(lift) {
    const [x, y, z] = this.sheaveAt, [gx, gy, gz] = this.governorAt, { drive } = lift, { governorOpen } = lift.works;
    return [
      { text: 'gearless machine, 10.7 hp', at: this.machineAt }, { text: 'driving sheave', at: [x - 0.08, y - 0.13, z + 0.05] }, { text: 'two brakes', at: this.brakes[1].at },
      { text: governorOpen ? 'governor: tripped' : 'governor', at: [gx, gy + 0.1, gz + 0.02], tone: governorOpen ? 'open' : undefined },
      { text: drive.fault ? `AC drive: ${drive.fault.toLowerCase()}` : 'AC drive', at: this.drive.at, tone: drive.fault ? 'open' : undefined }, { text: 'braking resistor', at: this.resistorsAt },
      { text: 'the car’s ropes made fast', at: this.hitchAt.car },
    ];
  }
  machineLabels(lift) {
    const y = lift.works, s = y.settings, [x, sy, z] = this.sheaveAt, out = [], add = (text, at, tone) => out.push({ text, at, tone });
    add(y.sliding ? 'driving sheave: ropes slipping' : 'driving sheave', [x + 0.05, sy - 0.12, z + 0.05], y.sliding ? 'open' : undefined);
    if (!s.ropes) add('six 8 mm ropes, up from the car', [x + Gearless.Sheave, sy - 0.24, z + 0.03]);
    if (!s.ropes) add('and down to the counterweight', [x - Gearless.Sheave, sy - 0.24, z + 0.03]);
    add('permanent magnet motor', [x + 0.24, sy + 0.05, z - 0.2]);
    add('brake disk', [x + 0.02, sy + 0.225, z - 0.07]);
    this.brakes.forEach(({ at, switchAt }, k) => {
      const off = y.lifts[k] > 0.7, name = k ? 'right brake' : 'left brake';
      add(s.brakeCoil ? `${name}: coil open` : off ? `${name}: off` : `${name}: holding`, at, s.brakeCoil ? 'open' : off ? 'made' : undefined);
      add(off ? 'its switch: made' : 'its switch: open', switchAt, off ? 'made' : undefined);
    });
    add(lift.settings.encoder ? 'encoder: not read' : 'encoder', this.encoderAt, lift.settings.encoder ? 'open' : undefined);
    add('its leads', this.boxAt);
    add('counterweight’s ropes made fast', this.hitchAt.counter);
    add('frame, on the ends of the rails', this.frameAt);
    return out;
  }
  hitchLabels(lift) {
    const { settings: s } = lift.works;
    return [{ text: 'the car’s ropes made fast', at: this.hitchAt.car }, { text: s.cell ? 'load cell: not connected' : 'load cell', at: this.cellAt, tone: s.cell ? 'open' : undefined }];
  }
  driveLabels(lift) { return [...this.drive.labels(lift), { text: lift.works.settings.resistor ? 'braking resistor: open' : lift.drive.chopping ? 'braking resistor: hot' : 'braking resistor', at: this.resistorsAt, tone: lift.works.settings.resistor ? 'open' : undefined }]; }
  controllerLabels(lift) {
    const at = (name) => this.rack.at(name), { settings: s } = lift, { jaws, governorOpen } = lift.works, hand = lift.manned && lift.held.lever;
    return [
      ...this.boards.labels(lift), { text: 'safety string relay', at: at('SFC') }, { text: 'drive on relay', at: at('DON') }, { text: 'motor contactor', at: at('MC') }, { text: 'brake contactor', at: at('BK') },
      { text: 'fuses', at: this.fusesAt }, { text: 'terminals', at: this.terminalsAt },
      { text: hand ? 'brake release lever: pulled' : 'brake release lever', at: this.leverAt, tone: hand ? 'open' : undefined },
      { text: jaws ? 'governor’s trip and reset: tripped' : 'governor’s trip and reset', at: this.pullsAt, tone: jaws || governorOpen ? 'open' : undefined },
      { text: 'brakes’ supply', at: this.supplyAt }, { text: 'line filter', at: this.filterAt },
    ].map((l) => ({ ...l, at: this.outside(l.at) })).concat({ text: s.power ? 'disconnect: on' : 'disconnect: off', at: this.disconnect.at, tone: s.power ? undefined : 'open' });
  }
  // How much the cabinet is what is looked at, from the landing: from 0 to 1.
  regarded(camera) {
    if (!camera) return 0;
    const { target: [x, h, z], eye, distance } = camera, { cx, half, z: far } = this.cabinet, low = this.outside([0, 0, 0])[1], within = (by, from, to) => Math.min(1, Math.max(0, (to - by) / (to - from)));
    return eye[2] < far && z < far + 0.12 && h > low - 0.2 && h < low + 2.4 ? within(Math.abs(x - cx), half, half + 0.35) * within(distance, 5.5, 6.5) : 0;
  }

  labelsAt(lift, [x, h, z], distance) {
    if (distance > 4.2) return this.labels(lift);
    if (Math.abs(x - this.governorAt[0]) < 0.45) return [...this.governorLabels(lift), ...this.hitchLabels(lift)];
    return x > this.drive.middle[0] - 0.35 ? this.driveLabels(lift) : this.machineLabels(lift);
  }

  places() {
    const { cabinet: c, governorAt: g, drive, floor: F } = this, [x, y, z] = this.sheaveAt, middle = (at) => this.outside(at), away = this.hung * 0.16;
    return {
      machine: { at: [x, y - 0.02, z], wide: 0.52, high: 0.44, turn: 0.42, rise: 0.12 },
      brake: { at: [x, y + 0.13, z - 0.03], wide: 0.38, high: 0.24, turn: 0.62, rise: 0.3 },
      governor: { at: [g[0] - 0.06, g[1] - 0.06, g[2]], wide: 0.42, high: 0.36, turn: 0.2, rise: 0.12 },
      drive: { at: [drive.middle[0] + 0.25, drive.middle[1], drive.middle[2]], wide: 0.6, high: 0.46, turn: 0.1, rise: 0.05 },
      boards: { at: middle([0, this.boards.middle[1] - 0.005, c.face]), wide: 0.36, high: 0.34, turn: Math.PI + away * 0.4, rise: 0 },
      controller: { at: middle([0, (c.top + c.foot) / 2, c.face]), wide: 0.62, high: (c.top - c.foot) / 2 + 0.05, turn: Math.PI + away, rise: 0.03 },
    };
  }
}
