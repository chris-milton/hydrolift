'use strict';

// What the page beside the picture shows and does for an elevator: its lamps,
// readings, sliders, switches, places to look at and keys, as tables the page
// is put together from. Here is what every elevator's has in common; each kind
// adds its own.
//
// A reading is a name, what it shows, and when that is a warning. A slider is
// an id, a name, from and to, a key hint, how its value is written, and how it
// is read and set. A switch is a name, a key hint, and how it is read and set.
class Desk {
  static number(value, decimals = 0) {
    const v = Math.abs(value) < 0.5 * 10 ** -decimals ? 0 : value;  // no minus sign on nothing
    return v.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  }
  static feet(meters) {
    const { number } = Desk, inches = meters / Traction.Inch, whole = Math.trunc(Math.round(inches * 10) / 120), rest = Math.abs(inches - 12 * whole);
    return whole ? `${whole} ft ${number(rest, 1)} in.` : `${number(inches, 1)} in.`;
  }
  static off(h) { return Math.abs(h) < 0.0004 ? 'level' : `${Desk.number(Math.abs(h) / Traction.Inch, 2)} in. ${h > 0 ? 'above' : 'below'}`; }
  // What is told of a relay on the panel, and what a click on it would do.
  static relayNote(r) {
    if (!r) return 'Click a relay to block it out, again to hold it in, and again to free it.';
    const { number } = Desk, state = r.forced ? `${r.forced === 'in' ? 'Held in' : 'Blocked out'} by hand` : r.in ? 'In' : 'Out';
    return `${r.name}: ${r.title}. ${state}${r.timer && r.fed !== r.in ? `, timing (${number(r.wait, 1)} s)` : ''}, pulled in ${number(r.operations)} ${r.operations === 1 ? 'time' : 'times'}. Click to ${{ '': 'block it out', out: 'hold it in', in: 'free it' }[r.forced]}.`;
  }
  static pounds(v) { return `${Desk.number(v / Traction.Pound)} lb`; }
  static amount(v) { return v < 0.005 ? 'none' : `${Desk.number(100 * v)}%`; }
  static Ordinals = ['1st', '2nd', '3rd', '4th'];

  constructor(lift) { this.lift = lift; }

  // The things in a page's lines, short to write.
  get c() { return this.lift.contacts; }
  get doors() { return this.lift.car; }
  get trip() { return this.lift.last; }
  get worn() { return this.lift.works.settings; }

  setting(name) { return [() => this.lift.settings[name], (on) => this.lift.set(name, on)]; }
  failing(name) { return [() => this.worn[name], (on) => this.lift.configure({ [name]: on })]; }
  slides(name) { return [() => this.worn[name], (v) => this.lift.configure({ [name]: v })]; }
  doorFault(name) {
    const { lift } = this;
    return [() => this.doors.settings[name], (on) => {
      for (const d of [lift.car, ...lift.landings]) d.configure({ ...d.settings, [name]: on });
      lift.wake();
    }];
  }
  obstruct(what) { this.lift.car.setObstruction(what); this.lift.wake(); }
  load(by) {
    const { lift } = this;
    lift.configure({ load: Math.min(1.25 * this.capacity, Math.max(0, lift.works.settings.load + by)) });
  }
  get travel() { return this.lift.h / this.lift.top; }

