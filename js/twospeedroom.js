'use strict';

// The machine room of the traction elevator with the two-speed AC motor. No
// set stands in it: the motor, bolted to the brake's stand by its flange, is
// started straight from the controller, which is a sheet-steel cabinet with the
// notching selector on its black panel, beside the relays. Its brake has its magnet
// upright on top, in a can. The machine is drawn after one of about 1960.
class TwoSpeedRoom extends TractionRoom {
  static Beyond = 1.78;
  static Bed = 0.72;
  static Teeth = 85;
  static Threads = 1;
  static Machine = 'MachineGray';
  static Arms = 'GrayCast';
  static Governor = 'GovernorGreen';
  static Motor = ['two-speed AC hoist motor, 10 hp', 'two-speed AC motor'];
  static Gear = ['worm gear, 85 teeth', 'worm, one thread'];
  // The links of the brake's magnet: how far out and up on the arms they are
  // pinned, and how long they are.
  static Links = { out: 0.172, up: 0.262, long: 0.19 };

  buildSupply(right, controller, selector) { this.buildController(this.x1 - 0.58, controller, selector); }
  get disconnectX() { return this.cabinet.left - 0.3; }

  // The outer bearing stands on a cone, and the case is split at the shaft, its
  // cover round over the gear.
  buildCase(still, top, down, zg) {
    const { box, disc, plate, lathe } = Shapes, { MachineGray, GrayClear, CarZinc, Zinc } = Hoistway.Paint, { cos, sin, PI } = Math, [x, y, mz] = this.sheaveAt, clear = new Part(this.root).at(x, y, mz), foot = top - y;
    still.put(MachineGray, lathe([[0, foot], [0.135, foot], [0.135, foot + 0.018], [0.112, foot + 0.03], [0.068, -0.05], [0.06, 0.03], [0, 0.03], [0, foot]], 36).alongY().move(x, y, mz - 0.205), disc(0.088, mz - 0.258, mz - 0.152, { bevel: 0.006 }).move(x, y));
    for (const s of [-1, 1]) still.put(Zinc, Hoistway.upright(0.011, foot + y + 0.018, foot + y + 0.032, x + 0.115 * s, mz - 0.205, { segments: 6 }));
    const shell = (grow) => { const r = 0.31 + grow, w = 0.215 + grow, low = -down - 0.068 - grow; return [...Array.from({ length: 33 }, (_, k) => [r * cos((k * PI) / 32), r * sin((k * PI) / 32)]), [-r, -0.05], [-w, low], [w, low], [r, -0.05]]; };
    clear.put(GrayClear, plate(shell(0.012), 0.1, 0.112), plate(shell(0.012), 0.328, 0.34), plate(shell(0.012), 0.112, 0.328, { holes: [shell(0)] }));
    // The bearings' caps, the front one round and bolted on.
    clear.put(GrayClear, lathe([[0, 0.34], [0.112, 0.34], [0.112, 0.354], [0.08, 0.354], [0.074, 0.38], [0.05, 0.392], [0, 0.394], [0, 0.34]], 40), disc(0.085, 0.07, 0.1, { bevel: 0.006 }));
    for (let k = 0; k < 6; ++k) clear.put(CarZinc, disc(0.0075, 0.354, 0.362, { segments: 6 }).move(0.096 * cos((k * PI) / 3), 0.096 * sin((k * PI) / 3)));
    // The flange, with a bolt through each of its lugs, and the worm's bearings.
    clear.put(GrayClear, box(-0.34, -0.013, 0.088, 0.34, 0.013, 0.352, 0.002));
    for (const s of [-1, 1]) {
      for (const z of [0.128, 0.312]) { clear.put(GrayClear, disc(0.03, -0.016, 0.016).alongY().move(s * 0.352, 0, z)); clear.put(CarZinc, disc(0.0115, 0.016, 0.028, { segments: 6 }).alongY().move(s * 0.356, 0, z)); }
      clear.put(CarZinc, disc(0.009, 0.352, 0.36, { segments: 6 }).move(s * 0.2, 0));
      clear.put(GrayClear, disc(0.072, s * 0.24 - 0.055, s * 0.24 + 0.055).alongX().move(0, -down, zg), disc(0.05, s * 0.305 - 0.02, s * 0.305 + 0.02).alongX().move(0, -down, zg));
    }
    still.put(MachineGray, box(x - 0.24, this.bed, mz + 0.1, x + 0.24, y - down - 0.08, mz + 0.34, 0.004));
  }

