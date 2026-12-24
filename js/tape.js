'use strict';

// The selector of the elevators with a computer: a steel tape hung the length
// of the hoistway beside the rail, held taut by a spring at the bottom, with
// magnets stuck to it at each landing, and a head on the car's top that slides
// along it on nylon guides. Sensors in the head switch on as a magnet passes
// them, and two more count the holes punched all the way down the tape.
//
// At each landing one long magnet is passed by three sensors, one over
// another. With the car level all three are on it; a little off, and the top or
// the bottom one has come off its end, which is how the computer knows to level
// down or up. Shorter magnets in lanes of their own say it is time to slow
// down, and which landing this is.
class Tape {
  static Inch = 0.0254;
  // The magnets' lengths.
  static Zone = 8 * Tape.Inch;
  static Slow = 4 * Tape.Inch;
  static Preset = 2 * Tape.Inch;
  // How far over and under the middle sensor the level ones are, and how much
  // farther a sensor holds on to a magnet than it takes to find it.
  static Spread = 3.75 * Tape.Inch;
  static Hold = 0.2 * Tape.Inch;
  // Holes 3/8 in. long every 3/4 in., read by two sensors a quarter of that
  // apart: 64 counts to the foot.
  static Count = (0.75 * Tape.Inch) / 4;

  // How near level the car is with both level sensors on.
  static Dead = Tape.Zone / 2 - Tape.Spread;

  // What each sensor is for: its lane of the tape and its height on the head.
  static Sensors = {
    UL: { lane: 'zone', at: Tape.Spread, title: 'up level sensor' },
    DZ: { lane: 'zone', at: 0, title: 'door zone sensor' },
    DL: { lane: 'zone', at: -Tape.Spread, title: 'down level sensor' },
    US: { lane: 'up', at: 0, title: 'up slowdown sensor' },
    DS: { lane: 'down', at: 0, title: 'down slowdown sensor' },
    BP1: { lane: 'one', at: 0, title: 'first position sensor' },
    BP2: { lane: 'two', at: 0, title: 'second position sensor' },
    BP4: { lane: 'four', at: 0, title: 'third position sensor' },
  };

  // For these landings. Where slowdowns are by magnet, they stand so far below
  // each landing and so far above, to where the car first meets them. The
  // landings between the end ones each have their number in magnets.
  constructor(floors, slowdowns = null) {
    const last = floors.length - 1, { Zone, Slow, Preset } = Tape;
    this.floors = floors;
    this.magnets = floors.flatMap((at, floor) => [
      { lane: 'zone', floor, at, long: Zone },
      ...(slowdowns && floor > 0 ? [{ lane: 'up', floor, at: at - slowdowns.up + Slow / 2, long: Slow }] : []),
      ...(slowdowns && floor < last ? [{ lane: 'down', floor, at: at + slowdowns.down - Slow / 2, long: Slow }] : []),
      ...(floor > 0 && floor < last ? [['one', 1], ['two', 2], ['four', 4]].filter(([, bit]) => floor & bit).map(([lane]) => ({ lane, floor, at, long: Preset })) : []),
    ]);
    const lanes = new Set(this.magnets.map(({ lane }) => lane));
    this.sensors = Object.fromEntries(Object.entries(Tape.Sensors).filter(([, { lane }]) => lanes.has(lane)));
    this.reset();
  }

  reset() {
    this.on = Object.fromEntries(Object.keys(this.sensors).map((name) => [name, false]));
    this.counted = this.passed = 0;
  }

  // What the head reads with the car here: each sensor, and the count of holes.
  // One sensor may be dead, one landing's magnets gone, or the holes not read.
  read(h, { dead = '', gone = -1, blind = false } = {}) {
    for (const [name, { lane, at }] of Object.entries(this.sensors)) {
      const near = Tape.Hold * this.on[name];
      this.on[name] = name !== dead && this.magnets.some((m) => m.lane === lane && m.floor !== gone && Math.abs(h + at - m.at) < m.long / 2 + near);
    }
    // Holes that go by unread are not counted later.
    const hole = Math.floor(h / Tape.Count);
    if (!blind) this.counted += hole - this.passed;
    this.passed = hole;
    return { ...this.on, count: this.counted };
  }
}
