'use strict';

// A controller: relays, wired as a ladder. Each one's coil is fed through the
// others' contacts and the switches in the hoistway, the car and the machine
// room, and each takes a moment to pull in and to let go, so what happens in
// what order is the relays' own doing.
//
// The one here is a selective collective controller for two to four stops, of the kind
// built around a valve like the UC4, put together for this simulation from what such
// controllers do; it is no one maker's drawing.
class Relay {
  // A timer may have a contact that doesn't wait, made as soon as its coil is fed,
  // and that goes by a name of its own.
  constructor(name, title, coil, { pick = 0.016, drop = 0.01, timer = '', early = '' } = {}) {
    Object.assign(this, { name, title, coil, pick, drop, timer, early });
    this.forced = '';  // held 'in' or blocked 'out' by hand
    this.reset();
  }
  reset() {
    this.fed = this.in = false;
    this.wait = 0;
    this.travel = 0;  // of its armature, for the drawing
    this.operations = 0;
    this.since = 0;  // it last moved
  }
  // The coil fed or not for this long.
  step(dt, fed) {
    this.fed = fed;
    this.since += dt;
    const want = this.forced ? this.forced === 'in' : fed;
    if (want === this.in) {
      this.wait = 0;
    } else {
      this.wait += dt;
      if (this.forced || this.wait >= (want ? this.pick : this.drop)) {
        this.in = want;
        this.wait = this.since = 0;
        if (want) ++this.operations;
      }
    }
    this.travel += Math.max(-dt / 0.02, Math.min(dt / 0.02, (this.in ? 1 : 0) - this.travel));
  }
  // How far a timer has run, for one that has some time to run.
  get run() { return this.timer && this.fed !== this.in ? this.wait / (this.fed ? this.pick : this.drop) : this.in ? 1 : 0; }
}

// A panel of them: the small relays as they stand, row by row from the top, the
// contactors below. Each is given as its name, what it is for, what feeds
// its coil (from the relays' contacts and the switches) and its times.
class RelayPanel {
  constructor(rows, contactors) {
    const relay = ([name, title, coil, times]) => new Relay(name, title, coil, times);
    this.rows = rows.map((row) => row.map(relay));
    this.contactors = contactors.map(relay);
    this.relays = [...this.rows.flat(), ...this.contactors];
    this.by = Object.fromEntries(this.relays.map((r) => [r.name, r]));
  }

  reset() {
    for (const r of this.relays) r.reset();
    this.contacts = Object.fromEntries(this.relays.map((r) => [r.name, false]));
    this.live = true;
  }

  // One step with the switches as they are, every coil fed by the contacts as
  // they stood before it.
  step(dt, switches) {
    const c = this.contacts;
    switches.live = this.live = this.supplied(switches);
    const fed = this.relays.map((r) => r.coil(c, switches));
    this.relays.forEach((r, k) => r.step(dt, fed[k]));
    for (const r of this.relays) {
      c[r.name] = r.in;
      if (r.early) c[r.early] = r.fed;
    }
  }
  supplied(switches) { return switches.power; }

  // Blocked by hand: in, out, or free again.
  force(name, how) { this.by[name].forced = how; }
  // Every one free again. Those held in fall out first, or one that keeps itself
  // in by its own contact would stay as the hand left it.
  free() {
    for (const r of this.relays) {
      if (r.forced === 'in' && r.in) { this.contacts[r.name] = r.in = r.fed = false; r.wait = r.since = 0; }
      r.forced = '';
    }
  }
  get forced() { return this.relays.filter((r) => r.forced); }
}

// Nudging's timer starts with the doors fully open, and keeps itself going, by
// the contact that doesn't wait, till they are shut: closing part way and
// opening again doesn't start it over. Then it is slow to let go, which gives the
// car time to be off before a call there can open them again.
const Nudging = { pick: 20, drop: 2, timer: 'on', early: 'NI' };

