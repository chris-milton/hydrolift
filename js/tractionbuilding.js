'use strict';

// The traction elevator's building: a tall hoistway with the counterweight on
// rails of its own at the left of it, ropes up to the machine room on top, the
// governor's rope at the right, before each landing the vanes that notch the
// selector and slow the car, or the tape that turns the pie plate one instead,
// and in the pit an oil buffer under the car and another under the
// counterweight.
class TractionBuilding extends Hoistway {
  static Pit = -1.45;
  // From the top landing to under the machine room's floor.
  static Headroom = 4.03;
  // Above the car's floor, where its ropes are made fast; and the
  // counterweight's height.
  static Hitch = Cab.Height + 0.034 + 0.5;
  static CounterHeight = 2.6;

  // For this elevator: its machinery, its controller, and either its selector or
  // the tape its computer reads.
  constructor(kind, { works, controller, selector, tape = null } = new TractionLift(kind.key)) {
    super(kind, { works, marks: TractionLift.Marks, pit: TractionBuilding.Pit, top: works.top + TractionBuilding.Headroom, ground: TractionBuilding.Pit - 1.1, clear: [0.64, 0.34], cam: [-0.3, 2.25], controller, tape, floorSelector: tape ? null : selector });
  }

  // The machine room's floor, and how high the counterweight hangs with the car
  // at the first floor.
  get roomFloor() { return this.top + 0.2; }
  get counterFoot() { return this.works.top - Traction.Bolster; }

  terminalSwitches() {
    // The slowdown switches go where the car's speed needs them.
    const { Limit, FinalLimit } = this.marks, { top } = this.works, names = this.tape ? [] : ['first', 'second', 'third'];
    return [
      ...(this.tape ? [['upTerminal', top - 0.5, 'up terminal slowdown, UT'], ['upEmergency', top - 0.3, 'up emergency slowdown, UTS'], ['downTerminal', 0.5, 'down terminal slowdown, DT'], ['downEmergency', 0.3, 'down emergency slowdown, DTS']] : []),
      ...names.map((name, k) => [`up${k}`, top - 0.5, `up slowdown, ${name}`]), ['upLimit', top + Limit, 'up limit', 0.018], ['topFinal', top + FinalLimit, 'top final limit', -0.018],
      ...names.map((name, k) => [`down${k}`, 0.5, `down slowdown, ${name}`]), ['downLimit', -Limit, 'down limit', 0.018], ['bottomFinal', -FinalLimit, 'bottom final limit', -0.018],
    ];
  }
  madeIn(i, name) {
    const [, way, k] = name.match(/^(up|down)(\d)$/) || [];
    return way ? i[`${way}Slow`][k] : i[name];
  }

  build(behind) {
    const { cab, rails, back } = this, [mx, mz] = this.middle;
    // Where the lines run beside the car: each down one side of its sheave and
    // up the other.
    this.counterX = rails[0] - 0.39;
    this.governor = { x: cab.x1 + 0.1 + Traction.GovernorRadius, z: mz + 0.46, r: Traction.GovernorRadius };
    this.buildCounterweight();
    this.buildHitch(mx, mz);
    this.buildSafeties(mz);
    this.vanes = [];
    if (this.floorSelector?.vane) this.buildVanes(mz);
    else if (this.floorSelector) this.selectorTape = { x: cab.x1 + 0.15, z: mz - 0.35, r: Traction.Inch * PieDrawing.Wheel.r };
    this.buildPit(mx, mz);
    this.room = new TractionRoom(this, behind);
    this.buildLines();
    if (this.selectorTape) this.buildSelectorTape();
    const low = this.ground, high = this.roomFloor + 2.75, { x0, x1 } = this.room;
    this.frame = { middle: [(x0 + x1) / 2, (high + low) / 2], wide: (x1 - x0) / 2 + 0.8, high: (high - low) / 2 + 0.7 };
    this.limits = [[x0 - 0.3, x1 + 0.3], [low, high + 0.4], [-2.5, back + 0.3]];
  }

