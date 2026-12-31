'use strict';

// The elevators with a computer put through their paces: the tape, ordinary
// trips, what can go wrong, the programmer's tools, the drive, and the drawing
// of them all.
function ComputerTests({ test, check }) {
  const { Inch } = Tape, Fpm = 0.3048 / 60, tree = treeTest(check), Kinds = [HydroComputerLift, TractionComputerLift, MrlLift], named = (Kind) => ({ HydroComputerLift: 'Hydraulic computer', TractionComputerLift: 'Traction computer', MrlLift: 'MRL' })[Kind.name];
  const build = (Kind, kind, lift) => new (Kind === HydroComputerLift ? Building : Kind === MrlLift ? MrlBuilding : TractionBuilding)(kind, lift);
  const hang = (lift, h) => { if (lift.works.hang) lift.works.hang(h); else lift.works.h = h; };
  const inches = (v) => `${(v / Inch).toFixed(2)} in.`;
  const start = (Kind, { load = 0, ...settings } = {}) => {
    const lift = new Kind('center');
    lift.works.configure({ ...settings, load });
    lift.reset();
    lift.advance(0.2);
    return lift;
  };
  const until = (lift, what, so, most = 90) => {
    const from = lift.works.time;
    while (!so(lift)) {
      check(lift.works.time - from < most, `waited ${most} s for ${what}: ${lift.status[0]}, ${lift.controller.doing}, ${lift.controller.log.map(({ name }) => name).join(', ')}`);
      lift.advance(0.05);
    }
    return lift.works.time - from;
  };
  const there = (floor) => (l) => Math.abs(l.h - l.floors[floor]) < 0.5 * Inch && Math.abs(l.v) < 0.002 && l.control.state === 'open';
  const go = (lift, floor, most) => { lift.press(`car${floor + 1}`); return until(lift, `floor ${floor + 1}`, there(floor), most); };
  const faults = (lift) => [...lift.controller.log.map(({ name }) => name), ...lift.controller.guard.faults.map(({ name }) => name)];

  test('The tape’s sensors say level, high or low, and its holes count 64 to the foot', () => {
    const floors = Hydraulics.heights(3), tape = new Tape(floors, { up: 20 * Inch, down: 24 * Inch }), at = (h, wrong) => { tape.reset(); return tape.read(h, wrong); }, second = floors[1];
    const on = (h, wrong) => { const r = at(h, wrong); return ['UL', 'DZ', 'DL', 'US', 'DS', 'BP1'].filter((name) => r[name]).join(); };
    for (const [off, want] of [[0, 'UL,DZ,DL,BP1'], [0.2, 'UL,DZ,DL,BP1'], [0.4, 'DZ,DL,BP1'], [-0.4, 'UL,DZ,BP1'], [-6, 'UL'], [6, 'DL'], [-18, 'US'], [22, 'DS'], [40, '']])
      check(on(second + off * Inch) === want, `${on(second + off * Inch)} at ${off} in.`);
    check(on(second, { dead: 'DZ' }) === 'UL,DL,BP1' && on(second, { gone: 1 }) === '', 'one is on that should not be');
    tape.reset();
    tape.read(0);
    check(tape.read(0.3048 + 1e-6).count === 64, 'not 64 to the foot');
    check(tape.read(2 * 0.3048 + 1e-6, { blind: true }).count === 64 && tape.read(2 * 0.3048 + 1e-6).count === 64, 'holes not read were counted');
  });

  for (const Kind of Kinds) {
    const which = named(Kind), last = Kind === HydroComputerLift ? 2 : 3;

    for (const load of [0, 1134])
      test(`${which}: ${load ? 'with a full load' : 'empty'}, it goes from every floor to every other and stops level, with no faults`, () => {
        const lift = start(Kind, { load }), tour = last === 2 ? [1, 2, 0, 2, 1, 0] : [1, 2, 3, 0, 2, 0, 3, 1, 3, 2, 1, 0];
        let most = 0;
        for (const floor of tour) {
          go(lift, floor);
          most = Math.max(most, Math.abs(lift.h - lift.floors[floor]));
          check(lift.indicated(floor), `the indicator is not at ${floor + 1}`);
        }
        check(!faults(lift).length, faults(lift).join(', '));
        check(!lift.controller.battery && lift.faults.length === 0, lift.faults.join(', '));
        return `within ${inches(most)}`;
      });

    const Wrongs = {
      'any sensor dead': Object.keys(new Kind('center').tape.sensors).map((name) => ['dead', name]),
      [`any floor’s magnets gone${last === 3 ? ', the encoder or a phase lost' : ''} or the holes not read`]: [...Array.from({ length: last + 1 }, (_, k) => ['gone', String(k)]), ['blind', true], ...(last === 3 ? [['encoder', true], ['phase', true]] : [])],
    };
    for (const [wrong, wrongs] of Object.entries(Wrongs)) test(`${which}: with ${wrong}, clearing it puts it right`, () => {
      const told = [];
      for (const [setting, value] of wrongs) {
        const lift = start(Kind), what = `${setting} ${value}`;
        lift.set(setting, value);
        check(lift.faults.length === 1, `${what} is not among the faults`);
        lift.advance(1);
        lift.press(`car${last}`);
        lift.advance(45);
        lift.press('car1');
        lift.advance(40);
        check(lift.h > -0.35 && lift.h < lift.top + 0.35, `${what}: it is at ${inches(lift.h)}`);
        told.push(`${what}: ${faults(lift)[0] || 'goes on without it'}`);
        lift.clearFaults();
        check(!lift.faults.length, `${what} is still wrong`);
        go(lift, last);
        go(lift, 0);
      }
      return told.join('; ');
    });

    for (const how of ['in', 'out']) test(`${which}: with any relay ${how === 'in' ? 'held in' : 'blocked out'}, freeing it puts it right`, () => {
      for (const { name } of new Kind('center').controller.relays) {
        const lift = start(Kind);
        lift.controller.force(name, how);
        lift.wake();
        lift.press('car2');
        lift.advance(30);
        check(lift.h > -0.4 && lift.h < lift.top + 0.4, `${name} ${how}: it is at ${inches(lift.h)}`);
        lift.controller.force(name, '');
        lift.clearFaults();
        lift.press(`car${last + 1}`);
        until(lift, `the top, after ${name} was held ${how}`, there(last), 120);
      }
    });

    test(`${which}: a lost supply, a stop switch or a reset between floors is got over`, () => {
      for (const [what, off, on] of [['supply', (l) => l.set('power', false), (l) => l.set('power', true)], ['stop switch', (l) => l.set('carStop', true), (l) => l.set('carStop', false)], ['computer', (l) => { l.controller.boot(); }, () => {}]]) {
        const lift = start(Kind);
        lift.press(`car${last + 1}`);
        until(lift, 'the second floor to be passed', (l) => l.h > l.floors[1] + 0.8);
        off(lift);
        lift.advance(what === 'computer' ? 1.2 : 12);
        // The hydraulic one is let down by its battery.
        check(Math.abs(lift.v) < 0.2 || (what === 'supply' && last === 2 && lift.v < 0), `with the ${what} lost it goes on at ${lift.v} m/s`);
        on(lift);
        lift.advance(4);
        go(lift, 0, 120);
        go(lift, last, 120);
        check(!lift.faults.length, `${what}: ${lift.faults.join()}`);
      }
    });

    test(`${which}: fire service recalls it, and it runs on independent service, inspection and access`, () => {
      const lift = start(Kind), top = lift.floors[last];
      go(lift, last);
      lift.set('fire', 'on');
      until(lift, 'the recall', there(0));
      lift.press(`hall${last + 1}D`);
      lift.advance(10);
      check(there(0)(lift), 'a hall call takes it from the fire');
      lift.set('fire', 'reset');
      lift.advance(1);
      lift.set('fire', 'off');
      lift.set('mode', 'independent');
      lift.press('hall2D');
      lift.advance(15);
      check(lift.h < 0.1, 'it answers a hall call on independent service');
      lift.press('car2');
      lift.hold('doorClose', true);
      until(lift, 'it to leave', (l) => l.h > 0.5);
      lift.hold('doorClose', false);
      until(lift, 'the second floor', there(1));
      lift.set('mode', 'inspection');
      lift.advance(8);
      lift.hold('up', true);
      until(lift, 'it to move by hand', (l) => l.h > l.floors[1] + 1);
      check(lift.v < (last === 3 ? 150 : 135) * Fpm, `${lift.v / Fpm} fpm by hand`);
      lift.hold('up', false);
      lift.advance(2);
      const h = lift.h;
      lift.advance(3);
      check(Math.abs(lift.h - h) < 0.01, 'let go of, it moves');
      lift.set('mode', 'auto');
      until(lift, 'a floor', (l) => l.floors.some((_, k) => there(k)(l) || (Math.abs(l.h - l.floors[k]) < 0.5 * Inch && l.v === 0)), 120);
      go(lift, 0);
      lift.set('mode', 'access1');
      lift.hold('up', true);
      until(lift, 'the car to leave its open door', (l) => l.h > 0.5);
      lift.hold('up', false);
      lift.advance(1);
      check(lift.h < top && Math.abs(lift.v) < 0.01, 'let go of, it goes on');
      lift.set('mode', 'auto');
      go(lift, 1, 120);
    });

    test(`${which}: it relevels as the load changes, and levels with its doors open, but never runs with them open`, () => {
      const lift = start(Kind);
      if (last === 2) { lift.press('car2'); until(lift, 'the second floor', there(1)); lift.configure({ packing: 1 }); } else go(lift, 1);
      lift.set('carStop', false);
      lift.hold('doorOpen', true);
      for (let k = 0; k < 60; ++k) {
        lift.configure({ load: k % 20 < 10 ? 1134 : 0 });
        lift.advance(1);
        check(Math.abs(lift.h - lift.floors[1]) < 1.2 * Inch, `${inches(lift.h - lift.floors[1])} off, with its doors open`);
      }
      lift.press('car1');
      lift.advance(8);
      check(Math.abs(lift.h - lift.floors[1]) < 1.2 * Inch, 'it left with its doors open');
      lift.hold('doorOpen', false);
      lift.configure({ load: 0, packing: 0 });
      until(lift, 'the first floor', there(0));
      return `${lift.relevels} times`;
    });

    test(`${which}: a floor locked out takes no car call, and a gate bypass lets it run only by hand`, () => {
      const lift = start(Kind), c = lift.controller;
      c.locked[1] = true;
      lift.press('car2');
      lift.advance(5);
      check(lift.h < 0.05 && !c.car[1], 'it answers a call to a floor locked out');
      c.locked[1] = false;
      lift.turnOn('gate', true);
      lift.press('car2');
      lift.advance(6);
      check(lift.h < 0.05, 'it runs with the gate bypassed');
      lift.turnOn('gate', false);
      until(lift, 'the second floor', there(1));
    });

    test(`${which}: every variable there is does something, and the car runs with each at either end`, () => {
      const source = [Computer, Kind === HydroComputerLift ? HydroComputer : TractionComputer, Pattern, Kind].map(String).join('\n'), { variables } = new Kind('center').controller;
      for (const key of Object.keys(variables)) check(new RegExp(`\\bv\\.${key}\\b|\\{[^}]*\\b${key}\\b[^}]*\\} = (this|c|computer)\\.v\\b`).test(source), `${key} is never looked at`);
      // All but those that would keep the brake from lifting, or trip it for
      // going at its own speed.
      for (const end of ['least', 'most']) {
        const lift = start(Kind);
        for (const [key, v] of Object.entries(variables)) if (!['lobby', 'fireFloor', 'pick', 'hold', 'over'].includes(key)) lift.change(key, v[end]);
        lift.advance(1);
        lift.press(`car${last + 1}`);
        until(lift, `the top, with every variable at its ${end}`, (l) => Math.abs(l.h - l.top) < 2 * Inch && Math.abs(l.v) < 0.01, 400);
        lift.restore();
        check(Object.entries(variables).every(([key, v]) => lift.controller.v[key] === v.set), 'a reset does not put them back');
      }
      return `${Object.keys(variables).length} variables`;
    });

    // ---- The programmer's tools. ----

    test(`${which}: every place in the tool’s menus can be gone to and come back from, and what it shows fits`, () => {
      const lift = start(Kind), { tool, controller: c } = lift, seen = new Set();
      lift.set('carStop', true);
      lift.advance(2);
      lift.set('carStop', false);
      lift.advance(12);
      const look = (display, across) => {
        const { lines } = tool[display];
        check(lines.length === 2 && lines.every((l) => l.length === across && !/undefined|NaN|\[object/.test(l) && [...l].every((letter) => letter >= ' ' && letter <= 'z')), `“${lines.join('|')}”`);
        return lines.join('|');
      };
      const walk = (display, across, deep) => {
        if (tool[display].now.cursor) return;  // a number to change
        // Down it, opening each thing in turn.
        for (let k = 0, before = ''; k < 60; ++k) {
          const now = look(display, across);
          if (now === before) break;
          before = now;
          const level = tool[display].pile.length;
          if (deep < 6 && !/Clear|ClrFlts|Reset|Status|ENTER|MODE/.test(now.split('|').find((l) => l[0] === '>') || '>Status')) {
            tool.press(display, 'enter');
            if (tool[display].pile.length > level && !seen.has(look(display, across) + deep)) {
              seen.add(look(display, across) + deep);
              walk(display, across, deep + 1);
            }
            while (tool[display].pile.length > level) tool.press(display, 'mode');
          }
          tool.press(display, 'down');
        }
      };
      for (const [display, across] of [['screen', 24], ['guard', 8]]) {
        look(display, across);
        tool.press(display, 'mode');
        walk(display, across, 0);
        tool[display].home();
      }
      c.car.fill(false);
      lift.set('power', false);
      lift.advance(8);
      tool.press('screen', 'mode');
      check(tool.screen.pile.length === 0 || Kind === HydroComputerLift, 'it works with no supply');
      return `${seen.size} screens`;
    });

    test(`${which}: the tool changes a variable a digit at a time, keeps it within its limits, and places calls`, () => {
      const lift = start(Kind), { tool, controller: c } = lift, press = (...buttons) => buttons.forEach((b) => tool.press('screen', b)), shown = () => tool.screen.lines.find((l) => l[0] === '>')?.slice(1).trim();
      const to = (name) => { for (let k = 0; k < 60 && shown() !== name; ++k) press('down'); check(shown() === name, `no ${name}: ${tool.screen.lines.join('|')}`); press('enter'); };
      press('mode');
      to('Adjustable Variables');
      to('Car Timers');
      to(c.variables.carDwell.name);
      const from = c.v.carDwell;
      check(tool.screen.note.length > 20, 'nothing is said of it');
      press('up');
      check(c.v.carDwell === from && tool.screen.cursor, 'it changed before it was stored');
      press('enter');
      check(c.v.carDwell > from, `it is ${c.v.carDwell}`);
      for (let k = 0; k < 9; ++k) press('up', 'mode');
      for (let k = 0; k < 9; ++k) press('up');
      press('enter');
      const { least, most } = c.variables.carDwell;
      check(c.v.carDwell >= least && c.v.carDwell <= most, `it is ${c.v.carDwell}`);
      tool.screen.home();
      press('mode');
      to('Set Calls and Lockouts');
      to('Car Call 2');
      until(lift, 'the second floor', there(1));
      tool.screen.home();
      press('mode');
      to('Job Statistics');
      check(/Car Calls +1 */.test(tool.screen.lines[0]), tool.screen.lines[0]);
    });

    // ---- The drawing. ----

    test(`${which}: its tape, its boards and its displays are drawn as they are`, () => {
      const building = build(Kind, Entrance.center, new Kind('center')), lift = start(Kind), { taped, room } = building, { boards } = room, [bx, by, bz] = boards.middle, out = room.outside || ((at) => at), eye = out([bx, by, bz + 1]);
      const pose = () => building.pose(lift, { eye, camera: { target: out(boards.middle), eye, distance: 1, aspect: 1.5 } }), { boards: wired } = lift.controller;
      for (const h of [0, 0.4 * Inch, 3 * Inch, -5 * Inch, 1.4, lift.floors[1], lift.floors[1] - 18 * Inch, lift.floors[last]]) {
        hang(lift, h);
        lift.tape.reset();
        lift.seen = lift.switches(0);
        pose();
        for (const [name, [, y, z]] of Object.entries(taped.sensorsAt)) {
          // On if a magnet is drawn behind it.
          const over = taped.magnets.some((part) => [...part.shapes.values()].some(({ points }) => { for (let i = 0; i < points.length; i += 72) { const zs = [], ys = []; for (let k = i; k < i + 72; k += 3) { zs.push(points[k + 2]); ys.push(points[k + 1]); } if (z > Math.min(...zs) && z < Math.max(...zs) && h + y > Math.min(...ys) + 1e-3 && h + y < Math.max(...ys) - 1e-3) return true; } return false; }));
          const at = taped.sensorsAt[name];
          check(at.every(Number.isFinite) && (taped.lamps[name].glow > 0) === over, `${name} at ${inches(h)}: drawn ${over ? 'on' : 'off'} a magnet`);
        }
      }
      lift.reset();
      lift.press('car2');
      for (let k = 0; k < 40; ++k) {
        lift.advance(0.4);
        pose();
        const out = lift.controller.outputs(), { io } = lift.controller;
        for (const { inputs, outputs } of Object.values(wired)) {
          for (const name of inputs) check(io[name] !== undefined, `no input ${name}`);
          for (const name of outputs) check(out[name] !== undefined, `no output ${name}`);
        }
        for (const [name, part] of Object.entries(boards.lamps.in)) check(part.visible === !!io[name], `${name}’s lamp`);
        for (const [name, part] of Object.entries(boards.lamps.out)) check(part.visible === !!out[name], `${name}’s lamp`);
        const written = boards.lcd.screen.cells.map(({ letter, part }) => (part.visible ? letter : ' ')).join('');
        check(written === lift.tool.screen.lines.join(''), `“${written}”`);
      }
      // All of it, wherever the car is, with every label.
      const every = (part, each) => { if (part.visible) { each(part); part.children.forEach((child) => every(child, each)); } };
      lift.set('gone', '1');
      lift.set('dead', 'DZ');
      pose();
      check(!taped.magnets[1].visible && taped.magnets[0].visible, 'the magnets gone are still there');
      every(building.root, (part) => { check(part.local.every(Number.isFinite), 'a part is nowhere'); for (const { points, normals } of part.shapes.values()) check(points.every(Number.isFinite) && normals.every(Number.isFinite), 'a shape is not all there'); });
      const labels = [building.labels(lift), building.pitLabels(lift), building.topLabels(lift), building.switchLabels(lift, [0, lift.h + 1.8, 0]), room.labels(lift), ...(room.cabinetLabels ? [room.cabinetLabels(lift)] : [room.controllerLabels(lift), room.setLabels(lift), room.machineLabels(lift)])];
      for (const { text, at } of labels.flat()) check(text && !/undefined/.test(text) && at.every(Number.isFinite), `the label ${text}`);
      for (const { at, wide, high } of Object.values(building.places(lift))) check([...at, wide, high].every(Number.isFinite), 'a place is nowhere');
      for (const { name } of lift.controller.relays) check(room.rack.relays[name], `no relay ${name}`);
      // The head is before the rail, clear of its flange and of the cam past it, its face to
      // the car, and stays under what the tape hangs from as far up as the car can go.
      const { rails: [rail], middle: [, mz], face, railTop } = building;
      check(taped.z + taped.wide < mz - 0.1 && taped.z - taped.wide > face + 0.02 && taped.x > rail && taped.sensorsAt.DZ[0] > taped.x + 0.02, 'the head runs into something');
      check(lift.floors[last] + (Kind === HydroComputerLift ? 0.21 : 0.34) + taped.up + TapeDrawing.Reach + 0.02 < railTop - 0.085, 'the head runs into the top of the tape');
      return `${labels.flat().length} labels`;
    });

    test(`${which}: each terminal switch opens where the car’s cam is drawn to meet it`, () => {
      const lift = start(Kind), building = build(Kind, Entrance.center, lift), eye = [3, 8, 16];
      for (const top of { HydroComputerLift: [0], TractionComputerLift: [100, 200, 300], MrlLift: [100, 200] }[Kind.name]) {
        if (top) lift.change('top', top);
        building.pose(lift, { eye });
        tree(building, lift, (h) => { hang(lift, h); lift.seen = lift.switches(0); }, `set for ${top} fpm`);
        hang(lift, 0);
      }
      return `${building.rollers.length} switches`;
    });
  }

  // ---- What only the traction one has. ----

  test('Traction computer: at any speed and load it stops level, with the current it is made for', () => {
    let most = 0, peak = 0;
    for (const top of [100, 200, 300]) for (const load of [0, 1134]) {
      const lift = start(TractionComputerLift, { load });
      lift.change('top', top);
      for (const floor of [3, 0]) {
        go(lift, floor);
        most = Math.max(most, Math.abs(lift.h - lift.floors[floor]));
        peak = Math.max(peak, lift.last.peak);
        check(Math.abs(lift.last.top / Fpm - top) < 0.05 * top, `${(lift.last.top / Fpm).toFixed(0)} fpm, set for ${top}`);
      }
      check(!faults(lift).length, `${faults(lift).join()} at ${top} fpm`);
    }
    check(most < 0.3 * Inch, `${inches(most)} off`);
    return `within ${inches(most)}, ${peak.toFixed(0)} A at the most`;
  });

  test('Traction computer: the longer the drive waits after the brake, the further the car drifts', () => {
    const said = [];
    for (const [load, call] of [[0, 0], [1134, 2]]) {
      const drifts = [0, 0.2, 0.5].map((wait) => {
        const lift = start(TractionComputerLift, { load });
        lift.change('take', wait);
        go(lift, 1);
        until(lift, 'the doors to shut', (l) => l.control.state === 'closed');
        go(lift, call);
        until(lift, 'the brake to set', (l) => l.works.shoes === 0);
        check(!faults(lift).length, `${wait} s: ${faults(lift).join()}`);
        return lift.last.back;
      });
      check(drifts[0] < 0.4 * Inch && drifts[1] > 2 * drifts[0] && drifts[2] > 2 * drifts[1] && drifts[2] < 6 * Inch, drifts.map(inches).join(', '));
      said.push(drifts.map(inches).join(', '));
    }
    return said.join('; ');
  });

  test('Traction computer: it learns the hoistway on inspection, and finds the floors where they are', () => {
    const lift = start(TractionComputerLift), { controller: c, tool } = lift;
    check(!c.startLearn(), 'it learns while in service');
    lift.set('mode', 'inspection');
    lift.advance(1);
    c.learned.fill(0);
    check(c.startLearn(), 'it will not start');
    until(lift, 'it to be done', () => !c.learning, 200);
    lift.floors.forEach((y, k) => check(Math.abs(c.learned[k] - y) < 0.3 * Inch, `floor ${k + 1} at ${inches(c.learned[k])}`));
    lift.set('mode', 'auto');
    go(lift, 2, 120);
    check(tool.screen.lines.length === 2, 'the tool is lost');
    return c.learned.map((v) => (v / Inch).toFixed(1)).join(', ');
  });

  test('The SCR drive tunes itself to the motor, and forgets what is not saved with its supply', () => {
    const lift = start(TractionComputerLift), { drive, tool: { keypad } } = lift, dial = (n) => { keypad.number = n; keypad.data = true; };
    const { ohms } = drive.p;
    dial(997);
    keypad.press('enter');
    lift.advance(3);
    check(!drive.tuning, 'it tunes itself in service');
    lift.set('mode', 'inspection');
    lift.advance(1);
    dial(997);
    keypad.press('enter');
    check(drive.tuning, 'it will not tune itself');
    until(lift, 'it to be done', () => !drive.tuning, 60);
    check(!drive.fault && Math.abs(drive.found.ohms - 0.25) < 0.02 && Math.abs(drive.found.henries - 4) < 0.5, JSON.stringify(drive.found));
    const cut = () => { lift.set('power', false); lift.advance(3); lift.set('power', true); lift.advance(3); };
    dial(4);
    keypad.press('up');
    check(drive.p.ohms > ohms, 'the keypad does not change it');
    cut();
    check(drive.p.ohms === ohms, 'it is kept without being saved');
    dial(4);
    keypad.press('up');
    const changed = drive.p.ohms;
    dial(994);
    keypad.press('enter');
    cut();
    check(drive.p.ohms === changed, 'it is lost though it was saved');
    return `${drive.found.ohms.toFixed(3)} Ω, ${drive.found.henries.toFixed(1)} mH`;
  });

  test('The drive’s keypad has something to show for every number, in figures it has', () => {
    const lift = start(TractionComputerLift), { keypad } = lift.tool, seen = new Set();
    lift.press('car3');
    for (let round = 0; round < 12; ++round) {
      lift.advance(1);
      for (const number of keypad.numbers) for (const data of [true, false]) {
        Object.assign(keypad, { number, data });
        const { text, name } = keypad.shown, figures = Displays.figures(text, 6);
        check(name && !/undefined|NaN/.test(text + name), `${number}: ${text}, ${name}`);
        for (const figure of figures) check(figure === ' ' || figure === '-' || Displays.bars(figure).length > 0, `no figure for ${figure} in ${text}`);
        check(text.replace(/\./g, '').length <= 6, `${text} does not fit`);
        seen.add(number);
      }
    }
    return `${seen.size} numbers`;
  });

  test('Traction computer: its speed changed in the middle of a run, it stops at the floor with nothing in its log', () => {
    for (const [from, to] of [[100, 300], [300, 100], [200, 300]])
      for (const way of [1, -1]) for (const short of [3, 1.9, 1, 0.4]) {
        const lift = start(TractionComputerLift, { load: 500 }), told = `${from} to ${to} fpm, ${short} m short going ${way > 0 ? 'up' : 'down'}`;
        lift.change('top', from);
        if (way < 0) { go(lift, 3); until(lift, 'the doors to shut', (l) => l.sim.doorsProved); }
        const floor = way > 0 ? 3 : 0;
        lift.press(`car${floor + 1}`);
        until(lift, 'it to come near', (l) => way * (l.floors[floor] - l.h) < short);
        lift.change('top', to);
        until(lift, 'the floor', there(floor), 30);
        check(!faults(lift).length && !lift.faults.length, `${told}: ${[...faults(lift), ...lift.faults]}`);
      }
  });

  test('Slowing in a hurry it never speeds up on the way, and is down to nothing at the floor', () => {
    const lift = start(TractionComputerLift), { controller: c } = lift;
    for (const top of [100, 200, 300]) {
      lift.change('top', top);
      const r = c.rates(top);
      for (const far of [1, 0.8, 0.5]) {
        const p = new Pattern();
        Object.assign(p, { v: r.top, state: 'slowing', hurry: true });
        let left = far * c.ends.slow, t = 0;
        for (let was = p.v; p.step(1e-3, left, r); was = p.v) {
          check(p.v <= was + 1e-9, `at ${top} fpm it went from ${was} to ${p.v} m/s, ${left} m short`);
          left -= p.v * 1e-3;
          check((t += 1e-3) < 20 && left > -0.3, `at ${top} fpm, from ${far}: ${left} m short after ${t} s`);
        }
        check(far < 0.8 || Math.abs(left) < 0.02, `at ${top} fpm, from ${far}, it stops ${left} m short`);
      }
    }
  });

  test('The safety processor keeps a speed set by hand until the one worked out for it changes', () => {
    const lift = start(TractionComputerLift), { controller: c } = lift, plain = c.guard.v.end;
    c.guard.adjust('end', 77);
    lift.change('carDwell', 9);
    lift.change('level', 6);
    check(c.guard.v.end === 77, `${c.guard.v.end} fpm`);
    lift.change('top', 300);
    check(c.guard.v.end > plain, `${c.guard.v.end} fpm at 300, ${plain} before`);
    lift.restore();
    check(c.guard.v.end === plain, 'not back as it was');
  });

  test('The drive’s speed is given in feet per minute', () => {
    const desk = new TractionComputerDesk('center', 4), { lift } = desk, told = () => desk.readings.drive.find(([name]) => name === 'Told to go')[1]();
    check(told() === '0 fpm', told());
    lift.press('car4');
    until(lift, 'full speed', (l) => l.h > 5);
    check(told() === '200 fpm', told());
  });

  for (const Kind of Kinds) test(`${named(Kind)}: come to the last floor with its lantern lit to go on, it still answers`, () => {
    for (const end of [1, -1]) {
      const lift = start(Kind), { controller: c } = lift, last = lift.floors.length - 1;
      if (end > 0) go(lift, last);
      until(lift, 'the doors to shut', (l) => l.sim.doorsProved);
      Object.assign(c, { lantern: end, way: end, stopping: true });
      go(lift, 1);
    }
  });
  test('Hydraulic computer: having missed a floor with a sensor dead, it goes on answering once that is mended', () => {
    const lift = start(HydroComputerLift);
    lift.set('dead', 'US');
    for (const call of ['hall2U', 'car3']) lift.press(call);
    lift.advance(60);
    lift.clearFaults();
    for (const floor of [1, 0, 2]) go(lift, floor);
  });

  test('Hydraulic computer: the time its pump ran for nothing is let go by clearing the faults, or on inspection', () => {
    for (const cure of [(lift) => lift.clearFaults(), (lift) => { lift.set('mode', 'inspection'); lift.advance(1); lift.set('mode', 'auto'); }]) {
      const lift = start(HydroComputerLift);
      lift.works.configure({ shutoff: false });
      lift.press('car3');
      until(lift, 'most of it to go by', (l) => l.controller.trying > 50);
      lift.works.configure({ shutoff: true });
      cure(lift);
      go(lift, 2);
      check(!lift.controller.low && !lift.faults.length, `${lift.faults}`);
    }
  });

  test('Every letter there is has dots of its own', () => {
    const drawn = new Map();
    for (let k = 33; k <= 122; ++k) {
      const letter = String.fromCharCode(k), dots = JSON.stringify(Displays.dots(letter));
      check(dots.length > 4 && !drawn.has(dots), `${letter} is the same as ${drawn.get(dots)}`);
      drawn.set(dots, letter);
    }
  });
}
