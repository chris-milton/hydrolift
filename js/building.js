'use strict';

// The hydraulic elevator's building: its hoistway, the buffers in its pit, the
// jack in the ground and the pipe to it, with the machine room beside it at
// the first floor. Sizes are this simulation's own, but for the plunger, the
// tank and the pump.
class Building extends Hoistway {
  static Pit = -1.2192;
  // From the top landing to the roof.
  static Headroom = 3.69;

  // For this elevator: its hydraulics, its controller, where its vanes and
  // switches are, and a tape if it has one. The cam on the car is as long as a
  // floor's switch is to be made for, coming up to it, standing there and going on.
  constructor(kind, { works, controller, marks, tape = null, ends = null } = new Lift(kind.key)) {
    super(kind, { works, marks: { ...marks, ends }, pit: Building.Pit, top: works.rise + Building.Headroom, ground: works.cylinderFoot - 0.35, clear: [0.16, 0.16], cam: [0.3, 0.3 + marks.UpReach + marks.DownReach], controller, tape });
  }

  terminalSwitches() {
    if (this.tape) {
      const { rise } = this.works, { Limit, FinalLimit, ends: { up, down, emergency } } = this.marks;
      return [['upTerminal', rise - up, 'up terminal slowdown, UT'], ['upEmergency', rise - emergency, 'up emergency slowdown, UTS'], ['upLimit', rise + Limit, 'up limit, UN', 0.018], ['topFinal', rise + FinalLimit, 'final limit', -0.018],
              ['downTerminal', down, 'down terminal slowdown, DT'], ['downEmergency', emergency, 'down emergency slowdown, DTS', 0.018], ['downLimit', -Limit, 'down limit, DN', -0.018]];
    }
    // A floor's switch is worked by one end of the cam or the other, as the
    // car comes up to it or down, and is made while the cam is on it.
    const { rise } = this.works, { marks, floors } = this, open = true;
    return [['upSlow', rise - marks.UpTerminal, 'up terminal slowdown'], ['upLimit', rise + marks.Limit, 'up limit', 0.018], ['topFinal', rise + marks.FinalLimit, 'final limit', -0.018],
            ...floors.slice(1).map((floor, k) => [`at${k + 2}`, floor - marks.UpReach, `${Elevator.Names[k + 1]} floor switch`, 0, { open, down: false }]),
            ['at1', marks.DownReach, 'first floor switch', 0, { open }], ['downSlow', marks.DownTerminal, 'down terminal slowdown'], ['downLimit', -marks.Limit, 'down limit']];
  }
  madeIn(i, name) { return /^at\d$/.test(name) ? i.at[name[2] - 1] : i[name]; }

  build(behind) {
    const H = Hydraulics, { left, right, back } = this, { box } = Shapes;
    // The roof over it.
    new Part(this.root).put(Building.Paint.Concrete, box(left - 0.2, this.top, -0.25 - behind, right + 0.2, this.top + 0.18, back + 0.1, 0.004));
    if (!this.tape) this.buildSlowdowns();
    this.buildBuffers();
    this.buildJack(H);
    this.room = new MachineRoom(this.root, left - 0.2, back, behind, this.controller, this.ground, this.works.unit);
    this.buildPipe();
    // What to see all of it by, and where the view may go.
    const low = this.ground, wide = right + 0.2 - (this.room.x0 - 0.1);
    this.frame = { middle: [(right + this.room.x0) / 2, (this.top + low) / 2], wide: wide / 2 + 0.6, high: (this.top - low) / 2 + 0.6 };
    this.limits = [[this.room.x0 - 0.3, right + 0.3], [low + 0.05, this.top + 0.2], [-2.5, back + 0.3]];
  }

