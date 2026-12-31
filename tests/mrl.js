'use strict';

// The elevator with no machine room: its gearless machine, its drive and its two brakes,
// what is done by hand from the cabinet, and the drawing of it. What it shares with the
// others with a computer is tested with those.
function MrlTests({ test, check }) {
  const { Inch, Pound, Fpm, Foot, Gravity } = Traction, { PI } = Math, D = Inverter, Pull = D.Torque;
  const near = (a, b, within, what) => check(Math.abs(a - b) <= within, `${what}: ${a.toFixed(4)}, not ${b.toFixed(4)}`), inches = (v) => `${(v / Inch).toFixed(2)} in.`;
  const start = ({ load = 0, stops = 4, kind = 'center', ...settings } = {}) => {
    const lift = new MrlLift(kind, stops);
    lift.works.configure({ ...settings, load: load * Pound });
    lift.reset();
    lift.advance(0.5);
    return lift;
  };
  const until = (lift, what, so, most = 60, each = () => {}) => {
    const from = lift.works.time;
    while (!so(lift)) {
      check(lift.works.time - from < most, `waited ${most} s for ${what}: ${lift.status[0]}, ${lift.faults.join(', ') || 'no faults'}, ${lift.controller.log.map(({ name }) => name).join(', ')}`);
      lift.advance(0.05);
      each(lift);
    }
  };
  const there = (floor) => (l) => l.near === floor && Math.abs(l.h - l.floors[floor]) < 0.4 * Inch && Math.abs(l.v) < 0.002 && l.control.state === 'open';
  const go = (lift, floor, each) => { lift.press(`car${floor + 1}`); until(lift, `floor ${floor + 1}`, there(floor), 60, each); };
  const under = (lift, floor, speed = 0.95) => { lift.press(`car${floor + 1}`); until(lift, 'it to be under way', (l) => Math.abs(l.v) > speed); };

  test('MRL: at any speed and load it stops level, within what its motor is made for', () => {
    let most = 0, peak = 0;
    for (const top of [100, 150, 200]) for (const load of [0, 1250, 2500]) {
      const lift = start({ load });
      lift.change('top', top);
      for (const floor of [3, 0]) {
        go(lift, floor);
        most = Math.max(most, Math.abs(lift.h - lift.floors[floor]));
        peak = Math.max(peak, lift.last.peak);
        check(Math.abs(lift.last.top / Fpm - top) < 0.03 * top, `${(lift.last.top / Fpm).toFixed(0)} fpm, set for ${top}`);
        check(lift.last.back < 0.05 * Inch && lift.works.slipped < 1e-3, `it drops ${inches(lift.last.back)}, and its ropes slip ${inches(lift.works.slipped)}`);
      }
      check(!lift.faults.length && !lift.controller.log.length, `${lift.faults} ${lift.controller.log.map(({ name }) => name)} at ${top} fpm`);
    }
    check(most < 0.2 * Inch && peak < 1.5 * D.RatedCurrent, `${inches(most)} off, ${peak.toFixed(1)} A`);
    return `within ${inches(most)}, ${peak.toFixed(1)} A at the most`;
  });

  test('MRL: its sheave turns as fast as its plate says, and pulls what it says with a full car', () => {
    const lift = start({ load: 2500, stops: 8 }), y = lift.works;
    under(lift, 7, 0.99 * Gearless.Rated);
    lift.advance(3);
    near((Math.abs(y.worm) * 30) / PI, D.Rated, 3, 'rpm');
    near(Math.abs(lift.drive.hertz), 20.2, 0.6, 'the motor’s frequency');
    check(y.torque > 0.75 * Pull && y.torque < 1.05 * Pull && lift.drive.volts > 0.7 * 340 && lift.drive.volts < 1.1 * 340, `${(y.torque * 0.7376).toFixed(0)} lb-ft at ${lift.drive.volts.toFixed(0)} V`);
    // As fast again as the car, for the ropes are doubled.
    near(y.worm * Gearless.Sheave, 2 * y.v, 0.01, 'the ropes');
    return `${((y.worm * 30) / PI).toFixed(0)} rpm, ${(y.torque * 0.7376).toFixed(0)} lb-ft, ${y.current.toFixed(1)} A, ${lift.drive.volts.toFixed(0)} V`;
  });

  test('MRL: with its load cell not connected the car drops, or rises, as the brakes let go', () => {
    const back = (load, cell) => { const lift = start({ load, cell }); go(lift, 1); until(lift, 'its doors to shut', (l) => l.control.state === 'closed'); go(lift, load ? 2 : 0); return lift.last.back; };
    const said = [[0, 'rises'], [2500, 'drops']].map(([load, does]) => {
      const with_ = back(load, false), without = back(load, true);
      check(with_ < 0.05 * Inch && without > 0.5 * Inch && without < 4 * Inch, `${load} lb: ${inches(with_)} with it, ${inches(without)} without`);
      return `${does} ${inches(without)}`;
    });
    return said.join(', ');
  });

  test('MRL: either brake alone stops a full car and holds it, and with both it holds 125% and more', () => {
    const slid = [];
    for (const stuck of [false, true]) for (const [load, from, to] of [[2500, 3, 0], [2500, 0, 3], [0, 3, 0], [0, 0, 3]]) {
      const lift = start({ load });
      check(lift.works.brakeHolds > 1.25, `it holds ${(100 * lift.works.brakeHolds).toFixed(0)}%`);
      if (from) { go(lift, from); until(lift, 'its doors to shut', (l) => l.control.state === 'closed'); }
      under(lift, to);
      const at = lift.h;
      if (stuck) lift.configure({ brakeStuck: true });
      lift.set('power', false);
      until(lift, 'it to stop', (l) => Math.abs(l.v) < 1e-4, 6);
      const far = Math.abs(lift.h - at);
      check(far < (stuck ? 1.2 : 0.45), `with ${stuck ? 'one brake' : 'both'} it ran on ${inches(far)}`);
      const stands = lift.h;
      lift.advance(4);
      check(Math.abs(lift.h - stands) < 1e-3, `it creeps, held by ${stuck ? 'one brake' : 'both'}`);
      if (load && !to) slid.push(inches(far));
    }
    return `a full car going down stops in ${slid[0]}, with one brake in ${slid[1]}`;
  });

  test('MRL: with a brake that will not set the motor holds it at the floor, and it goes nowhere until that is mended', () => {
    const lift = start({ load: 2500 });
    lift.press('car3');
    until(lift, 'it to be under way', (l) => l.v > 0.9);
    lift.configure({ brakeStuck: true });
    lift.advance(20);
    check(lift.controller.log.some(({ name }) => /Brake Drop/.test(name)), lift.controller.log.map(({ name }) => name).join());
    near(lift.h, lift.floors[2], 0.5 * Inch, 'where it is');
    lift.clearFaults();
    go(lift, 0);
  });

  test('MRL: its brakes let off from the cabinet, power or none, it drifts the way its weight takes it, slowly, and goes back into service', () => {
    const said = [];
    for (const power of [true, false]) for (const [load, way] of [[0, 1], [2500, -1]]) {
      const lift = start({ load });
      go(lift, 2);
      until(lift, 'its doors to shut', (l) => l.control.state === 'closed');
      lift.set('power', power);
      lift.advance(1);
      const from = lift.h;
      let most = 0;
      lift.hold('lever', true);
      for (let k = 0; k < 160; ++k) { lift.advance(0.05); most = Math.max(most, Math.abs(lift.v)); }
      check(way * (lift.h - from) > 0.4 && most < 40 * Fpm, `it went ${inches(lift.h - from)}, at up to ${(most / Fpm).toFixed(0)} fpm`);
      check(/^Brakes off/.test(lift.status[0]), lift.status[0]);
      lift.release();
      until(lift, 'the brakes to hold it', (l) => !l.works.v && !l.works.lifts[0] && !l.works.lifts[1], 3);
      lift.set('power', true);
      lift.advance(3);
      go(lift, 0);
      check(!lift.faults.length, lift.faults.join());
      said.push(`${(most / Fpm).toFixed(0)} fpm`);
    }
    return said.join(', ');
  });

  test('MRL: its brakes are not let off by hand while it runs, and there is no wheel to turn it by', () => {
    const lift = start();
    under(lift, 3);
    lift.hold('lever', true);
    lift.advance(0.5);
    check(lift.contacts.SAF && lift.v > 0.9 && !lift.manned, lift.status[0]);
    lift.release();
    until(lift, 'the top', there(3));
    until(lift, 'its doors to shut', (l) => l.control.state === 'closed');
    for (const what of ['windUp', 'windDown']) { lift.hold(what, true); lift.advance(2); lift.release(); }
    near(lift.h, lift.floors[3], 0.4 * Inch, 'where it is');
  });

  test('MRL: what the car gives back goes into the resistor. Without that the drive trips, and mended it goes on', () => {
    const lift = start(), { drive } = lift;
    let high = 0, on = 0;
    go(lift, 3, () => { high = Math.max(high, drive.bus); on += drive.chopping; });
    check(on > 20 && high > 740 && high < 770, `${high.toFixed(0)} V on the bus, on ${on} times`);
    // Down with nothing in it, it takes from the building all the way.
    on = 0;
    until(lift, 'its doors to shut', (l) => l.control.state === 'closed');
    go(lift, 0, (l) => { if (l.v < -0.9) on += drive.chopping; });
    check(!on, 'the resistor is on as it lifts the counterweight');
    lift.configure({ resistor: true });
    lift.press('car4');
    until(lift, 'the drive to trip', (l) => l.controller.log.some(({ name }) => name === 'Drive Bus Overvoltage'), 20);
    until(lift, 'it to stop', (l) => Math.abs(l.v) < 0.01 && l.works.lifts.every((off) => !off));
    lift.clearFaults();
    go(lift, 3);
    return `${high.toFixed(0)} V`;
  });

  test('MRL: a phase of the motor’s or of the supply’s lost, or its encoder, stops it, and mended it goes on', () => {
    const said = [];
    for (const [what, wrong, right] of [['motor phase', (l) => l.configure({ motorPhase: true })], ['supply phase', (l) => l.set('phase', true)], ['encoder', (l) => l.set('encoder', true)], ['supply', (l) => l.set('power', false), (l) => l.set('power', true)]]) {
      const lift = start({ load: 2500 });
      under(lift, 3);
      const from = lift.h;
      wrong(lift);
      until(lift, `it to stop with the ${what} lost`, (l) => !l.v && !l.works.lifts[0], 8);
      check(Math.abs(lift.h - from) < 1.5, `${what}: it ran on ${inches(lift.h - from)}`);
      said.push(`${what}: ${lift.drive.fault || lift.controller.log.map(({ name }) => name)[0] || 'stopped'}`);
      if (right) { right(lift); lift.advance(3); } else lift.clearFaults();
      go(lift, 1);
      check(!lift.faults.length, `${what}: ${lift.faults}`);
    }
    return said.join('; ');
  });

  test('MRL: with its motor’s contactor open and turned by the car, the motor’s own magnets hold it back', () => {
    const lift = start({ load: 2500 }), y = lift.works;
    go(lift, 3);
    until(lift, 'its doors to shut', (l) => l.control.state === 'closed');
    lift.set('power', false);
    lift.advance(1);
    lift.hold('lever', true);
    lift.advance(5);
    check(!lift.contacts.MC && y.worm < 0 && y.torque > 0 && y.torque * -y.worm > 50, `${y.torque.toFixed(0)} N·m at ${y.worm.toFixed(2)} rad/s`);
    // With that phase open it holds back less, and the governor and the safeties are there.
    lift.configure({ motorPhase: true });
    until(lift, 'the safeties to have it', (l) => l.works.wedges > 0, 12);
    lift.release();
    lift.advance(2);
    check(lift.status[0] === 'Held by the safeties' && !y.v, lift.status[0]);
  });

  test('MRL: held by its safeties, it is freed from the cabinet and the car’s top, with no handwheel', () => {
    for (const load of [0, 2500]) {
      const lift = start({ load });
      go(lift, 3);
      until(lift, 'its doors to shut', (l) => l.control.state === 'closed');
      under(lift, 0);
      lift.tripGovernor();
      until(lift, 'the safeties to have it', (l) => !l.v && l.works.wedges > 0, 10);
      lift.advance(2);
      lift.set('mode', 'inspection');
      lift.resetGovernor();
      lift.resetPlank();
      lift.advance(1);
      lift.hold('up', true);
      until(lift, 'the wedges to let go', (l) => !l.works.wedges, 20);
      lift.release();
      lift.advance(1);
      lift.set('mode', 'auto');
      go(lift, 1);
      check(!lift.faults.length, lift.faults.join());
    }
  });

  test('The AC drive tunes itself to the motor with its brakes set, and only on inspection', () => {
    const lift = start(), { drive, tool: { keypad } } = lift, dial = (n) => { keypad.number = n; keypad.data = true; };
    dial(997);
    keypad.press('enter');
    check(!drive.tuning && keypad.shown.text === 'no', 'it tunes itself in service');
    lift.set('mode', 'inspection');
    lift.advance(1);
    dial(4);
    for (let k = 0; k < 4; ++k) keypad.press('up');
    check(drive.p.ohms > D.Resistance, 'the keypad does not change it');
    dial(997);
    keypad.press('enter');
    check(drive.tuning, 'it will not tune itself');
    until(lift, 'it to be done', () => !drive.tuning, 30);
    near(drive.found.ohms, D.Resistance, 0.02, 'the resistance');
    near(drive.found.henries, 1000 * D.Inductance, 0.3, 'the inductance');
    near(lift.h, 0, 1e-3, 'it moved');
    lift.set('power', false);
    lift.advance(2);
    lift.set('power', true);
    lift.advance(2);
    check(drive.p.ohms === D.Resistance, 'it is kept without being saved');
    return `${drive.found.ohms.toFixed(2)} Ω, ${drive.found.henries.toFixed(1)} mH`;
  });

  test('The AC drive’s keypad has something to show for every number, and the car runs with each at either end', () => {
    const lift = start({ load: 1000 }), { keypad } = lift.tool, { drive } = lift, seen = new Set();
    keypad.data = false;
    for (let k = 0; k < keypad.numbers.length; ++k) {
      keypad.press('down');
      seen.add(keypad.number);
      keypad.press('enter');
      const { text, name } = keypad.shown;
      check(name && text.replace('.', '').length <= 6 && !/NaN|undefined/.test(text + name), `${keypad.number}: ${text}`);
      keypad.press('mode');
    }
    check(seen.size === keypad.numbers.length && seen.size === Object.keys(D.Functions).length + Object.keys(D.Displays).length + Object.keys(D.Commands).length, `${seen.size} seen`);
    // Those that say how the motor is made are not to be lied to about it.
    for (const n of ['40', '42', '43', '60', '85']) for (const end of ['least', 'most']) {
      const { [end]: v, set, key } = D.Functions[n];
      drive.adjust(n, v);
      check(Math.abs(drive.p[key] - v) < 1e-9, key);
      go(lift, lift.near ? 0 : 1);
      until(lift, 'its doors to shut', (l) => l.control.state === 'closed');
      drive.adjust(n, set);
    }
    check(!lift.faults.length, lift.faults.join());
    return `${seen.size} numbers`;
  });

  // ---- The drawing. ----

  const every = (part, each, world = Matrix.identity()) => {
    if (!part.visible) return;
    const at = Matrix.times(world, part.local);
    each(part, at);
    for (const child of part.children) every(child, each, at);
  };
  const bounds = (part) => {
    const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
    every(part, (p, at) => { for (const { points } of p.shapes.values()) for (let i = 0; i < points.length; i += 3) Matrix.apply(at, [points[i], points[i + 1], points[i + 2]]).slice(0, 3).forEach((v, k) => { low[k] = Math.min(low[k], v); high[k] = Math.max(high[k], v); }); });
    return { low, high };
  };
  const apart = (a, b, by, what) => check([0, 1, 2].some((k) => a.low[k] - b.high[k] > by || b.low[k] - a.high[k] > by), `${what} meet`);
  const eye = [3, 8, 16];
  const place = (building, lift, h) => {
    lift.works.hang(h);
    lift.near = lift.nearest(h);
    lift.seen = lift.switches(0);
    building.pose(lift, { eye });
  };

  for (const kind of Entrance.all)
    test(`The MRL stands clear of itself with ${kind.key} doors, wherever the car is, and as far past the ends as it can go`, () => {
      const lift = new MrlLift(kind.key, 4), building = new MrlBuilding(kind, lift), { room, roomFloor: F, cab } = building, { top, make } = lift.works;
      // Down on its buffer or the counterweight on its, pressed all the way in.
      const past = Traction.Runby + make.stroke + 0.04;
      let points = 0;
      for (const h of [-past, 0, 1.8, 4, 7.3, top, top + past]) {
        place(building, lift, h);
        points = 0;
        every(building.root, (part, at) => {
          check(at.every(Number.isFinite), 'a part is nowhere');
          for (const shape of part.shapes.values()) { points += shape.points.length / 3; if (h === 0) check(shape.points.every(Number.isFinite) && shape.normals.every(Number.isFinite), 'a shape is not all there'); }
        });
        for (const labels of [building.labels(lift), building.pitLabels(lift), building.underLabels(lift), building.topLabels(lift), room.labels(lift), room.machineLabels(lift), room.hitchLabels(lift), room.driveLabels(lift), room.controllerLabels(lift), room.governorLabels(lift)])
          for (const { text, at } of labels) check(text && !/undefined/.test(text) && at.every(Number.isFinite), `the label ${text} is nowhere`);
        for (const { at, wide, high } of Object.values(building.places(lift))) check([...at, wide, high].every(Number.isFinite), 'a place is nowhere');
        const car = bounds(building.car), weight = bounds(building.counterweight);
        apart(weight, car, 0.02, 'the counterweight and the car');
        check(weight.low[0] > building.left + 0.02 && weight.low[2] > room.z1 + 0.02, 'the counterweight is in the wall');
        check(car.high[1] < F && weight.high[1] < F, `the car, up to ${car.high[1].toFixed(2)}, or the counterweight, up to ${weight.high[1].toFixed(2)}, is in the machine at ${F.toFixed(2)}`);
        check(car.low[1] > building.pit + 0.2 && weight.low[1] > building.pit + 0.2, 'one is on the pit’s floor');
      }
      place(building, lift, 0);
      // The ropes clear of the rails, the car's platform and the drive, and what is up there under the roof.
      const { drop, anchor, lead, last, rails, middle: [, mz] } = building, lanes = building.ropeLanes, wide = lanes[lanes.length - 1] + 0.004;
      for (const [x, z] of [drop, anchor]) check(Math.abs(z - mz) - wide > 0.13 && (x < cab.x0 - 0.05 || x > cab.x1 + 0.05), 'the car’s ropes run through something');
      // And of the tape's head, which is nearer the rail, and of the switches' cam, which is past them.
      const { taped, face } = building;
      check(drop[0] - 0.004 > taped.sensorsAt.DZ[0] + 0.03 && face + 0.01 < drop[1] - wide - 0.005, 'the car’s ropes run through the tape’s head or the cam');
      for (const [x] of [lead, last]) check(Math.abs(x - building.counterX) - 0.004 > 0.095 && x > building.left + 0.03 && x < rails[0] - 0.21, 'the counterweight’s ropes run through something');
      for (const part of [room.sheave, ...room.brakes.map(({ still }) => still), room.governorWheel]) check(bounds(part).high[1] < building.top - 0.02, 'something goes through the roof');
      for (const { still } of room.brakes) check(still.visible, 'no brake');
      // The cabinet beside the door's frame, across from the hall buttons, in the wall.
      const { cx, half } = room.cabinet, scene = building.scenes[3];
      check(Math.abs(cx) - half > Entrance.Half + 0.1 && Math.sign(cx) === -Math.sign(scene.callAt) && cx + half < scene.wall[1] - 0.05 && cx - half > scene.wall[0] + 0.05, `the cabinet is at ${cx.toFixed(2)}`);
      const case_ = bounds(room.inside);
      check(case_.high[2] <= room.z1 && case_.low[2] > -0.262 - scene.behind - 0.05, `it goes from ${case_.low[2].toFixed(3)} to ${case_.high[2].toFixed(3)}`);
      return `${Math.round(points / 1000)} thousand points`;
    });

  test('The MRL’s ropes go down, under the car and up again as long as they are simulated, and none is made or lost', () => {
    const lift = new MrlLift(), building = new MrlBuilding(Entrance.center, lift), { ropes, room, under } = building, r = Gearless.Sheave, { top, make } = lift.works;
    const long = (part) => Math.hypot(part.local[4], part.local[5], part.local[6]);
    const car = () => ropes.down.reduce((sum, part) => sum + long(part), 0) / ropes.down.length, all = () => car() + long(ropes.up) + long(ropes.lead) + long(ropes.last);
    place(building, lift, 0);
    near(car(), lift.works.carRopes, 0.03, 'the car’s ropes');
    place(building, lift, top);
    near(long(ropes.lead), make.counterRopes + top, 0.03, 'the counterweight’s');
    const at = [0, 2.2, 5, top].map((h) => { place(building, lift, h); return all(); });
    for (const v of at) near(v, at[0], 0.03, 'the ropes');
    // Each run meets its sheave where that turns up, or down.
    const [x, y, z] = room.sheaveAt;
    near(x + r, building.drop[0], 1e-9, 'the car’s side of the sheave');
    near(x - r, building.lead[0], 1e-9, 'the counterweight’s');
    near(z, building.counterZ, 1e-9, 'the counterweight’s sheave under it');
    near(room.path.at(0.4 + (PI * r) / 2)[1], y + r, 1e-9, 'over the top');
    building.carSheavesAt.forEach(([sx, , sz], k) => {
      const end = k ? building.anchor : building.drop;
      near(Math.hypot(sx - end[0], sz - end[1]), r, 1e-9, 'a sheave under the car');
    });
    // They cross under its middle.
    const [mx, mz] = building.middle;
    near((building.drop[0] + building.anchor[0]) / 2, mx, 1e-9, 'the middle');
    near((building.drop[1] + building.anchor[1]) / 2, mz, 1e-9, 'the middle');
    return `${(at[0] + 3 * PI * r + under.long - 2 * r).toFixed(1)} m each`;
  });

  test('The MRL’s sheaves turn with the ropes on them, twice as far at the machine as at the car', () => {
    const lift = start(), building = new MrlBuilding(Entrance.center, lift), r = Gearless.Sheave, turned = (part) => Math.atan2(part.local[1], part.local[0]), pose = () => building.pose(lift, { eye }), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    under(lift, 3, 0.5);
    let checked = 0;
    for (let k = 0; k < 20; ++k) {
      pose();
      const was = [building.room.sheave, ...building.carSheaves, building.counterSheave].map(turned), h = lift.works.rope;
      lift.advance(0.05);
      pose();
      const by = lift.works.rope - h, now = [building.room.sheave, ...building.carSheaves, building.counterSheave].map(turned);
      [2, -1, -1, -1].forEach((share, i) => near(wrap(now[i] - was[i]), (share * by) / r, 0.004, `sheave ${i}`));
      ++checked;
    }
    return `${checked} times`;
  });

  test('The MRL’s cabinet opens to whoever turns to it from the landing, away from the elevator’s doors, and only then', () => {
    for (const kind of Entrance.all) {
      const lift = new MrlLift(kind.key, 4), building = new MrlBuilding(kind, lift), { room } = building, { cx, half } = room.cabinet;
      const seen = (target, from) => { building.pose(lift, { eye: from, camera: { target, eye: from, distance: Math.hypot(...target.map((v, i) => v - from[i])), aspect: 1.5 } }); return room.opened; };
      const middle = room.outside([0, 1.1, 0.02]);
      check(seen(middle, [cx, middle[1], middle[2] - 3]) === 1, 'it stays shut');
      const { low, high } = bounds(room.door), one = room.outside(low), other = room.outside(high), door = { low: one.map((v, i) => Math.min(v, other[i])), high: one.map((v, i) => Math.max(v, other[i])) };
      // Swung out over the landing, past its own far edge and clear of the doorway.
      check(door.low[2] < room.z1 - 0.6 && (cx < 0 ? door.high[0] < cx - half + 0.05 : door.low[0] > cx + half - 0.05), `it swings to ${door.low[0].toFixed(2)}, ${door.high[0].toFixed(2)}`);
      check(building.ownLabels(lift, middle, 3, [cx, middle[1], middle[2] - 3]).some(({ text }) => text === 'brake release lever'), 'its parts are not named');
      check(seen([0, middle[1], -0.2], [0, middle[1], -4]) === 0, 'it is open to someone at the doors');
      check(seen(middle, [cx, middle[1], 5]) === 0 && !room.boards.fine.visible, 'it is open to someone in the hoistway');
      check(seen([cx, 1, -0.2], [cx, 1, -3]) === 0, 'it is open to someone at the first floor');
    }
  });

  test('The MRL’s brakes, lever, lamps and drive are drawn as they are', () => {
    const lift = start(), building = new MrlBuilding(Entrance.center, lift), { room } = building, near_ = room.outside([0, 1.2, 1.5]), pose = () => building.pose(lift, { eye: near_, camera: { target: room.outside([0, 1.2, 0]), eye: near_, distance: 1.5, aspect: 1.5 } });
    const off = () => room.brakes.map(({ moving }) => moving.local[14] > 0.006), green = () => room.brakes.map(({ lamp }) => lamp.color[1] > 0.5);
    pose();
    check(!off().some(Boolean) && !green().some(Boolean), 'one is drawn off');
    under(lift, 3);
    pose();
    check(off().every(Boolean) && green().every(Boolean) && room.brakeLamp.glow > 0.4, 'one is drawn on');
    lift.configure({ brakeStuck: true });
    lift.set('carStop', true);
    lift.advance(4);
    pose();
    check(off()[0] && !off()[1], 'the one that sticks is not drawn so');
    const labels = room.machineLabels(lift).map(({ text }) => text);
    check(labels.includes('left brake: off') && labels.includes('right brake: holding'), labels.join());
    lift.set('carStop', false);
    lift.clearFaults();
    go(lift, 1);
    until(lift, 'its doors to shut', (l) => l.control.state === 'closed');
    pose();
    const was = [...room.lever.local];
    lift.hold('lever', true);
    lift.advance(0.4);
    pose();
    check(room.lever.local.some((v, i) => Math.abs(v - was[i]) > 0.2) && off().every(Boolean), 'the lever is not drawn pulled');
    lift.release();
  });
}
