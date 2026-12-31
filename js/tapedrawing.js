'use strict';

// The steel tape as it hangs in the hoistway beside the car's left rail, on the side
// the landings are, its face to the car: its holes, the magnets on it at each landing,
// the spring that keeps it taut, and the head on the car's top that slides along it,
// clear in front so that the magnets can be seen going by behind the sensors.
class TapeDrawing {
  static Half = 0.04;
  static Magnet = 0.012;  // across
  // The middle of each lane from the tape's own, and of its holes, to the right as it is
  // looked at from the car.
  static Lanes = { up: -0.032, four: -0.032, one: -0.0185, zone: 0.007, two: 0.0205, down: 0.034 };
  static Holes = -0.006;
  // How far before the rail its middle is, how high on the car the head's middle sensor
  // is, unless the building has it lower, and how far the head goes to either side.
  static Aside = 0.2;
  static At = Cab.Height + 0.62;
  static Reach = 0.15;
  // What the sensors are called on the head and in the labels.
  constructor(building, tape) {
    const { box, disc, coil, tube } = Shapes, P = Hoistway.Paint, { root, car, rails, middle: [, mz], pit, floors, cab } = building, { Half, Lanes, Magnet, Reach, Holes } = TapeDrawing;
    const x = (this.x = rails[0] + 0.014), z = (this.z = mz - TapeDrawing.Aside), At = (this.up = building.headAt), foot = pit + 0.62, head = building.railTop - 0.02, still = new Part(root);
    this.tape = tape;
    this.floors = floors;
    // Laid out as it is looked at, across, up and out from the tape, and turned to the car.
    const turned = (s) => s.map((v) => this.place(v), ([a, b, c]) => [c, b, -a]), out = (part, material, ...shapes) => part.put(material, ...shapes.map(turned));
    // The tape, and the holes that are counted: 3/8 in. long, every 3/4 in.
    out(still, P.TapeSteel, box(-Half, foot, -0.0008, Half, head, 0, 0));
    const holes = [], pitch = 0.75 * Tape.Inch, tall = 0.375 * Tape.Inch;
    for (let y = foot + 0.05; y < head - 0.05; y += pitch) holes.push([Holes - 0.0025, y, Holes + 0.0025, y + tall]);
    out(still, P.Hole, Displays.flat(holes, 0.0003));
    // What it hangs from, and the spring under it, each on an arm: a strap across the
    // front of the rail's flange, bolted there, that comes forward and goes out behind it.
    const arm = (y) => still.put(P.Zinc, box(rails[0] - 0.043, y - 0.02, mz - 0.055, rails[0] - 0.038, y + 0.02, mz - 0.012, 0.001), box(rails[0] - 0.043, y - 0.02, mz - 0.06, x - 0.007, y + 0.02, mz - 0.055, 0.001),
      box(x - 0.012, y - 0.02, z - Half - 0.006, x - 0.007, y + 0.02, mz - 0.055, 0.001), disc(0.0075, rails[0] - 0.038, rails[0] - 0.031, { segments: 6 }).alongX().move(0, y, mz - 0.032));
    arm(head - 0.02);
    out(still, P.Zinc, box(-Half - 0.004, head - 0.05, -0.0075, Half + 0.004, head, 0.004, 0.001), ...[-0.02, 0.02].map((a) => disc(0.006, 0.004, 0.009, { segments: 6 }).move(a, head - 0.025)));
    const low = pit + 0.36;
    arm(low);
    out(still, P.Zinc, box(-Half - 0.004, foot - 0.03, -0.004, Half + 0.004, foot + 0.02, 0.004, 0.001), box(-0.018, low + 0.016, -0.012, 0.018, low + 0.02, 0.016, 0.0008), disc(0.004, low - 0.06, foot - 0.02, { segments: 12 }).alongY());
    out(still, P.Bright, coil(0.014, 0.0024, foot - 0.03 - low - 0.02, 12, 12).alongY().move(0, low + 0.02));
    this.springAt = [x + 0.015, (low + foot) / 2, z];

    // The magnets, each landing's together so that they can be gone.
    this.magnets = floors.map((_, floor) => {
      const part = new Part(root);
      for (const m of tape.magnets.filter((one) => one.floor === floor)) {
        const a = Lanes[m.lane], y = At + m.at;
        out(part, P[m.lane === 'zone' ? 'ZoneMagnet' : m.lane === 'up' || m.lane === 'down' ? 'SlowMagnet' : 'PresetMagnet'], box(a - Magnet / 2, y - m.long / 2, 0, a + Magnet / 2, y + m.long / 2, 0.004, 0.0006));
      }
      return part;
    });

    // The head: nylon guides over the tape's edges at either end, and between
    // them the sensors on a board, behind a clear cover.
    const f = 0.009, wide = (this.wide = Half + 0.012);
    for (const s of [-1, 1]) {
      out(car, P.Nylon, box(-Half - 0.007, At + s * Reach - 0.016, -0.007, Half + 0.007, At + s * Reach + 0.016, 0.009, 0.002));
      out(car, P.GrayPaint, box(-wide, At + s * Reach - 0.02, f, wide, At + s * Reach + 0.02, f + 0.03, 0.002), box(s * (wide - 0.003) - 0.003, At - Reach, f, s * (wide - 0.003) + 0.003, At + Reach, f + 0.03, 0.001));
    }
    // It is bolted to a bar that two straps hold off the front of the car's upright.
    const side = z + wide, back = mz - 0.1, a = x + 0.012, b = x + 0.036, post = cab.x0 - 0.087, strap = 0.0045;
    car.put(P.Zinc, box(a, 2.43, side, b, At + 0.1, side + strap, 0.0008), ...[At - 0.09, At + 0.06].map((y) => disc(0.006, side + strap, side + strap + 0.005, { segments: 6 }).move((a + b) / 2, y)));
    for (const y of [2.44, 2.6]) {
      car.put(P.Zinc, box(a, y, side + strap, post + 0.004, y + 0.035, side + 2 * strap, 0.0008), box(post, y, side + strap, post + 0.004, y + 0.035, back, 0.0008), box(post, y, back - 0.004, post + 0.024, y + 0.035, back, 0.0008));
      car.put(P.Zinc, disc(0.0065, back - 0.009, back - 0.004, { segments: 6 }).move(post + 0.0145, y + 0.0175), disc(0.006, side + 2 * strap, side + 2 * strap + 0.005, { segments: 6 }).move((a + b) / 2, y + 0.0175));
    }
    this.cover = new Part(car);
    out(this.cover, P.HeadClear, box(-wide + 0.006, At - Reach + 0.02, f + 0.027, wide - 0.006, At + Reach - 0.02, f + 0.028, 0.0004));
    this.lamps = {};
    this.sensorsAt = {};
    for (const [name, { lane, at }] of Object.entries(tape.sensors)) {
      const sx = Lanes[lane], sy = At + at;
      out(car, P.BlackSteel, box(sx - 0.0055, sy - 0.011, f, sx + 0.0055, sy + 0.011, f + 0.012, 0.001));
      out(car, (this.lamps[name] = Look.lamp([1, 0.4, 0.1])), disc(0.0036, f + 0.012, f + 0.015, { segments: 14 }).move(sx, sy + 0.004));
      out(car, P.WhitePlastic, Displays.print(name, sx, sy - 0.0045, 0.0052, f + 0.0122));
      this.sensorsAt[name] = this.place([sx, sy, f + 0.02]);
    }
    // The two that count the holes.
    const hy = At + 0.058;
    out(car, P.BlackSteel, box(Holes - 0.006, hy - 0.014, f, Holes + 0.006, hy + 0.014, f + 0.01, 0.001));
    this.counting = [1, -1].map((s) => {
      const lamp = Look.lamp([0.2, 0.9, 0.3]);
      out(car, lamp, disc(0.0028, f + 0.01, f + 0.0125, { segments: 12 }).move(Holes, hy + 0.0065 * s));
      return lamp;
    });
    this.countingAt = this.place([Holes, hy, f + 0.02]);
    // Its cable, down to the car's roof and across it.
    const under = At - Reach - 0.018, roof = Cab.Height + 0.04;
    car.put(P.Insulator, tube([[x + f + 0.015, under, z + 0.02], [x + f + 0.018, Math.max(roof + 0.02, under - 0.08), z + 0.02], [cab.x0 - 0.05, roof + 0.03, z + 0.02], [cab.x0 + 0.03, roof, z + 0.02], [cab.x0 + 0.16, roof, z + 0.05]], 0.0045, 10));
    this.at = this.place([0, At, f + 0.03]);
  }
  // Where something is that is so far across the tape, so high and so far out from it.
  place([a, b, c]) { return [this.x + c, b, this.z - a]; }

