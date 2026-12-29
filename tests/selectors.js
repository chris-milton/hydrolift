'use strict';

// The strip carriage, the pie plate and the screw drive selectors: what each does of
// its own, what is drawn of it, and that none can be left stuck. That the elevator
// runs with any of them, the traction and floor tests see to.
function SelectorTests({ test, check }) {
  const T = Traction, { Inch, Fpm, Pound } = T, { PI } = Math, eye = [3, 16, 4], inches = (v) => v / Inch;
  const near = (a, b, within, what) => check(Math.abs(a - b) <= within, `${what}: ${a.toFixed(4)}, not ${b.toFixed(4)}`);
  const made = (selector, floors = 8, load = 0, kind = 'center') => { const lift = new TractionLift(kind, floors, selector); lift.works.configure({ load: load * Pound }); lift.reset(); lift.advance(0.2); return lift; };
  // Until something is so, looking on at every step of the way.
  const until = (lift, what, so, most = 90, each = null) => {
    const from = lift.works.time;
    while (!so(lift)) {
      check(lift.works.time - from < most, `waited ${most} s for ${what}: ${lift.status[0]} at ${lift.h.toFixed(2)} m, in: ${lift.controller.relays.filter((r) => r.in).map((r) => r.name).join(' ')}`);
      if (each) for (let k = 0; k < 10; ++k) { lift.step(0.001); each(lift); } else lift.advance(0.02);
    }
  };
  const still = (l) => Math.abs(l.v) < 0.002 && !l.contacts.P, open = (floor) => (l) => l.near === floor && l.control.state === 'open' && still(l);
  const shut = (l) => l.sim.doorsProved && l.control.state === 'closed' && still(l);
  const go = (lift, floor, each) => { const from = lift.near; lift.press(`car${floor + 1}`); until(lift, `floor ${floor + 1} from ${from + 1}`, open(floor), 120, each); check(Math.abs(lift.h - lift.floors[floor]) < 0.45 * Inch, `${inches(lift.h - lift.floors[floor]).toFixed(2)} in off floor ${floor + 1}`); };
  const go2 = (lift, floor, each) => { go(lift, floor, each); until(lift, 'the doors to shut', shut); };

  // ---- The pie plate. ----

  for (const full of [100, 200, 300])
    test(`Pie plate, at ${full} fpm: nothing touches a plate until the ring comes down where it stops`, () => {
      const lift = made('pie', 6, full === 200 ? 2500 : 0), s = lift.selector;
      lift.adjust('full', full);
      let furthest = 0, passed = 0;
      for (const to of [5, 2, 3, 0, 1, 0]) {
        const from = lift.near;
        let was = -1, down = false;
        go2(lift, to, (l) => {
          const off = Math.abs(l.h - l.floors[to]), touching = s.fingers.filter((f) => f.touching);
          // The one it starts from it is lifted off before the car is away.
          if (Math.abs(l.h - l.floors[from]) < 0.5 * Inch) return;
          if (touching.length) {
            check(l.near === to, `${touching.map((f) => f.id)} on the plate of floor ${l.near + 1}, going to ${to + 1}`);
            if (!down) furthest = Math.max(furthest, off);
            down = true;
          }
          if (!down && l.contacts.RN && !l.contacts.RR) check(s.ring.up > 0.98 * PieSelector.Lift, `the ring has sunk to ${inches(s.ring.up)} in`);
          if (l.near !== was && l.near !== from && l.near !== to) ++passed;
          was = l.near;
        });
        check(down, `the ring never came down at floor ${to + 1}`);
      }
      check(furthest < 17.2 * Inch && furthest > 4 * Inch, `it came down ${inches(furthest).toFixed(1)} in off`);
      return `${passed} floors passed, down from ${inches(furthest).toFixed(1)} in out`;
    });

  test('Pie plate: each leveling finger lets go at its own distance from the floor', () => {
    const lift = made('pie', 5), s = lift.selector, floor = lift.floors[2];
    s.near = 2;
    const run = (way) => { const seen = {}; let was = null; for (let off = -16; off <= 16; off += 0.02) { s.x = floor + way * off * Inch; for (let k = 0; k < 3; ++k) s.advance(1e-3, false, ''); if (Math.abs(off) < 16) for (const { id, closed } of s.fingers) if (was && was[id] && !closed) seen[id] = way * off; was = Object.fromEntries(s.fingers.map((f) => [f.id, f.closed])); } return seen; };
    s.x = floor - 16 * Inch;
    for (let k = 0; k < 400; ++k) s.advance(1e-3, false, '');
    const up = run(1), down = run(-1);
    near(up.UL, -0.3, 0.12, 'UL'); near(up.UF, -3, 0.15, 'UF'); near(up.US, -9.5, 0.2, 'US');
    near(down.DL, 0.3, 0.12, 'DL'); near(down.DF, 3, 0.15, 'DF'); near(down.DS, 9.5, 0.2, 'DS');
  });

  test('Pie plate: no floor’s relay is in with another’s, and one always is', () => {
    const lift = made('pie');
    let none = 0;
    const one = (l) => { const n = l.floors.filter((_, k) => l.contacts[`${k + 1}F`]).length; none = n ? 0 : none + 1; check(n < 3 && none < 40, `${n} in at ${l.h.toFixed(2)} m`); check(l.floors.filter((_, k) => l.indicated(k)).length === n, 'the indicator shows other than the relays'); };
    for (const to of [7, 3, 4, 0]) go2(lift, to, one);
  });

  test('Pie plate: stopped between floors, or run there by hand, it goes down to the next and then answers', () => {
    for (const [load, how] of [[0, 'stop'], [2500, 'stop'], [0, 'power'], [1500, 'hand']]) {
      const lift = made('pie', 5, load);
      if (how === 'hand') { lift.set('mode', 'inspection'); lift.hold('up', true); lift.advance(9); lift.hold('up', false); lift.advance(1); lift.set('mode', 'auto'); }
      else {
        lift.press('car4');
        until(lift, 'it to be on its way', (l) => l.h > 1.55 * T.Pitch);
        const [name, off, on] = how === 'stop' ? ['carStop', true, false] : ['power', false, true];
        lift.set(name, off);
        if (how === 'stop') for (const { name: r } of lift.controller.rows.flat()) if (/^\dC$/.test(r)) lift.controller.force(r, 'out');
        lift.advance(4);
        for (const r of lift.controller.relays) r.forced = '';
        lift.set(name, on);
      }
      const from = lift.h;
      check(!lift.contacts.LZ, 'it is at a floor');
      until(lift, `it to level itself, ${how}`, (l) => l.contacts.LV && still(l) && !l.contacts.HR, 90, (l) => check(l.h < from + 6 * Inch || l.contacts.UP, 'it went up'));
      check(Math.abs(lift.h - lift.floors[lift.near]) < 0.45 * Inch, `${how}: ${lift.h} m`);
      for (const to of [2, 4, 0]) go2(lift, to);
    }
  });

  // ---- The strip carriage. ----

  const D = StripSelector, allowed = (l) => (l.selector.tapped(l.contacts, l.works.settings) * T.RatedSpeed) / Fpm;

  test('Strip carriage: a floor wanted is found at the same distance at any speed, and only that way', () => {
    let least = 9, most = 0;
    for (const full of [100, 200, 300]) {
      const lift = made('strip', 8, 900), s = lift.selector;
      lift.adjust('full', full);
      for (const to of [7, 2, 4, 3, 0]) {
        const way = Math.sign(to - lift.near), from = lift.near;
        let found = 0;
        go2(lift, to, (l) => {
          const n = l.floors.filter((_, k) => l.contacts[`${k + 1}F`]).length;
          check(n < 3, `${n} floor relays in at ${l.h.toFixed(2)} m`);
          near(s.x, l.h, 1e-9, 'its carriage');
          if (l.contacts.ST && !found) found = way * (l.floors[to] - l.h);
        });
        check(found, `never found floor ${to + 1} from ${from + 1}`);
        least = Math.min(least, found); most = Math.max(most, found);
      }
    }
    check(least > D.Find - D.Finding && most <= D.Find + D.Finding + 1e-6, `from ${inches(least).toFixed(1)} to ${inches(most).toFixed(1)} in. out`);
    return `${inches(least).toFixed(0)} to ${inches(most).toFixed(0)} in. out, from 100 to 300 fpm`;
  });

  test('Strip carriage: the field has whichever asks for less, the strip or the accelerating relays, so a slower car slows later', () => {
    const told = [];
    for (const full of [100, 200, 300]) {
      const lift = made('strip', 8, 1125);
      lift.adjust('full', full);
      for (const to of [7, 0]) {
        const way = Math.sign(to - lift.near);
        let began = 0, was = '', since = 0;
        go2(lift, to, (l) => {
          const { ST, RN, SL } = l.contacts, now = `${ST}${RN}${SL}${l.controller.notch}${allowed(l).toFixed(1)}`;
          since = now === was ? since + 1 : 0;
          was = now;
          if (SL && !began) began = way * (l.floors[to] - l.h);
          // The relay is a moment in going over, and does so for a few volts.
          if (ST && RN && since > 40) near(Math.abs(l.field) / Fpm, Math.max(l.works.adjusted.level, Math.min(l.asked, allowed(l))), 7.3, `the field at ${full} fpm, ${inches(way * (l.floors[to] - l.h)).toFixed(0)} in. out`);
        });
        near(inches(began), inches(D.starts(full * Fpm, 1)), 8, `where it begins to slow from ${full} fpm, inches`);
        if (way > 0) told.push(`${Math.round(inches(began))} in.`);
      }
    }
    return `${told.join(', ')} out, at 100, 200 and 300 fpm`;
  });

  test('Strip carriage: its strip goes by a step at a time, each with less, and never with volts enough between two for an arc', () => {
    const lift = made('strip', 8), s = lift.selector;
    lift.adjust('full', 300);
    let steps = 0;
    for (const to of [7, 2, 0]) {
      const way = Math.sign(to - lift.near);
      let was = -2;
      go2(lift, to, (l) => {
        if (!l.contacts.ST || !l.contacts.RN) return;
        const { floor, step: at } = s.under(way);
        check(floor === to, `it is on the strip to floor ${floor + 1}`);
        check(at === was || at === was + 1 || was === -2, `from step ${was} to ${at}`);
        steps += at !== was;
        was = at;
      });
      check(was === D.Steps - 1, `it got only to step ${was}`);
    }
    // A string of 60 ohms across 125 volts, tapped so that each step has its share
    // with the field's 60 ohms drawing on it: between two as they stand, and as a
    // wiper leaves the one with the field's current going on through the other.
    const Volts = 125, Ohms = 60, Field = 60, taps = Array.from({ length: D.Steps }, (_, k) => {
      let low = 0, high = 1;
      for (let n = 0; n < 50; ++n) { const q = (low + high) / 2; if ((q * Field) / (Field + Ohms * q * (1 - q)) < D.allows(k)) low = q; else high = q; }
      return high;
    });
    let most = 0;
    for (let k = 0; k + 1 < taps.length; ++k) {
      const [a, b] = [taps[k], taps[k + 1]], amps = (D.allows(k) * Volts) / Field, at = (q) => Volts * q - amps * Ohms * Math.min(q, b) * (1 - Math.max(q, b));
      check(a > b, `step ${k + 2} is no lower than ${k + 1}`);
      most = Math.max(most, Volts * (a - b), at(a) - at(b));
    }
    check(most < 11, `${most.toFixed(1)} V between two`);
    return `${most.toFixed(1)} V at the most, over ${steps} steps`;
  });

  for (const [floors, load] of [[4, 0], [5, 1125], [8, 2500]])
    test(`Strip carriage: it slows alike and stops level at every speed, ${floors} floors with ${load} lb`, () => {
      const hard = [], into = [];
      for (const full of [100, 200, 300]) for (const set of [0.7, 1, 1.4]) {
        const lift = made('strip', floors, load);
        lift.adjust('full', full);
        lift.adjust('slow', set);
        for (const to of [floors - 1, 1, 2, 0]) {
          go2(lift, to);
          const t = lift.last, told = `${(t.loss / T.Foot).toFixed(1)} ft/s², ${(t.levelAt / Fpm).toFixed(0)} fpm into the leveling zone, at ${full} fpm with the wipers at ${set}`;
          if (set === 1) { hard.push(t.loss / T.Foot); into.push(t.levelAt / Fpm); check(t.loss < 3.5 * T.Foot && t.levelAt < 55 * Fpm, told); }
          check(t.loss < 5 * T.Foot && t.levelAt < 115 * Fpm, told);
        }
        // As it comes it stops right the first time, whatever it carries.
        check(!lift.faults.length && lift.relevels <= (set === 1 ? 0 : 4), `${lift.faults}, ${lift.relevels} releveled, at ${full} fpm with the wipers at ${set}`);
      }
      return `at most ${Math.max(...hard).toFixed(1)} ft/s², ${Math.min(...into).toFixed(0)} to ${Math.max(...into).toFixed(0)} fpm into the leveling zone`;
    });

  test('Strip carriage: a floor called for before its contact comes is stopped at, and after that passed and come back to', () => {
    for (const full of [100, 200, 300]) {
      const taken = [];
      for (const short of [116, 98]) {
        const lift = made('strip', 6, 900);
        lift.adjust('full', full);
        lift.press('car6');
        until(lift, 'it to come near', (l) => l.h > l.floors[3] - short * Inch);
        lift.press('car4');
        until(lift, 'a floor', (l) => l.near >= 3 && l.control.state === 'open' && still(l), 60);
        taken.push(lift.near === 3);
        check(lift.trip.loss < 3.5 * T.Foot, `${(lift.trip.loss / T.Foot).toFixed(1)} ft/s²`);
        if (lift.near !== 3) { check(lift.near === 5, `it stopped at floor ${lift.near + 1}`); until(lift, 'floor 4 after all', open(3), 90); }
      }
      check(taken[0] && !taken[1], `at ${full} fpm: ${taken}`);
    }
  });

  test('Strip carriage: stopped between floors, by the stop switch, a power failure or by hand, it still knows where it is', () => {
    for (const [load, how] of [[0, 'stop'], [2500, 'stop'], [0, 'power'], [1500, 'hand']]) {
      const lift = made('strip', 5, load), s = lift.selector;
      if (how === 'hand') { lift.set('mode', 'inspection'); lift.hold('up', true); lift.advance(9); lift.hold('up', false); lift.advance(1); lift.set('mode', 'auto'); }
      else {
        lift.press('car4');
        until(lift, 'it to be on its way', (l) => l.h > 1.55 * T.Pitch);
        const [name, off, on] = how === 'stop' ? ['carStop', true, false] : ['power', false, true];
        lift.set(name, off);
        lift.advance(4);
        lift.set(name, on);
      }
      near(s.x, lift.h, 1e-9, 'its carriage');
      lift.press('car2');
      until(lift, `the second floor, ${how}`, (l) => open(1)(l) && !l.pressed.car2, 120);
      check(Math.abs(lift.h - lift.floors[1]) < 0.45 * Inch && !lift.faults.length, `${how}: ${lift.h} m, ${lift.faults}`);
      for (const to of [2, 4, 0]) go2(lift, to);
    }
  });

  test('Strip carriage: whatever fails of it the car still stops at a floor, and mended is right again', () => {
    for (const wrong of ['tape', 'jumped', 'tap']) for (const when of ['before', 'under way', 'slowing']) {
      const lift = made('strip', 6, 700), fail = () => lift.configure({ [wrong]: true });
      lift.adjust('full', 300);
      if (when === 'before') fail();
      lift.press('car5');
      if (when !== 'before') { until(lift, 'it to be on its way', (l) => (when === 'slowing' ? l.contacts.ST : l.h > 5)); fail(); }
      if (wrong === 'tape') {
        // Its switch opens the safety string.
        lift.advance(8);
        check(!lift.contacts.SAF && Math.abs(lift.v) < 1e-3 && lift.faults.includes('selector tape parted'), `${when}: ${lift.status[0]}`);
      } else {
        until(lift, `a floor, ${wrong} ${when}`, (l) => l.contacts.LV && still(l) && l.near > 0, 120);
        check(Math.abs(lift.h - lift.floors[lift.near]) < 0.5 * Inch && lift.contacts.SAF, `${wrong} ${when}: ${lift.h}`);
      }
      lift.clearFaults();
      lift.advance(1);
      check(!lift.faults.length, `${wrong}: ${lift.faults}`);
      for (const to of [1, 5]) { lift.press(`car${to + 1}`); until(lift, `floor ${to + 1}, mended after ${wrong}`, (l) => open(to)(l) && !l.pressed[`car${to + 1}`], 150); }
      check(Math.abs(lift.h - lift.floors[5]) < 0.45 * Inch, `${wrong}, mended: ${inches(lift.h - lift.floors[5])} in. off`);
    }
  });

  test('Strip carriage: were it to say nothing at all, or full speed all the way, the switches in the hoistway stop the car at either end', () => {
    const off = [];
    for (const load of [0, 1125, 2500]) for (const full of [false, true]) for (const way of [1, -1]) {
      const lift = made('strip', 6, load), last = lift.floors.length - 1, end = way > 0 ? last : 0, { read, tapped } = D.prototype;
      lift.adjust('full', 300);
      if (way < 0) go2(lift, last);
      lift.press(way > 0 ? 'car6' : 'car1');
      until(lift, 'it to be on its way', (l) => Math.abs(l.v) > 280 * Fpm);
      if (!full) lift.selector.read = function (l) { return { ...read.call(this, l), stopUp: this.floors.map(() => false), stopDown: this.floors.map(() => false) }; };
      else lift.selector.tapped = () => 1;
      until(lift, 'it to stop', (l) => Math.abs(l.v) < 0.002 && !l.contacts.U && !l.contacts.D, 60);
      off.push(way * inches(lift.h - lift.floors[end]));
      check(lift.near === end && lift.contacts.SAF && Math.abs(off[off.length - 1]) < 2, `${off[off.length - 1].toFixed(1)} in. past it`);
      Object.assign(lift.selector, { read, tapped });
    }
    return `within ${Math.max(...off.map(Math.abs)).toFixed(1)} in.`;
  });

  test('Each selector has its own leveling speed as it is installed, and one set by hand goes with the car to the other', () => {
    for (const [from, to] of [['strip', 'pie'], ['pie', 'strip'], ['strip', 'screw'], ['screw', 'strip'], ['pie', 'screw']]) {
      const was = made(from, 4), now = made(to, 4), { level } = now.factory;
      check((level !== was.factory.level) === [from, to].includes('strip') && now.works.adjusted.level === level, `${to} starts at ${now.works.adjusted.level}`);
      now.setLike(was);
      check(now.works.adjusted.level === level, `${to} after ${from}: ${now.works.adjusted.level}`);
      was.adjust('level', 20);
      now.setLike(was);
      check(now.works.adjusted.level === 20, 'one set by hand is lost');
      now.restore();
      check(now.works.adjusted.level === level, 'it is not put back');
    }
  });

  // ---- The screw drive. ----

  test('Screw drive: a floor for each notching vane, in about a quarter of a second, and never two', () => {
    const lift = made('screw'), s = lift.selector;
    let steps = 0, slowest = 0, began = 0;
    for (const [full, slow] of [[100, 0.7], [100, 1.4], [300, 1], [300, 0.7], [300, 1.4]]) {
      lift.adjust('full', full);
      lift.adjust('slow', slow);
      for (const to of slow === 1 ? [7, 6, 2, 3, 0] : [3, 1, 2, 0]) {
        const from = s.floor;
        let n = 0, moving = false;
        go2(lift, to, (l) => {
          if (s.still === moving) { moving = !moving; if (moving) { ++n; began = l.works.time; } else slowest = Math.max(slowest, l.works.time - began); }
          check(!(l.contacts.SNU && l.contacts.SND), 'both its contactors are in');
          if (s.still) check(s.over(s.floor) > ScrewSelector.Stop, `it stands off floor ${s.floor + 1}`);
        });
        check(s.floor === to && s.at > to - 0.1 && s.at < to + 0.1 && n === Math.abs(to - from), `${n} steps from ${from + 1} to ${to + 1}, and at ${s.floor + 1}, set for ${slow} at ${full} fpm`);
        steps += n;
      }
    }
    check(slowest < 0.4, `${slowest.toFixed(2)} s for one`);
    return `${steps} steps, ${slowest.toFixed(2)} s at most`;
  });

  test('Screw drive: a sticking switch puts it out of step, and a terminal landing puts it right', () => {
    const lift = made('screw', 6);
    lift.configure({ sticks: true });
    let wrong = 0, seen = false, right = 0;
    for (const to of [5, 2, 3, 1, 4, 0, 3, 5]) {
      lift.press(`car${to + 1}`);
      until(lift, `floor ${to + 1} to be answered`, (l) => !l.contacts[`${to + 1}C`] && !l.pressed[`car${to + 1}`] && l.control.state === 'open' && still(l), 150);
      lift.advance(1);
      if (lift.near !== to) ++wrong;
      if (lift.faults.includes('selector out of step')) seen = true;
      if (lift.near === 0 || lift.near === 5) { check(lift.selector.floor === lift.near, 'not driven home'); ++right; }
      until(lift, 'the doors to shut', shut);
    }
    check(wrong && seen && right, `wrong ${wrong} times, ${seen ? '' : 'un'}noticed, ${right} times put right`);
    lift.clearFaults();
    lift.advance(0.3);
    check(!lift.faults.length && lift.selector.floor === lift.near, lift.faults.join());
    for (const to of [2, 4]) go2(lift, to);
    return `${wrong} wrong landings`;
  });

  test('Screw drive: with its motor dead, or a contactor blocked, it runs to the end and waits, and mended it is driven home', () => {
    for (const [call, how] of [[3, 'motor'], [1, 'motor'], [1, 'SNU']]) {
      const lift = made('screw', 6), wrong = (is) => (how === 'motor' ? lift.configure({ screw: is }) : lift.controller.force(how, is ? 'out' : ''));
      wrong(true);
      lift.press(`car${call + 1}`);
      until(lift, 'the top', (l) => l.near === 5 && still(l), 120);
      lift.advance(3);
      check(lift.selector.floor === 0 && !lift.contacts.RN && !lift.contacts.DO && Math.abs(lift.h - lift.top) < 0.5 * Inch, `it is at ${lift.h} m`);
      wrong(false);
      lift.advance(3);
      check(lift.selector.floor === 5 || lift.contacts.RN, 'not driven home');
      go2(lift, call);
    }
  });

  test('Screw drive: stopped between floors or run by hand, it is driven home at the bottom before it answers, unless it can go on', () => {
    const lift = made('screw', 5), stop = (so) => { until(lift, 'it to be on its way', so); lift.set('carStop', true); until(lift, 'it to stop', still); check(!lift.contacts.LZ, 'it is at a floor'); lift.set('carStop', false); };
    // With a call ahead it goes on, still in step.
    lift.press('car5');
    stop((l) => l.h > 1.4 * T.Pitch && l.v > 100 * Fpm);
    let lowest = 99;
    const watch = (l) => { lowest = Math.min(lowest, l.h); };
    until(lift, 'the top', open(4), 90, watch);
    check(lowest > T.Pitch && lift.selector.floor === 4, `went down to ${lowest.toFixed(2)} m`);
    until(lift, 'the doors to shut', shut);
    // With its only call behind it, all the way down first.
    lift.press('car3');
    stop((l) => l.contacts.ST);
    until(lift, 'the third floor', open(2), 120, watch);
    check(lowest < 0.02 && lift.selector.floor === 2, `went down to ${lowest.toFixed(2)} m, and it is at ${lift.selector.floor + 1}`);
    until(lift, 'the doors to shut', shut);
    // Back from inspection, part of the way to another floor.
    lift.set('mode', 'inspection');
    lift.hold('up', true);
    lift.advance(9);
    lift.hold('up', false);
    lift.advance(1);
    lift.set('mode', 'auto');
    lift.press('car4');
    lowest = 99;
    until(lift, 'the fourth floor', open(3), 150, watch);
    check(lowest < 0.02 && lift.selector.floor === 3, `went down to ${lowest.toFixed(2)} m from inspection`);
  });

  test('Screw drive: its faults cleared in the middle of a run, its carriage goes where the car has it, and it stops where it is wanted', () => {
    let times = 0;
    for (const [from, to] of [[0, 5], [5, 1]]) for (let t = 5; t < 15; t += 0.7) {
      const lift = made('screw', 7), s = lift.selector, way = Math.sign(to - from);
      if (from) go2(lift, from);
      lift.configure({ sticks: true });
      s.passed = 1;
      lift.press(`car${to + 1}`);
      lift.advance(t);
      if (!lift.contacts.RN) break;
      lift.clearFaults();
      ++times;
      until(lift, `floor ${to + 1}, cleared after ${t.toFixed(1)} s`, (l) => l.control.state === 'open' && still(l), 60);
      check(lift.near === to && s.floor === to && !lift.faults.length, `it went ${way > 0 ? 'up' : 'down'} to ${lift.near + 1}, and its carriage is at ${s.floor + 1}, cleared after ${t.toFixed(1)} s`);
    }
    check(times > 12, `only ${times} times`);
    return `${times} times`;
  });

  // ---- Whichever. ----

  // The relays that go by the selector, each held in or out by hand while it
  // runs, and then let go: nothing locks the car out for good.
  const Own = { strip: ['SL', '1A', '3A', 'HR'], pie: ['RM', 'RR', 'RP', 'S2', 'S3', 'HR'], screw: ['UV', 'DV', 'NX', 'SV', 'SL', 'UTR', 'DTR', 'HR', 'SNU', 'SND'] };
  for (const selector of ['strip', 'pie', 'screw'])
    test(`${{ strip: 'Strip carriage', pie: 'Pie plate', screw: 'Screw drive' }[selector]}: none of its relays held in or out leaves it stuck once it is let go`, () => {
      const names = [...Own[selector], 'ST', 'HM', '3F'];
      check(names.every((name) => new TractionController(5, selector).relays.some((r) => r.name === name)), 'a relay it does not have');
      for (const name of names) for (const how of ['in', 'out']) {
        const lift = made(selector, 5, 900);
        lift.press('car4');
        lift.advance(7);
        lift.controller.force(name, how);
        lift.advance(9);
        lift.controller.force(name, '');
        lift.clearFaults();
        lift.advance(1);
        lift.press('car2');
        until(lift, `the second floor, after ${name} was held ${how}`, (l) => l.near === 1 && l.contacts.LV && still(l) && !l.contacts['2C'] && !l.pressed.car2, 200);
        check(!lift.faults.length, `${name} ${how}: ${lift.faults.join()}`);
      }
      return `${names.length} relays`;
    });

  // ---- As they are drawn. ----

  const every = (part, each, world = Matrix.identity()) => { const at = Matrix.times(world, part.local); each(part, at); for (const child of part.children) every(child, each, at); };
  const placeOf = (root, wanted) => { let found; every(root, (part, at) => { if (part === wanted) found = at; }); return found; };
  const bounds = (root, wanted = root) => {
    const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity], places = new Map();
    every(root, (p, at) => places.set(p, at));
    every(wanted, (p) => { const at = places.get(p); for (const { points } of p.shapes.values()) for (let i = 0; i < points.length; i += 3) Matrix.apply(at, [points[i], points[i + 1], points[i + 2]]).slice(0, 3).forEach((v, k) => { low[k] = Math.min(low[k], v); high[k] = Math.max(high[k], v); }); });
    return { low, high };
  };
  // Points all over a part and what is on it, no further apart than so, in
  // inches, seen from another.
  const over = (root, part, apart) => {
    const points = [], places = new Map();
    every(root, (p, at) => places.set(p, at));
    every(part, (p) => {
      const at = places.get(p);
      for (const { points: q, faces } of p.shapes.values())
        for (let k = 0; k < faces.length; k += 3) {
          const [a, b, c] = [0, 1, 2].map((m) => { const f = 3 * faces[k + m]; return Matrix.apply(at, [q[f], q[f + 1], q[f + 2]]).slice(0, 3).map(inches); });
          const long = (u, v) => Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]), n = Math.max(1, Math.ceil(long(a, b) / apart)), m = Math.max(1, Math.ceil(Math.max(long(b, c), long(a, c)) / apart));
          for (let i = 0; i <= n; ++i) for (let e = 0; e <= m; ++e) { const u = i / n, v = e / m; points.push([0, 1, 2].map((d) => (a[d] + (b[d] - a[d]) * u) * (1 - v) + c[d] * v)); }
        }
    });
    return points;
  };
  const drawn = (selector, floors = 8, kind = 'center') => { const lift = made(selector, floors, 0, kind), building = new TractionBuilding(Entrance[kind], lift), { room } = building; building.pose(lift, { eye: [2, building.roomFloor + 1, 3] }); return { lift, building, room, drawing: room.selector, s: lift.selector }; };
  // The drawing alone, stood at the origin.
  const alone = (selector, floors = 8) => { const s = new { pie: PieSelector, strip: StripSelector, screw: ScrewSelector }[selector](T.heights(floors)), Drawing = { pie: PieDrawing, strip: StripDrawing, screw: ScrewDrawing }[selector], root = new Part(); return { s, root, drawing: new Drawing(root, s, [0, 0, 0], 0) }; };

  test('Pie plate, drawn: a finger that is closed has its shoe on the plate', () => {
    const { s, root, drawing } = alone('pie');
    for (const j of [0, 3, 7]) {
      s.x = s.floors[j];
      s.near = j;
      s.ring.up = PieSelector.Lift;
      for (let k = 0; k < 600; ++k) s.advance(1e-3, false, '');
      drawing.pose(s, true, [0, 1, 1]);
      const middle = inches(placeOf(root, drawing.plates[j])[13]);
      let on = 0;
      s.fingers.forEach((f, i) => {
        const p = drawing.fingers[i], shoe = Matrix.apply(placeOf(root, p.arm), [(p.tip - 2.95) * Inch, -0.12 * Inch, 0]), top = middle + inches(((f.at - s.facing(j)) * PieSelector.Pitch) / 2 / PI);
        if (f.touching) { ++on; near(inches(shoe[1]), top, 0.06, `${f.id}’s shoe on plate ${j + 1}, inches`); } else check(inches(shoe[1]) < top + 0.02, `${f.id} floats over plate ${j + 1}`);
        near(inches(Math.hypot(shoe[0], shoe[2])), p.tip, 0.06, `${f.id}’s shoe from the shaft`);
      });
      check(on >= 3, `only ${on} on plate ${j + 1}`);
    }
  });

  test('Pie plate, drawn: the ring and its fingers held up clear every plate they pass', () => {
    const { s, root, drawing } = alone('pie'), Far = 2.2, Wide = 0.04, Cells = 360;
    s.x = 1;
    s.ring.up = PieSelector.Lift;
    for (let k = 0; k < 400; ++k) s.advance(1e-3, true, '');
    drawing.pose(s, true, [0, 1, 1]);
    // From how low to how high a plate with its collar is, so far out and so far
    // round from its middle.
    const plate = drawing.plates[2], low = new Map(), high = new Map(), cell = (r, a) => Math.floor(r / Wide) * Cells + (Math.round((a * Cells) / 2 / PI) + 2 * Cells) % Cells;
    plate.stand(0, 0, 0);
    for (const [x, y, z] of over(plate, plate, 0.02)) { const k = cell(Math.hypot(x, z), Math.atan2(-z, x)); low.set(k, Math.min(low.get(k) ?? 9, y)); high.set(k, Math.max(high.get(k) ?? -9, y)); }
    const inside = over(root, drawing.ring, 0.08).map(([x, y, z]) => ({ r: Math.hypot(x, z), a: Math.atan2(-z, x), y })).filter(({ r }) => r < Far), from = s.height;
    const room = (down) => {
      let above = 9, beneath = 9;
      for (let x = -0.1; x < s.floors[7] + 0.1; x += 0.7 * Inch) {
        s.x = x;
        s.floors.forEach((_, j) => {
          const rise = inches(s.height - from) - down - drawing.at[j], facing = s.facing(j);
          if (Math.abs(drawing.at[0] + inches(s.height) + 0.2 - drawing.at[j]) > 1.6) return;
          for (const p of inside) {
            const y = p.y + rise, k = cell(p.r, PieSelector.wrap(p.a - facing));
            if (y > 1.5 || y < -1.5 || !high.has(k)) continue;
            if (y > (low.get(k) + high.get(k)) / 2) above = Math.min(above, y - high.get(k)); else beneath = Math.min(beneath, low.get(k) - y);
          }
        });
      }
      return [above, beneath];
    };
    const [above, beneath] = room(0);
    check(above > 0.05 && beneath > 0.03 && above < 0.3 && beneath < 0.3, `room of ${above.toFixed(3)} in over the plates, ${beneath.toFixed(3)} in under them`);
    check(Math.min(...room(0.2)) < 0, 'let down a little, it should not clear them');
    return `at least ${above.toFixed(2)} in over them and ${beneath.toFixed(2)} in under`;
  });

  test('Pie plate, drawn: its arrows, plates and brushes are where the floors are', () => {
    const { s, root, drawing } = alone('pie'), slow = new T(8).slowdown;
    let met = 0;
    s.floors.forEach((h, j) => { s.x = h; near(PieSelector.wrap((2 * PI * h) / PieSelector.Turn + s.angle), 0, 1e-6, `arrow ${j + 1}`); near(PieSelector.wrap(s.facing(j) - PieSelector.Level), 0, 1e-6, `plate ${j + 1}`); });
    for (const b of s.brushes) b.off = b.way * ((b.step === undefined ? 17 * Inch : TractionLift.Slowing[b.step] * slow) - PieSelector.Bar);
    for (let x = 0; x < s.floors[7]; x += 0.11) {
      s.x = x;
      s.advance(0, true, '');
      drawing.pose(s, true, [0, 1, 1]);
      s.brushes.forEach((b, i) => {
        if (!b.closed) return;
        ++met;
        const at = placeOf(root, drawing.brushes[i])[13], bar = drawing.at[b.floor] * Inch - PieSelector.Press - 4.3 * Inch;
        check(Math.abs(at - bar) < 0.17 * Inch, `${b.id} is ${inches(at - bar).toFixed(2)} in off bar ${b.floor + 1}`);
      });
    }
    check(met > 100, `only ${met}`);
  });

  test('Pie plate, drawn: its crosshead clears the table and the cap, at both ends of a hoistway of any height', () => {
    for (const floors of [4, 8]) {
      const { s, root, drawing } = alone('pie', floors);
      for (const x of [-0.45, s.floors[floors - 1] + 0.45]) {
        s.x = x;
        s.ring.up = PieSelector.Lift;
        drawing.pose(s, true, [0, 1, 1]);
        const { low, high } = bounds(root, drawing.crosshead);
        check(inches(low[1]) > 11.86 && inches(high[1]) < drawing.top, `${floors} floors: from ${inches(low[1]).toFixed(2)} to ${inches(high[1]).toFixed(2)} in, under ${drawing.top.toFixed(2)}`);
      }
    }
  });

  for (const [selector, title, Drawing] of [['strip', 'Strip carriage', StripDrawing], ['pie', 'Pie plate', PieDrawing]]) test(`${title}, drawn: its tape runs from the car over its wheel, round the one in the pit and back to the car`, () => {
    const { lift, building, room, drawing } = drawn(selector), t = building.selectorTape, wheel = placeOf(building.root, drawing.wheel.wheel || drawing.wheel);
    near(wheel[12], t.x, 1e-6, 'the wheel, across'); near(wheel[14], t.z, 1e-6, 'the wheel, deep'); near(Drawing.Wheel.r * Inch * 2 * PI, lift.selector.constructor.Turn, 1e-9, 'a turn of it');
    for (const h of [0, 5, lift.top]) {
      lift.works.hang(h);
      lift.near = lift.nearest(h);
      lift.selector.step(0, lift);
      building.pose(lift, { eye });
      const car = bounds(building.root, building.car);
      const up = bounds(building.root, t.up), down = bounds(building.root, t.down);
      near(up.high[1], building.roomFloor, 1e-6, 'its top'); near(up.low[1], h + t.over, 1e-6, 'where it comes to the car’s top'); near(down.high[1], h + t.under, 1e-6, 'where it leaves from under the car'); near(down.low[1], t.low, 1e-6, 'the wheel in the pit');
      for (const run of [up, down]) near((run.low[2] + run.high[2]) / 2, t.z + t.r, 0.003, 'how far out it runs');
      check(car.low[1] < h + t.under && car.high[1] > h + t.over, 'the car does not reach its ends');
      // Up with the car on its side, clear of the governor's rope and the rail.
      const g = building.governor;
      check(Math.abs(g.z - (t.z + t.r)) > 0.1 && t.z + t.r < building.middle[1] - 0.13 && t.x + 0.02 < building.right && t.x - 0.02 > building.cab.x1, 'it runs into something');
    }
    check(!building.unit === (selector === 'pie'), 'the leveling vanes are not the strips’ alone');
    check(room.selector instanceof Drawing, 'it is another selector');
    // Parted, there is none of it to see.
    if (selector === 'strip') { lift.configure({ tape: true }); building.pose(lift, { eye }); check(![t.still, t.up, t.down, drawing.wheel.tape].some((part) => part.visible), 'the tape is still there'); }
  });

  // The room each separate piece of a part and what is on it takes up.
  const boxes = (root, wanted) => {
    const all = [], places = new Map();
    every(root, (p, at) => places.set(p, at));
    every(wanted, (p) => {
      const at = places.get(p);
      for (const { points, faces } of p.shapes.values()) {
        // Corners in one place are one corner, and faces that share one are of
        // one piece.
        const names = new Map(), of = [], up = [], find = (a) => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; };
        for (let i = 0; i < points.length; i += 3) { const k = [0, 1, 2].map((j) => Math.round(points[i + j] * 1e6)).join(); if (!names.has(k)) { names.set(k, up.length); up.push(up.length); } of.push(names.get(k)); }
        for (let i = 0; i < faces.length; i += 3) for (const j of [1, 2]) up[find(of[faces[i + j]])] = find(of[faces[i]]);
        const pieces = new Map();
        for (const f of faces) {
          const k = find(of[f]), v = Matrix.apply(at, [points[3 * f], points[3 * f + 1], points[3 * f + 2]]);
          if (!pieces.has(k)) pieces.set(k, { low: [Infinity, Infinity, Infinity], high: [-Infinity, -Infinity, -Infinity] });
          const { low, high } = pieces.get(k);
          for (const j of [0, 1, 2]) { low[j] = Math.min(low[j], v[j]); high[j] = Math.max(high[j], v[j]); }
        }
        all.push(...pieces.values());
      }
    });
    return all;
  };

  // Those of only one paint, on one part of it.
  const painted = (root, part, paint) => { const only = new Part(part); part.shapes.forEach((shape, material) => { if (paint(material)) only.shapes.set(material, shape); }); const all = boxes(root, only).map(({ low, high }) => ({ low: low.map(inches), high: high.map(inches) })); part.children.splice(part.children.indexOf(only), 1); return all; };
  const paintOf = (part, wanted) => (m) => [...part.shapes.keys()].indexOf(m) === wanted;

  test('Strip carriage, drawn: its wipers are on what the relays are told, wherever the car is and they are moved', () => {
    const steps = [];
    for (const floors of [4, 5, 8]) {
      const { s, root, drawing } = alone('strip', floors);
      drawing.pose(s, true, [0, 1, 1]);
      // The contacts, by where they are across, and the rails, which run all the way.
      const copper = [...drawing.f.shapes.keys()].findIndex((m) => m.metal === 1 && m.color[0] === 0.86), all = painted(root, drawing.f, paintOf(drawing.f, copper)), rails = all.filter((b) => b.high[1] - b.low[1] > 40), contacts = all.filter((b) => !rails.includes(b));
      check(rails.length === 5 && all.every((b) => Math.abs(b.high[2] - StripDrawing.Proud) < 1e-3), `${rails.length} rails`);
      const over_ = (list, [x], y) => list.filter((b) => b.low[0] < x && b.high[0] > x && (y === undefined || (b.low[1] <= y && b.high[1] >= y)));
      const lanes = [0, 1, 2, 3, 4].map((n) => { const x = [-5.26, -2.81, -0.36, 2.81, 5.26][n], list = over_(contacts, [x]).sort((a, b) => a.low[1] - b.low[1]); return n > 2 ? list.reverse() : list; });
      check(lanes.map((l) => l.length).join() === [floors - 1, 25 * (floors - 1), floors, 25 * (floors - 1), floors - 1].join(), `there are ${lanes.map((l) => l.length)}`);
      const gaps = lanes[1].slice(1, 25).map((b, i, l) => (i ? b.low[1] - l[i - 1].high[1] : 0.1 * inches(D.Segment) / s.scale)), step = inches(D.Segment) / s.scale;
      check(gaps.every((g) => Math.abs(g / step - 0.1) < 0.02), `gaps of ${gaps.map((g) => (g / step).toFixed(2))}`);
      steps.push(step);
      let met = 0;
      for (const slid of [-0.3, 0, 0.4]) for (let x = -0.3; x < s.floors[floors - 1] + 0.3; x += 0.0837) {
        s.x = x;
        s.slid = slid * D.Slide;
        drawing.pose(s, true, [0, 1, 1]);
        const tips = drawing.slides.flatMap((p) => painted(root, p, (m) => m.metal === 1 && m.color[0] === 0.8)).sort((a, b) => a.low[0] - b.low[0]);
        check(tips.length === 10 && tips.every((t) => Math.abs(t.low[2] - StripDrawing.Proud) < 1e-3), 'the tips do not touch');
        const told = [s.floors.findIndex((_, k) => k > 0 && s.finds(k, 1)), s.under(1), s.floors.findIndex((_, k) => s.here(k)), s.under(-1), s.floors.findIndex((_, k) => k < floors - 1 && s.finds(k, -1))];
        for (let n = 0; n < 5; ++n) {
          const pair = tips.slice(2 * n, 2 * n + 2).map((t) => [0, 1].map((k) => (t.low[k] + t.high[k]) / 2)), of = pair.map((at) => [over_(rails, at, at[1]).length, over_(contacts, at)[0]]), y = pair[0][1];
          check(of.filter(([rail]) => rail === 1).length === 1 && of.filter(([rail, c]) => !rail && c).length === 1, `wiper ${n + 1} does not join its lane to its rail`);
          const lane = lanes[n], on = lane.findIndex((b) => b.low[1] <= y && b.high[1] >= y);
          // Between two, or at an edge, there is no telling.
          if (lane.some((b) => Math.min(Math.abs(b.low[1] - y), Math.abs(b.high[1] - y)) < 0.055 * step)) continue;
          const t = told[n], want = n % 2 === 0 ? (t < 0 ? -1 : n === 0 ? t - 1 : n === 4 ? floors - 2 - t : t) : !t ? -1 : 25 * (n === 1 ? t.floor - 1 : floors - 2 - t.floor) + t.step + 1;
          check(on === want && drawing.wipers[n].lamp.glow > 0 === want >= 0, `wiper ${n + 1} is on ${on}, not ${want}, at ${x.toFixed(2)} m of ${floors} floors`);
          met += on >= 0;
        }
      }
      check(met > 300, `only ${met}`);
    }
    return `steps of ${steps.map((v) => v.toFixed(2)).join(', ')} in. with 4, 5 and 8 floors`;
  });

  test('Strip carriage, drawn: the tape’s wheel, the gears, the sprockets and the chains all go together, and the carriage up with the car', () => {
    for (const floors of [4, 6, 8]) {
      const { s, root, drawing } = alone('strip', floors), mod = (v, n = 1) => v - n * Math.round(v / n), was = {}, { gears } = drawing;
      const turned = (m) => Math.atan2(m[6], m[5]);
      gears.slice(1).forEach((g, i) => { const [a, b] = [gears[i], g], d = Math.hypot(a.place[0] - b.place[0], a.place[1] - b.place[1]); near(d, (a.teeth + b.teeth) / 16, 1e-9, 'how far apart two gears are'); });
      check(gears[2].teeth === 16 * s.slower && gears[1].teeth >= 12, `${gears.map((g) => g.teeth)} teeth`);
      for (const x of [0, 0.004, 0.31, 2.7, 9.9]) {
        s.x = x;
        drawing.pose(s, true, [0, 1, 1]);
        // How far round from the top each one's nearest tooth is to the line between
        // two of them, in teeth.
        const tooth = (g, way) => { const tips = over(root, g, 9).filter(([X, y, z]) => X > -5.95 && X < -5.3 && Math.hypot(y - g.place[0], z - g.place[1]) > g.teeth / 16 + 0.11).map(([, y, z]) => (PieSelector.wrap(Math.atan2(z - g.place[1], y - g.place[0]) - way) * g.teeth) / 2 / PI); const off = tips.filter((t) => Math.abs(t) < 0.75).sort((a, b) => a - b); const groups = []; for (const t of off) { const last = groups[groups.length - 1]; if (last && t - last[last.length - 1] < 0.4) last.push(t); else groups.push([t]); } return groups.map((l) => (l[0] + l[l.length - 1]) / 2).sort((a, b) => Math.abs(a) - Math.abs(b))[0]; };
        gears.slice(1).forEach((b, i) => { const a = gears[i], way = Math.atan2(b.place[1] - a.place[1], b.place[0] - a.place[0]); near(Math.abs(mod(tooth(a, way) + tooth(b, way + PI))), 0.5, 0.03, `a tooth of gear ${i + 1} and a gap of the next, at ${x} m`); });
        const front = (part) => Matrix.apply(part.local, [0, 0, 1])[1] - part.local[13], wheel = drawing.wheel.wheel.local, shaft = drawing.shafts[0].local;
        near(PieSelector.wrap(turned(wheel) - turned(gears[0].local)), 0, 1e-9, 'the wheel and the first gear');
        near(PieSelector.wrap(turned(shaft) - turned(gears[2].local)), 0, 1e-9, 'the last gear and the sprockets');
        near(PieSelector.wrap(turned(wheel) + (2 * PI * x) / D.Turn), 0, 1e-9, 'the wheel and the tape');
        near(PieSelector.wrap(turned(shaft) + (2 * PI * x) / D.Turn / s.slower), 0, 1e-9, 'how much slower the sprockets are');
        near(drawing.carriage.local[13], (drawing.up(0) * Inch) + x / s.scale, 1e-9, 'the carriage');
        near(drawing.weight.local[13] + drawing.carriage.local[13], drawing.balance * Inch, 1e-9, 'the weight');
        // A pin of each run where the sprocket's gap is, on its way with the carriage or
        // against it.
        for (const run of drawing.runs) near(mod((run.local[13] / Inch - StripDrawing.Drive.y) / 0.5 + run.s * ((turned(shaft) * D.Teeth) / 2 / PI)), 0, 1e-6, 'the chain’s pins and the sprocket’s gaps');
        if (x === 0.004) { check(front({ local: wheel }) > was.wheel && front({ local: shaft }) > was.shaft, 'the front of the wheel does not go up with the car'); check(drawing.runs.every((run, i) => (run.local[13] - was.runs[i]) * run.s > 0), 'a chain goes the wrong way'); }
        Object.assign(was, { wheel: front({ local: wheel }), shaft: front({ local: shaft }), runs: drawing.runs.map((run) => run.local[13]) });
      }
    }
  });

  test('Strip carriage, drawn: it goes all the way up and down clear of whatever stands still, with its wipers anywhere', () => {
    for (const floors of [4, 5, 8]) for (const slid of [-0.3, 0.4]) {
      const { s, root, drawing } = alone('strip', floors), rise = s.floors[floors - 1], spare = StripDrawing.Over;
      s.slid = slid * D.Slide;
      drawing.pose(s, true, [0, 1, 1]);
      const inch = ({ low, high }) => ({ low: low.map(inches), high: high.map(inches) }), stands = [drawing.f, drawing.fine, ...drawing.gears, ...drawing.shafts, ...drawing.bends].flatMap((part) => boxes(root, part).map(inch)).filter((b) => b.low[0] > -13);
      // Its bushings are on the rods; and that the wipers touch the contacts is as it
      // should be.
      const rods = stands.filter((b) => b.high[1] - b.low[1] > 40 && Math.abs(b.high[0] - b.low[0] - 0.6) < 0.02 && b.low[2] > 0.9);
      check(rods.length === 2, `${rods.length} rods`);
      const sweep = (part, up, down, what) => {
        for (const m of boxes(root, part).map(inch)) for (const b of stands) {
          if (part === drawing.carriage && rods.includes(b)) continue;
          const gap = Math.max(...[0, 2].map((k) => Math.max(m.low[k] - b.high[k], b.low[k] - m.high[k])), b.low[1] - m.high[1] - up, m.low[1] - down - b.high[1]);
          check(gap > -1e-3, `${what} runs ${(-gap).toFixed(2)} in. into a piece at ${b.low.map((v) => v.toFixed(1))} to ${b.high.map((v) => v.toFixed(1))}, with its own at ${m.low.map((v) => v.toFixed(1))} to ${m.high.map((v) => v.toFixed(1))}, ${floors} floors`);
        }
      };
      const up = inches(rise + spare) / s.scale, down = inches(spare) / s.scale;
      sweep(drawing.carriage, up, down, 'the carriage');
      sweep(drawing.weight, down, up, 'the weight');
      // Where its wipers slide on their posts, they stay between the two bars.
      const [low, high] = [bounds(root, drawing.slides[0]), bounds(root, drawing.slides[2])].reduce(([a, b], { low: l, high: h }) => [Math.min(a, inches(l[1])), Math.max(b, inches(h[1]))], [Infinity, -Infinity]), at = drawing.level;
      check(low > at - 2.08 && high < at + 1.75, `the wipers are from ${(low - at).toFixed(2)} to ${(high - at).toFixed(2)} in.`);
    }
  });

  for (const [selector, title] of [['strip', 'Strip carriage'], ['pie', 'Pie plate']]) test(`${title}, drawn: nothing in the machine room runs into it or its wheel, with any doors`, () => {
    const apart = (a, b) => Math.max(...[0, 1, 2].map((j) => Math.max(a.low[j] - b.high[j], b.low[j] - a.high[j]))), Room = 0.05;
    for (const kind of ['center', 'single', 'two']) for (const floors of [4, 8]) {
      const { building: { root }, room, drawing } = drawn(selector, floors, kind), whole = bounds(root, drawing.root), it = boxes(root, drawing.root), all = root.children, here = all.indexOf(drawing.root);
      let beside = 0;
      all.forEach((part, k) => {
        // Its conduit, next after it, goes into its leg.
        if (k === here || k === here + 1 || apart(whole, bounds(root, part)) > Room) return;
        ++beside;
        for (const b of boxes(root, part)) {
          if (b.high[1] < room.floor + 1e-3 || apart(whole, b) > Room) continue;
          for (const a of it) {
            const gap = apart(a, b);
            check(gap > Room, `${kind}, ${floors} floors: ${inches(gap).toFixed(1)} in. from its piece at ${a.low.map((v) => v.toFixed(2))} to one at ${b.low.map((v) => v.toFixed(2))}`);
          }
        }
      });
      check(beside > 2, `only ${beside} parts reach near it`);
    }
  });

  test('The strip carriage and the pie plate stand clear of the rest of the machine room, with any number of floors', () => {
    const apart = (a, b, by, what) => check([0, 1, 2].some((k) => a.low[k] - b.high[k] > by || b.low[k] - a.high[k] > by), `${what} meet`);
    for (const selector of ['strip', 'pie']) for (const floors of [4, 8]) {
      const { building, room, drawing } = drawn(selector, floors), it = bounds(building.root, drawing.root);
      for (const [name, part] of [['the governor', room.governorWheel], ['the machine’s handwheel', room.worm], ['the generator set', room.setShaft]]) apart(it, bounds(building.root, part), 0.02, `the ${drawing.constructor.Title} and ${name}`);
      check(it.high[0] < room.cabinet.left - 0.05 && it.low[2] > room.z1 + 0.1 && it.high[1] < room.floor + TractionRoom.High && it.low[1] > room.floor - 1e-6, `it goes from ${it.low.map((v) => v.toFixed(2))} to ${it.high.map((v) => v.toFixed(2))}`);
    }
  });


  test('Screw drive, drawn: it is on the controller’s panel, clear of its relays, meters and fuses, with any number of floors', () => {
    for (const floors of [4, 5, 8]) {
      const { building, room, drawing } = drawn('screw', floors), it = bounds(building.root, drawing.root), relays = Object.entries(room.rack.relays);
      check(it.low[0] > room.cabinet.left && it.low[2] > room.cabinet.face - 0.01, 'it is off the panel');
      for (const [name, { at: [x, y] }] of relays) check(x - 0.06 > it.high[0] || y + 0.085 < it.low[1], `${name} is under it`);
      check(it.high[1] < room.meters[0].at[1] - 0.088, 'it is over the meters');
      check(relays.filter(([name]) => /^SN[UD]$/.test(name)).length === 2 && relays.every(([, { at }]) => at[1] > room.cabinet.foot + 0.3), 'its contactors');
      check(!building.selectorTape && building.unit, 'there is a tape, or no leveling vanes');
    }
  });

  test('Screw drive, drawn: the cams just touch the followers they push, and the carriage clears both castings', () => {
    const { s, root, drawing } = alone('screw');
    for (let at = 1.5; at <= 3.5; at += 0.05) {
      s.at = at;
      drawing.pose(s, true, [0, 0.3, 1], {}, 0);
      const y = drawing.at[0] + inches(s.height), edge = (v) => { const h = Math.abs(v - y); return h > 1.2 ? 0.44 : Math.min(1.6, 1.76 - h); };
      for (const side of [1, -1]) drawing.at.forEach((_, j) => {
        const p = placeOf(root, drawing.banks[side > 0 ? 1 : 0][j].rods), bx = Math.abs(inches(p[12]) + side * ScrewDrawing.Button), by = inches(p[13]);
        let gap = 9;
        for (let v = by - 0.4; v <= by + 0.4; v += 0.002) gap = Math.min(gap, Math.hypot(bx - edge(v), v - by) - 0.28);
        check(gap > -0.004 && (!s.over(j) || gap < 0.004), `the cam is ${gap.toFixed(3)} in off follower ${j + 1} at ${at.toFixed(2)}`);
      });
    }
    for (const floors of [4, 8]) {
      const { s: one, root: r, drawing: d } = alone('screw', floors);
      for (const at of [0, one.last]) {
        one.at = at;
        d.pose(one, true, [0, 0.3, 1], {}, 0);
        const { low, high } = bounds(r, d.carriage);
        check(inches(low[1]) - inches(r.local[13]) > 2.05 && inches(high[1]) < d.high - 0.1, `from ${inches(low[1]).toFixed(1)} to ${inches(high[1]).toFixed(1)} in`);
      }
      near(inches(bounds(r).high[1]), ScrewDrawing.tall(floors), 0.1, 'how tall it is');
    }
  });

  test('Screw drive: the car’s switches are on just where its longer vanes are drawn', () => {
    const { lift, building } = drawn('screw', 5);
    let seen = 0;
    for (const [full, slow] of [[100, 0.7], [300, 1.4]]) {
      lift.adjust('full', full);
      lift.adjust('slow', slow);
      building.pose(lift, { eye });
      // The vanes where they are drawn, from the car's floor when it is level with them.
      const spans = building.vanes.map(({ slow: slower, strips, arms, to }) => {
        const found = (slower ? strips.map(({ part }) => part) : [arms[0]]).flatMap((part) => boxes(building.root, part)).filter((b) => b.high[1] - b.low[1] > 0.1).map((b) => [b.low[1], b.high[1]]);
        check(found.length === to.length, `${found.length} vanes of ${to.length}`);
        return found;
      });
      for (let h = 0; h <= lift.top; h += 0.047) {
        lift.works.hang(h);
        lift.near = lift.nearest(h);
        lift.seen = lift.switches();
        building.vanes.forEach(({ name, slow: slower }, k) => {
          const y = h + building.notching.y, there = spans[k].some(([a, b]) => y > a && y < b);
          if (!slower) near(spans[k][0][1] - spans[k][0][0], ScrewSelector.Vane, 1e-6, 'a notching vane');
          if (spans[k].some(([a, b]) => Math.abs(y - a) < 1e-3 || Math.abs(y - b) < 1e-3)) return;
          check(there === lift.seen[name], `${name} at ${inches(h).toFixed(1)} in., set for ${slow} at ${full} fpm`);
          if (there) ++seen;
        });
      }
    }
    return `${seen} places on them`;
  });

  test('Screw drive, drawn: its vanes and what holds them are clear of all else in the hoistway, wherever the car is', () => {
    let least = 9, beside = 0;
    for (const floors of [4, 8]) for (const [full, slow] of [[100, 0.7], [200, 1], [300, 1.4]]) {
      const { lift, building } = drawn('screw', floors);
      lift.adjust('full', full);
      lift.adjust('slow', slow);
      building.pose(lift, { eye });
      const { root, car, counterweight, vanes, post } = building, own = [post, ...vanes.flatMap(({ strips, arms }) => [...strips.map(({ part }) => part), ...arms])], it = own.flatMap((part) => boxes(root, part).map((b) => ({ ...b, post: part === post }))), whole = own.map((part) => bounds(root, part)).reduce((a, b) => ({ low: a.low.map((v, k) => Math.min(v, b.low[k])), high: a.high.map((v, k) => Math.max(v, b.high[k])) }));
      const rise = lift.top + 0.15, sweep = new Map([[car, [-0.15, rise]], [counterweight, [-rise, 0.15]]]);
      for (const part of root.children) {
        if (own.includes(part)) continue;
        const [down, up] = sweep.get(part) || [0, 0];
        for (const b of boxes(root, part)) {
          const apart = (a) => Math.max(a.low[0] - b.high[0], b.low[0] - a.high[0], a.low[2] - b.high[2], b.low[2] - a.high[2], a.low[1] - b.high[1] - up, b.low[1] + down - a.high[1]);
          if (apart(whole) > 0.02) continue;
          ++beside;
          for (const a of it) {
            const gap = apart(a);
            // Its channel is on the rail's brackets.
            check(gap > (a.post ? -1e-3 : 0.002), `${floors} floors, set for ${slow} at ${full} fpm: ${inches(gap).toFixed(2)} in. from ${a.low.map((v) => v.toFixed(3))} to ${a.high.map((v) => v.toFixed(3))}, to one at ${b.low.map((v) => v.toFixed(3))} to ${b.high.map((v) => v.toFixed(3))}`);
            if (!a.post) least = Math.min(least, gap);
          }
        }
      }
    }
    check(beside > 20, `only ${beside} pieces reach near them`);
    return `${inches(least).toFixed(2)} in. at least`;
  });

  for (const [selector, title] of [['strip', 'strip carriage'], ['pie', 'pie plate'], ['screw', 'screw drive']])
    test(`The ${title}’s side of the page, its places and its names say what it is doing`, () => {
      const desk = new TractionDesk('center', 4, selector), { lift } = desk, building = desk.build(Entrance.center), { room } = building;
      check(desk.option === selector && desk.stops === 4, 'not the one asked for');
      const words = () => {
        building.pose(lift, { eye });
        const places = building.places(lift), all = [building.labels(lift), building.topLabels(lift), building.pitLabels(lift), room.labels(lift), room.controllerLabels(lift)];
        for (const at of Object.keys(TractionDesk.Looks[selector].reduce((o, [name]) => ({ ...o, [name]: 1 }), {}))) for (const distance of [0.5, 1.5]) for (const back of [1, -1]) all.push(room.labelsAt(lift, places[at].at, distance, [places[at].at[0], places[at].at[1], places[at].at[2] + back]));
        // Between floors the pie plate has nothing in the hoistway to name.
        all.push([...building.switchLabels(lift, [0, lift.h + 1.5, 0]), ...building.topLabels(lift)]);
        for (const labels of all) { check(labels.length > 1, 'nothing is named'); for (const { text, at } of labels) check(text && !/undefined|NaN/.test(text) && at.every(Number.isFinite), `the label ${text} is nowhere`); }
        for (const rows of Object.values(desk.readings)) for (const [name, value, warn] of rows) { check(!/undefined|NaN/.test(value()) && value(), name); if (warn) warn(); }
        for (const [name, note] of Object.entries(desk.notes)) check(note()?.length > 10 && !/undefined/.test(note()), `no ${name} note`);
        for (const a of desk.adjusters) check(!/undefined/.test(a.title), a.id);
        for (const r of lift.controller.relays) check(!/undefined|NaN/.test(Desk.relayNote(r)) && (selector !== 'pie' || !/vane/i.test(r.title)) && !/stepper/i.test(r.title) && (selector === 'screw' || !/notch|screw/i.test(r.title)), `${r.name}: ${r.title}`);
      };
      words();
      lift.press('car3');
      for (let k = 0; k < 24; ++k) { lift.advance(0.5); words(); }
      for (const [label, , get, set] of desk.switches.fault.slice(-desk.wrongs.length)) { set(true); lift.advance(0.1); words(); check(get(), label); set(false); }
      const keys = [...Object.keys(desk.keys), ...Object.keys(desk.held), ...desk.places.map(([, , k]) => k.toLowerCase()).filter(Boolean)], listed = desk.shortcuts.flatMap(([k]) => k.split(' ')).map((k) => (k.length > 1 ? k.replace(',', '') : k).toLowerCase());
      check(new Set(keys).size === keys.length, `twice: ${keys.filter((k, i) => keys.indexOf(k) !== i)}`);
      check(listed.includes('\'') && listed.includes(';'), 'its keys are not listed');
    });
}
