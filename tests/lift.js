'use strict';

// The elevator put through its paces: the pump and valve against their
// makers' figures, ordinary trips, and everything that can go wrong.
const LiftTests = ({ test, check }) => {
  const H = Hydraulics, { Inch, Fpm, Psi, Gpm, Pound, Pitch } = H, Floors = H.heights(3), Rise = Floors[2];
  const inches = (v) => `${(v / Inch).toFixed(2)} in.`, fpm = (v) => `${(v / Fpm).toFixed(0)} fpm`, psi = (v) => `${(v / Psi).toFixed(0)} psi`;
  const kinds = ['center', 'single', 'two'];

  const start = ({ load = 0, kind = 'center', size = 'standard', ...settings } = {}) => {
    const lift = new Lift(kind, 3, size);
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
  const at = (l, floor, slack = 0.5) => Math.abs(l.hydraulics.h - Floors[floor]) < slack * Inch;
  // To a floor, by a call from the car or at the landing, and its doors open
  // there.
  const go = (lift, floor, how = 'car') => {
    lift.press(how === 'hall' ? ['hall1U', 'hall2U', 'hall3D'][floor] : `car${floor + 1}`);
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
      for (const [floor, up] of [[1, true], [2, true], [0, false], [2, true], [1, false], [0, false]]) {
        const t = go(lift, floor);
        check(t.way === (up ? 1 : -1) && t.top > (up ? 98 : 78) * Fpm && t.top < 125 * Fpm, `top speed ${fpm(t.top)}`);
        check(t.levelAt > 2 * Inch && t.levelAt < 14 * Inch, `leveling from ${inches(t.levelAt)}`);
        check(t.levelSpeed > 6 * Fpm && t.levelSpeed < 14 * Fpm, `leveling at ${fpm(t.levelSpeed)}`);
        check(Math.abs(t.stop) < 0.25 * Inch, `stopped ${inches(t.stop)} off`);
        check(lift.relevels === 0, 'releveled');
        notes.push(`${up ? 'up' : 'down'} to ${floor + 1} ${t.time.toFixed(1)} s, ${fpm(t.top)}, stop ${inches(t.stop)}`);
        rest(lift);
      }
      return notes.join('; ');
    });

  for (const load of [0, 2500])
    test(`The 60 hp motor takes ${load ? 'a full car' : 'an empty car'} up at close to 200 fpm and down no faster than the other, and it stops level`, () => {
      const lift = start({ load, size: 'large' }), small = start({ load }), y = lift.hydraulics, notes = [];
      for (const floor of [1, 2, 0]) {
        const t = go(lift, floor), other = go(small, floor);
        if (floor) check(t.top > 190 * Fpm && t.top < 203 * Fpm, `up at ${fpm(t.top)}`);
        else check(Math.abs(t.top - other.top) < 2 * Fpm, `down at ${fpm(t.top)}, not ${fpm(other.top)}`);
        check(t.levelAt > 2 * Inch && t.levelAt < 20 * Inch && t.levelSpeed > 6 * Fpm && t.levelSpeed < 14 * Fpm, `leveling from ${inches(t.levelAt)} at ${fpm(t.levelSpeed)}`);
        check(Math.abs(t.stop) < 0.25 * Inch && !lift.relevels, `stopped ${inches(t.stop)} off`);
        check(t.pressure < y.relief, `${psi(t.pressure)}, and the relief at ${psi(y.relief)}`);
        notes.push(`to ${floor + 1} ${fpm(t.top)} in ${t.time.toFixed(1)} s, the other ${other.time.toFixed(1)} s`);
        rest(lift); rest(small);
      }
      check(!lift.faults.length && y.heat < 0.8, `the motor is at ${y.heat.toFixed(2)} of its overload`);
      return notes.join('; ');
    });

  test('Run by hand, the 60 hp motor takes the car up only at leveling speed, and calls find it in step after', () => {
    const lift = start({ size: 'large' }), y = lift.hydraulics;
    lift.set('mode', 'inspection');
    lift.hold('up', true);
    let most = 0;
    until(lift, 'it to be off the floor', () => { most = Math.max(most, y.v); return y.h > 0.6; }, 40);
    check(most < 20 * Fpm, `up at ${fpm(most)}`);
    lift.hold('up', false);
    lift.advance(2);
    lift.set('mode', 'auto');
    go(lift, 1);
    check(at(lift, 1) && !lift.faults.length, 'it did not answer');
    return fpm(most);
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

  for (const size of Object.keys(H.Units)) test(`With the ${H.Units[size].hp} hp motor, the relief opens at its setting, against a shut valve, and all the pump gives goes over it within 150% of working pressure`, () => {
    // That is what the gauge says as a full car runs up, once it is on speed.
    const full = start({ load: 2500, size });
    full.press('car3');
    until(full, 'full speed', (l) => l.h > 0.45 * Rise);
    const working = full.hydraulics.line;
    until(full, 'the third floor', (l) => { check(!l.hydraulics.reliefFlow, `it opened at ${psi(l.hydraulics.pump)}`); return l.near === 2 && opened(l); });
    const lift = start({ load: 2500, size, shutoff: false }), y = lift.hydraulics;
    lift.press('car2');
    let most = 0;
    for (let k = 0; k < 600; ++k) { lift.advance(0.01); most = Math.max(most, y.pump); }
    check(y.h < 0.01 && y.reliefFlow > 0, 'the car moved, or the relief stayed shut');
    check(most > y.relief && most < 1.2 * y.relief, `${psi(most)} for ${psi(y.relief)}`);
    check(most < 1.5 * working, `${psi(most)} is over 150% of ${psi(working)}`);
    return `working ${psi(working)}, relief ${psi(most)}, ${((100 * most) / working).toFixed(0)}%`;
  });

  test('Sinking with its doors open, it levels up again, and stays within an inch', () => {
    const lift = start({ load: 1200 });
    go(lift, 2);
    lift.hydraulics.configure({ packing: 1, seat: 1 });
    lift.press('hall3D');
    let low = 0;
    for (let k = 0; k < 400; ++k) { lift.hold('doorOpen', true); lift.advance(0.25); low = Math.min(low, lift.hydraulics.h - Rise); }
    check(lift.relevels > 0, 'never releveled');
    check(low > -1 * Inch, `sank ${inches(low)}`);
    check(opened(lift), 'the doors shut');
    return `${lift.relevels} times in 100 s, never below ${inches(low)}`;
  });

  test('Boarded and unloaded with its doors open, it stays in its zone', () => {
    const lift = start(), y = lift.hydraulics;
    go(lift, 2);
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
    lift.press('car3');
    until(lift, 'the low oil timer', (l) => l.contacts.LO);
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

  test('Low on oil the pump draws air, and the car bounces on what comes through', () => {
    const run = (tank) => {
      const lift = start({ tank, load: 1000 }), y = lift.hydraulics, seen = { hard: 0, back: 0, air: 0 };
      let way = 1;
      lift.press('car2');
      until(lift, 'the second floor, or the low oil timer', (l) => {
        if (y.v > 0.02) way = 1;
        if (y.v < -0.02 && way > 0) { way = -1; ++seen.back; }
        seen.hard = Math.max(seen.hard, Math.abs(y.a));
        seen.air = Math.max(seen.air, y.airy);
        return l.contacts.LO || (l.near === 1 && opened(l));
      });
      return { lift, ...seen };
    };
    const full = run(1), low = run(0.35), again = run(0.35);
    check(full.back === 0 && full.air === 0 && full.hard < 2, `full: back ${full.back} times, ${full.hard} m/s²`);
    check(low.back > 8 && low.hard > 5 && low.hard < 20 && low.air > 0.02, `low: back ${low.back} times, ${low.hard} m/s², ${low.air} air`);
    check(low.back === again.back && low.hard === again.hard, 'not the same twice');
    const { lift } = low;
    check(lift.faults.includes('air in the jack'), lift.faults.join(', '));
    // Filled up and bled, it is as smooth as ever.
    lift.configure({ tank: 1 });
    lift.clearFaults();
    lift.advance(0.5);
    go(lift, 0);
    rest(lift);
    let hard = 0;
    lift.press('car2');
    until(lift, 'the second floor', (l) => { hard = Math.max(hard, Math.abs(lift.hydraulics.a)); return l.near === 1 && opened(l); });
    check(hard < 2 && lift.hydraulics.air === 0 && !lift.faults.length, `${hard} m/s², ${lift.faults.join(', ')}`);
    return `threw it back ${low.back} times, at up to ${(low.hard / 9.80665).toFixed(1)} g`;
  });

  test('Air left in the jack comes back out with the oil as it runs', () => {
    const lift = start(), y = lift.hydraulics;
    y.air = 0.01;
    const before = y.airy;
    for (const floor of [2, 0, 2, 0]) { go(lift, floor); rest(lift); }
    check(y.airy < 0.4 * before, `${y.airy} of ${before}`);
  });

  test('With advance opening the doors start in the door zone, and only as it comes in', () => {
    const times = [false, true].map((advance) => {
      const lift = start();
      lift.set('advance', advance);
      const late = [2, 1, 0].map((floor) => {
        let zone = 0, moved = 0;
        lift.press(`car${floor + 1}`);
        until(lift, `floor ${floor + 1}`, (l) => {
          if (l.contacts.DO) check(l.contacts.DZ && Math.abs(l.v) < 30 * H.Fpm, `told to open at ${l.v} m/s`);
          if (l.near === floor && l.contacts.DZ && !zone) zone = lift.hydraulics.time;
          if (l.near === floor && zone && !moved && l.car.car[0] > 0.01) moved = lift.hydraulics.time;
          return l.near === floor && opened(l);
        });
        rest(lift);
        check(at(lift, floor), `${inches(lift.h - Floors[floor])} off`);
        return moved - zone;
      });
      lift.press('car2');
      until(lift, 'it to start', (l) => l.v > 0.02);
      lift.press('car1');
      until(lift, 'it to be on its way', (l) => l.h > 0.5);
      check(!lift.contacts.DO, 'they opened as it left');
      return Math.max(...late);
    });
    check(times[1] < times[0] - 0.6, times.join(', '));
    return `${times.map((t) => t.toFixed(2)).join(' s, and ')} s with it`;
  });

  test('With the pipe burst, the rupture valve holds the car; without one, the buffers catch it', () => {
    const fall = (rupture) => {
      const lift = start({ load: 2500, rupture }), y = lift.hydraulics;
      go(lift, 2); rest(lift);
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
    lift.press('car3');
    until(lift, 'the middle', (l) => y.h > Pitch / 2);
    lift.set('pitStop', true);
    lift.advance(3);
    check(still(lift) && y.h < Pitch - 0.5, 'did not stop');
    lift.set('pitStop', false);
    until(lift, 'the third floor', (l) => { check(l.near === 2 || !l.contacts.DO, 'it stopped on the way'); return l.near === 2 && opened(l); });
    check(at(lift, 2), 'not level');
  });

  // What the doors open at, and which way it will go on from there.
  const stops = (lift, most = 200) => {
    const seen = [], from = lift.hydraulics.time;
    for (let was = opened(lift); !lift.atRest; was = opened(lift)) {
      check(lift.hydraulics.time - from < most, `still at it after ${most} s: ${lift.status[0]}`);
      lift.advance(0.05);
      if (opened(lift) && !was) {
        check(at(lift, lift.near), `opened ${inches(lift.h - Floors[lift.near])} off`);
        seen.push(`${lift.near + 1}${lift.goingUp ? '▲' : lift.goingDown ? '▼' : ''}`);
      }
    }
    return seen.join(' ');
  };
  test('Calls are answered in order, those up on the way up and those down on the way back', () => {
    for (const [from, calls, order] of [
      [0, ['car3', 'hall2D', 'hall2U'], '2▲ 3▼ 2▼'], [0, ['hall3D', 'hall2D'], '3▼ 2▼'], [0, ['hall2D'], '2▼'], [0, ['hall2U', 'hall2D'], '2▲ 2▼'],
      [2, ['car1', 'hall2U', 'hall2D'], '2▼ 1▲ 2▲'], [2, ['hall2D', 'hall2U'], '2▼ 2▲'], [2, ['hall2U', 'hall1U'], '1▲ 2▲'], [1, ['hall1U', 'hall3D'], '3▼ 1▲'], [1, ['car1', 'car3'], '3▼ 1'],
    ]) {
      const lift = start();
      if (from) { go(lift, from); stops(lift); }
      for (const call of calls) lift.press(call);
      const seen = stops(lift);
      check(seen === order, `${calls.join(', ')} from ${from + 1}: ${seen}, not ${order}`);
      check(!Object.keys(lift.callRelays).some((name) => lift.lit(name)), 'a call is left over');
    }
  });

  test('Whatever is pressed and whenever, every call is answered, and the car stops level each time', () => {
    let seed = 11, most = 0, answered = 0;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const lift = start({ load: 900 }), names = Object.keys(lift.callRelays), since = {};
    // Four minutes of calls, and two to answer the last of them.
    for (let k = 0; k < 7200; ++k) {
      if (k < 4800 && random() < 0.006) lift.press(names[Math.floor(random() * names.length)]);
      lift.advance(0.05);
      if (lift.contacts.DO) check(at(lift, lift.near, 1), `doors told to open ${inches(lift.h - Floors[lift.near])} off`);
      for (const name of names) {
        if (lift.lit(name)) since[name] ??= k;
        else if (since[name] !== undefined) { most = Math.max(most, (k - since[name]) / 20); ++answered; delete since[name]; }
      }
    }
    check(!Object.keys(since).length && most < 100 && !lift.contacts.LO, `${Object.keys(since).join(', ') || 'none'} waiting, at most ${most} s`);
    return `${answered} calls in 4 minutes, none waiting over ${most.toFixed(0)} s`;
  });

  test('A call for a floor it is already leaving is answered on the way back', () => {
    for (const past of [0.3, 0.5, 1.5]) {
      const lift = start();
      lift.press('car3');
      until(lift, 'it to pass the second floor', (l) => l.h > Pitch + past);
      lift.press('car2');
      const seen = stops(lift);
      check(seen === '3▼ 2', `${past} m past: ${seen}`);
    }
  });

  test('The floor indicator changes at each floor’s switch, not halfway, and shows what the relays have', () => {
    const shown = (l) => [0, 1, 2].filter((i) => l.indicated(i)).map((i) => i + 1).join(), notes = [];
    const lift = start();
    go(lift, 0);
    for (const [call, way] of [['car3', 1], ['car1', -1]]) {
      lift.press(call);
      let was = shown(lift);
      until(lift, 'the other end', (l) => {
        const now = shown(l);
        if (now.length === 1 && now !== was) {
          const off = way * (Floors[now - 1] - l.h), from = way > 0 ? l.marks.UpSlowdown : l.marks.DownSlowdown;
          check(off <= from + 0.01 && off > from - 2 * Inch, `it went to ${now} ${inches(off)} out`);
          notes.push(`${was} to ${now} ${inches(off)} out`);
          was = now;
        }
        return l.near === (way > 0 ? 2 : 0) && opened(l);
      });
    }
    check(notes.length === 4, notes.join('; '));
    // With the second floor's relay blocked out, it goes by it unseen.
    rest(lift);
    lift.controller.force('2F', 'out');
    lift.press('car3');
    until(lift, 'it to pass the second floor', (l) => { check(shown(l) === '1', `it shows ${shown(l) || 'nothing'}`); return l.h > Pitch + 0.5; });
    return notes.join('; ');
  });

  // One of a landing's roller switches never made.
  const dead = (lift, which, floor) => { const { switches } = lift; lift.switches = (dt) => { const i = switches.call(lift, dt); i[which][floor] = false; return i; }; };

  test('A landing’s two switches say which floor it is, and which side of it the car is on', () => {
    for (const size of Object.keys(H.Units)) {
      const lift = start({ size }), { marks } = lift;
      for (let h = -0.05; h < Rise + 0.05; h += 0.01) {
        lift.hydraulics.h = h;
        const { lower, upper } = lift.switches(0), on = [0, 1, 2].filter((k) => lower[k] || upper[k]), off = h - Floors[lift.nearest(h)];
        check(on.length < 2 && (!on.length || on[0] === lift.nearest(h)), `at ${inches(h)}: ${on.map((k) => k + 1)}`);
        if (Math.abs(off) < 2 * Inch) check(lower[on[0]] && upper[on[0]], `not both at floor ${on[0] + 1}`);
        if (on.length && !upper[on[0]]) check(off < 0, 'the lower one alone, above the floor');
        if (on.length && !lower[on[0]]) check(off > 0 && off < marks.DownSlowdown + 1e-9, 'the upper one alone, below the floor');
        if (off > marks.LevelReach && off < marks.DownSlowdown - 1e-9) check(!lower[on[0]] && upper[on[0]], `${inches(off)} above floor ${on[0] + 1} it isn’t the upper one alone`);
      }
    }
  });

  for (const size of Object.keys(H.Units)) test(`With the ${H.Units[size].hp} hp motor and any one of the landings’ switches dead, every call is answered all the same`, () => {
    for (const which of ['lower', 'upper']) for (const floor of [0, 1, 2]) {
      const lift = start({ size });
      dead(lift, which, floor);
      // Up to it and down to it.
      for (const [call, to] of [[['car2', 1], ['car1', 0]], [['hall2U', 1], ['car3', 2], ['hall2D', 1]], [['hall3D', 2], ['hall1U', 0]]][floor]) {
        lift.press(call);
        until(lift, `${call} with ${which} ${floor + 1} dead`, (l) => l.near === to && opened(l) && !l.lit(call));
        until(lift, 'it to settle', still);
        check(at(lift, to), `it stopped ${inches(lift.h - Floors[to])} off`);
      }
    }
  });

  // Where the full-speed valve closes on the way to a floor, in from it.
  const slowing = (lift, floor) => {
    const way = Math.sign(Floors[floor] - lift.h), fast = way > 0 ? 'U' : 'D';
    let on = false, at = null;
    lift.press(`car${floor + 1}`);
    until(lift, `floor ${floor + 1}`, (l) => {
      if (l.contacts[fast]) on = true;
      else if (on && at === null) at = way * (Floors[floor] - l.h);
      return l.near === floor && opened(l);
    });
    return at;
  };

  for (const size of Object.keys(H.Units)) test(`With the ${H.Units[size].hp} hp motor, it slows at the slowdown switch of the floor it stops at, and not at one it goes by`, () => {
    const lift = start({ size }), { marks } = lift, notes = [];
    go(lift, 0);
    rest(lift);
    for (const [floor, from] of [[1, marks.UpSlowdown], [2, marks.UpSlowdown], [1, marks.DownSlowdown], [0, marks.DownSlowdown], [2, marks.UpSlowdown], [0, marks.DownSlowdown]]) {
      const at = slowing(lift, floor);
      check(at <= from && at > from - 2.5 * Inch, `it slowed ${inches(at)} from floor ${floor + 1}`);
      notes.push(inches(at));
      rest(lift);
    }
    return notes.join(', ');
  });

  for (const size of Object.keys(H.Units)) test(`With the ${H.Units[size].hp} hp motor, the terminal switches slow it at the top and bottom with the slowdown switches there dead`, () => {
    const lift = start({ size }), { marks } = lift, notes = [];
    go(lift, 0);
    rest(lift);
    dead(lift, 'lower', 2);
    dead(lift, 'upper', 0);
    for (const [floor, from] of [[2, marks.UpTerminal], [0, marks.DownTerminal]]) {
      const at = slowing(lift, floor);
      check(at <= from && at > from - 2 * Inch, `it slowed ${inches(at)} from floor ${floor + 1}`);
      check(lift.contacts.SAF && Math.abs(lift.h - Floors[floor]) < 0.5 * Inch, `it stopped ${inches(lift.h - Floors[floor])} off`);
      notes.push(inches(at));
      rest(lift);
    }
    return notes.join(', ');
  });

  test('A call at a floor it slides past is kept until it has come back and stopped there', () => {
    const lift = start();
    go(lift, 0);
    rest(lift);
    lift.turn('UT', 0.25);  // hardly slowing at all
    let past = 0;
    lift.press('car2');
    lift.advance(0.2);
    until(lift, 'the second floor', (l) => { past = Math.max(past, l.h - Pitch); check(l.contacts['2C'] || Math.abs(l.h - Pitch) < 3 * Inch, `the call went ${inches(l.h - Pitch)} off`); return l.near === 1 && opened(l); });
    check(past > 2 * Inch && Math.abs(lift.h - Pitch) < 0.5 * Inch, `it went ${inches(past)} past and stopped ${inches(lift.h - Pitch)} off`);
    return `${inches(past)} past`;
  });

  test('Left between floors, it goes down to the next one and waits there', () => {
    const lift = start(), y = lift.hydraulics;
    lift.set('mode', 'inspection');
    lift.hold('up', true);
    until(lift, 'it to be between the upper two', () => y.h > 1.5 * Pitch);
    lift.hold('up', false);
    lift.advance(1);
    lift.set('mode', 'auto');
    check(stops(lift) === '' && at(lift, 1) && shut(lift), `it is ${inches(y.h - Pitch)} from the second floor`);
    // The same with the relays all dropped out, not knowing where it is.
    lift.press('car3');
    until(lift, 'it to be between them again', () => y.h > 1.5 * Pitch);
    lift.set('battery', false); lift.set('power', false);
    lift.advance(3);
    check(still(lift) && y.h > 1.4 * Pitch, 'it did not stop there');
    lift.set('power', true);
    lift.advance(0.5);
    check(![0, 1, 2].some((i) => lift.indicated(i)), 'its indicator shows a floor');
    lift.press('car1');
    check(stops(lift) === '1' && at(lift, 0), 'it did not find its way');
  });

  test('It will not run with any hoistway door unlocked, and stops when one is', () => {
    const lift = start({ kind: 'center' }), y = lift.hydraulics;
    lift.press('car2');
    for (const floor of [2, 3]) {
      lift.hold(`key${floor}`, true); lift.hold(`pry${floor}`, true);
      lift.advance(1.5);
      if (floor === 2) lift.press('car2');
      check(lift.at(floor - 1).hatch[0] > 0.1, 'the door did not open');
      lift.advance(5);
      check(y.h < 0.01 && !lift.contacts.M, 'it ran');
      if (floor === 2) { lift.press('cancel'); lift.release(); until(lift, 'the closer to shut it', (l) => l.at(1).doorLock && l.at(1).hatchContact); lift.reset(); lift.advance(0.3); }
    }
    lift.press('car2');
    lift.release();
    until(lift, 'the second floor, once the closer has shut the door', (l) => l.near === 1 && opened(l));
    rest(lift);
    lift.press('car1');
    until(lift, 'the middle', () => y.h < Pitch / 2);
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
    go(lift, 2);
    check(lift.at(1).hatch[0] < 0.002 && lift.at(2).hatch[0] > 0.4, 'the third floor’s is not the one open');
    rest(lift);
    check([0, 1, 2].every((i) => lift.at(i).doorLock) && y.v === 0, 'not all locked');
  });

  for (const kind of kinds)
    test(`With ${Entrance[kind].name.toLowerCase()} doors, they work at every landing`, () => {
      const lift = start({ kind });
      for (const floor of [1, 2, 0, 1]) { go(lift, floor, floor ? 'hall' : 'car'); check(at(lift, floor), 'not level'); rest(lift); }
      check([0, 1, 2].every((i) => lift.at(i).doorLock), 'not locked');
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
    const lift = start();
    go(lift, 2);
    lift.press('car2');
    lift.set('fire', 'on');
    until(lift, 'the first floor', (l) => { check(l.near === 2 || !l.contacts.DO || l.near === 0, 'it opened on the way'); return l.near === 0 && opened(l) && still(l); });
    lift.press('hall2D'); lift.press('car2');
    lift.advance(20);
    check(opened(lift) && at(lift, 0), 'it left');
    lift.set('fire', 'reset');
    lift.advance(0.2);
    lift.set('fire', 'off');
    until(lift, 'the doors to shut', shut);
    go(lift, 1);
  });

  test('Recalled on its way up, it stops at the next floor, stays shut there, and comes down', () => {
    const lift = start(), y = lift.hydraulics;
    lift.press('car3');
    until(lift, 'it to be on its way', () => y.h > 1);
    lift.set('fire', 'on');
    let high = 0;
    until(lift, 'the first floor', (l) => { high = Math.max(high, y.h); check(l.near === 0 || !l.contacts.DO, 'it opened on the way'); return l.near === 0 && opened(l) && still(l) && y.h < 0.1; });
    check(Math.abs(high - Pitch) < 1 * Inch, `it turned back at ${inches(high)}`);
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
    lift.press('hall2D');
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
    check(y.h < Rise + lift.marks.FinalLimit && !lift.contacts.US, `ran on to ${inches(y.h - Rise)}`);
    lift.advance(1);
    lift.hold('down', true); lift.advance(60); lift.hold('down', false);
    check(y.h > -4 * Inch && y.h < 0, `down to ${inches(y.h)}`);
    lift.set('mode', 'auto');
    until(lift, 'level again', (l) => at(l, 0) && still(l));
  });

  for (const floor of [2, 0])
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
      const gone = Math.abs(y.h - Floors[floor]);
      check(gone > 1.7 && gone < 2.7, `went ${gone.toFixed(2)} m`);
      check(lift.at(floor).hatch[0] > 0.4, 'the door shut');
      lift.hold(floor ? 'up' : 'down', true);
      until(lift, 'back', (l) => (floor ? y.h > Rise - 0.03 : y.h < 0.03), 60);
      lift.hold(floor ? 'up' : 'down', false);
      lift.advance(1);
      lift.set('mode', 'auto');
      until(lift, 'level, shut and locked', (l) => at(l, floor) && shut(l) && still(l));
      go(lift, 1);
      return `${gone.toFixed(2)} m`;
    });

  test('With the power gone, the battery lowers it and lets everyone out', () => {
    const lift = start({ load: 900 }), y = lift.hydraulics;
    lift.press('car3');
    until(lift, 'it to be between the upper two', () => y.h > 1.5 * Pitch);
    lift.set('power', false);
    lift.advance(2);
    check(Math.abs(y.v) < 1e-3 && y.h > 1.5 * Pitch, 'the check valve did not hold it');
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
    check(dl.hydraulics.h > Pitch - 0.1, 'without DL it came down');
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
    for (const call of ['car3', 'car1']) { lift.press(call); lift.advance(40); }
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
    check([...Object.keys(lift.callRelays), 'doorOpen', 'doorClose'].every((b) => !lift.lit(b)), 'one is lit to begin with');
    lift.press('car2');
    check(lift.lit('car2') && !lift.lit('hall2D') && !lift.lit('hall2U') && !lift.lit('car1'), 'not the one pressed');
    let on = 0;
    for (let k = 0; k < 400 && lift.lit('car2'); ++k) { lift.advance(0.1); on += 0.1; }
    check(lift.near === 1 && lift.contacts.DO && !lift.lit('car2'), `out after ${on.toFixed(1)} s, not as the doors open at the second floor`);
    // Pressed where the car already stands, only while it is in.
    lift.advance(15);
    lift.press('hall2D');
    check(lift.lit('hall2D'), 'dark at the car’s own floor');
    lift.advance(2);
    check(!lift.lit('hall2D'), 'still lit with the call answered');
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
    'grit in the sills': (l) => { for (const m of [l.car, ...l.landings]) m.configure({ ...m.settings, debris: true, stickyLock: true }); l.press('hall1U'); l.advance(3); },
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
      check(at(lift, 1), `${name}: it stopped at ${inches(y.h - Pitch)}`);
      rest(lift);
      go(lift, 0);
      check(at(lift, 0) && lift.faults.length === 0, `${name}: down again, ${inches(y.h)}, ${lift.faults.join(', ')}`);
    }
    return `${Object.keys(Wrongs).length} of them`;
  });

  for (const size of Object.keys(H.Units)) test(`Run past its final limit with the ${H.Units[size].hp} hp motor, clearing the faults puts it back at the top floor`, () => {
    const lift = start({ size }), y = lift.hydraulics;
    lift.turn('UT', 0);
    const oil = y.inTank + H.Area * y.h;
    lift.press('car3');
    until(lift, 'it to run past', (l) => l.faults.includes('past the final limit'));
    lift.advance(4);
    check(!lift.contacts.SAF && y.h > Rise + 4 * Inch, `at ${inches(y.h - Rise)}`);
    lift.turn('UT', H.Adjusters.UT.turns);
    lift.clearFaults();
    check(at(lift, 2, 0.01) && y.v === 0 && lift.faults.length === 0, `${inches(y.h - Rise)}, ${lift.faults}`);
    check(Math.abs(y.inTank + H.Area * y.h - oil) < 0.02 * oil, 'the oil is not back');
    lift.advance(1);
    check(at(lift, 2), `it moved to ${inches(y.h - Rise)}`);
    for (const floor of [0, 2, 1]) go(lift, floor);
    check(at(lift, 1) && lift.faults.length === 0, 'it does not run again');
  });

  test('A relay held in by hand that keeps itself in drops out as the faults are cleared', () => {
    for (const name of ['FS', 'LO']) {
      const lift = start();
      lift.controller.force(name, 'in');
      lift.advance(3);
      lift.controller.force(name, '');
      lift.advance(1);
      check(lift.contacts[name], `${name} does not keep itself in`);
      lift.controller.force(name, 'in');
      lift.advance(1);
      lift.clearFaults();
      lift.advance(0.5);
      check(!lift.contacts[name], `${name} is still in`);
      go(lift, 2);
    }
    // One that is fed is in again at once, and a key that is turned stays so.
    const lift = start();
    lift.set('fire', 'on');
    for (const name of ['SAF', 'FS']) lift.controller.force(name, 'in');
    lift.advance(1);
    lift.clearFaults();
    lift.advance(0.1);
    check(lift.contacts.SAF && lift.contacts.FS, 'one that is fed stayed out');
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