  // Beside the leveling switches on the car, one for slowing on the way up and
  // one on the way down, and before each landing, that way, the vane it passes.
  buildSlowdowns() {
    const { box } = Shapes, { GrayPaint, Zinc, SlowPaint } = Building.Paint, { marks, floors, unit } = this, still = new Part(this.root), x = this.rails[0], z = this.middle[1], { y } = unit;
    this.slowing = { x: unit.x, y, lanes: { slowUp: z + 0.31, slowDown: z + 0.35 } };
    this.car.put(GrayPaint, box(x + 0.07, y - 0.07, z + 0.285, x + 0.11, y + 0.07, z + 0.375, 0.003));
    this.slowVanes = Object.entries(this.slowing.lanes).flatMap(([name, lane]) => {
      this.car.put(GrayPaint, box(x + 0.01, y - 0.018, lane - 0.018, x + 0.075, y + 0.018, lane - 0.014), box(x + 0.01, y - 0.018, lane - 0.0075, x + 0.075, y + 0.018, lane - 0.0035));
      this.car.put(this.lamp(`vane-${name}`, [1, 0.4, 0.1]), box(x + 0.108, y - 0.012, lane - 0.012, x + 0.114, y + 0.012, lane + 0.004, 0.001));
      const up = name === 'slowUp';
      return floors.flatMap((floor, k) => {
        if (k === (up ? 0 : floors.length - 1)) return [];
        const from = floor + y + (up ? -marks.UpSlowdown : marks.SlowEnd), to = floor + y + (up ? -marks.SlowEnd : marks.DownSlowdown);
        still.put(SlowPaint, box(x - 0.045, from, lane - 0.012, x + 0.045, to, lane - 0.0095, 0.0006));
        // Its two arms, from the rail.
        for (const h of [from + 0.03, to - 0.03]) still.put(Zinc, box(x - 0.05, h - 0.013, z + 0.05, x - 0.045, h + 0.013, lane + 0.002, 0.0006), box(x - 0.052, h - 0.013, z + 0.045, x - 0.02, h + 0.013, z + 0.05, 0.0006));
        return [{ name, title: `${up ? 'up' : 'down'} slowdown vane, ${Elevator.Names[k]} floor`, from, to, lane }];
      });
    });
  }

  buildBuffers() {
    // The buffers under the car's frame, on their channel, and each spring.
    const [mx, zr] = this.middle, { pit: Pit, car } = this, still = new Part(this.root), { box } = Shapes, { GrayPaint, Zinc, StopRed } = Building.Paint, top = -Hydraulics.Bolster - Hydraulics.BottomRunby;
    this.bufferTop = top;
    this.buffers = [-0.62, 0.62].map((dx) => {
      const x = mx + dx;
      still.put(GrayPaint, box(x - 0.09, Pit, zr - 0.09, x + 0.09, Pit + 0.012, zr + 0.09), Building.upright(0.05, Pit, Pit + 0.16, x, zr));
      still.put(Zinc, Building.upright(0.085, Pit + 0.16, Pit + 0.17, x, zr));
      const spring = new Part(this.root).put(StopRed, Shapes.coil(0.062, 0.011, 1, 6).alongY().move(0, 0, 0));
      const cap = new Part(this.root).put(Zinc, Building.upright(0.08, -0.012, 0, 0, 0));
      return { x, spring, cap, foot: Pit + 0.17 };
    });
    // What they meet on the car, and the plate where the plunger is bolted on.
    car.put(GrayPaint, box(mx - 0.17, -0.45, zr - 0.13, mx + 0.17, -0.43, zr + 0.13, 0.002));
    for (const dx of [-0.62, 0.62]) car.put(GrayPaint, box(mx + dx - 0.09, -0.45, zr - 0.11, mx + dx + 0.09, -0.43, zr + 0.11, 0.002));
  }

  // ---- The jack. ----

