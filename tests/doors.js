'use strict';

// Every elevator with the Westinghouse E5A interlock and with the GAL MONXT
// operator in place of the doors it comes with, and the hoistway doors shown
// see-through. How each works by itself is tested with the doors' own code.
const DoorTests = ({ test, check }) => {
  const Fits = { 'the E5A': ['e5a', 'movfr', 'e5a'], 'the MONXT': ['gal', 'monxt', 'nxt'] };
  const Lifts = {
    'Hydraulic': (kind) => new Lift(kind),
    'Hydraulic computer': (kind) => new HydroComputerLift(kind),
    'Traction': (kind) => new TractionLift(kind, 4, 'strip'),
    'Pie plate': (kind) => new TractionLift(kind, 4, 'pie'),
    'Screw drive': (kind) => new TractionLift(kind, 4, 'screw'),
    'Traction computer': (kind) => new TractionComputerLift(kind, 4),
    'Two-speed AC': (kind) => new TwoSpeedLift(kind, 4),
    'MRL': (kind) => new MrlLift(kind, 4),
  };
  const Doors = ['center', 'single', 'two'], Called = { center: 'center-opening', single: 'single-slide', two: 'two-speed' }, Inch = 0.0254;
  const fitted = (which, kind, name) => {
    const lift = Lifts[which](kind);
    lift.fit(kind, ...Fits[name]);
    lift.advance(0.3);
    return lift;
  };
  const until = (lift, what, so, each = () => {}, most = 60) => {
    let waited = 0;
    while (!so(lift)) {
      check(waited < most, `waited ${most} s for ${what}: ${lift.status[0]}, ${lift.faults.join(', ') || 'no faults'}`);
      lift.advance(0.01);
      waited += 0.01;
      each(lift);
    }
    return waited;
  };
  const opened = (l) => l.control.state === 'open' && l.car.hatch[0] > 0.9 * l.car.entrance.bumper;
  const shut = (l) => l.sim.doorsProved && l.control.state === 'closed';
  const go = (lift, floor, each) => {
    lift.press(`car${floor + 1}`);
    until(lift, `the doors at floor ${floor + 1}`, (l) => l.near === floor && opened(l), each);
  };
  const rest = (lift, each) => until(lift, 'the doors to shut', (l) => shut(l) && Math.abs(l.v) < 1e-4, each);

  // Each with every kind of doors between the elevators.
  Object.keys(Lifts).forEach((which, i) => Object.keys(Fits).forEach((name, j) => {
    const kind = Doors[(i + j) % 3];
    test(`${which} with ${name} and ${Called[kind]} doors: it runs only with every door locked, touches none on the way, and opens level`, () => {
      const lift = fitted(which, kind, name), notes = [];
      let touched = 0, struck = 0, off = 0;
      const watch = (l) => {
        const m = l.car, { bumper } = m.entrance;
        if (!m.inZone) {
          touched = Math.max(touched, Math.abs(m.frontForce), Math.abs(m.rearForce));
          check(l.floors.every((_, k) => l.at(k).doorLock && l.at(k).hatchContact), 'under way with a door unlocked');
        }
        if (m.hatch[0] > bumper - 0.003) struck = Math.max(struck, m.hatchV[0]);
        if (m.hatch[0] > 0.1) off = Math.max(off, Math.abs(m.z));
      };
      for (const floor of [2, 0, 1]) {
        go(lift, floor, watch);
        notes.push((lift.car.hatch[0] / Inch).toFixed(1));
        rest(lift, watch);
      }
      check(!touched, `a landing's lock was touched in passing, with ${touched.toFixed(1)} N`);
      check(struck < 0.12, `the doors struck their stops at ${struck.toFixed(2)} m/s`);
      check(off < 0.5 * Inch, `the doors opened ${(off / Inch).toFixed(2)} in. off the floor`);
      check(!lift.faults.length && !lift.relevels, `${lift.faults.join(', ')}, releveled ${lift.relevels}`);
      return `open ${notes.join(', ')} in.`;
    });
  }));

  for (const name of Object.keys(Fits)) {
    test(`With ${name}, worn ropes bounce the car past a landing without its touching the lock there`, () => {
      const lift = fitted('Traction', 'center', name);
      lift.configure({ wear: 1, load: 2500 * Traction.Pound });
      let touched = 0;
      const watch = (l) => { if (!l.car.inZone || l.near === 1 || l.near === 2) touched = Math.max(touched, Math.abs(l.car.frontForce), Math.abs(l.car.rearForce)); };
      go(lift, 3, watch); rest(lift);
      go(lift, 0, watch);
      check(!touched, `touched with ${touched.toFixed(1)} N`);
    });

    test(`With ${name}, grit in the sills and gummed locks are put right by Clear faults, with the doors anywhere`, () => {
      for (const wait of [0.5, 2, 4]) {
        const lift = fitted('Hydraulic', 'center', name);
        lift.configureDoors({ ...lift.car.settings, debris: true, stickyLock: true });
        lift.press('hall1U');
        lift.advance(wait);
        lift.clearFaults();
        lift.advance(0.5);
        check(!lift.faults.length, `left: ${lift.faults.join(', ')}`);
        go(lift, 1); rest(lift);
        go(lift, 0);
        check(!lift.faults.length, `after: ${lift.faults.join(', ')}`);
      }
    });

    test(`With ${name}, the power lost with the doors part open leaves nothing stuck`, () => {
      for (const which of ['Hydraulic', 'Traction', 'Traction computer']) {
        const lift = fitted(which, 'center', name);
        lift.press('hall1U');
        until(lift, 'the doors half open', (l) => l.car.car[0] > 0.5 * l.car.entrance.travel);
        lift.set('power', false);
        lift.advance(6);
        lift.set('power', true);
        lift.advance(8);  // a computer takes a while to start
        lift.clearFaults();
        go(lift, 1);
        check(!lift.faults.length, `${which}: ${lift.faults.join(', ')}`);
      }
    });

    test(`With ${name}, everything comes to rest, and the operator makes no sound then`, () => {
      const lift = fitted('Hydraulic', 'center', name), noises = Noises.of(lift);
      let heard = 0, t = 0;
      noises.listen();
      lift.press('hall1U');
      for (; t < 60 && (lift.running || t < 1); t += 1 / 60) {
        lift.frame(1 / 60);
        noises.listen();
        if (noises.steady.operator) heard += 1 / 60;
        else if (opened(lift) || shut(lift)) continue;
      }
      check(!lift.running, 'it never comes to rest');
      check(heard > 3 && heard < 12, `the operator was heard for ${heard.toFixed(1)} s`);
      check(!noises.steady.operator, 'the operator is still heard');
      return `heard for ${heard.toFixed(1)} s of ${t.toFixed(0)}`;
    });
  }

  for (const name of [...Object.keys(Fits), 'the LWZ-2']) {
    test(`Hoistway access with ${name}: the button opens the doors, the car goes with them open, and it goes back into service`, () => {
      for (const Kind of [Lift, TractionLift]) for (const top of [false, true]) {
        const lift = new Kind('center'), floor = top ? lift.floors.length - 1 : 0, from = lift.floors[floor], away = top ? 'down' : 'up', back = top ? 'up' : 'down';
        if (Fits[name]) lift.fit('center', ...Fits[name]);
        lift.advance(0.3);
        if (top) { go(lift, floor); rest(lift); }
        lift.set('mode', `access${floor + 1}`);
        lift.press('doorOpen');
        until(lift, 'the landing’s door to be open', (l) => l.accessHeld, () => {}, 20);
        lift.advance(2);
        lift.hold(away, true); lift.advance(14); lift.hold(away, false); lift.advance(1);
        const gone = Math.abs(lift.h - from);
        check(gone > 1.5 && lift.at(floor).hatch[0] > 0.4, `it went ${gone.toFixed(2)} m, the door ${lift.at(floor).hatch[0].toFixed(2)} m open`);
        lift.hold(back, true); lift.advance(20); lift.hold(back, false); lift.advance(1);
        lift.set('mode', 'auto');
        rest(lift);
        go(lift, 1);
        check(!lift.faults.length, lift.faults.join(', '));
      }
    });
  }

  for (const which of ['Hydraulic', 'Traction', 'Traction computer']) for (const [name, fit] of Object.entries({ 'the LWZ-2': ['gal', 'movfr', 'gal'], ...Fits })) {
    test(`${which} with ${name}: pushed from inside with no power, ${name === 'the MONXT' ? 'the car door is locked everywhere' : `the car door opens at a landing and takes the hoistway door along, and between floors ${name === 'the E5A' ? 'opens by itself' : 'is locked'}`}`, () => {
      const said = [];
      for (const kind of Doors) {
        const lift = Lifts[which](kind), far = Lifts[which](kind), { travel } = lift.car.entrance, wide = () => `${kind}: car ${(lift.car.car[0] / Inch).toFixed(1)} in., hoistway ${(lift.car.hatch[0] / Inch).toFixed(1)} of ${(travel / Inch).toFixed(1)}`;
        lift.fit(kind, ...fit);
        lift.advance(0.3);
        // With power, and nothing told it, the operator holds the door.
        lift.hold('push', true);
        lift.advance(3);
        check(lift.car.car[0] < 0.5 * Inch, `with power, ${wide()}`);
        lift.hold('push', false);
        // The hydraulic's battery would open the doors by itself.
        for (const l of [lift, far]) if (which === 'Hydraulic') l.set('battery', false);
        lift.set('power', false);
        lift.hold('push', true);
        lift.advance(8);
        if (name === 'the MONXT') check(lift.car.car[0] < 0.5 * Inch && lift.car.gateSwitch, `at the landing, ${wide()}`);
        else check(lift.car.car[0] > 0.9 * travel && lift.car.hatch[0] > 0.9 * travel, `at the landing, ${wide()}`);

        // On inspection, stopped halfway up to the second floor.
        far.fit(kind, ...fit);
        far.advance(0.3);
        far.set('mode', 'inspection');
        far.hold('up', true);
        until(far, 'it to be between floors', (l) => l.h > 0.45 * l.floors[1]);
        far.hold('up', false);
        far.advance(3);
        far.set('power', false);
        far.hold('push', true);
        far.advance(6);
        const [car, hatch] = [far.car.car[0], far.car.hatch[0]];
        check(hatch < 0.05 * Inch, `between floors the hoistway door opened ${(hatch / Inch).toFixed(1)} in.`);
        check(name === 'the E5A' ? car > 0.9 * travel : car < 4 * Inch, `between floors the car door opened ${(car / Inch).toFixed(1)} in.`);
        said.push(`${kind} ${(car / Inch).toFixed(1)}`);
        far.hold('push', false);
      }
      return `between floors ${said.join(', ')} in.`;
    });
  }

  test('A car door jammed on its own lock is among the faults, and Clear faults frees it', () => {
    // The landing's door pried open ahead of the clutch, which then finds no
    // rollers, and locks the car door as it would between floors.
    for (const Kind of [Lift, TractionLift]) {
      const lift = new Kind('center'), last = lift.floors.length;
      go(lift, last - 1); rest(lift);
      lift.set('mode', `access${last}`);
      lift.hold(`key${last}`, true); lift.hold(`pry${last}`, true); lift.press('doorOpen'); lift.advance(6);
      lift.hold(`key${last}`, false); lift.hold(`pry${last}`, false);
      lift.hold('down', true); lift.advance(14); lift.hold('down', false); lift.advance(1);
      lift.hold('up', true); lift.advance(20); lift.hold('up', false); lift.advance(1);
      lift.set('mode', 'auto');
      lift.advance(10);
      check(lift.faults.join() === 'car door jammed', lift.faults.join() || 'it is not jammed');
      lift.clearFaults();
      go(lift, 1);
      check(!lift.faults.length, lift.faults.join(', '));
    }
  });

  test('A stalled operator does as it is told next, with nothing else touched', () => {
    for (const name of Object.keys(Fits)) {
      const lift = fitted('Hydraulic computer', 'center', name);
      lift.set('dead', 'DL');
      lift.press('car3'); lift.advance(45);
      lift.press('car1'); lift.advance(40);
      lift.clearFaults();
      go(lift, 2); rest(lift); go(lift, 0);
      check(!lift.faults.length, lift.faults.join(', '));
    }
  });

  test('The MONXT has its own interlock, and the one chosen for the MOVFR comes back with it', () => {
    const lift = new Lift();
    const is = (kind, lock, operator, what) => {
      const { entrance, interlock, operator: works } = lift.car;
      check(entrance.key === kind && interlock === lock && works === operator, `${what}: ${entrance.key}, ${interlock}, ${works}`);
      for (const m of lift.landings) check(m.entrance.key === kind && m.interlock === lock && m.operator === operator, `${what}: a landing has ${m.entrance.key}, ${m.interlock}, ${m.operator}`);
    };
    is('center', 'gal', 'movfr', 'at first');
    lift.fit('single', 'e5a'); is('single', 'e5a', 'movfr', 'with the E5A');
    lift.fit('single', 'e5a', 'monxt'); is('single', 'nxt', 'monxt', 'with the MONXT');
    lift.fit('two'); is('two', 'nxt', 'monxt', 'with other doors');
    lift.fit('two', 'e5a', 'movfr'); is('two', 'e5a', 'movfr', 'with the MOVFR again');
    go(lift, 1);
  });

  // ---- As drawn. ----

  const every = (part, each) => { each(part); for (const child of part.children) every(child, each); };
  for (const [name, fit] of [['the LWZ-2', ['gal', 'movfr']], ...Object.entries(Fits)])
    test(`See-through clears the hoistway doors’ panels and nothing on them, with ${name}`, () => {
      const P = Hoistway.Paint, Clear = [P.Hatch, P.HatchSteel, P.HatchEdge], Solid = [P.DoorPaint, P.Stainless, P.Rubber];
      Clear.forEach((clear, k) => check(clear.phantom && !Solid[k].phantom && clear.color === Solid[k].color, 'they do not look the same with it off'));
      for (const kind of Entrance.all) for (const Kind of [Lift, TractionComputerLift, MrlLift]) {
        const lift = new Kind(kind.key);
        lift.fit(kind.key, ...fit);
        const building = new (Kind === Lift ? Building : Kind === MrlLift ? MrlBuilding : TractionBuilding)(kind, lift);
        building.pose(lift, { eye: [3, 8, 16] });
        building.scenes.forEach((scene, floor) => {
          check(scene.hatch.length === kind.panels, 'not every panel is there');
          for (const door of scene.hatch) {
            const [panel, ...on] = door.children;
            check(panel.shapes.get(P.Hatch)?.points.length && [...panel.shapes.keys()].every((m) => m.phantom || !Solid.includes(m)), `floor ${floor + 1}, ${kind.key}: a panel is not clear`);
            check([...panel.shapes.values()].every((shape) => shape), 'a panel has a paint with no shape');
            for (const part of on) every(part, ({ shapes }) => check(!Clear.some((m) => shapes.has(m)), 'more than the panels is clear'));
          }
        });
        for (const { text, at } of [...building.labels(lift), ...building.topLabels(lift)]) check(text && at.every(Number.isFinite), `the label ${text} is nowhere`);
      }
    });

  // What the closer at each landing weighs.
  const weighed = (lift) => lift.floors.map((_, k) => lift.at(k).closerMass);
  for (const which of Object.keys(Lifts))
    test(`${which}: every landing keeps a closer of its own as the car goes by, and the doors open, shut and lock at each`, () => {
      for (const [draw, kind, fits] of [[0, 'two', 'the E5A'], [0.999, 'center', 'the MONXT']]) {
        const lift = fitted(which, kind, fits), alike = weighed(lift)[0];
        check(weighed(lift).every((v) => v === alike), 'not alike before they were drawn');
        lift.drawClosers(draw);
        const own = weighed(lift), same = (what) => check(weighed(lift).every((v, k) => v === own[k]), `${what}: ${weighed(lift)}, not ${own}`);
        check(own.every((v, k) => Math.abs(v / alike - Closers.share(draw, k)) < 1e-9), `${own}`);
        for (const floor of [lift.floors.length - 1, 0, 1, 2]) {
          go(lift, floor);
          same(`at floor ${floor + 1}`);
          until(lift, 'the doors to shut', shut);
        }
        check(lift.control.stalls === 0 && lift.faults.length === 0, `${lift.control.stalls} stalls, ${lift.faults}`);
        lift.reset(); same('after a reset');
        lift.restore(); same('as installed');
        const other = fitted(which, kind, fits); other.setLike(lift);
        check(weighed(other).every((v, k) => v === own[k]), 'others in the one that took its place');
        lift.set('closers', false);
        check(weighed(lift).every((v) => v === alike), 'not alike again');
      }
    });
};
