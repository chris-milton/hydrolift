'use strict';

// What the traction elevator's relays keep track of the car with. There are
// three to choose from, and only one of them is told where the car is. Each has
// what it is called and a few words about it, is asked what its contacts say,
// and is moved on with the car.
//
// This one is a stepping switch on the controller. A vane in the hoistway
// notches it on by a floor before each landing the car comes to, and it goes by
// nothing but that count.
class Stepper {
  static key = 'stepper';
  // How long it takes over a floor.
  static Stepping = 0.025;
  // How long the vanes are that notch it.
  static Vane = 12 * Traction.Inch;
  key = 'stepper';
  vane = Stepper.Vane;
  homing = 'Homing to reset the stepper';
  loud = true;

  constructor(floors) {
    this.last = floors.length - 1;
    this.reset();
  }
  // The floor it is at and how far round it has turned to it, how often it has
  // been pulled, and whether it was found out of step.
  reset() { Object.assign(this, { at: 0, turn: 0, pulls: 0, up: false, down: false, lost: false }); }
  // Put at a floor by hand.
  place(floor) { this.at = this.turn = floor; this.lost = false; }

  get still() { return this.turn === this.at; }
  // What the car's floor indicator shows: the stepper's floor, right or not.
  indicated(floor) { return Math.round(this.turn) === floor; }
  get state() { return this.still ? `at the ${Elevator.Names[this.at]} floor` : `going to the ${Elevator.Names[this.at]} floor`; }
  faults(s) { return [[s.pawl, 'stepper pawl worn'], [this.lost, 'stepper out of step']]; }

  // Its wiper bridges two contacts on the way from one to the next. What else
  // the relays see is the vanes'.
  read(lift) { return { ...lift.vaned(), step: lift.floors.map((_, k) => Math.abs(this.turn - k) < 0.6) }; }

  // A magnet pulling in takes it a floor round, as far as its stop at either
  // end. A worn pawl slips one time in three.
  step(dt, lift) {
    const { contacts: c } = lift;
    for (const [side, name, way] of [['up', 'SNU', 1], ['down', 'SND', -1]]) {
      if (c[name] && !this[side]) {
        ++this.pulls;
        if (!lift.works.settings.pawl || this.pulls % 3) this.at = Math.min(this.last, Math.max(0, this.at + way));
      }
      this[side] = c[name];
    }
    const left = this.at - this.turn, most = dt / Stepper.Stepping;
    this.turn = Math.abs(left) <= most ? this.at : this.turn + most * Math.sign(left);
    if (c.LV && !c.HR) this.lost = this.at !== lift.near && !c.UTR && !c.DTR;
  }
}
