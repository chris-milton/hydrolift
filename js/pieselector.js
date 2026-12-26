'use strict';

// The pie plate selector's working parts, moved by the car through its tape and
// by nothing else. The tape turns a toothed wheel; the wheel turns an upright
// shaft once for every so many feet the car goes, and a chain carries the
// crosshead up and down as a small copy of the car. On the shaft is a plate for
// each floor, the pie plates. On the crosshead is a ring of fingers which a
// magnet holds up clear of the plates, until the car nears the floor it is to
// stop at and the ring is let down onto that floor's plate.
//
// How the parts go together is taken from photographs and videos of a real one.
// What each finger does, and the distances, are not known from those: they are
// worked out here to do the job. All in meters and radians; `x` is how far the
// car is above the first floor.
const PieSelector = (() => {
  const { abs, max, min, PI, round, exp, sqrt } = Math, { Inch, Fpm } = Traction;
  const Degree = PI / 180;

  // How far the car goes for one turn of the shaft, and the crosshead with it.
  // Its wheel is of a size that no two floors' plates face the same way.
  const Turn = 44 * Inch, Pitch = 0.6 * Inch;

  // A plate's three tracks, from the shaft out: how far each reaches either way
  // of its middle, and the middle of its width from the shaft. Past that its
  // end is turned down by so much, over so far.
  const Tracks = [{ half: 100 * Degree, r: 1.17 * Inch }, { half: 90 * Degree, r: 1.51 * Inch }, { half: 50 * Degree, r: 1.87 * Inch }];
  const Thick = 0.07 * Inch, Ramp = 0.14 * Inch, Slope = 3 * Degree;
  // Where round the shaft a plate's middle is when the car is level at its
  // floor, seen from above, counterclockwise from the right.
  const Level = 215 * Degree;
  // The plates are not flat, but pitched like a screw's thread, counterclockwise
  // up, and with the crosshead's own pitch: as the car goes up the shaft turns
  // clockwise and the ring climbs, so over a plate the ring neither gains on it
  // nor falls behind. The fingers' tips stand to the same thread. So on each
  // turn a finger goes by at one height all along the plate, and on the next
  // turn a whole pitch higher or lower. The ring held up, the one turn takes it
  // just clear over the plate and the turn before well clear beneath, and
  // nothing touches. Let down at the last turn, it is on the plate.
  //
  // How far the tips would then be below the plate's top, were the plate not
  // there, which is how far it bends them; and how far over the plate they pass
  // on the closest turn with the ring held up.
  const Press = 0.1 * Inch, Clear = 0.12 * Inch, Lift = Press + Pitch + Clear;
  // Each finger's spring against the ring's weight, per second squared: one of
  // them alone would hold it up, bent by 0.5 in.
  const Gravity = 9.8, Spring = Gravity / (0.5 * Inch);
  // How far one is pushed before its contacts change over.
  const Throw = 0.03 * Inch;
  // Half the height of a floor bar's contact, as the car goes.
  const Bar = 12 * Inch;

  // The fingers. Each is a sprung switch with wires of its own, which the plate
  // only pushes up: no current goes through a plate. One that lets go so far
  // from the floor stands so far past its track's end, from where on the
  // turned-down end it lets go.
  const past = (track, by) => Tracks[track].half + Slope * sqrt((Press - Throw) / Ramp) + (by / Turn) * 2 * PI;
  const Leveling = 0.3 * Inch, Last = 3 * Inch, Zone = 9.5 * Inch;
  const Fingers = [
    { id: 'UL', name: 'Leveling, up', track: 1, at: Level + past(1, Leveling) },
    { id: 'DL', name: 'Leveling, down', track: 1, at: Level - past(1, Leveling) },
    { id: 'UF', name: 'Fast leveling, up', track: 2, at: Level + past(2, Last) },
    { id: 'DF', name: 'Fast leveling, down', track: 2, at: Level - past(2, Last) },
    { id: 'US', name: 'Leveling zone, up', track: 2, at: Level + past(2, Zone) },
    { id: 'DS', name: 'Leveling zone, down', track: 2, at: Level - past(2, Zone) },
    { id: 'DZ', name: 'Door zone', track: 2, at: Level },
    // Between them they are on a plate wherever the ring may come down on it.
    { id: 'RU', name: 'Ring down, below floor', track: 0, at: Level + 45 * Degree },
    { id: 'RD', name: 'Ring down, above floor', track: 0, at: Level - 45 * Degree },
  ];
  // The brushes at the crosshead's back, which wipe the floor bars. Each stands
  // so far off the middle that it first touches a floor's contact when the car
  // is that far from the floor: those that find the call and slow the car down
  // by how fast it goes, and those that let the ring down as far off as a
  // plate reaches.
  const Release = 17 * Inch;
  const Brushes = [
    { id: 'PI', name: 'Floor', column: 0, way: 0 },
    { id: 'UC', name: 'Stop, going up', column: 1, way: 1, step: 0 },
    { id: 'U2', name: 'Second slowdown, up', column: 2, way: 1, step: 1 },
    { id: 'U3', name: 'Third slowdown, up', column: 3, way: 1, step: 2 },
    { id: 'UR', name: 'Ring release, up', column: 4, way: 1 },
    { id: 'DR', name: 'Ring release, down', column: 5, way: -1 },
    { id: 'D3', name: 'Third slowdown, down', column: 6, way: -1, step: 2 },
    { id: 'D2', name: 'Second slowdown, down', column: 7, way: -1, step: 1 },
    { id: 'DC', name: 'Stop, going down', column: 8, way: -1, step: 0 },
  ];
  // The relays take this long over finding a call, while the car goes on.
  const Finding = 0.045;

  return class PieSelector {
    static key = 'pie';
    static Turn = Turn;
    static Pitch = Pitch;
    static Tracks = Tracks;
    static Thick = Thick;
    static Level = Level;
    static Press = Press;
    static Lift = Lift;
    static Ramp = Ramp;
    static Slope = Slope;
    static Bar = Bar;
    static Fingers = Fingers;
    static Brushes = Brushes;
    static wrap = (a) => a - 2 * PI * round(a / (2 * PI));
    key = 'pie';
    levels = true;
    homing = 'Going down to the next floor';
    lost = false;  // it can't be: the car turns it

    constructor(floors) {
      this.floors = floors;
      this.ring = { up: 0, speed: 0 };
      this.fingers = Fingers.map((f) => ({ ...f, bend: 0, touching: false, closed: false }));
      this.brushes = Brushes.map((b) => ({ ...b, off: 0, floor: -1, closed: false }));
      this.contact = Object.fromEntries([...this.fingers, ...this.brushes].map((c) => [c.id, c]));
      this.reset();
    }
    // The car at the first floor, and the ring down on its plate.
    reset() {
      this.x = 0;
      this.near = this.shown = 0;
      for (const f of this.fingers) f.bend = 0;
      this.ring.up = Lift;
      this.ring.speed = 0;
      for (let k = 0; k < 500; ++k) this.advance(1e-3, false, '');
      this.ring.speed = 0;
    }
    place() {}

    get still() { return abs(this.ring.speed) < 1e-4; }
    indicated(floor) { return this.shown === floor; }
    get state() {
      const { up } = this.ring, down = this.fingers.some((f) => f.touching);
      return up > 0.8 * Lift ? 'ring up, clear of the plates' : down ? `ring down on the ${Elevator.Names[this.near]} floor’s plate` : 'ring between plates';
    }
    faults(s) { return [[s.magnet, 'ring’s magnet open'], [s.stuck, 'ring stuck up'], [s.finger, 'leveling finger dirty']]; }

    // The shaft's angle: as the car goes up it turns clockwise, seen from above.
    get angle() { return (-2 * PI * this.x) / Turn; }
    // The crosshead's height over where it is with the car at the first floor.
    get height() { return (this.x * Pitch) / Turn; }
    // Which way a plate's middle faces now.
    facing(j) { return Level + this.angle + (2 * PI * this.floors[j]) / Turn; }

    // What its contacts say to the relays. The fingers are wired so that the
    // leveling zone is with the ring down on a plate and neither zone finger
    // still on it, and the last of the way and the door zone are with neither
    // of the fast ones on it either.
    read() {
      const { contact: k, floors } = this, on = (id) => k[id].closed, at = (id) => floors.map((_, j) => k[id].floor === j);
      const down = on('RU') || on('RD'), inner = !on('UF') && !on('DF');
      return {
        ringDown: down, zone: down && !on('US') && !on('DS'), inner, doorZone: on('DZ') && inner, below: on('UL'), above: on('DL'),
        step: at('PI'), stopUp: at('UC'), stopDown: at('DC'), secondUp: on('U2'), secondDown: on('D2'), thirdUp: on('U3'), thirdDown: on('D3'), releaseUp: on('UR'), releaseDown: on('DR'),
      };
    }

    step(dt, lift) {
      const { works: y, contacts: c } = lift, s = y.settings;
      this.x = lift.h;
      this.near = lift.near;
      // Each brush is set as far ahead as the car needs to slow down in.
      const far = y.placed.full * Fpm * Finding;
      for (const b of this.brushes) b.off = b.way * ((b.step === undefined ? Release : TractionLift.Slowing[b.step] * y.slowdown + (b.step ? 0 : far)) - Bar);
      this.advance(dt, s.stuck || (c.RM && !s.magnet), s.finger ? 'UL' : '');
      const seen = this.floors.map((_, k) => k).filter((k) => c[`${k + 1}F`]);
      this.shown = seen.length > 1 ? seen.find((k) => k !== this.was) ?? this.shown : seen.length ? (this.was = seen[0]) : -1;
    }

    // On by so long with the car where it is now, the ring drawn up or not, and
    // perhaps with a finger that makes no contact.
    advance(dt, pulled, dirty) {
      this.moveRing(dt, pulled);
      const { ring, x, near, floors } = this, facing = this.facing(near);
      // The tips over the thread of the nearest plate, left to themselves, on
      // the turn it is level at. There is never another within reach.
      const over = ring.up - Press;
      for (const f of this.fingers) {
        // Where it is on the plate, and how many turns from the level one.
        const from = f.at - facing, turns = round(from / (2 * PI)), beyond = (abs(from - 2 * PI * turns) - Tracks[f.track].half) / Slope;
        // Only on the level turn is there anything to touch, and then only with
        // the ring down: on any other it goes clear over or under. The turned-down
        // end comes round under it, and it rides up onto the plate.
        const to = turns === 0 && beyond < 1 ? (beyond > 0 ? -Ramp * beyond * beyond : 0) - over : 0;
        f.touching = to > 0;
        // A spring brings it back once the plate has gone.
        f.bend = f.touching ? to : f.bend > 1e-7 ? f.bend * exp(-dt / 0.012) : 0;
        f.closed = f.touching && f.id !== dirty && f.bend > Throw;
      }
      for (const b of this.brushes) {
        b.floor = -1;
        for (let j = 0; j < floors.length; ++j) if (abs(x + b.off - floors[j]) <= Bar + 1e-9) b.floor = j;
        b.closed = b.floor >= 0;
      }
    }

    // The ring: drawn up by the magnet, falling by its own weight, slowed both
    // ways by the air in the magnet's tube, and pushed by whichever fingers are
    // bent.
    moveRing(dt, pulled) {
      const { ring } = this;
      let push = 0, on = 0;
      for (const f of this.fingers) if (f.touching) { push += Spring * f.bend; ++on; }
      ring.speed += ((pulled ? 16 : -Gravity) + push - (on ? 60 : 14) * ring.speed) * dt;
      ring.up += ring.speed * dt;
      if (ring.up <= 0 || ring.up >= Lift) {
        ring.up = min(Lift, max(0, ring.up));
        ring.speed = 0;
      }
    }
  };
})();
