'use strict';

// The traction elevator's building: a tall hoistway with the counterweight on
// rails of its own at the left of it, ropes up to the machine room on top, the
// governor's rope at the right, and by it the tape that turns the selector, or in
// its place before each landing the vanes that notch the selector and slow the car,
// and in the pit an oil buffer under the car and another under the counterweight.
class TractionBuilding extends Hoistway {
  static Pit = -1.45;
  // From the top landing to under the machine room's floor.
  static Headroom = 4.03;
  // Above the car's floor, where its ropes are made fast; and the
  // counterweight's height.
  static Hitch = Cab.Height + 0.034 + 0.5;
  static CounterHeight = 2.6;

  // The cam that works the roller switches is long enough to hold the first of the
  // slowdown switches until the car is down on its buffer. A computer may have that
  // farther out.
  static Cams = { short: { foot: -0.3, top: 2.25, aside: 0.3 }, long: { foot: -0.5, top: 2.8, aside: 0.3 } };

  // For this elevator: its machinery, its doors, its controller, and either its
  // selector or the tape its computer reads.
  constructor(kind, lift = new TractionLift(kind.key)) {
    const { works, car, controller, selector, tape = null } = lift, { Marks, Farthest } = lift.constructor;
    super(kind, { works, car, marks: { ...Marks, Farthest: tape ? TractionComputer.Reach : Farthest, slowdowns: lift.slowdowns.length }, pit: TractionBuilding.Pit, top: works.top + new.target.Headroom, ground: TractionBuilding.Pit - 1.1, clear: [0.64, 0.34], cam: new.target.Cams[tape ? 'long' : 'short'], controller, tape, floorSelector: tape ? null : selector });
  }

  // The machine room's floor, and how high the counterweight hangs with the car
  // at the first floor.
  get roomFloor() { return this.top + 0.2; }
  get counterFoot() { return this.works.top - Traction.Bolster; }
  get counterZ() { return this.middle[1]; }

  // The tree of roller switches, at the top landing and the bottom one: those that
  // slow the car whatever else is wrong, which go where its speed needs them, and
  // the limits. The first is how far off the slowdown ones may be put.
  rollerSwitches() {
    const { floors, marks: { Limit, FinalLimit, Farthest: far, slowdowns }, works: { top: rise }, cam: { foot, top }, tape } = this, last = floors.length - 1;
    const slow = tape ? [['Terminal', 'terminal slowdown', 'T'], ['Emergency', 'emergency slowdown', 'TS']] : slowdowns > 1 ? ['first', 'second', 'third'].map((which, k) => [k, `slowdown, ${which}`]) : [[0, 'terminal slowdown']];
    return [
      ...slow.map(([which, title, code]) => ({ name: `up${which}`, title: `up ${title}${code ? `, U${code}` : ''}`, floor: last, high: rise - 0.5 + top, moves: [rise - far + top], opens: true })),
      { name: 'upLimit', title: 'up limit', floor: last, high: rise + Limit + top, opens: true }, { name: 'topFinal', title: 'top final limit', floor: last, high: rise + FinalLimit + top, opens: true },
      ...slow.map(([which, title, code]) => ({ name: `down${which}`, title: `down ${title}${code ? `, D${code}` : ''}`, floor: 0, high: 0.5 + foot, moves: [far + foot], opens: true })),
      { name: 'downLimit', title: 'down limit', floor: 0, high: -Limit + foot, opens: true }, { name: 'bottomFinal', title: 'bottom final limit', floor: 0, high: -FinalLimit + foot, opens: true },
    ];
  }
  // Their wires go to the wall the doors are in, clear of the counterweight. Where the
  // doors have a retiring cam, that goes by in front of them: there they go round it, between
  // it and the brackets that hold the rails.
  wiring([x, y, z]) {
    const wall = -0.078 - this.scenes[0].behind, { block } = this.scenes[0];
    if (!block) return [[x, y, wall]];
    const past = (block.rollerX - 0.0525 + this.rails[0] - 0.2) / 2;
    return [[past, y, z], [past, y, wall]];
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
    if (this.floorSelector?.vanes) this.buildVanes();
    else if (this.floorSelector) this.selectorTape = { x: cab.x1 + 0.15, z: mz - 0.35, r: Traction.Inch * PieDrawing.Wheel.r };
    this.buildPit();
    this.room = this.buildRoom(behind);
    this.buildLines();
    if (this.selectorTape) this.buildSelectorTape();
    const low = this.ground, high = this.highest, { x0, x1 } = this.room;
    this.frame = { middle: [(x0 + x1) / 2, (high + low) / 2], wide: (x1 - x0) / 2 + 0.8, high: (high - low) / 2 + 0.7 };
    this.limits = [[x0 - 0.3, x1 + 0.3], [low, high + 0.4], [-2.5, back + 0.3]];
  }
  buildRoom(behind) { return new (this.works instanceof TwoSpeed ? TwoSpeedRoom : TractionRoom)(this, behind); }
  // How far up it is drawn.
  get highest() { return this.roomFloor + 2.75; }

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

