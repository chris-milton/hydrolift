'use strict';

// The controller: relays, wired as a ladder. Each one's coil is fed through
// the others' contacts and the switches in the hoistway, the car and the
// machine room, and each takes a moment to pull in and to let go, so what
// happens in what order is the relays' own doing.
//
// It is a two-stop selective collective controller of the kind built around a
// valve like the UC4, put together for this simulation from what such
// controllers do; it is no one maker's drawing.
class Relay {
  constructor(name, title, coil, { pick = 0.016, drop = 0.01, timer = '' } = {}) {
    Object.assign(this, { name, title, coil, pick, drop, timer });
    this.forced = '';  // held 'in' or blocked 'out' by hand
    this.reset();
  }
  reset() {
    this.fed = this.in = false;
    this.wait = 0;
    this.travel = 0;  // of its armature, for the drawing
    this.operations = 0;
  }
  // The coil fed or not for this long.
  step(dt, fed) {
    this.fed = fed;
    const want = this.forced ? this.forced === 'in' : fed;
    if (want === this.in) {
      this.wait = 0;
    } else {
      this.wait += dt;
      if (this.forced || this.wait >= (want ? this.pick : this.drop)) {
        this.in = want;
        this.wait = 0;
        if (want) ++this.operations;
      }
    }
    this.travel += Math.max(-dt / 0.02, Math.min(dt / 0.02, (this.in ? 1 : 0) - this.travel));
  }
  // How far a timer has run, for one that has some time to run.
  get run() { return this.timer && this.fed !== this.in ? this.wait / (this.fed ? this.pick : this.drop) : this.in ? 1 : 0; }
}

