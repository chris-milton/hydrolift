'use strict';

// The machine room over the hoistway: the geared machine with its brake and
// its motor on beams over the ropes, the governor to the right of it, and past
// the hoistway the motor-generator set and the controller. In that is the
// stepper that counts the floors or the screw drive that does; the pie plate
// selector stands by itself, its tape's wheel over the car's side. Like the rest
// it is cut away toward us, and has no roof.
//
// The machine is laid out as overhead worm-geared ones are, the worm under the
// gear and the motor on the end of the worm. Its gears turn as they would mesh,
// and the brake's shoes come farther off the drum than the few hundredths of
// an inch they really do, so that it can be seen.
class TractionRoom {
  static High = 2.75;
  static Deflector = 10 * Traction.Inch;  // its radius
  // The gear's and the worm's pitch radii, and how far the worm's threads go
  // along in a turn: two of the gear's 49 teeth.
  static Teeth = 49;
  static GearRadius = 0.275;
  static WormRadius = 0.045;
  static Lead = (4 * Math.PI * TractionRoom.GearRadius) / TractionRoom.Teeth;

  constructor(building, behind) {
    const P = Hoistway.Paint, { box } = Shapes, { root, left, right, back, governor: g } = building, [mx, mz] = building.middle;
    const F = (this.floor = building.roomFloor), z0 = -0.25 - behind, z1 = -0.078 - behind, high = F + TractionRoom.High;
    Object.assign(this, { root, mx, mz, z1, x0: left - 0.2, x1: right + 1.95, stops: building.floors.length });
    const { x0, x1 } = this;
    this.layRopes(building);

    // The floor, open where the ropes, the governor's and the deflector sheave
    // go through it: laid in strips, each broken where a hole is.
    const { deflector: d } = this, holes = [[building.counterX - 0.06, d.x + d.r + 0.05, mz - 0.25, mz + 0.19], [mx - 0.05, mx + 0.05, mz - 0.1, mz + 0.1]];
    for (const s of [-1, 1]) holes.push([g.x + s * g.r - 0.022, g.x + s * g.r + 0.022, g.z - 0.03, g.z + 0.03]);
    const t = building.selectorTape;
    if (t) for (const s of [-1, 1]) holes.push([t.x - 0.022, t.x + 0.022, t.z + s * t.r - 0.012, t.z + s * t.r + 0.012]);
    const slab = new Part(root), cuts = [x0, x1, ...holes.flatMap(([a, b]) => [a, b])].sort((a, b) => a - b);
    for (let i = 0; i + 1 < cuts.length; ++i) {
      const [a, b] = [cuts[i], cuts[i + 1]], across = holes.filter(([p, q]) => p < b - 1e-6 && q > a + 1e-6).sort((p, q) => p[2] - q[2]);
      if (b - a < 1e-6) continue;
      let from = z0;
      for (const [, , c, e] of [...across, [0, 0, back + 0.1, 0]]) { slab.put(P.Concrete, box(a, building.top, from, b, F, c, 0)); from = e; }
    }
    this.wall = new Part(root).put(P.RoomWall, box(x0, F, z0, x1, high, z1, 0.003));
    this.side = new Part(root).put(P.RoomWall, box(x0, F, z1, left, high, back + 0.1, 0.003));

    this.buildMachine(t);
    this.buildBrake();
    this.buildGovernor(g);
    const { controller } = building;
    if (building.tape) {
      this.buildEncoder();
      this.buildTransformer(right + 1.02);
      this.buildComputer(x1 - 0.62, controller);
    } else {
      this.buildSet(right + 0.36);
      this.buildController(x1 - 0.62, controller, building.floorSelector);
      if (t) this.buildPie(building.floorSelector, t);
    }
    this.disconnect = Hoistway.disconnect(root, x1 - 1.83, F + 1.52, z1, high);
  }

  // The way of the ropes: up from the car onto the sheave, over as much of it
  // as they are wrapped, and by the deflector down to the counterweight.
  layRopes(building) {
    const { cos, sin, PI, hypot } = Math, w = Traction.Wrap, R = Traction.SheaveRadius, r = TractionRoom.Deflector;
    const x = this.mx - R, y = this.floor + 1, dx = building.counterX + r, dy = y + (R - r - (dx - x) * cos(w)) / sin(w);
    this.sheaveAt = [x, y, this.mz];
    this.deflector = { x: dx, y: dy, r };
    const from = [x + R * cos(w), y + R * sin(w)], to = [dx + r * cos(w), dy + r * sin(w)], run = hypot(to[0] - from[0], to[1] - from[1]);
    const over = R * w, round = r * (PI - w);
    this.path = {
      length: over + run + round,
      // So far along it from where the car's side comes onto the sheave: the
      // place, and which way the rope is turned there.
      at: (s) => {
        if (s <= over) return [x + R * cos(s / R), y + R * sin(s / R), s / R];
        if (s <= over + run) { const k = (s - over) / run; return [from[0] + k * (to[0] - from[0]), from[1] + k * (to[1] - from[1]), w]; }
        const a = w + (s - over - run) / r;
        return [dx + r * cos(a), dy + r * sin(a), a];
      },
    };
    this.lanes = building.ropeLanes;
  }

  // A wheel for the ropes, with a groove for each, about z.
  grooved(r, holes) {
    const { lathe, plate, circle, disc } = Shapes, { cos, sin, PI } = Math, rope = Traction.RopeDiameter / 2, wide = this.lanes[this.lanes.length - 1] + 0.02;
    const rim = [[0.84 * r, -wide], [r + 0.004, -wide]];
    for (const z of this.lanes) rim.push([r + 0.004, z - 0.0085], [r - rope, z - 0.0035], [r - rope, z + 0.0035], [r + 0.004, z + 0.0085]);
    rim.push([r + 0.004, wide], [0.84 * r, wide], [0.84 * r, -wide]);
    return [lathe(rim, 72, 0.2), plate(circle(0, 0, 0.86 * r, 56), -0.012, 0.012, { holes: Array.from({ length: holes }, (_, k) => { const a = (2 * PI * k) / holes + 0.3; return circle(0.54 * r * cos(a), 0.54 * r * sin(a), (0.9 * r) / holes, 20); }) }), disc(0.2 * r, -wide - 0.012, wide + 0.012)];
  }

  // A direct-current machine along x from here: its frame, and at the far end
  // the commutator behind open windows, with the brushes on it.
  dcMachine(still, turning, x, r, body, end, paint) {
    const { box, disc, plate, lathe } = Shapes, P = Hoistway.Paint, { PI } = Math, last = x + body + end;
    still.put(paint, disc(r, x, x + body, { bevel: 0.004, segments: 52 }).alongX(), lathe([[0.2 * r, x - 0.14 * r], [0.6 * r, x - 0.14 * r], [0.93 * r, x], [0.2 * r, x], [0.2 * r, x - 0.14 * r]], 48).alongX(),
              disc(0.96 * r, last - 0.16 * r, last, { bore: 0.14 * r, bevel: 0.006, segments: 48 }).alongX());
    const across = r / Math.SQRT2;
    for (const a of [0.25, 0.75, 1.25, 1.75]) still.put(paint, plate(Look.sector(0.87 * r, 0.96 * r, (a - 0.09) * PI, (a + 0.09) * PI, 8), x + body, last - 0.1 * r).alongX());
    for (const dy of [-1, 1]) for (const dz of [-1, 1]) still.put(P.Brass, box(x + body + 0.4 * end, dy * across * 0.62 - 0.05 * r, dz * across * 0.62 - 0.05 * r, x + body + 0.72 * end, dy * across * 0.62 + 0.05 * r, dz * across * 0.62 + 0.05 * r, 0.001));
    turning.put(P.Copper, disc(0.55 * r, x + body + 0.3 * end, x + body + 0.8 * end, { segments: 44 }).alongX(), disc(0.68 * r, x + body + 0.16 * end, x + body + 0.3 * end, { segments: 44 }).alongX());
    for (let k = 0; k < 22; ++k) turning.put(P.Insulator, box(0.54 * r, -0.0012, x + body + 0.3 * end, 0.553 * r, 0.0012, x + body + 0.8 * end, 0.0001).turnZ((2 * PI * k) / 22).alongX());
  }

