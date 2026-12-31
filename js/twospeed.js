'use strict';

// The traction machinery with a two-speed AC hoist motor in place of the
// motor-generator set: one cage rotor in a frame with two windings, one of four
// poles to run on and one of twenty-four to slow and land on, put straight across
// the building's three phases by contactors. It has no fields to set and no
// exciter. How fast it goes is up to its poles, its gear and what it has to lift.
//
// Its size is from the plate of such a motor of the 1960s: 10 hp, 208 volts, and 31.7 and
// 21 amperes on its two windings. That one was wound for a third of its speed to land
// at. This one is wound for a sixth, as those for elevators like this often were. With
// the car full it goes 150 feet a minute through a gear of 85 teeth to a worm of one
// thread, a little faster when that is lighter, and lands at about 28.
//
// Each winding is put on through resistors, so as not to jerk the car, that two relays
// cut out one after the other. Switched from the fast winding to the slow one while it
// is turning six times as fast as that would have it, the motor is a generator, and
// slows the car by giving its work back to the building.
//
// Only the brake stops it, wherever it is let go, and how far the car then slides goes
// by its load. What keeps that small is landing slowly, and the motor holding the car's
// speed until the shoes are down on the drum. The brake is no harder than it has to be:
// one that is slips the ropes on the sheave, and leaves the car bobbing on them.
const TwoSpeed = (() => {
  const { PI, abs, sqrt, min, max } = Math;
  const { Inch, Fpm, SheaveRadius, cage } = Traction;
  const Rpm = (2 * PI) / 60, Phase = 208 / Math.sqrt(3);  // volts to each winding
  // How fast the field of so many poles goes round, on sixty cycles.
  const turning = (poles) => (7200 / poles) * Rpm;

  // Each winding: how many poles it has; its pull at a slip of so much, as a cage's
  // goes, by its most and where that is; what it draws, from idling to locked; and
  // what warms its overload relay.
  const Windings = {
    fast: { poles: 4, most: 125, at: 0.5, rated: 31.7, idle: 0.35, rise: 4.8, bend: 0.204, trip: 45 },
    slow: { poles: 24, most: 140, at: 0.3, rated: 21, idle: 0.5, rise: 4.96, bend: 1.26, trip: 34 },
  };
  const amps = ({ rated, idle, rise, bend }, slip) => rated * sqrt(idle * idle + (rise * rise * slip * slip) / (slip * slip + bend));
  const Lag = 0.03;  // its flux takes this long to build and to die
  // Turned faster than that, against its field or well ahead of it, the current
  // crowds into the tops of the rotor's bars. They resist it more there, and so
  // it goes on pulling where it would else have let go.
  const pulling = (slip, { most, at }) => cage(slip, most, at * max(1, abs(slip)) ** 0.9);

  const Ratio = 85, Rated = 150;  // that gear, and the speed it is for, in fpm
  // How fast it lands with nothing to lift, in fpm, on so many poles.
  const landing = (full, poles) => (turning(poles) * SheaveRadius * full) / (Ratio * Rated * Fpm);
  // How far out it slows down, for the speed it comes from and the one it is to land
  // at; and how far it then goes until the brake has stopped it, with the car and the
  // counterweight in balance: on till the shoes are down, and sliding after that. In
  // meters.
  const slowing = (full, level) => 0.1 + 1.05 * (full / Rated) ** 2 * (28 / level) ** 0.4;
  const sliding = (full, level) => (0.0246 * level + (0.000535 * level * level * Rated) / full) * Inch;
  const Adjusters = {
    // Any faster, and its slow winding couldn't hold back an overloaded car.
    full: { set: Rated, least: 100, most: 175, step: 5, fine: 1, name: 'Full speed', unit: 'fpm', ends: ['slower', 'faster'] },
    poles: { set: 24, least: 16, most: 36, step: 4, fine: 2, name: 'Slow winding', unit: 'poles', ends: ['quicker', 'nearer level'] },
    push: { set: 0.6, least: 0, most: 1.6, step: 0.05, fine: 0.01, name: 'Starting resistors', unit: 'Ω', ends: ['harder', 'gentler'] },
    accel: { set: 0.9, least: 0.2, most: 3, step: 0.1, fine: 0.02, name: 'Starting timers', unit: 's', ends: ['sooner', 'later'] },
    // More than these, or longer, and it would be past the last floor before it was slow.
    drag: { set: 0.3, least: 0, most: 0.5, step: 0.05, fine: 0.01, name: 'Slowing resistors', unit: 'Ω', ends: ['harder', 'gentler'] },
    ease: { set: 0.5, least: 0.2, most: 0.6, step: 0.05, fine: 0.01, name: 'Slowing timers', unit: 's', ends: ['sooner', 'later'] },
    // Neither so late that a heavy car could run by, nor so soon that the vanes for
    // one floor would reach the last.
    slow: { ...Traction.Adjusters.slow, least: 0.85, most: 1.25 },
    // A share of where the brake ought to stop it from.
    stop: { set: 1, least: 0.7, most: 1.3, step: 0.05, fine: 0.01, name: 'Stopping point', ends: ['later', 'sooner'] },
    // The brake alone stops it, so neither may be let off as far as where a motor
    // stops the car first. Let off farther it couldn't be brought back to a floor.
    spring: { ...Traction.Adjusters.spring, least: 0.8, most: 1.3 },
    soft: { ...Traction.Adjusters.soft, set: 0, most: 0.2 },
  };

  // What is made to suit the speed it is to run at. For a car of 150 fpm the
  // governor's jaws drop by 210, and for one of 125 or less by 175.
  const speeds = (full) => { const trip = max(175, 1.4 * full) * Fpm; return { rated: full * Fpm, switchDown: 0.914 * trip, switchUp: 0.933 * trip, trip }; };

  return class TwoSpeed extends Traction {
    static Make = { ...Traction.Make, ratio: Ratio, efficiency: 0.65, inertia: 0.5, brake: 110, winding: 13, overload: Windings.fast.trip, soak: 60, current: Windings.fast.rated, ...speeds(Rated) };
    static Windings = Windings;
    static landing = landing;
    static slowing = slowing;
    static sliding = sliding;
    static amps = amps;
    static Adjusters = Adjusters;
    static defaults() {
      const { motorField, generatorField, suicide, magnet, stuck, finger, tape, jumped, tap, ...rest } = super.defaults();
      return { ...rest, phase: false, slowWinding: false };  // a line fuse blown, the slow winding open
    }

    reset() {
      super.reset();
      this.pull = 0;      // of the motor, newton-meters, up positive
      this.winding = '';  // that it is on, or was on last
      this.on = false;
      this.hot = { fast: 0, slow: 0 };  // each winding's overload relay
    }
    mend() {
      super.mend();
      this.pull = this.current = 0;
      this.hot = { fast: 0, slow: 0 };
    }

    get torque() { return this.pull; }
    // The fastest it could go of itself, holding a full car back.
    get fastest() { return (1.04 * turning(Windings.fast.poles) * SheaveRadius) / this.make.ratio; }
    // How fast it lands, in fpm.
    get landing() { return landing(this.placed.full, this.placed.poles); }
    // Its vanes and terminal switches stand for the speeds it has, and the
    // leveling vanes' ends where it is to be let go.
    get slowing() { return slowing(this.placed.full, this.landing); }
    get stopping() { return this.stoppingFor(this.placed.stop); }
    stoppingFor(share) { return share * sliding(this.placed.full, this.landing); }
    // Another speed is another gear, and another landing speed other poles on the
    // slow winding.
    place() {
      const { full, poles, slow, stop } = this.adjusted;
      this.placed = { full, poles, slow, stop };
      this.make = { ...this.constructor.Make, ratio: (Ratio * Rated) / full, ...speeds(full) };
      this.windings = { fast: { ...Windings.fast, sync: turning(Windings.fast.poles) }, slow: { ...Windings.slow, poles, sync: turning(poles) } };
    }

    // The winding that is on, which way round its phases are, and how much of its
    // resistors is still in: all, half or none.
    feed(dt, { winding, way, eased, supply }) {
      const s = this.settings, w = this.windings[winding], a = this.adjusted;
      this.on = !!(w && way && supply && !(winding === 'slow' && s.slowWinding));
      for (const name of ['fast', 'slow']) {
        const over = this.on && winding === name ? this.current / Windings[name].trip : 0;
        this.hot[name] = max(0, this.hot[name] + (dt * (over * over - this.hot[name])) / this.make.soak);
      }
      if (!this.on) {
        this.pull -= this.pull * min(1, dt / Lag);
        this.current -= this.current * min(1, (3 * dt) / Lag);
        if (this.current < 0.05) this.current = this.pull = 0;
        this.setAmps = this.current;
        return;
      }
      this.winding = winding;
      const slip = 1 - (way * this.worm) / w.sync, whole = amps(w, slip);
      // What the resistors leave it, which is less the more it draws.
      const ohms = eased * (winding === 'fast' ? a.push : a.drag), left = 1 / (1 + (ohms * whole) / Phase);
      // On two lines of the three its field goes to and fro and not round. That
      // is as much as two fields turning against each other, and can't start it.
      const pull = s.phase ? 0.6 * (pulling(slip, w) - pulling(2 - slip, w)) : pulling(slip, w);
      this.pull += (way * pull * left * left - this.pull) * min(1, dt / Lag);
      this.current += (whole * left * (s.phase ? 0.9 + 0.5 * (1 - min(1, abs(slip))) : 1) - this.current) * min(1, (3 * dt) / Lag);
      this.setAmps = this.current;
    }
    // The brake's coil is on a rectifier from the same lines.
    brakeSupply() { return 1; }
    get still() { return super.still && !this.current; }
  };
})();
