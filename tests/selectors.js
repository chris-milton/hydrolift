'use strict';

// The pie plate and the screw drive selectors: what each does of its own, what
// is drawn of it, and that neither can be left stuck. That the elevator runs
// with them as it does with the stepper, the traction and floor tests see to.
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
    const one = (l) => { const n = l.floors.filter((_, k) => l.contacts[`${k + 1}F`]).length; none = n ? 0 : none + 1; check(n < 3 && none < 40, `${n} in at ${l.h.toFixed(2)} m`); check(l.floors.filter((_, k) => l.indicated(k)).length === 1, 'the indicator is dark, or shows two'); };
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

  // ---- The screw drive. ----

  test('Screw drive: a floor for each notching vane, in about a quarter of a second, and never two', () => {
    const lift = made('screw'), s = lift.selector;
    let steps = 0, slowest = 0, began = 0;
    for (const full of [100, 300]) {
      lift.adjust('full', full);
      for (const to of [7, 6, 2, 3, 0]) {
        const from = s.floor;
        let n = 0, moving = false;
        go2(lift, to, (l) => {
          if (s.still === moving) { moving = !moving; if (moving) { ++n; began = l.works.time; } else slowest = Math.max(slowest, l.works.time - began); }
          check(!(l.contacts.SNU && l.contacts.SND), 'both its contactors are in');
          if (s.still) check(s.over(s.floor) > ScrewSelector.Stop, `it stands off floor ${s.floor + 1}`);
        });
        check(s.floor === to && n === Math.abs(to - from), `${n} steps from ${from + 1} to ${to + 1}, and at ${s.floor + 1}`);
        steps += n;
      }
    }
    check(slowest < 0.4, `${slowest.toFixed(2)} s for one`);
    return `${steps} steps, ${slowest.toFixed(2)} s at most`;
  });

  test('Screw drive: a sticking switch puts it out of step, and a terminal landing puts it right', () => {
    const lift = made('screw', 6);
    lift.configure({ pawl: true });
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

  test('Screw drive: with its motor dead it runs to the end and waits, and mended it is driven home', () => {
    for (const [call, end] of [[3, 5], [1, 5]]) {
      const lift = made('screw', 6);
      lift.configure({ screw: true });
      lift.press(`car${call + 1}`);
      until(lift, 'the top', (l) => l.near === end && still(l), 120);
      lift.advance(3);
      check(lift.selector.floor === 0 && !lift.contacts.RN && Math.abs(lift.h - lift.top) < 0.5 * Inch, `it is at ${lift.h} m`);
      lift.configure({ screw: false });
      lift.advance(3);
      check(lift.selector.floor === end || lift.contacts.RN, 'not driven home');
      go2(lift, call);
    }
  });

  // ---- Whichever. ----

  // The relays that go by the selector, each held in or out by hand while it
  // runs, and then let go: nothing locks the car out for good.
  const Own = { stepper: ['UV', 'DV', 'SV', 'SL', 'NX', 'HR'], pie: ['RM', 'RR', 'RP', 'S2', 'S3', 'HR'], screw: ['UV', 'DV', 'SNU', 'SND', 'NX', 'HR'] };
  for (const selector of ['stepper', 'pie', 'screw'])
    test(`${{ stepper: 'Stepper', pie: 'Pie plate', screw: 'Screw drive' }[selector]}: none of its relays held in or out leaves it stuck once it is let go`, () => {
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
  const drawn = (selector, floors = 8, kind = 'center') => { const lift = made(selector, floors, 0, kind), building = new TractionBuilding(Entrance[kind], lift), { room } = building; building.pose(lift, { eye: [2, building.roomFloor + 1, 3] }); return { lift, building, room, drawing: room.pie || room.screwDrive, s: lift.selector }; };
  // The drawing alone, stood at the origin.
  const alone = (selector, floors = 8) => { const s = new { pie: PieSelector, screw: ScrewSelector }[selector](T.heights(floors)), Drawing = { pie: PieDrawing, screw: ScrewDrawing }[selector], root = new Part(); return { s, root, drawing: new Drawing(root, s, [0, 0, 0], 0) }; };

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

  test('Pie plate, drawn: its tape runs from the car over its wheel, round the one in the pit and back to the car', () => {
    const { lift, building, room, drawing } = drawn('pie'), t = building.selectorTape, wheel = placeOf(building.root, drawing.wheel);
    near(wheel[12], t.x, 1e-6, 'the wheel, across'); near(wheel[14], t.z, 1e-6, 'the wheel, deep'); near(PieDrawing.Wheel.r * Inch * 2 * PI, PieSelector.Turn, 1e-9, 'a turn of it');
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
    check(!building.vanes.length && !building.unit && !lift.selector.vane, 'there are vanes in the hoistway');
    check(room.pie && !room.stepperAt && !room.screwDrive, 'there is another selector');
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

  test('Pie plate, drawn: nothing in the machine room runs into it or its wheel, with any doors', () => {
    const apart = (a, b) => Math.max(...[0, 1, 2].map((j) => Math.max(a.low[j] - b.high[j], b.low[j] - a.high[j]))), Room = 0.05;
    for (const kind of ['center', 'single', 'two']) for (const floors of [4, 8]) {
      const { building: { root }, room, drawing } = drawn('pie', floors, kind), whole = bounds(root, drawing.root), it = boxes(root, drawing.root), all = root.children, here = all.indexOf(drawing.root);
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

  test('Both selectors stand clear of the rest of the machine room, with any number of floors', () => {
    const apart = (a, b, by, what) => check([0, 1, 2].some((k) => a.low[k] - b.high[k] > by || b.low[k] - a.high[k] > by), `${what} meet`);
    for (const floors of [4, 8]) {
      const { building, room, drawing } = drawn('pie', floors), it = bounds(building.root, drawing.root);
      for (const [name, part] of [['the governor', room.governorWheel], ['the machine’s handwheel', room.worm], ['the generator set', room.setShaft]]) apart(it, bounds(building.root, part), 0.02, `the pie plate and ${name}`);
      check(it.high[0] < room.cabinet.left - 0.05 && it.low[2] > room.z1 + 0.1 && it.high[1] < room.floor + TractionRoom.High && it.low[1] > room.floor - 1e-6, `it goes from ${it.low.map((v) => v.toFixed(2))} to ${it.high.map((v) => v.toFixed(2))}`);
      const other = drawn('screw', floors), { room: r, drawing: d } = other, box = bounds(other.building.root, d.root), relays = Object.entries(r.rack.relays);
      check(box.low[0] > r.cabinet.left && box.low[2] > r.cabinet.face - 0.01, 'the screw drive is off the panel');
      for (const [name, { at: [x, y] }] of relays) check(x - 0.06 > box.high[0] || y + 0.085 < box.low[1], `${name} is under the screw drive`);
      const [, my] = r.meters[0].at;
      check(box.high[1] < my - 0.088, 'it is over the meters');
      check(r.rack.relays.SNU && r.rack.relays.SND && relays.every(([, { at }]) => at[1] > r.cabinet.foot + 0.3), 'its contactors');
    }
  });

  test('Screw drive, drawn: the cams just touch the followers they push, and the carriage clears both castings', () => {
    const { s, root, drawing } = alone('screw');
    for (let at = 1.5; at <= 3.5; at += 0.05) {
      s.at = at;
      drawing.pose(s, true, [0, 0.3, 1], 0);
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
        d.pose(one, true, [0, 0.3, 1], 0);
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
      for (let h = 0; h <= lift.top; h += 0.047) {
        lift.works.hang(h);
        lift.near = lift.nearest(h);
        lift.seen = lift.switches();
        building.pose(lift, { eye });
        for (const { name, slow: slower, strips } of building.vanes) {
          const y = h + building.notching.y, there = strips.some(({ part }) => y > part.local[13] + 1e-6 && y < part.local[13] + part.local[5] - 1e-6);
          if (!slower) near(strips[0].part.local[5], 24 * Inch, 1e-6, 'a notching vane');
          check(there === lift.vaned()[name], `${name} at ${inches(h).toFixed(1)} in., set for ${slow} at ${full} fpm`);
          if (there) ++seen;
        }
      }
    }
    return `${seen} places on them`;
  });

  for (const [selector, title] of [['pie', 'pie plate'], ['screw', 'screw drive']])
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
        for (const r of lift.controller.relays) check(!/undefined|NaN/.test(Desk.relayNote(r)) && (selector === 'screw' || !/stepper|vane/i.test(r.title)) && !/stepper/i.test(r.title), `${r.name}: ${r.title}`);
      };
      words();
      lift.press('car3');
      for (let k = 0; k < 24; ++k) { lift.advance(0.5); words(); }
      for (const [label, , get, set] of desk.switches.fault.slice(-3)) { set(true); lift.advance(0.1); words(); check(get(), label); set(false); }
      const keys = [...Object.keys(desk.keys), ...Object.keys(desk.held), ...desk.places.map(([, , k]) => k.toLowerCase()).filter(Boolean)], listed = desk.shortcuts.flatMap(([k]) => k.split(' ')).map((k) => (k.length > 1 ? k.replace(',', '') : k).toLowerCase());
      check(new Set(keys).size === keys.length, `twice: ${keys.filter((k, i) => keys.indexOf(k) !== i)}`);
      check(listed.includes('\'') && listed.includes(';'), 'its keys are not listed');
    });
}