const Controller = (() => {
  // Phase I recalls it to the first floor.
  const recalling = (c) => c.FS && !c.F2;
  // The circuit, for a car with so many floors to go to.
  const circuit = (floors) => {
    const Every = Array.from({ length: floors }, (_, k) => k + 1), named = (k) => Elevator.Names[k - 1];
    const some = (test) => Every.some(test);

    // Contacts used together, as they would be wired in one place.
    const byHand = (c) => c.IN || c.AC;
    // Out of oil, or on the battery: down to the first floor, whatever is called.
    const low = (c) => c.LO || c.BL;
    const calls = (c) => !low(c) && !byHand(c) && (!c.FS || c.F2);
    const called = (c, k) => c[`${k}C`] || c[`${k}U`] || c[`${k}D`] || (k === 1 && (low(c) || recalling(c)));
    // Going on up, or down, with calls that way.
    const onUp = (c) => c.UP && c.UA, onDown = (c) => c.DN && c.DA;
    // A call at this landing that the car is standing at, and that it would
    // answer now, by which way it is going.
    const here = (c) => c.LZ && some((k) => c[`${k}F`] && (c[`${k}C`] || (c[`${k}U`] && !c.HD && !onDown(c)) || (c[`${k}D`] && !c.HU && !onUp(c))));
    const hallUp = (c) => some((k) => c[`${k}F`] && c[`${k}U`]), hallDown = (c) => some((k) => c[`${k}F`] && c[`${k}D`]);
    // Which way it will go on from here.
    const goesUp = (c) => onUp(c) || (!onDown(c) && (hallUp(c) ? c.LW || !hallDown(c) : !hallDown(c) && c.UA));
    const goesDown = (c) => onDown(c) || (!onUp(c) && (hallDown(c) ? !c.LW || !hallUp(c) : !hallUp(c) && c.DA && !c.UA));
    // Each landing has two roller switches, worked by a vane on the car. Coming up
    // it meets the lower one first, and coming down the upper one, where the car is
    // to slow down if it stops there. At the floor it is on both.
    const either = (i, k) => i.lower[k - 1] || i.upper[k - 1], slowdown = (c, i, k) => (c.UP && i.lower[k - 1]) || (c.DN && i.upper[k - 1]);
    // The car has just met a landing's slowdown switch, and is to stop there: for a
    // car call, a hall call the same way, or nothing further to go for.
    const stopHere = (c, i) => c.AW && some((k) => slowdown(c, i, k) && c[`${k}F`] && (c[`${k}C`] || (c.UP && (c[`${k}U`] || !c.UA)) || (c.DN && (c[`${k}D`] || !c.DA))));
    // Just above a floor, wherever it came from: on the upper switch only.
    const above = (i) => some((k) => i.upper[k - 1] && !i.lower[k - 1]);
    // Every door shut, whether the one the car is at is locked or not: a retiring cam, where
    // the doors have one, has that one unlocked until the car is to run.
    const shut = (c, i) => c.SAF && c.CG && i.closed;
    // Somewhere to go, and free to.
    const leaves = (c) => !byHand(c) && !c.DO && !c.RO && (c.NT || !here(c)) && (c.UP || c.DN) && !(c.ST && c.LZ);
    // The leveling switches may move the car, its doors open or shut.
    const levels = (c) => c.LZ && (c.DR || c.DZ) && !c.RN && !byHand(c);
    // A call is answered once the car has stopped there and opens its doors, or
    // on phase II has only stopped.
    const answered = (c, k) => c[`${k}F`] && c.LV && (c.DO || c.F2);

    // The stop switch in the car has a second contact, made as it is thrown. At a
    // landing, with the doors not shut, that opens them and keeps them so, whatever
    // would have them shut.
    const held = (c, i) => i.stopThrown && c.DZ && !c.CL && !byHand(c);
    // What opens the doors, and holds them open.
    function opening(c, i) {
      if (c.AC) return c.DO || (c.DZ && i.doorOpen);
      if (held(c, i)) return true;
      // With advance opening they start as it levels in for a stop, once it is in
      // the door zone.
      if (!c.DZ || c.RN || !(c.LV || c.DO || (i.advance && c.ST))) return false;
      if (low(c)) return !c.DT && ((c['1F'] && c.LV && !c.LX) || c.DO || i.doorOpen);
      if (c.F2) return i.fire2 === 'hold' ? c.DO || c.WO : !i.doorClose && (i.doorOpen || c.WO);
      if (c.FS) return c['1F'];
      if (c.IS) return !i.doorClose && (i.doorOpen || c.WO || c.DO || here(c));
      // Nudging, neither a call nor the light curtain opens them again.
      if (c.NT) return false;
      return !(c.DT || i.doorClose) && (c.DO || i.doorOpen || here(c));
    }

    // A landing's switches, either of them, pull in the relay for its floor, which
    // stays in until the car comes to another's, and lights that floor's figure in
    // the car.
    const floor = (k) => [`${k}F`, `The last floor it came to is the ${named(k)}`, (c, i) => i.live && (either(i, k) || (c[`${k}F`] && !some((j) => j !== k && c[`${j}F`])))];
    const carCall = (k) => [`${k}C`, `Car call, ${named(k)} floor`, (c, i) => i.live && (i[`car${k}`] || c[`${k}C`]) && calls(c) && !answered(c, k) && !i.cancel];
    const hallCall = (k, way) => {
      const name = `${k}${way}`, on = way === 'U' ? 'HU' : 'HD', button = `hall${name}`;
      return [name, `Hall call ${way === 'U' ? 'up' : 'down'}, ${named(k)} floor`,
              (c, i) => i.live && (i[button] || c[name]) && calls(c) && !c.FS && !c.IS && !(answered(c, k) && c[on])];
    };
    // Calls above the last floor it came to, or below it.
    const beyond = (c, way) => some((j) => c[`${j}F`] && some((k) => way * (k - j) > 0 && called(c, k)));

    // A relay for each floor and each call, and those that go by them, eight to a
    // row.
    const floorRelays = Every.map(floor), carCalls = Every.map(carCall), hallCalls = [...Every.slice(0, -1).map((k) => hallCall(k, 'U')), ...Every.slice(1).map((k) => hallCall(k, 'D'))];
    const ahead = [
      ['UA', 'Calls above that floor', (c, i) => i.live && beyond(c, 1)],
      ['DA', 'Calls below that floor', (c, i) => i.live && beyond(c, -1)],
    ];
    const zones = [
      ['LZ', 'Leveling zone', (c, i) => i.live && i.zone],
      ['DZ', 'Door zone', (c, i) => i.live && i.doorZone],
      ['LU', 'Leveling up: below the floor', (c, i) => i.live && i.below && !c.DL],
      ['LD', 'Leveling down: above the floor', (c, i) => i.live && i.above && !c.US],
    ];

    // c.X is relay X's front contact, made when it is in; i has the switches.
    // The rungs, as they stand in the cabinet, top row first.
    const Rows = [
      [
        ['SAF', 'Safety string: the stop switches and the top final limit', (c, i) => i.live && i.stops && i.topFinal],
        ['IL', 'Hoistway door interlocks, every landing', (c, i) => i.live && i.interlocks],
        ['CG', 'Car gate switch', (c, i) => i.live && i.gate],
        ['DR', 'Doors proved, or bypassed for hoistway access', (c, i) => i.live && c.SAF && ((c.IL && c.CG) || (c.AC && i.accessOk))],
        ['RN', 'Run', (c, i) => i.live && c.DR && !byHand(c) && !c.DO && (c.RN || c.NT || !here(c)) && (c.UP || c.DN) && !(c.ST && c.LZ), { pick: 0.04, drop: 0.03 }],
        ['ST', 'Stop, and slow down for it: at the slowdown switch of a floor with a call, or near the top or bottom one', (c, i) => i.live && c.SAF && ((c.RN && (stopHere(c, i) || (c.HM && !c.DA && above(i)) || (c.UP && !i.upSlow) || (c.DN && !i.downSlow)))
          || (c.ST && (c.RN || c.P || c.DL || (c.LZ && !c.LV)))), { pick: 0.02 }],
        ['AW', 'Between floors: slow to let go, and only while it is still in can the next floor’s switch stop the car', (c, i) => i.live && c.RN && !some((k) => either(i, k)), { drop: 0.06 }],
        ['HM', 'Stopped between floors with nowhere to go: down to the next', (c, i) => i.live && shut(c, i) && !c.LZ && !byHand(c) && !low(c) && (c.HM || (!c.UP && !c.DN)), { pick: 2, timer: 'on' }],
      ],
      ...(floors < 4 ? [[...floorRelays, ...carCalls, ...ahead], [...hallCalls, ...zones]] : [[...floorRelays, ...carCalls], [...hallCalls, ...ahead], zones]),
      [
        ['UP', 'Up direction', (c, i) => i.live && c.SAF && !byHand(c) && !low(c) && !c.DN && ((c.UA && !c.HD) || (c.UP && c.RN)), { pick: 0.014, drop: 0.03 }],
        ['DN', 'Down direction', (c, i) => i.live && c.SAF && !byHand(c) && !c.UP && ((c.DA && !c.HU) || c.HM || (low(c) && !(c['1F'] && c.LZ)) || (c.DN && c.RN)), { pick: 0.024, drop: 0.03 }],
        ['LW', 'It last went up', (c, i) => i.live && ((c.US && c.RN) || (c.LW && !(c.DL && c.RN)))],
        ['HU', 'Will go on up from this stop', (c, i) => i.live && !c.HD && calls(c) && (((c.ST || c.DO) && goesUp(c)) || (c.HU && !(c.CL && !c.ST && !c.DO)))],
        ['HD', 'Will go on down from this stop', (c, i) => i.live && !c.HU && calls(c) && (((c.ST || c.DO) && goesDown(c)) || (c.HD && !(c.CL && !c.ST && !c.DO))), { pick: 0.024 }],
        ['LV', 'Stopped level, and not just going by', (c, i) => i.live && c.LZ && c.DZ && !c.LU && !c.LD && !c.US && !c.DL && !c.P && !c.RN, { pick: 0.25, timer: 'on' }],
        ['LO', 'Low oil: down, and out of service', (c, i) => i.live && (c.LT || c.LO) && !i.reset],
        ['LX', 'Doors cycled after low oil or a lost supply', (c, i) => i.live && low(c) && (c.LX || (c.DT && c['1F']))],
      ],
      [
        ['P', 'Pump called for', (c, i) => i.live && i.power && c.SAF && !c.LO && i.upLimit && !i.overload
          && ((c.RN && c.UP) || (c.LU && levels(c)) || (byHand(c) && c.DR && i.handUp))],
        ['PR', 'Pump run-on, half a second past the stop', (c, i) => i.live && c.P, { drop: 0.5, timer: 'off' }],
        ['YT', 'Star to delta timer', (c, i) => i.live && c.M, { pick: 1.3, timer: 'on' }],
        // By hand the larger motor would be too fast, and is kept to leveling speed.
        ['U', 'Up valve, U', (c, i) => i.live && c.US && i.upSlow && ((c.RN && c.UP && !c.ST) || (byHand(c) && i.handUp && !i.quick))],
        ['US', 'Up stop valve, US', (c, i) => i.live && i.power && c.SAF && c.Δ && i.upLimit && !c.DL
          && ((c.RN && c.UP) || (c.LU && levels(c)) || (byHand(c) && c.DR && i.handUp))],
        ['D', 'Down valve, D', (c, i) => i.live && c.DL && i.downSlow && ((c.RN && c.DN && !c.ST) || (byHand(c) && i.handDown))],
        ['DL', 'Down leveling valve, DL', (c, i) => i.live && c.SAF && i.downLimit && i.pressure && !c.US && !c.P
          && ((c.RN && c.DN) || (c.LD && levels(c)) || (byHand(c) && c.DR && i.handDown))],
        ['LT', 'Low oil timer: the longest an up run should take', (c, i) => i.live && c.P && c.M, { pick: 35, timer: 'on' }],
      ],
      [
        ['DO', 'Doors open', (c, i) => i.live && !c.IN && opening(c, i)],
        // The light curtain has a contact of its own. The door operator is told nothing of
        // it, only to open.
        ['RO', 'Reopens the doors: the light curtain was broken as they shut. In till they are fully open and it is clear', (c, i) => i.live && !c.NT && !recalling(c)
          && ((i.curtain && !c.CL && !c.DO) || (c.RO && !(c.OL && !i.curtain)))],
        ['DT', 'Door time', (c, i) => i.live && c.OL && !i.doorOpen && !i.curtain && !held(c, i) && !here(c), { pick: 4, timer: 'on' }],
        ['NT', 'Nudging: the doors, once open, have been kept from shutting too long', (c, i) => i.live && !c.CL && calls(c) && !c.FS && !c.IS && !held(c, i) && (c.NT || (!i.doorOpen && (c.OL || c.NI))), Nudging],
        ['OL', 'Door open limit', (c, i) => i.live && i.openLimit],
        ['CL', 'Door close limit', (c, i) => i.live && i.closeLimit],
        ['WO', 'Doors were fully open, on independent or fire service', (c, i) => i.live && (c.IS || c.F2) && (c.OL || (c.WO && !c.CL))],
        // Brought back to a floor from beyond the door zone it has to be locked, and not
        // within it. Once in it stays until the valves have shut and the car has stopped.
        ['RC', 'Retiring cam, with doors that have one: feeds its motor, every door shut, while the car is to run. That lifts it, and the landing’s door locks', (c, i) => i.live && i.cam && shut(c, i)
          && (leaves(c) || c.RN || (byHand(c) && (i.handUp || i.handDown)) || ((c.LU || c.LD) && !c.DZ && !byHand(c)) || (c.RC && !c.DO && (c.US || c.DL))), { drop: 0.05 }],
      ],
      [
        ['IN', 'Inspection, from the car’s top', (c, i) => i.live && i.inspection],
        ['AC', 'Hoistway access', (c, i) => i.live && i.access && !c.IN],
        ['IS', 'Independent service', (c, i) => i.live && i.independent && !c.FS && !byHand(c)],
        ['FS', 'Fire service, phase I', (c, i) => i.live && (i.fire === 'on' || (c.FS && i.fire !== 'reset'))],
        ['F2', 'Fire service, phase II', (c, i) => i.live && c.FS && i.fire2 !== 'off' && (c.F2 || (c.OL && c['1F']))],
        // These two are on the battery itself, whatever else is dead.
        ['BL', 'Battery lowering', (c, i) => !c.PW && i.battery && !c.BX, { pick: 4, timer: 'on' }],
        ['BX', 'The battery has lowered it once, and is not to again till the mains are back', (c, i) => !c.PW && i.battery && ((c.BL && c.LX && c.CL) || c.BX)],
        ['PW', 'Mains on: drops out as they fail, which starts the battery unit', (c, i) => i.power],
      ],
    ];
    // The motor's contactors, bigger, below.
    const Contactors = [
      ['M', 'Line contactor', (c, i) => i.live && i.power && c.SAF && !i.overload && (c.P || c.PR), { pick: 0.03, drop: 0.02 }],
      ['Y', 'Star contactor', (c, i) => i.live && c.M && !c.YT && !c.Δ, { pick: 0.03, drop: 0.02 }],
      ['Δ', 'Delta contactor', (c, i) => i.live && c.M && c.YT && !c.Y, { pick: 0.03, drop: 0.02 }],
    ];
    return [Rows, Contactors];
  };

  return class Controller extends RelayPanel {
    constructor(floors = Hydraulics.Stops.set) {
      super(...circuit(floors));
      this.reset();
    }

    // The battery unit has a supply of its own, and feeds the rest of the
    // relays while it is in.
    supplied(i) { return i.power || this.contacts.BL; }
    // They see to the light curtain, and not the door operator's board.
    reopens = true;

    // What they do outside the cabinet: the motor's feed, the valve's coils,
    // and what is asked of the door operator.
    get motor() { const c = this.contacts; return !c.M ? 'off' : c.Δ ? 'delta' : c.Y ? 'star' : 'off'; }
    get coils() { const { U, US, D, DL } = this.contacts; return { U, US, D, DL }; }
    get cam() { const c = this.contacts; return !!c.RC; }
    get doors() { const c = this.contacts; return c.DO || c.RO ? 'open' : c.NT || recalling(c) ? 'nudge' : 'close'; }
  };
})();
