'use strict';

// The building of the elevator with no machine room: the hoistway and nothing over it.
// The ropes go down from the machine by the car's left side, under the car from one
// corner to the other by two sheaves, and up by its right side to where they are made
// fast; and from the machine's other side down round a sheave on the counterweight,
// and up again. The car hangs by its middle, since they cross under it there.
class MrlBuilding extends TractionBuilding {
  static Headroom = 4.1;
  // Of the car's floor, how high its sheaves are, and of the counterweight's foot, its.
  static Under = -0.43;
  static Over = TractionBuilding.CounterHeight + 0.2;
  // How far before the rails the ropes come down by the car, and behind them they go up.
  static Aside = 0.28;
  static Pitch = 0.014;  // from one rope to the next
  // The counterweight's rails, from its middle.
  static Gauge = 0.545;

  constructor(kind, lift = new MrlLift(kind.key)) { super(kind, lift); }

  // Where the frame that all of it stands on starts, on the ends of the rails.
  get roomFloor() { return this.top - 0.95; }
  get railTop() { return this.roomFloor; }
  // The tape's head is just over the cab's roof, for the rails and the tape end lower than
  // the others' do; and the roller switches are past the ropes that come down there.
  get headAt() { return Cab.Height + 0.22; }
  static Cams = { long: { ...TractionBuilding.Cams.long, aside: 0.36 } };
  get highest() { return this.top + 0.25; }
  get counterZ() { return this.middle[1] - MrlBuilding.Aside; }
  get ropeLanes() { return Array.from({ length: Gearless.Ropes }, (_, k) => (k - (Gearless.Ropes - 1) / 2) * MrlBuilding.Pitch); }
  // Two buffers under the car, the ropes going between them.
  get carBuffers() { const [mx, mz] = this.middle; return [[mx - 0.6, mz], [mx + 0.6, mz]]; }
  // The cabinet's middle: beside the top landing's door, across from the hall buttons.
  get cabinetX() { return -Math.sign(this.scenes[0].callAt) * (Entrance.Half + 0.56); }

  // Where the ropes come down to the car, where they go up from it and are made fast, where
  // they come down to the counterweight, and where they go up from that: from above.
  layLines() {
    const { cab, middle: [, mz], rails } = this, r = Gearless.Sheave, d = MrlBuilding.Aside;
    this.counterX = rails[0] - 0.39;
    this.lead = [this.counterX + r, this.counterZ];
    this.drop = [this.lead[0] + 2 * r, mz - d];
    this.anchor = [cab.x1 + cab.x0 - this.drop[0], mz + d];
    this.last = [this.counterX - r, this.counterZ];
    // How the way under the car is turned from straight across.
    const [dx, dz] = [this.anchor[0] - this.drop[0], this.anchor[1] - this.drop[1]], long = Math.hypot(dx, dz);
    this.under = { long, u: [dx / long, dz / long] };
  }
  build(behind) {
    this.layLines();
    super.build(behind);
    this.openWall();
  }
  buildRoom(behind) { return new MrlRoom(this, behind); }

  // The top landing's wall again, with an opening for the cabinet.
  openWall() {
    const { plate, rect } = Shapes, { Block, Plaster } = Hoistway.Paint, scene = this.scenes[this.scenes.length - 1], { walls, wall: [x0, x1] } = scene, { foot, top, wide } = MrlRoom.Cabinet, H = Entrance.Height, w = Entrance.Half + 0.05, x = this.cabinetX;
    const hole = rect(x - wide / 2, foot, x + wide / 2, top);
    for (const material of [Block, Plaster]) walls.shapes.delete(material);
    walls.put(Block, plate(rect(x0, -0.5, x1, H + 0.98), -0.25, -0.078, { holes: [rect(-w, -0.035, w, H + 0.05), hole], bevel: 0.002 }));
    walls.put(Plaster, plate([[x0, 0], [-w, 0], [-w, H + 0.05], [w, H + 0.05], [w, 0], [x1, 0], [x1, H + 0.98], [x0, H + 0.98]], -0.262, -0.25, { holes: [hole] }));
  }

