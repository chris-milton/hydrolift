'use strict';

// The traction elevator with the two-speed AC motor. It runs between floors on the fast
// winding. Off the end of the vane before a floor it goes over to the slow one, and
// creeps on that until its leveling switch is off the landing's plate, a little short of
// the floor. There its brake is let go of, and slides it in, the motor holding its speed
// until the shoes are down. If it is left too far off, or sinks as it is loaded, a second
// pair of switches has it brought back.
//
// Each landing has one plate for all of the leveling switches, as long as the door zone.
// Level, the door zone's switch is at its middle, and the others over and under it, off
// its ends by as much as the car may be off the floor before they come onto it.
class TwoSpeedLift extends TractionLift {
  // The door zone is a little longer, for that, and the limits are nearer the landings:
  // from them too it has the brake alone to stop it short of the final ones.
  static Marks = { ...TractionLift.Marks, DoorZone: 3.1 * Traction.Inch, Limit: 1.2 * Traction.Inch, BackOn: 0.5 * Traction.Inch, BackOff: 0.4 * Traction.Inch };
  static Terminals = [0.88];
  static Farthest = 0.88 * TwoSpeed.slowing(TwoSpeed.Adjusters.full.most, TwoSpeed.landing(TwoSpeed.Adjusters.full.most, TwoSpeed.Adjusters.poles.most));
  static Waking = 1000;
  static Heaviest = 1.1;  // of its capacity: the switch under the car goes by this

  constructor(kind = 'center', stops = Traction.Stops.set) { super(kind, stops, NotchingSelector, new TwoSpeed(stops), new TwoSpeedController(stops)); }

  // The first pair of leveling switches are off the plate's ends by as far from the floor as
  // it is to be let go.
  get level() { const off = this.works.stopping; return { on: off + 0.15 * Traction.Inch, off, reach: off + TwoSpeedLift.Plate }; }
  static Plate = 2 * TwoSpeedLift.Marks.DoorZone;

  reset() {
    this.low = this.high = false;
    this.tripped = { fast: false, slow: false };
    super.reset();
  }
  clearFaults() {
    this.tripped = { fast: false, slow: false };
    super.clearFaults();
  }

  // The second pair, that are nearly on it with the car level.
  vaned() {
    const { Marks: { BackOn, BackOff }, Plate } = TwoSpeedLift, from = this.h - this.floors[this.near], beyond = (was, off) => off < BackOff + Plate && off > (was ? BackOff : BackOn);
    this.low = beyond(this.low, -from);
    this.high = beyond(this.high, from);
    return { ...super.vaned(), low: this.low, high: this.high };
  }
  switches() {
    const { works: y, tripped } = this;
    return { ...super.switches(), phases: !y.settings.phase, coolFast: !tripped.fast, coolSlow: !tripped.slow, heavy: y.load > TwoSpeedLift.Heaviest * Traction.Capacity };
  }
  // An overload relay to each winding, that trips when hot and is in again once it has
  // cooled.
  warm() {
    const { tripped, works: { hot } } = this;
    for (const name of ['fast', 'slow']) tripped[name] = tripped[name] ? hot[name] > 0.6 : hot[name] > 1.6;
    this.overload = tripped.fast || tripped.slow;
  }

  fed(c, power) {
    const { winding, eased, way, braking } = this.controller;
    return { winding, eased, way, supply: power, brake: power && braking };
  }
  get slowed() { return this.contacts.SL; }
  electrical(s) { return [[s.phase, 'a line fuse blown'], [s.slowWinding, 'slow winding open']]; }
  get landing() { const c = this.contacts; return c.LZ && !c.LV && Math.abs(this.v) < 80 * Traction.Fpm; }
  get stalled() { return this.works.on ? 'Stalled: the motor can’t start the car' : 'Drifting, with nothing to hold it'; }
  get status() {
    const was = super.status, c = this.contacts;
    return c['29W'] && !this.moving && this.settings.power && c['29'] ? ['Overloaded: the doors stay open', 'bad'] : was;
  }
}
