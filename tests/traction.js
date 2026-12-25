'use strict';

// The traction elevator put through its paces: its machinery against the
// code's figures, ordinary trips, and everything that can go wrong, with each
// of its selectors.
const TractionTests = ({ test: run, check }) => {
  for (const [selector, title] of [['stepper', 'Traction'], ['pie', 'Pie plate'], ['screw', 'Screw drive']]) {
    const test = (name, body) => run(name.replace(/^Traction/, title), body);
    // What has nothing to do with the selector is tried with the first alone.
    SelectorRuns({ test, once: selector === 'stepper' ? test : () => {}, check, selector });
  }
};
const SelectorRuns = ({ test, once, check, selector }) => {
  const T = Traction, { Inch, Fpm, Pound, Foot, Gravity } = T, Floors = T.heights(4), Top = Floors[3], Rated = T.RatedSpeed, Full = T.Adjusters.full.set * Fpm;
  const inches = (v) => `${(v / Inch).toFixed(2)} in.`, fpm = (v) => `${(v / Fpm).toFixed(0)} fpm`;

  // What can be wrong with this selector.
  const Wrongs = { stepper: ['pawl'], pie: ['magnet', 'stuck', 'finger'], screw: ['screw', 'pawl'] }[selector];

  const start = ({ load = 0, kind = 'center', ...settings } = {}) => {
    const lift = new TractionLift(kind, 4, selector);
    lift.works.configure({ ...settings, load: load * Pound });
    lift.reset();
    lift.advance(0.2);
    return lift;
  };
  const until = (lift, what, so, most = 60) => {
    const from = lift.works.time;
    while (!so(lift)) {
      check(lift.works.time - from < most, `waited ${most} s for ${what}: ${lift.status[0]}, in: ${lift.controller.relays.filter((r) => r.in).map((r) => r.name).join(' ')}`);
      lift.advance(0.02);
    }
    return lift.works.time - from;
  };
  const opened = (l) => l.control.state === 'open' && l.car.hatch[0] > 0.9 * l.car.entrance.bumper;
  const shut = (l) => l.sim.doorsProved && l.control.state === 'closed';
  const still = (l) => Math.abs(l.v) < 0.002 && !l.contacts.P;
  const arrive = (lift, floor) => {
    until(lift, `the doors at floor ${floor + 1}`, (l) => l.near === floor && opened(l));
    until(lift, `the car to settle at floor ${floor + 1}`, still);
    return lift.last;
  };
  const go = (lift, floor) => { lift.press(`car${floor + 1}`); return arrive(lift, floor); };
  const rest = (lift) => until(lift, 'the doors to shut', (l) => shut(l) && still(l));
  const level = (l, floor, slack = 0.45) => Math.abs(l.h - Floors[floor]) < slack * Inch;
  // On its way to the top at full speed.
  const speeding = (settings) => {
    const lift = start(settings);
    lift.press('car4');
    until(lift, 'full speed', (l) => l.h > 5);
    check(lift.v > 0.9 * Full, `only ${fpm(lift.v)}`);
    return lift;
  };

  once('Traction: its figures are within California’s rules for a 300 fpm car', () => {
    check(T.SwitchSpeed <= 355 * Fpm + 1e-9 && T.TripSpeed >= 1.15 * Rated && T.TripSpeed <= 395 * Fpm + 1e-9, 'governor');
    check(T.Adjusters.full.least === 100 && T.Adjusters.full.most * Fpm === Rated, 'speeds');
    check(T.BufferStroke >= (1.15 * Rated) ** 2 / (2 * Gravity) && T.Runby <= 24 * Inch, 'buffers');
    check(2 * T.SheaveRadius >= 40 * T.RopeDiameter, 'sheave');
    const factor = (T.Ropes * 14500 * Pound) / (T.CarMass + T.Capacity + T.Ropes * 0.36 * Pound / Foot * new T().carRopes);
    check(factor > 9.5, `rope factor of safety ${factor}`);
    return `ropes ${factor.toFixed(1)} times as strong as they need to be`;
  });

  for (const load of [0, 1125, 2500])
    test(`Traction, ${load ? `${load} lb` : 'an empty car'}: on speed, leveling, and stopping level, up and down`, () => {
      const lift = start({ load }), notes = [];
      for (const floor of [3, 1, 2, 0]) {
        const t = go(lift, floor), long = t.gone > 1.5 * T.Pitch;
        check(t.top > 0.95 * Full && t.top < 1.04 * Full, `top speed ${fpm(t.top)}`);
        check(t.levelSpeed > 18 * Fpm && t.levelSpeed < 45 * Fpm, `leveling at ${fpm(t.levelSpeed)}`);
        check(level(lift, floor), `stopped ${inches(t.stop)} off`);
        check(lift.relevels === 0, 'releveled');
        check(t.slipped < 0.002 && t.peak < 2.4 * T.RatedCurrent, `slipped ${t.slipped}, ${t.peak} A`);
        check(t.gain < 2 && t.loss < 2.6, `${t.gain.toFixed(2)} and ${t.loss.toFixed(2)} m/s²`);
        if (long) notes.push(`${t.way > 0 ? 'up' : 'down'} ${t.time.toFixed(1)} s, ${fpm(t.top)}, stop ${inches(t.stop)}`);
        rest(lift);
      }
      return notes.join('; ');
    });

  test('Traction: at any speed from 100 to 300 fpm it slows in good time, and stops level', () => {
    const notes = [];
    for (const full of [100, 150, 250, 300]) {
      let quick = 0, hard = 0, longest = 0;
      for (const load of [0, 2500]) {
        const lift = start({ load });
        lift.adjust('full', full);
        for (const floor of [2, 3, 0]) {
          const t = go(lift, floor), said = `${full} fpm, ${load} lb, to ${floor + 1}`;
          check(t.top > 0.88 * full * Fpm && t.top < 1.05 * full * Fpm, `${said}: top speed ${fpm(t.top)}`);
          check(level(lift, floor) && lift.relevels === 0, `${said}: stopped ${inches(t.stop)} off`);
          check(t.levelAt < 75 * Fpm && t.loss < 1.6, `${said}: into leveling at ${fpm(t.levelAt)}, ${t.loss.toFixed(2)} m/s²`);
          const ideal = t.gone / (full * Fpm);
          check(t.time < ideal + 9, `${said}: took ${t.time} s`);
          quick = Math.max(quick, t.levelAt);
          hard = Math.max(hard, t.loss);
          longest = Math.max(longest, t.time - ideal);
          rest(lift);
        }
      }
      notes.push(`${full}: into leveling at ${fpm(quick)}, ${hard.toFixed(1)} m/s², ${longest.toFixed(1)} s over`);
    }
    return notes.join('; ');
  });

  test('Traction: every kind of door goes with it', () => {
    for (const kind of ['center', 'single', 'two']) {
      const lift = start({ kind });
      go(lift, 1);
      check(level(lift, 1), kind);
      rest(lift);
    }
  });

  test('Traction: calls are answered in order, up and then down', () => {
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

  test('Traction: a call from where it stands opens the doors, and its button is lit until then', () => {
    const lift = start();
    lift.press('hall1U');
    lift.advance(0.1);
    check(lift.lit('hall1U'), 'not lit');
    arrive(lift, 0);
    check(!lift.lit('hall1U'), 'still lit');
    check(Math.abs(lift.h) < 0.5 * Inch, 'it moved');
  });

  test('Traction: never both ways at once, and never off with the doors open, whatever is pressed', () => {
    const lift = start({ load: 900 }), names = [...Object.keys(lift.callRelays), 'doorOpen', 'doorClose'];
    let seed = 7, runs = 0;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 24000; ++k) {
      if (random() < 0.0025) lift.press(names[Math.floor(random() * names.length)]);
      const before = lift.contacts.RN;
      lift.advance(0.01);
      const c = lift.contacts, away = Math.abs(lift.h - Floors[lift.near]) > 3 * Inch;
      check(!(c.U && c.D) && !(c.UP && c.DN) && !(c.Y && c.Δ), 'two ways at once');
      check(!(away && (c.DO || !lift.sim.doorsProved)), `doors open ${inches(lift.h - Floors[lift.near])} away`);
      check(lift.works.slipped < 0.02 && !lift.faults.length, lift.faults.join(', '));
      if (c.RN && !before) ++runs;
    }
    check(runs > 8, `only ${runs} runs`);
    return `${runs} runs`;
  });

  test('Traction: the set starts on star, runs on delta, and stops a while after the last call', () => {
    const lift = start(), kinds = [];
    lift.press('car2');
    until(lift, 'the run', (l) => { if (kinds.at(-1) !== l.controller.motor) kinds.push(l.controller.motor); return l.contacts.RN; });
    check(kinds.join(' ').includes('wye off delta'), kinds.join(' '));
    check(lift.works.set > 0.95 * T.SetSpeed && lift.works.setReady > 0.9, 'not up to speed');
    arrive(lift, 1);
    rest(lift);
    const ran = until(lift, 'the set to stop', (l) => !l.contacts.MG, 90);
    check(ran > 40 && ran < 50, `${ran} s`);
    until(lift, 'it to come to rest', (l) => l.atRest, 90);
  });

  test('Traction: load it at a landing, and it levels again with the doors open', () => {
    const lift = start({ load: 0 });
    go(lift, 1);
    go(lift, 0);
    lift.hold('doorOpen', true);
    const before = lift.h;
    lift.configure({ load: 2500 * Pound });
    let low = 0;
    until(lift, 'the load', (l) => { low = Math.min(low, l.h); return l.works.load > 2499 * Pound; });
    lift.advance(4);
    check(lift.relevels > 0 && low < -0.3 * Inch, `sank ${inches(low)}, ${lift.relevels} relevels`);
    check(level(lift, 0) && lift.control.state === 'open', `left at ${inches(lift.h)}`);
    return `sank ${inches(low - before)} on its ropes`;
  });

  once('Traction: the brake holds 125% of the load, and with its springs let off it does not', () => {
    const lift = start({ load: 3125 });
    lift.works.hang(5);
    lift.advance(3);
    check(Math.abs(lift.h - 5) < 0.5 * Inch, `moved ${inches(lift.h - 5)}`);
    const loose = start({ load: 3125 });
    loose.adjust('spring', 0.3);
    loose.works.hang(5);
    loose.advance(2);
    check(loose.h < 4.8, `held at ${loose.h}`);
  });

  test('Traction: a stop switch thrown at full speed stops it on the brake, in a few feet', () => {
    const lift = speeding({ load: 1125 }), from = lift.h;
    lift.set('carStop', true);
    until(lift, 'the stop', still);
    const slid = lift.h - from;
    check(slid > 0.4 && slid < 2, `${slid} m`);
    lift.set('carStop', false);
    arrive(lift, 3);
    return `${(slid / Foot).toFixed(1)} ft`;
  });

  test('Traction: with the ropes parted, the governor trips and the safeties stop it', () => {
    const lift = start({ load: 1125 });
    go(lift, 3);
    rest(lift);
    lift.configure({ ropes: true });
    let opened = 0, tripped = 0, at = 0;
    const { works: y } = lift;
    for (let k = 0; k < 4000 && !(y.wedges === 1 && y.v === 0); ++k) {
      lift.advance(0.004);
      if (y.governorOpen && !opened) opened = -y.v;
      if (y.jaws && !tripped) { tripped = -y.v; at = y.h; }
    }
    check(y.wedges === 1 && y.v === 0, 'the safeties did not stop it');
    check(Math.abs(opened - T.SwitchSpeed) < 0.12 && Math.abs(tripped - T.TripSpeed) < 0.12, `switch ${fpm(opened)}, trip ${fpm(tripped)}`);
    const slid = at - lift.h;
    check(slid > 8 * Inch && slid < 33 * Inch, `slid ${inches(slid)}`);
    lift.advance(3);
    check(lift.v === 0 && lift.h > 9, 'did not hold');
    return `switch ${fpm(opened)}, jaws ${fpm(tripped)}, slid ${inches(slid)}`;
  });

  test('Traction: safeties set by hand let go once the car is run up off them', () => {
    const lift = start({ load: 500 });
    go(lift, 3);
    rest(lift);
    lift.press('car1');
    until(lift, 'it to go down', (l) => l.v < -1);
    lift.tripGovernor();
    until(lift, 'it to stop', (l) => l.works.wedges > 0 && still(l));
    lift.set('mode', 'inspection');
    lift.hold('up', true);
    lift.advance(4);
    check(lift.works.wedges > 0, 'it moved with its switches open');
    lift.resetGovernor();
    lift.resetPlank();
    until(lift, 'the wedges to let go', (l) => l.works.wedges === 0);
    lift.hold('up', false);
    lift.set('mode', 'auto');
    check(!lift.faults.length, lift.faults.join(', '));
    go(lift, 1);
  });

  once('Traction: both buffers bring it to rest at about gravity', () => {
    const notes = [];
    for (const [load, way] of [[2500, -1], [0, 1]]) {
      const y = new Traction();
      y.configure({ load: load * Pound });
      y.reset();
      const run = (seconds, inputs, each = () => {}) => { for (let k = 0; k < seconds * 1000; ++k) { y.step(1e-3, { set: 'delta', speed: 0, loop: true, field: true, brake: true, ...inputs }); each(); } };
      run(4, { loop: false, brake: false });
      y.hang(way < 0 ? 5 : Top - 5);
      let met = 0, since = 0, stopped = 0;
      const buffer = way < 0 ? 'carBuffer' : 'counterBuffer', speed = way < 0 ? 'v' : 'counterV';
      run(6, { speed: way * Rated }, () => {
        if (!met && y[buffer] > 0) { met = -y[speed]; since = y.time; }
        if (met && !stopped && y[speed] > -0.1) stopped = y.time;
      });
      const pull = met / (stopped - since);
      check(met > 0.9 * Rated && pull < 1.1 * Gravity && y[buffer] < T.BufferStroke + 0.02, `${fpm(met)}, ${pull} m/s², ${inches(y[buffer])}`);
      notes.push(`${way < 0 ? 'car' : 'counterweight'} ${(pull / Gravity).toFixed(2)} g`);
    }
    return notes.join(', ');
  });

  once('Traction: worn grooves let the ropes slip under load', () => {
    const lift = start({ load: 2500, grooves: 1 });
    lift.advance(3);
    check(lift.works.slipped > 0.1 && lift.h < -4 * Inch, `slipped ${lift.works.slipped}`);
    check(lift.faults.includes('past the final limit'), lift.faults.join(', '));
  });

  test('Traction: with the stop relay blocked, the terminal switches slow it and the limit stops it', () => {
    const lift = start();
    lift.controller.force('ST', 'out');
    lift.press('car2');
    until(lift, 'the top', (l) => l.h > Top - 0.2);
    let most = 0;
    for (let k = 0; k < 300; ++k) { lift.advance(0.01); most = Math.max(most, lift.h - Top); }
    check(most < 4.5 * Inch && !lift.works.pastEnd, `ran ${inches(most)} past`);
    // The limit lets go of the run, and it sets off back for its call, past it
    // again until the relay is freed.
    until(lift, 'it to go back', (l) => l.h < 0.5, 40);
    lift.advance(60);
    lift.controller.force('ST', '');
    until(lift, 'its call to be answered', (l) => !l.contacts['2C'] && l.contacts.OL && l.near === 1, 60);
    go(lift, 0);
    return `ran ${inches(most)} past the top landing`;
  });

  test('Traction: with the full field relay held in, the final limit and the buffer stop it', () => {
    const lift = start();
    lift.controller.force('3A', 'in');
    lift.press('car4');
    until(lift, 'the final', (l) => !l.contacts.SAF);
    lift.advance(4);
    check(lift.works.pastEnd && lift.h < Top + T.Overhead && lift.works.counterBuffer > 0, `${inches(lift.h - Top)}`);
    // Let down again by hand.
    lift.hold('windDown', true);
    until(lift, 'it to be wound down', (l) => Math.abs(l.h - Top) < Inch, 90);
    lift.release();
    lift.controller.force('3A', '');
    go(lift, 2);
  });

  for (const [name, make] of [...['stepper', 'pie', 'screw'].map((s) => [s, () => new TractionLift('center', 4, s)]), ['computer', () => new TractionComputerLift('center', 4)]])
    once(`Traction: the handwheel winds the car either way from a landing in service, and it goes back into service, ${name}`, () => {
      const least = [];
      for (const load of [0, 2500]) for (const way of [1, -1]) {
        const lift = make();
        lift.works.configure({ load: load * Pound });
        lift.reset();
        lift.press('car2');
        until(lift, 'the second floor, its doors shut', (l) => l.near === 1 && still(l) && l.control.state === 'closed' && l.works.time > 8, 90);
        const from = lift.h, what = way > 0 ? 'windUp' : 'windDown';
        lift.hold(what, true);
        let fought = 0;
        for (let k = 0; k < 10000; ++k) { lift.step(1e-3); fought += lift.contacts.BK; }
        const gone = way * (lift.h - from);
        least.push(gone);
        check(gone > 0.45 && !fought, `${gone.toFixed(2)} m ${what} with ${load} lb, the machine run for ${fought} ms`);
        check(/^Being wound/.test(lift.status[0]) && !lift.contacts.SAF, lift.status[0]);
        lift.release();
        lift.advance(3);
        check(lift.contacts.SAF && !lift.faults.length, `then ${lift.faults}`);
        lift.press('car3');
        until(lift, 'the third floor', (l) => l.near === 2 && l.control.state === 'open' && still(l), 120);
      }
      return `at least ${Math.min(...least).toFixed(2)} m in 10 s`;
    });

  once('Traction: hands take hold of the machine only once it stops', () => {
    for (const lift of [new TractionLift('center', 4), new TractionComputerLift('center', 4)]) {
      lift.press('car3');
      until(lift, 'it to be under way', (l) => l.works.v > 0.5);
      for (const what of ['windDown', 'lever']) {
        lift.hold(what, true);
        lift.advance(0.5);
        check(lift.contacts.SAF && lift.works.v > 0.5 && !/wound/.test(lift.status[0]), `${what}: ${lift.status[0]}`);
        lift.release();
      }
      lift.hold('windDown', true);
      until(lift, 'the third floor', (l) => Math.abs(l.h - l.floors[2]) < 0.05 && !l.contacts.BK, 60);
      lift.advance(8);
      check(lift.manned && lift.h < lift.floors[2] - 0.3, `at ${lift.h - lift.floors[2]}`);
    }
  });

  test('Traction: an open field or a lost supply each stop it, and mended it goes on', () => {
    for (const fault of ['motorField', 'power']) {
      const lift = speeding({ load: 600 }), from = lift.h;
      const set = (on) => (fault === 'power' ? lift.set('power', !on) : lift.configure({ [fault]: on }));
      set(true);
      until(lift, `it to stop, ${fault}`, still);
      check(lift.h - from < 2.4, `${fault}: ran on ${lift.h - from} m`);
      lift.advance(2);
      if (fault === 'power') set(false);
      else lift.clearFaults();
      until(lift, `a floor, ${fault}`, (l) => l.contacts.LV && still(l));
      go(lift, 0);
    }
  });

  test('Traction: without its suicide circuit the generator’s leftover field creeps the car', () => {
    const crept = [false, true].map((suicide) => {
      const lift = start({ suicide, brakeStuck: true, load: 1125 });
      go(lift, 1);
      return lift.relevels;
    });
    check(crept[1] > crept[0], crept.join(', '));
  });

  test('Traction: the longer its motor waits for its power, the further it drifts as the brake lifts', () => {
    const said = [];
    // Empty the counterweight takes it up, and full it sinks.
    for (const [load, call] of [[0, 0], [2500, 2]]) {
      const drifts = [-0.5, 0, 0.2, 0.5].map((wait) => {
        const lift = start({ load });
        lift.adjust('wait', wait);
        go(lift, 1);
        rest(lift);
        const { back } = go(lift, call);
        check(level(lift, call) && !lift.faults.length, `${wait} s: ${lift.faults.join(', ') || lift.status[0]}`);
        return back;
      });
      check(drifts[0] < 0.05 * Inch && drifts[1] < 0.05 * Inch, `${inches(drifts[1])} with no wait`);
      check(drifts[2] > 0.5 * Inch && drifts[3] > 2 * drifts[2] && drifts[3] < 6 * Inch, drifts.map(inches).join(', '));
      said.push(drifts.slice(1).map(inches).join(', '));
    }
    return said.join('; ');
  });

  test('Traction: the wait for its power never rolls it past a final limit, whatever it carries', () => {
    for (const [load, from, to] of [[3125, 0, 1], [2500, 0, 1], [0, 3, 2]]) {
      const lift = start({ load });
      lift.adjust('wait', T.Adjusters.wait.most);
      if (from) go(lift, from);
      rest(lift);
      go(lift, to);
      check(level(lift, to, 0.6) && !lift.faults.length, `${load} lb: ${lift.faults.join(', ') || lift.status[0]}`);
    }
  });

  test('Traction: with no series field it stalls and says so, and goes on once that is put back', () => {
    const lift = start({ load: 0 });
    lift.adjust('series', 0);
    lift.press('car4');
    lift.advance(35);
    lift.press('car1');
    lift.advance(60);
    check(lift.status[0].startsWith('Stalled'), lift.status[0]);
    lift.adjust('series', T.Adjusters.series.set);
    until(lift, 'the first floor', (l) => l.contacts.LV && still(l), 30);
    check(level(lift, 0) && !lift.status[0].startsWith('Stalled'), lift.status[0]);
  });

  test('Traction: no fault leaves it stuck, however long it goes on', () => {
    const wrong = { brakeCoil: true, brakeStuck: true, motorField: true, generatorField: true, suicide: true, wear: 1, ...Object.fromEntries(Wrongs.map((name) => [name, true])) };
    for (const [fault, how] of Object.entries(wrong)) {
      const lift = start({ load: 1125, [fault]: how });
      lift.press('car3');
      lift.advance(150);
      lift.press('car1');
      lift.advance(20);
      lift.clearFaults();
      check(!lift.faults.length, `${fault}: ${lift.faults.join(', ')}`);
      until(lift, `it to be ready, ${fault}`, (l) => l.contacts.LV && still(l), 120);
      go(lift, 1);
    }
  });

  test('Traction: fire service recalls it to the first floor, or the second, and phase II runs it from the car', () => {
    const lift = speeding({ load: 300 });
    lift.press('hall2U');
    lift.set('fire', 'on');
    arrive(lift, 0);
    lift.advance(6);
    check(opened(lift), 'did not wait open');
    lift.set('fire2', 'on');
    lift.advance(0.2);
    lift.press('car3');
    lift.advance(0.3);
    lift.hold('doorClose', true);
    until(lift, 'the third floor', (l) => l.near === 2 && l.contacts.LV);
    lift.hold('doorClose', false);
    lift.advance(4);
    check(!lift.contacts.DO, 'opened by itself');
    lift.set('fire2', 'off');
    lift.set('fire', 'off');
    arrive(lift, 0);
    lift.set('fire', 'reset');
    lift.advance(0.2);
    lift.set('fire', 'off');
    until(lift, 'normal service', (l) => !l.contacts.FS);
    go(lift, 1);
  });

  test('Traction: independent service waits for a finger on door close', () => {
    const lift = start();
    lift.set('mode', 'independent');
    lift.press('doorOpen');
    arrive(lift, 0);
    lift.press('car3');
    lift.advance(8);
    check(opened(lift), 'shut by itself');
    lift.hold('doorClose', true);
    until(lift, 'it to go', (l) => l.contacts.RN);
    lift.hold('doorClose', false);
    arrive(lift, 2);
  });

  test('Traction: inspection runs it slowly, and access only as far as it should', () => {
    const lift = start({ load: 200 });
    lift.set('mode', 'inspection');
    lift.hold('up', true);
    lift.advance(9);
    check(lift.v > 60 * Fpm && lift.v < 150 * Fpm, `${fpm(lift.v)} on inspection`);
    lift.hold('up', false);
    lift.advance(1.5);
    check(still(lift) && lift.v < 0.01, 'did not stop');
    lift.set('mode', 'auto');
    go(lift, 3);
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

  test('Traction: whatever is wrong, Clear faults puts it back in service', () => {
    for (const wrong of [{ ropes: true }, { grooves: 1, load: 2500 * Pound }, { lining: 1 }, { brakeStuck: true }, { generatorField: true }, ...Wrongs.map((name) => ({ [name]: true })), { wear: 1 }]) {
      const lift = speeding({ load: 700 });
      lift.configure(wrong);
      lift.advance(12);
      check(lift.faults.length, `${JSON.stringify(wrong)} is no fault`);
      lift.clearFaults();
      lift.advance(0.4);
      check(!lift.faults.length, `left: ${lift.faults.join(', ')}`);
      go(lift, 1);
    }
  });

  // The selector's place against the car's, standing at a landing.
  const inStep = (l) => l.indicated(l.near) && l.contacts[`${l.near + 1}F`] && (!l.stepper || l.stepper.at === l.near);

  once('Traction: the stepper keeps count of the floors, however the vanes and the speed are set', () => {
    const lift = start();
    for (const [full, slow] of [[200, 1], [300, 1.4], [300, 0.7], [100, 1.4], [100, 0.7]]) {
      lift.adjust('full', full);
      lift.adjust('slow', slow);
      for (const floor of [1, 2, 3, 1, 0, 2, 0, 3, 2, 1, 0]) {
        const pulls = lift.stepper.pulls, from = lift.near;
        go(lift, floor);
        check(inStep(lift) && level(lift, floor), `at ${lift.stepper.at + 1}, not ${floor + 1}, set for ${slow} at ${full} fpm`);
        check(lift.stepper.pulls - pulls === Math.abs(floor - from), `${lift.stepper.pulls - pulls} notches from ${from + 1} to ${floor + 1}`);
      }
    }
    return `${lift.stepper.pulls} notches`;
  });

  test('Traction: at 100 fpm it goes home from the top', () => {
    const lift = start({ load: 2500 });
    lift.adjust('full', 100);
    go(lift, 3);
    rest(lift);
    lift.set('mode', 'inspection');
    lift.hold('down', true);
    lift.advance(6);
    lift.hold('down', false);
    lift.advance(1);
    lift.set('mode', 'auto');
    check(lift.h < Top - 0.2 && lift.h > Top - 2, `inspection left it ${Top - lift.h} m down`);
    // The pie plate has lost nothing, and goes only to the next floor down.
    const home = selector === 'pie' ? 2 : 0;
    const took = until(lift, 'it to home', (l) => l.near === home && inStep(l) && !l.contacts.HR && still(l), 80);
    check(level(lift, home), lift.faults.join(', '));
    return `${took.toFixed(0)} s`;
  });

  once('Traction: a worn pawl puts the stepper out of step, and a terminal landing puts it right', () => {
    const lift = start({ pawl: true });
    // Every third notch slips: the one to the fourth floor, unseen, as it is
    // driven home there; then the last on the way to the second.
    go(lift, 3);
    check(inStep(lift), 'not driven home at the top');
    let wrong = 0, seen = false;
    for (const floor of [1, 2, 1, 3, 1, 2]) {
      lift.press(`car${floor + 1}`);
      until(lift, `floor ${floor + 1} to be answered`, (l) => !l.contacts[`${floor + 1}C`] && !l.pressed[`car${floor + 1}`] && opened(l), 90);
      until(lift, 'it to settle', still);
      if (lift.near !== floor) ++wrong;
      if (lift.faults.includes('stepper out of step')) seen = true;
      if (lift.near === 0 || lift.near === 3) check(inStep(lift), 'not driven home');
      rest(lift);
    }
    check(wrong > 0 && seen, `wrong ${wrong} times, ${seen ? '' : 'un'}noticed`);
    lift.clearFaults();
    lift.advance(0.3);
    check(inStep(lift) && !lift.faults.length, lift.faults.join(', '));
    go(lift, 2);
    return `${wrong} wrong landings`;
  });

  once('Traction: with its up magnet blocked the car runs on to the top, and waits there for the stepper', () => {
    const lift = start();
    lift.controller.force('SNU', 'out');
    lift.press('car2');
    until(lift, 'the top', (l) => l.near === 3 && still(l));
    lift.advance(3);
    check(lift.stepper.at === 0 && !lift.contacts.DO && !lift.contacts.RN && level(lift, 3), 'it answered something there');
    lift.controller.force('SNU', '');
    lift.advance(0.5);
    check(inStep(lift), 'not driven home');
    arrive(lift, 1);
  });

  once('Traction: stopped between floors or run by hand, it has its stepper reset before it answers', () => {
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
    until(lift, 'it to slow', (l) => l.contacts.ST);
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
    until(lift, 'it to home', (l) => l.near === 0 && inStep(l) && !l.contacts.HR, 60);
    arrive(lift, 2);
    check(inStep(lift), 'not in step');
  });

  test('Traction: with advance opening the doors start in the door zone, and only as it comes in', () => {
    const times = [false, true].map((advance) => {
      const lift = start();
      lift.set('advance', advance);
      const all = [];
      for (const floor of [2, 3, 1, 0]) {
        lift.press(`car${floor + 1}`);
        let zone = 0, moved = 0;
        until(lift, `floor ${floor + 1}`, (l) => {
          const off = Math.abs(l.h - Floors[l.near]);
          if (off > lift.constructor.Marks.DoorZone) check(l.sim.doorsProved || l.car.car[0] < 0.004, `open ${inches(off)} off a floor`);
          if (l.contacts.DO) check(l.contacts.DZ && Math.abs(l.v) < 45 * Fpm, `told to open at ${fpm(l.v)}`);
          if (l.near === floor && l.contacts.DZ && !zone) zone = l.works.time;
          if (l.near === floor && zone && !moved && l.car.car[0] > 0.01) moved = l.works.time;
          return l.near === floor && opened(l);
        });
        until(lift, 'it to settle', still);
        check(level(lift, floor), `${inches(lift.h - Floors[floor])} off`);
        all.push(moved - zone);
        rest(lift);
      }
      // A call at the landing it is just leaving does not open them again.
      lift.press('car3');
      until(lift, 'it to start', (l) => l.contacts.RN && l.v > 0.03);
      lift.press('car1');
      until(lift, 'it to be on its way', (l) => l.h > 0.5);
      check(!lift.contacts.DO && lift.sim.doorsProved, 'they opened as it left');
      return Math.max(...all);
    });
    check(times[1] < times[0] - 0.4, times.join(', '));
    return `${times.map((t) => t.toFixed(2)).join(' s, and ')} s with it`;
  });

  test('Traction: worn ropes make it springy, and it still finds its floors', () => {
    // The most it moves against its ropes, up and down, over a stop between
    // floors, and how far a load sinks it.
    const ride = (wear) => {
      const lift = start({ wear }), y = lift.works;
      go(lift, 2);
      check(level(lift, 2), `${inches(lift.h - Floors[2])} off`);
      rest(lift);
      lift.press('car1');
      until(lift, 'full speed down', (l) => l.v < -0.9 * Full);
      lift.set('carStop', true);
      let swing = 0, turned = y.carStretch, before = turned, way = 0;
      for (let k = 0; k < 400; ++k) {
        lift.advance(0.01);
        const now = y.carStretch, goes = Math.sign(now - before);
        if (goes && goes !== way) { if (way) swing = Math.max(swing, Math.abs(before - turned)); turned = before; way = goes; }
        before = now;
      }
      lift.set('carStop', false);
      arrive(lift, 0);
      check(level(lift, 0, 0.6), `${inches(lift.h)} off at the bottom`);
      const was = y.carStretch;
      lift.configure({ load: 2000 * Pound });
      lift.advance(12);
      check(level(lift, 0, 0.6) && lift.contacts.DZ, `${inches(lift.h)} off, loaded`);
      return { swing, sank: y.carStretch - was };
    };
    const fresh = ride(0), worn = ride(1);
    check(fresh.swing < 0.3 * Inch && worn.swing > 0.7 * Inch, `${inches(fresh.swing)} new, ${inches(worn.swing)} worn`);
    check(worn.sank > 6 * fresh.sank, `${inches(fresh.sank)} new, ${inches(worn.sank)} worn`);
    // Put on or renewed under a standing car, they leave it where it is.
    const lift = start({ load: 1500 });
    lift.press('car2');
    arrive(lift, 1);
    for (const wear of [1, 0.4, 0]) { const { h } = lift; lift.configure({ wear }); lift.advance(0.5); check(Math.abs(lift.h - h) < 0.1 * Inch, `moved ${inches(lift.h - h)}`); }
    return `swings ${inches(worn.swing)} after a stop, against ${inches(fresh.swing)}`;
  });

  test('Traction: its speed and slowdown changed in the middle of a run, it keeps its count and stops at the floor', () => {
    for (const [name, from, to] of [['full', 100, 300], ['full', 300, 100], ['slow', T.Adjusters.slow.least, T.Adjusters.slow.most], ['slow', T.Adjusters.slow.most, T.Adjusters.slow.least]])
      for (const short of [2.6, 1.6, 0.9, 0.4]) {
        const lift = start({ load: 1125 }), told = `${name} from ${from} to ${to}, ${short} m short`;
        lift.adjust(name, from);
        const { slowdown } = lift.works;
        lift.press('car3');
        until(lift, 'it to come near', (l) => l.h > Floors[2] - short);
        lift.adjust(name, to);
        lift.advance(0.1);
        check(lift.works.slowdown === slowdown, `${told}: a vane moved by the car`);
        arrive(lift, 2);
        check(level(lift, 2) && lift.faults.length === 0, `${told}: ${inches(lift.h - Floors[2])} off, ${lift.faults}`);
        rest(lift);
        check(lift.works.slowdown !== slowdown, `${told}: the vanes are where they were`);
        lift.adjust('slow', 1);
        const t = go(lift, 0);
        if (name === 'full') check(Math.abs(t.top - to * Fpm) < 0.12 * to * Fpm, `${told}: then ${fpm(t.top)}`);
        check(level(lift, 0) && lift.faults.length === 0, `${told}: back again, ${lift.faults}`);
      }
  });

  test('Traction: its adjusters do what they say', () => {
    const run = (name, value) => { const lift = start({ load: 1125 }); if (name) lift.adjust(name, value); return go(lift, 3); };
    const plain = run();
    check(run('full', 150).top < 0.8 * plain.top && run('full', 300).top > 1.4 * plain.top, 'full speed');
    check(run('level', 14).levelSpeed < 0.75 * plain.levelSpeed, 'leveling speed');
    check(run('accel', 1).time > plain.time + 0.7, 'dashpots');
    check(run('slow', 1.3).slowAt > 1.25 * plain.slowAt && run('slow', 1.3).time > plain.time, 'slowdown');
    const up = (series) => { const lift = start({ load: 2500 }); lift.adjust('series', series); lift.press('car4'); until(lift, 'the top', (l) => l.h > 9); return lift.trip.top; };
    check(up(0) < up(0.92) - 10 * Fpm, 'series field');
  });
};
