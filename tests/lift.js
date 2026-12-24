'use strict';

// The elevator put through its paces: the pump and valve against their
// makers' figures, ordinary trips, and everything that can go wrong.
const LiftTests = ({ test, check }) => {
  const H = Hydraulics, { Inch, Fpm, Psi, Gpm, Pound, Rise } = H;
  const inches = (v) => `${(v / Inch).toFixed(2)} in.`, fpm = (v) => `${(v / Fpm).toFixed(0)} fpm`, psi = (v) => `${(v / Psi).toFixed(0)} psi`;
  const kinds = ['center', 'single', 'two'];

  const start = ({ load = 0, kind = 'center', equipment = 'gal', ...settings } = {}) => {
    const lift = new Lift(kind, equipment);
    lift.hydraulics.configure({ ...settings, load: load * Pound });
    lift.reset();
    lift.advance(0.3);
    return lift;
  };
  // Runs until something is so, or fails.
  const until = (lift, what, so, most = 60) => {
    const from = lift.hydraulics.time;
    while (!so(lift)) {
      check(lift.hydraulics.time - from < most, `waited ${most} s for ${what}: ${lift.status[0]}, in: ${lift.controller.relays.filter((r) => r.in).map((r) => r.name).join(' ')}`);
      lift.advance(0.02);
    }
    return lift.hydraulics.time - from;
  };
  const opened = (l) => l.control.state === 'open' && l.car.hatch[0] > 0.9 * l.car.entrance.bumper;
  const shut = (l) => l.sim.doorsProved && l.control.state === 'closed';
  const still = (l) => Math.abs(l.hydraulics.v) < 1e-5 && !l.contacts.M && !l.contacts.DL;
  const at = (l, floor, slack = 0.5) => Math.abs(l.hydraulics.h - Lift.Floors[floor]) < slack * Inch;
  // To a floor, from the other, and its doors open there.
  const go = (lift, floor, how = 'car') => {
    lift.press(how + (floor + 1));
    until(lift, `the doors at floor ${floor + 1}`, (l) => l.near === floor && opened(l));
    until(lift, `the car to settle at floor ${floor + 1}`, still);
    return lift.last;
  };
  const rest = (lift) => until(lift, 'the doors to shut', (l) => shut(l) && still(l));

  test('The pump gives what IMO’s table has for its 3D-250, and TK’s tables have for the plunger', () => {
    const of = (rpm) => (0.0603 * rpm - 16.8);
    for (const [rpm, gpm] of [[1523, 75], [1938, 100], [2352, 125], [2767, 150]]) check(Math.abs(of(rpm) - gpm) < 0.3, `${rpm} rpm: ${of(rpm)} gpm`);
    check(Math.abs(H.Area / Inch / Inch - 23.76) < 0.01, 'plunger area');
    const flow = (H.Area * 100 * Fpm) / Gpm;
    check(Math.abs(flow - 123) < 1, `100 fpm takes ${flow} gpm`);
    return `100 fpm takes ${flow.toFixed(1)} gpm`;
  });

  for (const load of [0, 2500])
    test(`Up and down again with ${load ? `${load} lb` : 'an empty car'}: on speed, leveling in its zone, and stopping level`, () => {
      const lift = start({ load }), notes = [];
      for (const floor of [1, 0]) {
        const t = go(lift, floor);
        check(t.top > (floor ? 98 : 78) * Fpm && t.top < 125 * Fpm, `top speed ${fpm(t.top)}`);
        check(t.levelAt > 2 * Inch && t.levelAt < 14 * Inch, `leveling from ${inches(t.levelAt)}`);
        check(t.levelSpeed > 6 * Fpm && t.levelSpeed < 14 * Fpm, `leveling at ${fpm(t.levelSpeed)}`);
        check(Math.abs(t.stop) < 0.25 * Inch, `stopped ${inches(t.stop)} off`);
        check(lift.relevels === 0, 'releveled');
        notes.push(`${floor ? 'up' : 'down'} ${t.time.toFixed(1)} s, ${fpm(t.top)}, stop ${inches(t.stop)}`);
        rest(lift);
      }
      return notes.join('; ');
    });

  test('The solenoids go in and out in the order the UC4 calls for', () => {
    const lift = start(), seen = [];
    const watch = () => { const s = ['U', 'US', 'D', 'DL'].filter((k) => lift.contacts[k]).join('+') || (lift.contacts.M ? 'pump' : '-'); if (seen[seen.length - 1] !== s) seen.push(s); };
    for (const floor of [1, 0]) {
      lift.press(`car${floor + 1}`);
      for (let k = 0; k < 24000; ++k) { lift.step(1e-3); watch(); }
    }
    // The leveling solenoid's relay feeds the other's, a moment behind it.
    const order = seen.join(' ');
    check(/^-? ?pump US U\+US US pump - DL D\+DL DL -$/.test(order), order);
    return order;
  });

  test('Each adjuster turned out does what Maxton says it does', () => {
    const trip = (name, turns, floor) => {
      const lift = start({ load: 800 });
      lift.hydraulics.turns[name] = turns;
      if (!floor) go(lift, 1), rest(lift);
      return go(lift, floor);
    };
    const both = (name, floor, measure) => [2, 4.5].map((turns) => measure(trip(name, turns, floor)));
    const up = (name, floor, measure, what) => { const [a, b] = both(name, floor, measure); check(b > a, `${name}: ${what} ${a} then ${b}`); };
    up('UA', 1, (t) => -t.upAt, 'quicker to speed');
    up('UT', 1, (t) => t.levelAt, 'levels sooner');
    up('UL', 1, (t) => t.levelSpeed, 'levels faster');
    up('US', 1, (t) => -t.stop, 'stops sooner, so lower');
    up('D', 0, (t) => t.top, 'comes down faster');
    up('DL', 0, (t) => t.levelSpeed, 'levels down faster');
    up('DT', 0, (t) => t.levelAt ?? -1, 'slows sooner');
    up('DA', 0, (t) => -t.upAt, 'quicker to speed down');
    up('DS', 0, (t) => t.stop, 'stops more firmly, so higher');
  });

  test('The bypass is sized as Maxton has it done: in until the car moves, out until it stalls', () => {
    const lift = start({ coils: { U: false, US: true, D: false, DL: false } }), y = lift.hydraulics;
    lift.press('car2');
    until(lift, 'the pump', (l) => l.contacts.Δ);
    lift.advance(1);
    check(y.v === 0, 'moves as it is set');
    let moved = 0;
    for (let turns = 3; turns > 0 && !moved; turns -= 0.1) { lift.turn('BPS', turns); lift.advance(0.4); if (y.v > 1e-4) moved = turns; }
    check(moved > 0.5, 'never moves');
    lift.turn('BPS', moved + 0.5);
    lift.advance(1.5);
    check(y.v === 0, 'does not stall again');
    return `moves at ${moved.toFixed(1)} turns, set at 3.0`;
  });

  test('The relief opens at its setting, against a shut valve, within 150% of working pressure', () => {
    const full = start({ load: 2500 }), working = go(full, 1).pressure;
    const lift = start({ load: 2500, shutoff: false }), y = lift.hydraulics;
    lift.press('car2');
    let most = 0;
    for (let k = 0; k < 600; ++k) { lift.advance(0.01); most = Math.max(most, y.pump); }
    check(y.h < 0.01 && y.reliefFlow > 0, 'the car moved, or the relief stayed shut');
    check(most > y.relief && most < 1.2 * y.relief, `${psi(most)} for ${psi(y.relief)}`);
    check(most < 1.5 * working, `${psi(most)} is over 150% of ${psi(working)}`);
    return `working ${psi(working)}, relief ${psi(most)}`;
  });

  test('Sinking with its doors open, it levels up again, and stays within an inch', () => {
    const lift = start({ load: 1200 });
    go(lift, 1);
    lift.hydraulics.configure({ packing: 1, seat: 1 });
    lift.press('hall2');
    let low = 0;
    for (let k = 0; k < 400; ++k) { lift.hold('doorOpen', true); lift.advance(0.25); low = Math.min(low, lift.hydraulics.h - Rise); }
    check(lift.relevels > 0, 'never releveled');
    check(low > -1 * Inch, `sank ${inches(low)}`);
    check(opened(lift), 'the doors shut');
    return `${lift.relevels} times in 100 s, never below ${inches(low)}`;
  });

  test('Boarded and unloaded with its doors open, it stays in its zone', () => {
    const lift = start(), y = lift.hydraulics;
    go(lift, 1);
    lift.hold('doorOpen', true);
    y.configure({ load: 2500 * Pound });
    let low = 0, high = 0;
    for (let k = 0; k < 1500; ++k) { lift.advance(0.02); low = Math.min(low, y.h - Rise); }
    check(Math.abs(y.load - 2500 * Pound) < 1, 'never loaded');
    y.configure({ load: 0 });
    for (let k = 0; k < 1500; ++k) { lift.advance(0.02); high = Math.max(high, y.h - Rise); }
    check(low > -1 * Inch && high < 1 * Inch, `${inches(low)} to ${inches(high)}`);
    return `${inches(low)} to ${inches(high)}`;
  });

  test('Nobody boards through shut doors', () => {
    const lift = start();
    lift.configure({ load: 1000 * Pound });
    lift.advance(5);
    check(lift.hydraulics.load === 0, 'they did');
    go(lift, 0);
    lift.advance(6);
    check(Math.abs(lift.hydraulics.load - 1000 * Pound) < 1, 'the doors are open, and they did not');
  });

  test('Short of oil, it stalls, then goes down, opens once, and stays out of service', () => {
    const lift = start({ tank: 0.3 }), y = lift.hydraulics;
    lift.press('car2');
    until(lift, 'the low oil timer', (l) => l.contacts.LO, 40);
    check(y.h > 0.2 && y.h < Rise - 0.2, `stalled at ${inches(y.h)}`);
    const high = y.h;
    until(lift, 'the bottom', (l) => l.near === 0 && opened(l) && at(l, 0));
    until(lift, 'the doors to shut again', shut);
    lift.press('car2');
    lift.advance(8);
    check(at(lift, 0) && !lift.contacts.M && shut(lift), 'still in service');
    lift.press('doorOpen');
    until(lift, 'the door open button, which still works', opened);
    lift.configure({ tank: 1 });
    lift.press('reset');
    lift.advance(8);
    go(lift, 1);
    return `stalled ${inches(high)} up`;
  });

  test('With the pipe burst, the rupture valve holds the car; without one, the buffers catch it', () => {
    const fall = (rupture) => {
      const lift = start({ load: 2500, rupture }), y = lift.hydraulics;
      go(lift, 1); rest(lift);
      lift.configure({ burst: true });
      let most = 0, hardest = 0;
      for (let k = 0; k < 800; ++k) { lift.advance(0.01); most = Math.max(most, -y.v); hardest = Math.max(hardest, y.a); }
      return { most, hardest, h: y.h, lift };
    };
    const held = fall(true), fell = fall(false);
    check(held.h > Rise - 0.6 && Math.abs(held.lift.hydraulics.v) < 1e-3, `held at ${inches(held.h)}`);
    check(held.most < 200 * Fpm && held.hardest < 1.2 * 9.81, `${fpm(held.most)}, ${held.hardest / 9.81} g`);
    check(fell.h < -H.BottomRunby && fell.h > -H.BottomRunby - H.BufferStroke - 0.01, `came to rest at ${inches(fell.h)}`);
    check(fell.most > 1.5 * held.most, 'fell no faster');
    return `held after ${inches(Rise - held.h)}, at ${fpm(held.most)}; else ${fpm(fell.most)} onto the buffers`;
  });

  test('A stop switch stops it anywhere, and it goes on when that is put back', () => {
    const lift = start(), y = lift.hydraulics;
    lift.press('car2');
    until(lift, 'the middle', (l) => y.h > Rise / 2);
    lift.set('pitStop', true);
    lift.advance(3);
    check(still(lift) && y.h < Rise - 0.5, 'did not stop');
    lift.set('pitStop', false);
    until(lift, 'the second floor', (l) => l.near === 1 && opened(l));
    check(at(lift, 1), 'not level');
  });

  test('It will not run with either hoistway door unlocked, and stops when one is', () => {
    const lift = start({ kind: 'center' }), y = lift.hydraulics;
    lift.hold('key2', true); lift.hold('pry2', true);
    lift.advance(1.5);
    check(lift.at(1).hatch[0] > 0.1, 'the door did not open');
    lift.press('car2');
    lift.advance(5);
    check(y.h < 0.01 && !lift.contacts.M, 'it ran');
    lift.release();
    until(lift, 'the second floor, once the closer has shut the door', (l) => l.near === 1 && opened(l));
    rest(lift);
    lift.press('car1');
    until(lift, 'the middle', () => y.h < Rise / 2);
    lift.hold('key2', true); lift.hold('pry2', true);
    lift.advance(2.5);
    check(still(lift) && y.h > 0.3, 'did not stop');
  });

  test('Each landing’s door keeps its own place as the car goes by', () => {
    const lift = start(), y = lift.hydraulics;
    lift.at(0).configure({ ...lift.at(0).settings });
    lift.press('car2');
    until(lift, 'the second floor', (l) => l.near === 1 && opened(l));
    check(lift.at(0).hatch[0] < 0.002 && lift.at(0).doorLock, 'the first floor’s door is not shut and locked');
    check(lift.at(1).hatch[0] > 0.4, 'the second floor’s is not open');
    rest(lift);
    check(lift.at(0).doorLock && lift.at(1).doorLock && y.v === 0, 'not both locked');
  });

  for (const kind of kinds) for (const equipment of ['gal', 'otis'])
    test(`With ${Entrance[kind].name.toLowerCase()} doors and the ${equipment === 'gal' ? 'GAL' : 'Otis'} interlock, the doors work at both landings`, () => {
      const lift = start({ kind, equipment });
      for (const floor of [1, 0, 1]) { go(lift, floor, floor ? 'hall' : 'car'); check(at(lift, floor), 'not level'); rest(lift); }
      check(lift.at(0).doorLock && lift.at(1).doorLock, 'not locked');
    });

  test('A hand kept in the doorway: they wait, and in time they nudge', () => {
    const lift = start();
    go(lift, 0);
    lift.car.setObstruction('hand');
    lift.advance(10);
    check(opened(lift), 'they shut');
    until(lift, 'nudging', (l) => l.contacts.NT, 20);
    lift.advance(3);
    check(lift.control.nudging || lift.control.state !== 'open', 'they stand open');
    lift.car.setObstruction('none');
    lift.wake();
    until(lift, 'shut', shut);
  });

  test('Fire recall, phase I: down to the first floor from anywhere, doors open and held', () => {
    const lift = start(), y = lift.hydraulics;
    go(lift, 1);
    lift.press('car2');
    lift.set('fire', 'on');
    until(lift, 'the first floor', (l) => l.near === 0 && opened(l) && still(l));
    lift.press('hall2'); lift.press('car2');
    lift.advance(20);
    check(opened(lift) && at(lift, 0), 'it left');
    lift.set('fire', 'reset');
    lift.advance(0.2);
    lift.set('fire', 'off');
    until(lift, 'the doors to shut', shut);
    go(lift, 1);
  });

  test('With the fire at the first floor, the recall is to the second', () => {
    const lift = start();
    lift.set('smoke1', true);
    until(lift, 'the second floor', (l) => l.near === 1 && opened(l) && still(l));
    lift.advance(15);
    check(opened(lift), 'the doors shut');
  });

  test('Phase II: the doors only move while a button is held, and calls wait for them', () => {
    const lift = start();
    lift.set('fire', 'on');
    until(lift, 'the recall', opened);
    lift.set('fire2', 'on');
    lift.advance(1);
    lift.press('car2');
    lift.advance(6);
    check(opened(lift) && lift.contacts['2C'], 'they shut by themselves');
    lift.hold('doorClose', true); lift.advance(0.6); lift.hold('doorClose', false);
    until(lift, 'reopening, the button let go too soon', opened, 8);
    lift.hold('doorClose', true);
    until(lift, 'shut', shut, 8);
    lift.hold('doorClose', false);
    until(lift, 'the second floor', (l) => l.near === 1 && at(l, 1) && still(l) && l.contacts.LV);
    lift.advance(4);
    check(shut(lift), 'they opened by themselves');
    lift.hold('doorOpen', true); lift.advance(0.7); lift.hold('doorOpen', false);
    until(lift, 'closing again, the button let go too soon', shut, 10);
    lift.hold('doorOpen', true);
    until(lift, 'open', opened, 8);
    lift.hold('doorOpen', false);
    lift.advance(8);
    check(opened(lift), 'they did not stay');
    lift.set('fire2', 'off');
    until(lift, 'the first floor again', (l) => l.near === 0 && opened(l) && still(l));
  });

  test('Independent service: no hall calls, and the doors stay until told', () => {
    const lift = start();
    lift.set('mode', 'independent');
    lift.press('hall2');
    lift.advance(4);
    check(at(lift, 0) && !lift.contacts['2D'], 'it answered a hall call');
    lift.press('car2');
    until(lift, 'the second floor', (l) => l.near === 1 && opened(l));
    lift.advance(12);
    check(opened(lift), 'the doors shut');
    lift.hold('doorClose', true);
    until(lift, 'shut', shut, 8);
    lift.hold('doorClose', false);
    lift.advance(2);
    check(shut(lift), 'they reopened');
  });

  test('On inspection it runs only while a button is held, and stops at the limits', () => {
    const lift = start(), y = lift.hydraulics;
    lift.set('mode', 'inspection');
    lift.press('car2');
    lift.advance(3);
    check(y.h < 0.01, 'it answered a call');
    lift.hold('up', true); lift.advance(5); lift.hold('up', false);
    lift.advance(1.5);
    const h = y.h;
    check(h > 0.3 && still(lift), 'no way up, or no stop');
    lift.advance(3);
    check(y.h === h || Math.abs(y.h - h) < 1e-3, 'it leveled');
    lift.hold('up', true); lift.advance(40); lift.hold('up', false);
    check(y.h < Rise + Lift.Marks.FinalLimit && !lift.contacts.US, `ran on to ${inches(y.h - Rise)}`);
    lift.advance(1);
    lift.hold('down', true); lift.advance(60); lift.hold('down', false);
    check(y.h > -4 * Inch && y.h < 0, `down to ${inches(y.h)}`);
    lift.set('mode', 'auto');
    until(lift, 'level again', (l) => at(l, 0) && still(l));
  });

  for (const floor of [1, 0])
    test(`Hoistway access at the ${floor ? 'top' : 'bottom'} landing: the car moves with the doors open, and only so far`, () => {
      const lift = start(), y = lift.hydraulics;
      go(lift, floor);
      lift.set('mode', `access${floor + 1}`);
      lift.press('doorOpen');
      lift.advance(3);
      check(lift.at(floor).hatch[0] > 0.4, 'the door is not open');
      lift.hold(floor ? 'down' : 'up', true);
      lift.advance(20);
      lift.hold(floor ? 'down' : 'up', false);
      lift.advance(1);
      const gone = Math.abs(y.h - Lift.Floors[floor]);
      check(gone > 1.7 && gone < 2.7, `went ${gone.toFixed(2)} m`);
      check(lift.at(floor).hatch[0] > 0.4, 'the door shut');
      lift.hold(floor ? 'up' : 'down', true);
      until(lift, 'back', (l) => (floor ? y.h > Rise - 0.03 : y.h < 0.03), 60);
      lift.hold(floor ? 'up' : 'down', false);
      lift.advance(1);
      lift.set('mode', 'auto');
      until(lift, 'level, shut and locked', (l) => at(l, floor) && shut(l) && still(l));
      go(lift, 1 - floor);
      return `${gone.toFixed(2)} m`;
    });

  test('With the power gone, the battery lowers it and lets everyone out', () => {
    const lift = start({ load: 900 }), y = lift.hydraulics;
    lift.press('car2');
    until(lift, 'the middle', () => y.h > Rise / 2);
    lift.set('power', false);
    lift.advance(2);
    check(Math.abs(y.v) < 1e-3 && y.h > Rise / 2, 'the check valve did not hold it');
    until(lift, 'the first floor', (l) => l.near === 0 && opened(l));
    check(at(lift, 0), 'not level');
    until(lift, 'shut, and the battery off', (l) => !l.contacts.BL, 30);
    lift.advance(10);
    check(!lift.contacts.BL, 'it came on again');
    lift.set('power', true);
    lift.advance(2);
    go(lift, 1);
  });

  test('Without the battery, the manual lowering valve brings it down slowly', () => {
    const lift = start(), y = lift.hydraulics;
    go(lift, 1); rest(lift);
    lift.set('battery', false); lift.set('power', false);
    lift.advance(10);
    check(at(lift, 1, 0.6) && y.v === 0, 'it moved');
    lift.hold('manual', true);
    lift.advance(5);
    const v = -y.v;
    check(v > 5 * Fpm && v < 25 * Fpm, fpm(v));
    lift.hold('manual', false);
    lift.advance(1);
    check(y.v === 0, 'it did not stop');
    return fpm(v);
  });

  test('A check valve that will not seat lets it down whenever the pump stops, and it levels up again', () => {
    const lift = start({ load: 1000 });
    go(lift, 1);
    lift.configure({ check: true });
    lift.hold('doorOpen', true);
    lift.advance(40);
    check(lift.relevels >= 2, `${lift.relevels} times`);
    return `${lift.relevels} times in 40 s`;
  });

  test('Loose belts slip: the motor runs away from the pump, and the car is slow or stalls', () => {
    const good = start({ load: 2500 }), bad = start({ load: 2500, belts: true });
    for (const l of [good, bad]) { l.press('car2'); l.advance(8); }
    const y = bad.hydraulics;
    check(y.slipping && y.shaft < 0.9 * y.motor * H.Belting, 'they hold');
    check(y.h < 0.7 * good.hydraulics.h, 'it is as quick');
  });

  test('With a solenoid’s coil open, the car does without: no U is slow, no US goes nowhere, no DL stays up', () => {
    const coils = (k) => ({ U: false, US: false, D: false, DL: false, [k]: true });
    const u = start({ coils: coils('U') });
    u.press('car2'); u.advance(12);
    check(u.hydraulics.h > 0.1 && u.hydraulics.v < 16 * Fpm, `without U: ${fpm(u.hydraulics.v)}`);
    const us = start({ coils: coils('US') });
    us.press('car2'); us.advance(12);
    check(us.hydraulics.h < 0.01, 'without US it rose');
    const dl = start();
    go(dl, 1); rest(dl);
    dl.configure({ coils: coils('DL') });
    dl.press('car1'); dl.advance(8);
    check(dl.hydraulics.h > Rise - 0.1, 'without DL it came down');
  });

  test('A relay blocked by hand does as it is blocked', () => {
    const lift = start();
    lift.controller.force('P', 'out');
    lift.press('car2');
    lift.advance(5);
    check(!lift.contacts.M && lift.hydraulics.h < 0.01, 'it ran');
    lift.controller.force('P', '');
    until(lift, 'the second floor', (l) => l.near === 1 && opened(l));
  });

  test('Every gallon is somewhere: the tank, the cylinder, the pit can or the ground', () => {
    const lift = start({ load: 1500, packing: 0.3, ground: 0.2, seat: 0.3 }), y = lift.hydraulics;
    const all = () => y.inTank + y.inCan + y.lost + y.cylinderOil + (y.jack * y.cylinderOil + y.line * 0.0429) / 1.35e9;
    const before = all();
    for (const call of ['car2', 'car1']) { lift.press(call); lift.advance(30); }
    check(lift.last.way < 0 && at(lift, 0, 1), 'no round trip');
    const strayed = Math.abs(all() - before) / H.Gallon;
    check(strayed < 0.05, `${strayed} gal astray`);
    return `${strayed.toFixed(4)} gal astray after a round trip`;
  });

  test('Left alone it comes to rest, and stops running', () => {
    const lift = start();
    go(lift, 1);
    for (let k = 0; k < 3000 && lift.running; ++k) lift.frame(0.02);
    check(!lift.running && shut(lift), `still running: ${lift.status[0]}`);
    lift.press('car1');
    check(lift.running, 'a call did not wake it');
  });

  test('Left alone it comes to rest, and takes up what is changed then', () => {
    const lift = new Lift();
    let frames = 0;
    while (lift.running && ++frames < 600) lift.frame(1 / 60);
    check(!lift.running, 'it never rests');
    lift.configure({ load: 1000 });
    lift.frame(0);
    for (let k = 0; k < 10; ++k) lift.frame(1 / 60);
    check(Math.abs(lift.boarding - 1000) < 1, 'the load waiting at the doors is not noticed');
    return `after ${(frames / 60).toFixed(1)} s`;
  });

  test('A button lights while it is in, and a call’s until it is answered', () => {
    const lift = new Lift(), { controller } = lift;
    check(['car1', 'car2', 'hall1', 'hall2', 'doorOpen', 'doorClose'].every((b) => !lift.lit(b)), 'one is lit to begin with');
    lift.press('car2');
    check(lift.lit('car2') && !lift.lit('hall2') && !lift.lit('car1'), 'not the one pressed');
    let on = 0;
    for (let k = 0; k < 400 && lift.lit('car2'); ++k) { lift.advance(0.1); on += 0.1; }
    check(lift.near === 1 && lift.contacts.DO && !lift.lit('car2'), `out after ${on.toFixed(1)} s, not as the doors open at the second floor`);
    // Pressed where the car already stands, only while it is in.
    lift.advance(15);
    lift.press('hall2');
    check(lift.lit('hall2'), 'dark at the car’s own floor');
    lift.advance(2);
    check(!lift.lit('hall2'), 'still lit with the call answered');
    lift.hold('doorOpen', true);
    lift.advance(3);
    check(lift.lit('doorOpen'), 'dark with a finger on it');
    lift.hold('doorOpen', false);
    check(!lift.lit('doorOpen'), 'lit with nobody on it');
    lift.set('battery', false);
    lift.set('power', false);
    lift.advance(0.5);
    lift.press('car1');
    check(!controller.live && !lift.lit('car1'), 'lit without power');
    return `the car call lit for ${on.toFixed(1)} s`;
  });

  // Everything that can be wrong, each brought to where it does its harm.
  const Wrongs = {
    'pipe burst': (l) => { l.press('car2'); l.advance(8); l.configure({ burst: true }); l.advance(6); },
    'pipe burst, down on the buffers': (l) => { l.configure({ burst: true, rupture: false }); l.advance(20); check(l.hydraulics.buffer > 0, 'it is not on the buffers'); },
    'belts loose': (l) => { l.configure({ belts: true }); l.press('car2'); l.advance(4); },
    'check valve held open': (l) => { l.configure({ check: true }); l.advance(5); },
    'US coil open': (l) => { l.configure({ coils: { ...l.hydraulics.settings.coils, US: true } }); l.press('car2'); l.advance(10); },
    'locked out on low oil': (l) => { l.configure({ coils: { ...l.hydraulics.settings.coils, U: true, US: true } }); l.press('car2'); until(l, 'the lockout', () => l.contacts.LO, 60); },
    'packing leaking': (l) => { l.configure({ packing: 1 }); l.advance(20); },
    'cylinder leaking': (l) => { l.configure({ ground: 1 }); l.advance(20); },
    'down valve leaking': (l) => { l.configure({ seat: 1 }); l.advance(10); },
    'motor overload tripped': (l) => { l.press('car2'); l.advance(4); l.hydraulics.heat = 1.7; l.advance(1); },
    'grit in the sills': (l) => { for (const m of [l.car, l.far]) m.configure({ ...m.settings, debris: true, stickyLock: true }); l.press('hall1'); l.advance(3); },
    'P relay blocked out': (l) => { l.controller.force('P', 'out'); l.press('car2'); l.advance(4); },
  };
  test('Clearing the faults puts right whatever is wrong, with the car where it is', () => {
    for (const [name, spoil] of Object.entries(Wrongs)) {
      const lift = start({ load: 800 }), y = lift.hydraulics;
      lift.turn('UA', 4);
      lift.setTemperature(41);
      check(lift.faults.length === 0, `wrong to begin with: ${lift.faults}`);
      const oil = y.inTank + y.inCan + y.lost;
      spoil(lift);
      check(lift.faults.includes(name.split(',')[0]), `${name}: not among ${lift.faults.join(', ') || 'none'}`);
      const h = y.h, load = y.load, warm = y.temperature, kept = y.inTank + y.inCan + y.lost;
      lift.clearFaults();
      check(y.h === h && y.load === load && y.temperature === warm && y.turns.UA === 4 && y.settings.load === 800 * Pound, `${name}: more was changed than the fault`);
      check(Math.abs(y.inTank - kept) < 1e-9 && y.inTank > 0.5 * oil, `${name}: the oil is not back`);
      lift.advance(0.6);
      check(lift.faults.length === 0, `${name}: still ${lift.faults.join(', ')}`);
      go(lift, 1);
      check(at(lift, 1), `${name}: it stopped at ${inches(y.h - Rise)}`);
      rest(lift);
      go(lift, 0);
      check(at(lift, 0) && lift.faults.length === 0, `${name}: down again, ${inches(y.h)}, ${lift.faults.join(', ')}`);
    }
    return `${Object.keys(Wrongs).length} of them`;
  });

  test('Clearing the faults leaves the switches and the way it is run as they are', () => {
    const lift = start();
    for (const [name, value] of [['mode', 'inspection'], ['topStop', true], ['battery', false], ['fire', 'on']]) lift.set(name, value);
    lift.configure({ shutoff: false, rupture: false, belts: true });
    lift.clearFaults();
    const { settings: s, hydraulics: y } = lift;
    check(s.mode === 'inspection' && s.topStop && !s.battery && s.fire === 'on' && !y.settings.shutoff && !y.settings.rupture, 'one was put back');
    check(!y.settings.belts && lift.faults.length === 0, 'the belts are still loose');
  });
};
