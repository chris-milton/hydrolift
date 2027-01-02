'use strict';

// The traction elevator's controller: selective collective, for four stops or
// more, all by relays. Like the hydraulic one's it is put together for this
// simulation from what such controllers did around 1950 and 1960, and is no one
// maker's drawing.
//
// It comes with one of three selectors. Two of them always know where the car is.
// With the pie plate selector a brush, as far ahead of the car as that needs to
// slow down in, picks in the relay of the floor the car is coming to, and there it
// stops if there is a call. Two more brushes slow it down further, and another lets
// the ring of fingers down onto that floor's plate, by which it levels. Nothing in
// the hoistway is needed for that.
//
// The strip carriage does with fewer relays. A wiper on it picks in the floor's
// relay in the same way; but once there is a stop to be made, the strip up to
// that floor has the say in how fast the car goes, and does all the slowing by
// itself: no relay times it or counts it off. One gives the generator's field
// whichever asks for less, the strip or the accelerating relays. Leveling vanes
// in the hoistway do the last few inches.
//
// With either of those, a car stopped between floors goes down to the next one.
//
// The screw drive only keeps count. A vane in the hoistway stands before each
// landing, each way, about as far off as the car needs to slow down in; they are
// all alike, and as a switch on the car passes one, a motor takes the screw's
// carriage a floor on. If there is a call at the floor it comes to, the car stops at
// the landing the vane belongs to: the end of that vane, and then both ends of
// another, let go the accelerating relays in turn, and the leveling vanes at the
// landing do the rest.
//
// So it can be wrong. At the top and bottom landings it is driven home. A car
// stopped between floors can go on the way it was going; if it has nothing that way,
// or it has been run by hand, it goes down to the bottom landing to have the screw
// put right before it answers anything.
const TractionController = (() => {
  // Phase I recalls it to the first floor.
  const recalling = (c) => c.FS && !c.F2;
  // The circuit, for a car with so many floors to go to and this selector.
  const circuit = (floors, selector) => {
    const pie = selector === 'pie', strip = selector === 'strip', screw = selector === 'screw';
    const Every = Array.from({ length: floors }, (_, k) => k + 1), top = `${floors}F`, named = (k) => Elevator.Names[k - 1];
    const some = (test) => Every.some(test);

    // Contacts used together, as they would be wired in one place.
    const byHand = (c) => c.IN || c.AC;
    const calls = (c) => !byHand(c) && (!c.FS || c.F2);
    const called = (c, k) => c[`${k}C`] || c[`${k}U`] || c[`${k}D`] || (k === 1 && recalling(c));
    // Going on up, or down, with calls that way.
    const onUp = (c) => c.UP && c.UA, onDown = (c) => c.DN && c.DA;
    // At the top or bottom landing the screw's carriage is there too. The other
    // selectors can't be anywhere else.
    const inStep = (c) => !(c.UTR && !c[top]) && !(c.DTR && !c['1F']);
    // A call at this landing that the car is standing at, and that it would
    // answer now, by which way it is going. Which landing it is, the selector
    // says.
    const here = (c) => c.LZ && !c.HR && inStep(c) && some((k) => c[`${k}F`] && (c[`${k}C`] || (c[`${k}U`] && !c.HD && !onDown(c)) || (c[`${k}D`] && !c.HU && !onUp(c))));
    const hallUp = (c) => some((k) => c[`${k}F`] && c[`${k}U`]), hallDown = (c) => some((k) => c[`${k}F`] && c[`${k}D`]);
    // Which way passengers are told it will go on from here.
    const lampUp = (c) => onUp(c) || (!onDown(c) && (hallUp(c) ? c.LW || !hallDown(c) : !hallDown(c) && c.UA));
    const lampDown = (c) => onDown(c) || (!onUp(c) && (hallDown(c) ? !c.LW || !hallUp(c) : !hallUp(c) && c.DA && !c.UA));
    // The selector has come as near to a floor as the car may and still stop there,
    // or the screw's carriage has just come to that floor's contacts, and it is wanted
    // there: for a car call, a hall call the same way, or nothing further to go for.
    const wanted = (c, k) => c[`${k}F`] && (c[`${k}C`] || (c.UP && (c[`${k}U`] || !c.UA)) || (c.DN && (c[`${k}D`] || !c.DA)));
    const ahead = (c, i, k) => (c.U && i.stopUp[k - 1]) || (c.D && i.stopDown[k - 1]);
    const stopHere = (c, i) => !c.HR && (screw ? c.NX && some((k) => wanted(c, k)) : !c.LZ && some((k) => ahead(c, i, k) && wanted(c, k)));
    // Going down to the next floor, it stops where the ring may come down, or at
    // the first one that it can. The screw drive's goes all the way down.
    const release = pie ? (c, i) => (c.U && i.releaseUp) || (c.D && i.releaseDown) : (c, i) => !screw && some((k) => ahead(c, i, k));
    // Every door shut, whether the one the car is at is locked or not: a retiring cam, where
    // the doors have one, has that one unlocked until the car is to run.
    const shut = (c, i) => c.SAF && c.CG && i.closed;
    // Somewhere to go, free to, and the set up to speed.
    const leaves = (c, i) => c.GR && !byHand(c) && !c.DO && !c.RO && (c.NT || !here(c)) && inStep(c) && ((c.UP && i.upLimit) || (c.DN && i.downLimit)) && !(c.ST && c.LZ);
    // The leveling switches may move the car, its doors open or shut.
    const levels = (c) => c.LZ && (c.DR || c.DZ) && !c.RN && !byHand(c);
    const answered = (c, k) => c[`${k}F`] && (c.DO || (c.F2 && c.LV));
    // The terminal switches in the hoistway for the way it is going.
    const clear = (c, i, n) => (c.U ? i.upSlow[n] : i.downSlow[n]);
    // Off level at either end landing, toward the roof or the pit: by the leveling
    // relays, with the last terminal switch open, or by the limit switch, as the pie
    // plate's ring is up and tells nothing. There the motor has its power without
    // waiting for BT, or the car could roll onto a final limit.
    const past = (c, i) => (c.LD && !i.upSlow[2]) || (c.LU && !i.downSlow[2]) || !i.upLimit || !i.downLimit;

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
      if (c.HR || (!inStep(c) && !c.DO)) return i.doorOpen;
      if (c.F2) return i.fire2 === 'hold' ? c.DO || c.WO : !i.doorClose && (i.doorOpen || c.WO);
      if (c.FS) return c['1F'];
      if (c.IS) return !i.doorClose && (i.doorOpen || c.WO || c.DO || here(c));
      // Nudging, neither a call nor the light curtain opens them again.
      if (c.NT) return false;
      return !(c.DT || i.doorClose) && (c.DO || i.doorOpen || here(c));
    }

    const carCall = (k) => [`${k}C`, `Car call, ${named(k)} floor`, (c, i) => i.live && (i[`car${k}`] || c[`${k}C`]) && calls(c) && !answered(c, k) && !i.cancel];
    const hallCall = (k, way) => {
      const name = `${k}${way}`, lamp = way === 'U' ? 'HU' : 'HD', button = `hall${name}`;
      return [name, `Hall call ${way === 'U' ? 'up' : 'down'}, ${named(k)} floor`,
              (c, i) => i.live && (i[button] || c[name]) && calls(c) && !c.FS && !c.IS && !(c[`${k}F`] && c.DO && c[lamp])];
    };
    // Picked in by the selector's brush ahead as the car runs, or the contact there,
    // or by the one level with it, and held until another floor's is in. The screw's
    // is in only while its carriage is there.
    const floor = (k) => screw ? [`${k}F`, `The screw’s carriage is at the ${named(k)} floor`, (c, i) => i.live && i.step[k - 1], { pick: 0.012, drop: 0.012 }] : [`${k}F`, `The car is at the ${named(k)} floor, or that is the next it can stop at`, (c, i) => i.live && ((c.RN ? ahead(c, i, k) : i.step[k - 1]) || (c[`${k}F`] && !some((j) => j !== k && c[`${j}F`]))), { pick: 0.012, drop: 0.012 }];
    // Calls above the floor the selector is at, or below it.
    const beyond = (c, way) => some((j) => c[`${j}F`] && some((k) => way * (k - j) > 0 && called(c, k)));

    // A relay for each floor and each call, and those that go by them: with four
    // floors two rows of eight, and with more a row to each kind.
    const carCalls = Every.map(carCall), floorRelays = Every.map(floor), upCalls = Every.slice(0, -1).map((k) => hallCall(k, 'U')), downCalls = Every.slice(1).map((k) => hallCall(k, 'D'));
    const at = screw ? 'the floor the screw’s carriage is at' : 'the floor it can stop at';
    const above = ['UA', `Calls above ${at}`, (c, i) => i.live && beyond(c, 1)], below = ['DA', `Calls below ${at}`, (c, i) => i.live && beyond(c, -1)];

    const home = screw ? ['HR', 'Homing: goes down to the bottom landing to have the screw reset', (c, i) => i.live && (c.HM || c.HR || (byHand(c) && (c.U || c.D))) && !(c.DTR && c['1F'])]
      : ['HR', 'Goes down to the next floor, after a stop between floors', (c, i) => i.live && (c.HM || c.HR) && !c.LZ && !byHand(c)];
    // Once in it stays until the car is let go of at the floor. Brought back to one from
    // beyond the door zone it has to be locked, and not within it.
    const cam = ['RC', 'Retiring cam, with doors that have one: feeds its motor, every door shut, while the car is to run. That lifts it, and the landing’s door locks', (c, i) => i.live && i.cam && shut(c, i)
      && (leaves(c, i) || c.RN || (byHand(c) && (i.handUp || i.handDown)) || ((c.LU || c.LD) && !c.DZ && !byHand(c)) || (c.RC && !c.DO && (c.U || c.D))), { drop: 0.05 }];

    // c.X is relay X's front contact, made when it is in; i has the switches.
    // The rungs, as they stand on the panel, top row first.
    const Rows = [
      [
        ['SAF', `Safety string: stop switches, final limits, governor, safeties, handwheel${strip ? ', overload and the selector’s tape' : ' and overload'}`, (c, i) => i.live && (!strip || i.tape) && i.stops && i.wheel && i.topFinal && i.bottomFinal && i.governor && i.plank && !i.overload],
        ['IL', 'Hoistway door interlocks, every landing', (c, i) => i.live && i.interlocks],
        ['CG', 'Car gate switch', (c, i) => i.live && i.gate],
        ['DR', 'Doors proved, or bypassed for hoistway access', (c, i) => i.live && c.SAF && ((c.IL && c.CG) || (c.AC && i.accessOk))],
        ['GR', 'Generator ready: the set up to speed and its exciter built up', (c, i) => i.live && c.Δ && i.ready, { pick: 0.05, drop: 0.05 }],
        ['FP', 'Hoist motor’s field proved', (c, i) => i.live && i.field],
        ['RN', 'Run', (c, i) => i.live && c.DR && c.GR && !byHand(c) && !c.DO && (c.RN || ((c.NT || !here(c)) && inStep(c))) && ((c.UP && i.upLimit) || (c.DN && i.downLimit)) && !(c.ST && c.LZ), { pick: 0.04, drop: 0.03 }],
        ['ST', `Stop: the ${pie ? 'brush ahead' : strip ? 'wiper for the way it is going' : 'screw’s carriage, come to a floor,'} has found a call`, (c, i) => i.live && c.SAF && ((c.RN && (stopHere(c, i) || (c.HR && release(c, i)) || ((c.U || c.D) && !clear(c, i, 2))))
          || (c.ST && (c.RN || c.U || c.D || (c.LZ && !c.LV)))), { pick: 0.02 }],
      ],
      ...(floors > 4 ? [carCalls, floorRelays, [...upCalls, above], [...downCalls, below]] : [[...carCalls, ...floorRelays], [...upCalls, ...downCalls, above, below]]),
      [
        ['UP', 'Up direction', (c, i) => i.live && c.SAF && !byHand(c) && !c.DN && ((c.UA && !c.HD && !c.HR && (c.LZ || c.LW)) || (c.UP && c.RN)), { pick: 0.014, drop: 0.03 }],
        ['DN', 'Down direction', (c, i) => i.live && c.SAF && !byHand(c) && !c.UP && ((((c.DA && (c.LZ || !c.LW)) || (c.HR && !c.DTR)) && !c.HU) || (c.DN && c.RN)), { pick: 0.024, drop: 0.03 }],
        ['LW', 'It last went up', (c, i) => i.live && ((c.U && c.RN) || (c.LW && !(c.D && c.RN)))],
        ['HU', 'Hall lantern up', (c, i) => i.live && !c.HD && calls(c) && (((c.ST || c.DO) && lampUp(c)) || (c.HU && !(c.CL && !c.ST && !c.DO)))],
        ['HD', 'Hall lantern down', (c, i) => i.live && !c.HU && calls(c) && (((c.ST || c.DO) && lampDown(c)) || (c.HD && !(c.CL && !c.ST && !c.DO))), { pick: 0.024 }],
        ['HM', `Stopped between floors${screw ? ', where the screw can’t be trusted' : ''}`, (c, i) => i.live && shut(c, i) && !c.LZ && !c.RN && !byHand(c), { pick: 2, timer: 'on' }],
        ['DZ', 'Door zone', (c, i) => i.live && i.doorZone],
        ['LV', 'Stopped level', (c, i) => i.live && c.LZ && c.DZ && !c.LU && !c.LD && !c.U && !c.D && !c.RN],
      ],
      [
        ['LZ', 'Leveling zone', (c, i) => i.live && i.zone, { pick: 0.01 }],
        ['LN', 'The last three inches', (c, i) => i.live && i.inner],
        ['LU', 'Leveling up: below the floor', (c, i) => i.live && i.below && !c.LD],
        ['LD', 'Leveling down: above the floor', (c, i) => i.live && i.above && !c.LU],
        ['1A', 'First accelerating relay, by a dashpot', (c, i) => i.live && i.lifted && (c.U || c.D) && ((c.RN && !(pie && (c.S3 || (c.HR && c.ST))) && !(screw && c.SL && !c.SV)) || byHand(c)) && clear(c, i, 2), { pick: 0.45, drop: 0.05, timer: 'on' }],
        ['2A', 'Second accelerating relay', (c, i) => i.live && c['1A'] && c.RN && !(screw ? c.SL : c.HR || c.S2) && clear(c, i, 1), { pick: 0.45, drop: 0.05, timer: 'on' }],
        ['3A', 'Third accelerating relay: full field', (c, i) => i.live && c['2A'] && c.RN && !c.HR && !(pie && (c.ST || c.RP)) && !(screw && c.ST && !c.UV && !c.DV) && clear(c, i, 0), { pick: 0.45, drop: 0.05, timer: 'on' }],
        ['PT', 'Opens the loop, a moment after the stop', (c, i) => i.live && !c.U && !c.D, { pick: 0.35, timer: 'on' }],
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
        // Only with the link that has the brake lifted before the motor has its power.
        ['BT', 'Brake timer: gives the motor its power so long after the brake is off', (c, i) => i.live && i.brakeFirst && c.BK && i.lifted, { pick: 0.1, timer: 'on' }],
        ['BF', 'Lets the brake go again, if the motor should have had its power and hasn’t', (c, i) => i.live && c.BT, { pick: 0.1, timer: 'on' }],
      ],
      [
        ['IN', 'Inspection, from the car’s top', (c, i) => i.live && i.inspection],
        ['AC', 'Hoistway access', (c, i) => i.live && i.access && !c.IN],
        ['IS', 'Independent service', (c, i) => i.live && i.independent && !c.FS && !byHand(c)],
        ['FS', 'Fire service, phase I', (c, i) => i.live && (i.fire === 'on' || (c.FS && i.fire !== 'reset'))],
        ['F2', 'Fire service, phase II', (c, i) => i.live && c.FS && i.fire2 !== 'off' && (c.F2 || (c.OL && c['1F']))],
        ['WO', 'Doors were fully open, on independent or fire service', (c, i) => i.live && (c.IS || c.F2) && (c.OL || (c.WO && !c.CL))],
        ['MT', 'Keeps the set running a while after the last call', (c, i) => i.live
          && (c.UA || c.DA || c.UP || c.DN || c.RN || c.U || c.D || c.HM || c.HR || c.DO || !c.CL || byHand(c) || (c.LZ && (c.LU || c.LD)) || here(c)), { drop: 45, timer: 'off' }],
        ['YT', 'Star to delta timer, for the set', (c, i) => i.live && c.MG, { pick: 2.6, timer: 'on' }],
      ],
      // By the selector.
      [
        ...(pie ? [
          ['RM', 'Ring magnet: holds the ring of fingers up, clear of the plates', (c, i) => i.live && c.SAF && ((c.RN && !c.RR) || (byHand(c) && (c.U || c.D)))],
          ['RR', 'Ring release: a brush has come to the floor it is stopping at, and the ring comes down on its plate', (c, i) => i.live && c.RN && (((c.ST || c.HR) && release(c, i)) || c.RR)],
          ['RP', 'The ring is down on a plate: no going at full speed', (c, i) => i.live && i.ringDown],
          ['S2', 'Second step of the slowdown, by its brush', (c, i) => i.live && c.RN && c.ST && ((c.U && i.secondUp) || (c.D && i.secondDown) || c.S2)],
          ['S3', 'Third step of the slowdown, by its brush', (c, i) => i.live && c.RN && c.ST && ((c.U && i.thirdUp) || (c.D && i.thirdDown) || c.S3)],
        ] : screw ? [
          ['UV', 'Up notching: going up, its switch on the car is on a notching vane', (c, i) => i.live && i.notchUp && (c.U || (c.LW && !c.D))],
          ['DV', 'Down notching: going down, its switch on the car is on a notching vane', (c, i) => i.live && i.notchDown && (c.D || (!c.LW && !c.U))],
          // The carriage has to be off the floor it is leaving first, and the car may be
          // off the vane by the time it is at the next.
          ['NX', 'One notch for each vane, however its switch bounces', (c, i) => i.live && (c.SNU || c.SND || ((c.UV || c.DV) && c.NX)), { pick: 0.1, drop: 0.03 }],
          ['SV', 'Slowdown: its switch on the car is on a slowdown vane', (c, i) => i.live && c.RN && ((c.U && i.slowUp) || (c.D && i.slowDown))],
          ['SL', 'Slowing: a stop found, and the slowdown vane reached', (c, i) => i.live && c.ST && (c.SV || c.SL)],
        ] : [
          ['SL', 'Slowing: feeds the generator’s field from the strip that the carriage’s wiper is on, while that has fewer volts for it than the accelerating relays have', (c, i) => i.live && c.ST && c.RN && (c.U || c.D) && i.less],
        ]),
        ...(screw ? [] : [home, cam]),
      ],
      // A row more for the screw's.
      ...(screw ? [[
        ['UTR', 'Up terminal reset: standing at the top landing, drives the screw there', (c, i) => i.live && c.LZ && !i.upSlow[2] && !c.U && !c.D && !c.RN],
        ['DTR', 'Down terminal reset: standing at the bottom landing, drives the screw there', (c, i) => i.live && c.LZ && !i.downSlow[2] && !c.U && !c.D && !c.RN],
        home, cam,
      ]] : []),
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
      ['P', 'Closes the loop from the generator to the motor', (c, i) => i.live && c.SAF && c.FP && (((c.U || c.D) && (!i.brakeFirst || c.BT || past(c, i))) || (c.P && !c.PT)), { pick: 0.03, drop: 0.02 }],
      ['BK', 'Brake', (c, i) => i.live && c.SAF && (c.P || (i.brakeFirst && !c.BF)) && (c.U || c.D), { pick: 0.03, drop: 0.02 }],
    ];

    // The screw's own, that run its motor. Each holds in from when a vane calls
    // for it until the carriage has come to a floor.
    if (screw) Contactors.push(...[['U', 'up', 'UV', 'UTR', top, 'SND'], ['D', 'down', 'DV', 'DTR', '1F', 'SNU']].map(([way, going, vane, reset, end, other]) => [
      `SN${way}`, `Screw ${going}: runs the selector’s motor to take its carriage a floor ${going}`, (c, i) => i.live && !c[other] && ((c[vane] && !c.NX) || (c[`SN${way}`] && !i.stopped) || (c[reset] && !c[end])), { pick: 0.03, drop: 0.01 },
    ]));
    return [Rows, Contactors];
  };

  return class TractionController extends RelayPanel {
    // The generator's field as the accelerating relays step it up, out of all
    // it has at full speed.
    static Steps = [0.09, 0.34, 0.66, 1];

    constructor(floors = Traction.Stops.set, selector = 'strip') {
      super(...circuit(floors, selector));
      this.reset();
    }

    // How long the accelerating relays' dashpots hold them back, and how long
    // after the brake is off the motor has its power. Less than nothing, that
    // comes first and the brake's contactor is held back.
    setTimers({ accel, wait = 0 }) {
      const { by } = this;
      by.BK.pick = 0.03 + Math.max(0, -wait);
      for (const name of ['1A', '2A', '3A']) by[name].pick = accel;
      by['1A'].pick += Math.max(0, wait);
      by.BT.pick = Math.max(0.01, wait);
    }

    // What they do outside the cabinet: what the set's motor is on.
    get motor() { const c = this.contacts; return !c.MG ? 'off' : c.Δ ? 'delta' : c.Y ? 'wye' : 'off'; }
    get way() { const c = this.contacts; return c.U ? 1 : c.D ? -1 : 0; }
    // The field step: 0 to 3, or -1 for leveling and -2 for the last of it.
    get notch() { const c = this.contacts, runs = c.RN || c.IN || c.AC; return c.LN && !runs ? -2 : c['3A'] ? 3 : c['2A'] ? 2 : c['1A'] ? 1 : runs ? 0 : -1; }
    // They see to the light curtain, and not the door operator's board.
    reopens = true;
    get cam() { const c = this.contacts; return !!c.RC; }
    get doors() { const c = this.contacts; return c.DO || c.RO ? 'open' : c.NT || recalling(c) ? 'nudge' : 'close'; }
  };
})();
