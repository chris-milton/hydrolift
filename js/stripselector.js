'use strict';

// The strip carriage selector's working parts. It is no maker's: it was thought up
// for this simulation, out of parts that any selector of its day was made of.
//
// An upright panel stands for the hoistway. A tape from the car drives a carriage
// up and down it, so that it is always as far up as the car is, to scale. The
// carriage has five wipers, each with a lane of contacts of its own on the panel:
// - in the middle one, a contact at every floor says where the car is;
// - in the outer two, one for going up and one for down, a contact for each floor
//   finds a call there, while the car still has room to stop from full speed;
// - in the two between, a strip of 24 contacts to each floor, up to it from below
//   in the one and down to it from above in the other, slows the car.
// Nothing goes ahead of the car or by itself.
//
// The strips are taps on a resistor across the exciter, and each step has the
// volts for as fast as the car may go so far from the floor. A relay gives the
// generator's field whichever is less, those that the wiper finds there or those
// that the accelerating relays have for it. So a fast car comes down to the strip
// at once, and a slow one goes on as it was until the strip has come down to it.
//
// All in meters; `x` is how far the car is above the first floor, as the tape has
// it.
const StripSelector = (() => {
  const { abs, max, min, ceil, floor: down } = Math, { Inch, Fpm, RatedSpeed } = Traction;

  // How far the car goes for one turn of the tape's wheel. A chain from its shaft
  // turns the one that the carriage hangs from, two, three or four times slower,
  // by how many floors there are to go in. On that is a pair of sprockets, with a
  // chain round each.
  const Turn = 44 * Inch, Teeth = 18, Link = 0.5 * Inch;
  // The strips: how far from a floor the first step and the last begin to have
  // their say, and how many steps one is cut in. Before the first is a plain one
  // with all the exciter's volts. The last goes on past the floor.
  //
  // What each has of those volts goes by a power of how much of the strip is left.
  // For even slowing that would be a half. The field follows late, though, so the
  // car is always somewhat faster than the strip has it, and with a little more
  // than a half it has lost its speed by the end. Between any two there are under
  // eleven volts, with the field drawing on them, too few to keep up an arc.
  const Strip = 102 * Inch, End = 18 * Inch, Steps = 24, Segment = (Strip - End) / Steps, Bend = 0.7, Plain = 8 * Inch, Lap = 13 * Inch;
  const allows = (at) => ((Steps - at) / Steps) ** Bend;
  // The contact that finds a call, which the wiper comes to just before the strip
  // slows the car, and half its length; and half that of the one at a floor.
  const Find = 106 * Inch, Finding = 4 * Inch, Here = 12 * Inch;
  // How far ahead on the carriage its wipers for one way can be moved, for a share
  // more or less.
  const Slide = 30 * Inch;
  // The relay that gives the field to the strip pulls in with these volts fewer on
  // it, and lets go again with these: 3 of the exciter's 125, and 1.
  const Pull = 3 / 125, Drop = 1 / 125;
  // What a tape that has jumped on its wheel is out by.
  const Jump = 8 * Inch;
  // The step whose tap comes off the resistor.
  const Off = 12;

  return class StripSelector {
    static key = 'strip';
    static Turn = Turn;
    static Teeth = Teeth;
    static Link = Link;
    static Strip = Strip;
    static End = End;
    static Steps = Steps;
    static Segment = Segment;
    static Plain = Plain;
    static Lap = Lap;
    static allows = allows;
    static Find = Find;
    static Finding = Finding;
    static Here = Here;
    static Slide = Slide;
    static Jump = Jump;
    static Off = Off;
    key = 'strip';
    // It levels as fast as the strip's last step has the car go. Any slower, and a
    // full one on long ropes would still be settling as it stops.
    factory = { level: 32 };
    homing = 'Going down to the next floor';
    lost = false;   // it can't be: the car moves it
    still = true;   // but for that, nothing on it moves

    constructor(floors) {
      this.floors = floors;
      this.slower = ceil(floors.length / 2);
      // How far the car goes for as far as the carriage does.
      this.scale = (this.slower * Turn) / (Teeth * Link);
      this.reset();
    }
    // The car at the first floor.
    reset() {
      this.x = this.near = this.shown = this.was = 0;
      this.slid = 0;  // how far ahead its wipers are moved from where they were set
    }
    place() {}

    indicated(floor) { return this.shown === floor; }
    get state() {
      const { floors, x } = this, { Names } = Elevator, at = floors.findIndex((f) => abs(f - x) < Here);
      if (at >= 0) return `carriage at the ${Names[at]} floor`;
      const above = floors.findIndex((f) => f > x);
      return above < 1 ? `carriage past the ${Names[above < 0 ? floors.length - 1 : 0]} floor` : `carriage between ${Names[above - 1]} and ${Names[above]}`;
    }
    faults(s) { return [[s.tape, 'selector tape parted'], [s.jumped, 'selector tape jumped on its wheel'], [s.tap, 'slowdown resistor’s tap open']]; }

    // How far the wipers for one way have still to go to a floor: 1 for up, -1 for
    // down.
    left(k, way) { return way * (this.floors[k] - this.x) - this.slid; }
    // Which floor's strip the wiper for that way is on, and on which step of it: -1
    // for the plain one before the first. The strips for going up are under their
    // floors, so the first has none, nor the last for going down.
    under(way) {
      const { floors } = this;
      for (let k = way > 0 ? 1 : 0; k < floors.length - (way < 0); ++k) {
        const d = this.left(k, way);
        if (d <= Strip + Plain && d >= -Lap) return { floor: k, step: d > Strip ? -1 : min(Steps - 1, down((Strip - d) / Segment)) };
      }
      return null;
    }
    // Whether the other wiper for that way is on a floor's contact.
    finds(k, way) { return abs(this.left(k, way) - Find) <= Finding; }
    // Whether the one in the middle is.
    here(k) { return abs(this.floors[k] - this.x) <= Here; }

    // How far from a floor the strip begins to slow the car, going so fast and with
    // the wipers moved so.
    static starts(speed, set) { return End + (Strip - End) * min(1, speed / RatedSpeed) ** (1 / Bend) + (set - 1) * Slide; }

    // What its contacts say to the relays. The wipers for going up are fed as the
    // car goes up and the others as it goes down, so either finds only what is
    // still to come.
    read(lift) {
      const { floors } = this, { contacts: c, works: y } = lift, fewer = (lift.asked * Fpm) / RatedSpeed - this.tapped(c, y.settings);
      return {
        ...lift.vaned(), tape: !y.settings.tape, step: floors.map((_, k) => this.here(k)), stopUp: floors.map((_, k) => k > 0 && this.finds(k, 1)), stopDown: floors.map((_, k) => k < floors.length - 1 && this.finds(k, -1)),
        less: fewer > (c.SL ? Drop : Pull),
      };
    }
    // What part of the exciter's volts the wiper for the way it is going finds.
    // Between two strips, or on a step whose tap is off, it finds none.
    tapped(contacts, settings) {
      const way = contacts.U ? 1 : contacts.D ? -1 : 0, on = way && this.under(way);
      return !on || (settings.tap && on.step === Off) ? 0 : allows(max(0, on.step));
    }

    step(dt, lift) {
      const { works: y, contacts: c } = lift, s = y.settings;
      if (!s.tape) this.x = lift.h - (s.jumped ? Jump : 0);
      this.near = lift.near;
      this.slid = (y.placed.slow - 1) * Slide;
      const seen = this.floors.map((_, k) => k).filter((k) => c[`${k + 1}F`]);
      this.shown = seen.length > 1 ? seen.find((k) => k !== this.was) ?? this.shown : seen.length ? (this.was = seen[0]) : -1;
    }
  };
})();
