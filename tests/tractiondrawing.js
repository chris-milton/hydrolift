'use strict';

// Every switch that the car's cam opens at either end of the hoistway: where it
// is drawn against where it opens, for as far past the ends as the car can go,
// and all of them in one line with room for each.
// The hydraulic car can go no farther than its plunger does.
const treeTest = (check) => (building, lift, put, when) => {
  const { cam, rollers } = building, { Made, Room } = Hoistway.Switch, ends = rollers.filter((r) => r.opens), rise = building.floors[building.floors.length - 1];
  for (const r of ends) {
    const down = !r.floor, where = r.high - (down ? cam.foot : cam.top), made = (h) => { put(h); return building.madeIn(lift.seen, r.name); };
    check(made(where - 0.002) === !down && made(where + 0.002) === down, `${r.title} does not change there, ${when}`);
    for (const [from, to] of lift.works.rope === undefined ? [[-0.22, 0.6], [rise - 0.6, rise + 0.21]] : [[-0.32, 0.6], [rise - 0.6, rise + 0.34]]) for (let h = from; h < to; h += 0.031) check(made(h) === !(building.lean(r, h) < Made), `${r.title} with the car at ${h}, ${when}`);
    for (const other of rollers) check(other === r || (Math.abs(other.high - r.high) > Room && other.pivot[0] === r.pivot[0] && other.at[0] === r.at[0] && other.at[2] === r.at[2]), `${r.title} and ${other.title} meet, ${when}`);
    if (r.moves) check(down ? r.high <= r.moves[0] + 1e-9 : r.high >= r.moves[0] - 1e-9, `${r.title} is off the end of its channel, ${when}`);
  }
  return ends.length;
};