  // The car's rail beside the counterweight hangs on a channel that goes round
  // in front of it, as the counterweight's own rails do.
  bracket(still, k, wall, foot, y) {
    if (k) { super.bracket(still, k, wall, foot, y); return; }
    const { box } = Shapes, zr = this.middle[1], x = foot - 0.145, P = Hoistway.Paint;
    still.put(P.GrayPaint, box(x - 0.01, y, zr - 0.82, x, y + 0.09, zr + 0.82, 0.001), ...[-0.82, 0.81].map((dz) => box(wall, y, zr + dz, x, y + 0.09, zr + dz + 0.01, 0.001)), ...[-0.09, 0.08].map((dz) => box(x, y, zr + dz, foot, y + 0.09, zr + dz + 0.01, 0.001)));
  }

  // ---- The counterweight. ----

  buildCounterweight() {
    const { box, disc } = Shapes, P = Hoistway.Paint, still = new Part(this.root), { counterX: x, pit, top } = this, zr = this.middle[1];
    // Its rails, blades toward it.
    for (const s of [-1, 1]) {
      const b = (a, c, w) => box(x - w, pit, Math.min(zr + s * a, zr + s * c), x + w, top - 0.02, Math.max(zr + s * a, zr + s * c), 0.001);
      still.put(P.RailSteel, b(0.66, 0.67, 0.035), b(0.62, 0.66, 0.006));
      for (let y = pit + 0.5; y < top; y += 1.45) still.put(P.GrayPaint, box(this.left, y, zr + s * 0.67 - 0.005, x + 0.05, y + 0.09, zr + s * 0.67 + 0.005, 0.001), box(this.left, y, zr + s * 0.67 - 0.005, this.left + 0.01, y + 0.09, zr + s * 0.82, 0.001));
    }
    // Its frame, the cast-iron weights in it, its shoes, and what meets the
    // buffer.
    const H = TractionBuilding.CounterHeight, w = (this.counterweight = new Part(this.root));
    for (const s of [-1, 1]) {
      const z = zr + s * 0.555;
      w.put(P.CounterFrame, box(x - 0.08, 0, z - 0.03, x + 0.08, H, z + 0.03, 0.002));
      for (const y of [0.09, H - 0.09]) w.put(P.Casting, box(x - 0.045, y - 0.06, Math.min(z, z + s * 0.09), x + 0.045, y + 0.06, Math.max(z, z + s * 0.09), 0.003));
    }
    for (const [y0, y1] of [[0, 0.14], [H - 0.17, H]]) for (const s of [-1, 1]) w.put(P.CounterFrame, box(x + s * 0.08 - (s > 0 ? 0.012 : 0), y0, zr - 0.55, x + s * 0.08 + (s > 0 ? 0 : 0.012), y1, zr + 0.55, 0.002));
    w.put(P.CounterFrame, box(x - 0.068, 0, zr - 0.53, x + 0.068, 0.02, zr + 0.53), box(x - 0.09, -0.03, zr - 0.12, x + 0.09, 0, zr + 0.12, 0.002));
    for (let k = 0; k < 15; ++k) w.put(P.Weight, box(x - 0.074, 0.15 + 0.118 * k, zr - 0.52, x + 0.074, 0.15 + 0.118 * k + 0.115, zr + 0.52, 0.005));
    for (const s of [-1, 1]) w.put(P.Zinc, disc(0.012, 0, 0.32).alongY().move(x, 1.93, zr + s * 0.3), disc(0.024, 1.93, 1.95, { segments: 6 }).alongY().move(x, 0, zr + s * 0.3));
    this.shackles(w, x, H, zr);
  }

  // The ropes' ends: a socket on each, its rod through the plate, and a spring
  // under that.
  shackles(part, x, y, z) {
    const { box, lathe, coil } = Shapes, P = Hoistway.Paint, { upright } = Hoistway;
    part.put(P.GrayPaint, box(x - 0.09, y, z - 0.12, x + 0.09, y + 0.022, z + 0.12, 0.002));
    this.ropeLanes.forEach((dz, k) => {
      const dx = (k % 2 ? 1 : -1) * 0.034;
      part.put(P.Zinc, upright(0.0075, y - 0.13, y + 0.06, x + dx, z + dz, { segments: 12 }), upright(0.013, y - 0.135, y - 0.12, x + dx, z + dz, { segments: 6 }));
      part.put(P.Casting, lathe([[0, 0], [0.013, 0], [0.013, 0.012], [0.0165, 0.05], [0.009, 0.075], [0, 0.075]], 18).alongY().move(x + dx, y + 0.055, z + dz));
      part.put(P.Bright, coil(0.0135, 0.0035, 0.095, 5, 10).alongY().move(x + dx, y - 0.115, z + dz));
    });
  }
  get ropeLanes() { return Array.from({ length: Traction.Ropes }, (_, k) => (k - (Traction.Ropes - 1) / 2) * 0.0205); }