  // ---- The machine. ----

  buildMachine(tape) {
    const { box, disc, plate, hull, circle, tube, rect } = Shapes, P = Hoistway.Paint, { cos, sin, PI } = Math, { root, mz, floor: F, deflector: d } = this;
    const [x, y] = this.sheaveAt, R = TractionRoom.GearRadius, down = R + TractionRoom.WormRadius, zg = 0.22, still = new Part(root);
    this.wormAt = [x, y - down, mz + zg];
    // Three beams on piers, and the bedplate on the front two. The one behind,
    // which bears only the sheave, ends short of a pie plate selector's wheel.
    const low = F + 0.18, top = F + 0.36, x0 = d.x - 0.3, long = x + 1.46;
    for (const [z, x1] of [[mz - 0.2, tape ? Math.min(long, tape.x - 0.2) : long], [mz + 0.14, long], [mz + 0.4, long]]) {
      still.put(P.PipePaint, box(x0, top - 0.012, z - 0.045, x1, top, z + 0.045, 0.002), box(x0, low, z - 0.045, x1, low + 0.012, z + 0.045, 0.002), box(x0, low, z - 0.004, x1, top, z + 0.004, 0));
      for (const px of [x0 + 0.1, x1 - 0.12]) still.put(P.Concrete, box(px - 0.1, F, z - 0.09, px + 0.1, low, z + 0.09, 0.004));
    }
    const bed = (this.bed = top + 0.025);
    still.put(P.MachinePaint, box(x - 0.34, top, mz + 0.08, x + 1.42, bed, mz + 0.46, 0.003));

    // The sheave with the gear on its shaft, and the bearing behind.
    const sheave = (this.sheave = new Part(root)), G = TractionRoom;
    sheave.put(P.MachinePaint, ...this.grooved(Traction.SheaveRadius, 6)).put(P.Bright, disc(0.04, -0.3, 0.36));
    sheave.put(P.Tag, box(0.86 * Traction.SheaveRadius, -0.012, 0.0605, Traction.SheaveRadius + 0.002, 0.012, 0.0622, 0.0003));
    const tooth = (2 * PI) / G.Teeth, teeth = [];
    for (let k = 0; k < G.Teeth; ++k) for (const [a, r] of [[-0.3, -0.013], [-0.14, 0.012], [0.14, 0.012], [0.3, -0.013]]) { const at = -PI / 2 + (k + 0.5 + a) * tooth; teeth.push([(R + r) * cos(at), (R + r) * sin(at)]); }
    sheave.put(P.Bronze, plate(teeth, zg - 0.035, zg + 0.035, { holes: [circle(0, 0, 0.215, 48)], bevel: 0.002 }));
    sheave.put(P.Casting, plate(circle(0, 0, 0.216, 48), zg - 0.014, zg + 0.014, { holes: [0, 1, 2, 3, 4].map((k) => circle(0.135 * cos(1.2566 * k), 0.135 * sin(1.2566 * k), 0.052, 20)) }), disc(0.07, zg - 0.05, zg + 0.05));
    sheave.put(P.WhitePlastic, box(0.225, -0.006, zg + 0.035, 0.258, 0.006, zg + 0.0362, 0.0003));
    still.put(P.MachinePaint, plate([[-0.17, top - y], [0.17, top - y], [0.08, 0.02], [-0.08, 0.02]], mz - 0.25, mz - 0.16, { bevel: 0.004 }).move(x, y), disc(0.085, mz - 0.255, mz - 0.155, { bevel: 0.004 }).move(x, y));

    // The gear's case, which is oil-tight round the gear and the worm.
    const shell = (grow) => hull([[0, 0, 0.31 + grow], [-0.14, -down, 0.075 + grow], [0.14, -down, 0.075 + grow]], 40), clear = new Part(root).at(x, y, mz);
    clear.put(P.CaseClear, plate(shell(0.012), 0.1, 0.112), plate(shell(0.012), 0.328, 0.34), plate(shell(0.012), 0.112, 0.328, { holes: [shell(0)] }), disc(0.085, 0.34, 0.375, { bevel: 0.006 }), disc(0.085, 0.07, 0.1, { bevel: 0.006 }));
    for (const s of [-1, 1]) {
      clear.put(P.CaseClear, box(s * 0.365 - 0.045, -0.014, 0.1, s * 0.365 + 0.045, 0.014, 0.34, 0.002), disc(0.07, s * 0.235 - 0.06, s * 0.235 + 0.06).alongX().move(0, -down, zg));
      clear.put(P.CarZinc, ...[0.14, 0.3].map((z) => disc(0.012, 0.014, 0.026, { segments: 6 }).alongY().move(s * 0.375, 0, z)));
    }
    still.put(P.MachinePaint, box(x - 0.2, bed, mz + 0.12, x + 0.2, y - down - 0.075, mz + 0.32, 0.004));

    // The worm's shaft, turned by the motor through the brake's drum: all of
    // it about x, from the middle of the worm.
    const worm = (this.worm = new Part(root)), r = G.WormRadius, frame = new Part(root).at(...this.wormAt);
    const thread = (from) => tube(Array.from({ length: 73 }, (_, k) => { const at = -0.1 + (0.2 * k) / 72, a = (2 * PI * at) / G.Lead + from; return [at, r * cos(a), r * sin(a)]; }), 0.0085, 8);
    worm.put(P.Bright, disc(0.026, -0.31, 1.4).alongX(), disc(0.036, -0.115, 0.115).alongX(), thread(0), thread(PI));
    worm.put(P.Bright, disc(0.15, 0.5, 0.6, { bore: 0.134, segments: 56 }).alongX()).put(P.Casting, disc(0.136, 0.54, 0.56, { segments: 48 }).alongX(), disc(0.055, 0.45, 0.64).alongX(), disc(0.085, 0.645, 0.665).alongX());
    worm.put(P.Tag, box(0.505, 0.1495, -0.012, 0.595, 0.1508, 0.012, 0.0003));
    this.dcMachine(frame, worm, 0.72, 0.2, 0.36, 0.18, P.MachinePaint);
    for (const at of [0.76, 1.0]) for (const s of [-1, 1]) still.put(P.MachinePaint, box(x + at, bed, mz + zg + s * 0.13 - 0.045, x + at + 0.09, this.wormAt[1] - 0.13, mz + zg + s * 0.13 + 0.045, 0.004));
    frame.put(P.GrayPaint, box(0.82, -0.05, 0.19, 0.98, 0.07, 0.25, 0.004));
    frame.put(P.Zinc, box(0.84, 0.09, 0.183, 0.92, 0.13, 0.1865, 0.0004));
    // The handwheel on its far end.
    const ring = Array.from({ length: 41 }, (_, k) => [1.37, 0.15 * cos((k * PI) / 20), 0.15 * sin((k * PI) / 20)]);
    worm.put(P.StopRed, tube(ring, 0.011, 10), ...[0, 1, 2].map((k) => plate(rect(-0.15, -0.008, 0.15, 0.008), 1.364, 1.376).turnZ((k * PI) / 3).alongX()), disc(0.035, 1.35, 1.4).alongX());
    worm.put(P.WhitePlastic, box(1.358, 0.135, -0.014, 1.3835, 0.1635, 0.014, 0.002));

    // The deflector sheave, hung from the beams.
    this.deflectorWheel = new Part(root).put(P.MachinePaint, ...this.grooved(d.r, 5)).put(P.Bright, disc(0.03, -0.215, 0.16)).put(P.Tag, box(0.86 * d.r, -0.01, 0.0605, d.r + 0.002, 0.01, 0.0622, 0.0003));
    for (const z of [mz - 0.206, mz + 0.134]) still.put(P.GrayPaint, box(d.x - 0.06, Math.min(d.y - 0.07, low), z - 0.012, d.x + 0.06, Math.max(d.y + 0.07, top - 0.02), z + 0.012, 0.002), disc(0.055, z - 0.025, z + 0.025).move(d.x, d.y));
  }

