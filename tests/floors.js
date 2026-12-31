'use strict';

// Every elevator with as few floors as it comes in, as many, and all between.
function FloorTests({ test, check }) {
  const { Inch } = Tape, inches = (v) => `${(v / Inch).toFixed(2)} in.`, eye = [2, 4, 9];
  const every = (part, each, world = Matrix.identity()) => {
    if (!part.visible) return;
    const at = Matrix.times(world, part.local);
    each(part, at);
    for (const child of part.children) every(child, each, at);
  };
  const Every = [
    ['Hydraulic', Lift, HydraulicDesk, Hydraulics], ['Hydraulic computer', HydroComputerLift, HydraulicComputerDesk, Hydraulics],
    ['Traction', TractionLift, TractionDesk, Traction], ['Traction computer', TractionComputerLift, TractionComputerDesk, Traction], ['Two-speed AC', TwoSpeedLift, TwoSpeedDesk, Traction], ['MRL', MrlLift, MrlDesk, MrlDesk],
    ...[['Pie plate', 'pie'], ['Screw drive', 'screw']].map(([name, selector]) => [
      name, class extends TractionLift { constructor(kind, stops) { super(kind, stops, selector); } }, class extends TractionDesk { constructor(kind, stops) { super(kind, stops, selector); } }, Traction,
    ]),
  ];
  const near = 0.5 * Inch;  // how near a floor each stops
  const until = (lift, what, so, most = 90, each = () => {}) => {
    const from = lift.works.time;
    while (!so(lift)) {
      check(lift.works.time - from < most, `waited ${most} s for ${what}: ${lift.status[0]} at ${lift.h.toFixed(2)} m`);
      lift.advance(0.05);
      each();
    }
  };
  const open = (floor) => (l) => l.near === floor && l.control.state === 'open' && Math.abs(l.v) < 0.002;
  const hang = (lift, h) => { if (lift.works.hang) lift.works.hang(h); else lift.works.h = h; lift.near = lift.nearest(h); if (lift.selector) { lift.selector.place(lift.near, lift); lift.selector.step(0, lift); } if (lift.tape) lift.tape.reset(); lift.seen = lift.switches(0); };

  for (const [name, Kind, Side, { Stops }] of Every)
    for (let n = Stops.least; n <= Stops.most; ++n) {
      const which = `${name}, ${n} floors`, last = n - 1;

      test(`${which}: it answers every call in turn, level at every floor, and its lanterns and indicator say so`, () => {
        const lift = new Kind('center', n), building = new Side('center', n).build(Entrance.center), pose = () => building.pose(lift, { eye }), said = ({ up, down }) => (up.glow ? 'U' : '') + (down.glow ? 'D' : '');
        check(lift.floors.length === n && building.scenes.length === n && Object.keys(lift.callRelays).length === 3 * n - 2, 'not so many floors');
        lift.advance(0.2);
        let most = 0, looked = 0;
        // On its way the arrows by both indicators say which that is.
        const arrows = () => {
          if (Math.abs(lift.v) < 0.3 || ++looked % 10) return;
          pose();
          check(!said(building.riding), 'the lantern in the car is lit on its way');
          for (const { up, down } of [building.fixtures.sign, building.main.sign]) check(up.visible === lift.v > 0 && down.visible === lift.v < 0, `going ${lift.v > 0 ? 'up' : 'down'}, the arrows are ${up.visible ? 'up' : ''}${down.visible ? 'down' : ''}`);
        };
        const stop = (floor, way) => {
          until(lift, `floor ${floor + 1}`, open(floor), 90, arrows);
          most = Math.max(most, Math.abs(lift.h - lift.floors[floor]));
          check(lift.indicated(floor), `the indicator is not at ${floor + 1}`);
          pose();
          for (const { floors } of [building.fixtures.sign, building.main.sign]) {
            const figures = floors.flatMap((part, k) => (part.visible ? [k + 1] : []));
            check(figures.join() === `${floor + 1}`, `${figures.join() || 'nothing'} shown at floor ${floor + 1}`);
          }
          const lit = building.lanterns.map(said);
          check(said(building.riding) === lit[floor], `the lantern in the car says ${said(building.riding) || 'nothing'}, the landing’s ${lit[floor] || 'nothing'}, at floor ${floor + 1}`);
          if (way) check(lit[floor] === way && lit.every((l, k) => k === floor || !l), `lanterns ${lit.join('/')} for ${way} at floor ${floor + 1}`);
        };
        // Up by the calls at the landings, but for the last, and down by those.
        for (let k = 1; k < last; ++k) lift.press(`hall${k + 1}U`);
        lift.press(`car${n}`);
        for (let k = 1; k < last; ++k) stop(k, 'U');
        stop(last);
        for (let k = last - 1; k > 0; --k) lift.press(`hall${k + 1}D`);
        lift.press('car1');
        for (let k = last - 1; k > 0; --k) stop(k, 'D');
        stop(0);
        until(lift, 'it to rest', (l) => l.atRest, 120);
        check(!lift.faults.length && !(lift.controller.log || []).length, lift.faults.join() || 'something is logged');
        check(most < near, `${inches(most)} off`);
        return `within ${inches(most)}`;
      });

      test(`${which}: a lost supply between floors, or a reset, is got over`, () => {
        const lift = new Kind('center', n);
        lift.press(`car${n}`);
        until(lift, 'it to be on its way', (l) => l.h > l.floors[last] / 2 + 0.6);
        lift.set('power', false);
        lift.advance(3);
        const dark = new Side('center', n).build(Entrance.center);
        dark.pose(lift, { eye });
        for (const { up, down, floors } of [dark.fixtures.sign, dark.main.sign]) check(![up, down, ...floors].some(({ visible }) => visible), 'something is lit with the supply lost');
        lift.set('power', true);
        lift.advance(2);
        // Any floor it is sent to then is the one it goes to.
        for (const floor of [Math.max(1, last - 1), last, 0]) {
          lift.press(`car${floor + 1}`);
          until(lift, `floor ${floor + 1}`, (l) => open(floor)(l) && Math.abs(l.h - l.floors[floor]) < near, 150);
        }
        lift.press(`car${n}`);
        until(lift, 'it to be on its way again', (l) => l.h > 1);
        lift.restore();
        check(lift.h < 0.01 && lift.near === 0 && !lift.faults.length, 'not as installed');
      });

      test(`${which}: it is all drawn, each part where it belongs`, () => {
        const desk = new Side('center', n), { lift } = desk, building = desk.build(Entrance.center), { room } = building;
        const places = [-0.1, ...lift.floors.flatMap((y, k) => (k ? [(y + lift.floors[k - 1]) / 2, y] : [y])), lift.top + 0.1];
        for (const h of places) {
          hang(lift, h);
          building.pose(lift, { eye });
          every(building.root, (part, at) => {
            check(at.every(Number.isFinite), 'a part is nowhere');
            if (h === 0) for (const shape of part.shapes.values()) check(shape.points.every(Number.isFinite), 'a shape is not all there');
          });
          check(building.scenes.filter((s) => s.car.visible).length === 1, 'not one car');
          for (const { text, at } of building.labels(lift)) check(text && !/undefined/.test(text) && at.every(Number.isFinite), `the label ${text} is nowhere`);
          // A terminal switch's arm is pushed over where the switch is worked.
          for (const { at } of Object.values(building.places(lift))) check(at.every(Number.isFinite), 'a place is nowhere');
        }
        const said = building.labels(lift).map(({ text }) => text);
        for (let k = 0; k < n; ++k) check(said.includes(`${Elevator.Names[k]} floor`), `no label for floor ${k + 1}`);
        // The machine room and hoistway go as high as they must, and the light
        // and the view as far.
        const { middle, wide, high } = building.frame, { light } = building;
        check(building.top > lift.top + 3 && Math.abs(middle[1]) + high > building.top && light.beyond > 2 * high && light.radius > Math.hypot(wide - 0.8, high - 0.7), 'something is out of view');
        // The relays are all on their panel, clear of one another.
        const { foot, top } = room.cabinet, all = Object.entries(room.rack.relays);
        check(all.length === lift.controller.relays.filter(({ name: r }) => room.rack.relays[r]).length, 'a relay is missing');
        for (const [r, { at }] of all) check(at[1] > foot + 0.1 && at[1] < top - 0.05, `${r} is off the panel`);
        for (const [a, { at: p }] of all) for (const [b, { at: q }] of all) if (a < b) check(Math.abs(p[0] - q[0]) > 0.075 || Math.abs(p[1] - q[1]) > 0.1, `${a} and ${b} meet`);
        return `${all.length} relays`;
      });

      test(`${which}: its side of the page has a key and a name for every call, and no key does two things`, () => {
        const desk = new Side('center', n), { lift } = desk;
        for (const call of Object.keys(lift.callRelays)) check(call.startsWith('car') ? desk.keys[call.slice(3)] : Object.values(desk.shifted).includes(call), `no key for ${call}`);
        for (const call of Object.values(desk.shifted)) check(call in lift.callRelays, `a key for ${call}`);
        for (let k = 1; k <= n; ++k) {
          desk.keys[k]();
          check(k === 1 || lift.lit(`car${k}`), `the key ${k} is not floor ${k}’s`);
        }
        lift.reset();
        const keys = [...Object.keys(desk.keys), ...Object.keys(desk.held), ...desk.places.map(([, , k]) => k.toLowerCase()).filter(Boolean)];
        check(new Set(keys).size === keys.length, `twice: ${keys.filter((k, i) => keys.indexOf(k) !== i)}`);
        check(desk.shortcuts.every(([k, does]) => k && does && !/undefined/.test(k + does)), 'a key does nothing');
        for (const [mode, title] of desk.modes) { lift.set('mode', mode); lift.advance(0.2); check(!/undefined/.test(title) && desk.notes.mode()?.length > 10, `no note for ${mode}`); }
        check(desk.modes.length === 5 && desk.modes[4][0] === `access${n}` && desk.hint.includes(`${n} send the car`), 'not to the top floor');
      });
    }

  test('Every computer elevator with most floors is put right after a sensor or a magnet is lost', () => {
    const told = [];
    for (const [Kind, n] of [[HydroComputerLift, 4], [TractionComputerLift, 8], [MrlLift, 8]])
      for (const [setting, value] of [...Object.keys(new Kind('center', n).tape.sensors).filter((name) => name.startsWith('BP')).map((name) => ['dead', name]), ['gone', String(n - 2)]]) {
        const lift = new Kind('center', n);
        lift.set(setting, value);
        lift.press(`car${n - 1}`);
        lift.advance(12);
        lift.set('power', false);
        lift.advance(2);
        lift.set('power', true);
        lift.advance(25);
        check(lift.h > -0.35 && lift.h < lift.top + 0.35, `${setting} ${value}: it is at ${inches(lift.h)}`);
        lift.clearFaults();
        check(!lift.faults.length, `${setting} ${value} is still wrong`);
        for (const floor of [n - 2, 1]) {
          lift.press(`car${floor + 1}`);
          until(lift, `floor ${floor + 1}, after ${setting} ${value}`, (l) => open(floor)(l) && Math.abs(l.h - l.floors[floor]) < 0.5 * Inch, 150);
        }
        told.push(`${setting} ${value}`);
      }
    return told.join(', ');
  });

  for (const kind of Entrance.all) test(`${kind.name} doors open without slamming against their stops, in every elevator`, () => {
    let hardest = 0, slowest = 0;
    for (const [name, Kind, , { Stops }] of Every) {
      const lift = new Kind(kind.key, Stops.least), { travel } = kind;
      lift.advance(0.5);
      lift.press('doorOpen');
      let was = 0, struck = -1;
      const from = lift.works.time;
      while (struck < 0) {
        lift.advance(0.002);
        const m = lift.car;
        if (m.car[0] > travel - 0.0005) struck = was;
        was = Math.abs(m.carV[0]);
        check(lift.works.time - from < 9, `${name}: they open only ${m.car[0].toFixed(2)} m`);
      }
      check(struck < 0.05, `${name}: they are going ${struck.toFixed(2)} m/s as they come to their stops`);
      hardest = Math.max(hardest, struck);
      until(lift, 'them to be open', open(0));
      slowest = Math.max(slowest, lift.sim.measures.openTime);
    }
    check(slowest > 2 && slowest < 3.5, `they take ${slowest.toFixed(1)} s`);
    return `at ${hardest.toFixed(3)} m/s, in ${slowest.toFixed(1)} s`;
  });

  test('One with other floors is loaded and adjusted like the one it takes the place of, with nothing wrong', () => {
    for (const [name, Kind, , { Stops }] of Every) {
      const was = new Kind('center', Stops.most), now = new Kind('center', Stops.least);
      was.works.configure({ load: 400 });
      was.set('power', false);
      was.set('advance', true);
      if (was.works.turns) was.turn('UA', 1.5);
      if (was.adjust) was.adjust('slow', 1.2);
      if (was.change) { was.change('fireFloor', Stops.most); was.change('carDwell', 9); }
      now.setLike(was);
      check(now.works.settings.load === 400 && now.works.load === 400 && now.settings.advance && now.settings.power && !now.faults.length, `${name}: not loaded like it, or something is wrong`);
      if (was.works.turns) check(now.works.turns.UA === 1.5, `${name}: the valve`);
      if (was.adjust) check(now.works.adjusted.slow === 1.2, `${name}: the slowdown`);
      if (was.change) check(now.controller.v.carDwell === 9 && now.controller.v.fireFloor === Stops.least, `${name}: the computer`);
      now.press(`car${Stops.least}`);
      until(now, 'the top floor', open(Stops.least - 1), 90);
    }
  });
}