  buildHitch(mx, mz) {
    this.shackles(this.car, mx, TractionBuilding.Hitch - 0.13, mz);
  }

  // ---- The safeties. ----

  // Under each side of the car a pair of wedges in a clamp, one to either side
  // of the rail's blade, drawn up by a shaft that the governor's rope turns.
  buildSafeties(mz) {
    const { box, disc } = Shapes, P = Hoistway.Paint, { car, rails, cab, governor: g } = this;
    this.wedges = [];
    rails.forEach((rail, k) => {
      const way = k ? -1 : 1, x0 = Math.min(rail - 0.02 * way, rail + 0.16 * way), x1 = Math.max(rail - 0.02 * way, rail + 0.16 * way), foot = -0.44, head = -0.27;
      for (const s of [-1, 1]) {
        const z = (a, b) => [Math.min(mz + s * a, mz + s * b), Math.max(mz + s * a, mz + s * b)], [z0, z1] = z(0.05, 0.085);
        car.put(P.SafetyPaint, box(x0, foot, z0, x1, head, z1, 0.004));
        const wedge = new Part(car).put(P.Brass, box(Math.min(rail - 0.018 * way, rail + 0.05 * way), -0.06, Math.min(s * 0.0095, s * 0.034), Math.max(rail - 0.018 * way, rail + 0.05 * way), 0.06, Math.max(s * 0.0095, s * 0.034), 0.002));
        this.wedges.push({ part: wedge, s });
      }
      car.put(P.SafetyPaint, box(k ? rail - 0.16 : rail + 0.075, foot, mz - 0.085, k ? rail - 0.075 : rail + 0.16, head, mz + 0.085, 0.004));
    });
    // The shaft between them, and the arm on it out to the governor's rope.
    car.put(P.Zinc, disc(0.012, cab.x0 - 0.02, cab.x1 + 0.07).alongX().move(0, -0.3, g.z - 0.05));
    for (const x of [cab.x0 + 0.25, cab.x1 - 0.25]) car.put(P.GrayPaint, box(x - 0.02, -0.33, g.z - 0.075, x + 0.02, -0.16, g.z - 0.025, 0.002));
    this.arm = new Part(car);
    this.arm.put(P.Zinc, box(-0.18, -0.012, -0.006, 0.0, 0.012, 0.006, 0.002), disc(0.018, -0.012, 0.012).move(-0.18, 0));
    this.armAt = [g.x - g.r, -0.3, g.z];
    // The carrier that lets the rope go, and the switch the shaft throws.
    this.carrier = new Part(car).put(P.StopRed, box(g.x - g.r - 0.014, -0.02, g.z - 0.014, g.x - g.r + 0.014, 0.02, g.z + 0.014, 0.003));
    this.plankAt = [cab.x1 - 0.12, -0.3, g.z];
    car.put(P.Tag, box(cab.x1 - 0.16, -0.335, g.z - 0.02, cab.x1 - 0.08, -0.265, g.z + 0.02, 0.003));
    car.put(this.lamp('plank', [0.1, 0.8, 0.25]), disc(0.007, g.z + 0.019, g.z + 0.023, { segments: 14 }).move(cab.x1 - 0.12, -0.28));
  }

  // ---- The vanes that count the floors. ----