  // ---- One plate to a landing, for all of its leveling switches. ----

  // With a second pair of them, that all go by the one length of plate: a channel with a
  // leg in each of two rows of switches on the car. The door zone's is at the middle of
  // the first, with the switches that say it is nearly there as far over and under it as
  // the adjuster has them; the second has the pair that it levels again by.
  buildVaneSwitches() {
    const { marks } = this;
    if (!marks.BackOff) return super.buildVaneSwitches();
    const { box } = Shapes, { GrayPaint, Zinc, VanePaint } = Hoistway.Paint, still = new Part(this.root), x = this.rails[0], z = this.middle[1], y = 2.0, half = marks.DoorZone, one = z + 0.15, two = z + 0.21, tall = half + 3 * Traction.Inch + 0.028;
    this.unit = { x: x + 0.075, y, lanes: { up: one, zone: one, down: one, low: two, high: two }, over: { up: half, zone: 0, down: -half, low: half + marks.BackOff, high: -half - marks.BackOff } };
    this.car.put(GrayPaint, box(x + 0.07, y - tall, z + 0.1, x + 0.11, y + tall, z + 0.235, 0.003));
    this.levelSwitches = {};
    for (const [name, lane] of Object.entries(this.unit.lanes)) {
      const part = (this.levelSwitches[name] = new Part(this.car));
      part.put(GrayPaint, box(x + 0.01, -0.018, lane - 0.018, x + 0.075, 0.018, lane - 0.014), box(x + 0.01, -0.018, lane - 0.0075, x + 0.075, 0.018, lane - 0.0035));
      part.put(this.lamp(`vane-${name}`, [1, 0.4, 0.1]), box(x + 0.108, -0.012, lane - 0.012, x + 0.114, 0.012, lane + 0.004, 0.001));
      part.at(0, y + this.unit.over[name]);
    }
    for (const floor of this.floors) {
      still.put(VanePaint, box(x - 0.045, floor + y - half, one - 0.012, x + 0.045, floor + y + half, one - 0.0095, 0.0006), box(x - 0.045, floor + y - half, two - 0.012, x + 0.045, floor + y + half, two - 0.0095, 0.0006), box(x - 0.0475, floor + y - half, one - 0.012, x - 0.045, floor + y + half, two - 0.0095, 0.0006));
      for (const s of [-0.03, 0.03]) still.put(Zinc, box(x - 0.0525, floor + y + s - 0.015, z + 0.05, x - 0.0475, floor + y + s + 0.015, two - 0.02));
    }
  }
  levelLabels(floor) {
    const u = this.unit;
    return u.over ? [{ text: `${Elevator.Names[this.floors.indexOf(floor)]} floor’s leveling plate`, at: [this.rails[0] - 0.02, floor + u.y - 0.05, u.lanes.low] }] : super.levelLabels(floor);
  }

  // ---- The vanes that count the floors. ----

