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
  static Numbers = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
  static Ordinals = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

  // What it is controlled by: relays, or a computer.
  control = 'relay';

  constructor(lift) { this.lift = lift; }
  get id() { return `${this.key} ${this.control}`; }
  get stops() { return this.lift.floors.length; }
  // What the parts of the page that are for it alone are marked with.
  get words() { return [this.key, this.control]; }
  // What else is chosen of it, if there is anything to choose.
  get option() { return undefined; }

  // How it is run. Hoistway access is from the bottom landing or the top one.
  get modes() {
    const { stops } = this;
    return [['auto', 'Automatic'], ['independent', 'Independent service'], ['inspection', 'Inspection, from the car’s top'], ['access1', 'Hoistway access, first floor'], [`access${stops}`, `Hoistway access, ${Elevator.Names[stops - 1]} floor`]];
  }
  modeNote(inspecting) {
    const { stops } = this;
    return {
      auto: 'Calls are answered in the order the car comes to them, those up while it goes up and those down on its way back.',
      independent: 'Only car calls are answered. The doors stay open; hold Close until they are shut.',
      inspection: `The car goes only while Up or Down is held at its top, with every door shut${inspecting}`,
      access1: 'Open the first floor’s doors with the button, or pry the landing’s open, and hold Up: the car moves with the doors open until its apron clears the opening.',
      [`access${stops}`]: `With the ${Elevator.Names[stops - 1]} floor’s door open, hold Down: the car moves with the doors open until its top is at the floor.`,
    }[this.lift.settings.mode];
  }
  get hint() { return `Drag to turn it · scroll to zoom in on a part · 1 ${this.stops > 2 ? 'to' : 'and'} ${this.stops} send the car · F1 for the keys`; }
  // The places to look at and their keys, but for those whose figures are
  // floors'.
  get places() { return this.views.map(([place, label, k]) => [place, label, Number(k) && k <= this.stops ? '' : k]); }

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
  rideReadings(fastest, down = fastest) {
    const { lift } = this, { number, feet, off } = Desk, { Inch, Fpm } = Traction, from = () => lift.h - lift.floors[lift.near], at = () => Math.abs(from()) < 9 * Inch;
    return [
      ['Car floor', () => (at() ? off(from()) : `${feet(lift.h)} up`), () => at() && lift.v === 0 && Math.abs(from()) > 0.5 * Inch],
      ['Speed', () => { const v = lift.v / Fpm; return Math.abs(v) < 0.05 ? '0 fpm' : `${number(Math.abs(v), Math.abs(v) < 20 ? 1 : 0)} fpm ${v > 0 ? 'up' : 'down'}`; }, () => Math.abs(lift.v) > (lift.v > 0 ? fastest : down) * Fpm],
      ['Acceleration', () => `${number(lift.acceleration / 0.3048, 2)} ft/s²`],
      ['Releveled', () => `${lift.relevels} ${lift.relevels === 1 ? 'time' : 'times'}`],
    ];
  }
  doorReadings() {
    const { lift } = this, { number, Ordinals } = Desk, { Inch } = Traction;
    return [
      ['Car door open', () => `${number(Math.max(0, this.doors.car[0]) / Inch, 1)} in.`],
      ['Hoistway doors open', () => { const open = lift.floors.map((_, i) => lift.at(i).hatch[0] / Inch), any = open.flatMap((v, i) => (v > 0.05 ? [`${Ordinals[i]} ${number(v, 1)} in.`] : [])); return any.join(', ') || 'none'; }],
      ['Interlocks', () => this.interlocks()],
      ['Retiring cam', () => this.retiring()],
      ['Closer at this landing', () => `pulls ${number(this.doors.closerShut / (Traction.Pound * 9.81), 1)} lb, shut`],
      ['Clutch', () => this.clutch()],
    ];
  }
  loadSlider() { return ['load', 'Freight in the car', 0, 1.25 * this.capacity, 'H', Desk.pounds, () => this.worn.load, (v) => this.lift.configure({ load: v })]; }
  // The people who use it, and what they and the freight come to.
  trafficSlider() {
    const { traffic } = this.lift;
    return ['rate', 'People coming', 0, Traffic.Most, '', (v) => (v < 0.05 ? 'none' : `${Desk.number(v, v < 10 ? 1 : 0)} a minute`), () => traffic.settings.rate, (v) => traffic.set('rate', v < 0.05 ? 0 : v)];
  }
  trafficReadings() {
    const { lift } = this, { traffic } = lift, { number, pounds } = Desk, people = (n) => `${number(n)} ${n === 1 ? 'person' : 'people'}`;
    return [
      ['In the car', () => (traffic.riding.length ? `${people(traffic.riding.length)}, ${pounds(traffic.weight)}` : 'nobody')],
      ['With the freight', () => `${pounds(lift.works.load)}, ${number((100 * lift.works.load) / this.capacity)}% of capacity`, () => lift.works.load > this.capacity],
      ['Waiting, by floor', () => { const at = lift.floors.map(() => 0); for (const p of traffic.waiting) ++at[p.floor]; return at.some(Boolean) ? at.join(' · ') : 'nobody'; }],
      ['Carried so far', () => people(traffic.carried)],
      ['Average wait', () => (traffic.boarded ? `${number(traffic.averageWait)} s` : '—')],
      ['Took the stairs', () => people(traffic.gaveUp)],
    ];
  }
  // A new draw goes with having each its own again.
  get ownClosers() {
    const { lift } = this;
    return ['Door closers each of their own strength', '', () => lift.settings.closers, (on) => { if (on) lift.closers = Closers.draw(); lift.set('closers', on); }];
  }
  doorSwitches() {
    return [['Advance door opening', '', ...this.setting('advance')], ['Light curtain', 'E', ...this.setting('lightCurtain')], this.ownClosers, ['Grit in the hoistway doors’ sills', '', ...this.doorFault('debris')], ['Gummed-up lock pivots', '', ...this.doorFault('stickyLock')]];
  }
  stopSwitches() {
    return [['Power (the disconnect)', 'P', ...this.setting('power')], ['Stop switch, in the car', 'S', ...this.setting('carStop')], ['Stop switch, car top', '', ...this.setting('topStop')], ['Stop switch, pit', '', ...this.setting('pitStop')]];
  }
  // The landings whose doors aren't locked. Where the car stands a retiring cam leaves the
  // door shut and not locked.
  interlocks() {
    const { lift } = this, names = (is) => lift.floors.flatMap((_, i) => (is(lift.at(i)) ? [Desk.Ordinals[i]] : [])).join(', ');
    const loose = names((d) => !(d.doorLock && d.hatchContact));
    return !loose ? 'all made' : this.doors.cam && lift.floors.every((_, i) => lift.at(i).hatchShut) ? `shut, not locked, ${loose}` : `${loose} open`;
  }
  retiring() { const { cam } = this.doors; return !cam ? 'none on these doors' : cam.lifted ? 'lifted, the car to run' : cam.dropped ? 'down' : 'on its way'; }
  clutch() {
    const { z, inZone, interlock, clutch, frontForce, rearForce } = this.doors;
    if (interlock === 'e5a') return !inZone ? 'vane clear of the blocks' : frontForce > 1 ? 'vane on its opening block' : 'vane between the blocks';
    if (interlock === 'block') return Math.abs(z) > SolidBlock.VaneZone ? 'vane clear of the block' : Math.abs(frontForce) > 1 || Math.abs(rearForce) > 1 ? 'vane against the block' : 'vane in the block’s notch';
    if (interlock === 'nxt') return `${clutch.held[0] ? 'spread' : clutch.lever[0] > 0.995 * Nxt.Turn ? 'folded' : 'turning over'}${inZone ? '' : ', car door locked'}`;
    return inZone ? (clutch.locked ? 'zone lock caught' : 'in the unlocking zone') : 'zone lock set';
  }
  boardingNote() { const { lift, doors: m } = this; return Math.abs(lift.boarding) > 1 ? (m.car[0] > 0.6 * m.entrance.travel ? 'Loading…' : 'The load changes when the doors are open.') : ''; }
  fireNote() {
    const { c } = this;
    if (c.F2) return 'Phase II: a firefighter in the car. Hold Open or Close the whole way; let go early and the doors go back.';
    if (c.FS) return 'Phase I: the car goes to the first floor and waits there with its doors open. Turn the phase II key to run it from the car.';
    return 'Turn the phase I key and the car is recalled to the first floor.';
  }

  // The keys for calls: the figures from the car, and with Shift from the
  // landings, up, those for down being the keys under the figures.
  static Under = ['', '', 'W', 'E', 'R', 'T', 'Y', 'U', 'I'];
  get calling() {
    const { stops: n } = this, { Under } = Desk, names = Elevator.Names;
    const keys = (from, to) => (n === 2 ? `Shift+${from}` : `Shift+${from}${n > 3 ? ' to' : ''} Shift+${to}`);
    return [
      [n > 2 ? `1 to ${n}` : '1 2', 'Car calls'],
      [keys(1, n - 1), n > 2 ? `Hall calls up, from the first floor to the ${names[n - 2]}` : 'Hall call up, from the first floor'],
      [keys('W', Under[n]), n > 2 ? `Hall calls down, from the second floor to the ${names[n - 1]}: the keys under 2 to ${n}` : 'Hall call down, from the second floor: the key under 2'],
    ];
  }
  // By where the key is, since what it types with Shift differs by keyboard.
  get shifted() {
    const { stops: n } = this, out = {};
    for (let k = 1; k <= n; ++k) {
      out[`Digit${k}`] = `hall${k}${k < n ? 'U' : 'D'}`;
      if (k > 1) out[`Key${Desk.Under[k]}`] = `hall${k}D`;
    }
    return out;
  }
  // The places that figures stand for, as far as they are not floors'.
  get looking() {
    const left = [[5, 'the car'], [6, 'its door operator', 'the car’s door operator'], [7, 'its top', 'the car’s top'], [8, 'the landing'], [9, 'the pit']].filter(([k]) => k > this.stops);
    return [left.length > 2 ? `${left[0][0]} to 9` : left.map(([k]) => k).join(' '), `Look at ${left.map(([, what, first], i) => (i ? what : first || what)).join(', ')}`];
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
    ['A', 'Part labels on or off'], ['V', 'See through the doors, the cab and the covers, or not'], ['U', 'Cab shown or hidden'], ['Z', 'Walls shown or hidden'], ['D', 'Shadows on or off: off is easier on the graphics card'],
    ['\\', 'Sound on or off'], ['[ ]', 'Quieter, louder'],
    ['+ −', 'Zoom in, out (or scroll, toward the pointer)'], ['F1, ?', 'Show or hide these keys'],
  ];
  commonKeys() {
    const { lift } = this, Things = ['none', 'hand', 'gauge'], modes = this.modes.map(([mode]) => mode);
    const next = (list, v) => list[(list.indexOf(v) + 1) % list.length], flip = (name) => () => lift.set(name, !lift.settings[name]);
    return {
      ...Object.fromEntries(lift.floors.map((_, k) => [k + 1, () => lift.press(`car${k + 1}`)])),
      s: flip('carStop'), p: flip('power'), e: flip('lightCurtain'), i: () => lift.set('mode', next(modes, lift.settings.mode)),
      h: (e) => this.load((e.shiftKey ? -250 : 250) * Traction.Pound), b: () => this.obstruct(next(Things, lift.car.obstruction)),
    };
  }
  commonHeld() {
    const { lift } = this;
    return { o: () => 'doorOpen', c: () => 'doorClose', arrowup: () => 'up', arrowdown: () => 'down', k: () => `key${lift.near + 1}`, l: () => `pry${lift.near + 1}` };
  }
}