  buildJack(H) {
    const { box, disc, lathe } = Shapes, { Chrome, Casing, Barrel, OilClear, Casting, Bright, Zinc, Copper, Galvanized, Oil } = Building.Paint, { upright, Pit } = Building;
    const [x, z] = this.middle, r = H.PlungerDiameter / 2, still = new Part(this.root), { plungerLength: long, cylinderFoot: deep } = this.works;
    // The plunger goes with the car; its stop ring is at its foot.
    this.car.put(Chrome, upright(r, -H.Bolster - long + 0.02, -H.Bolster, x, z, { segments: 64 }));
    this.car.put(Casting, upright(r + 0.012, -H.Bolster - long, -H.Bolster - long + 0.03, x, z, { segments: 48 }), upright(0.11, -0.47, -0.45, x, z, { segments: 48 }));
    // The cylinder, down its cased hole, with its head and packing gland in
    // the pit. Below the pit it can be seen into.
    const out = 0.1095, head = H.Head;
    still.put(Barrel, upright(out, deep, Pit - 0.2, x, z, { bore: out - 0.012, segments: 48 }));
    still.put(Casting, upright(out, deep - 0.03, deep, x, z, { segments: 48 }));
    still.put(OilClear, upright(out - 0.013, deep + 0.001, Pit - 0.2, x, z, { bore: r + 0.014, segments: 40 }));
    still.put(Casing, upright(0.2, deep - 0.2, Pit - 0.2, x, z, { bore: 0.19, segments: 48 }));
    still.put(Casting, upright(out, Pit - 0.2, head - 0.07, x, z, { bore: out - 0.012, segments: 48 }), upright(0.155, head - 0.07, head - 0.045, x, z, { bore: r + 0.004, segments: 48 }),
              upright(0.145, head - 0.045, head - 0.018, x, z, { bore: r + 0.003, segments: 48 }));
    still.put(Copper, upright(r + 0.02, head - 0.018, head, x, z, { bore: r + 0.0008, segments: 48, bevel: 0.004 }));
    for (let k = 0; k < 8; ++k) { const a = (k * Math.PI) / 4 + 0.2; still.put(Zinc, upright(0.011, head - 0.018, head - 0.002, x + 0.125 * Math.cos(a), z + 0.125 * Math.sin(a), { segments: 6 })); }
    // The two channels it hangs on, and the can for what the packing lets by.
    for (const s of [-1, 1]) still.put(Casting, box(x - 0.4, Pit, z + s * 0.155 - 0.02, x + 0.4, Pit + 0.1, z + s * 0.155 + 0.02));
    this.canAt = [x + 0.36, z + 0.34];
    still.put(Galvanized, lathe([[0.075, 0], [0.092, 0.2], [0.095, 0.2], [0.078, -0.003], [0, -0.003], [0, 0]].reverse(), 32).alongY().move(this.canAt[0], Pit + 0.004, this.canAt[1]));
    still.put(Copper, Shapes.tube([[x + 0.09, head - 0.03, z + 0.09], [x + 0.2, head - 0.03, z + 0.2], [this.canAt[0], Pit + 0.23, this.canAt[1]], [this.canAt[0], Pit + 0.17, this.canAt[1]]], 0.005, 8));
    this.canOil = new Part(this.root).put(Oil, upright(0.078, -0.002, 0, 0, 0));
    this.head = [x, head, z];
  }

