'use strict';

// The steel tape as it hangs in the hoistway beside the car's left rail: its
// holes, the magnets on it at each landing, the spring that keeps it taut, and
// the head on the car that slides along it, clear in front so that the
// magnets can be seen going by behind the sensors.
class TapeDrawing {
  static Half = 0.04;
  static Magnet = 0.012;  // across
  // The middle of each lane from the tape's own, and of its holes.
  static Lanes = { up: -0.032, four: -0.032, one: -0.0185, zone: 0.007, two: 0.0205, down: 0.034 };
  static Holes = -0.006;
  // How high on the car the head's middle sensor is, and how far it goes to
  // either side.
  static At = 2.0;
  static Reach = 0.15;
  // What the sensors are called on the head and in the labels.
  constructor(building, tape) {
    const { box, disc, coil } = Shapes, P = Hoistway.Paint, { root, car, rails, middle: [, mz], pit, top, floors, cab } = building, { Half, Lanes, Magnet, At, Reach } = TapeDrawing;
    const x = (this.x = rails[0] - 0.012), z = (this.z = mz + 0.2), foot = pit + 0.62, head = top - 0.12, still = new Part(root);
    this.tape = tape;
    this.floors = floors;
    // The tape, and the holes that are counted: 3/8 in. long, every 3/4 in.
    still.put(P.TapeSteel, box(x - Half, foot, z - 0.0008, x + Half, head, z, 0));
    const holes = [], pitch = 0.75 * Tape.Inch, tall = 0.375 * Tape.Inch;
    for (let y = foot + 0.05; y < head - 0.05; y += pitch) holes.push([x + TapeDrawing.Holes - 0.0025, y, x + TapeDrawing.Holes + 0.0025, y + tall]);
    still.put(P.Hole, Displays.flat(holes, z + 0.0003));
    // What it hangs from, and the spring under it, each on an arm from the rail.
    const arm = (y) => still.put(P.Zinc, box(x - Half - 0.012, y - 0.02, z - 0.012, x + Half + 0.006, y + 0.02, z - 0.007, 0.001), box(rails[0] - 0.052, y - 0.02, mz + 0.045, rails[0] - 0.047, y + 0.02, z - 0.007, 0.001), box(rails[0] - 0.052, y - 0.02, mz + 0.045, rails[0] - 0.02, y + 0.02, mz + 0.05, 0.001));
    arm(head - 0.02);
    still.put(P.Zinc, box(x - Half - 0.004, head - 0.05, z - 0.004, x + Half + 0.004, head, z + 0.004, 0.001), ...[-0.02, 0.02].map((dx) => disc(0.006, z + 0.004, z + 0.009, { segments: 6 }).move(x + dx, head - 0.025)));
    const low = pit + 0.36;
    arm(low);
    still.put(P.Zinc, box(x - Half - 0.004, foot - 0.03, z - 0.004, x + Half + 0.004, foot + 0.02, z + 0.004, 0.001), disc(0.004, low - 0.06, foot - 0.02, { segments: 12 }).alongY().move(x, 0, z));
    still.put(P.Bright, coil(0.014, 0.0024, foot - 0.03 - low - 0.02, 12, 12).alongY().move(x, low + 0.02, z));
    this.springAt = [x, (low + foot) / 2, z + 0.015];

    // The magnets, each landing's together so that they can be gone.
    this.magnets = floors.map((_, floor) => {
      const part = new Part(root);
      for (const m of tape.magnets.filter((one) => one.floor === floor)) {
        const mx = x + Lanes[m.lane], y = At + m.at;
        part.put(P[m.lane === 'zone' ? 'ZoneMagnet' : m.lane === 'up' || m.lane === 'down' ? 'SlowMagnet' : 'PresetMagnet'], box(mx - Magnet / 2, y - m.long / 2, z, mx + Magnet / 2, y + m.long / 2, z + 0.004, 0.0006));
      }
      return part;
    });

    // The head: nylon guides over the tape's edges at either end, and between
    // them the sensors on a board, behind a clear cover.
    const f = z + 0.009, wide = Half + 0.012;
    for (const s of [-1, 1]) {
      car.put(P.Nylon, box(x - Half - 0.007, At + s * Reach - 0.016, z - 0.007, x + Half + 0.007, At + s * Reach + 0.016, z + 0.009, 0.002));
      car.put(P.GrayPaint, box(x - wide, At + s * Reach - 0.02, f, x + wide, At + s * Reach + 0.02, f + 0.03, 0.002));
      car.put(P.Zinc, box(x + wide - 0.004, At + s * (Reach - 0.01) - 0.015, f + 0.012, cab.x0 + 0.002, At + s * (Reach - 0.01) + 0.015, f + 0.017, 0.001));
    }
    for (const s of [-1, 1]) car.put(P.GrayPaint, box(x + s * (wide - 0.003) - 0.003, At - Reach, f, x + s * (wide - 0.003) + 0.003, At + Reach, f + 0.03, 0.001));
    car.put(P.HeadClear, box(x - wide + 0.006, At - Reach + 0.02, f + 0.027, x + wide - 0.006, At + Reach - 0.02, f + 0.028, 0.0004));
    this.lamps = {};
    this.sensorsAt = {};
    for (const [name, { lane, at }] of Object.entries(tape.sensors)) {
      const sx = x + Lanes[lane], sy = At + at;
      car.put(P.BlackSteel, box(sx - 0.0055, sy - 0.011, f, sx + 0.0055, sy + 0.011, f + 0.012, 0.001));
      car.put((this.lamps[name] = Look.lamp([1, 0.4, 0.1])), disc(0.0036, f + 0.012, f + 0.015, { segments: 14 }).move(sx, sy + 0.004));
      car.put(P.WhitePlastic, Displays.print(name, sx, sy - 0.0045, 0.0052, f + 0.0122));
      this.sensorsAt[name] = [sx, sy, f + 0.02];
    }
    // The two that count the holes.
    const hx = x + TapeDrawing.Holes, hy = At + 0.058;
    car.put(P.BlackSteel, box(hx - 0.006, hy - 0.014, f, hx + 0.006, hy + 0.014, f + 0.01, 0.001));
    this.counting = [1, -1].map((s) => {
      const lamp = Look.lamp([0.2, 0.9, 0.3]);
      car.put(lamp, disc(0.0028, f + 0.01, f + 0.0125, { segments: 12 }).move(hx, hy + 0.0065 * s));
      return lamp;
    });
    this.countingAt = [hx, hy, f + 0.02];
    // Its cable, up to the box on the car's top.
    car.put(P.Insulator, Shapes.tube([[x + 0.02, At + Reach + 0.02, f + 0.015], [x + 0.03, At + Reach + 0.12, f + 0.015], [x + 0.09, At + Reach + 0.3, f + 0.02], [cab.x0 + 0.04, Cab.Height + 0.08, f + 0.03]], 0.0045, 10));
    this.at = [x, At, f + 0.03];
  }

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
    const { h, settings: s } = lift, { x, z } = this, { Lanes, At } = TapeDrawing, on = lift.seen.tape || {}, out = [];
    for (const [name, [sx, sy, sz]] of Object.entries(this.sensorsAt)) {
      const dead = s.dead === name;
      out.push({ text: `${name}, ${Tape.Sensors[name].title}${dead ? ': dead' : ''}`, at: [sx, h + sy, sz], tone: dead ? 'open' : on[name] ? 'made' : undefined });
    }
    out.push({ text: s.blind ? 'hole counters: not reading' : 'hole counters', at: [this.countingAt[0], h + this.countingAt[1], this.countingAt[2]], tone: s.blind ? 'open' : undefined });
    const named = { zone: 'level and door zone magnet', up: 'up slowdown magnet', down: 'down slowdown magnet', one: 'position magnet', two: 'position magnet', four: 'position magnet' };
    for (const m of this.tape.magnets) if (String(m.floor) !== s.gone && Math.abs(At + m.at - at[1]) < 1.3 && Math.abs(m.at - h) > 0.25) out.push({ text: `${named[m.lane]}, ${Elevator.Names[m.floor]} floor`, at: [x + Lanes[m.lane], At + m.at, z + 0.004] });
    out.push({ text: 'steel tape', at: [x - 0.03, at[1] - 0.42, z] });
    return out;
  }
}