  // Another set of switches on the car, beside the leveling ones, for four
  // more lanes of vanes: a notching vane before each landing that the car can
  // come to from below, and one before each from above, and after each of those
  // a slowdown vane. How far off they are is up to the adjuster.
  buildVanes(mz) {
    const { box } = Shapes, P = Hoistway.Paint, x = this.rails[0], y = 2.0, { floors } = this;
    this.notching = { x: x + 0.075, y, lanes: { notchUp: mz + 0.31, notchDown: mz + 0.35, slowUp: mz + 0.39, slowDown: mz + 0.43 } };
    this.car.put(P.GrayPaint, box(x + 0.07, y - 0.07, mz + 0.285, x + 0.11, y + 0.07, mz + 0.455, 0.003));
    this.vanes = Object.entries(this.notching.lanes).map(([name, lane]) => {
      this.car.put(P.GrayPaint, box(x + 0.01, y - 0.018, lane - 0.018, x + 0.075, y + 0.018, lane - 0.014), box(x + 0.01, y - 0.018, lane - 0.0075, x + 0.075, y + 0.018, lane - 0.0035));
      this.car.put(this.lamp(`vane-${name}`, [1, 0.4, 0.1]), box(x + 0.108, y - 0.012, lane - 0.012, x + 0.114, y + 0.012, lane + 0.004, 0.001));
      const way = name.endsWith('Up') ? 1 : -1, slow = name.startsWith('slow'), to = floors.filter((_, k) => k !== (way > 0 ? 0 : floors.length - 1));
      // Its strips, a unit long to be stretched, and an arm at each end of
      // them from the rail.
      const strips = to.map((floor) => ({ floor, part: new Part(this.root).put(slow ? P.SlowPaint : P.VanePaint, box(x - 0.045, 0, lane - 0.012, x + 0.045, 1, lane - 0.0095, 0)) }));
      const arms = [0, 1].map(() => new Part(this.root).put(P.Zinc, ...to.flatMap((floor) => [box(x - 0.05, floor - 0.013, mz + 0.05, x - 0.045, floor + 0.013, lane + 0.002, 0.0006), box(x - 0.052, floor - 0.013, mz + 0.045, x - 0.02, floor + 0.013, mz + 0.05, 0.0006)])));
      return { name, lane, way, slow, strips, arms };
    });
  }
  // The places above or below a landing where a lane's vanes start and end,
  // nearest the ground first.
  vaneAt({ way, slow }, lift) {
    const at = TractionLift.vanes(lift.works.slowdown, lift.selector.vane)[slow ? 'slow' : 'notch'].map((off) => this.notching.y - way * off);
    return at.sort((a, b) => a - b);
  }

  // ---- The pit. ----

  buildPit(mx, mz) {
    const { box, disc, lathe } = Shapes, P = Hoistway.Paint, { upright } = Hoistway, { pit, governor: g } = this, still = new Part(this.root);
    const top = (this.bufferTop = -Traction.Bolster - Traction.Runby), stroke = Traction.BufferStroke;
    // An oil buffer: its casing, with a filler and a gauge rod, and the plunger
    // with its spring.
    const buffer = (x) => {
      const head = top - stroke - 0.07;
      still.put(P.GrayPaint, box(x - 0.14, pit, mz - 0.14, x + 0.14, pit + 0.02, mz + 0.14, 0.003), upright(0.07, pit + 0.02, head, x, mz, { segments: 40, bevel: 0.004 }), upright(0.082, head - 0.03, head, x, mz, { segments: 40, bevel: 0.004 }));
      for (const a of [0.8, 2.4, 3.9, 5.5]) still.put(P.Zinc, upright(0.011, pit + 0.02, pit + 0.035, x + 0.15 * Math.cos(a) * 0.8, mz + 0.15 * Math.sin(a) * 0.8, { segments: 6 }));
      still.put(P.Brass, disc(0.012, 0.06, 0.1).move(x, head - 0.12, mz));
      const plunger = new Part(this.root).put(P.Bright, upright(0.043, -stroke - 0.1, -0.03, 0, 0, { segments: 32 }));
      plunger.put(P.Casting, upright(0.075, -0.03, -0.012, 0, 0, { segments: 32, bevel: 0.004 }));
      plunger.put(P.Rubber, upright(0.066, -0.012, 0, 0, 0, { segments: 32, bevel: 0.004 }));
      const spring = new Part(this.root).put(P.StopRed, Shapes.coil(0.056, 0.0065, 1, 7).alongY());
      return { x, plunger, spring, head };
    };
    this.buffers = { car: buffer(mx), counter: buffer(this.counterX) };
    this.car.put(P.GrayPaint, box(mx - 0.15, -0.45, mz - 0.13, mx + 0.15, -0.43, mz + 0.13, 0.002));
    // The sheave that keeps the governor's rope tight, on an arm with a weight.
    {
      const { x, z, r } = g, y = -1.08, wheel = new Part(this.root);
      wheel.put(P.Casting, lathe([[0.75 * r, -0.012], [r + 0.012, -0.012], [r + 0.012, -0.008], [r - 0.002, -0.004], [r - 0.002, 0.004], [r + 0.012, 0.008], [r + 0.012, 0.012], [0.75 * r, 0.012], [0.75 * r, -0.012]], 40, 0.3), box(-0.8 * r, -0.014, -0.005, 0.8 * r, 0.014, 0.005), box(-0.014, -0.8 * r, -0.005, 0.014, 0.8 * r, 0.005), disc(0.028, -0.02, 0.02));
      this.tension = { wheel, at: [x, y, z], r };
      still.put(P.GrayPaint, box(x - 0.012, pit + 0.06, z - 0.04, x + 0.012, y + 0.03, z - 0.028, 0.002), box(x - 0.012, pit + 0.06, z + 0.028, x + 0.012, y + 0.03, z + 0.04, 0.002));
      still.put(P.Weight, box(x - 0.11, pit + 0.05, z - 0.05, x + 0.11, pit + 0.13, z + 0.05, 0.006));
    }
  }