  // The pipe from the unit, through the wall and down the pit, to the
  // cylinder's head, with the rupture valve at the end of it.
  buildPipe() {
    const { box, disc } = Shapes, { PipePaint, Casting, Tag, Galvanized, Zinc } = Building.Paint, r = 0.0445;
    const [jx, head, jz] = this.head, [ux, uy, uz] = this.room.outlet, y = head - 0.14, x = jx - 0.46;
    const still = new Part(this.root);
    const { along: ay, wallZ: pz } = this.room, down = this.left + 0.17;
    this.lineAt = [down, -0.72, pz];
    still.put(PipePaint, Building.pipe([[ux, uy, uz], [ux + 0.2, uy, uz], [ux + 0.2, ay, uz], [ux + 0.2, ay, pz], [down, ay, pz], [down, y, pz], [x, y, pz], [x, y, jz], [jx - 0.31, y, jz]], r, 0.11));
    still.put(Galvanized, disc(0.075, -0.22, 0.02).alongX().move(this.left, ay, pz));
    // Grooved couplings.
    for (const [cx, cy, cz, way] of [[ux + 0.2, 0.36, uz, 'y'], [down, -0.45, pz, 'y'], [jx - 0.36, y, jz, 'x']]) {
      const ring = disc(r + 0.016, -0.028, 0.028, { bore: r - 0.002, bevel: 0.004 });
      still.put(Casting, (way === 'y' ? ring.alongY() : ring.alongX()).move(cx, cy, cz));
    }
    this.rupture = new Part(this.root);
    this.rupture.put(Tag, disc(0.068, -0.31, -0.13, { bevel: 0.006, segments: 6 }).alongX().move(jx, y, jz));
    this.rupture.put(Zinc, disc(0.012, 0.05, 0.1).alongY().move(jx - 0.22, y, jz));
    still.put(Casting, disc(0.058, -0.14, -0.09).alongX().move(jx, y, jz));
    this.plainEnd = new Part(this.root).put(PipePaint, disc(r, -0.32, -0.1).alongX().move(jx, y, jz));
    this.ruptureAt = [jx - 0.22, y, jz];
    // Where it bursts, when it does, and what comes out.
    this.burstAt = [down, -0.72, pz];
    this.spray = new Part(this.root);
    const lines = new Shapes.Shape();
    for (let k = 0; k < 90; ++k) { const a = k * 2.4, s = 0.12 + 0.5 * ((k * 0.618) % 1), t = 0.35 * ((k * 0.377) % 1) + 0.02; lines.lines.push(0, 0, 0.04, s * Math.cos(a) * 0.45, -0.1 - t, 0.04 + s); }
    this.spray.put(Building.Spray, lines);
  }

  // ---- Where the elevator has it. ----

  poseWorks(lift) {
    if (this.slowing) for (const name of ['slowUp', 'slowDown']) this.lamps[`vane-${name}`].glow = lift.seen[name] ? 0.9 : 0;
    const y = lift.hydraulics, press = Math.max(0, this.bufferTop - (y.h - Hydraulics.Bolster));
    for (const { x, spring, cap, foot } of this.buffers) {
      const top = this.bufferTop - press;
      spring.local = [1, 0, 0, 0, 0, top - 0.012 - foot, 0, 0, 0, 0, 1, 0, x, foot, this.middle[1], 1];
      cap.at(x, top, this.middle[1]);
    }
    this.canOil.at(this.canAt[0], Building.Pit + 0.01 + Math.min(0.185, y.inCan / 0.021), this.canAt[1]);
    this.canOil.visible = y.inCan > 1e-6;
    this.rupture.visible = y.settings.rupture;
    this.plainEnd.visible = !y.settings.rupture;
    this.spray.visible = y.settings.burst && y.line > 2 * Hydraulics.Psi;
    const force = Math.min(1.6, 0.3 + Math.sqrt(y.line / (150 * Hydraulics.Psi)));
    this.spray.local = [force, 0, 0, 0, 0, 1, 0, 0, 0, 0, force, 0, ...this.burstAt, 1];
  }

  // ---- Names, and the places to look from. ----