  // The motor, a smooth fat barrel with a stepped end, its flange on the brake's
  // stand. There is nothing on its rotor to see but the shaft's end.
  buildMotor(frame) {
    const { box, disc, lathe, tube } = Shapes, { MachineGray, Zinc, Hole, DialInk, GrayPaint } = Hoistway.Paint, { cos, sin, PI } = Math, low = this.floor - this.wormAt[1];
    frame.put(MachineGray, disc(0.182, 0.676, 0.694, { segments: 52, bevel: 0.002 }).alongX(), lathe([[0, 0.694], [0.152, 0.694], [0.163, 0.712], [0.163, 1.1], [0.157, 1.112], [0.138, 1.112], [0.138, 1.15], [0.128, 1.162], [0.092, 1.162], [0.092, 1.205], [0.084, 1.214], [0.046, 1.214], [0.046, 1.24], [0.03, 1.244], [0, 1.244], [0, 0.694]], 56).alongX());
    for (let k = 0; k < 6; ++k) { const a = ((k + 0.5) * PI) / 3; frame.put(Zinc, disc(0.0085, 0.694, 0.704, { segments: 6 }).move(0.17 * cos(a), 0.17 * sin(a)).alongX()); }
    // Where air goes through it, at the end bell, and a ring to lift it by.
    for (let k = 0; k < 10; ++k) frame.put(Hole, box(0.128, -0.011, 1.122, 0.1385, 0.011, 1.14, 0).turnZ((k * PI) / 5).alongX());
    frame.put(Zinc, tube(Array.from({ length: 25 }, (_, k) => [0.9 + 0.021 * cos((k * PI) / 12), 0.186 + 0.021 * sin((k * PI) / 12), 0]), 0.0055, 8), disc(0.012, 0.16, 0.169).alongY().move(0.9, 0, 0));
    // Its plate, its box, and the hose with its wires down to the floor.
    frame.put(Zinc, box(0.75, 0.062, 0.147, 0.84, 0.112, 0.154, 0.0006));
    for (let k = 0; k < 4; ++k) frame.put(DialInk, box(0.757, 0.071 + 0.0105 * k, 0.154, 0.833 - 0.012 * (k % 2), 0.0745 + 0.0105 * k, 0.1544, 0));
    frame.put(GrayPaint, box(0.9, -0.075, 0.14, 1.05, 0.06, 0.232, 0.004), box(0.895, -0.08, 0.232, 1.055, 0.065, 0.2355, 0.001));
    for (const s of [-1, 1]) for (const t of [-1, 1]) frame.put(Zinc, disc(0.0045, 0.2355, 0.2385, { segments: 10 }).move(0.975 + 0.068 * s, -0.0075 + 0.061 * t));
    const hose = [[0.975, -0.07, 0.186], [0.975, -0.12, 0.19], [0.985, -0.2, 0.24], [1.0, -0.32, 0.285], [1.005, low, 0.29]];
    frame.put(Zinc, tube(hose, 0.0145, 12), disc(0.021, 0.075, 0.1, { segments: 6 }).alongY().move(0.975, -0.175, 0.186));
    for (let k = 0; k < 40; ++k) { const at = (k + 0.5) / 10, i = Math.min(3, Math.floor(at)), f = at - i, p = hose[i].map((v, j) => v + f * (hose[i + 1][j] - v)); frame.put(GrayPaint, disc(0.0158, -0.0015, 0.0015, { segments: 14, bevel: 0 }).alongY().move(...p)); }
  }

