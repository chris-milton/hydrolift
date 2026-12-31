'use strict';

// The traction elevator with the two-speed AC motor and the relays that go by
// Mitsubishi's numbers: the motor against its plate, the order its relays come in,
// how level it stops, its notching selector, and everything that can go wrong with it.
const TwoSpeedTests = ({ test, check }) => {
  const T = Traction, W = TwoSpeed, { Inch, Fpm, Pound } = T, { Make } = W, Rpm = (2 * Math.PI) / 60, Horsepower = 745.7;
  const Floors = T.heights(4), Top = Floors[3], Near = 0.5;  // as near as it is to stop, in inches
  const inches = (v) => `${(v / Inch).toFixed(2)} in.`, fpm = (v) => `${(v / Fpm).toFixed(0)} fpm`;

  const start = ({ load = 0, kind = 'center', floors = 4, ...settings } = {}) => {
    const lift = new TwoSpeedLift(kind, floors);
    lift.works.configure({ ...settings, load: load * Pound });
    lift.reset();
    lift.advance(0.2);
    return lift;
  };
  const inside = (l) => l.controller.relays.filter((r) => r.in).map((r) => r.name).join(' ');
  const until = (lift, what, so, most = 60, each = () => {}) => {
    const from = lift.works.time;
    while (!so(lift)) {
      check(lift.works.time - from < most, `waited ${most} s for ${what}: ${lift.status[0]} at ${lift.h.toFixed(2)} m, in: ${inside(lift)}`);
      lift.advance(0.02);
      each(lift);
    }
    return lift.works.time - from;
  };
  const opened = (l) => l.control.state === 'open' && l.car.hatch[0] > 0.9 * l.car.entrance.bumper;
  const shut = (l) => l.sim.doorsProved && l.control.state === 'closed';
  const still = (l) => Math.abs(l.v) < 0.002 && !l.works.on;
  const arrive = (lift, floor, most) => {
    until(lift, `the doors at floor ${floor + 1}`, (l) => l.near === floor && opened(l), most);
    until(lift, `the car to settle at floor ${floor + 1}`, still);
    return lift.last;
  };
  const go = (lift, floor, most) => { lift.press(`car${floor + 1}`); return arrive(lift, floor, most); };
  // Until it has stood still, with nothing left to put right, for a while.
  const settle = (lift, what, each = () => {}, most = 25) => {
    let busy = lift.works.time + 1.2;
    until(lift, what, (l) => l.works.time > busy, most, (l) => { each(l); if (l.contacts.RL || l.low || l.high || !still(l)) busy = l.works.time + 1.2; });
  };
  const rest = (lift) => until(lift, 'the doors to shut', (l) => shut(l) && still(l));
  const level = (l, floor, slack = Near) => Math.abs(l.h - l.floors[floor]) < slack * Inch;
  const speeding = (settings) => {
    const lift = start(settings);
    lift.press('car4');
    until(lift, 'full speed', (l) => l.h > 5);
    check(lift.v > 135 * Fpm, `only ${fpm(lift.v)}`);
    return lift;
  };
  const inStep = (l) => l.indicated(l.near) && l.selector.floor === l.near && !l.selector.lost;

  // ---- The motor. ----

  test('Two-speed: the motor gives its plate’s 10 hp on its plate’s 31.7 A, and starts on more than twice that pull', () => {
    const y = new TwoSpeed();
    // Held at a speed on a winding for as long as it takes to settle.
    const at = (winding, rpm, eased = 0) => { y.reset(); for (let k = 0; k < 400; ++k) { y.worm = rpm * Rpm; y.feed(1e-3, { winding, way: 1, eased, supply: true }); } return y; };
    const { torque, current } = at('fast', 1640);
    check(Math.abs((torque * 1640 * Rpm) / Horsepower - 10) < 0.25, `${(torque * 1640 * Rpm) / Horsepower} hp`);
    check(Math.abs(current - 31.7) < 0.7, `${current} A`);
    // Its slow winding the same, at a fifth less than its poles go round at.
    const slow = y.windings.slow.sync / Rpm;
    check(Math.abs(at('slow', 0.8 * slow).current - 21) < 0.7, `${y.current} A on the slow winding`);
    const stall = at('fast', 0).torque * 0.7376, drawn = y.current;
    check(stall > 2.1 * torque * 0.7376 && stall < 2.6 * torque * 0.7376, `${stall} lb-ft standing`);
    check(drawn > 4 * 31.7 && drawn < 6 * 31.7, `${drawn} A standing`);
    const eased = at('fast', 0, 1);
    check(eased.torque * 0.7376 < 0.75 * stall && eased.current < 0.9 * drawn, 'its resistors do nothing');
    // Turned faster than its poles go round, it holds back.
    check(at('slow', 1640).torque < -60 && at('fast', 1900).torque < 0, 'it does not hold back');
    return `${stall.toFixed(0)} lb-ft and ${drawn.toFixed(0)} A standing`;
  });

  test('Two-speed: its figures are those of an elevator of its speed', () => {
    const lift = start({ load: 2500 }), t = go(lift, 3);
    check(Math.abs(t.top - Make.rated) < 6 * Fpm, `${fpm(t.top)} with a full car`);
    check(Make.trip >= 1.15 * Make.rated && Make.trip <= 210 * Fpm + 1e-9 && Make.switchDown < Make.switchUp && Make.switchUp < Make.trip && Make.switchDown > 1.04 * lift.works.fastest, 'governor');
    const desk = new TwoSpeedDesk('center');
    check(!('motorField' in lift.works.settings) && 'phase' in lift.works.settings && !('series' in lift.works.adjusted), 'it has what the other one does');
    check(desk.lift instanceof TwoSpeedLift && desk.lift.selector instanceof NotchingSelector && desk.option === undefined, 'another lift, or another selector');
    return `${fpm(t.top)} full`;
  });

  // ---- The relays. ----

  test('Two-speed: its relays come in and go out in the order of the course’s text, from a call to standing at the floor', () => {
    const lift = start({ load: 1125 }), said = [], were = {};
    lift.press('car3');
    const look = () => { for (const r of lift.controller.relays) { if (!!were[r.name] !== r.in) said.push(`${r.in ? '+' : '-'}${r.name}`); were[r.name] = r.in; } };
    look();
    said.length = 0;
    for (let t = 0; t < 40 && !(lift.near === 2 && opened(lift)); t += 0.001) { lift.advance(0.001); look(); }
    let at = -1;
    // Two floors: a notch for the second, that is not wanted, then one for the third.
    for (const next of ['+303', '+81U', '+80', '+32', '+35', '+1', '+4', '+15T', '+16T', '+NA', '+82U', '+NDS', '+NB', '-82U', '-NDS', '-NB', '+NA', '+82U', '-82U', '+39P', '+39', '+34', '-35', '-4', '-15T', '-16T', '+3', '+11T', '+12T', '+LU', '+DZ', '-LU', '-32', '-1', '-34', '-43', '-3', '+21']) {
      const k = said.indexOf(next, at + 1);
      check(k > at, `no ${next} after ${said.slice(Math.max(0, at - 6), at + 1).join(' ')}: then ${said.slice(at + 1, at + 14).join(' ')}`);
      at = k;
    }
    check(said.filter((s) => s === '+39P').length === 1 && !said.includes('-29'), 'a stop was found twice');
    check(level(lift, 2), `${inches(lift.h - Floors[2])} off`);
    return `${said.length} changes`;
  });

  test('Two-speed: 29 opens with any one of its switches, and once it has it waits for 70 before it comes in again', () => {
    const ways = { 'car stop': (l, on) => l.set('carStop', on), 'pit stop': (l, on) => l.set('pitStop', on), 'top of car stop': (l, on) => l.set('topStop', on), 'a line fuse': (l, on) => l.configure({ phase: on }) };
    for (const [what, turn] of Object.entries(ways)) {
      const lift = start({ load: 1125 });
      go(lift, 1);
      check(lift.contacts['70'] && lift.contacts['29'], 'the doors’ time is not running');
      turn(lift, true);
      lift.advance(0.2);
      check(!lift.contacts['29'], `${what}: it stayed in`);
      turn(lift, false);
      lift.advance(0.2);
      // 70 is still in, so its back contact is open, and so is 29's own.
      check(!lift.contacts['29'] && lift.contacts['70'], `${what}: it came straight back`);
      until(lift, '70 to let go', (l) => !l.contacts['70'], 20);
      lift.advance(0.1);
      check(lift.contacts['29'], `${what}: it did not come back`);
      go(lift, 2);
    }
  });

  test('Two-speed: the brake has no relay, and is fed only while the motor is, or as it is changed over', () => {
    const lift = start({ load: 300 });
    let changes = 0;
    lift.press('car3');
    until(lift, 'the third floor', (l) => l.near === 2 && opened(l), 60, (l) => {
      const c = l.contacts, { braking } = l.controller;
      if (braking) check(c['29'] && (c['1'] || c['2']) && (c['3'] || c['4'] || c['4T']), 'it is fed by nothing');
      if (braking && !c['3'] && !c['4']) ++changes;
    });
    check(changes, 'never held between the two windings');
    // Without 4T it would be let go there, with the car at full speed.
    const other = speeding();
    other.controller.force('4T', 'out');
    let gone = 0;
    until(other, 'the top', (l) => l.near === 3 && still(l), 60, (l) => { if (l.v > 100 * Fpm && !l.controller.braking) ++gone; });
    check(gone, 'it was held without 4T');
  });

  test('Two-speed: with the slow winding on for too long, 4TA has it stop', () => {
    const lift = speeding({ load: 1125 });
    lift.controller.force('12T', 'out');
    lift.controller.force('35', 'out');
    // Sooner than it is set for, this once.
    const timer = lift.controller.by['4TA'], { pick } = timer;
    timer.pick = 3;
    const took = until(lift, '4TA', (l) => l.contacts['4TA'], 10);
    until(lift, '32 and 3 to let go', (l) => !l.contacts['32'] && !l.contacts['3'], 0.2);
    until(lift, 'it to stop', still, 3);
    timer.pick = pick;
    lift.clearFaults();
    go(lift, 1, 60);
    return `after ${took.toFixed(1)} s`;
  });

  test('Two-speed: overloaded, 29W keeps its doors open and it doesn’t start; with some out it goes', () => {
    const lift = start({ load: 2900 });
    lift.press('car3');
    until(lift, 'the first floor’s doors', opened, 20);
    lift.advance(40);
    check(lift.contacts['29W'] && opened(lift) && level(lift, 0) && !lift.contacts['32'], 'it went, or shut');
    check(lift.status[0].startsWith('Overloaded'), lift.status[0]);
    lift.configure({ load: 2500 * Pound });
    lift.press('car3');
    arrive(lift, 2);
    check(level(lift, 2), inches(lift.h - Floors[2]));
  });

  // ---- Ordinary trips. ----

  for (const load of [0, 1125, 2500])
    test(`Two-speed, ${load ? `${load} lb` : 'an empty car'}: on speed, slowing on its slow winding, and stopping level, up and down`, () => {
      const lift = start({ load }), notes = [], slack = 0.25;
      for (const floor of [3, 1, 2, 0]) {
        const t = go(lift, floor), long = t.gone > 1.5 * T.Pitch;
        check(t.top > 140 * Fpm && t.top < 1.18 * Make.rated, `top speed ${fpm(t.top)}`);
        check(t.levelAt < 45 * Fpm, `into leveling at ${fpm(t.levelAt)}`);
        lift.advance(1.5);
        check(level(lift, floor, slack) && Math.abs(t.stop) < slack * Inch && !lift.relevels, `stopped ${inches(t.stop)} off, and leveled ${lift.relevels} times`);
        check(lift.seen.upLimit && lift.seen.downLimit, `a limit open ${inches(t.stop)} off`);
        check(t.slipped < 0.006 && t.peak < 5.4 * Make.current, `slipped ${t.slipped}, ${t.peak} A`);
        check(t.gain < 2 && t.loss < 2.2, `${t.gain.toFixed(2)} and ${t.loss.toFixed(2)} m/s²`);
        check(!lift.faults.length && inStep(lift), lift.faults.join() || 'out of step');
        if (long) notes.push(`${t.way > 0 ? 'up' : 'down'} ${t.time.toFixed(1)} s, ${fpm(t.top)}, stop ${inches(t.stop)}`);
        rest(lift);
      }
      return notes.join('; ');
    });

  test('Two-speed: every kind of door goes with it, and any number of floors', () => {
    for (const kind of ['center', 'single', 'two']) { const lift = start({ kind }); go(lift, 1); check(level(lift, 1), kind); rest(lift); }
    for (const floors of [5, 6, 7, 8]) { const lift = start({ floors, load: 800 }); go(lift, floors - 1, 90); check(level(lift, floors - 1) && inStep(lift), `${floors} floors`); go(lift, 1, 90); check(level(lift, 1) && inStep(lift), `${floors} floors, back`); }
  });

  test('Two-speed: calls are answered in order, up and then down', () => {
    const lift = start({ load: 400 }), stops = [];
    for (const name of ['hall2U', 'hall3D', 'hall2D', 'car4']) lift.press(name);
    until(lift, 'all four stops', (l) => {
      const lamp = l.contacts.HU ? '▲' : l.contacts.HD ? '▼' : '', now = l.control.state === 'open' ? `${l.near + 1}${lamp}` : '';
      if (now && !(stops.at(-1) || '').startsWith(now[0])) stops.push(now);
      return stops.length === 4 && shut(l);
    }, 120);
    check(stops.join(' ') === '2▲ 4▼ 3▼ 2▼', stops.join(' '));
    check(!Object.keys(lift.callRelays).some((name) => lift.lit(name)), 'a call left');
    return stops.join(' ');
  });

  test('Two-speed: never both ways or both windings at once, and never off with the doors open, whatever is pressed', () => {
    const lift = start({ load: 900 }), names = [...Object.keys(lift.callRelays), 'doorOpen', 'doorClose'];
    let seed = 7, runs = 0;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 24000; ++k) {
      if (random() < 0.0025) lift.press(names[Math.floor(random() * names.length)]);
      const before = lift.contacts.RN;
      lift.advance(0.01);
      const c = lift.contacts, away = Math.abs(lift.h - Floors[lift.near]) > 3.2 * Inch;
      check(!(c.U && c.D) && !(c.UP && c.DN) && !(c['3'] && c['4']) && !(c['21'] && c['22']) && !(c['82U'] && c['82D']), 'two ways at once');
      check(!(away && (c['21'] || !lift.sim.doorsProved)), `doors open ${inches(lift.h - Floors[lift.near])} away`);
      check(lift.works.slipped < 0.1 && !lift.faults.length, lift.faults.join(', '));
      if (c.RN && !before) ++runs;
    }
    check(runs > 8, `only ${runs} runs`);
    return `${runs} runs`;
  });

  test('Two-speed: load it at a landing and it stays near it, or levels again with the doors open', () => {
    const lift = start();
    go(lift, 1);
    go(lift, 0);
    lift.hold('doorOpen', true);
    lift.configure({ load: 2500 * Pound });
    until(lift, 'the load', (l) => l.works.load > 2499 * Pound);
    lift.advance(4);
    check(level(lift, 0) && lift.control.state === 'open', `left at ${inches(lift.h)}`);
    // Far enough off, it is brought back on the slow winding.
    lift.works.hang(-2 * Inch);
    settle(lift, 'it to come back');
    check(level(lift, 0) && !lift.contacts['4'] && !lift.works.on, `left at ${inches(lift.h)}`);
    return `${inches(lift.h)} with a full load`;
  });

  for (const poles of [16, 24, 36]) test(`Two-speed: left off a floor, above it or below, it comes back to it, and doesn’t hunt, with a slow winding of ${poles} poles`, () => {
    let most = 0, moves = 0;
    for (const set of [{}, { spring: 0.8, soft: 0.2 }, { spring: 1.3 }]) for (const load of [0, 1125, 2500]) {
      const lift = start({ load });
      for (const [name, value] of Object.entries({ poles, ...set })) lift.adjust(name, value);
      go(lift, 1);
      for (const off of [-1.3, -0.5, 0.5, 1.3, ...(poles > 16 ? [-2, 2] : [])]) {
        const where = `${off} in. off with ${load} lb, ${JSON.stringify(set)}`, from = () => Math.abs(lift.h - Floors[1]);
        lift.works.hang(Floors[1] + off * Inch);
        lift.relevels = 0;
        // It may go by once, but not back and forth.
        let side = Math.sign(off), was = false, turned = 0;
        settle(lift, `it to be level, ${where}`, (l) => {
          if (l.contacts.RL && !was && Math.sign(l.h - Floors[1]) !== side) { side = -side; ++turned; }
          was = l.contacts.RL;
        });
        check(turned < 2, `${where}: it went by ${turned} times`);
        check(level(lift, 1), `${where}: ${inches(from())}`);
        most = Math.max(most, from());
        moves = Math.max(moves, lift.relevels);
      }
    }
    return `within ${inches(most)}, in ${moves} moves at most`;
  });

  test('Two-speed: the more poles its slow winding has, the slower it lands and the nearer level it stops, whatever it carries', () => {
    const All = [16, 20, 24, 36], spreads = All.map((poles) => {
      const stops = [0, 1250, 2500].flatMap((load) => {
        const lift = start({ load });
        lift.adjust('poles', poles);
        lift.controller.force('RL', 'out');
        return [2, 0].map((floor) => { const t = go(lift, floor), off = (lift.advance(2), t.way * (lift.h - Floors[floor])); rest(lift); return off; });
      });
      const mean = (Math.max(...stops) + Math.min(...stops)) / 2;
      check(Math.abs(mean) < 0.12 * Inch, `on ${poles} poles they are off to one side by ${inches(mean)}`);
      return Math.max(...stops.map(Math.abs));
    });
    check(spreads.every((v, k) => !k || v < spreads[k - 1]) && spreads[2] < 0.15 * Inch && spreads[0] < 0.42 * Inch, spreads.map(inches).join(', '));
    return `within ${spreads.map(inches).join(', ')} on ${All.join(', ')}`;
  });

  test('Two-speed: set for another speed it runs at that, with the vanes and the governor to suit, and stops as level', () => {
    const said = [];
    for (const full of [100, 125, 175]) {
      for (const load of [0, 2500]) {
        const lift = start({ load });
        lift.adjust('full', full);
        for (const floor of [3, 0]) {
          const t = go(lift, floor, 90);
          if (load === 2500 && floor) { check(Math.abs(t.top / Fpm - full) < 0.09 * full, `${fpm(t.top)} for ${full}`); said.push(fpm(t.top)); }
          check(t.top < lift.works.make.switchDown && !lift.faults.length, `${fpm(t.top)}, ${lift.faults.join()}`);
          check(Math.abs(t.stop) < 0.4 * Inch, `${full} fpm, ${load} lb: stopped ${inches(t.stop)} off`);
          check(t.gain < 2.2 && t.loss < 2.2, `${full} fpm, ${load} lb: ${t.gain.toFixed(2)} and ${t.loss.toFixed(2)} m/s²`);
          lift.advance(6);
          check(level(lift, floor, Near) && inStep(lift), `${full} fpm, ${load} lb: ${inches(lift.h - Floors[floor])} off`);
          rest(lift);
        }
      }
    }
    return said.join(', ');
  });

  test('Two-speed: with advance opening the doors start in the door zone, and only as it comes in', () => {
    const times = [false, true].map((advance) => {
      const lift = start(), all = [];
      lift.set('advance', advance);
      for (const floor of [2, 3, 1, 0]) {
        lift.press(`car${floor + 1}`);
        let zone = 0, moved = 0;
        until(lift, `floor ${floor + 1}`, (l) => {
          const off = Math.abs(l.h - Floors[l.near]);
          if (off > lift.constructor.Marks.DoorZone) check(l.sim.doorsProved || l.car.car[0] < 0.004, `open ${inches(off)} off a floor`);
          if (l.contacts.DO) check(l.contacts.DZ, 'told to open out of the zone');
          if (l.near === floor && l.contacts.DZ && !zone) zone = l.works.time;
          if (l.near === floor && zone && !moved && l.car.car[0] > 0.01) moved = l.works.time;
          return l.near === floor && opened(l);
        });
        until(lift, 'it to settle', still);
        check(level(lift, floor), `${inches(lift.h - Floors[floor])} off`);
        all.push(moved - zone);
        rest(lift);
      }
      return Math.max(...all);
    });
    check(times[1] < times[0] - 0.4, times.join(', '));
    return `${times.map((v) => v.toFixed(2)).join(' s, and ')} s with it`;
  });

  test('Two-speed: its adjusters do what they say', () => {
    const run = (set = {}, load = 1125, floor = 3) => { const lift = start({ load }); for (const [name, value] of Object.entries(set)) lift.adjust(name, value); return go(lift, floor); };
    const plain = run();
    check(run({ push: 0 }).gain > 1.1 * plain.gain && run({ push: 0 }).peak > 1.06 * plain.peak, 'starting resistors');
    check(run({ push: 1.2, accel: 3 }).time > run({ push: 1.2, accel: 0.2 }).time + 1 && run({ push: 1.2, accel: 3 }).peak < 0.85 * plain.peak, 'starting timers');
    check(run({ drag: 0 }).time > run({ drag: 0.5 }).time + 0.3, 'slowing resistors');
    check(run({ drag: 0.5, ease: 0.6 }).time < run({ drag: 0.5, ease: 0.2 }).time - 0.2, 'slowing timers');
    check(run({ slow: 1.25 }).slowAt > 1.15 * plain.slowAt && run({ slow: 1.25 }).time > plain.time, 'slowdown');
    check(run({ stop: 0.7 }).stop > plain.stop + 0.2 * Inch && run({ stop: 1.3 }).stop < plain.stop - 0.15 * Inch, 'stopping point');
    check(run({ poles: 16 }).levelSpeed > 1.3 * plain.levelSpeed && run({ poles: 16 }).time < plain.time && run({ poles: 36 }).levelSpeed < 0.8 * plain.levelSpeed, 'slow winding');
    check(run({ full: 175 }).top > 1.13 * plain.top && run({ full: 100 }).top < 0.72 * plain.top, 'full speed');
    check(run({ spring: 0.8 }).stop > plain.stop + 0.06 * Inch, 'brake springs');
    check(run({ soft: 0.2 }).stop > plain.stop + 0.06 * Inch, 'brake setting');
  });

  // At the ends of any of them, whatever it carries, it still finds its floor.
  for (const [name, { least, most }] of Object.entries(W.Adjusters)) test(`Two-speed: with ${W.Adjusters[name].name.toLowerCase()} at either end it finds its floors, empty and full`, () => {
    for (const value of [least, most]) for (const load of [0, 2500]) {
      const lift = start({ load });
      lift.adjust(name, value);
      for (const floor of [2, 0]) { go(lift, floor, 120); lift.advance(5); check(inStep(lift) && level(lift, floor) && lift.contacts.DZ, `${name} at ${value}, ${load} lb: ${inches(lift.h - Floors[floor])} off floor ${floor + 1}`); rest(lift); }
    }
  });

  test('Two-speed: however late and gently it slows, it doesn’t run on to a final limit', () => {
    let most = 0;
    for (const [full, poles] of [[150, 16], [150, 24], [175, 16], [175, 36], [100, 16]]) for (const load of [0, 2500]) {
      const lift = start({ load });
      for (const [name, value] of Object.entries({ full, poles, slow: 0.85, drag: W.Adjusters.drag.most, ease: W.Adjusters.ease.most, spring: 0.8, soft: 0.2 })) lift.adjust(name, value);
      const past = (l) => { most = Math.max(most, l.h - Top, -l.h); check(l.contacts['29'], `${full} fpm, ${poles} poles, ${load} lb: past the end by ${inches(Math.max(l.h - Top, -l.h))}`); };
      for (const floor of [3, 0]) { lift.press(`car${floor + 1}`); until(lift, `floor ${floor + 1}`, (l) => l.near === floor && l.contacts.DZ && still(l), 60, past); settle(lift, 'it to be level', past, 60); lift.press('doorOpen'); until(lift, 'its doors', opened, 10); rest(lift); }
    }
    return `${inches(most)} past at most`;
  });

  for (const set of [{ spring: 0.8, soft: 0.2 }, { spring: 0.8, soft: 0.2, stop: 0.7 }, { spring: 1.3, stop: 1.3 }, { spring: 0.8, soft: 0.2, slow: 0.85 }, { poles: 16, spring: 0.8, soft: 0.2, stop: 0.7 }, { poles: 16, spring: 1.3, stop: 1.3 }, { full: 175, poles: 36, slow: 0.85 }, { full: 175, poles: 16, slow: 0.85 }]) test(`Two-speed: set for ${Object.entries(set).map(([name, value]) => `${W.Adjusters[name].name.toLowerCase()} ${value}`).join(', ')}, it comes to rest level and opens, however it is loaded`, () => {
    let most = 0;
    for (const load of [0, 1125, 2500]) {
      const lift = start({ load });
      for (const [name, value] of Object.entries(set)) lift.adjust(name, value);
      for (const floor of [2, 0, 3]) {
        lift.press(`car${floor + 1}`);
        until(lift, `the doors at floor ${floor + 1}, ${load} lb, ${JSON.stringify(set)}`, (l) => l.near === floor && opened(l), 40);
        settle(lift, `it to be level at floor ${floor + 1}, ${load} lb, ${JSON.stringify(set)}`, (l) => check(l.contacts.DZ, `${JSON.stringify(set)}, ${load} lb: out of the zone`));
        check(inStep(lift), 'out of step');
        check(level(lift, floor), `${JSON.stringify(set)}, ${load} lb: left ${inches(lift.h - Floors[floor])} off`);
        most = Math.max(most, Math.abs(lift.h - Floors[floor]));
        rest(lift);
      }
    }
    return `within ${inches(most)}`;
  });

  test('Two-speed: its vanes moved in the middle of a run stay where they are until it is over', () => {
    for (const [name, from, to] of [['slow', W.Adjusters.slow.least, W.Adjusters.slow.most], ['slow', W.Adjusters.slow.most, W.Adjusters.slow.least], ['stop', 0.7, 1.3], ['stop', 1.3, 0.7], ['full', 100, 175], ['full', 175, 100], ['poles', 16, 36], ['poles', 36, 16]]) {
      const lift = start({ load: 1125 });
      lift.adjust(name, from);
      lift.press('car3');
      until(lift, 'it to come near', (l) => l.h > Floors[2] - 1.2);
      const { [name]: was } = lift.works.placed;
      lift.adjust(name, to);
      lift.advance(0.1);
      check(lift.works.placed[name] === was, `${name}: moved by the car`);
      arrive(lift, 2);
      rest(lift);
      check(lift.works.placed[name] === to, `${name}: not moved since`);
      check(inStep(lift) && !lift.faults.length, `${name}: ${lift.faults}`);
    }
  });

  // ---- What goes wrong. ----

  test('Two-speed: with a line fuse blown PP keeps it from starting, and stops it if it is running; put right it goes on', () => {
    const lift = start({ load: 1125, phase: true });
    lift.press('car3');
    lift.advance(20);
    check(!lift.contacts.PP && !lift.contacts['29'] && !lift.works.on && Math.abs(lift.h) < Inch, `at ${inches(lift.h)}`);
    check(lift.faults.some((f) => /fuse/.test(f)), lift.faults.join());
    lift.clearFaults();
    lift.press('car3');
    arrive(lift, 2, 90);
    const running = speeding({ load: 600 });
    running.configure({ phase: true });
    until(running, 'it to stop', still, 5);
    // Held in by hand it leaves the motor on two lines: standing, it can't start on
    // those, and cooks until its overload relay lets go.
    const held = start({ load: 1125, phase: true });
    held.controller.force('PP', 'in');
    held.press('car3');
    until(held, 'it to stall', (l) => l.works.on && l.status[0].startsWith('Stalled'), 30);
    until(held, 'the overload', (l) => !l.contacts.OCR4, 90);
    held.advance(0.2);
    check(!held.contacts['29'] && !held.works.on && Math.abs(held.h) < 14 * Inch, `at ${inches(held.h)}`);
    held.clearFaults();
    go(held, 2, 120);
    running.clearFaults();
    go(running, 1, 120);
  });

  test('Two-speed: with its slow winding open it is not slowed, and the limits and the brake stop it', () => {
    const lift = start({ slowWinding: true });
    lift.press('car4');
    let most = 0;
    for (let k = 0; k < 3000; ++k) { lift.advance(0.01); most = Math.max(most, lift.h - Top); }
    check(most < T.Overhead, `ran ${inches(most)} past the top`);
    check(lift.faults.some((f) => /winding/.test(f)), 'it says nothing');
    lift.clearFaults();
    go(lift, 1, 150);
    check(level(lift, 1) && !lift.faults.length, lift.faults.join());
    return `${inches(most)} past the top landing`;
  });

  test('Two-speed: a stop switch or a lost supply at full speed stops it on the brake, and it goes on after', () => {
    for (const what of ['carStop', 'power']) {
      const lift = speeding({ load: 1125 }), from = lift.h;
      lift.set(what, what === 'carStop');
      until(lift, 'the stop', still);
      const slid = lift.h - from;
      check(slid > 0.15 && slid < 1.2, `${what}: ${slid} m`);
      lift.advance(2);
      lift.set(what, what !== 'carStop');
      until(lift, 'a floor', (l) => l.contacts.DZ && still(l), 90);
      go(lift, 0, 90);
    }
  });

  test('Two-speed: the brake holds 125% of the load with its springs let off, and oiled as well it doesn’t hold half as much again', () => {
    const drop = (spring, load, lining = 0) => { const lift = start({ load, lining }); lift.adjust('spring', spring); lift.set('power', false); lift.works.hang(5); lift.advance(3); return 5 - lift.h; };
    const all = [drop(1, 3125), drop(0.8, 3125), drop(0.8, 4100, 1)];
    check(all[0] < 0.5 * Inch && all[1] < 0.5 * Inch && all[2] > 4 * Inch, all.map(inches).join(', '));
    return all.map(inches).join(', ');
  });

  test('Two-speed: with the ropes parted, its governor trips by 210 fpm and the safeties stop it', () => {
    const lift = start({ load: 1125 }), { works: y } = lift;
    go(lift, 3);
    rest(lift);
    lift.configure({ ropes: true });
    let openedAt = 0, tripped = 0, at = 0;
    for (let k = 0; k < 4000 && !(y.wedges === 1 && y.v === 0); ++k) {
      lift.advance(0.004);
      if (y.governorOpen && !openedAt) openedAt = -y.v;
      if (y.jaws && !tripped) { tripped = -y.v; at = y.h; }
    }
    check(y.wedges === 1 && y.v === 0, 'the safeties did not stop it');
    check(Math.abs(openedAt - Make.switchDown) < 0.12 && Math.abs(tripped - Make.trip) < 0.12, `switch ${fpm(openedAt)}, trip ${fpm(tripped)}`);
    const slid = at - lift.h;
    check(slid > 3 * Inch && slid < 24 * Inch, `slid ${inches(slid)}`);
    lift.clearFaults();
    lift.advance(1);
    check(!lift.faults.length, lift.faults.join());
    go(lift, 1, 90);
    return `switch ${fpm(openedAt)}, jaws ${fpm(tripped)}, slid ${inches(slid)}`;
  });

  test('Two-speed: safeties set by hand let go once the car is run up off them', () => {
    const lift = start({ load: 500 });
    go(lift, 3);
    rest(lift);
    lift.press('car1');
    until(lift, 'it to go down', (l) => l.v < -0.6);
    lift.tripGovernor();
    until(lift, 'it to stop', (l) => l.works.wedges > 0 && still(l));
    lift.set('mode', 'inspection');
    lift.resetGovernor();
    lift.resetPlank();
    lift.hold('up', true);
    until(lift, 'the wedges to let go', (l) => l.works.wedges === 0);
    lift.hold('up', false);
    lift.set('mode', 'auto');
    check(!lift.faults.length, lift.faults.join(', '));
    go(lift, 1, 90);
  });

  test('Two-speed: with 39P blocked, so that it finds no stop, the terminal switch puts it on its slow winding and it stops at the end', () => {
    const lift = start();
    lift.controller.force('39P', 'out');
    lift.press('car2');
    until(lift, 'the top', (l) => l.h > Top - 0.2);
    let most = 0;
    for (let k = 0; k < 300; ++k) { lift.advance(0.01); most = Math.max(most, lift.h - Top); }
    check(most < 5.4 * Inch && !lift.works.pastEnd, `ran ${inches(most)} past`);
    lift.advance(40);
    lift.clearFaults();
    go(lift, 1, 120);
    go(lift, 0, 90);
    return `ran ${inches(most)} past the top landing`;
  });

  for (const name of ['1', '2', '3', '4', '32', '34', '35', '4T', '12T', '16T', 'RL', 'LU', 'LD', 'DZ', 'NB', 'NDS', '290']) test(`Two-speed: with ${name} held in or out it comes to no harm, and freed it goes on`, () => {
    for (const how of ['in', 'out']) {
      const lift = start({ load: 900 });
      lift.press('car4');
      lift.advance(5);
      lift.controller.force(name, how);
      lift.advance(25);
      const c = lift.contacts;
      check((name === '1' || name === '2' || !(c.U && c.D)) && (name === '3' || name === '4' || !(c['3'] && c['4'])), `${name} ${how}: two at once`);
      check(lift.h > -T.Runby - T.BufferStroke - 0.02 && lift.h < Top + T.Overhead, `${name} ${how}: at ${lift.h}`);
      lift.clearFaults();
      lift.advance(1);
      check(!lift.faults.length, `${name} ${how}: ${lift.faults.join()}`);
      lift.press('car2');
      until(lift, `the second floor, after ${name} was held ${how}`, (l) => l.near === 1 && l.contacts.DZ && still(l) && !l.contacts['302'] && !l.pressed.car2, 150);
      check(level(lift, 1), `${name} ${how}: ${inches(lift.h - Floors[1])} off`);
    }
  });

  for (const [what, wrong] of Object.entries({ 'parted ropes': { ropes: true }, 'worn grooves': { grooves: 1, load: 2500 * Pound }, 'oil on the brake': { lining: 1 }, 'a stuck brake': { brakeStuck: true }, 'an open brake coil': { brakeCoil: true }, 'a blown fuse': { phase: true }, 'an open winding': { slowWinding: true }, 'the selector’s motor open': { screw: true }, 'a sticking notching switch': { sticks: true } })) test(`Two-speed: after ${what}, however long, Clear faults puts it back in service`, () => {
    for (const long of [12, 150]) {
      const lift = speeding({ load: 700 });
      lift.configure(wrong);
      lift.advance(long / 2);
      lift.press('car1');
      lift.advance(long / 2);
      check(lift.faults.length, `${JSON.stringify(wrong)} is no fault`);
      lift.clearFaults();
      lift.advance(0.4);
      check(!lift.faults.length, `left: ${lift.faults.join(', ')}`);
      go(lift, 1, 120);
      check(level(lift, 1), `${JSON.stringify(wrong)}: ${inches(lift.h - Floors[1])} off`);
    }
  });

  // ---- How else it is run. ----

  test('Two-speed: inspection runs it on its slow winding, and access only as far as it should', () => {
    const lift = start({ load: 200 });
    lift.set('mode', 'inspection');
    lift.hold('up', true);
    lift.advance(9);
    check(lift.v > 20 * Fpm && lift.v < 32 * Fpm && lift.contacts['3'] && !lift.contacts['4'], `${fpm(lift.v)} on inspection`);
    lift.hold('up', false);
    lift.advance(1.5);
    check(still(lift) && lift.v < 0.01, 'did not stop');
    lift.set('mode', 'auto');
    go(lift, 3, 90);
    rest(lift);
    lift.set('mode', 'access4');
    lift.hold('key4', true);
    lift.hold('pry4', true);
    until(lift, 'the door to be held open', (l) => l.accessHeld, 20);
    lift.hold('down', true);
    until(lift, 'the car’s top at the landing', (l) => l.h < Top - 1.9, 40);
    lift.advance(3);
    check(lift.h > Top - 2.6 && still(lift), `went on to ${Top - lift.h} m down`);
  });

  test('Two-speed: fire service recalls it, and phase II runs it from the car; independent service waits for a finger', () => {
    const lift = speeding({ load: 300 });
    lift.press('hall2U');
    lift.set('fire', 'on');
    arrive(lift, 0, 90);
    lift.advance(6);
    check(opened(lift), 'did not wait open');
    lift.set('fire2', 'on');
    lift.advance(0.2);
    lift.press('car3');
    lift.advance(0.3);
    lift.hold('doorClose', true);
    until(lift, 'the third floor', (l) => l.near === 2 && l.contacts.DZ && still(l));
    lift.hold('doorClose', false);
    lift.advance(4);
    check(!lift.contacts.DO, 'opened by itself');
    lift.set('fire2', 'off');
    lift.set('fire', 'reset');
    lift.advance(0.2);
    lift.set('fire', 'off');
    until(lift, 'normal service', (l) => !l.contacts.FS);
    go(lift, 1, 90);
    rest(lift);
    lift.set('mode', 'independent');
    lift.press('doorOpen');
    arrive(lift, 1);
    lift.press('car3');
    lift.advance(8);
    check(opened(lift), 'shut by itself');
    lift.hold('doorClose', true);
    until(lift, 'it to go', (l) => l.contacts.RN);
    lift.hold('doorClose', false);
    arrive(lift, 2);
  });

  // ---- The selector. ----

  test('Two-speed: the selector is notched one floor for each vane, and keeps its place, however the vanes are set', () => {
    const lift = start();
    let notches = 0;
    for (const slow of [1, 1.25, 0.85]) {
      lift.adjust('slow', slow);
      for (const floor of [1, 2, 3, 1, 0, 2, 0, 3, 2, 1, 0]) {
        const from = lift.near, was = lift.controller.by['82U'].operations + lift.controller.by['82D'].operations;
        go(lift, floor);
        const n = lift.controller.by['82U'].operations + lift.controller.by['82D'].operations - was;
        check(inStep(lift) && level(lift, floor), `at ${lift.selector.floor + 1}, not ${floor + 1}, or ${inches(lift.h - Floors[floor])} off, set for ${slow}`);
        check(n === Math.abs(floor - from), `${n} notches from ${from + 1} to ${floor + 1}`);
        notches += n;
      }
    }
    return `${notches} notches`;
  });

  test('Two-speed: without NDS the selector runs on past its floor, and 290 has the car go down to have it put right', () => {
    const lift = start();
    go(lift, 3);
    rest(lift);
    lift.controller.force('NDS', 'out');
    lift.press('car2');
    let out = false, lowest = 99;
    for (let t = 0; t < 60; t += 0.02) { lift.advance(0.02); if (!lift.contacts['290']) out = true; lowest = Math.min(lowest, lift.h); }
    check(out || lift.near !== 1 || !inStep(lift), 'it made no difference');
    lift.clearFaults();
    lift.advance(1);
    go(lift, 1, 150);
    check(inStep(lift) && level(lift, 1), 'not put right');
  });

  test('Two-speed: with 82U blocked the selector stays where it was, and the car opens nowhere but there', () => {
    const lift = start(), ends = new Set();
    lift.controller.force('82U', 'out');
    lift.press('car2');
    until(lift, 'it to have been to the top and back', () => ends.size > 1, 120, (l) => {
      if (still(l) && level(l, l.near, 3.1) && (l.near === 3) === !(ends.size % 2)) ends.add(l.works.time);
      check(!l.contacts['21'] || l.near === 0, `its doors opened at floor ${l.near + 1}`);
      check(l.selector.floor === 0, 'the selector moved');
    });
    lift.controller.force('82U', '');
    until(lift, 'the second floor', (l) => l.near === 1 && opened(l), 120);
    check(inStep(lift) && level(lift, 1), 'not put right');
  });

  test('Two-speed: stopped between floors or run by hand, it has its selector put right before it answers', () => {
    const lift = speeding();
    lift.set('carStop', true);
    until(lift, 'it to stop', still);
    // With a call ahead it goes on, still in step.
    lift.set('carStop', false);
    arrive(lift, 3);
    check(inStep(lift), 'lost count on the way');
    rest(lift);
    // With the only call at the landing it was slowing for, it goes home first.
    lift.press('car2');
    until(lift, 'it to slow', (l) => l.contacts['34']);
    lift.set('carStop', true);
    until(lift, 'it to stop', still);
    lift.set('carStop', false);
    let lowest = 9;
    until(lift, 'the second floor', (l) => { lowest = Math.min(lowest, l.h); return l.near === 1 && opened(l); }, 90);
    check(lowest < 0.02 && inStep(lift), `went down to ${lowest} m`);
    rest(lift);
    // Back from inspection, part of the way to another floor and back again.
    lift.set('mode', 'inspection');
    lift.hold('up', true);
    lift.advance(9);
    lift.hold('up', false);
    lift.advance(1);
    lift.set('mode', 'auto');
    check(lift.h > Floors[1] + 0.5, 'it did not move');
    lift.press('car3');
    until(lift, 'it to home', (l) => l.near === 0 && inStep(l) && l.contacts['290'], 60);
    arrive(lift, 2);
    check(inStep(lift), 'not in step');
  });
};