  // ---- The ropes. ----

  buildLines() {
    const { tube, box } = Shapes, { arc } = Look, P = Hoistway.Paint, { governor: g, room } = this, { path } = room, [mx, mz] = this.middle, r = Traction.RopeDiameter / 2;
    // The hoist ropes: what goes round the sheaves, and the runs down to the
    // car and to the counterweight, which are as long as those have them.
    const lanes = this.ropeLanes, round = [];
    for (let s = 0; s <= path.length + 1e-9; s += path.length / 60) round.push(path.at(s));
    this.ropes = { round: new Part(this.root), car: new Part(this.root), counter: new Part(this.root) };
    this.ropes.round.put(P.Rope, ...lanes.map((dz) => tube(round.map(([x, y]) => [x, y, mz + dz]), r, 10)));
    for (const part of [this.ropes.car, this.ropes.counter]) part.put(P.Rope, ...lanes.map((dz) => Hoistway.upright(r, 0, 1, 0, dz, { segments: 10, bevel: 0 })));
    this.ropeTop = { car: path.at(0), counter: path.at(path.length) };
    // Chalk across them, that goes with them.
    this.chalk = Array.from({ length: 6 }, () => new Part(this.root).put(P.WhitePlastic, box(-r - 0.0008, -0.012, mz + lanes[0] - r - 0.0008, r + 0.0008, 0.012, mz + lanes[lanes.length - 1] + r + 0.0008, 0.0005)));

    // The governor's rope, in a loop from the machine room to the pit and back.
    const loop = ({ x, z, r }, high, low) => [...arc(r, Math.PI, 0, 16).map(([a, b]) => [x + a, high + b, z]), ...arc(r, 0, -Math.PI, 16).map(([a, b]) => [x + a, low + b, z]), [x - r, high, z]];
    this.governorRope = new Part(this.root).put(P.Rope, tube(loop(g, room.governorAt[1], this.tension.at[1]), 0.0048, 8));
  }