  // Another set of switches on the car, past the leveling ones from the rail, for as many
  // more lanes of vanes as the selector has: a notching vane before each landing that the
  // car can come to from below, and one before each from above, and with the screw drive
  // after each of those a slowdown vane. They are held by a channel that the rail's
  // brackets hold, and can be moved along it, to where the adjuster has them.
  buildVanes() {
    const { box, disc } = Shapes, P = Hoistway.Paint, x = this.rails[0], z = this.middle[1], y = 2.0, { floors, car, pit } = this, still = (this.post = new Part(this.root)), last = floors.length - 1,
      names = this.floorSelector.vanes, wide = 0.04 * (names.length - 1), near = z + 0.46 - wide / 2, far = near + wide;
    this.notching = { x: x + 0.075, y, middle: z + 0.46, lanes: Object.fromEntries(names.map((name, k) => [name, near + 0.04 * k])) };
    car.put(P.GrayPaint, box(x + 0.07, y - 0.07, near - 0.025, x + 0.11, y + 0.07, far + 0.025, 0.003), box(x + 0.113, y - 0.062, z + 0.104, x + 0.118, y - 0.03, far + 0.02, 0.0008), box(x + 0.113, y - 0.062, z + 0.1, x + 0.137, y - 0.03, z + 0.104, 0.0008));
    car.put(P.Zinc, disc(0.007, z + 0.104, z + 0.11, { segments: 6 }).move(x + 0.128, y - 0.046), ...[near, far].map((at) => disc(0.007, x + 0.11, x + 0.122, { segments: 6 }).alongX().move(0, y - 0.046, at)));
    // The channel, from the bracket under the lowest of them to the one over the
    // highest.
    const Every = 1.45, from = pit + 0.5, post = this.notching.middle, [start, end] = this.floorSelector.spans(0).notch, low = from + Every * Math.floor((floors[1] - 1.6 - from) / Every), high = from + Every * Math.ceil((floors[last] + 1.9 - from) / Every);
    still.put(P.GrayPaint, box(x - 0.2, low - 0.03, post - 0.021, x - 0.197, high + 0.12, post + 0.021, 0.0005), ...[-0.021, 0.0185].map((dz) => box(x - 0.197, low - 0.03, post + dz, x - 0.16, high + 0.12, post + dz + 0.0025, 0.0005)));
    for (let h = low; h < high + 0.1; h += Every) still.put(P.Zinc, disc(0.008, x - 0.197, x - 0.19, { segments: 6 }).alongX().move(0, h + 0.045, post));
    this.vanes = Object.entries(this.notching.lanes).map(([name, lane]) => {
      car.put(P.GrayPaint, box(x + 0.01, y - 0.018, lane - 0.018, x + 0.075, y + 0.018, lane - 0.014), box(x + 0.01, y - 0.018, lane - 0.0075, x + 0.075, y + 0.018, lane - 0.0035));
      car.put(this.lamp(`vane-${name}`, [1, 0.4, 0.1]), box(x + 0.108, y - 0.012, lane - 0.012, x + 0.114, y + 0.012, lane + 0.004, 0.001));
      const way = name.endsWith('Up') ? 1 : -1, slow = name.startsWith('slow'), to = floors.filter((_, k) => k !== (way > 0 ? 0 : last));
      // An arm at each end of them: a bar across the channel, and a strap from it to
      // the vane's edge.
      const arm = (floor) => [box(x - 0.16, floor - 0.015, Math.min(lane - 0.0095, post - 0.024), x - 0.156, floor + 0.015, Math.max(lane - 0.006, post + 0.024), 0.0006), box(x - 0.156, floor - 0.013, lane - 0.0095, x - 0.03, floor + 0.013, lane - 0.0065, 0.0006)];
      const arms = [0, 1].map(() => new Part(this.root).put(P.Zinc, ...to.flatMap(arm)));
      // The notching vanes are all as long as each other, and stay so. The slowdown ones'
      // length goes by the adjuster: they are drawn a unit long, to be stretched.
      const vane = (y0, y1) => box(x - 0.045, y0, lane - 0.012, x + 0.045, y1, lane - 0.0095, slow ? 0 : 0.0006), strips = slow ? to.map((floor) => ({ floor, part: new Part(this.root).put(P.SlowPaint, vane(0, 1)) })) : [];
      if (!slow) arms[0].put(P.VanePaint, ...to.map((floor) => vane(floor - 0.03, floor - 0.03 + start - end)));
      return { name, lane, way, slow, to, strips, arms };
    });
  }
  // The places above or below a landing where a lane's vanes start and end,
  // nearest the ground first.
  vaneAt({ way, slow }, lift) {
    const at = lift.selector.spans(lift.works.slowdown)[slow ? 'slow' : 'notch'].map((off) => this.notching.y - way * off);
    return at.sort((a, b) => a - b);
  }
  poseVanes(lift) {
    for (const lane of this.vanes) {
      const [from, to] = this.vaneAt(lane, lift);
      for (const { floor, part } of lane.strips) part.local = [1, 0, 0, 0, 0, to - from, 0, 0, 0, 0, 1, 0, 0, floor + from, 0, 1];
      lane.arms.forEach((arm, k) => arm.at(0, k ? to - 0.03 : from + 0.03));
      this.lamps[`vane-${lane.name}`].glow = lift.seen[lane.name] ? 0.9 : 0;
    }
  }