  // The brake's magnet stands in its can on a stand over the drum. It draws up a
  // fork with a link to each arm, and as those come flat they spread the arms.
  buildMagnet(still, low) {
    const { box, disc, plate, circle, lathe } = Shapes, P = Hoistway.Paint, { MachineGray, Bright, Zinc, GrayCast } = P, { Links: L } = TwoSpeedRoom;
    // Its two sides, that the shaft goes through, drawn up and out.
    const side = [[low, -0.15], [0.335, -0.088], [0.335, 0.088], [low, 0.15]];
    still.put(MachineGray, plate(side, 0.452, 0.468, { holes: [circle(0, 0, 0.072, 32)], bevel: 0.002 }).alongX(), plate(side, 0.656, 0.676, { holes: [circle(0, 0, 0.072, 32)], bevel: 0.002 }).alongX(), box(0.445, 0.335, -0.095, 0.683, 0.352, 0.095, 0.003));
    const can = (profile, segments = 40) => lathe(profile, segments).alongY().move(0.55, 0, 0);
    still.put(MachineGray, can([[0, 0.352], [0.09, 0.352], [0.09, 0.364], [0.077, 0.366], [0.077, 0.515], [0.083, 0.517], [0.083, 0.53], [0.074, 0.541], [0.045, 0.556], [0, 0.561], [0, 0.352]]));
    for (const s of [-1, 1]) for (const t of [-1, 1]) still.put(Zinc, disc(0.007, 0.352, 0.361, { segments: 6 }).alongY().move(0.55 + 0.08 * s, 0, 0.074 * t));
    still.put(MachineGray, box(0.535, 0.4, 0.068, 0.565, 0.43, 0.096, 0.002)).put(this.brakeLamp, disc(0.008, 0.096, 0.101).move(0.55, 0.415));
    this.fork = new Part(this.root).put(Bright, ...[-1, 1].map((s) => disc(0.0055, 0, 0.17, { segments: 14 }).alongY().move(s * 0.021, 0, 0)), disc(0.0095, -0.029, 0.029).alongX());
    this.links = [-1, 1].map((s) => {
      this.arms.find((arm) => arm.s === s).arm.put(Zinc, disc(0.0075, Math.min(s * 0.03, s * 0.072), Math.max(s * 0.03, s * 0.072)).move(0.55, 0.25), disc(0.0135, Math.min(s * 0.055, s * 0.063), Math.max(s * 0.055, s * 0.063), { segments: 6 }).move(0.55, 0.25), disc(0.007, 0.53, 0.57).alongX().move(0, L.up + 0.25, s * (L.out - 0.155)));
      return { s, part: new Part(this.root).put(GrayCast, plate(Shapes.hull([[0, 0, 0.01], [0, L.long, 0.01]]), -0.006, 0.006, { bevel: 0.001 }).alongX()) };
    });
  }
  poseMagnet(off) {
    const { Links: L } = TwoSpeedRoom, [x, , z] = this.rodAt, y = this.wormAt[1], out = L.out + off * (L.up + 0.25), drop = Math.sqrt(L.long ** 2 - out ** 2);
    this.fork.at(x, y + L.up - drop, z);
    for (const { s, part } of this.links) Hoistway.turnX(part, x, y + L.up - drop, z, Math.atan2(-drop, s * out));
  }
  get magnetHigh() { return 0.5; }
  get selectorName() { return 'notching selector'; }

  // ---- The controller. ----