  // ---- The brake. ----

  // Two shoes on arms pinned at the bed, which springs on a rod across their
  // tops draw onto the drum, and a magnet between them spreads.
  buildBrake() {
    const { box, disc, plate, hull, coil } = Shapes, P = Hoistway.Paint, { PI } = Math, { root, bed } = this, [x, y, z] = this.wormAt;
    const pin = [bed + 0.045 - y, 0.155], still = new Part(root).at(x, y, z);
    this.arms = [-1, 1].map((s) => {
      // Drawn about its pin, y up and z outward, then set along x.
      const arm = new Part(root), side = (shape) => (s > 0 ? shape : shape.map(([a, b, c]) => [a, b, -c], ([a, b, c]) => [a, b, -c])), out = (o) => o.map(([a, b]) => [a - pin[0], b - pin[1]]);
      const flip = (shape) => { if (s < 0) for (let k = 0; k < shape.faces.length; k += 3) [shape.faces[k + 1], shape.faces[k + 2]] = [shape.faces[k + 2], shape.faces[k + 1]]; return side(shape); };
      const slab = (o, x0, x1) => flip(plate(out(o), x0, x1, { bevel: 0.001 }).alongX());
      arm.put(P.StopRed, slab(hull([[pin[0], pin[1], 0.02], [-0.02, 0.196, 0.018], [0.02, 0.196, 0.018]]), 0.535, 0.565), slab(hull([[0, 0.196, 0.02], [0.32, 0.17, 0.016]]), 0.535, 0.565));
      arm.put(P.GrayCast, slab(Look.sector(0.162, 0.182, PI / 2 - 0.62, PI / 2 + 0.62, 20), 0.505, 0.595));
      arm.put(P.Lining, slab(Look.sector(0.1515, 0.162, PI / 2 - 0.6, PI / 2 + 0.6, 20), 0.505, 0.595));
      still.put(P.Zinc, disc(0.011, 0.51, 0.59).alongX().move(0, pin[0], s * pin[1]));
      for (const at of [0.512, 0.574]) still.put(P.MachinePaint, box(at, bed - y, s * pin[1] - 0.03, at + 0.014, pin[0] + 0.02, s * pin[1] + 0.03, 0.002));
      const spring = new Part(root).put(P.Tag, coil(0.021, 0.0042, 1, 7)), nut = new Part(root).put(P.Zinc, disc(0.022, -0.006, 0.006, { segments: 6 }), disc(0.026, -0.009, -0.006));
      return { arm, s, spring, nut, at: [x, y + pin[0], z + s * pin[1]] };
    });
    this.rodAt = [x + 0.55, y + 0.3, z];
    still.put(P.Bright, disc(0.008, -0.33, 0.33).move(0.55, 0.3));
    // The magnet: its coil between two poles, plungers out to the arms, and a
    // lamp for when it is fed.
    still.put(P.CoilWrap, disc(0.05, -0.066, 0.066).move(0.55, 0.222)).put(P.BlackSteel, ...[-1, 1].map((s) => disc(0.056, s * 0.075 - 0.01, s * 0.075 + 0.01).move(0.55, 0.222)));
    still.put(P.MachinePaint, box(0.625, bed - y, -0.085, 0.64, 0.24, -0.06, 0.002), box(0.625, bed - y, 0.06, 0.64, 0.24, 0.085, 0.002), box(0.595, 0.21, -0.085, 0.64, 0.234, 0.085, 0.002));
    this.plungers = new Part(root).put(P.Bright, ...[-1, 1].map((s) => disc(0.012, Math.min(s * 0.08, s * 0.15), Math.max(s * 0.08, s * 0.15))));
    this.brakeLamp = Look.lamp([1, 0.45, 0.08]);
    still.put(this.brakeLamp, disc(0.009, 0, 0.006).alongY().move(0.55, 0.271, 0));
  }

  // ---- The governor. ----

  buildGovernor({ x, z, r }) {
    const { box, disc, lathe, plate, hull } = Shapes, P = Hoistway.Paint, { PI } = Math, { root, floor: F } = this, still = new Part(root), y = F + 0.4;
    this.governorAt = [x, y, z];
    still.put(P.MachinePaint, box(x - r + 0.03, F, z - 0.1, x + r - 0.03, F + 0.02, z + 0.07, 0.003), plate([[-0.12, F + 0.02 - y], [0.12, F + 0.02 - y], [0.045, 0.04], [-0.045, 0.04]], z - 0.062, z - 0.046, { bevel: 0.002 }).move(x, y), disc(0.05, z - 0.07, z - 0.02).move(x, y));
    const wheel = (this.governorWheel = new Part(root));
    wheel.put(P.Casting, lathe([[0.78 * r, -0.013], [r + 0.012, -0.013], [r + 0.012, -0.009], [r - 0.004, -0.003], [r - 0.004, 0.003], [r + 0.012, 0.009], [r + 0.012, 0.013], [0.78 * r, 0.013], [0.78 * r, -0.013]], 48, 0.3), disc(0.8 * r, -0.006, 0.004));
    wheel.put(P.Bright, disc(0.016, -0.03, 0.045)).put(P.Tag, box(0.8 * r, -0.006, 0.013, r + 0.01, 0.006, 0.0142, 0.0002));
    // Its flyweights, on pins on the wheel, held in by springs until it turns
    // fast enough to throw them out.
    this.weights = [0, 1].map((k) => {
      const at = k * PI, px = 0.62 * r * Math.cos(at), py = 0.62 * r * Math.sin(at), w = new Part(wheel);
      w.put(P.StopRed, plate(Look.sector(0.045, 0.105, at + 0.25, at + 2.5, 20).map(([a, b]) => [a - px, b - py]), 0.012, 0.034, { bevel: 0.002 }), plate(hull([[0, 0, 0.014], [0.09 * Math.cos(at + 0.4) - px, 0.09 * Math.sin(at + 0.4) - py, 0.016]]), 0.012, 0.03));
      wheel.put(P.Zinc, disc(0.007, 0.004, 0.04).move(px, py));
      return { part: w, px, py };
    });
    // The jaws, one fast beside the rope and one that drops to grip it, and
    // the switch over it.
    const jx = x - r, jy = F + 0.13;
    still.put(P.GrayCast, box(jx - 0.045, jy - 0.05, z - 0.046, jx - 0.0055, jy + 0.05, z + 0.02, 0.002), box(jx - 0.045, jy - 0.05, z - 0.06, jx + 0.09, jy - 0.02, z - 0.046, 0.002), box(jx - 0.045, F, z - 0.06, jx - 0.012, jy - 0.05, z + 0.02, 0.002));
    this.jaw = new Part(root).put(P.StopRed, box(-0.036, -0.1, -0.03, -0.0005, -0.02, 0.02, 0.003), plate(hull([[0, 0, 0.013], [-0.018, -0.06, 0.012]]), -0.026, 0.014));
    this.jawAt = [jx + 0.0415, jy + 0.06, z];
    still.put(P.Zinc, disc(0.008, z - 0.055, z + 0.024).move(this.jawAt[0], this.jawAt[1]));
    const sy = y + r + 0.045;
    still.put(P.Tag, box(x - 0.045, sy, z - 0.045, x + 0.045, sy + 0.06, z + 0.012, 0.003)).put(P.MachinePaint, box(x - 0.02, y + 0.03, z - 0.062, x + 0.02, sy + 0.05, z - 0.046, 0.002));
    this.governorLamp = Look.lamp([0.1, 0.8, 0.25]);
    still.put(this.governorLamp, disc(0.008, z + 0.012, z + 0.016, { segments: 16 }).move(x + 0.024, sy + 0.032));
    this.governorArm = new Part(root).put(P.Zinc, box(-0.004, -0.028, -0.004, 0.004, 0.002, 0.004, 0.001), disc(0.006, -0.006, 0.006).move(0, -0.026));
    this.governorArmAt = [x, sy, z - 0.01];
  }