  // ---- The pit. ----

  // Where they stand under the car.
  get carBuffers() { const [mx, mz] = this.middle; return [[mx, mz]]; }
  buildPit() {
    const { box, disc, lathe } = Shapes, P = Hoistway.Paint, { upright } = Hoistway, { pit, governor: g } = this, still = new Part(this.root);
    const top = (this.bufferTop = -Traction.Bolster - Traction.Runby), { stroke } = this.works.make;
    // An oil buffer: its casing, with a filler and a gauge rod, and the plunger
    // with its spring.
    const buffer = ([x, z]) => {
      const head = top - stroke - 0.07;
      still.put(P.GrayPaint, box(x - 0.14, pit, z - 0.14, x + 0.14, pit + 0.02, z + 0.14, 0.003), upright(0.07, pit + 0.02, head, x, z, { segments: 40, bevel: 0.004 }), upright(0.082, head - 0.03, head, x, z, { segments: 40, bevel: 0.004 }));
      for (const a of [0.8, 2.4, 3.9, 5.5]) still.put(P.Zinc, upright(0.011, pit + 0.02, pit + 0.035, x + 0.15 * Math.cos(a) * 0.8, z + 0.15 * Math.sin(a) * 0.8, { segments: 6 }));
      still.put(P.Brass, disc(0.012, 0.06, 0.1).move(x, head - 0.12, z));
      const plunger = new Part(this.root).put(P.Bright, upright(0.043, -stroke - 0.1, -0.03, 0, 0, { segments: 32 }));
      plunger.put(P.Casting, upright(0.075, -0.03, -0.012, 0, 0, { segments: 32, bevel: 0.004 }));
      plunger.put(P.Rubber, upright(0.066, -0.012, 0, 0, 0, { segments: 32, bevel: 0.004 }));
      const spring = new Part(this.root).put(P.StopRed, Shapes.coil(0.056, 0.0065, 1, 7).alongY());
      return { x, z, plunger, spring, head };
    };
    this.buffers = { car: this.carBuffers.map(buffer), counter: [buffer([this.counterX, this.counterZ])] };
    for (const [x, z] of this.carBuffers) this.car.put(P.GrayPaint, box(x - 0.15, -0.45, z - 0.13, x + 0.15, -0.43, z + 0.13, 0.002));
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
    const { tube, box } = Shapes, P = Hoistway.Paint, { path } = this.room, [, mz] = this.middle, r = Traction.RopeDiameter / 2;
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

    this.buildGovernorRope();
  }
  // The governor's rope, in a loop from the governor to the pit and back.
  buildGovernorRope() {
    const { tube } = Shapes, { arc } = Look, P = Hoistway.Paint, { governor: g, room } = this;
    const loop = ({ x, z, r }, high, low) => [...arc(r, Math.PI, 0, 16).map(([a, b]) => [x + a, high + b, z]), ...arc(r, 0, -Math.PI, 16).map(([a, b]) => [x + a, low + b, z]), [x - r, high, z]];
    this.governorRope = new Part(this.root).put(P.Rope, tube(loop(g, room.governorAt[1], this.tension.at[1]), 0.0048, 8));
  }