  // The relays in rows at the right of its panel, and under them the contactors; at the
  // left the notching selector, as tall as it has floors, and under that the fuses and
  // the two windings' resistors. The wires come in at the foot.
  static Row = 0.118;
  buildController(cx, controller, selector) {
    const { box, disc, coil } = Shapes, P = Hoistway.Paint, { z1, floor: F, root } = this, still = new Part(root), { rows } = controller, { Row } = TwoSpeedRoom, across = 0.104;
    const half = 0.46, wide = 0.44, face = z1 + 0.14, front = face + 0.24, tall = ScrewDrawing.tall(this.stops) * Traction.Inch, deep = Row * (rows.length - 1);
    const top = F + Math.max(1.84, deep + 0.92, tall + 0.94), first = top - 0.1, left = cx - half - wide, aside = cx - half - wide / 2 + 0.01, foot = F + 0.06, low = first - deep - 0.19, strip = foot + 0.075;
    this.cabinet = { cx, half, foot, top, face, left };
    // The cabinet, its sides and doors to be seen through, and its doors open.
    const right = cx + half;
    still.put(P.CabinetGray, box(left - 0.03, foot, z1, right + 0.03, top + 0.05, z1 + 0.012, 0.002)).put(P.BlackSteel, box(left - 0.02, F, z1 + 0.02, right + 0.02, foot, front - 0.03, 0.002));
    still.put(P.CabinetClear, box(left - 0.03, foot, z1 + 0.012, left - 0.026, top + 0.05, front, 0.0005), box(right + 0.026, foot, z1 + 0.012, right + 0.03, top + 0.05, front, 0.0005), box(left - 0.026, top + 0.046, z1 + 0.012, right + 0.026, top + 0.05, front, 0.0005), box(left - 0.026, foot, z1 + 0.012, right + 0.026, foot + 0.004, front, 0.0005));
    const leaf = (right - left) / 2 + 0.026;
    [[left - 0.028, 1], [right + 0.028, -1]].forEach(([x, s]) => {
      const door = new Part(root), a = 1.98, c = Math.cos(a), d = Math.sin(a), [x0, x1] = [Math.min(0, s * leaf), Math.max(0, s * leaf)];
      door.put(P.CabinetClear, box(x0, foot, -0.004, x1, top + 0.05, 0, 0.0005), ...[[0, 0.012], [leaf - 0.012, leaf]].map(([p, q]) => box(Math.min(s * p, s * q), foot + 0.01, -0.022, Math.max(s * p, s * q), top + 0.04, -0.004, 0.0005)));
      door.put(P.CarZinc, disc(0.018, 0, 0.012).move(s * (leaf - 0.05), F + 1.1), box(s * (leaf - 0.05) - 0.007, F + 1.06, 0.012, s * (leaf - 0.05) + 0.007, F + 1.14, 0.024, 0.002));
      // Closed it lies along the front; it is swung out on its hinges.
      door.local = [c, 0, s * d, 0, 0, 1, 0, 0, -s * d, 0, c, 0, x, 0, front, 1];
    });
    still.put(P.PanelBlack, box(left, foot + 0.03, face - 0.006, right, top, face, 0.001));
    for (const x of [left + 0.012, right - 0.012]) for (const y of [foot + 0.045, top - 0.015]) still.put(P.Zinc, disc(0.006, face, face + 0.004, { segments: 10 }).move(x, y));

    const small = (i, j) => [cx + (i - (rows[j].length - 1) / 2) * across, first - Row * j], big = (i) => [cx - 0.355 + [0, 0.185, 0.35, 0.49, 0.63, 0.77][i] * 0.92, low - 0.015];
    this.rack = new FingerRack(root, controller, face, small, big);
    const under = top - 0.07 - tall;
    this.selector = new ScrewDrawing(root, selector, [aside, under, face]);

    // The fuses under it, in their clips, and the windings' resistors, two over two.
    const fy = under - 0.17;
    for (let k = 0; k < 5; ++k) {
      const x = aside - 0.13 + 0.065 * k;
      still.put(P.Phenolic, box(x - 0.018, fy - 0.088, face, x + 0.018, fy + 0.088, face + 0.01, 0.0015)).put(P.CarrierIvory, disc(0.0105, fy - 0.045, fy + 0.045, { segments: 20 }).alongY().move(x, 0, face + 0.026));
      still.put(P.Copper, ...[-1, 1].flatMap((s) => [disc(0.011, Math.min(s * 0.045, s * 0.062), Math.max(s * 0.045, s * 0.062), { segments: 20 }).alongY().move(x, fy, face + 0.026), box(x - 0.012, fy + s * 0.054 - 0.006, face + 0.01, x + 0.012, fy + s * 0.054 + 0.006, face + 0.024, 0.0008)]));
    }
    this.fusesAt = [aside, fy, face + 0.035];
    const ry = low - 0.26;
    for (let k = 0; k < 4; ++k) {
      const x = cx - 0.2 + 0.4 * (k % 2), y = ry - 0.05 * (k >> 1), bar = (r, a, b, segments = 22) => disc(r, a, b, { segments }).alongX().move(x, y, face + 0.034);
      still.put(P.CarrierIvory, bar(0.0125, -0.13, 0.13)).put(P.ChainSteel, coil(0.0138, 0.0013, 0.24, 30, 10).alongX().move(x - 0.12, y, face + 0.034)).put(P.StopRed, bar(0.0155, -0.15, -0.128), bar(0.0155, 0.128, 0.15));
      still.put(P.Zinc, ...[-1, 1].map((s) => box(x + s * 0.139 - 0.006, y - 0.006, face, x + s * 0.139 + 0.006, y + 0.006, face + 0.022, 0.0008)));
    }
    this.resistorsAt = [cx + 0.2, ry, face + 0.05];
    // Where the building's and the motor's wires come in.
    still.put(P.Phenolic, box(left + 0.05, strip - 0.018, face, right - 0.05, strip + 0.018, face + 0.018, 0.0015));
    const Every = 0.0227, count = Math.floor((right - left - 0.13) / Every);
    for (let k = 0; k < count; ++k) {
      const x = left + 0.068 + Every * k;
      still.put(P.Brass, disc(0.005, face + 0.018, face + 0.0225, { segments: 10 }).move(x, strip)).put([P.StopRed, P.Insulator, P.WhitePlastic, P.Insulator][(k * 3) % 4], box(x - 0.0017, foot + 0.004, face + 0.004, x + 0.0017, strip - 0.012, face + 0.0074, 0));
    }
    this.terminalsAt = [cx + 0.2, strip, face + 0.02];
    still.put(P.Zinc, Hoistway.pipe([[cx - 0.3, top + 0.04, z1 + 0.07], [cx - 0.3, F + TractionRoom.High, z1 + 0.07]], 0.02));
    this.meters = [];
  }