  // The stop, the load and the doors, that any car has.
  rideReadings(fastest) {
    const { lift } = this, { number, feet, off } = Desk, { Inch, Fpm } = Traction, from = () => lift.h - lift.floors[lift.near], at = () => Math.abs(from()) < 9 * Inch;
    return [
      ['Car floor', () => (at() ? off(from()) : `${feet(lift.h)} up`), () => at() && lift.v === 0 && Math.abs(from()) > 0.5 * Inch],
      ['Speed', () => { const v = lift.v / Fpm; return Math.abs(v) < 0.05 ? '0 fpm' : `${number(Math.abs(v), Math.abs(v) < 20 ? 1 : 0)} fpm ${v > 0 ? 'up' : 'down'}`; }, () => Math.abs(lift.v) > fastest * Fpm],
      ['Acceleration', () => `${number(lift.acceleration / 0.3048, 2)} ft/s²`],
      ['Releveled', () => `${lift.relevels} ${lift.relevels === 1 ? 'time' : 'times'}`],
    ];
  }
  doorReadings() {
    const { lift } = this, { number, Ordinals } = Desk, { Inch } = Traction;
    return [
      ['Car door open', () => `${number(Math.max(0, this.doors.car[0]) / Inch, 1)} in.`],
      ['Hoistway doors open', () => { const open = lift.floors.map((_, i) => lift.at(i).hatch[0] / Inch), any = open.flatMap((v, i) => (v > 0.05 ? [`${Ordinals[i]} ${number(v, 1)} in.`] : [])); return any.join(', ') || 'none'; }],
      ['Interlocks', () => { const open = lift.floors.flatMap((_, i) => { const d = lift.at(i); return d.doorLock && d.hatchContact ? [] : [Ordinals[i]]; }); return open.length ? `${open.join(', ')} open` : 'all made'; }],
      ['Clutch', () => this.clutch()],
    ];
  }
  loadSlider() { return ['load', 'In the car', 0, 1.25 * this.capacity, 'H', Desk.pounds, () => this.worn.load, (v) => this.lift.configure({ load: v })]; }
  doorSwitches() {
    return [['Advance door opening', '', ...this.setting('advance')], ['Light curtain', 'E', ...this.setting('lightCurtain')], ['Grit in the hoistway doors’ sills', '', ...this.doorFault('debris')], ['Gummed-up lock pivots', '', ...this.doorFault('stickyLock')]];
  }
  stopSwitches() {
    return [['Power (the disconnect)', 'P', ...this.setting('power')], ['Stop switch, in the car', 'S', ...this.setting('carStop')], ['Stop switch, car top', '', ...this.setting('topStop')], ['Stop switch, pit', '', ...this.setting('pitStop')]];
  }
  clutch() {
    const m = this.doors;
    return m.inZone ? (m.clutch.locked ? 'zone lock caught' : 'in the unlocking zone') : 'zone lock set';
  }
  boardingNote() { const { lift, doors: m } = this; return Math.abs(lift.boarding) > 1 ? (m.car[0] > 0.6 * m.entrance.travel ? 'Loading…' : 'The load changes when the doors are open.') : ''; }
  fireNote() {
    const { c } = this;
    if (c.F2) return 'Phase II: a firefighter in the car. Hold Open or Close the whole way; let go early and the doors go back.';
    if (c.FS) return 'Phase I: the car goes to the first floor and waits there with its doors open. Turn the phase II key to run it from the car.';
    return 'Turn the phase I key and the car is recalled to the first floor.';
  }

  // What the keys do on any elevator, as listed for the reader and as done.
  // The page adds those that work the view.
  static Running = [
    ['O', 'Hold: door open button'], ['C', 'Hold: door close button'], ['S', 'Stop switch in the car'], ['P', 'Power on or off'], ['↑ ↓', 'Hold: run up or down, on inspection or hoistway access'],
    ['I', 'Next operation: automatic, independent, inspection, access'], ['H', '250 lb more in the car (Shift: less)'], ['E', 'Light curtain on or off'], ['B', 'Put a hand, a force gauge or nothing in the doorway'],
    ['K, L', 'Hold: the key in the hoistway door where the car is, and pry it'],
  ];
  static Viewing = [
    ['Backspace', 'Clear the faults, and leave the rest as it is'], ['R', 'Reset everything'], ['Space', 'Pause or resume'], ['T', 'Slow motion'], ['F', 'Keep the view with the car, or not'],
    ['A', 'Part labels on or off'], ['V', 'See through the car door, the cab and the covers, or not'], ['U', 'Cab shown or hidden'], ['Z', 'Walls shown or hidden'], ['D', 'Shadows on or off: off is easier on the graphics card'],
    ['\\', 'Sound on or off'], ['[ ]', 'Quieter, louder'],
    ['+ −', 'Zoom in, out (or scroll, toward the pointer)'], ['F1, ?', 'Show or hide these keys'],
  ];
  // Those with Shift, a call at a landing each, are `shifted`, by where the key
  // is, since what it types then differs by keyboard.
  commonKeys() {
    const { lift } = this, Things = ['none', 'hand', 'gauge'], modes = this.modes.map(([mode]) => mode);
    const next = (list, v) => list[(list.indexOf(v) + 1) % list.length], flip = (name) => () => lift.set(name, !lift.settings[name]);
    return {
      s: flip('carStop'), p: flip('power'), e: flip('lightCurtain'), i: () => lift.set('mode', next(modes, lift.settings.mode)),
      h: (e) => this.load((e.shiftKey ? -250 : 250) * Traction.Pound), b: () => this.obstruct(next(Things, lift.car.obstruction)),
    };
  }
  commonHeld() {
    const { lift } = this;
    return { o: () => 'doorOpen', c: () => 'doorClose', arrowup: () => 'up', arrowdown: () => 'down', k: () => `key${lift.near + 1}`, l: () => `pry${lift.near + 1}` };
  }
}