  // The steel tape that turns the pie plate selector: from an arm on the car's
  // top up over the wheel in the machine room, down again behind to a weighted
  // one in the pit, and back up to an arm under the car.
  buildSelectorTape() {
    const { box, lathe, disc } = Shapes, P = Hoistway.Paint, { selectorTape: t, pit, cab, car, roomFloor: F } = this, { x, z, r } = t, still = new Part(this.root), wide = 0.0105, y = -1.08;
    Object.assign(t, { low: y, over: Cab.Height + 0.3, under: -0.36 });
    const run = (side, y0, y1) => box(x - wide, y0, z + side * (r + 0.0008) - 0.0005, x + wide, y1, z + side * (r + 0.0008) + 0.0005, 0);
    still.put(P.TapeSteel, run(-1, y, F));
    t.up = new Part(this.root).put(P.TapeSteel, run(1, 0, 1));
    t.down = new Part(this.root).put(P.TapeSteel, run(1, 0, 1));
    // Round the bottom of the wheel in the pit.
    const bend = Array.from({ length: 24 }, (_, k) => [Math.PI + (Math.PI * k) / 24, Math.PI + (Math.PI * (k + 1)) / 24]);
    still.put(P.TapeSteel, ...bend.map(([a, b]) => { const at = (q, s) => [z + (r + s) * Math.cos(q), y + (r + s) * Math.sin(q)]; return Shapes.plate([at(a, 0.0003), at(a, 0.0013), at(b, 0.0013), at(b, 0.0003)].map(([p, q]) => [q, p]), x - wide, x + wide, { bevel: 0 }).alongX(); }));
    t.wheel = new Part(this.root).put(P.Casting, lathe([[0.8 * r, -0.013], [r, -0.013], [r, 0.013], [0.8 * r, 0.013], [0.8 * r, -0.013]], 48, 0.3).alongX(), disc(0.03, -0.022, 0.022).alongX(), box(-0.005, -0.85 * r, -0.014, 0.005, 0.85 * r, 0.014), box(-0.005, -0.014, -0.85 * r, 0.005, 0.014, 0.85 * r));
    // Its arms, and the weight on them.
    for (const s of [-1, 1]) still.put(P.GrayPaint, box(x + s * 0.034 - 0.005, pit + 0.12, z - 0.02, x + s * 0.034 + 0.005, y + 0.035, z + 0.02, 0.002));
    still.put(P.Zinc, disc(0.009, -0.045, 0.045).alongX().move(x, y, z)).put(P.Weight, box(x - 0.06, pit + 0.05, z - 0.1, x + 0.06, pit + 0.13, z + 0.1, 0.006));
    t.weightAt = [x + 0.05, y, z + 0.1];
    // The arms on the car.
    const front = z + r;
    car.put(P.GrayPaint, box(cab.x1 - 0.09, Cab.Height + 0.03, front - 0.03, cab.x1 - 0.08, t.over + 0.02, front + 0.03, 0.001), box(cab.x1 - 0.09, t.over + 0.012, front - 0.02, x + 0.02, t.over + 0.022, front + 0.02, 0.001),
            box(cab.x1 - 0.09, t.under - 0.022, front - 0.02, x + 0.02, t.under - 0.012, front + 0.02, 0.001), box(cab.x1 - 0.09, t.under - 0.012, front - 0.03, cab.x1 - 0.08, -0.06, front + 0.03, 0.001));
    for (const [h, s] of [[t.over, 1], [t.under, -1]]) car.put(P.Zinc, box(x - 0.016, Math.min(h - 0.03 * s, h + 0.05 * s), front - 0.004, x + 0.016, Math.max(h - 0.03 * s, h + 0.05 * s), front + 0.006, 0.001));
  }
  poseSelectorTape(h) {
    const { up, down, wheel, x, z, r, low, over, under } = this.selectorTape, run = (part, from, to) => { part.local = [1, 0, 0, 0, 0, to - from, 0, 0, 0, 0, 1, 0, 0, from, 0, 1]; };
    run(up, h + over, this.roomFloor);
    run(down, low, h + under);
    Hoistway.turnX(wheel, x, low, z, h / r);
  }

  // ---- Where the elevator has it. ----

  pose(lift, shown) {
    const off = lift.slowdowns, { top } = this.works;
    for (const t of this.terminals) {
      const [, way, which] = t.name.match(/^(up|down)(\d|Terminal|Emergency)$/) || [], k = { Terminal: 0, Emergency: 1 }[which] ?? which;
      if (!way) continue;
      t.at[1] = t.cam + (way === 'up' ? top - off[k] : off[k]);
      t.seat.at(0, t.at[1]);
    }
    super.pose(lift, shown);
  }