  // ---- The motor-generator set. ----

  buildSet(x) {
    const { box, disc, lathe } = Shapes, P = Hoistway.Paint, { root, floor: F, mz } = this, y = F + 0.345, z = mz + 0.32, { PI } = Math;
    this.setMiddle = [x + 0.75, y, z];
    const still = new Part(root).at(x, y, z), turning = (this.setShaft = new Part(root)), down = F - y;
    this.setFrom = [x, y, z];
    // The motor on the building's supply, finned, and the generator and its
    // exciter on the same shaft.
    still.put(P.SetPaint, disc(0.175, 0.06, 0.46, { bevel: 0.004, segments: 48 }).alongX(), lathe([[0, 0], [0.11, 0], [0.165, 0.06], [0, 0.06], [0, 0]], 44).alongX(), lathe([[0, 0.46], [0.165, 0.46], [0.11, 0.51], [0, 0.51], [0, 0.46]], 44).alongX());
    for (let k = 0; k < 24; ++k) still.put(P.SetPaint, box(0.172, -0.003, 0.08, 0.19, 0.003, 0.44, 0.0008).turnZ((2 * PI * k) / 24).alongX());
    this.dcMachine(still, turning, 0.66, 0.195, 0.38, 0.17, P.SetPaint);
    this.dcMachine(still, turning, 1.255, 0.1, 0.12, 0.1, P.SetPaint);
    turning.put(P.Bright, disc(0.024, 0.02, 1.47).alongX()).put(P.Casting, disc(0.075, 0.545, 0.565).alongX(), disc(0.075, 0.57, 0.59).alongX(), disc(0.045, 0.52, 0.615).alongX()).put(P.Tag, box(0.546, 0.0745, -0.009, 0.589, 0.0762, 0.009, 0.0003));
    for (const [a, b, r] of [[0.1, 0.42, 0.15], [0.7, 1.02, 0.17], [1.28, 1.36, 0.085]]) for (const s of [-1, 1]) still.put(P.SetPaint, box(a, down + 0.1, s * 0.13 - 0.05, b, -0.5 * r, s * 0.13 + 0.05, 0.004));
    for (const s of [-1, 1]) still.put(P.PipePaint, box(-0.02, down + 0.03, s * 0.15 - 0.045, 1.5, down + 0.1, s * 0.15 + 0.045, 0.003));
    for (const at of [0.06, 0.74, 1.42]) for (const s of [-1, 1]) still.put(P.Rubber, box(at - 0.05, down, s * 0.15 - 0.05, at + 0.05, down + 0.03, s * 0.15 + 0.05, 0.003));
    still.put(P.GrayPaint, box(0.2, 0.17, -0.07, 0.36, 0.25, 0.07, 0.004), box(0.78, 0.185, -0.07, 0.94, 0.265, 0.07, 0.004));
    // Conduit to the controller.
    still.put(P.Zinc, Hoistway.pipe([[0.86, 0.22, -0.07], [0.86, 0.22, -0.3], [0.86, down + 0.03, -0.3], [0.86, down + 0.03, this.z1 + 0.12 - z], [0.86, 0.1, this.z1 + 0.12 - z]], 0.018, 0.05));
  }

  // ---- The controller. ----

  buildController(cx, controller, selector) {
    const { box, disc, plate, coil } = Shapes, P = Hoistway.Paint, { z1, floor: F, root } = this, still = new Part(root), { PI } = Math;
    const rows = controller.rows.length, half = 0.48, foot = F + 0.12, top = F + 1.084 + 0.137 * rows, face = z1 + 0.16, left = cx - half - 0.46, aside = cx - half - 0.22;
    this.cabinet = { cx, half, foot, top, face, left };
    // A panel standing on a frame of angle, open in front and behind: the
    // relays and contactors at the right of it, and at the left the meters,
    // the stepper or the screw drive, and the fuses.
    for (const x of [left - 0.012, cx + half + 0.012]) {
      still.put(P.BlackSteel, box(x - 0.02, F, face - 0.045, x + 0.02, top + 0.02, face - 0.005, 0.002), box(x - 0.03, F, z1 + 0.01, x + 0.03, F + 0.012, face + 0.06, 0.002));
      for (const y of [F + 0.7, F + 1.7]) still.put(P.BlackSteel, box(x - 0.015, y, z1, x + 0.015, y + 0.03, face - 0.02));
    }
    still.put(P.PanelWhite, box(left, F + 0.42, face - 0.022, cx + half, top, face, 0.002));
    const first = top - 0.13;
    const small = (i, j) => [cx + (i - 3.5) * 0.107, first - 0.137 * j], big = (i) => [cx - 0.34 + 0.225 * (i % 4), first - 0.137 * (rows - 1) - 0.165 - 0.175 * (i >> 2)];
    // The screw drive, as tall as it has floors, and its contactors under it.
    const { Inch } = Traction, screw = selector.key === 'screw', under = top - 0.232 - ScrewDrawing.tall(this.stops) * Inch;
    this.rack = new RelayRack(root, controller, face, small, big, screw ? (i) => [aside - 0.09 + 0.18 * i, under - 0.1] : null);
    for (let j = 0; j < rows; ++j) still.put(P.GrayPaint, box(cx - half + 0.03, first - 0.075 - 0.137 * j, face, cx + half - 0.03, first - 0.062 - 0.137 * j, face + 0.03, 0.001));

    if (screw) this.screwDrive = new ScrewDrawing(root, selector, [aside, under, face]);
    else if (selector.key === 'stepper') this.buildStepper(aside, top - 0.55);
    else this.buildTerminals(aside, top - 0.3);
    // Fuses, in their clips.
    for (let k = 0; k < 4; ++k) {
      const x = aside - 0.135 + 0.09 * k, y = screw ? under - 0.36 : top - 1.12;
      still.put(P.Phenolic, box(x - 0.026, y - 0.1, face, x + 0.026, y + 0.1, face + 0.012, 0.002)).put(P.CarrierIvory, disc(0.013, y - 0.05, y + 0.05).alongY().move(x, 0, face + 0.032));
      still.put(P.Copper, ...[-1, 1].flatMap((s) => [disc(0.0135, Math.min(s * 0.05, s * 0.068), Math.max(s * 0.05, s * 0.068)).alongY().move(x, y, face + 0.032), box(x - 0.016, y + s * 0.06 - 0.007, face + 0.012, x + 0.016, y + s * 0.06 + 0.007, face + 0.03, 0.001)]));
    }

    // Two meters over it, for the loop between the generator and the motor,
    // each reading either way from the middle.
    this.meters = [['VOLTS', aside - 0.1, 300, 'loopVolts', [100, 200, 300]], ['AMPS', aside + 0.1, 300, 'current', [100, 200, 300]]].map(([name, x, most, reads]) => {
      const y = top - 0.13, r = 0.088, angle = (v) => PI / 2 - (Math.max(-1.06, Math.min(1.06, v / most)) * 0.72 * PI) / 1;
      still.put(P.BlackSteel, disc(r, face, face + 0.032, { bore: r - 0.009 }).move(x, y), disc(r - 0.005, face, face + 0.012).move(x, y)).put(P.DialFace, disc(r - 0.009, face + 0.012, face + 0.016).move(x, y));
      for (let k = -12; k <= 12; ++k) still.put(P.DialInk, box(k % 4 ? 0.063 : 0.055, -0.0008, face + 0.016, 0.074, 0.0008, face + 0.0166, 0.0001).turnZ(angle((most * k) / 12)).move(x, y));
      still.put(P.DialInk, Look.letters(name, x, y - 0.035, 0.0105, face + 0.016, face + 0.0166));
      const needle = new Part(root).put(P.StopRed, plate([[-0.016, -0.002], [0.066, -0.0006], [0.066, 0.0006], [-0.016, 0.002]], face + 0.018, face + 0.0192, { bevel: 0.0002 }), disc(0.006, face + 0.016, face + 0.022));
      return { needle, at: [x, y], angle, reads, name };
    });
    this.metersAt = [aside, top - 0.13, face + 0.03];
    // The resistors the accelerating relays cut out of the generator's field,
    // and the motor's own under them.
    this.resistorsAt = [cx - 0.2, F + 0.29, face + 0.02];
    for (let k = 0; k < 13; ++k) {
      const x = left + 0.11 + 0.1 * k;
      still.put(P.CarrierIvory, disc(0.017, F + 0.16, F + 0.37).alongY().move(x, 0, face - 0.02)).put(P.ChainSteel, coil(0.0185, 0.0022, 0.18, 14, 12).alongY().move(x, F + 0.175, face - 0.02));
    }
    for (const y of [F + 0.13, F + 0.37]) still.put(P.BlackSteel, box(left, y, face - 0.045, cx + half, y + 0.022, face + 0.004, 0.001));
  }