  // Those of the whole, from afar.
  labels(lift) {
    const h = lift.hydraulics.h, [mx, mz] = this.middle, { cab, rails, room } = this, out = [];
    const add = (text, at, tone) => out.push({ text, at, tone });
    add('car', [cab.x1, h + 1.3, cab.z2]);
    add('car frame', [cab.x0 - 0.07, h + 2.66, mz + 0.1]);
    add('guide rail', [rails[1], 5.9, mz]);
    this.floors.forEach((y, k) => add(`${Elevator.Names[k]} floor`, [-0.9, y + 0.02, -1.2]));
    add('plunger', [mx, Math.max(-0.95, h - 1.2), mz + 0.07]);
    add('cylinder', [mx + 0.1, -2.7, mz]);
    add('cased hole', [mx + 0.19, -4.2, mz]);
    add('buffer', [this.buffers[1].x, -0.8, mz + 0.06]);
    add('controller', room.cabinetAt);
    if (this.taped) add('steel tape', [this.taped.x, 4.6, this.taped.z]);
    add('power unit', room.unitAt);
    add('traveling cable', [this.cable.x, Math.max(-1, (this.cable.from + h - 0.25 - this.cable.length) / 2), this.cable.z]);
    return out;
  }
  pitLabels(lift) {
    const h = lift.hydraulics.h, [mx, mz] = this.middle, [jx, head, jz] = this.head, out = [];
    const add = (text, at, tone) => out.push({ text, at, tone });
    add('plunger', [mx + 0.06, Math.min(-0.65, h - 0.5), mz + 0.03]);
    add('packing gland', [jx + 0.08, head - 0.01, jz + 0.03]);
    add('cylinder head', [jx + 0.14, head - 0.06, jz + 0.04]);
    if (lift.hydraulics.settings.rupture) add(lift.hydraulics.ruptured > 0.5 ? 'rupture valve: shut' : 'rupture valve', this.ruptureAt, lift.hydraulics.ruptured > 0.5 ? 'open' : undefined);
    add('drip can', [this.canAt[0], Building.Pit + 0.15, this.canAt[1] + 0.08]);
    add('spring buffer', [this.buffers[1].x + 0.05, -0.85, mz]);
    add('spring buffer', [this.buffers[0].x - 0.05, -0.85, mz]);
    add(lift.hydraulics.settings.burst ? 'oil line: burst' : 'oil line', lift.hydraulics.settings.burst ? this.burstAt : this.lineAt, lift.hydraulics.settings.burst ? 'open' : undefined);
    add(lift.settings.pitStop ? 'pit stop switch: pushed' : 'pit stop switch', this.pitStopAt, lift.settings.pitStop ? 'open' : undefined);
    add('ladder', this.ladderAt);
    if (this.taped) add('tape’s spring', this.taped.springAt);
    add('guide shoe rollers', [this.rails[1], h - 0.52, mz]);
    return out;
  }
  switchLabels(lift, at) {
    if (!this.slowing) return super.switchLabels(lift, at);
    const { x, y, lanes } = this.slowing, vanes = this.slowVanes.map(({ title, from, to, lane }) => ({ text: title, at: [this.rails[0] - 0.02, (from + to) / 2, lane] }));
    return [...super.switchLabels(lift, at), { text: 'slowdown switches', at: [x, lift.h + y, lanes.slowDown] }, ...vanes.filter((v) => Math.abs(v.at[1] - at[1]) < 1.3)];
  }
  ownLabels(lift, [x, h], distance) {
    const { room } = this;
    if (x < room.x1 + 0.1) {
      const { cx, half } = room.cabinet;
      if (distance < 3.2 && x > cx - half - 0.1 && h > 0.6) return room.cabinetLabels(lift);
      if (distance < 1.3 && Math.hypot(x - room.valveAt[0], h - room.valveAt[1]) < 0.35) return room.valveLabels(lift);
      return room.labels(lift);
    }
    return h < -1.4 ? this.labels(lift) : h < -0.2 ? this.pitLabels(lift) : null;
  }

  places(lift) {
    const { room } = this, [mx, mz] = this.middle, [vx, vy] = room.valveAt, { cx, foot, top } = room.cabinet, down = -this.works.cylinderFoot / 2;
    return {
      ...this.commonPlaces(lift),
      jack: { at: [mx, -down - 0.15, mz], wide: 1.6, high: down + 0.58, turn: 0.3, rise: 0.05 },
      unit: { at: [room.unit.u + 0.12, 0.74, room.unit.cz], wide: 1.05, high: 0.86, turn: 0.3, rise: 0.16 },
      valve: { at: [vx - 0.05, vy + 0.03, room.unit.cz + 0.38], wide: 0.32, high: 0.16, turn: 0.12, rise: 0.12 },
      controller: { at: [cx, (foot + top) / 2, room.cabinet.face], wide: 0.5, high: 0.76, turn: 0.1, rise: 0.06 },
      ...(room.boards ? { boards: { at: [...room.boards.middle.slice(0, 2), room.cabinet.face], wide: 0.52, high: 0.25, turn: 0, rise: 0 } } : {}),
    };
  }

  static Spray = { color: [0.6, 0.4, 0.1], ink: [0.85, 0.6, 0.2, 0.55] };
}
