'use strict';

// The side of the page for the traction elevator with the two-speed AC motor: that
// motor's lamps, readings, faults and adjusters in place of the motor-generator set's.
class TwoSpeedDesk extends TractionDesk {
  static key = 'twospeed';
  key = 'twospeed';
  static Options = null;  // it has its own selector
  constructor(kind, stops = Traction.Stops.set) { super(kind, stops, null, new TwoSpeedLift(kind, stops)); }
  get option() { return undefined; }
  get words() { return ['traction', 'twospeed', 'wheel', this.control]; }

  get lamps() {
    const c = () => this.c;
    return [
      ['Safety', '29, the safety circuit: stop switches, final limits, governor, safeties, overload and phases', 'green', () => c()['29']],
      ['Locks', '41, the hoistway door interlocks, every landing', 'green', () => c()['41']],
      ['Gate', '41G, the car door’s switch, or the contact of its interlock', 'green', () => c()['41G']],
      ['Zone', 'DZ, the door zone', 'blue', () => c().DZ],
      ['High', '4, the motor’s high speed winding', 'amber', () => c()['4']],
      ['Low', '3, the motor’s low speed winding', 'amber', () => c()['3']],
      ['Brake', 'The brake, lifted', 'amber', () => this.lift.works.brakeLifted],
      ['▲', '1, the up contactor', 'amber', () => c()['1']],
      ['▼', '2, the down contactor', 'amber', () => c()['2']],
    ];
  }

  get readings() {
    const all = super.readings, { lift } = this, { number } = Desk, { Pound, Fpm } = Traction, y = lift.works, rpm = (v) => `${number((Math.abs(v) * 30) / Math.PI)} rpm`, w = () => y.windings[y.winding], hot = (name) => `${number(Math.min(999, (100 * y.hot[name]) / 1.6))}%`;
    // Turning faster than its winding's field goes round, it is a generator.
    const giving = () => y.on && Math.abs(y.worm) > 1.005 * w().sync, warn = (rows, name, when) => { rows.find(([label]) => label === name)[2] = when; };
    warn(all.ride, 'Speed', () => Math.abs(lift.v) > 0.98 * y.make.switchDown);
    warn(all.trip, 'Full speed', () => this.trip?.top > 1.3 * y.make.rated);
    warn(all.trip, 'Most current', () => this.trip?.peak > 5 * y.make.current);
    warn(all.trip, 'Stopped', () => this.trip && (!this.trip.reached || Math.abs(this.trip.stop) > this.most.off));
    return {
      ...all,
      drive: [
        ['Selector', () => lift.selector.state, () => lift.selector.lost],
        ['Winding', () => (y.on ? `${y.winding === 'fast' ? 'high speed' : 'low speed'}, ${number(w().poles)} poles: ${rpm(w().sync)} with no slip` : 'off')],
        ['Hoist motor', () => rpm(y.worm)],
        ['It draws', () => (y.current ? `${number(y.current)} A of ${number(w().rated)}${giving() ? ', giving back' : ''}` : '0 A'), () => y.current > 4.8 * y.make.current],
        ['It pulls', () => `${number(Math.abs(y.torque) * 0.7376)} lb-ft${giving() ? ', holding back' : ''}`],
        ['Resistors', () => (!y.on ? 'out of the circuit' : { 1: 'all in the circuit', 0.5: 'half in the circuit' }[lift.controller.eased] || 'cut out')],
        ['Overload, high and low', () => `${hot('fast')}, ${hot('slow')}`, () => Math.max(y.hot.fast, y.hot.slow) > 1.1],
        ['Under the car', () => (this.c['29W'] ? 'overloaded: the switch is made' : `${number(y.load / Pound)} lb`), () => this.c['29W']],
        all.drive[all.drive.length - 1],
      ],
    };
  }
  get motorFaults() { return [['A line fuse blown', 'phase'], ['Low speed winding open', 'slowWinding']]; }
  // The most that is not worth a remark: into leveling, and off the floor.
  get most() { return { into: 75 * Traction.Fpm, off: 0.3 * Traction.Inch }; }

  static What = {
    ...TractionDesk.What,
    full: 'about how fast it lifts a full car, by its gear. It has no other speed, and an empty car goes up a little faster. On a real one this means another gear. The notching vanes, the terminal switches and the governor are changed to suit, between runs',
    poles: 'how many poles the low speed winding is wound with, and so how fast it lands. The more there are the slower that is, and the nearer level the brake stops it, whatever it carries, and the longer the trip takes. On a real one this means another motor. The notching vanes and the stopping point are moved to suit, between runs',
    push: 'what the motor starts through. More takes away from its pull, and none has it start as hard as it can', accel: 'how long before 15T and 16T have cut them out, one after the other, and it has its whole pull',
    drag: 'what the low speed winding is put on through. It holds the car back as a generator then, and less has it do that harder', ease: 'how long before 11T and 12T have cut them out',
    slow: 'how far before each landing its notching vane ends, and 35 puts the motor over to its low speed winding', stop: 'how far before the floor the leveling switches come off the landing’s plate. The brake is let go there and the car slides in. The switches are moved between runs',
  };
  get adjusters() {
    const { works } = this.lift, shown = {
      poles: (v) => `${Desk.number(v)}, ${Desk.number(TwoSpeed.landing(works.placed.full, v))} fpm`,
      stop: (v) => `${Desk.number(works.stoppingFor(v) / Traction.Inch, 2)} in.`,
    };
    return super.adjusters.map((a) => ({ ...a, ...(a.id in shown ? { shown: shown[a.id] } : {}), ...(a.id === 'stop' ? { where: 'brake-adjusters' } : a.id === 'slow' ? { name: 'Notching vanes', title: `Notching vanes: ${TwoSpeedDesk.What.slow}` } : {}) }));
  }

  views = this.views.map((view) => (view[0] === 'set' ? ['motor', 'Motor', 'M'] : view));
  shortcuts = this.shortcuts.map(([keys, what]) => (keys === 'M, G' ? [keys, 'Look at the motor, the controller'] : [keys, what]));

  get notes() {
    const notes = super.notes, { Fpm, Foot } = Traction;
    return {
      ...notes,
      trip: () => {
        const t = this.trip, whole = t && !t.hand && !t.short && t.reached && t.slipped <= 0.01;
        if (whole && t.levelAt > this.most.into) return 'It was still quick at the leveling plate: set the notching vanes sooner, or the slowing resistors harder.';
        if (whole && t.loss > 7 * Foot) return 'It stopped hard: loosen the brake’s springs, or have it set softer, and move the stopping point out to suit.';
        if (whole && Math.abs(t.stop) > this.most.off) return `It stopped ${t.stop * t.way > 0 ? 'past the floor: set the stopping point sooner' : 'short of the floor: set the stopping point later'}, or give its slow winding more poles.`;
        if (whole) return 'Its load changes how fast it runs and how far its brake slides it. As it was set it stops within about ⅛ in. of the floor, empty or full, and with a middling load much nearer.';
        return notes.trip();
      },
    };
  }
}