  // The pie plate selector on the floor, its tape's wheel over the tape in the
  // hoistway, and its conduit to the controller.
  buildPie(selector, { x, z }) {
    const { Inch } = Traction, { floor: F, z1, cabinet: { left } } = this, { Wheel } = PieDrawing, at = x - Wheel.x * Inch, back = z - 7 * Inch;
    this.pie = new PieDrawing(this.root, selector, [at, F, z], 0);
    new Part(this.root).put(Hoistway.Paint.Zinc, Hoistway.pipe([[at + 6.6 * Inch, F + 0.32, back], [at + 0.28, F + 0.32, back], [at + 0.28, F + 0.32, z1 + 0.07], [left + 0.1, F + 0.32, z1 + 0.07], [left + 0.1, F + 0.62, z1 + 0.07]], 0.018, 0.05));
  }
  // Where its wires come in, in the stepper's place: two strips of terminals.
  buildTerminals(x, top) {
    const { box, disc } = Shapes, P = Hoistway.Paint, { face } = this.cabinet, still = new Part(this.root);
    for (const s of [-1, 1]) {
      const cx = x + 0.095 * s;
      still.put(P.Phenolic, box(cx - 0.03, top - 0.6, face, cx + 0.03, top, face + 0.02, 0.002)).put(P.WhitePlastic, box(cx - 0.007, top - 0.595, face + 0.02, cx + 0.007, top - 0.005, face + 0.021, 0.0003));
      for (let k = 0; k < 20; ++k) {
        const y = top - 0.025 - 0.029 * k, wire = [P.StopRed, P.Insulator, P.KeyBlue, P.WhitePlastic][(k * 7 + (s > 0 ? 2 : 0)) % 4];
        for (const e of [-1, 1]) {
          still.put(P.Brass, disc(0.0065, face + 0.02, face + 0.026, { segments: 12 }).move(cx + 0.019 * e, y));
          still.put(wire, box(Math.min(cx + 0.019 * e, cx + 0.052 * e), y - 0.0016, face + 0.021, Math.max(cx + 0.019 * e, cx + 0.052 * e), y + 0.0016, face + 0.0242, 0.0008));
        }
      }
      for (const e of [-1, 1]) still.put(P.Insulator, box(cx + 0.055 * e - 0.005, top - 0.61, face, cx + 0.055 * e + 0.005, top - 0.012, face + 0.012, 0.003));
    }
    this.terminalsAt = [x + 0.095, top - 0.1, face + 0.025];
  }

  // ---- What the one with a computer has instead. ----

  // The encoder on the motor shaft's far end, that tells the drive and the
  // computer how fast it turns.
  buildEncoder() {
    const { box, disc, tube } = Shapes, P = Hoistway.Paint, [x, y, z] = this.wormAt, still = new Part(this.root).at(x, y, z);
    still.put(P.BlackSteel, disc(0.034, 1.412, 1.475, { bevel: 0.003 }).alongX()).put(P.Bright, disc(0.036, 1.408, 1.414).alongX());
    still.put(P.Zinc, box(1.425, this.bed - 0.3 - y, -0.02, 1.435, -0.02, 0.02, 0.001), box(1.40, -0.03, -0.034, 1.44, -0.026, 0.034, 0.001));
    still.put(P.Insulator, tube([[1.46, -0.034, 0], [1.46, -0.12, 0.01], [1.5, this.floor + 0.02 - y, 0.03]], 0.005, 8));
    this.encoderAt = [x + 1.45, y + 0.03, z + 0.02];
  }

  // The transformer that feeds the drive its three phases, in a louvered case
  // on the floor.
  buildTransformer(x) {
    const { box, disc } = Shapes, P = Hoistway.Paint, { root, floor: F, mz, z1 } = this, z = mz + 0.25, still = new Part(root), w = 0.31, d = 0.23, y0 = F + 0.06, y1 = F + 0.82;
    this.setMiddle = [x, F + 0.42, z];
    still.put(P.CabinetGray, box(x - w, y0, z - d, x + w, y1, z + d, 0.006), box(x - w - 0.012, y1, z - d - 0.012, x + w + 0.012, y1 + 0.02, z + d + 0.012, 0.004));
    for (const s of [-1, 1]) for (const t of [-1, 1]) still.put(P.Rubber, box(x + s * (w - 0.05) - 0.03, F, z + t * (d - 0.05) - 0.03, x + s * (w - 0.05) + 0.03, y0, z + t * (d - 0.05) + 0.03, 0.004));
    for (const low of [y0 + 0.08, y1 - 0.26]) for (let k = 0; k < 6; ++k) still.put(P.BlackSteel, box(x - w + 0.07, low + 0.03 * k, z + d - 0.002, x + w - 0.07, low + 0.03 * k + 0.012, z + d + 0.001, 0.0005));
    still.put(P.Tag, box(x - 0.1, y0 + 0.31, z + d, x + 0.1, y0 + 0.41, z + d + 0.0015, 0.0005));
    still.put(P.DialInk, Displays.print('DRIVE TRANSFORMER', x, y0 + 0.385, 0.014, z + d + 0.002), Displays.print('27 KVA  THREE PHASE', x, y0 + 0.36, 0.0115, z + d + 0.002), Displays.print('480 V TO 230 V', x, y0 + 0.337, 0.0115, z + d + 0.002));
    for (const s of [-1, 1]) for (const y of [y0 + 0.03, y1 - 0.03]) still.put(P.Zinc, disc(0.007, z + d, z + d + 0.005, { segments: 12 }).move(x + s * (w - 0.025), y));
    // Conduit to the drive.
    const to = this.x1 - 0.62 - 0.48 - 0.36;
    still.put(P.Zinc, Hoistway.pipe([[x + w - 0.08, y1 + 0.01, z - 0.08], [x + w - 0.08, y1 + 0.14, z - 0.08], [x + w - 0.08, y1 + 0.14, z1 + 0.1], [to, y1 + 0.14, z1 + 0.1], [to, F + 1.2, z1 + 0.1]], 0.02, 0.05));
  }

