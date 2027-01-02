'use strict';

// The two-speed AC elevator's controller, by relays that go by Mitsubishi's numbers.
//
// The names, and what each relay is for, are from the text for the overall sequence
// of their AC2 elevators, of a training course for the people who maintain them: 29
// the safety circuit, 32 running, 34 a stop detected, 35 which winding, 3 and 4 the
// windings' contactors, and so on. Of the wiring that gives only the safety circuit's,
// and 29 here is wired as it is there: the switches in a string, then either 70's
// back contact or 29's own, then the overload relays and the phase protection. So once
// anything has opened it, it comes in again only after 70 has let go. How the others
// are wired to each other is worked out here from what the text says each of them
// does. It is no drawing of Mitsubishi's.
//
// Those that it has no number for, for what this simulation has besides, have letters:
// RL, RO, NT, HU, HD, AC, FS, F2, WO and RC.
//
// A run goes like this. A call picks 81U or 81D, by where the selector is. The doors
// shut, RC has the cam lifted if the doors have one, 41 and 41G prove them, and 80 starts it: 32 is in, and holds. 35 picks for the
// high speed, then 1 or 2 for the way, and 4 puts the fast winding on, its resistors cut
// out by 15T and 16T. The brake has no relay of its own: its coil is fed through the
// contacts of 29, 32, 1 or 2, and 3 or 4. As the car comes onto a notching vane NA has
// the selector's motor run, by 82U or 82D, until its carriage is at the next floor,
// and NDS stops it dead. If that floor is wanted 39P finds it so, 39 follows it and 34
// holds. Off the end of that vane 35 drops. That puts the motor over from 4 to 3, with 4T
// holding the brake off between them and 11T and 12T cutting out the slow winding's
// resistors. A little short of the floor the leveling switch is off its plate, and LU or LD has
// 32 let go, and the brake with it. Its own switch holds 1 or 2 in until the shoes are
// down on the drum, so that whatever the load the motor has the car's speed until then.
const TwoSpeedController = (() => {
  // Phase I recalls it to the first floor.
  const recalling = (c) => c.FS && !c.F2;
  const car = (k) => `30${k}`, hallUp = (k) => `10${k}`, hallDown = (k) => `20${k}`;

  // Contacts used together, as they would be wired in one place.
  const running = (c) => c['32'] || c['1'] || c['2'];
  // With any of its switches on a landing's plate, and at rest there.
  const zone = (c) => c.DZ || c.LU || c.LD;
  const standing = (c) => c.DZ && !c.LU && !c.LD && !running(c);
  const locked = (c) => c['41'] && c['41G'];
  // By hand the doors must be shut too, but for hoistway access.
  const proved = (c, i) => locked(c) || (c.AC && i.accessOk);
  const byHand = (c) => !c['60'];
  // The brake's coil: 4T bridges the moment between 4 and 3.
  const brake = (c) => c['29'] && (c['1'] || c['2']) && (c['3'] || c['4'] || c['4T']) && (c['32'] || c.RL || byHand(c));

  // The circuit, for a car with so many floors to go to.
  const circuit = (floors) => {
    const Every = Array.from({ length: floors }, (_, k) => k + 1), named = (k) => Elevator.Names[k - 1];
    const some = (test) => Every.some(test);

    // The selector's own contacts, one to each floor.
    const at = (i, k) => i.step[k - 1];
    const calls = (c) => c['60'] && (!c.FS || c.F2);
    const called = (c, k) => c[car(k)] || c[hallUp(k)] || c[hallDown(k)] || (k === 1 && recalling(c));
    // Calls above the floor the selector is at, or below it.
    const beyond = (c, i, way) => some((j) => at(i, j) && some((k) => way * (k - j) > 0 && called(c, k)));
    const onUp = (c, i) => c['81U'] && beyond(c, i, 1), onDown = (c, i) => c['81D'] && beyond(c, i, -1);
    // A call at the landing it stands at, and that it would answer now, by which way
    // it is going.
    const here = (c, i) => zone(c) && c['290'] && some((k) => at(i, k) && (c[car(k)] || (c[hallUp(k)] && !c.HD && !onDown(c, i)) || (c[hallDown(k)] && !c.HU && !onUp(c, i))));
    const anyUp = (c, i) => some((k) => at(i, k) && c[hallUp(k)]), anyDown = (c, i) => some((k) => at(i, k) && c[hallDown(k)]);
    // Which way passengers are told it will go on from here.
    const lampUp = (c, i) => onUp(c, i) || (!onDown(c, i) && (anyUp(c, i) ? !c['81D'] || !anyDown(c, i) : !anyDown(c, i) && beyond(c, i, 1)));
    const lampDown = (c, i) => onDown(c, i) || (!onUp(c, i) && (anyDown(c, i) ? c['81D'] || !anyUp(c, i) : !anyUp(c, i) && beyond(c, i, -1) && !beyond(c, i, 1)));
    // The floor the selector has just been notched to is wanted: for a car call, a
    // hall call the same way, or nothing further to go for.
    const wanted = (c, i) => some((k) => at(i, k) && (c[car(k)] || (c['81U'] && (c[hallUp(k)] || !beyond(c, i, 1))) || (c['81D'] && (c[hallDown(k)] || !beyond(c, i, -1)))));
    // The terminal slowdown switch for the way it is going, the notching switch once it is
    // off its vane, and the limit switch.
    const clear = (c, i) => (c['81U'] ? i.upSlow[0] : i.downSlow[0]);
    const slowdown = (c, i) => (c['81U'] && !i.notchUp) || (c['81D'] && !i.notchDown) || c.LU || c.LD;
    const mayGo = (c, i) => (c['81U'] && i.upLimit) || (c['81D'] && i.downLimit);
    // Every door shut, whether the one the car is at is locked or not: a retiring cam, where
    // the doors have one, has that one unlocked until the car is to run.
    const shut = (c, i) => c['29'] && c['41G'] && i.closed && c['43'] && !c['21'] && !c.RO;
    // A direction chosen, the brake set, and the car free to go.
    const ready = (c, i) => c['29'] && c['60'] && c['43'] && mayGo(c, i) && !i.lifted && !c['4T'] && !running(c) && !c.RL && !c.RO && !c['29W'] && !c['4TA'] && (c.NT || !here(c, i))
      && (!c['70'] || c.FS || some((k) => c[car(k)]));
    // It has come to where it is to be let go.
    const arrived = (c) => c['34'] && c.DZ && !(c['81U'] ? c.LU : c.LD);
    // With advance opening the doors may start in the door zone, on the slow winding.
    const landing = (c) => c.DZ && c['34'] && c['3'] && !c['35'];
    // Doors opened, or opening, and the time for that not over.
    const waiting = (c) => !c['43'] && c['70'];
    const answered = (c, i, k) => at(i, k) && (waiting(c) || (c.F2 && standing(c)));

    // The stop switch in the car has a second contact, made as it is thrown. At a
    // landing, with the doors not shut, that opens them and keeps them so, whatever
    // would have them shut.
    const held = (c, i) => i.stopThrown && c.DZ && !i.closeLimit && !byHand(c);
    // What opens the doors, and holds them open.
    function opening(c, i) {
      if (byHand(c)) return !!c.AC && (!c['43'] || (c.DZ && c['42']));
      if (held(c, i)) return true;
      if (!c.DZ || !(standing(c) || !c['43'] || (i.advance && landing(c)))) return false;
      if (!c['290']) return c['42'];
      if (c.F2) return i.fire2 === 'hold' ? !c['43'] || c.WO : !c['300'] && (c['42'] || c.WO);
      if (c.FS) return at(i, 1);
      if (c.TR) return !c['300'] && (c['42'] || c.WO || !c['43'] || here(c, i));
      if (c['29W']) return true;
      // Nudging, neither a call nor the light curtain opens them again.
      if (c.NT) return false;
      return c['43T'] || (!c['300'] && (waiting(c) || c['42'] || here(c, i)));
    }

    const carCalls = Every.map((k) => [car(k), `Car call, ${named(k)} floor`, (c, i) => i.live && (i[`car${k}`] || c[car(k)]) && calls(c) && !answered(c, i, k) && !i.cancel]);
    const hallCall = (k, name, button, lamp, way) => [name, `Hall call ${way}, ${named(k)} floor`, (c, i) => i.live && (i[button] || c[name]) && calls(c) && !c.FS && !c.TR && !(at(i, k) && waiting(c) && c[lamp])];
    const upCalls = Every.slice(0, -1).map((k) => hallCall(k, hallUp(k), `hall${k}U`, 'HU', 'up')), downCalls = Every.slice(1).map((k) => hallCall(k, hallDown(k), `hall${k}D`, 'HD', 'down'));

    // c.X is relay X's front contact, made when it is in; i has the switches.
    // The rungs, as they stand on the panel, top row first.
    const Rows = [
      [
        ['29', 'Safety circuit: stop switches, final limits, governor and safeties, the overload relays and the phases. Opened, it comes in again only once 70 is out', (c, i) => i.live && i.stops && i.governor && i.plank && i.wheel && i.bottomFinal && i.topFinal
          && (!c['70'] || c['29']) && c.OCR3 && c.OCR4 && c.PP],
        ['PP', 'Phase protection: all three lines are there', (c, i) => i.live && i.phases],
        ['OCR3', 'Overload relay of the slow winding: out, once that has been too hot', (c, i) => i.live && i.coolSlow],
        ['OCR4', 'Overload relay of the fast winding: out, once that has been too hot', (c, i) => i.live && i.coolFast],
        ['60', 'Automatic: every AUTO–HAND switch is on AUTO', (c, i) => i.live && !i.inspection && !i.access],
        ['41', 'Hall doors shut and locked, at every landing', (c, i) => i.live && i.interlocks],
        ['41G', 'Car door shut', (c, i) => i.live && i.gate],
        // Out of step at either end, stopped between floors or run by hand, it is not to
        // be trusted. Either end puts it right.
        ['290', 'Safety circuit of the selector: in while that can be trusted. Out, the car goes down to the bottom to have it put right', (c, i) => i.live && c['60']
          && ((c['290'] && (c['32'] || zone(c)) && !(c.T69 && !at(i, floors)) && !(c.B69 && !at(i, 1))) || (c.T69 && at(i, floors)) || (c.B69 && at(i, 1)))],
      ],
      ...(floors > 4 ? [carCalls, upCalls, downCalls] : [carCalls, [...upCalls, ...downCalls]]),
      [
        ['81U', 'Direction: up', (c, i) => i.live && c['29'] && c['60'] && !c['81D'] && ((beyond(c, i, 1) && c['290'] && !c.HD) || (c['81U'] && c['32'])), { pick: 0.014, drop: 0.03 }],
        ['81D', 'Direction: down', (c, i) => i.live && c['29'] && c['60'] && !c['81U'] && ((((beyond(c, i, -1) && c['290']) || (!c['290'] && !(c.B69 && at(i, 1)))) && !c.HU) || (c['81D'] && c['32'])), { pick: 0.024, drop: 0.03 }],
        ['80', 'Starts it: a direction chosen, every door shut, the brake set, and the car free to go', (c, i) => i.live && ready(c, i) && locked(c), { pick: 0.04, drop: 0.02 }],
        ['32', 'Running: from the start until it is let go at the floor', (c, i) => i.live && c['29'] && c['60'] && mayGo(c, i) && (locked(c) || landing(c)) && !c['4TA'] && (c['80'] || c['32']) && !arrived(c), { pick: 0.04, drop: 0.02 }],
        ['35', 'Which winding: in for high speed. Out as the car comes off the notching vane, if it is to stop, or at the terminal switch', (c, i) => i.live && c['32'] && clear(c, i) && !(c['34'] && (slowdown(c, i) || !c['35'])), { pick: 0.03, drop: 0.02 }],
        ['39P', 'Stop detected, the notch completed: the floor the selector has come to is wanted', (c, i) => i.live && c['32'] && c['290'] && c.NB && !c['82U'] && !c['82D'] && wanted(c, i)],
        ['39', 'Follows 39P', (c, i) => i.live && c['39P']],
        ['34', 'Stop detected: holds until it has stopped', (c, i) => i.live && c['29'] && ((c['32'] && (c['39'] || !clear(c, i))) || (c['34'] && running(c))), { pick: 0.02 }],
      ],
      [
        ['DZ', 'Door zone', (c, i) => i.live && i.doorZone, { pick: 0.01 }],
        ['LU', 'Leveling up: below the floor', (c, i) => i.live && i.below && !c.LD],
        ['LD', 'Leveling down: above the floor', (c, i) => i.live && i.above && !c.LU],
        // The car bobs on its ropes for a moment after it stops. Within the first leveling
        // switches the brake's own switch lets go of RL as soon as the shoes are off, and farther
        // out 11T does, so that it is never quick. Left to run until it were level, it would
        // slide by, and then have to come back.
        ['RL', 'Relevels it, by the inner leveling switches, if it is still off the floor so long after it stopped, or sinks as it is loaded: a little at a time, with no resistors in', (c, i) => i.live && c['29'] && c['60'] && !c['32'] && !c['34'] && (c.DZ || locked(c)) && (i.low || i.high || c.LU || c.LD) && (!i.lifted || ((c.LU || c.LD) && !c['11T'])), { pick: 0.7, drop: 0.045, timer: 'on' }],
        ['T69', 'Standing at the top floor: drives the selector there', (c, i) => i.live && c.DZ && !i.upSlow[0] && !running(c)],
        ['B69', 'Standing at the bottom floor: drives the selector there', (c, i) => i.live && c.DZ && !i.downSlow[0] && !running(c)],
        ['4T', 'Holds the brake off while the motor is changed over from 4 to 3', (c, i) => i.live && (c['3'] || c['4']), { drop: 0.3, timer: 'off' }],
        ['4TA', 'Stops it, if it has been slowing for too long: the motor may have stalled', (c, i) => i.live && c['32'] && c['3'], { pick: 14, timer: 'on' }],
      ],
      [
        ['NA', 'Notching: its switch on the car is on a notching vane, for the way it is going', (c, i) => i.live && c['32'] && ((c['81U'] && i.notchUp) || (c['81D'] && i.notchDown)), { pick: 0.01 }],
        // The carriage has to be off the floor it is leaving first, and the car may be off
        // the vane by the time it is at the next.
        ['NB', 'One notch for each vane, however its switch bounces', (c, i) => i.live && (c['82U'] || c['82D'] || (c.NA && c.NB)), { pick: 0.1, drop: 0.03 }],
        ...[['U', 'up', '81U', 'T69', floors, 'D'], ['D', 'down', '81D', 'B69', 1, 'U']].map(([way, going, chosen, reset, end, other]) => [
          `82${way}`, `Selector ${going}: runs its motor to take its carriage a floor ${going}`, (c, i) => i.live && !c[`82${other}`] && ((c.NA && c[chosen] && !c.NB) || (c[`82${way}`] && !i.stopped) || (c[reset] && !at(i, end))), { pick: 0.03, drop: 0.01 }]),
        ['NDS', 'Dynamic stop: shorts the selector’s motor on itself as it is switched off, and that stops it dead', (c, i) => i.live && (c['82U'] || c['82D']), { pick: 0.01, drop: 0.35, timer: 'off' }],
      ],
      [
        ['11T', 'Cuts out half of the slow winding’s resistors', (c, i) => i.live && c['3'], { pick: 0.35, timer: 'on' }],
        ['12T', 'Cuts out the rest of the slow winding’s resistors', (c, i) => i.live && c['11T'], { pick: 0.35, timer: 'on' }],
        ['15T', 'Cuts out half of the fast winding’s resistors', (c, i) => i.live && c['4'], { pick: 0.45, timer: 'on' }],
        ['16T', 'Cuts out the rest of the fast winding’s resistors', (c, i) => i.live && c['15T'], { pick: 0.45, timer: 'on' }],
        // Once in it stays until the brake has the car. Brought back to a floor from beyond
        // the door zone it has to be locked, and not within it.
        ['RC', 'Retiring cam, with doors that have one: feeds its motor, every door shut, while the car is to run. That lifts it, and the landing’s door locks', (c, i) => i.live && i.cam && shut(c, i)
          && (ready(c, i) || c['32'] || (byHand(c) && (i.handUp || i.handDown)) || ((c.LU || c.LD) && !c.DZ && !byHand(c)) || (c.RC && (c['1'] || c['2']))), { drop: 0.05 }],
      ],
      [
        ['43', 'Doors: in to have them shut, or stand by. Out, they open', (c, i) => i.live && !opening(c, i), { pick: 0.03, drop: 0.012 }],
        ['42', 'Door open button', (c, i) => i.live && i.doorOpen, { pick: 0.012 }],
        ['300', 'Door close button', (c, i) => i.live && i.doorClose],
        ['70T', 'Non-interference timer: so long after the doors are open and clear they shut, and a hall call may have the car', (c, i) => i.live
          && (running(c) || c['21'] || c['42'] || c.RO || c['43T'] || (i.curtain && !i.closeLimit) || held(c, i) || here(c, i)), { pick: 0.01, drop: 4, timer: 'off' }],
        ['70', 'Follows 70T', (c, i) => i.live && c['70T'], { pick: 0.01 }],
        ['43T', 'Opens them again, if they haven’t shut in this time', (c, i) => i.live && c['22'] && !c.NT, { pick: 10, timer: 'on' }],
        // The light curtain has a contact of its own. The door operator is told nothing of
        // it, only to open.
        ['RO', 'Reopens the doors: the light curtain was broken as they shut. In till they are fully open and it is clear', (c, i) => i.live && !c.NT && !recalling(c)
          && ((i.curtain && !i.closeLimit && c['43']) || (c.RO && !(i.openLimit && !i.curtain)))],
        ['NT', 'Nudging: the doors, once open, have been kept from shutting too long', (c, i) => i.live && !i.closeLimit && calls(c) && !c.FS && !c.TR && !c['29W'] && !held(c, i) && (c.NT || (!c['42'] && (i.openLimit || c.NI))), Nudging],
      ],
      [
        ['29W', 'Overloaded: the switch under the car has more on it than 110% of the load. The doors stay open and it doesn’t start', (c, i) => i.live && i.heavy && !running(c), { pick: 0.3, drop: 0.3 }],
        ['TR', 'With an operator: independent service', (c, i) => i.live && i.independent && !c.FS && c['60']],
        ['HU', 'Hall lantern up', (c, i) => i.live && !c.HD && calls(c) && (((c['34'] || !c['43']) && lampUp(c, i)) || (c.HU && !(i.closeLimit && !c['34'] && c['43'])))],
        ['HD', 'Hall lantern down', (c, i) => i.live && !c.HU && calls(c) && (((c['34'] || !c['43']) && lampDown(c, i)) || (c.HD && !(i.closeLimit && !c['34'] && c['43']))), { pick: 0.024 }],
        ['AC', 'Hoistway access', (c, i) => i.live && i.access && !i.inspection],
        ['FS', 'Fire service, phase I', (c, i) => i.live && (i.fire === 'on' || (c.FS && i.fire !== 'reset'))],
        ['F2', 'Fire service, phase II', (c, i) => i.live && c.FS && i.fire2 !== 'off' && (c.F2 || (i.openLimit && at(i, 1)))],
        ['WO', 'Doors were fully open, on independent or fire service', (c, i) => i.live && (c.TR || c.F2) && (i.openLimit || (c.WO && !i.closeLimit))],
      ],
    ];

    // The big ones below, that carry the motors' current.
    const way = (name, other, chosen, limit, off, far, hand) => (c, i) => i.live && c['29'] && !c[other]
      && ((i[limit] && ((c['32'] && c[chosen]) || (c.RL && (i[off] || c[far])) || (byHand(c) && proved(c, i) && i[hand]))) || (c[name] && c['60'] && c.DZ && i.lifted));
    const Contactors = [
      ['1', 'Up: the motor’s phases one way round. Held by the brake’s own switch until its shoes are down', way('1', '2', '81U', 'upLimit', 'low', 'LU', 'handUp'), { pick: 0.05, drop: 0.03 }],
      ['2', 'Down: the motor’s phases the other way round. Held by the brake’s own switch until its shoes are down', way('2', '1', '81D', 'downLimit', 'high', 'LD', 'handDown'), { pick: 0.055, drop: 0.03 }],
      ['4', 'High speed: the motor’s winding of 4 poles', (c, i) => i.live && c['29'] && (c['1'] || c['2']) && !c['3'] && c['35'], { pick: 0.03, drop: 0.02 }],
      ['3', 'Low speed: the motor’s winding of many poles', (c, i) => i.live && c['29'] && (c['1'] || c['2']) && !c['4'] && !c['35'] && !c['4TA'], { pick: 0.03, drop: 0.02 }],
      ['21', 'Door motor, to open', (c, i) => i.live && !c['22'] && !i.openLimit && ((!c['43'] && c.DZ) || c.RO), { pick: 0.03, drop: 0.02 }],
      ['22', 'Door motor, to close', (c, i) => i.live && !c['21'] && !i.closeLimit && c['43'] && !c.RO, { pick: 0.03, drop: 0.02 }],
    ];
    return [Rows, Contactors];
  };

  // What the rest of the simulation asks of any elevator's relays, by the names the
  // other controllers have for it. These are no relays: each is a contact of one of
  // those above, or a few of them together, and is only looked at. The circuit has no
  // use for them.
  const others = (panel, floors) => {
    const i = () => panel.seen || {}, step = (k) => !!(panel.live && i().step?.[k]);
    const read = {
      SAF: (c) => c['29'], IL: (c) => c['41'], CG: (c) => c['41G'], DR: (c) => c['29'] && proved(c, i()), RN: (c) => c['32'], ST: (c) => c['34'], UP: (c) => c['81U'], DN: (c) => c['81D'], U: (c) => c['1'], D: (c) => c['2'], BK: brake,
      SL: (c) => c['32'] && c['34'] && !c['35'], LZ: zone, LV: standing, HR: (c) => panel.live && c['60'] && !c['290'], DO: (c) => panel.live && !c['43'], OL: () => !!(panel.live && i().openLimit), CL: () => !!(panel.live && i().closeLimit),
      IN: (c) => panel.live && !c['60'] && !c.AC, IS: (c) => c.TR, SNU: (c) => c['82U'], SND: (c) => c['82D'], NX: (c) => c.NB, UTR: (c) => c.T69, DTR: (c) => c.B69,
    };
    for (let k = 1; k <= floors; ++k) Object.assign(read, { [`${k}F`]: () => step(k - 1), [`${k}C`]: (c) => c[car(k)], [`${k}U`]: (c) => c[hallUp(k)], [`${k}D`]: (c) => c[hallDown(k)] });
    return Object.defineProperties({}, Object.fromEntries(Object.entries(read).map(([name, of]) => [name, { get() { return !!of(this); } }])));
  };

  return class TwoSpeedController extends RelayPanel {
    constructor(floors = Traction.Stops.set) {
      super(...circuit(floors));
      this.others = others(this, floors);
      this.reset();
    }
    reset() {
      super.reset();
      Object.setPrototypeOf(this.contacts, this.others);
      this.seen = null;
    }
    step(dt, switches) {
      this.seen = switches;
      super.step(dt, switches);
    }

    // Each winding's two resistors go in turn, half the time that is set for both.
    setTimers({ accel, ease }) {
      for (const name of ['15T', '16T']) this.by[name].pick = accel / 2;
      for (const name of ['11T', '12T']) this.by[name].pick = ease / 2;
    }

    // What they do outside the cabinet: which way the motor's phases are, on which
    // winding, with how much of its resistors in, and whether the brake's coil is fed.
    get way() { const c = this.contacts; return c['1'] ? 1 : c['2'] ? -1 : 0; }
    get winding() { const c = this.contacts; return c['4'] ? 'fast' : c['3'] ? 'slow' : ''; }
    get eased() { const c = this.contacts, [half, all] = c['4'] ? ['15T', '16T'] : ['11T', '12T']; return c.RL || c[all] ? 0 : c[half] ? 0.5 : 1; }
    get braking() { return brake(this.contacts); }
    // They see to the light curtain, and not the door operator's board.
    reopens = true;
    // With neither contactor in, the door operator is told nothing. 22 lets go as they are
    // shut, and RC feeds a retiring cam's motor by itself.
    get doors() { const c = this.contacts; return c['21'] ? 'open' : c['22'] ? (c.NT || recalling(c) ? 'nudge' : 'close') : ''; }
    get cam() { const c = this.contacts; return !!c.RC; }
  };
})();