const Controller = (() => {
  // c.X is relay X's front contact, made when it is in; i has the switches.
  // The rungs, as they stand in the cabinet, top row first.
  const Rows = [
    [
      ['SAF', 'Safety string: the stop switches and the top final limit', (c, i) => i.live && i.stops && i.topFinal],
      ['IL', 'Hoistway door interlocks, both landings', (c, i) => i.live && i.interlocks],
      ['CG', 'Car gate switch', (c, i) => i.live && i.gate],
      ['DR', 'Doors proved, or bypassed for hoistway access', (c, i) => i.live && c.SAF && ((c.IL && c.CG) || (c.AC && i.accessOk))],
      ['DZ', 'Door zone', (c, i) => i.live && i.doorZone],
      ['1F', 'Car at the first floor', (c, i) => i.live && i.zone1],
      ['2F', 'Car at the second floor', (c, i) => i.live && i.zone2],
      ['LV', 'Stopped level', (c, i) => i.live && c.DZ && !c.LU && !c.LD && !c.US && !c.DL],
    ],
    [
      ['1C', 'Car call, first floor', (c, i) => i.live && (i.car1 || c['1C']) && calls(c) && !(c['1F'] && (c.DO || (c.F2 && c.LV))) && !i.cancel],
      ['2C', 'Car call, second floor', (c, i) => i.live && (i.car2 || c['2C']) && calls(c) && !(c['2F'] && (c.DO || (c.F2 && c.LV))) && !i.cancel],
      ['1U', 'Hall call up, first floor', (c, i) => i.live && (i.hall1 || c['1U']) && calls(c) && !c.FS && !c.IS && !(c['1F'] && c.DO)],
      ['2D', 'Hall call down, second floor', (c, i) => i.live && (i.hall2 || c['2D']) && calls(c) && !c.FS && !c.IS && !(c['2F'] && c.DO)],
      ['UP', 'Up direction', (c, i) => i.live && c.SAF && !c.IN && !c.AC && !c.DN && upward(c) && (!c['2F'] || (c.UP && c.LU)), { pick: 0.014 }],
      ['DN', 'Down direction', (c, i) => i.live && c.SAF && !c.IN && !c.AC && !c.UP && downward(c) && (!c['1F'] || (c.DN && c.LD)), { pick: 0.024 }],
      ['LU', 'Leveling up: below the floor', (c, i) => i.live && i.below && !c.DL],
      ['LD', 'Leveling down: above the floor', (c, i) => i.live && i.above && !c.US],
    ],
    [
      ['P', 'Pump called for', (c, i) => i.live && i.power && c.SAF && !c.LO && i.upLimit && !i.overload
        && ((c.DR && c.UP && !c.DO && (!c['2F'] || c.LU)) || (c.LU && levels(c)) || (byHand(c) && c.DR && i.handUp))],
      ['PR', 'Pump run-on, half a second past the stop', (c, i) => i.live && c.P, { drop: 0.5, timer: 'off' }],
      ['ST', 'Star to delta timer', (c, i) => i.live && c.M, { pick: 1.3, timer: 'on' }],
      ['U', 'Up valve, U', (c, i) => i.live && c.US && i.upSlow && ((c.DR && c.UP && !c['2F']) || (byHand(c) && i.handUp))],
      ['US', 'Up stop valve, US', (c, i) => i.live && i.power && c.SAF && c.Δ && i.upLimit && !c.DL
        && ((c.DR && c.UP && !c.DO && (!c['2F'] || c.LU)) || (c.LU && levels(c)) || (byHand(c) && c.DR && i.handUp))],
      ['D', 'Down valve, D', (c, i) => i.live && c.DL && i.downSlow && ((c.DR && c.DN && !c['1F']) || (byHand(c) && i.handDown))],
      ['DL', 'Down leveling valve, DL', (c, i) => i.live && c.SAF && i.downLimit && i.pressure && !c.US && !c.P
        && ((c.DR && c.DN && !c.DO && (!c['1F'] || c.LD)) || (c.LD && levels(c)) || (byHand(c) && c.DR && i.handDown))],
      ['LT', 'Low oil timer: the longest an up run should take', (c, i) => i.live && c.P && c.M, { pick: 25, timer: 'on' }],
    ],
    [
      ['DO', 'Doors open', (c, i) => i.live && !c.IN && opening(c, i)],
      ['DT', 'Door time', (c, i) => i.live && c.OL && !i.doorOpen && !i.curtain && !here(c), { pick: 4, timer: 'on' }],
      ['NT', 'Nudging: something has kept the doors open too long', (c, i) => i.live && !c.CL && (c.NT || (c.OL && i.curtain && !c.IS && !c.F2)), { pick: 20, timer: 'on' }],
      ['OL', 'Door open limit', (c, i) => i.live && i.openLimit],
      ['CL', 'Door close limit', (c, i) => i.live && i.closeLimit],
      ['WO', 'Doors were fully open, on independent or fire service', (c, i) => i.live && (c.IS || c.F2) && (c.OL || (c.WO && !c.CL))],
      ['LO', 'Low oil: down, and out of service', (c, i) => i.live && (c.LT || c.LO) && !i.reset],
      ['LX', 'Doors cycled after low oil or a lost supply', (c, i) => i.live && (c.LO || c.BL) && (c.LX || (c.DT && c['1F']))],
    ],
    [
      ['IN', 'Inspection, from the car’s top', (c, i) => i.live && i.inspection],
      ['AC', 'Hoistway access', (c, i) => i.live && i.access && !c.IN],
      ['IS', 'Independent service', (c, i) => i.live && i.independent && !c.FS && !c.IN && !c.AC],
      ['FS', 'Fire service, phase I', (c, i) => i.live && (i.fire === 'on' || i.smoke1 || i.smoke2 || (c.FS && i.fire !== 'reset'))],
      ['FA', 'Fire at the first floor: recall to the second', (c, i) => i.live && c.FS && (i.smoke1 || c.FA) && i.fire !== 'on'],
      ['F2', 'Fire service, phase II', (c, i) => i.live && c.FS && i.fire2 !== 'off' && (c.F2 || (c.OL && recalled(c)))],
      ['BL', 'Battery lowering', (c, i) => !i.power && i.battery && !(c.BL && c.LX && c.CL) && !i.spent, { pick: 4, timer: 'on' }],
    ],
  ];
  // The motor's contactors, bigger, below.
  const Contactors = [
    ['M', 'Line contactor', (c, i) => i.live && i.power && c.SAF && !i.overload && (c.P || c.PR), { pick: 0.03, drop: 0.02 }],
    ['Y', 'Star contactor', (c, i) => i.live && c.M && !c.ST && !c.Δ, { pick: 0.03, drop: 0.02 }],
    ['Δ', 'Delta contactor', (c, i) => i.live && c.M && c.ST && !c.Y, { pick: 0.03, drop: 0.02 }],
  ];

  // Contacts used together, as they would be wired in one place.
  const calls = (c) => !c.LO && !c.BL && !c.IN && !c.AC && (!c.FS || c.F2);
  const recalling = (c) => c.FS && !c.F2;
  const recalled = (c) => (c.FA ? c['2F'] : c['1F']);
  const upward = (c) => !c.LO && !c.BL && (recalling(c) ? c.FA : c['2C'] || c['2D']);
  const downward = (c) => c.LO || c.BL || (recalling(c) ? !c.FA : c['1C'] || c['1U']);
  // The car may level with the doors open, in the door zone.
  const levels = (c) => (c.DZ || (c.IL && c.CG)) && !c.IN && !c.AC && (c['1F'] || c['2F']);
  const byHand = (c) => c.IN || c.AC;
  const here = (c) => (c['1F'] && (c['1C'] || c['1U'])) || (c['2F'] && (c['2C'] || c['2D']));

  // What opens the doors, and holds them open.
  function opening(c, i) {
    if (c.AC) return c.DO || (c.DZ && i.doorOpen);
    if (!c.DZ) return false;
    const stopped = c.LV && !c.P;
    if (c.LO || c.BL) return !c.DT && ((c['1F'] && stopped && !c.LX) || c.DO || i.doorOpen);
    if (c.F2) return i.fire2 === 'hold' ? c.DO || c.WO : !i.doorClose && (i.doorOpen || c.WO);
    if (c.FS) return recalled(c) && (stopped || c.DO);
    if (c.IS) return !i.doorClose && (i.doorOpen || c.WO || c.DO || (here(c) && stopped));
    if (c.NT) return false;
    return !(c.DT || i.doorClose) && (c.DO || i.doorOpen || (here(c) && stopped));
  }

  return class Controller {
    constructor() {
      this.rows = Rows.map((row) => row.map(([name, title, coil, times]) => new Relay(name, title, coil, times)));
      this.contactors = Contactors.map(([name, title, coil, times]) => new Relay(name, title, coil, times));
      this.relays = [...this.rows.flat(), ...this.contactors];
      this.by = Object.fromEntries(this.relays.map((r) => [r.name, r]));
      this.reset();
    }

    reset() {
      for (const r of this.relays) r.reset();
      this.contacts = Object.fromEntries(this.relays.map((r) => [r.name, false]));
      this.spent = false;
      this.live = true;
    }

    // One step with the switches as they are. The battery unit has a supply of
    // its own, and feeds the rest of the relays while it is in.
    step(dt, switches) {
      const c = this.contacts, i = switches;
      // It lowers the car once for each loss of power.
      if (i.power) this.spent = false;
      else if (c.BL && c.LX && c.CL) this.spent = true;
      i.spent = this.spent;
      i.live = this.live = i.power || c.BL;
      const fed = this.relays.map((r) => r.coil(c, i));
      this.relays.forEach((r, k) => r.step(dt, fed[k]));
      for (const r of this.relays) c[r.name] = r.in;
    }

    // What they do outside the cabinet: the motor's feed, the valve's coils,
    // and what is asked of the door operator.
    get motor() { const c = this.contacts; return !c.M ? 'off' : c.Δ ? 'delta' : c.Y ? 'star' : 'off'; }
    get coils() { const { U, US, D, DL } = this.contacts; return { U, US, D, DL }; }
    get doors() { const c = this.contacts; return c.DO ? 'open' : c.NT || recalling(c) ? 'nudge' : 'close'; }

    // Blocked by hand: in, out, or free again.
    force(name, how) { this.by[name].forced = how; }
    get forced() { return this.relays.filter((r) => r.forced); }
  };
})();
