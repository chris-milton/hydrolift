'use strict';

// The traction elevator's controller: selective collective, for four stops or
// more, and generator field control, all by relays. Like the hydraulic one's it
// is put together for this simulation from what such controllers did around
// 1950, and is no one maker's drawing.
//
// It comes with one of three selectors. The first is a stepping switch, as
// Westinghouse's and Armor's notching selectors had. Nothing tells it where the car is. A vane in the
// hoistway stands before each landing, each way, about as far off as the car
// needs to slow down in; they are all alike, and as a switch on the car passes
// one, a magnet notches the stepper a floor on. If there is a call at the floor
// it comes to, the car stops at the landing the vane belongs to: the end of
// that vane, and then both ends of another, let go the accelerating relays in
// turn, and the leveling vanes at the landing do the rest.
//
// So the stepper can be wrong. At the top and bottom landings it is driven
// home. A car stopped between floors can go on the way it was going; if it has
// nothing that way, or it has been run by hand, it goes down to the bottom
// landing to have the stepper put right before it answers anything.
//
// The screw drive selector is worked the same way. Its motor takes longer over a
// floor than the stepper's magnets do, and stops by itself when it gets there.
//
// The pie plate selector always knows where the car is. A brush on it, as far
// ahead of the car as that needs to slow down in, picks in the relay of the floor
// the car is coming to, and there it stops if there is a call. Two more brushes
// slow it down further, and another lets the ring of fingers down onto that
// floor's plate, by which it levels. Nothing in the hoistway is needed for that.
// A car stopped between floors goes down to the next one.
const TractionController = (() => {
  // Phase I recalls it to the first floor.
  const recalling = (c) => c.FS && !c.F2;
  // The circuit, for a car with so many floors to go to and this selector.
  const circuit = (floors, selector) => {
    const pie = selector === 'pie', screw = selector === 'screw', it = screw ? 'screw' : 'stepper';
    const Every = Array.from({ length: floors }, (_, k) => k + 1), top = `${floors}F`, named = (k) => Elevator.Names[k - 1];
    const some = (test) => Every.some(test);

    // Contacts used together, as they would be wired in one place.
    const byHand = (c) => c.IN || c.AC;
    const calls = (c) => !byHand(c) && (!c.FS || c.F2);
    const called = (c, k) => c[`${k}C`] || c[`${k}U`] || c[`${k}D`] || (k === 1 && recalling(c));
    // Going on up, or down, with calls that way.
    const onUp = (c) => c.UP && c.UA, onDown = (c) => c.DN && c.DA;
    // At the top or bottom landing, the stepper is there too. The pie plate
    // can't be anywhere else.
    const inStep = (c) => pie || !(c.UTR && !c[top]) && !(c.DTR && !c['1F']);
    // A call at this landing that the car is standing at, and that it would
    // answer now, by which way it is going. Which landing it is, the selector
    // says.
    const here = (c) => c.LZ && !c.HR && inStep(c) && some((k) => c[`${k}F`] && (c[`${k}C`] || (c[`${k}U`] && !c.HD && !onDown(c)) || (c[`${k}D`] && !c.HU && !onUp(c))));
    const hallUp = (c) => some((k) => c[`${k}F`] && c[`${k}U`]), hallDown = (c) => some((k) => c[`${k}F`] && c[`${k}D`]);
    // Which way passengers are told it will go on from here.
    const lampUp = (c) => onUp(c) || (!onDown(c) && (hallUp(c) ? c.LW || !hallDown(c) : !hallDown(c) && c.UA));
    const lampDown = (c) => onDown(c) || (!onUp(c) && (hallDown(c) ? !c.LW || !hallUp(c) : !hallUp(c) && c.DA && !c.UA));
    // The stepper has just notched to a floor to stop at, the car still on the
    // vane that notched it: for a car call, a hall call the same way, or nothing
    // further to go for. Or the pie plate's brush for that has come to it.
    const wanted = (c, k) => c[`${k}F`] && (c[`${k}C`] || (c.UP && (c[`${k}U`] || !c.UA)) || (c.DN && (c[`${k}D`] || !c.DA)));
    const ahead = (c, i, k) => (c.U && i.stopUp[k - 1]) || (c.D && i.stopDown[k - 1]);
    const stopHere = pie ? (c, i) => !c.HR && !c.LZ && some((k) => ahead(c, i, k) && wanted(c, k)) : (c) => c.NX && !c.HR && some((k) => wanted(c, k));
    // Going down to the next floor, it stops where the ring may come down.
    const release = (c, i) => (c.U && i.releaseUp) || (c.D && i.releaseDown);
    // The leveling switches may move the car, its doors open or shut.
    const levels = (c) => c.LZ && (c.DR || c.DZ) && !c.RN && !byHand(c);
    const answered = (c, k) => c[`${k}F`] && (c.DO || (c.F2 && c.LV));
    // The terminal switches in the hoistway for the way it is going.
    const clear = (c, i, n) => (c.U ? i.upSlow[n] : i.downSlow[n]);

    // What opens the doors, and holds them open.
    function opening(c, i) {
      if (c.AC) return c.DO || (c.DZ && i.doorOpen);
      // With advance opening they start as it levels in for a stop, once it is in
      // the door zone.
      if (!c.DZ || c.RN || !(c.LV || c.DO || (i.advance && c.ST))) return false;
      if (c.HR || (!inStep(c) && !c.DO)) return i.doorOpen;
      if (c.F2) return i.fire2 === 'hold' ? c.DO || c.WO : !i.doorClose && (i.doorOpen || c.WO);
      if (c.FS) return c['1F'];
      if (c.IS) return !i.doorClose && (i.doorOpen || c.WO || c.DO || here(c));
      if (c.NT) return false;
      return !(c.DT || i.doorClose) && (c.DO || i.doorOpen || here(c));
    }

    const carCall = (k) => [`${k}C`, `Car call, ${named(k)} floor`, (c, i) => i.live && (i[`car${k}`] || c[`${k}C`]) && calls(c) && !answered(c, k) && !i.cancel];
    const hallCall = (k, way) => {
      const name = `${k}${way}`, lamp = way === 'U' ? 'HU' : 'HD', button = `hall${name}`;
      return [name, `Hall call ${way === 'U' ? 'up' : 'down'}, ${named(k)} floor`,
              (c, i) => i.live && (i[button] || c[name]) && calls(c) && !c.FS && !c.IS && !(c[`${k}F`] && c.DO && c[lamp])];
    };
    // The pie plate's are picked in by the brush ahead as the car runs, or by the
    // one level with it, and hold until another floor's is in.
    const floor = (k) => (pie
      ? [`${k}F`, `The car is at the ${named(k)} floor, or that is the next it can stop at`, (c, i) => i.live && ((c.RN ? ahead(c, i, k) : i.step[k - 1]) || (c[`${k}F`] && !some((j) => j !== k && c[`${j}F`]))), { pick: 0.012, drop: 0.012 }]
      : [`${k}F`, screw ? `The screw’s carriage is at the ${named(k)} floor` : `The stepper is on its contact for the ${named(k)} floor`, (c, i) => i.live && i.step[k - 1], { pick: 0.012, drop: 0.012 }]);
    // Calls above the floor the selector is at, or below it.
    const beyond = (c, way) => some((j) => c[`${j}F`] && some((k) => way * (k - j) > 0 && called(c, k)));

    // A relay for each floor and each call, and those that go by them: with four
    // floors two rows of eight, and with more a row to each kind.
    const carCalls = Every.map(carCall), floorRelays = Every.map(floor), upCalls = Every.slice(0, -1).map((k) => hallCall(k, 'U')), downCalls = Every.slice(1).map((k) => hallCall(k, 'D'));
    const above = ['UA', pie ? 'Calls above the floor it can stop at' : `Calls above the ${it}’s floor`, (c, i) => i.live && beyond(c, 1)], below = ['DA', pie ? 'Calls below the floor it can stop at' : `Calls below the ${it}’s floor`, (c, i) => i.live && beyond(c, -1)];

    // c.X is relay X's front contact, made when it is in; i has the switches.
    // The rungs, as they stand on the panel, top row first.
    const Rows = [
      [
        ['SAF', 'Safety string: stop switches, final limits, governor, safeties, handwheel and overload', (c, i) => i.live && i.stops && i.wheel && i.topFinal && i.bottomFinal && i.governor && i.plank && !i.overload],
        ['IL', 'Hoistway door interlocks, every landing', (c, i) => i.live && i.interlocks],
        ['CG', 'Car gate switch', (c, i) => i.live && i.gate],
        ['DR', 'Doors proved, or bypassed for hoistway access', (c, i) => i.live && c.SAF && ((c.IL && c.CG) || (c.AC && i.accessOk))],
        ['GR', 'Generator ready: the set up to speed and its exciter built up', (c, i) => i.live && c.Δ && i.ready, { pick: 0.05, drop: 0.05 }],
        ['FP', 'Hoist motor’s field proved', (c, i) => i.live && i.field],
        ['RN', 'Run', (c, i) => i.live && c.DR && c.GR && !byHand(c) && !c.DO && (c.RN || (!here(c) && inStep(c))) && ((c.UP && i.upLimit) || (c.DN && i.downLimit)) && !(c.ST && c.LZ), { pick: 0.04, drop: 0.03 }],
        ['ST', pie ? 'Stop: the brush ahead has found a call' : `Stop: the ${it} has come to a floor with a call`, (c, i) => i.live && c.SAF && ((c.RN && (stopHere(c, i) || (pie && c.HR && release(c, i)) || (c.U && !i.upSlow[2]) || (c.D && !i.downSlow[2])))
          || (c.ST && (c.RN || c.U || c.D || (c.LZ && !c.LV)))), { pick: 0.02 }],
      ],
      ...(floors > 4 ? [carCalls, floorRelays, [...upCalls, above], [...downCalls, below]] : [[...carCalls, ...floorRelays], [...upCalls, ...downCalls, above, below]]),
      [
        ['UP', 'Up direction', (c, i) => i.live && c.SAF && !byHand(c) && !c.DN && ((c.UA && !c.HD && !c.HR && (c.LZ || c.LW)) || (c.UP && c.RN)), { pick: 0.014, drop: 0.03 }],
        ['DN', 'Down direction', (c, i) => i.live && c.SAF && !byHand(c) && !c.UP && ((((c.DA && (c.LZ || !c.LW)) || (c.HR && !c.DTR)) && !c.HU) || (c.DN && c.RN)), { pick: 0.024, drop: 0.03 }],
        ['LW', 'It last went up', (c, i) => i.live && ((c.U && c.RN) || (c.LW && !(c.D && c.RN)))],
        ['HU', 'Hall lantern up', (c, i) => i.live && !c.HD && calls(c) && (((c.ST || c.DO) && lampUp(c)) || (c.HU && !(c.CL && !c.ST && !c.DO)))],
        ['HD', 'Hall lantern down', (c, i) => i.live && !c.HU && calls(c) && (((c.ST || c.DO) && lampDown(c)) || (c.HD && !(c.CL && !c.ST && !c.DO))), { pick: 0.024 }],
        ['HM', pie ? 'Stopped between floors' : `Stopped between floors, where the ${it} can’t be trusted`, (c, i) => i.live && c.DR && !c.LZ && !c.RN && !byHand(c), { pick: 2, timer: 'on' }],
        ['DZ', 'Door zone', (c, i) => i.live && i.doorZone],
        ['LV', 'Stopped level', (c, i) => i.live && c.LZ && c.DZ && !c.LU && !c.LD && !c.U && !c.D && !c.RN],
      ],
      [
        ['LZ', 'Leveling zone', (c, i) => i.live && i.zone, { pick: 0.01 }],
        ['LN', 'The last three inches', (c, i) => i.live && i.inner],
        ['LU', 'Leveling up: below the floor', (c, i) => i.live && i.below && !c.LD],
        ['LD', 'Leveling down: above the floor', (c, i) => i.live && i.above && !c.LU],
        ['1A', 'First accelerating relay, by a dashpot', (c, i) => i.live && i.lifted && (c.U || c.D) && ((c.RN && !(pie ? c.S3 || (c.HR && c.ST) : c.SL && !c.SV)) || byHand(c)) && clear(c, i, 2), { pick: 0.45, drop: 0.05, timer: 'on' }],
        ['2A', 'Second accelerating relay', (c, i) => i.live && c['1A'] && c.RN && !(pie ? c.S2 || c.HR : c.SL) && clear(c, i, 1), { pick: 0.45, drop: 0.05, timer: 'on' }],
        ['3A', 'Third accelerating relay: full field', (c, i) => i.live && c['2A'] && c.RN && !c.HR && !(pie ? c.ST || c.RP : c.ST && !c.UV && !c.DV) && clear(c, i, 0), { pick: 0.45, drop: 0.05, timer: 'on' }],
        ['PT', 'Opens the loop, a moment after the stop', (c, i) => i.live && !c.U && !c.D, { pick: 0.35, timer: 'on' }],
      ],
      [
        ['DO', 'Doors open', (c, i) => i.live && !c.IN && opening(c, i)],
        ['DT', 'Door time', (c, i) => i.live && c.OL && !i.doorOpen && !i.curtain && !here(c), { pick: 4, timer: 'on' }],
        ['NT', 'Nudging: something has kept the doors open too long', (c, i) => i.live && !c.CL && (c.NT || (c.OL && i.curtain && !c.IS && !c.F2)), { pick: 20, timer: 'on' }],
        ['OL', 'Door open limit', (c, i) => i.live && i.openLimit],
        ['CL', 'Door close limit', (c, i) => i.live && i.closeLimit],
        ['WO', 'Doors were fully open, on independent or fire service', (c, i) => i.live && (c.IS || c.F2) && (c.OL || (c.WO && !c.CL))],
      ],
      [
        ['IN', 'Inspection, from the car’s top', (c, i) => i.live && i.inspection],
        ['AC', 'Hoistway access', (c, i) => i.live && i.access && !c.IN],
        ['IS', 'Independent service', (c, i) => i.live && i.independent && !c.FS && !byHand(c)],
        ['FS', 'Fire service, phase I', (c, i) => i.live && (i.fire === 'on' || (c.FS && i.fire !== 'reset'))],
        ['F2', 'Fire service, phase II', (c, i) => i.live && c.FS && i.fire2 !== 'off' && (c.F2 || (c.OL && c['1F']))],
        ['MT', 'Keeps the set running a while after the last call', (c, i) => i.live
          && (c.UA || c.DA || c.UP || c.DN || c.RN || c.U || c.D || c.HM || c.HR || c.DO || !c.CL || byHand(c) || (c.LZ && (c.LU || c.LD)) || here(c)), { drop: 45, timer: 'off' }],
        ['YT', 'Star to delta timer, for the set', (c, i) => i.live && c.MG, { pick: 2.6, timer: 'on' }],
      ],
      // By the selector.
      pie ? [
        ['RM', 'Ring magnet: holds the ring of fingers up, clear of the plates', (c, i) => i.live && c.SAF && ((c.RN && !c.RR) || (byHand(c) && (c.U || c.D)))],
        ['RR', 'Ring release: a brush has come to the floor it is stopping at, and the ring comes down on its plate', (c, i) => i.live && c.RN && (((c.ST || c.HR) && release(c, i)) || c.RR)],
        ['RP', 'The ring is down on a plate: no going at full speed', (c, i) => i.live && i.ringDown],
        ['S2', 'Second step of the slowdown, by its brush', (c, i) => i.live && c.RN && c.ST && ((c.U && i.secondUp) || (c.D && i.secondDown) || c.S2)],
        ['S3', 'Third step of the slowdown, by its brush', (c, i) => i.live && c.RN && c.ST && ((c.U && i.thirdUp) || (c.D && i.thirdDown) || c.S3)],
        ['HR', 'Goes down to the next floor, after a stop between floors', (c, i) => i.live && (c.HM || c.HR) && !c.LZ && !byHand(c)],
      ] : [
        ['UV', 'Up notching: going up, its switch on the car is on a notching vane', (c, i) => i.live && i.notchUp && (c.U || (c.LW && !c.D))],
        ['DV', 'Down notching: going down, its switch on the car is on a notching vane', (c, i) => i.live && i.notchDown && (c.D || (!c.LW && !c.U))],
        // The screw has to be off the floor it is leaving first, and it may be off
        // the vane by the time it is at the next.
        ['NX', 'One notch for each vane, however its switch bounces', screw ? (c, i) => i.live && (c.SNU || c.SND || ((c.UV || c.DV) && c.NX)) : (c, i) => i.live && (c.UV || c.DV) && (c.SNU || c.SND || c.NX), { pick: screw ? 0.1 : 0.035, drop: screw ? 0.03 : 0.01 }],
        ['SV', 'Slowdown: its switch on the car is on a slowdown vane', (c, i) => i.live && c.RN && ((c.U && i.slowUp) || (c.D && i.slowDown))],
        ['SL', 'Slowing: a stop found, and the slowdown vane reached', (c, i) => i.live && c.ST && (c.SV || c.SL)],
        ['UTR', `Up terminal reset: standing at the top landing, drives the ${it} there`, (c, i) => i.live && c.LZ && !i.upSlow[2] && !c.U && !c.D && !c.RN],
        ['DTR', `Down terminal reset: standing at the bottom landing, drives the ${it} there`, (c, i) => i.live && c.LZ && !i.downSlow[2] && !c.U && !c.D && !c.RN],
        ['HR', `Homing: goes down to the bottom landing to have the ${it} reset`, (c, i) => i.live && (c.HM || c.HR || (byHand(c) && (c.U || c.D))) && !(c.DTR && c['1F'])],
      ],
    ];

    // The big ones below, that carry the motors', the fields' and the brake's
    // current.
    const fit = (c) => c.SAF && c.GR && c.FP;
    const Contactors = [
      ['MG', 'Line contactor for the set’s motor', (c, i) => i.live && c.MT, { pick: 0.04, drop: 0.03 }],
      ['Y', 'Star contactor', (c, i) => i.live && c.MG && !c.YT && !c.Δ, { pick: 0.03, drop: 0.02 }],
      ['Δ', 'Delta contactor', (c, i) => i.live && c.MG && c.YT && !c.Y, { pick: 0.03, drop: 0.02 }],
      ['FF', 'Hoist motor’s field, at full strength', (c, i) => i.live && c.GR && (c.UP || c.DN || c.RN || c.U || c.D || c.P || ((c.LU || c.LD) && levels(c)) || (byHand(c) && (i.handUp || i.handDown))), { pick: 0.03, drop: 0.3 }],
      ['U', 'Up: the generator’s field one way', (c, i) => i.live && !c.D && i.upLimit && fit(c)
        && ((c.RN && c.DR && c.UP) || (c.LU && levels(c)) || (byHand(c) && c.DR && i.handUp)), { pick: 0.05, drop: 0.03 }],
      ['D', 'Down: the generator’s field the other way', (c, i) => i.live && !c.U && i.downLimit && fit(c)
        && ((c.RN && c.DR && c.DN) || (c.LD && levels(c)) || (byHand(c) && c.DR && i.handDown)), { pick: 0.055, drop: 0.03 }],
      ['P', 'Closes the loop from the generator to the motor', (c, i) => i.live && c.SAF && c.FP && (((c.U || c.D) && !i.waiting) || (c.P && !c.PT)), { pick: 0.03, drop: 0.02 }],
      ['BK', 'Brake', (c, i) => i.live && c.SAF && (c.P || i.brakeFirst) && (c.U || c.D), { pick: 0.03, drop: 0.02 }],
    ];

    // The screw's own, that run its motor. Each holds in from when a vane calls
    // for it until the carriage has come to a floor.
    const Starters = [['U', 'up', 'UV', 'UTR', top, 'SND'], ['D', 'down', 'DV', 'DTR', '1F', 'SNU']].map(([way, going, vane, reset, end, other]) => [
      `SN${way}`, `Screw ${going}: runs the selector’s motor to take its carriage a floor ${going}`, (c, i) => i.live && !c[other] && ((c[vane] && !c.NX) || (c[`SN${way}`] && !i.stopped) || (c[reset] && !c[end])), { pick: 0.03, drop: 0.01 },
    ]);
    // The stepper's own. Each pulls it round by one floor as it pulls in, and
    // lets go again before the next; driving it home, one breaks its own circuit.
    const Magnets = pie ? [] : screw ? Starters : [
      ['SNU', 'Up notching magnet: pulls the stepper a floor up', (c, i) => i.live && ((c.UV && !c.NX) || (c.UTR && !c[top] && !c.SNU)), { pick: 0.03, drop: 0.03 }],
      ['SND', 'Down notching magnet: pulls the stepper a floor down', (c, i) => i.live && ((c.DV && !c.NX) || (c.DTR && !c['1F'] && !c.SND)), { pick: 0.03, drop: 0.03 }],
    ];
    return [Rows, Contactors, Magnets];
  };

  return class TractionController extends RelayPanel {
    // The generator's field as the accelerating relays step it up, out of all
    // it has at full speed.
    static Steps = [0.09, 0.34, 0.66, 1];

    constructor(floors = Traction.Stops.set, selector = 'stepper') {
      super(...circuit(floors, selector));
      this.reset();
    }

    // How long the accelerating relays' dashpots hold them back, and how long
    // after the brake is off the loop is closed. Less than nothing, the loop is
    // closed first and the brake's contactor held back.
    setDashpots(seconds, wait = 0) {
      for (const name of ['1A', '2A', '3A']) this.by[name].pick = seconds;
      this.by['1A'].pick += Math.max(0, wait);
      this.by.BK.pick = 0.03 + Math.max(0, -wait);
    }

    // What they do outside the cabinet.
    get motor() { const c = this.contacts; return !c.MG ? 'off' : c.Δ ? 'delta' : c.Y ? 'wye' : 'off'; }
    get way() { const c = this.contacts; return c.U ? 1 : c.D ? -1 : 0; }
    // The field step: 0 to 3, or -1 for leveling and -2 for the last of it.
    get notch() { const c = this.contacts; return c['3A'] ? 3 : c['2A'] ? 2 : c['1A'] ? 1 : c.RN || c.IN || c.AC ? 0 : c.LN ? -2 : -1; }
    get doors() { const c = this.contacts; return c.DO ? 'open' : c.NT || recalling(c) ? 'nudge' : 'close'; }
  };
})();