  // ---- Names, and the places to look from. ----

  labelsAt(lift, at, distance, eye) {
    const [x] = this.wormAt;
    if (distance < 2.4 && at[0] > x + 0.74 && at[0] < x + 1.5 && at[1] < this.wormAt[1] + 0.4 && at[2] > this.mz - 0.3) return this.motorLabels();
    return super.labelsAt(lift, at, distance, eye);
  }
  motorLabels() {
    const [x, y, z] = this.wormAt;
    return [
      { text: 'two-speed AC motor', at: [x + 0.98, y + 0.16, z + 0.04] }, { text: 'plate: 10 hp, 208 V, 4 poles and 24', at: [x + 0.8, y + 0.09, z + 0.155] }, { text: 'flange, on the brake’s stand', at: [x + 0.685, y + 0.13, z + 0.12] },
      { text: 'both windings’ leads', at: [x + 0.975, y - 0.01, z + 0.235] }, { text: 'air through the end bell', at: [x + 1.13, y, z + 0.138] }, { text: 'handwheel', at: [x + 1.37, y + 0.12, z + 0.09] },
    ];
  }
  controllerLabels() {
    const at = (name) => this.rack.at(name);
    return [
      ...[['29, the safety circuit', '29'], ['car calls', '302'], ['hall calls', '102'], ['81U and 81D, the direction', '81U'], ['34, a stop detected', '34'], ['leveling relays', 'LU'], ['notching relays', 'NA'], ['resistors’ timers', '12T'], ['door relays', '43'],
        ['1 and 2, up and down', '1'], ['4, high speed', '4'], ['3, low speed', '3'], ['21 and 22, the doors', '22']].map(([text, name]) => ({ text, at: at(name) })),
      { text: this.selectorName, at: this.selector.crown }, { text: 'fuses', at: this.fusesAt }, { text: 'starting and slowing resistors', at: this.resistorsAt }, { text: 'terminals', at: this.terminalsAt },
    ];
  }

  places() {
    const { wormAt: [x, y, z], cabinet: c } = this, all = super.places();
    return {
      ...all,
      brake: { at: [x + 0.55, y + 0.14, z], wide: 0.44, high: 0.44, turn: 0.62, rise: 0.16 },
      motor: { at: [x + 1.0, y, z], wide: 0.48, high: 0.32, turn: 0.4, rise: 0.14 },
      controller: { ...all.controller, at: [(c.left + c.cx + c.half) / 2, (c.top + this.floor) / 2 + 0.02, c.face], wide: 0.76, high: (c.top - this.floor) / 2 + 0.02 },
    };
  }
}