  poseWorks(lift) {
    const y = lift.works, { h } = y, mz = this.middle[1], foot = this.counterFoot + y.counterHeight;
    this.counterweight.at(0, foot);
    const { car, counter, round } = this.ropes, there = !y.settings.ropes;
    for (const part of [car, counter, round, ...this.chalk]) part.visible = there;
    const run = (part, [x, top], end) => { part.local = [1, 0, 0, 0, 0, top - end, 0, 0, 0, 0, 1, 0, x, end, mz, 1]; };
    run(car, this.ropeTop.car, h + TractionBuilding.Hitch);
    run(counter, this.ropeTop.counter, foot + TractionBuilding.CounterHeight + 0.13);
    const { path } = this.room, n = this.chalk.length;
    this.chalk.forEach((mark, k) => {
      const [x, yy, a] = path.at(((((y.rope + (k * path.length) / n) % path.length) + path.length) % path.length));
      mark.at(x, yy, 0, a);
    });

    const pull = y.lever, set = y.wedges;
    for (const { part, s } of this.wedges) part.at(0, -0.4 + 0.03 * pull + 0.02 * set, mz + s * 0.012 * (1 - set));
    this.arm.at(this.armAt[0] + 0.18, -0.3, this.armAt[2] - 0.03, -0.35 * pull);
    this.carrier.at(0, -0.3 + 0.062 * pull);
    this.lamps.plank.glow = 0.8;
    this.lamps.plank.color = y.plank ? [0.9, 0.08, 0.05] : [0.1, 0.8, 0.25];

    for (const [name, at] of [['car', y.carBuffer], ['counter', y.counterBuffer]]) {
      const { x, plunger, spring, head } = this.buffers[name], top = this.bufferTop - at;
      plunger.at(x, top, mz);
      spring.local = [1, 0, 0, 0, 0, top - 0.03 - head, 0, 0, 0, 0, 1, 0, x, head, mz, 1];
    }
    this.tension.wheel.at(...this.tension.at, -y.governorTurn);
    if (this.selectorTape) this.poseSelectorTape(h);
    for (const lane of this.vanes) {
      const [from, to] = this.vaneAt(lane, lift);
      for (const { floor, part } of lane.strips) part.local = [1, 0, 0, 0, 0, to - from, 0, 0, 0, 0, 1, 0, 0, floor + from, 0, 1];
      lane.arms.forEach((arm, k) => arm.at(0, k ? to - 0.03 : from + 0.03));
      this.lamps[`vane-${lane.name}`].glow = lift.seen[lane.name] ? 0.9 : 0;
    }
  }

  // ---- Names, and the places to look from. ----

  labels(lift) {
    const { h } = lift, [, mz] = this.middle, { cab, rails, room, roomFloor: F } = this, { top } = this.works, out = [];
    const add = (text, at, tone) => out.push({ text, at, tone });
    add('car', [cab.x1, h + 1.3, cab.z2]);
    add('counterweight', [this.counterX, this.counterFoot + lift.works.counterHeight + 1.2, mz + 0.5]);
    add('guide rail', [rails[1], top + 1.43, mz]);
    this.floors.forEach((y, k) => add(`${Elevator.Names[k]} floor`, [-0.9, y + 0.02, -1.2]));
    if (!lift.works.settings.ropes) add('hoist ropes', [this.ropeTop.car[0], (h + TractionBuilding.Hitch + F) / 2, mz]);
    add('governor rope', [this.governor.x + this.governor.r, top - 2.57, this.governor.z]);
    add('machine', room.machineAt);
    add('controller', room.controllerAt);
    if (this.taped) add('steel tape', [this.taped.x, top - 4.07, this.taped.z]);
    if (this.selectorTape) add('selector’s tape', [this.selectorTape.x, top - 3.9, this.selectorTape.z + this.selectorTape.r]);
    add(this.tape ? 'SCR drive' : 'motor-generator set', this.tape ? room.drive.at : room.setAt);
    add('buffers', [this.buffers.car.x, -0.8, mz]);
    add('traveling cable', [this.cable.x, (this.cable.from + h - 0.25 - this.cable.length) / 2, this.cable.z]);
    return out;
  }

