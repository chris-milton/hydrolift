'use strict';

// The screw drive selector's working parts. Nothing joins it to the car: a
// motor on top turns a lead screw, and each time the car passes a notching vane
// in the hoistway the screw takes the carriage on by a floor and stops. On the
// carriage are two cams, and at every floor a follower on each side for them to
// push aside, with that floor's contacts on its rods. So it only keeps count of
// the floors, and more vanes before each one slow the car and bring it in.
//
// How the parts go together, their proportions and how long a step takes, about
// a quarter of a second, are taken from videos of two real ones. Their size and
// how the relays do it are worked out here. In meters; the carriage's place is
// in floors, and the screw's angle in turns.
const ScrewSelector = (() => {
  const { abs, max, min, sqrt, round, sign, PI, exp } = Math, { Inch } = Traction;

  // From one floor's followers to the next, and the screw's turns for that. It
  // has two threads side by side.
  const Spacing = 1.9 * Inch, Turns = 6, Starts = 2;
  // The motor's speed in turns a second, how soon it is up to it, and how hard
  // its brake stops it again.
  const Rate = 29, Spin = 0.03, Grip = 560;
  // A cam, from its middle: half its blunt point's height, from where it falls
  // away at 45 degrees. The follower's round head, and how far the point pushes
  // it over.
  const Point = 0.16 * Inch, Head = 0.28 * Inch, Reach = 0.25 * Inch;
  // How far over a follower is when its contacts change, and the last of them,
  // which stops the screw.
  const Throw = 0.15 * Inch, Stop = 0.235 * Inch;

  // Its notching vanes are this long, for the car to be still on one at full speed
  // when the carriage gets there.
  const Vane = 24 * Inch;

  // The head's middle over the cam: round the corner of its point, then down
  // its side.
  const push = (off) => {
    const d = abs(off) - Point, r = Head;
    return max(0, Reach + (d <= 0 ? 0 : d < r * Math.SQRT1_2 ? sqrt(r * r - d * d) - r : r * (Math.SQRT2 - 1) - d));
  };

  return class ScrewSelector {
    static key = 'screw';
    static Spacing = Spacing;
    static Turns = Turns;
    static Starts = Starts;
    static Point = Point;
    static Head = Head;
    static Reach = Reach;
    static Throw = Throw;
    static Stop = Stop;
    static push = push;
    static Vane = Vane;
    key = 'screw';
    // The switches for the vanes it has besides the leveling ones, before each landing.
    vanes = ['notchUp', 'notchDown', 'slowUp', 'slowDown'];
    homing = 'Homing to reset the selector';

    constructor(floors) {
      this.floors = floors;
      this.last = floors.length - 1;
      this.reset();
    }
    reset() {
      this.put(0);
      this.passed = 0;                // how many notching vanes it has passed
      this.up = this.down = false;    // whether it is on one, and missing it
    }
    // Where the carriage is, and the floor whose followers it pushed over last.
    put(floor) {
      this.at = this.floor = floor;
      this.speed = 0;
      this.lost = this.missing = false;
    }
    // The carriage put where it belongs: at the floor the car stands at, or if it is
    // running, the one whose notching vane it passed last. One that it is still on
    // has yet to be counted, unless it has been.
    place(near, { h, contacts: c, works }) {
      const { floors, last } = this, way = c.U ? 1 : c.D ? -1 : 0, [from, to] = this.spans(works.slowdown).notch;
      let k = near;
      if (way) {
        k = way > 0 ? 0 : last;
        while (floors[k + way] !== undefined && way * (floors[k + way] - h) <= (c.NX ? from : to)) k += way;
      }
      this.put(k);
    }

    get still() { return this.speed === 0; }
    get state() { return this.still ? `at the ${Elevator.Names[this.floor]} floor` : `going ${this.speed > 0 ? 'up' : 'down'} from floor to floor`; }
    faults(s) { return [[s.screw, 'selector motor open'], [s.sticks, 'notching switch sticking'], [this.lost, 'selector out of step']]; }

    // The screw's angle, which carries the carriage up as it turns clockwise
    // seen from above, as a right-hand thread does.
    get angle() { return -2 * PI * Turns * this.at; }
    get height() { return this.at * Spacing; }
    // How far each floor's followers are pushed over now.
    over(j) { return push((this.at - j) * Spacing); }

    // The vanes before each landing, each way, for a slowdown that starts so far
    // out: the notching vane, whose near end starts it, and the slowdown vane, whose
    // two ends go on with it. Each is given as how far from the landing it starts
    // and ends.
    static vanes(slow) { const [a, b, c] = TractionLift.Slowing.map((part) => part * slow); return { notch: [a + Vane, a], slow: [b, c] }; }
    spans(slow) { return ScrewSelector.vanes(slow); }
    // How hard its motor is stopped, once it is switched off.
    grip() { return Grip; }

    // The contacts on the followers' rods, with the cams where they are, and the
    // switches on the car that the vanes work. One that sticks misses one notching
    // vane in three.
    read(lift) {
      const { floors, last } = this, { h, works: { slowdown, settings: { sticks } } } = lift, { notch, slow } = this.spans(slowdown);
      // Whether the car is where a vane before one of the landings, this way, is in
      // its switch.
      const passing = (way, [from, to]) => floors.some((f, k) => { const off = way * (f - h); return k !== (way > 0 ? 0 : last) && off <= from && off >= to; });
      const up = passing(1, notch), down = passing(-1, notch);
      if ((up && !this.up) || (down && !this.down)) this.missing = !!sticks && ++this.passed % 3 === 0;
      this.up = up;
      this.down = down;
      return {
        ...lift.vaned(), notchUp: up && !this.missing, notchDown: down && !this.missing, ...(slow ? { slowUp: passing(1, slow), slowDown: passing(-1, slow) } : {}),
        step: floors.map((_, k) => this.over(k) > Throw), stopped: this.over(round(this.at)) > Stop,
      };
    }

    // Its motor, the screw and the carriage on it.
    step(dt, lift) {
      const { contacts: c } = lift, want = lift.works.settings.screw ? 0 : ((c.SNU ? 1 : 0) - (c.SND ? 1 : 0)) * Rate;
      if (want) this.speed += (want - this.speed) * (1 - exp(-dt / Spin));
      else this.speed -= sign(this.speed) * min(abs(this.speed), this.grip(c) * dt);
      this.at += (this.speed * dt) / Turns;
      if (this.at < 0 || this.at > this.last) {
        // The nut against its stop.
        this.at = min(this.last, max(0, this.at));
        this.speed = 0;
      }
      const here = round(this.at);
      if (this.over(here) > Throw) this.floor = here;
      if (c.LV && !c.HR && this.still) this.lost = this.floor !== lift.near && !c.UTR && !c.DTR;
    }
  };
})();