// The traction elevator's drawing against what it does, as the hydraulic one's
// is tested, and both elevators' sides of the page.
function TractionDrawingTests({ test, check }) {
  const tree = treeTest(check);
  const T = Traction, W = TwoSpeed, { Inch } = T, Floors = T.heights(4), Top = Floors[3], { PI } = Math, near = (a, b, within, what) => check(Math.abs(a - b) <= within, `${what}: ${a.toFixed(4)}, not ${b.toFixed(4)}`);
  const eye = [3, 8, 16], P = Hoistway.Paint;
  const every = (part, each, world = Matrix.identity()) => {
    if (!part.visible) return;
    const at = Matrix.times(world, part.local);
    each(part, at);
    for (const child of part.children) every(child, each, at);
  };
  // The box round a part, with what hangs on it, where it stands.
  const bounds = (part, only = null) => {
    const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
    every(part, (p, at) => { for (const [material, { points }] of p.shapes) if (!only || material === only) for (let i = 0; i < points.length; i += 3) Matrix.apply(at, [points[i], points[i + 1], points[i + 2]]).slice(0, 3).forEach((v, k) => { low[k] = Math.min(low[k], v); high[k] = Math.max(high[k], v); }); });
    return { low, high };
  };
  const apart = (a, b, by, what) => check([0, 1, 2].some((k) => a.low[k] - b.high[k] > by || b.low[k] - a.high[k] > by), `${what} meet`);
  const place = (building, lift, h) => {
    lift.works.hang(h);
    lift.near = lift.nearest(h);
    lift.selector.place(lift.near, lift);
    lift.selector.step(0, lift);
    lift.seen = lift.switches();
    building.pose(lift, { eye });
  };

  // With each of the selectors.
  for (const selector of ['strip', 'pie', 'screw', 'two-speed motor']) for (const kind of Entrance.all)
    test(`The traction elevator stands clear of itself, with ${kind.key} doors and the ${selector}, wherever the car is`, () => {
      const ac = selector === 'two-speed motor', lift = ac ? new TwoSpeedLift(kind.key) : new TractionLift(kind.key, 4, selector), building = new TractionBuilding(kind, lift), { room, governor: g, rails } = building;
      let points = 0;
      for (const h of [-0.15, 0, 1.8, Floors[1], 6.2, Floors[2], Top, Top + 0.15]) {
        place(building, lift, h);
        points = 0;
        every(building.root, (part, at) => {
          check(at.every(Number.isFinite), 'a part is nowhere');
          for (const shape of part.shapes.values()) { points += shape.points.length / 3; if (h === 0) check(shape.points.every(Number.isFinite) && shape.normals.every(Number.isFinite), 'a shape is not all there'); }
        });
        for (const labels of [building.labels(lift), building.pitLabels(lift), building.topLabels(lift), building.safetyLabels(lift), building.switchLabels(lift, [0, h + 1.5, 0]), room.labels(lift), room.machineLabels(lift), room.governorLabels(lift), room.controllerLabels(lift), ac ? room.motorLabels() : room.setLabels(lift), room.labelsAt(lift, building.places(lift).selector.at, 1, eye)])
          for (const { text, at } of labels) check(text && at.every(Number.isFinite), `the label ${text} is nowhere`);
        for (const { at } of Object.values(building.places(lift))) check(at.every(Number.isFinite), 'a place is nowhere');
        check(building.scenes.filter((s) => s.car.visible).length === 1, 'not one car');
        apart(bounds(building.counterweight), bounds(building.car), 0.02, 'the counterweight and the car');
        check(bounds(building.counterweight).low[0] > building.left + 0.02, 'the counterweight is in the wall');
      }
      // In the machine room.
      const wheel = bounds(room.governorWheel), worm = bounds(room.worm), deflector = bounds(room.deflectorWheel);
      apart(worm, wheel, 0.01, 'the handwheel and the governor');
      check(room.cabinet.left > room.disconnect.at[0] + 0.02, 'the disconnect is behind the controller');
      check(deflector.low[1] > building.top, 'the deflector sheave hangs under the slab');
      check((ac || bounds(room.setShaft).high[0] < room.x1) && room.cabinet.cx + room.cabinet.half < room.x1, 'the room is too small');
      // Beside the car.
      for (const { x, r, z } of [g]) check(x - r > building.cab.x1 + 0.05 && x + r < building.right - 0.02 && Math.abs(z - building.middle[1]) > 0.1, 'a rope runs through something');
      check(rails[1] < building.right, 'no room for the rail');
      return `${Math.round(points / 1000)} thousand points`;
    });

  const lift = new TractionLift(), building = new TractionBuilding(Entrance.center, lift), { room } = building, mz = building.middle[1];
  const put = (h) => place(building, lift, h);
  const other = new TractionLift('center', 4, 'pie'), theirs = new TractionBuilding(Entrance.center, other), ac = new TwoSpeedLift(), its = new TractionBuilding(Entrance.center, ac);

  test('The ropes run tangent over both sheaves, from the car to the counterweight, as long as they are simulated', () => {
    const { path, deflector: d, sheaveAt: [sx, sy] } = room;
    let last = path.at(0), length = 0, most = 0;
    for (let k = 1; k <= 900; ++k) {
      const p = path.at((path.length * k) / 900), step = Math.hypot(p[0] - last[0], p[1] - last[1]);
      length += step;
      check(step < (1.01 * path.length) / 900, 'the ropes have a gap');
      // It goes the way it is said to be turned.
      const way = Math.atan2(p[1] - last[1], p[0] - last[0]) - PI / 2;
      most = Math.max(most, Math.abs(Math.atan2(Math.sin(way - last[2]), Math.cos(way - last[2]))));
      check(Math.hypot(p[0] - sx, p[1] - sy) > T.SheaveRadius - 1e-9 && Math.hypot(p[0] - d.x, p[1] - d.y) > d.r - 1e-9, 'they cut through a sheave');
      last = p;
    }
    near(length, path.length, 1e-3, 'the length');
    check(most < 0.02, `a corner of ${most} rad`);
    near(path.at(0)[0], building.middle[0], 1e-9, 'where they drop to the car');
    near(path.at(path.length)[0], building.counterX, 1e-9, 'where they drop to the counterweight');
    near(path.at(0)[1] - TractionBuilding.Hitch, lift.works.carRopes, 0.02, 'the car’s ropes');
    // However high the car is, no rope is made or lost.
    const total = (h) => { put(h); return building.ropes.car.local[5] + building.ropes.counter.local[5]; };
    for (const h of [3, 7, Top]) near(total(h), total(0), 0.02, `the ropes with the car at ${h} m`);
    return `${(total(0) + path.length).toFixed(2)} m`;
  });

  test('The car and the counterweight meet their buffers a runby past either end', () => {
    put(0);
    near(-T.Bolster - building.bufferTop, T.Runby, 1e-9, 'under the car');
    near(bounds(building.car, P.GrayPaint).low[1], -T.Bolster, 0.002, 'the plate that meets it');
    put(Top);
    near(bounds(building.counterweight).low[1] - building.bufferTop, T.Runby, 0.035, 'under the counterweight');
    const { car: [b] } = building.buffers;
    lift.works.carBuffer = 0.1;
    building.pose(lift, { eye });
    near(b.plunger.local[13], building.bufferTop - 0.1, 1e-9, 'the plunger pressed in');
    check(b.head - (building.bufferTop - T.BufferStroke) < -0.02, 'no room for its stroke');
    lift.works.carBuffer = 0;
  });

  test('The terminal switches are worked where the car’s cam meets them, at either end', () => {
    let count = 0;
    for (const full of [100, 200, 300]) {
      if (full !== lift.works.adjusted.full) { lift.adjust('full', full); put(0); }
      count += tree(building, lift, put, `at ${full} fpm`);
    }
    lift.adjust('full', T.Adjusters.full.set);
    // The two-speed elevator's too, that has the one slowdown switch at each end.
    for (const full of [150, 100, 175]) { ac.adjust('full', full); place(its, ac, 0); count += tree(its, ac, (h) => place(its, ac, h), `with the two-speed motor, at ${full} fpm`); }
    ac.adjust('full', TwoSpeed.Adjusters.full.set);
    return `${count} switches`;
  });

  for (const [which, Room, lift, building] of [['', TractionRoom, new TractionLift()], [' of the two-speed motor’s machine', TwoSpeedRoom, ac, its]].map(([which, Room, lift, b]) => [which, Room, lift, b || new TractionBuilding(Entrance.center, lift)])) test(`The worm’s threads${which} stay in the gear’s teeth as they turn`, () => {
    // In the plane of the gear, on the line between them: where the worm has a
    // thread, the gear has a gap.
    const { Lead, Teeth, GearRadius } = Room, pitch = (2 * PI * GearRadius) / Teeth, { room } = building, Ratio = lift.works.make.ratio;
    check(room instanceof Room, 'another room');
    near(Lead * Ratio, 2 * PI * GearRadius, 1e-9, 'what a turn of the gear takes');
    const off = (v) => Math.abs(v - pitch * Math.round(v / pitch));
    for (const turn of [0, 0.7, 3, 11.3, 100.1]) {
      lift.works.wormTurn = turn;
      lift.works.sheaveTurn = turn / Ratio;
      building.pose(lift, { eye });
      // A thread's crest at the top of the worm, from its own turning.
      const { local } = room.worm, about = Math.atan2(local[6], local[5]), thread = (-about / (2 * PI)) * Lead;
      const gap = GearRadius * Math.atan2(room.sheave.local[1], room.sheave.local[0]);
      check(off(thread - gap) < 1e-6, `they clash by ${off(thread - gap)} m at ${turn}`);
    }
    lift.works.wormTurn = lift.works.sheaveTurn = 0;
  });

  for (const [which, lift, building] of [['', new TractionLift()], [' of the two-speed motor’s machine', ac, its]].map(([which, lift, b]) => [which, lift, b || new TractionBuilding(Entrance.center, lift)])) test(`The brake’s shoes${which} bear on the drum when set, and stand clear of it when lifted`, () => {
    const y = lift.works, { room } = building, [, wy, wz] = room.wormAt, reach = () => {
      let least = Infinity;
      for (const { arm } of room.arms) every(arm, (p, at) => { const points = p.shapes.get(P.Lining)?.points || []; for (let i = 0; i < points.length; i += 3) { const v = Matrix.apply(at, [points[i], points[i + 1], points[i + 2]]); least = Math.min(least, Math.hypot(v[1] - wy, v[2] - wz)); } });
      return least - 0.15;
    };
    const at = [0, 1].map((shoes) => { y.shoes = shoes; building.pose(lift, { eye }); return reach(); });
    check(at[0] >= 0 && at[0] < 0.002, `${at[0]} m off it when set`);
    check(at[1] > at[0] + 0.0005, `only ${at[1]} m off it when lifted`);
    y.shoes = 0;
    building.pose(lift, { eye });
    return `${(1000 * at[1]).toFixed(1)} mm`;
  });

  test('The governor and the sheaves turn with the car', () => {
    lift.reset();
    for (const c of [lift.contacts]) check(!c.U, 'it is running');
    const y = lift.works, turn = (part) => Math.atan2(part.local[1], part.local[0]);
    y.governorTurn = 0.5;
    building.pose(lift, { eye });
    // Its rope to the car comes off the left of it: as that goes up, it turns
    // clockwise.
    check(turn(room.governorWheel) < 0 && turn(building.tension.wheel) < 0, 'the governor turns the wrong way');
    put(0.1);
    y.sheaveTurn = 0.3;
    y.wormTurn = 0.3 * T.Ratio;
    building.pose(lift, { eye });
    check(turn(room.sheave) > 0 && turn(room.deflectorWheel) > 0, 'the driving sheave turns the wrong way');
    lift.reset();
  });

  test('Every relay there is stands on the traction elevator’s controller', () => [[lift, room], [other, theirs.room], ...[4, 5, 6, 7, 8].map((n) => { const lift = new TwoSpeedLift('center', n); return [lift, new TractionBuilding(Entrance.center, lift).room]; })].map(([lift, room]) => {
    const { controller } = lift, racked = [...controller.rows.flat(), ...controller.contactors];
    check(racked.every(Boolean), 'one is left out');
    for (const { name } of racked) check(room.rack.relays[name], `no relay ${name}`);
    check(Object.keys(room.rack.relays).length === racked.length && racked.length === controller.relays.length, 'there are more than there should be');
    const { half, cx, foot, top, left } = room.cabinet;
    for (const { at: [x, y] } of Object.values(room.rack.relays)) check(x - left > 0.03 && x < cx + half - 0.03 && y > foot && y < top, 'one is off the panel');
    return `${controller.relays.length}`;
  }).join(', '));

  test('With the two-speed motor, each of its leveling switches is on just where it is drawn on a landing’s one plate, wherever the car is to be let go', () => {
    const { VanePaint } = P, { Marks } = TwoSpeedLift, lift = new TwoSpeedLift(), building = new TractionBuilding(Entrance.center, lift), { unit, levelSwitches } = building, signals = { up: 'below', zone: 'doorZone', down: 'above', low: 'low', high: 'high' };
    const plates = Floors.map((floor) => [floor + unit.y - Marks.DoorZone, floor + unit.y + Marks.DoorZone]);
    // The plates as they are drawn, at each landing one.
    let drawn = 0;
    every(building.root, (part, at) => { const s = part.shapes.get(VanePaint); if (s) for (let i = 1; i < s.points.length; i += 3) { const y = Matrix.apply(at, s.points.slice(i - 1, i + 2))[1]; if (plates.some((ends) => ends.some((end) => Math.abs(y - end) < 1e-6))) ++drawn; } });
    check(drawn >= 8 * Floors.length, 'the plates are not as long as the door zone');
    let on = 0;
    for (const stop of [1, W.Adjusters.stop.least, W.Adjusters.stop.most]) for (const poles of [W.Adjusters.poles.least, W.Adjusters.poles.most]) {
      lift.adjust('stop', stop);
      lift.adjust('poles', poles);
      for (const way of [1, -1]) for (let off = -way * 12 * Inch; Math.abs(off) <= 12 * Inch; off += way * 0.0021) {
        place(building, lift, Floors[1] + off);
        for (const [name, signal] of Object.entries(signals)) {
          const y = lift.h + levelSwitches[name].local[13], [low, high] = plates[1], into = Math.min(y - low, high - y);
          // They come on a little farther from the floor than they go off.
          if (Math.abs(into) < 0.2 * Inch) continue;
          check(into > 0 === !!lift.seen[signal], `${name} with the car ${(off / Inch).toFixed(2)} in. off, the stopping point at ${stop} and ${poles} poles`);
          if (into > 0) ++on;
        }
      }
    }
    return `${on} times on it`;
  });

  test('The two-speed elevator has one vane before each landing, each way, that both notches its selector and slows it, drawn where its switches find it', () => {
    const lift = new TwoSpeedLift('center', 5), building = new TractionBuilding(Entrance.center, lift), last = lift.floors.length - 1;
    check(building.vanes.length === 2 && building.vanes.every(({ to, strips }) => to.length === last && !strips.length), 'there are more vanes than that');
    for (const [full, slow] of [[100, 0.85], [150, 1], [175, 1.25]]) {
      lift.adjust('full', full);
      lift.adjust('slow', slow);
      for (let h = 0; h <= lift.top; h += 0.031) {
        place(building, lift, h);
        for (const lane of building.vanes) {
          const [from, to] = building.vaneAt(lane, lift), y = h + building.notching.y, [arm] = lane.arms, drawn = [arm.local[13] - 0.03, arm.local[13] - 0.03 + NotchingSelector.Vane];
          near(drawn[0], from, 1e-6, 'its lower end');
          near(drawn[1], to, 1e-6, 'its upper end');
          const into = Math.max(...lane.to.map((floor) => Math.min(y - floor - from, floor + to - y)));
          if (Math.abs(into) > 1e-3) check(into > 0 === !!lift.seen[lane.name], `${lane.name} at ${(h / Inch).toFixed(1)} in., set for ${slow} at ${full} fpm`);
          // Up, its top is where the car slows for the floor; down, its bottom.
          near(Math.abs((lane.way > 0 ? to : from) - building.notching.y), lift.works.slowdown, 1e-6, 'where it slows');
        }
      }
    }
  });

  test('Every button on it lights with its own call, and no other', () => {
    const { ButtonLit } = Hoistway, drawn = { doorOpen: building.lamps.doorOpen, doorClose: building.lamps.doorClose };
    for (const k of [1, 2, 3, 4]) drawn[`car${k}`] = building.lamps[`car${k}`];
    for (const scene of building.scenes) for (const { name, lamp } of scene.calls) drawn[name] = lamp;
    check(Object.keys(drawn).length === 12, 'not all of them');
    const lit = () => { building.pose(lift, { eye }); return Object.keys(drawn).filter((k) => drawn[k].glow > 0 && drawn[k].color === ButtonLit).join(); };
    lift.reset();
    check(lit() === '', `${lit()} lit with nothing pressed`);
    for (const name of Object.keys(drawn)) {
      lift.reset();
      lift.hold(name, true);
      check(lit() === name, `${lit() || 'nothing'} lit for ${name}`);
      lift.hold(name, false);
    }
    lift.reset();
  });

  test('The lantern at the landing says which way the car goes on', () => {
    const lit = () => { building.pose(lift, { eye }); return building.lanterns.map(({ up, down }) => (up.glow ? 'U' : '') + (down.glow ? 'D' : '')).join('/'); };
    lift.reset();
    check(lit() === '///', 'one is lit at rest');
    lift.press('hall2D');
    for (let k = 0; k < 40 && !lift.contacts.DO; ++k) lift.advance(0.5);
    check(lit() === '/D//', `${lit()} for a call down from the second floor`);
    lift.reset();
  });

  test('The arrows in the car point the way it goes, and never both ways', () => {
    const arrows = () => { building.pose(lift, { eye }); const { up, down } = building.fixtures.sign; check(!(up.visible && down.visible), 'both are lit'); return (up.visible ? 'U' : '') + (down.visible ? 'D' : ''); };
    const seen = (seconds) => { const all = new Set(); for (let t = 0; t < seconds; t += 0.25) { lift.advance(0.25); const a = arrows(); if (Math.abs(lift.works.v) > 1) check(a === (lift.works.v > 0 ? 'U' : 'D'), `${a || 'none'} at ${lift.works.v} m/s`); all.add(a); } return all; };
    lift.reset();
    check(arrows() === '', 'one is lit at rest');
    lift.press('car3');
    check(seen(14).has('U'), 'none on the way up');
    lift.press('car1');
    check(seen(22).has('D'), 'none on the way down');
    lift.set('mode', 'inspection');
    lift.advance(0.5);
    lift.hold('up', true);
    check(seen(4).has('U'), 'none on inspection');
    lift.hold('up', false);
    lift.reset();
  });

  test('Landings out of view are left out, and those in it are not', () => {
    const from = (target, distance) => ({ eye: [target[0], target[1], target[2] + distance], target, distance, aspect: 1.2 });
    const seen = (camera) => { building.pose(lift, { eye: camera.eye, camera }); return building.scenes.map((s) => (s.root.visible ? 1 : 0)).join(''); };
    check(seen(from([0, 7, 0.6], 26)) === '1111', 'not all of them from afar');
    check(/^1.00$/.test(seen(from([0, 1.3, 0.1], 2))), `${seen(from([0, 1.3, 0.1], 2))} at the first floor`);
    check(seen(from([0, 16.4, mz], 1.5)) === '0000', 'some from the machine room');
    const camera = from([0, 5, 0], 9);
    const half = camera.distance * Math.tan(Renderer.FieldOfView / 2), shown = seen(camera);
    Floors.forEach((y, k) => { if (y < 5 + half && y + 2.5 > 5 - half) check(shown[k] === '1', `floor ${k + 1} is missing`); });
    building.pose(lift, { eye });
  });

  test('Nothing that shows is left out of the drawing for being out of view, and most of what does not is', () => {
    const { FieldOfView } = Renderer, all = [];
    building.pose(lift, { eye });
    every(building.root, (part, world) => { for (const shape of part.shapes.values()) if (shape.points.length) {
      const low = [9e9, 9e9, 9e9], high = [-9e9, -9e9, -9e9];
      shape.points.forEach((v, i) => { low[i % 3] = Math.min(low[i % 3], v); high[i % 3] = Math.max(high[i % 3], v); });
      const middle = low.map((v, k) => (v + high[k]) / 2);
      all.push({ world, points: shape.points, middle, radius: ViewRenderer.radius(shape, middle) });
    } });
    let least = 1;
    for (const [target, distance] of [[[0, 7, 0.6], 60], [[0, 1.3, 0.1], 2], [[0.4, 13.6, -0.6], 1.6], [[0, 16.4, mz], 1.5], [[-0.6, 0.2, -0.8], 0.7]])
      for (const turn of [0, 0.9, 2.4, -1.5]) for (const rise of [0.1, 1.1]) {
        const from = target.map((t, k) => t + distance * [Math.sin(turn) * Math.cos(rise), Math.sin(rise), Math.cos(turn) * Math.cos(rise)][k]);
        const view = Matrix.times(Matrix.perspective(FieldOfView, 1.6, Math.max(0.01, distance * 0.04), distance + 9), Matrix.look(from, target, [0, 1, 0])), sides = ViewRenderer.sides(view);
        let kept = 0;
        for (const { world, points, middle, radius } of all) {
          if (ViewRenderer.shows(sides, world, middle, radius)) { ++kept; continue; }
          const whole = Matrix.times(view, world);
          for (let i = 0; i < points.length; i += 3 * Math.max(1, Math.floor(points.length / 240))) {
            const q = Matrix.apply(whole, [points[i], points[i + 1], points[i + 2]]);
            check(!(Math.abs(q[0]) <= q[3] && Math.abs(q[1]) <= q[3] && q[2] >= -q[3]), `one shows from ${from.map((v) => v.toFixed(1))}`);
          }
        }
        least = Math.min(least, kept / all.length);
        if (distance > 50) check(kept === all.length, `${all.length - kept} are left out from afar`);
      }
    check(least < 0.25, `${(100 * least).toFixed(0)}% drawn at the least`);
    // The lamp's light comes with its sides square to each other, and all that
    // stands in it casts its shadow.
    const lamp = Matrix.times(Matrix.ortho(1.5, -6, 6), Matrix.look([-0.35, 0.6, 0.7], [0, 0, 0], [0, 1, 0])), sides = ViewRenderer.sides(lamp);
    for (const [at, shows] of [[[0, 0, 0], true], [[1.4, 0, 0.7], true], [[0, 9, 0], false], [[4, 0, 0], false]]) check(ViewRenderer.shows(sides, Matrix.place(...at), [0, 0, 0], 0.1) === shows, `the lamp’s light at ${at}`);
    return `as few as ${(100 * least).toFixed(0)}% of ${all.length}`;
  });

  for (const D of [HydraulicDesk, TractionDesk, HydraulicComputerDesk, TractionComputerDesk, TwoSpeedDesk, MrlDesk])
    test(`The ${D.key} elevator’s side${D.name.includes('Computer') ? ', with a computer,' : ''} of the page says something of everything, and no key does two things`, () => {
      const desk = new D('center'), { lift } = desk, taken = ['backspace', 'r', ' ', 't', 'f', 'a', 'v', 'u', 'z', 'd', '+', '=', '-', '?', 'f1'];
      const read = () => {
        for (const rows of Object.values(desk.readings)) for (const [name, value, warn] of rows) { const v = value(); check(typeof v === 'string' && v && !/NaN|undefined|Infinity/.test(v), `${name}: ${v}`); if (warn) warn(); }
        for (const [name, note] of Object.entries(desk.notes)) check(note()?.length > 10, `no ${name} note`);
        for (const rows of Object.values(desk.sliders)) for (const [name, , lo, hi, , shown, get] of rows) check(get() >= lo - 1e-9 && get() <= hi + 1e-9 && shown(get()), name);
        for (const a of desk.adjusters) check(a.get() >= a.least && a.get() <= a.most && a.shown(a.get()) && a.ends.length === 2 && !/undefined/.test(a.title), a.id);
        for (const rows of [...Object.values(desk.switches)]) for (const [name, , get] of rows) check(typeof get() === 'boolean', name);
        for (const [name, , , on] of desk.lamps) check(on() !== undefined, name);
        check(desk.fireNote() && lift.status[0].length < 32, lift.status[0]);
        for (const r of [null, ...lift.controller.relays]) { const note = Desk.relayNote(r); check(!/NaN|undefined/.test(note) && (!r || note.startsWith(`${r.name}: `)), note); }
      };
      read();
      for (const [mode] of desk.modes) { lift.set('mode', mode); lift.advance(0.2); read(); }
      lift.set('mode', 'auto');
      lift.press('car2');
      for (let k = 0; k < 30; ++k) { lift.advance(0.5); read(); }
      for (const r of lift.controller.relays) for (const [how, says] of [['in', 'Held in by hand'], ['out', 'Blocked out by hand'], ['', 'Click to block it out']]) { r.forced = how; check(Desk.relayNote(r).includes(says), Desk.relayNote(r)); }
      const keys = [...Object.keys(desk.keys), ...Object.keys(desk.held), ...desk.places.map(([, , k]) => k.toLowerCase()), ...taken];
      check(new Set(keys).size === keys.length, `twice: ${keys.filter((k, i) => keys.indexOf(k) !== i)}`);
      // Every one of them is in the list of keys, by itself or in a run.
      const listed = desk.shortcuts.flatMap(([k]) => k.split(' ')).map((k) => (k.length > 1 ? k.replace(',', '') : k).toLowerCase()), names = { arrowup: '↑', arrowdown: '↓', ' ': 'space', '-': '−', '=': '+' };
      for (const k of keys) if (!/^\d$/.test(k)) check(listed.includes(names[k] || k), `${k} is not listed`);
      const building = desk.build(Entrance.center), places = building.places(lift);
      for (const [name] of desk.places) check(name === 'whole' || places[name], `no place ${name}`);
      return `${keys.length} keys`;
    });
}
