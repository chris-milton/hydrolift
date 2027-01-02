'use strict';

// Nudging: that nothing people do at a landing keeps a car there for ever, and
// that doors which are to stand open still do.
function NudgingTests({ test, check }) {
  const Lifts = {
    'Hydraulic': () => new Lift('center'), 'Hydraulic computer': () => new HydroComputerLift('center'), 'Strip carriage': () => new TractionLift('center', 4, 'strip'),
    'Pie plate': () => new TractionLift('center', 4, 'pie'), 'Screw drive': () => new TractionLift('center', 4, 'screw'), 'Traction computer': () => new TractionComputerLift('center', 4), 'Two-speed AC': () => new TwoSpeedLift('center', 4),
    'MRL': () => new MrlLift('center', 4),
  };
  const until = (lift, what, so, most, each = () => {}) => {
    const from = lift.works.time;
    while (!so(lift)) {
      check(lift.works.time - from < most, `waited ${most} s for ${what}: ${lift.status[0]}`);
      each(lift, lift.works.time - from);
      lift.advance(0.05);
    }
    return lift.works.time - from;
  };
  const open = (l) => l.control.state === 'open' && l.control.openLimit;
  // Standing open at the second floor, with someone in it for the third.
  const standing = (make, rider = true) => {
    const lift = make();
    lift.advance(0.3);
    lift.press('car2');
    until(lift, 'the second floor', (l) => l.near === 1 && open(l), 60);
    if (rider) lift.press('car3');
    return lift;
  };
  const Ways = {
    'the hall button pressed over and over': (l, t) => { if (t % 1 < 0.05) l.press('hall2U'); },
    'the hall button held in': (l) => l.hold('hall2U', true),
    'the car’s button for that floor pressed over and over': (l, t) => { if (t % 1 < 0.05) l.press('car2'); },
    'an arm put in the light curtain again and again': (l, t) => l.car.setObstruction(t % 4 < 2 ? 'hand' : 'none'),
  };

  for (const [name, make] of Object.entries(Lifts)) {
    test(`${name}: whatever holds the doors, they nudge shut 20 s after opening, and the car goes`, () => {
      const said = [];
      for (const [way, act] of Object.entries(Ways)) {
        const lift = standing(make), nudged = until(lift, `nudging, with ${way}`, (l) => l.control.nudging, 22, act);
        check(nudged > 19, `with ${way}, they nudged after ${nudged.toFixed(1)} s`);
        // An arm stops them each time it is in the way of them.
        const gone = nudged + until(lift, `it to leave, with ${way}`, (l) => Math.abs(l.h - l.floors[1]) > 0.5, 30, act);
        check(way.includes('arm') || gone < 33, `with ${way}, it left after ${gone.toFixed(1)} s`);
        said.push(gone.toFixed(0));
        if (!way.includes('hall')) continue;
        // The call it wouldn't open for is still in, and is answered in its turn.
        check(lift.lit('hall2U'), 'the call was lost');
        lift.release();
        until(lift, 'the third floor', (l) => l.near === 2 && open(l), 60);
        until(lift, 'it to come back for the call', (l) => l.near === 1 && open(l), 90);
      }
      return `gone after ${said.join(', ')} s`;
    });

    test(`${name}: the stop switch thrown at a landing opens the doors again if they are shutting, and keeps them open`, () => {
      const under = (l) => l.control.state === 'closing' && !l.control.openLimit, level = (l) => Math.abs(l.h - l.floors[1]) < 0.03;
      const shutting = (lift, what, act) => { until(lift, `them to shut, ${what}`, under, 45, act); lift.advance(0.6); check(under(lift) && !lift.control.closeLimit, `they weren’t shutting, ${what}`); };
      const stays = (lift, what, act) => {
        lift.set('carStop', true);
        const took = until(lift, `them to open again, ${what}`, open, 12, act);
        for (let t = 0; t < 45; t += 0.05) { act?.(lift, t); lift.advance(0.05); check(open(lift) && level(lift), `they didn’t stay open, ${what}`); }
        lift.set('carStop', false);
        return took;
      };
      const leaves = (lift, what, to = 2) => until(lift, `floor ${to + 1}, ${what}`, (l) => l.near === to && open(l), 90);
      const notes = [], lift = standing(make);
      // For longer than it takes them to nudge, and with the close button in.
      shutting(lift, 'by themselves');
      notes.push(stays(lift, 'by themselves', (l, t) => l.hold('doorClose', t > 2 && t < 20)).toFixed(1));
      leaves(lift, 'after that');
      const pressed = standing(make);
      stays(pressed, 'thrown with them open');
      leaves(pressed, 'thrown with them open');
      const nudged = standing(make), hall = (l) => l.hold('hall2U', true);
      shutting(nudged, 'nudging', (l, t) => { hall(l); check(!under(l) || l.contacts.NT, 'they weren’t nudging'); });
      nudged.hold('hall2U', false);
      stays(nudged, 'nudging');
      leaves(nudged, 'nudging');
      // Called back by the fire service, it goes once the switch is put back.
      const recalled = standing(make);
      recalled.set('fire', 'on');
      shutting(recalled, 'recalled');
      stays(recalled, 'recalled');
      leaves(recalled, 'recalled', 0);
      check(![lift, pressed, nudged, recalled].some((l) => l.faults.length), 'there is a fault');
      return `open again in ${notes[0]} s`;
    });

    test(`${name}: the stop switch thrown with the doors shut, or between floors, doesn’t open them`, () => {
      const lift = make(), shut = (what) => { for (let t = 0; t < 12; t += 0.05) { lift.advance(0.05); check(lift.control.closeLimit, `they opened, ${what}`); } };
      lift.advance(0.3);
      lift.set('carStop', true);
      shut('at a landing');
      lift.set('carStop', false);
      lift.press('car3');
      until(lift, 'it to be between floors', (l) => l.h > 0.5 * l.floors[1], 30);
      lift.set('carStop', true);
      shut('between floors');
      lift.set('carStop', false);
      until(lift, 'the third floor', (l) => l.near === 2 && open(l), 120);
    });

    test(`${name}: left alone the doors don’t nudge, and with nowhere to go a call there opens them again`, () => {
      const lift = standing(make);
      until(lift, 'it to leave', (l) => Math.abs(l.h - l.floors[1]) > 0.5, 20, (l) => check(!l.contacts.NT, 'it nudged'));
      const idle = standing(make, false);
      until(idle, 'nudging', (l) => l.contacts.NT, 22, (l) => l.hold('hall2U', true));
      until(idle, 'the doors to shut', (l) => l.control.state === 'closed', 10);
      until(idle, 'them to open again', open, 8);
      check(idle.near === 1, 'it went somewhere');
    });

    test(`${name}: doors held by the open button, on independent service or for the fire service don’t nudge`, () => {
      const held = standing(make);
      held.hold('doorOpen', true);
      const stay = (lift, what) => { for (let k = 0; k < 90; ++k) { lift.advance(0.5); check(open(lift) && !lift.contacts.NT, `${what}: ${lift.status[0]}`); } };
      stay(held, 'the button held');
      held.hold('doorOpen', false);
      until(held, 'it to leave', (l) => Math.abs(l.h - l.floors[1]) > 0.5, 20, (l) => check(!l.contacts.NT, 'it nudged once the button was let go'));
      const own = standing(make, false);
      own.set('mode', 'independent');
      stay(own, 'on independent service');
      const fire = make();
      fire.set('fire', 'on');
      until(fire, 'the recall', open, 40);
      stay(fire, 'recalled');
    });
  }

  test('Nudging: with a crowd at every floor no car is kept long, and nobody steps in past the buzzer', () => {
    const said = [];
    // Each of these was once held at a landing for the best part of a minute, or longer.
    for (const [lift, seed] of [[new Lift('single'), 41], [new HydroComputerLift('single'), 48], [new TractionLift('single', 6, 'strip'), 55]]) {
      const { traffic } = lift, before = new Map();
      lift.advance(0.3);
      traffic.seed(seed);
      traffic.set('pattern', 'up');
      traffic.set('rate', 20);
      let since = 0, longest = 0;
      for (let k = 0; k < 1600; ++k) {
        lift.advance(0.1);
        since = lift.sim.doorsProved ? 0 : since + 0.1;
        longest = Math.max(longest, since);
        check(since < 40, `the doors have been open ${since.toFixed(0)} s`);
        for (const p of traffic.people) {
          check(!(p.state === 'entering' && p.via === 1 && before.get(p) === 0 && lift.contacts.NT), 'someone stepped in as the doors nudged');
          before.set(p, p.state === 'entering' ? p.via : -1);
        }
      }
      said.push(longest.toFixed(0));
    }
    return `at most ${said.join(', ')} s`;
  });
}