  // The left rail's brackets go round in front of the counterweight as the geared one's do,
  // but that stands nearer the landing here.
  bracket(still, k, wall, foot, y) {
    if (k) { super.bracket(still, k, wall, foot, y); return; }
    const { box } = Shapes, zr = this.middle[1], z = this.counterZ, x = foot - 0.145, P = Hoistway.Paint;
    still.put(P.GrayPaint, box(x - 0.01, y, z - 0.7, x, y + 0.09, z + 0.7, 0.001), ...[-0.7, 0.69].map((dz) => box(wall, y, z + dz, x, y + 0.09, z + dz + 0.01, 0.001)), ...[-0.09, 0.08].map((dz) => box(x, y, zr + dz, foot, y + 0.09, zr + dz + 0.01, 0.001)));
  }

  // ---- The counterweight. ----

  // Shorter from front to back and thicker than the geared one's, with its sheave over it.
  buildCounterweight() {
    const { box, disc } = Shapes, P = Hoistway.Paint, still = new Part(this.root), { counterX: x, counterZ: zr, pit, railTop: top } = this, G = MrlBuilding.Gauge, H = TractionBuilding.CounterHeight;
    for (const s of [-1, 1]) {
      const b = (a, c, w) => box(x - w, pit, Math.min(zr + s * a, zr + s * c), x + w, top, Math.max(zr + s * a, zr + s * c), 0.001);
      still.put(P.RailSteel, b(G, G + 0.01, 0.035), b(G - 0.04, G, 0.006));
      for (let y = pit + 0.5; y < top; y += 1.45) still.put(P.GrayPaint, box(this.left, y, zr + s * (G + 0.01) - 0.005, x + 0.05, y + 0.09, zr + s * (G + 0.01) + 0.005, 0.001));
    }
    const w = (this.counterweight = new Part(this.root));
    for (const s of [-1, 1]) {
      const z = zr + s * 0.435;
      w.put(P.CounterFrame, box(x - 0.095, 0, z - 0.03, x + 0.095, H, z + 0.03, 0.002));
      for (const y of [0.09, H - 0.09]) w.put(P.Casting, box(x - 0.045, y - 0.06, Math.min(z, z + s * 0.09), x + 0.045, y + 0.06, Math.max(z, z + s * 0.09), 0.003));
    }
    for (const [y0, y1] of [[0, 0.14], [H - 0.17, H]]) for (const s of [-1, 1]) w.put(P.CounterFrame, box(x + s * 0.095 - (s > 0 ? 0.012 : 0), y0, zr - 0.43, x + s * 0.095 + (s > 0 ? 0 : 0.012), y1, zr + 0.43, 0.002));
    w.put(P.CounterFrame, box(x - 0.083, 0, zr - 0.41, x + 0.083, 0.02, zr + 0.41), box(x - 0.09, -0.03, zr - 0.12, x + 0.09, 0, zr + 0.12, 0.002));
    for (let k = 0; k < 17; ++k) w.put(P.Weight, box(x - 0.089, 0.15 + 0.118 * k, zr - 0.402, x + 0.089, 0.15 + 0.118 * k + 0.115, zr + 0.402, 0.005));
    for (const s of [-1, 1]) w.put(P.Zinc, disc(0.012, 0, 0.26).alongY().move(x, 2.156, zr + s * 0.3), disc(0.024, 2.156, 2.176, { segments: 6 }).alongY().move(x, 0, zr + s * 0.3));
    // Its sheave, between plates bolted to its head.
    this.counterSheave = this.idler(w, [x, MrlBuilding.Over, zr], H - 0.15);
  }