  // The controller: the drive at the left, and at the right the computer's
  // boards over its few relays and contactors.
  buildComputer(cx, controller) {
    const { box, disc, coil } = Shapes, P = Hoistway.Paint, { z1, floor: F, root } = this, still = new Part(root);
    const half = 0.48, foot = F + 0.12, top = F + 2.18, face = z1 + 0.16, left = cx - half - 0.46, low = F + 1.14;
    this.cabinet = { cx, half, foot, top, face, left };
    for (const x of [left - 0.012, cx + half + 0.012]) {
      still.put(P.BlackSteel, box(x - 0.02, F, face - 0.045, x + 0.02, top + 0.02, face - 0.005, 0.002), box(x - 0.03, F, z1 + 0.01, x + 0.03, F + 0.012, face + 0.06, 0.002));
      for (const y of [F + 0.7, F + 1.7]) still.put(P.BlackSteel, box(x - 0.015, y, z1, x + 0.015, y + 0.03, face - 0.02));
    }
    still.put(P.PanelWhite, box(left, low, face - 0.022, cx + half, top, face, 0.002));
    this.drive = new DriveBox(root, face, left + 0.05, top - 0.06);
    this.boards = new ComputerBoards(root, controller, face, cx, top - 0.04);
    const first = top - 0.04 - ComputerBoards.High - 0.09, second = first - 0.2;
    this.rack = new RelayRack(root, controller, face, (i, j) => [cx + (i - 3.5) * 0.107, first - 0.137 * j], (i) => [cx - 0.34 + 0.18 * i, second]);
    for (const y of [first - 0.075, second - 0.13]) still.put(P.GrayPaint, box(cx - half + 0.03, y, face, cx + half - 0.03, y + 0.022, face + 0.035, 0.001));
    // The transformer for its boards, fuses, and terminals.
    still.put(P.BlackSteel, box(cx + 0.02, second - 0.065, face, cx + 0.16, second + 0.045, face + 0.08, 0.003)).put(P.CoilWrap, box(cx + 0.035, second - 0.038, face + 0.02, cx + 0.145, second + 0.02, face + 0.095, 0.008));
    for (let k = 0; k < 6; ++k) still.put(P.Phenolic, box(cx + 0.2 + 0.034 * k, second - 0.055, face, cx + 0.226 + 0.034 * k, second + 0.04, face + 0.02)).put(P.WhitePlastic, disc(0.0085, second - 0.035, second + 0.02, { segments: 16 }).alongY().move(cx + 0.213 + 0.034 * k, 0, face + 0.028));
    const strip = low + 0.06;
    still.put(P.Phenolic, box(cx - half + 0.04, strip - 0.016, face, cx + half - 0.04, strip + 0.016, face + 0.016));
    for (let k = 0; k < 44; ++k) {
      const x = cx - half + 0.055 + 0.0198 * k;
      still.put(P.Brass, disc(0.0045, face + 0.016, face + 0.02, { segments: 10 }).move(x, strip)).put([P.StopRed, P.Insulator, P.KeyBlue, P.WhitePlastic][(k * 7) % 4], box(x - 0.0013, low + 0.004, face + 0.006, x + 0.0013, strip - 0.012, face + 0.0086, 0.0005));
    }
    this.fusesAt = [cx + 0.3, second, face + 0.03];
    this.terminalsAt = [cx + 0.1, strip, face + 0.02];
    // The motor stops itself through these when the contactor lets go.
    this.resistorsAt = [left + 0.4, F + 0.29, face + 0.02];
    for (let k = 0; k < 6; ++k) {
      const x = left + 0.11 + 0.1 * k;
      still.put(P.CarrierIvory, disc(0.017, F + 0.16, F + 0.37).alongY().move(x, 0, face - 0.02)).put(P.ChainSteel, coil(0.0185, 0.0032, 0.18, 10, 12).alongY().move(x, F + 0.175, face - 0.02));
    }
    for (const y of [F + 0.13, F + 0.37]) still.put(P.BlackSteel, box(left, y, face - 0.045, cx + half, y + 0.022, face + 0.004, 0.001));
  }

  // ---- The stepper. ----

  // Where its wiper points for each floor, the first at the left and round to
  // the right from there.
  stepAngle(k) { return Math.PI * (0.5 + ((this.stops - 1) / 2 - k) / 6); }

  // The stepping switch that counts the floors: a wheel of twelve teeth, a
  // wiper on it that goes from one floor's contact to the next as it turns by
  // one, and a magnet at either side. Each has an armature that it pulls down,
  // and a pawl hooked over a tooth that takes the wheel round with it.
  buildStepper(x, y) {
    const { box, disc, plate, hull } = Shapes, P = Hoistway.Paint, { root } = this, { face } = this.cabinet, still = new Part(root), moving = this.rack.fine, { cos, sin, PI } = Math;
    this.stepperAt = [x, y, face];
    still.put(P.Phenolic, box(x - 0.205, y - 0.25, face, x + 0.205, y + 0.225, face + 0.014, 0.003));
    for (const s of [-1, 1]) for (const h of [-0.232, 0.205]) still.put(P.Zinc, disc(0.007, face + 0.014, face + 0.018, { segments: 12 }).move(x + 0.185 * s, y + h));
    // The floors' contacts, numbered, each with a lamp, round a common one.
    this.stepLamps = Array.from({ length: this.stops }, (_, k) => {
      const a = this.stepAngle(k), lamp = Look.lamp(Hoistway.ButtonOff), out = (r) => [x + r * cos(a), y + r * sin(a)];
      still.put(P.Copper, box(0.128, -0.012, face + 0.014, 0.154, 0.012, face + 0.026, 0.0015).turnZ(a).move(x, y));
      still.put(P.WhitePlastic, Look.letters(String(k + 1), ...out(0.174), 0.022, face + 0.014, face + 0.0148));
      still.put(lamp, disc(0.0065, face + 0.014, face + 0.019, { segments: 16 }).move(...out(0.2)));
      return lamp;
    });
    still.put(P.Brass, plate(Look.sector(0.094, 0.106, this.stepAngle(this.stops - 0.7), this.stepAngle(-0.3), 30), face + 0.014, face + 0.026, { bevel: 0.001 }).move(x, y));
    this.ratchet = new Part(moving);
    const teeth = Array.from({ length: 12 }, (_, k) => [[0.056, 3], [0.072, 6], [0.072, 24], [0.056, 27]].map(([r, d]) => { const a = ((30 * k + d) * PI) / 180; return [r * cos(a), r * sin(a)]; })).flat();
    this.ratchet.put(P.Zinc, plate(teeth, face + 0.028, face + 0.037, { bevel: 0.0008 })).put(P.Bright, disc(0.0085, face + 0.014, face + 0.054)).put(P.GrayCast, disc(0.024, face + 0.037, face + 0.046, { bevel: 0.001 }));
    const wiper = this.stepAngle(0);
    this.ratchet.put(P.Bronze, plate(hull([[0, 0, 0.011], [0.143, 0, 0.0065]]), face + 0.046, face + 0.0495, { bevel: 0.0006 }).turnZ(wiper)).put(P.Copper, box(0.134, -0.005, face + 0.026, 0.146, 0.005, face + 0.046, 0.001).turnZ(wiper), box(0.095, -0.005, face + 0.026, 0.105, 0.005, face + 0.046, 0.001).turnZ(wiper));
    // The magnets.
    this.magnets = [['SNU', 1], ['SND', -1]].map(([name, s]) => {
      const mx = x + 0.135 * s, across = (a, b, ...rest) => box(Math.min(s * a, s * b), rest[0], rest[1], Math.max(s * a, s * b), rest[2], rest[3], 0.001), glow = Look.lamp([1, 0.45, 0.1]);
      still.put(P.CoilWrap, disc(0.026, y - 0.17, y - 0.108, { segments: 32 }).alongY().move(mx, 0, face + 0.047)).put(P.Bright, disc(0.011, y - 0.175, y - 0.0955, { segments: 20 }).alongY().move(mx, 0, face + 0.047));
      still.put(P.Zinc, box(mx - 0.03, y - 0.178, face + 0.014, mx + 0.03, y - 0.172, face + 0.075, 0.001), box(mx + s * 0.046 - 0.006, y - 0.178, face + 0.014, mx + s * 0.046 + 0.006, y - 0.075, face + 0.03, 0.001));
      still.put(P.Tag, box(mx - 0.03, y - 0.23, face + 0.014, mx + 0.03, y - 0.206, face + 0.0152, 0.0004)).put(P.DialInk, Look.letters(name, mx - 0.006, y - 0.218, 0.0125, face + 0.0152, face + 0.0159));
      still.put(glow, disc(0.0042, face + 0.0152, face + 0.0185, { segments: 12 }).move(mx + 0.023, y - 0.218));
      const pivot = [x + 0.185 * s, y - 0.083, 0], armature = new Part(moving).put(P.BlackSteel, across(0.004, -0.106, -0.004, face + 0.036, 0.004, face + 0.062)).put(P.Bright, disc(0.006, face + 0.022, face + 0.064, { segments: 16 }));
      const pawl = new Part(armature).put(P.Bright, plate(hull([[0, 0, 0.0055], [0, 0.098, 0.0042]]), face + 0.0275, face + 0.0355, { bevel: 0.0006 }), plate(hull([[0, 0.099, 0.0035], [-0.0125 * s, 0.0965, 0.0016]]), face + 0.0275, face + 0.0355, { bevel: 0.0004 }));
      pawl.at(-0.106 * s, 0);
      const block = new Part(moving).put(P.StopRed, box(-0.02, -0.004, face + 0.05, 0.02, 0.003, face + 0.08, 0.001));
      block.at(mx, y - 0.071);
      return { name, s, pivot, armature, pawl, block, glow };
    });
  }
  poseStepper({ stepper, controller, contacts: c }) {
    const [x, y] = this.stepperAt;
    this.ratchet.at(x, y, 0, (-Math.PI / 6) * stepper.turn);
    this.stepLamps.forEach((lamp, k) => Hoistway.light(lamp, c[`${k + 1}F`]));
    for (const { name, s, pivot, armature, pawl, block, glow } of this.magnets) {
      // Down as it pulls in; the pawl swings clear of the teeth on its way
      // back up.
      const r = controller.by[name], turn = s * (r.travel - 0.5) * 0.34;
      armature.at(...pivot, turn);
      pawl.at(-0.106 * s, 0, 0, -turn - (r.in ? 0 : 0.11 * s * Math.min(1, 4 * r.travel)));
      block.visible = !!r.forced;
      glow.glow = r.fed ? 1 : 0;
    }
  }