  pose(lift) {
    const { settings: s, seen, controller, h } = lift, { live } = controller, on = seen.tape || {};
    for (const [name, lamp] of Object.entries(this.lamps)) lamp.glow = live && on[name] ? 1 : 0;
    this.magnets.forEach((part, floor) => { part.visible = String(floor) !== s.gone; });
    // The two are a quarter of the holes' spacing apart, so that which comes
    // first tells which way it is going.
    const step = ((Math.floor(h / Tape.Count) % 4) + 4) % 4;
    this.counting.forEach((lamp, k) => { lamp.glow = live && !s.blind && (step + k) % 4 < 2 ? 0.9 : 0; });
  }

  labels(lift, at) {
    const { h, settings: s } = lift, { up: At } = this, { Lanes, Half } = TapeDrawing, on = lift.seen.tape || {}, out = [];
    for (const [name, [sx, sy, sz]] of Object.entries(this.sensorsAt)) {
      const dead = s.dead === name;
      out.push({ text: `${name}, ${Tape.Sensors[name].title}${dead ? ': dead' : ''}`, at: [sx, h + sy, sz], tone: dead ? 'open' : on[name] ? 'made' : undefined });
    }
    out.push({ text: s.blind ? 'hole counters: not reading' : 'hole counters', at: [this.countingAt[0], h + this.countingAt[1], this.countingAt[2]], tone: s.blind ? 'open' : undefined });
    const named = { zone: 'level and door zone magnet', up: 'up slowdown magnet', down: 'down slowdown magnet', one: 'position magnet', two: 'position magnet', four: 'position magnet' };
    for (const m of this.tape.magnets) if (String(m.floor) !== s.gone && Math.abs(At + m.at - at[1]) < 1.3 && Math.abs(m.at - h) > 0.25) out.push({ text: `${named[m.lane]}, ${Elevator.Names[m.floor]} floor`, at: this.place([Lanes[m.lane], At + m.at, 0.004]) });
    // Over the head, if that is in view: the cab may hide what is under it.
    out.push({ text: 'steel tape', at: this.place([-0.75 * Half, Math.abs(at[1] - h - At) < 0.9 ? h + At + 0.21 : at[1] - 0.3, 0]) });
    return out;
  }
}