  pitLabels(lift) {
    const { h } = lift, [, mz] = this.middle, { tension: g } = this, out = [], add = (text, at, tone) => out.push({ text, at, tone });
    add('car’s oil buffer', [this.buffers.car.x + 0.07, -1.1, mz]);
    add('counterweight’s oil buffer', [this.buffers.counter.x, -1.1, mz + 0.07]);
    add('governor rope’s tension sheave', [g.at[0] + 0.1, g.at[1], g.at[2]]);
    add(lift.settings.pitStop ? 'pit stop switch: pushed' : 'pit stop switch', this.pitStopAt, lift.settings.pitStop ? 'open' : undefined);
    add('ladder', this.ladderAt);
    if (this.taped) add('tape’s spring', this.taped.springAt);
    if (this.selectorTape) add('selector tape’s weight', this.selectorTape.weightAt);
    add('guide shoe rollers', [this.rails[1], h - 0.52, mz]);
    return out;
  }

  safetyLabels(lift) {
    const { h } = lift, y = lift.works, [mx, mz] = this.middle, { governor: g, rails } = this;
    return [
      { text: y.wedges ? 'safety: set on the rail' : 'safety, right side', at: [rails[1] - 0.05, h - 0.36, mz + 0.085], tone: y.wedges ? 'open' : undefined },
      { text: 'wedge', at: [rails[1] - 0.02, h - 0.4 + 0.03 * y.lever, mz + 0.034] },
      { text: 'guide rail', at: [rails[1], h - 0.62, mz] },
      { text: 'governor rope', at: [g.x - g.r, h - 0.05, g.z] },
      { text: y.jaws ? 'releasing carrier: pulled' : 'releasing carrier', at: [g.x - g.r, h - 0.3 + 0.062 * y.lever, g.z], tone: y.jaws ? 'open' : undefined },
      { text: 'safety shaft', at: [mx + 0.5, h - 0.3, g.z - 0.05] },
      { text: y.plank ? 'safety switch: open' : 'safety switch', at: [this.plankAt[0], h - 0.3, g.z + 0.02], tone: y.plank ? 'open' : undefined },
      { text: 'roller guide', at: [rails[1], h - 0.52, mz + 0.05] },
    ];
  }

  switchLabels(lift, at) {
    if (!this.vanes.length) return super.switchLabels(lift, at);
    const u = this.notching, x = this.rails[0] - 0.02, out = [...super.switchLabels(lift, at), { text: 'notching and slowdown switches', at: [u.x, lift.h + u.y, u.lanes.slowUp] }];
    for (const lane of this.vanes) {
      const [from, to] = this.vaneAt(lane, lift), way = lane.way > 0 ? 'up' : 'down', middle = (from + to) / 2;
      for (const { floor } of lane.strips) if (Math.abs(floor + middle - at[1]) < 1.3) out.push({ text: `${way} ${lane.slow ? 'slowdown' : 'notching'} vane, ${Elevator.Names[this.floors.indexOf(floor)]} floor`, at: [x, floor + middle, lane.lane] });
    }
    return out;
  }
  topLabels(lift) {
    const [mx, mz] = this.middle;
    const t = this.selectorTape;
    return [...super.topLabels(lift), { text: 'rope hitch', at: [mx, lift.h + TractionBuilding.Hitch - 0.1, mz + 0.1] }, ...(t ? [{ text: 'selector’s tape', at: [t.x, lift.h + t.over + 0.1, t.z + t.r] }] : [])];
  }

  ownLabels(lift, [x, h, z], distance, eye) {
    if (h > this.roomFloor - 0.25) return this.room.labelsAt(lift, [x, h, z], distance, eye);
    if (x > this.cab.x1 - 0.45 && distance < 3 && Math.abs(h - lift.h + 0.4) < 0.45) return this.safetyLabels(lift);
    return h < -0.2 ? this.pitLabels(lift) : null;
  }

  places(lift) {
    const [, mz] = this.middle, { rails, room, governor: g } = this, common = this.commonPlaces(lift);
    return {
      ...common,
      switches: { ...common.switches, ...(this.tape ? {} : { turn: -0.3 }) },
      pit: { ...common.pit, at: [(this.counterX + this.right) / 2, -0.8, mz], wide: 1.7 },
      safeties: { at: [rails[1] - 0.06, lift.h - 0.36, mz + 0.15], wide: 0.34, high: 0.26, turn: 0.35, rise: 0.06, rides: true },
      ...room.places(),
    };
  }
}