  // ---- As the elevator has it. ----

  pose(lift, eye, { walls = true } = {}) {
    const { works: y, controller, settings } = lift, { turnX } = Hoistway, { deflector: d, floor: F } = this;
    this.wall.visible = walls && eye[2] > this.z1;
    this.side.visible = walls && eye[0] > this.x0;
    this.sheave.at(...this.sheaveAt, y.sheaveTurn);
    turnX(this.worm, ...this.wormAt, -y.wormTurn);
    this.deflectorWheel.at(d.x, d.y, this.mz, y.rope / d.r);

    const off = 0.028 * y.shoes, [rx, ry, rz] = this.rodAt;
    for (const { arm, s: side, spring, nut, at } of this.arms) {
      turnX(arm, ...at, side * off);
      // The springs, between the arms' tops and the nuts that set them.
      const from = 0.19 + 0.55 * off, to = 0.312 - 0.03 * (y.adjusted.spring - 1);
      spring.local = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, side * (to - from), 0, rx, ry, rz + side * from, 1];
      nut.at(rx, ry, rz + side * (to + 0.008));
    }
    this.plungers.at(rx, this.wormAt[1] + 0.222, rz);
    this.brakeLamp.glow = y.brakeCurrent;

    const g = this.governorAt, out = Math.min(1.25, (y.v / Traction.TripSpeed) ** 2);
    this.governorWheel.at(...g, -y.governorTurn);
    for (const { part, px, py } of this.weights) part.at(px, py, 0, -0.42 * out);
    this.jaw.at(...this.jawAt, y.jaws ? 0 : 0.75);
    this.governorArm.at(...this.governorArmAt, y.governorOpen ? 0.9 : 0);
    this.governorLamp.color = y.governorOpen ? [0.9, 0.08, 0.05] : [0.1, 0.8, 0.25];
    this.governorLamp.glow = 0.8;