  // A sheave that only leads the ropes, between two plates that go so far up or down.
  // Gives back the part that turns.
  idler(part, [x, y, z], to, turn = null) {
    const { box, disc, plate, circle, lathe } = Shapes, P = Hoistway.Paint, r = Gearless.Sheave, { cos, sin } = Math, lanes = this.ropeLanes, wide = lanes[lanes.length - 1] + 0.012, rope = Gearless.RopeDiameter / 2;
    const frame = new Part(part), wheel = new Part(frame);
    if (turn) { const [c, s] = turn; frame.local = [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, x, y, z, 1]; } else frame.at(x, y, z);
    const rim = [[0.8 * r, -wide], [r + 0.006, -wide]];
    for (const at of lanes) rim.push([r + 0.004, at - 0.0055], [r - rope, at - 0.002], [r - rope, at + 0.002], [r + 0.004, at + 0.0055]);
    rim.push([r + 0.006, wide], [0.8 * r, wide], [0.8 * r, -wide]);
    wheel.put(P.Casting, lathe(rim, 64, 0.2), plate(circle(0, 0, 0.82 * r, 48), -0.009, 0.009, { holes: Array.from({ length: 4 }, (_, k) => circle(0.5 * r * cos(1.5708 * k), 0.5 * r * sin(1.5708 * k), 0.2 * r, 20)) }), disc(0.034, -wide - 0.004, wide + 0.004));
    wheel.put(P.Tag, box(0.84 * r, -0.006, wide, r + 0.004, 0.006, wide + 0.0012, 0.0003));
    const low = Math.min(-0.05, to - y), high = Math.max(0.05, to - y);
    for (const s of [-1, 1]) frame.put(P.GrayPaint, box(-0.05, low, s > 0 ? wide + 0.012 : -wide - 0.02, 0.05, high, s > 0 ? wide + 0.02 : -wide - 0.012, 0.002)).put(P.Zinc, disc(0.018, s > 0 ? wide + 0.02 : -wide - 0.03, s > 0 ? wide + 0.03 : -wide - 0.02, { segments: 6 }));
    frame.put(P.Bright, disc(0.0125, -wide - 0.02, wide + 0.02));
    return wheel;
  }

  // ---- Under the car. ----

  // In place of a hitch over the car, its two sheaves, and the ropes under it from one to
  // the other.
  buildHitch() {
    const { tube, box } = Shapes, P = Hoistway.Paint, { car, under: { long, u }, drop, anchor } = this, r = Gearless.Sheave, y = MrlBuilding.Under, { PI, cos, sin } = Math;
    const at = (d) => [drop[0] + u[0] * d, drop[1] + u[1] * d], [lx, lz] = at(r), [rx, rz] = at(long - r);
    this.carSheaves = [[lx, lz], [rx, rz]].map(([x, z]) => this.idler(car, [x, y, z], -0.16, u));
    this.carSheavesAt = [[lx, y, lz], [rx, y, rz]];
    const quarter = (from) => Array.from({ length: 13 }, (_, k) => from + (k * PI) / 24);
    const way = [...quarter(PI).map((a) => [r + r * cos(a), y + r * sin(a)]), ...quarter(1.5 * PI).map((a) => [long - r + r * cos(a), y + r * sin(a)])];
    this.ropesUnder = new Part(car).put(P.Rope, ...this.ropeLanes.map((lane) => tube(way.map(([d, h]) => { const [x, z] = at(d); return [x - u[1] * lane, h, z + u[0] * lane]; }), Gearless.RopeDiameter / 2, 8)));
    // Marks across them, that go by as it runs.
    const m = Gearless.RopeDiameter / 2 + 0.0008, half = this.ropeLanes[this.ropeLanes.length - 1] + m;
    this.underMarks = { from: at(r), length: long - 2 * r, y: y - r, parts: Array.from({ length: 6 }, () => new Part(car).put(P.WhitePlastic, box(-0.012, -m, -half, 0.012, m, half, 0.0005))) };
  }

  // ---- The ropes. ----

  // Each run's a unit long, to be drawn out from one end to the other. Down to the car
  // every rope has a way of its own, for they turn a little on it.
  buildLines() {
    const { tube, box } = Shapes, P = Hoistway.Paint, { room } = this, lanes = this.ropeLanes, r = Gearless.RopeDiameter / 2, { upright } = Hoistway, options = { segments: 8, bevel: 0 }, z = this.drop[1], u = this.under.u;
    const line = (...at) => new Part(this.root).put(P.Rope, ...at.map(([x, dz]) => upright(r, 0, 1, x, dz, options)));
    this.ropes = {
      round: new Part(this.root).put(P.Rope, ...lanes.map((dz) => tube(room.round.map(([x, y]) => [x, y, z + dz]), r, 8))),
      down: lanes.map(() => line([0, 0])), up: line(...lanes.map((lane) => [0, lane])), lead: line(...lanes.map((lane) => [0, lane])), last: line(...lanes.map((lane) => [0, lane])),
    };
    const around = Array.from({ length: 25 }, (_, k) => [Gearless.Sheave * Math.cos(Math.PI + (k * Math.PI) / 24), Gearless.Sheave * Math.sin(Math.PI + (k * Math.PI) / 24)]);
    this.ropes.counter = new Part(this.counterweight).at(this.counterX, MrlBuilding.Over, this.counterZ).put(P.Rope, ...lanes.map((dz) => tube(around.map(([x, y]) => [x, y, dz]), r, 8)));
    this.chalk = Array.from({ length: 5 }, () => new Part(this.root).put(P.WhitePlastic, box(-r - 0.0008, -0.012, z + lanes[0] - r - 0.0008, r + 0.0008, 0.012, z + lanes[lanes.length - 1] + r + 0.0008, 0.0005)));
    this.turned = lanes.map((lane) => [-u[1] * lane, u[0] * lane]);
    this.buildGovernorRope();
  }

