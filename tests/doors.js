'use strict';

// Every elevator with the Westinghouse E5A interlock, with the B-2 and the operator of
// 1956 that goes with it, and with the GAL MONXT operator in place of the doors it comes with, and the hoistway doors shown
// see-through. How each works by itself is tested with the doors' own code.
const DoorTests = ({ test, check }) => {
  const Fits = { 'the E5A': ['e5a', 'movfr', 'e5a'], 'the solid block': ['block', 'movfr', 'block'], 'the Master type and the block': ['block', 'master', 'block'], 'the MONXT': ['gal', 'monxt', 'nxt'] };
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
  // With a retiring cam the door the car is at is shut but not locked.
  const shut = (l) => (l.car.cam ? l.car.doorsShut : l.sim.doorsProved) && l.control.state === 'closed';
  // Those with nothing that locks the car door between floors.
  const Free = ['the E5A', 'the solid block', 'the Master type and the block'];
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
    test(`${which} with ${name}: pushed from inside with no power, ${name === 'the MONXT' ? 'the car door is locked everywhere' : `the car door opens at a landing and takes the hoistway door along, and between floors ${Free.includes(name) ? 'opens by itself' : 'is locked'}`}`, () => {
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
        check(Free.includes(name) ? car > 0.9 * travel : car < 4 * Inch, `between floors the car door opened ${(car / Inch).toFixed(1)} in.`);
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
    lift.fit('two', 'block', 'master'); is('two', 'block', 'master', 'with the Master type');
    lift.fit('single', 'gal'); is('single', 'gal', 'master', 'with GAL’s interlock on it');
    go(lift, 1);
  });

  // ---- The retiring cam, with the solid block. ----

  for (const [i, which] of Object.keys(Lifts).entries()) {
    test(`${which}: its cam is down wherever it stands, the door there shut and unlocked, and lifted only for it to run: the door locks, and only then does it move`, () => {
      const lift = fitted(which, Doors[i % 3], 'the solid block'), { cam } = lift.car, said = [];
      const resting = (what) => check(cam.dropped && lift.car.doorsShut && !lift.car.doorLock && !lift.controller.cam, `${what} it stands with the cam ${cam.dropped ? 'down' : 'up'} and the door ${lift.car.doorLock ? 'locked' : 'unlocked'}`);
      const runs = (what, off, there) => {
        const from = lift.works.time, h = lift.h, t = {}, now = () => lift.works.time - from;
        off();
        until(lift, what, there, (l) => {
          if (!cam.dropped) t.lifts ??= now();
          if (t.lifts !== undefined && l.car.doorLock) t.locked ??= now();
          if (Math.abs(l.h - h) > 0.003) { if (t.moves === undefined) check(l.switches(0).interlocks && cam.lifted, `${what}: it moved off with the cam ${cam.rise.toFixed(3)} up`); t.moves ??= now(); }
          // Anywhere else the cam stays up till it has stopped.
          if (Math.abs(l.v) > 0.02 && !l.car.inZone) check(cam.lifted, `${what}: the cam came down on the way`);
        });
        check(t.lifts < t.locked && t.locked < t.moves, `${what}: ${JSON.stringify(t)}`);
        said.push(`${(t.moves - t.lifts).toFixed(2)} s`);
      };
      lift.advance(3);
      resting('at the start');
      runs('the second floor', () => lift.press('car2'), (l) => l.near === 1 && opened(l));
      rest(lift);
      lift.advance(0.5);
      resting('having run');
      lift.set('mode', 'inspection');
      lift.advance(1);
      resting('on inspection');
      runs('up by hand', () => lift.hold('up', true), (l) => l.h > l.floors[1] + 0.1);
      lift.hold('up', false);
      until(lift, 'it to stop', (l) => Math.abs(l.v) < 1e-3 && cam.dropped);
      check(!lift.car.doorLock && lift.car.doorsShut, 'let go of by hand near the floor, its door is locked');
      check(!lift.faults.length, lift.faults.join(', '));
      return `${said.join(', ')} from the cam’s start to the car’s`;
    });

    test(`${which}: with that lock stuck the cam is lifted and the car stays where it is; freed, it goes`, () => {
      const lift = fitted(which, Doors[i % 3], 'the solid block');
      lift.advance(3);
      lift.configureDoors({ ...lift.car.settings, stickyLock: true });
      lift.press('car2');
      const { h } = lift;
      let lifted = false;
      for (let t = 0; t < 12; t += 0.05) { lift.advance(0.05); lifted ||= lift.car.cam.lifted; check(Math.abs(lift.h - h) < 0.002, 'it ran with the door unlocked'); }
      check(lifted, 'the cam was not lifted');
      lift.configureDoors({ ...lift.car.settings, stickyLock: false });
      until(lift, 'the second floor', (l) => l.near === 1 && opened(l));
    });

    test(`${which}: with advance opening the cam comes down as it levels in, and the doors start before it has stopped, or as soon as the cam lets them`, () => {
      const lift = fitted(which, Doors[i % 3], 'the solid block');
      lift.set('advance', true);
      let down = null, ajar = null, still = null;
      lift.press('car3');
      until(lift, 'the third floor', (l) => l.near === 2 && opened(l), (l) => {
        if (l.near !== 2 || !l.car.inZone) return;
        const t = l.works.time;
        if (l.car.cam.dropped) down ??= t;
        if (l.car.hatch[0] > 0.005) ajar ??= t;
        if (Math.abs(l.v) < 1e-3) still ??= t;
      });
      check(down < ajar, `ajar ${(down - ajar).toFixed(2)} s before the cam was down`);
      check(ajar - still < 1.2, `ajar ${(ajar - still).toFixed(2)} s after it stopped`);
      check(Math.abs(lift.car.z) < 0.5 * Inch && !lift.faults.length, `${(lift.car.z / Inch).toFixed(2)} in. off, ${lift.faults.join(', ')}`);
      return `cam down ${(still - down).toFixed(2)} s and doors ajar ${(still - ajar).toFixed(2)} s before it stopped`;
    });

    test(`${which}: with any other interlock the cam’s relay never pulls in`, () => {
      const lift = fitted(which, 'center', i % 2 ? 'the E5A' : 'the MONXT');
      go(lift, 1, (l) => check(!l.contacts.RC && !l.controller.cam, 'RC is in with no cam to lift'));
      rest(lift, (l) => check(!l.contacts.RC, 'RC is in with no cam to lift'));
    });
  }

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

  // Every triangle of a part and its children, by the corners of the box round it.
  const corners = (part, at, skip, each) => {
    if (skip.has(part)) return;
    const m = part.local ? Matrix.times(at, part.local) : at;
    for (const [paint, { points, faces }] of part.shapes)
      for (let i = 0; i < faces.length; i += 3) {
        const q = [0, 1, 2].map((k) => Matrix.apply(m, points.slice(3 * faces[i + k], 3 * faces[i + k] + 3)));
        each([0, 1, 2].map((a) => Math.min(q[0][a], q[1][a], q[2][a])), [0, 1, 2].map((a) => Math.max(q[0][a], q[1][a], q[2][a])), paint);
      }
    for (const child of part.children) corners(child, m, skip, each);
  };
  const Houses = { 'Hydraulic': Building, 'Traction': TractionBuilding, 'Traction computer': TractionBuilding, 'MRL': MrlBuilding };
  for (const [which, House] of Object.entries(Houses))
    test(`${which}: nothing in the hoistway or on the car is in the way of the retiring cam, all the way up`, () => {
      const Still = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], Clear = 0.004;
      for (const kind of Entrance.all) for (const fits of ['the solid block', 'the Master type and the block']) {
        const lift = fitted(which, kind.key, fits), building = new House(kind, lift), { scenes: [scene] } = building, { cam } = scene.block, { children } = scene.car;
        building.pose(lift, { eye: [3, 8, 16] });
        const parts = children.slice(children.indexOf(cam.plate) - 1, children.indexOf(cam.rod) + 2), all = [], at = Matrix.times(scene.root.local || Still, scene.car.local || Still);
        for (const rise of [0, Freight.RetiringCam.Lift]) {
          lift.car.cam.rise = rise;
          scene.block.pose(lift.car);
          for (const part of parts) corners(part, at, new Set(), (lo, hi) => all.push([lo, hi]));
        }
        const foot = Math.min(...all.map(([lo]) => lo[1])), head = Math.max(...all.map(([, hi]) => hi[1])), [x0, x1, z0, z1] = [[0, 0], [1, 0], [0, 2], [1, 2]].map(([end, a]) => (end ? Math.max : Math.min)(...all.map((box) => box[end][a])));
        const meets = (axes, lo, hi) => all.some(([a, b]) => axes.every((k) => lo[k] < b[k] + Clear && hi[k] > a[k] - Clear));
        const near = (lo, hi) => lo[0] < x1 + Clear && hi[0] > x0 - Clear && lo[2] < z1 + Clear && hi[2] > z0 - Clear, where = (lo, hi) => `${kind.key}: ${lo.map((v) => v.toFixed(3))} to ${hi.map((v) => v.toFixed(3))}`;
        // What it goes by, from 4 in. below the first floor to as far over the top one, but
        // for the roller it is there to push.
        const own = new Set([...parts, ...building.scenes.flatMap((s) => [s.block.shaft, s.car]), building.car]);
        corners(building.root, Still, own, (lo, hi) => check(!near(lo, hi) || hi[1] < foot - 0.1 || lo[1] > head + lift.top + 0.1 || !meets([0, 2], lo, hi), `in the hoistway, ${where(lo, hi)}`));
        // And what rides along. It is bolted to the door's header.
        const rides = (lo, hi, paint) => check(!near(lo, hi) || paint === Look.Paint.CarPaint || !meets([0, 1, 2], lo, hi), `on the car, ${where(lo, hi)}`);
        corners(scene.car, scene.root.local || Still, new Set(parts), rides);
        corners(building.car, Still, new Set(), rides);
      }
    });

  // What the closer at each landing pulls with, its door shut.
  const pulls = (lift) => lift.floors.map((_, k) => lift.at(k).closerShut);
  for (const which of Object.keys(Lifts))
    test(`${which}: every landing keeps a closer of its own as the car goes by, and the doors open, shut and lock at each`, () => {
      for (const [draw, kind, fits] of [[0, 'two', 'the E5A'], [0.3, 'single', 'the solid block'], [0.999, 'center', 'the MONXT']]) {
        const lift = fitted(which, kind, fits), alike = pulls(lift)[0];
        check(pulls(lift).every((v) => v === alike), 'not alike before they were drawn');
        lift.drawClosers(draw);
        const own = pulls(lift), same = (what) => check(pulls(lift).every((v, k) => v === own[k]), `${what}: ${pulls(lift)}, not ${own}`);
        check(own.every((v, k) => Math.abs(v / alike - Closers.share(draw, k)) < 1e-6), `${own}`);
        for (const floor of [lift.floors.length - 1, 0, 1, 2]) {
          go(lift, floor);
          same(`at floor ${floor + 1}`);
          until(lift, 'the doors to shut', shut);
        }
        check(lift.control.stalls === 0 && lift.faults.length === 0, `${lift.control.stalls} stalls, ${lift.faults}`);
        lift.reset(); same('after a reset');
        lift.restore(); same('as installed');
        const other = fitted(which, kind, fits); other.setLike(lift);
        check(pulls(other).every((v, k) => v === own[k]), 'others in the one that took its place');
        lift.set('closers', false);
        check(pulls(lift).every((v) => v === alike), 'not alike again');
      }
    });
};