  // The steel tape that turns the selector: from an arm on the car's
  // top up over the wheel in the machine room, down again behind to a weighted
  // one in the pit, and back up to an arm under the car.
  buildSelectorTape() {
    const { box, lathe, disc } = Shapes, P = Hoistway.Paint, { selectorTape: t, pit, cab, car, roomFloor: F } = this, { x, z, r } = t, still = new Part(this.root), wide = 0.0105, y = -1.08;
    Object.assign(t, { low: y, over: Cab.Height + 0.3, under: -0.36 });
    const run = (side, y0, y1) => box(x - wide, y0, z + side * (r + 0.0008) - 0.0005, x + wide, y1, z + side * (r + 0.0008) + 0.0005, 0);
    t.still = new Part(this.root).put(P.TapeSteel, run(-1, y, F));
    t.up = new Part(this.root).put(P.TapeSteel, run(1, 0, 1));
    t.down = new Part(this.root).put(P.TapeSteel, run(1, 0, 1));
    // Round the bottom of the wheel in the pit.
    const bend = Array.from({ length: 24 }, (_, k) => [Math.PI + (Math.PI * k) / 24, Math.PI + (Math.PI * (k + 1)) / 24]);
    t.still.put(P.TapeSteel, ...bend.map(([a, b]) => { const at = (q, s) => [z + (r + s) * Math.cos(q), y + (r + s) * Math.sin(q)]; return Shapes.plate([at(a, 0.0003), at(a, 0.0013), at(b, 0.0013), at(b, 0.0003)].map(([p, q]) => [q, p]), x - wide, x + wide, { bevel: 0 }).alongX(); }));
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
  // Parted, it is down in the pit.
  poseSelectorTape(h, there) {
    const { still, up, down, wheel, x, z, r, low, over, under } = this.selectorTape, run = (part, from, to) => { part.local = [1, 0, 0, 0, 0, to - from, 0, 0, 0, 0, 1, 0, 0, from, 0, 1]; };
    for (const part of [still, up, down]) part.visible = there;
    run(up, h + over, this.roomFloor);
    run(down, low, h + under);
    Hoistway.turnX(wheel, x, low, z, -h / r);
  }

  // ---- Where the elevator has it. ----

  pose(lift, shown) {
    const off = lift.slowdowns, { cam: { foot, top }, works: { top: rise } } = this;
    for (const r of this.rollers) {
      if (!r.moves) continue;
      const [, way, which] = r.name.match(/^(up|down)(.+)$/), k = { Terminal: 0, Emergency: 1 }[which] ?? which;
      this.stand(r, way === 'up' ? rise - off[k] + top : off[k] + foot);
    }
    if (this.unit?.over) for (const [name, way] of [['up', 1], ['down', -1]]) this.levelSwitches[name].at(0, this.unit.y + this.unit.over[name] + way * lift.level.off);
    super.pose(lift, shown);
  }

  poseWorks(lift) {
    const y = lift.works, { h } = y, mz = this.middle[1], foot = this.counterFoot + y.counterHeight;
    this.counterweight.at(0, foot);
    this.poseRopes(y, h, foot);

    const pull = y.lever, set = y.wedges;
    for (const { part, s } of this.wedges) part.at(0, -0.4 + 0.03 * pull + 0.02 * set, mz + s * 0.012 * (1 - set));
    this.arm.at(this.armAt[0] + 0.18, -0.3, this.armAt[2] - 0.03, -0.35 * pull);
    this.carrier.at(0, -0.3 + 0.062 * pull);
    this.lamps.plank.glow = 0.8;
    this.lamps.plank.color = y.plank ? [0.9, 0.08, 0.05] : [0.1, 0.8, 0.25];

    for (const [name, at] of [['car', y.carBuffer], ['counter', y.counterBuffer]]) {
      const top = this.bufferTop - at;
      for (const { x, z, plunger, spring, head } of this.buffers[name]) {
        plunger.at(x, top, z);
        spring.local = [1, 0, 0, 0, 0, top - 0.03 - head, 0, 0, 0, 0, 1, 0, x, head, z, 1];
      }
    }
    this.tension.wheel.at(...this.tension.at, -y.governorTurn);
    if (this.selectorTape) this.poseSelectorTape(h, !y.settings.tape);
    if (this.vanes) this.poseVanes(lift);
  }

  poseRopes(y, h, foot) {
    const [, mz] = this.middle;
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
  }

  // ---- Names, and the places to look from. ----

  labels(lift) {
    const { h } = lift, [, mz] = this.middle, { cab, rails, room } = this, { top } = this.works, out = [];
    const add = (text, at, tone) => out.push({ text, at, tone });
    add('car', [cab.x1, h + 1.3, cab.z2]);
    add('counterweight', [this.counterX, this.counterFoot + lift.works.counterHeight + 1.2, this.counterZ + 0.4]);
    add('guide rail', [rails[1], top + 1.43, mz]);
    this.floors.forEach((y, k) => add(`${Elevator.Names[k]} floor`, [-0.9, y + 0.02, -1.2]));
    if (!lift.works.settings.ropes) add('hoist ropes', this.ropesAt(h));
    add('governor rope', [this.governor.x + this.governor.r, top - 2.57, this.governor.z]);
    add('machine', room.machineAt);
    add('controller', room.controllerAt);
    if (this.taped) add('steel tape', [this.taped.x, top - 4.07, this.taped.z]);
    if (this.selectorTape) add('selector’s tape', [this.selectorTape.x, top - 3.9, this.selectorTape.z + this.selectorTape.r]);
    if (this.tape) add(lift.drive.constructor.Title, room.drive.at);
    else if (room.setMiddle) add('motor-generator set', room.setAt);
    add('buffers', [this.buffers.car[0].x, -0.8, mz]);
    add('traveling cable', [this.cable.x, (this.cable.from + h - 0.25 - this.cable.length) / 2, this.cable.z]);
    return out;
  }

  // Halfway up those over the car.
  ropesAt(h) { return [this.ropeTop.car[0], (h + TractionBuilding.Hitch + this.roomFloor) / 2, this.middle[1]]; }

  pitLabels(lift) {
    const { h } = lift, [, mz] = this.middle, { tension: g } = this, out = [], add = (text, at, tone) => out.push({ text, at, tone });
    for (const { x } of this.buffers.car) add('car’s oil buffer', [x + 0.07, -1.1, mz]);
    add('counterweight’s oil buffer', [this.counterX, -1.1, this.counterZ + 0.07]);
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
    const out = super.switchLabels(lift, at);
    if (!this.vanes) return out;
    const u = this.notching;
    out.push({ text: 'notching and slowdown switches', at: [u.x + 0.035, lift.h + u.y + 0.06, u.middle] });
    for (const lane of this.vanes) {
      const [from, to] = this.vaneAt(lane, lift), way = lane.way > 0 ? 'up' : 'down', kind = lane.slow ? 'slowdown' : this.vanes.length > 2 ? 'notching' : 'notching and slowdown', middle = (from + to) / 2, on = lift.seen[lane.name];
      for (const floor of lane.to) if (Math.abs(floor + middle - at[1]) < 1.3) out.push({ text: `${Elevator.Names[this.floors.indexOf(floor)]} floor’s ${kind} vane, going ${way}`, at: [this.rails[0] - 0.02, floor + middle, lane.lane], tone: on && Math.abs(lift.h + u.y - floor - middle) <= (to - from) / 2 + 0.01 ? 'made' : undefined });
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
      pit: { ...common.pit, at: [(this.counterX + this.right) / 2, -0.8, mz], wide: 1.7 },
      safeties: { at: [rails[1] - 0.06, lift.h - 0.36, mz + 0.15], wide: 0.34, high: 0.26, turn: 0.35, rise: 0.06, rides: true },
      ...room.places(),
    };
  }
}