  poseRopes(y, h, foot) {
    const { down, up, lead, last, round, counter } = this.ropes, there = !y.settings.ropes, { room, drop, anchor, chalk, underMarks: marks } = this, r = Gearless.Sheave, lanes = this.ropeLanes;
    for (const part of [...down, up, lead, last, round, counter, this.ropesUnder, ...chalk, ...marks.parts]) part.visible = there;
    const run = (part, [x0, y0, z0], [x1, y1, z1]) => { part.local = [1, 0, 0, 0, x1 - x0, y1 - y0, z1 - z0, 0, 0, 0, 1, 0, x0, y0, z0, 1]; };
    const high = room.sheaveAt[1], low = h + MrlBuilding.Under, at = foot + MrlBuilding.Over, end = this.roomFloor + MrlRoom.Beam - 0.12;
    down.forEach((part, k) => run(part, [drop[0] + this.turned[k][0], low, drop[1] + this.turned[k][1]], [drop[0], high, drop[1] + lanes[k]]));
    run(up, [anchor[0], low, anchor[1]], [anchor[0], end + 0.03, anchor[1]]);
    run(lead, [this.lead[0], at, this.lead[1]], [this.lead[0], high, this.lead[1]]);
    run(last, [this.last[0], at, this.last[1]], [this.last[0], end, this.last[1]]);
    // The ropes go twice as far as the car, and by each sheave that hangs on them as far.
    const { path } = room, turn = (s, length) => ((s % length) + length) % length;
    chalk.forEach((mark, k) => { const [x, yy, a] = path.at(turn(2 * y.rope + (k * path.length) / chalk.length, path.length)); mark.at(x, yy, 0, a); });
    for (const wheel of this.carSheaves) wheel.at(0, 0, 0, -y.rope / r);
    this.counterSheave.at(0, 0, 0, y.w / r);
    const [c, s] = this.under.u, n = marks.parts.length;
    marks.parts.forEach((part, k) => { const d = marks.length - turn(y.rope + (k * marks.length) / n, marks.length); part.local = [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, marks.from[0] + c * d, marks.y, marks.from[1] + s * d, 1]; });
  }

  // ---- Names, and the places to look from. ----

  ropesAt(h) { return [this.drop[0], (h + this.roomFloor) / 2 + 0.6, this.drop[1]]; }
  topLabels(lift) { return Hoistway.prototype.topLabels.call(this, lift); }
  underLabels(lift) {
    const { h } = lift, [[lx, y, lz], [rx, , rz]] = this.carSheavesAt, [mx, mz] = this.middle;
    return [
      { text: 'sheave under the car', at: [lx, h + y, lz + 0.05] }, { text: 'sheave under the car', at: [rx, h + y, rz + 0.05] },
      ...(lift.works.settings.ropes ? [] : [{ text: 'ropes, crossing under its middle', at: [mx, h + y - Gearless.Sheave, mz] }]),
      { text: 'car’s oil buffer', at: [mx - 0.53, -1.1, mz] }, { text: 'car’s oil buffer', at: [mx + 0.67, -1.1, mz] },
    ];
  }

  ownLabels(lift, [x, h, z], distance, eye) {
    if (this.room.regarded({ target: [x, h, z], eye, distance }) > 0.5) return this.room.controllerLabels(lift);
    // Under the car's middle, which its safeties are to the right of.
    if (h > -0.3 && Math.abs(h - lift.h + 0.45) < 0.3 && x < this.cab.x1 - 0.45 && x > this.rails[0] && distance < 5) return this.underLabels(lift);
    return super.ownLabels(lift, [x, h, z], distance, eye);
  }

  places(lift) {
    const [mx, mz] = this.middle;
    return { ...super.places(lift), under: { at: [mx, lift.h - 0.42, mz], wide: 1.3, high: 0.5, turn: 0.3, rise: -0.16, rides: true } };
  }
}