    if (this.boards) {
      this.boards.pose(lift, eye);
      this.drive.pose(lift, eye);
    } else {
      if (this.stepperAt) this.poseStepper(lift);
      if (this.pie) this.pie.pose(lift.selector, controller.live, eye);
      if (this.screwDrive) this.screwDrive.pose(lift.selector, controller.live, eye, y.time);
      turnX(this.setShaft, ...this.setFrom, -y.setTurn);
      for (const m of this.meters) m.needle.at(m.at[0], m.at[1], 0, m.angle(y[m.reads]));
    }
    const { cx, face } = this.cabinet;
    this.rack.pose(controller, eye, [cx, F + 1.2, face]);
    this.disconnect.set(settings.power);
  }

  // ---- Names, and the places to look from. ----

  get machineAt() { const [x, y, z] = this.wormAt; return [x + 0.9, y + 0.2, z]; }
  get controllerAt() { const { cx, top, face } = this.cabinet; return [cx, top, face]; }
  get setAt() { const [x, y, z] = this.setMiddle; return [x + 0.1, y + 0.19, z]; }

  labels(lift) {
    const out = [], add = (text, at, tone) => out.push({ text, at, tone }), [x, y, z] = this.sheaveAt, [gx, gy, gz] = this.governorAt;
    add('driving sheave', [x - 0.2, y + 0.32, z + 0.06]);
    add('deflector sheave', [this.deflector.x, this.deflector.y + 0.1, z + 0.06]);
    add('worm gear', [x + 0.1, y + 0.2, z + 0.34]);
    add('brake', [this.rodAt[0], this.rodAt[1], z + 0.35]);
    add('hoist motor, 25 hp', this.machineAt);
    add(lift.works.governorOpen ? 'governor: tripped' : 'governor', [gx, gy + 0.1, gz + 0.02], lift.works.governorOpen ? 'open' : undefined);
    if (this.boards) {
      add(lift.drive.fault ? `SCR drive: ${lift.drive.fault.toLowerCase()}` : 'SCR drive', this.drive.at, lift.drive.fault ? 'open' : undefined);
      add('drive’s transformer', this.setMiddle);
      add('encoder', this.encoderAt);
    } else {
      add(...this.selectorAt);
      add('motor-generator set', this.setAt);
    }
    add('controller', this.controllerAt);
    add(lift.settings.power ? 'disconnect: on' : 'disconnect: off', this.disconnect.at, lift.settings.power ? undefined : 'open');
    return out;
  }
  machineLabels(lift) {
    const y = lift.works, out = [], add = (text, at, tone) => out.push({ text, at, tone }), [x, sy, z] = this.sheaveAt, [, wy, wz] = this.wormAt;
    add(y.sliding ? 'driving sheave: ropes slipping' : 'driving sheave', [x - 0.24, sy + 0.24, z + 0.06], y.sliding ? 'open' : undefined);
    if (!y.settings.ropes) add('hoist ropes', [x + Traction.SheaveRadius, sy - 0.3, z + 0.04]);
    add('deflector sheave', [this.deflector.x, this.deflector.y + 0.1, z + 0.06]);
    add('worm gear, 49 teeth', [x + 0.12, sy + 0.2, wz + 0.04]);
    add('worm, two threads', [x - 0.05, wy, wz + 0.05]);
    add(y.shoes > 0.7 ? 'brake: lifted' : 'brake: set', [x + 0.55, wy + 0.02, wz + 0.19], y.shoes > 0.7 ? 'made' : undefined);
    add('brake drum', [x + 0.52, wy + 0.149, wz + 0.02]);
    add('brake spring', [x + 0.55, wy + 0.3, wz + 0.25]);
    add(y.settings.brakeCoil ? 'brake magnet: coil open' : 'brake magnet', [x + 0.55, wy + 0.27, wz], y.settings.brakeCoil ? 'open' : undefined);
    add('DC hoist motor', [x + 0.88, wy + 0.2, wz]);
    add('commutator', [x + 1.17, wy + 0.03, wz + 0.1]);
    add('handwheel', [x + 1.37, wy + 0.12, wz + 0.09]);
    if (this.encoderAt) add(lift.settings.encoder ? 'encoder: not read' : 'encoder', this.encoderAt, lift.settings.encoder ? 'open' : undefined);
    return out;
  }
  governorLabels(lift) {
    const y = lift.works, [x, gy, z] = this.governorAt, r = Traction.GovernorRadius;
    return [
      { text: 'governor sheave', at: [x + 0.12, gy + 0.12, z + 0.013] }, { text: 'flyweight', at: [x, gy + 0.075, z + 0.034] },
      { text: y.jaws ? 'jaws: on the rope' : 'jaws', at: [this.jawAt[0], this.jawAt[1] - 0.05, z + 0.02], tone: y.jaws ? 'open' : undefined },
      { text: y.governorOpen ? 'overspeed switch: open' : 'overspeed switch', at: [this.governorArmAt[0], this.governorArmAt[1] + 0.03, z + 0.012], tone: y.governorOpen ? 'open' : 'made' },
      { text: 'governor rope', at: [x + r, gy - 0.25, z] },
    ];
  }
  stepperLabels(lift) {
    const [x, y, z] = this.stepperAt, c = lift.contacts, worn = lift.works.settings.pawl, there = (k, r) => [x + r * Math.cos(this.stepAngle(k)), y + r * Math.sin(this.stepAngle(k)), z];
    return [
      ...this.stepLamps.map((_, k) => ({ text: `${Elevator.Names[k]} floor’s contact`, at: there(k, 0.16), tone: c[`${k + 1}F`] ? 'made' : undefined })),
      { text: 'wiper, at the floor counted', at: there(lift.stepper.turn, 0.09) },
      { text: 'ratchet wheel, a tooth to a floor', at: [x, y - 0.05, z + 0.02] },
      { text: worn ? 'pawl: worn' : 'pawl', at: [x + 0.08, y + 0.01, z + 0.02], tone: worn ? 'open' : undefined },
      { text: 'up notching magnet', at: [x + 0.135, y - 0.13, z + 0.05], tone: c.SNU ? 'made' : undefined },
      { text: 'down notching magnet', at: [x - 0.135, y - 0.13, z + 0.05], tone: c.SND ? 'made' : undefined },
    ];
  }
  // How high the ring or the carriage is, for the view to go with.
  get selectorLevel() { return ((this.pie || this.screwDrive)?.level || 0) * Traction.Inch; }
  // What the selector is called, and a place on it.
  get selectorAt() {
    const { stepperAt, pie, screwDrive: s } = this;
    return stepperAt ? ['floor stepper', stepperAt] : pie ? ['pie plate selector', pie.beyond(5, pie.top + 1, 5.6)] : ['screw drive selector', s.beyond(1.2, s.tall - 3, 1.4)];
  }
  setLabels() {
    if (this.boards) return [{ text: 'drive’s transformer', at: this.setMiddle }];
    const [x, y, z] = this.setFrom;
    return [{ text: 'AC motor, 30 hp', at: [x + 0.2, y + 0.18, z + 0.03] }, { text: 'coupling', at: [x + 0.567, y + 0.06, z + 0.04] }, { text: 'DC generator', at: [x + 0.8, y + 0.19, z + 0.03] }, { text: 'generator’s commutator', at: [x + 1.13, y, z + 0.11] }, { text: 'exciter', at: [x + 1.31, y + 0.09, z + 0.04] }];
  }
  controllerLabels(lift) {
    const at = (name) => this.rack.at(name);
    if (this.boards) return [
      ...this.drive.labels(lift), ...this.boards.labels(lift), { text: 'safety string relay', at: at('SFC') }, { text: 'drive on relay', at: at('DON') }, { text: 'motor contactor', at: at('MC') }, { text: 'brake contactor', at: at('BK') },
      { text: 'fuses', at: this.fusesAt }, { text: 'terminals', at: this.terminalsAt }, { text: 'braking resistors', at: this.resistorsAt },
    ];
    return [{ text: 'loop voltage and current', at: this.metersAt }, { text: 'set’s line contactor', at: at('MG') }, { text: 'up and down contactors', at: at('U') }, { text: 'loop contactor', at: at('P') }, { text: 'brake contactor', at: at('BK') },
            { text: 'safety string relay', at: at('SAF') }, { text: 'accelerating relays', at: at('2A') }, { text: 'car calls', at: at('2C') }, { text: 'hall calls', at: at('2U') }, { text: 'field resistors', at: this.resistorsAt },
            ...(this.pie ? [{ text: 'selector’s terminals', at: this.terminalsAt }, { text: 'ring and slowdown relays', at: at('RM') }] : [{ text: this.selectorAt[0], at: this.selectorAt[1] }, { text: 'notching relays', at: at('NX') }]), ...(this.screwDrive ? [{ text: 'screw’s motor contactors', at: at('SND') }] : [])];
  }

  // Whichever of them go with what is looked at, from so near.
  labelsAt(lift, [x, h, z], distance, eye) {
    if (distance > 6) return this.labels(lift);
    const { floor: F, pie, screwDrive } = this, [sx, sy] = this.stepperAt || [0, 0], from = pie ? pie.stands : screwDrive ? screwDrive.stands : null;
    if (pie && distance < 3.2 && Math.hypot(x - from[0], z - from[2]) < 0.45) return pie.labels(lift, [x, h, z], distance, eye);
    if (screwDrive && distance < 1.9 && Math.abs(x - from[0]) < 0.24 && h > from[1] - 0.06) return screwDrive.labels(lift, distance);
    if (distance < 1.8 && Math.abs(x - sx) < 0.25 && Math.abs(h - sy) < 0.3) return this.stepperLabels(lift);
    if (distance < 4.8 && x > this.cabinet.left - 0.1 && h > F + 0.75) return this.controllerLabels(lift);
    if (distance < 3.6 && x > (this.setFrom || [this.setMiddle[0] - 0.4])[0] - 0.05) return this.setLabels(lift);
    if (distance < 3.6 && Math.abs(x - this.governorAt[0]) < 0.3) return this.governorLabels(lift);
    return distance < 3.6 ? this.machineLabels(lift) : this.labels(lift);
  }

  places() {
    const { floor: F, cabinet: c, setMiddle: m, stepperAt: s, governorAt: g, boards, drive, pie, screwDrive } = this, [x, y, z] = this.wormAt;
    return {
      room: { at: [(this.x0 + this.x1) / 2, F + 0.95, this.mz], wide: (this.x1 - this.x0) / 2 + 0.1, high: 1.35, turn: 0.32, rise: 0.2 },
      machine: { at: [x + 0.32, y + 0.2, z], wide: 1.05, high: 0.72, turn: 0.4, rise: 0.16 },
      brake: { at: [x + 0.55, y + 0.08, z], wide: 0.42, high: 0.33, turn: 0.85, rise: 0.2 },
      governor: { at: [g[0], g[1] - 0.04, g[2]], wide: 0.42, high: 0.36, turn: 0.2, rise: 0.12 },
      ...(boards ? {
        boards: { at: [boards.middle[0], boards.middle[1], c.face], wide: 0.52, high: 0.25, turn: 0, rise: 0 },
        drive: { at: [drive.middle[0], drive.middle[1], drive.middle[2]], wide: 0.28, high: 0.44, turn: 0.14, rise: 0.06 },
      } : s ? { stepper: { at: [s[0], s[1], s[2]], wide: 0.25, high: 0.26, turn: 0.16, rise: 0.06 } } : (pie || screwDrive).places()),
      controller: { at: [(c.left + c.cx + c.half) / 2, (c.top + F + 0.46) / 2, c.face], wide: 0.78, high: (c.top - F - 0.34) / 2, turn: 0.1, rise: 0.05 },
      ...(boards ? {} : { set: { at: [m[0], m[1], m[2]], wide: 0.95, high: 0.45, turn: 0.35, rise: 0.22 } }),
    };
  }
}
