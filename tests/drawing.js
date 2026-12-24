'use strict';

// The drawing against what the elevator does: what is seen to touch is what
// touches in the simulation. Nothing is drawn here, only posed.
function DrawingTests({ test, check }) {
  const H = Hydraulics, { rise: Rise, plungerLength: Long, cylinderFoot: Deep } = new H(), near = (a, b, within, what) => check(Math.abs(a - b) <= within, `${what}: ${a.toFixed(4)}, not ${b.toFixed(4)}`);
  const eye = [2, 3, 9];
  const every = (part, each, world = Matrix.identity()) => {
    if (!part.visible) return;
    const at = Matrix.times(world, part.local);
    each(part, at);
    for (const child of part.children) every(child, each, at);
  };
  // How far some material of a part reaches up or down, where it stands.
  const reach = (part, material, world = part.local) => {
    let low = Infinity, high = -Infinity;
    const { points } = part.shapes.get(material);
    for (let i = 0; i < points.length; i += 3) { const v = Matrix.apply(world, [points[i], points[i + 1], points[i + 2]])[1]; low = Math.min(low, v); high = Math.max(high, v); }
    return [low, high];
  };
  const { Zinc, Oil, Chrome, StopRed } = Building.Paint;

  for (const kind of Entrance.all)
    test(`Everything stands somewhere, with ${kind.key} doors, wherever the car is`, () => {
      const building = new Building(kind), lift = new Lift(kind.key);
      let points = 0;
      for (const h of [-0.2, 0, 1.8, 1.9, H.Pitch, 1.6 * H.Pitch, Rise, Rise + 0.2]) {
        lift.hydraulics.h = h;
        lift.near = lift.nearest(h);
        building.pose(lift, { eye });
        points = 0;
        every(building.root, (part, at) => {
          check(at.every(Number.isFinite), 'a part is nowhere');
          for (const shape of part.shapes.values()) { points += shape.points.length / 3; if (h === 0) check(shape.points.every(Number.isFinite) && shape.normals.every(Number.isFinite), 'a shape is not all there'); }
        });
        for (const labels of [building.labels(lift), building.pitLabels(lift), building.topLabels(lift), building.switchLabels(lift, [0, h + 1.5, 0]), building.room.labels(lift), building.room.valveLabels(lift), building.room.cabinetLabels(lift)])
          for (const { text, at } of labels) check(text && at.every(Number.isFinite), `the label ${text} is nowhere`);
        check(building.scenes.filter((s) => s.car.visible).length === 1, 'not one car');
      }
      return `${Math.round(points / 1000)} thousand points`;
    });

  const building = new Building(Entrance.center), lift = new Lift(), larger = new Lift('center', 3, 'large'), each = [[building, lift, ''], [new Building(Entrance.center, larger), larger, ' with the 60 hp motor']];
  const put = (h, on = building, of = lift) => {
    of.hydraulics.h = h;
    of.near = of.nearest(h);
    of.seen = of.switches(0);
    on.pose(of, { eye });
  };

  for (const [building, lift, which] of each) test(`The terminal switches are worked where the car’s cam meets them${which}`, () => {
    // The cam runs past x of the rail; each switch's roller stands at a height.
    const { marks } = lift, [foot, top] = building.cam;
    const at = Object.fromEntries(building.terminals.map((t) => [t.name, t.at[1]])), made = (name, h) => { put(h, building, lift); return building.madeIn(lift.seen, name); };
    for (const [name, end, where] of [
      ['at3', top, Rise - marks.UpReach], ['upSlow', top, Rise - marks.UpTerminal], ['upLimit', top, Rise + marks.Limit], ['topFinal', top, Rise + marks.FinalLimit], ['at1', foot, marks.DownReach], ['downSlow', foot, marks.DownTerminal], ['downLimit', foot, -marks.Limit],
      // The middle floor's by either end, coming up to it and coming down.
      ['at2', top, H.Pitch - marks.UpReach], ['at2', foot, H.Pitch + marks.DownReach],
    ]) {
      near(at[name], end + where, 1e-9, name);
      check(made(name, where - 0.002) !== made(name, where + 0.002), `${name} does not change there`);
    }
    // A floor's arm is pushed over while the cam is on it, and upright else.
    for (const [h, on] of [[H.Pitch, true], [1.5 * H.Pitch, false], [Rise, false]]) { put(h, building, lift); check((building.terminals.find((t) => t.name === 'at2').arm.local[1] !== 0) === on, `the second floor’s arm, with the car at ${h}`); }
  });

  test('The plunger bears on the car, and its stop ring meets the head at the end of its run', () => {
    put(0);
    const [foot, top] = reach(building.car, Chrome);
    near(top, -H.Bolster, 1e-3, 'its top');
    near(top - foot + 0.02, Long, 2e-3, 'its length');
    check(foot > Deep && foot - H.BottomRunby - H.BufferStroke > Deep, 'it goes through the bottom of the cylinder');
    // The ring's top, at the foot of the plunger, under the head's flange.
    near(Rise + H.TopRunby - H.Bolster - Long + 0.03, H.Head - 0.07, 1e-9, 'the ring');
  });

  test('The buffers stand their runby under the car, and give as it comes down on them', () => {
    put(0);
    near(-H.Bolster - building.bufferTop, H.BottomRunby, 1e-9, 'the runby');
    for (const h of [-H.BottomRunby, -H.BottomRunby - 0.04]) {
      put(h);
      const { cap } = building.buffers[0];
      near(cap.local[13], h - H.Bolster, 1e-9, 'the cap');
    }
  });

  test('The oil stands in the tank as deep as there is', () => {
    const { room } = building, y = lift.hydraulics;
    for (const tank of [0.3, 1, 1.4]) {
      y.inTank = tank * H.TankOil;
      put(0);
      const [low, high] = reach(room.oil, Oil);
      near(high - low, y.oilLevel, 2e-3, 'its depth');
      check(high < 1.44, 'it is over the top');
    }
    y.inTank = H.TankOil;
    return `${(y.oilLevel / H.Inch).toFixed(1)} in. as filled`;
  });

  test('The belts run on the sheaves, in the ratio the pump is driven at', () => {
    const { room } = building, r = (s) => { const [x, yy] = room.onBelt(s); return [Math.hypot(x - room.motorAt[0], yy - room.motorAt[1]), Math.hypot(x - room.pumpAt[0], yy - room.pumpAt[1])]; };
    let least = [9, 9], last = room.onBelt(0);
    for (let k = 0; k <= 400; ++k) {
      const s = (room.beltLength * k) / 400, [a, b] = r(s), p = room.onBelt(s);
      least = [Math.min(least[0], a), Math.min(least[1], b)];
      check(Math.hypot(p[0] - last[0], p[1] - last[1]) < (1.02 * room.beltLength) / 400 + 1e-9, 'the belt has a gap');
      last = p;
    }
    near(least[0] / least[1], H.Belting, 1e-3, 'the ratio');
    return `${least.map((v) => (2 * v / H.Inch).toFixed(1)).join(' and ')} in. sheaves`;
  });

  test('Every relay, adjuster and solenoid there is stands in the machine room', () => {
    const { room } = building;
    for (const { name } of lift.controller.relays) check(room.rack.relays[name], `no relay ${name}`);
    check(Object.keys(room.rack.relays).length === lift.controller.relays.length, 'there are more than there should be');
    check(Object.keys(H.Adjusters).every((k) => room.adjusters[k]) && Object.keys(room.adjusters).length === Object.keys(H.Adjusters).length, 'not the adjusters there are');
    check(room.solenoids.map((v) => v.name).sort().join() === Object.keys(lift.controller.coils).sort().join(), 'not the solenoids there are');
  });

  test('A relay’s armature moves as it pulls in, and its contacts close', () => {
    const { room } = building, relay = lift.controller.by.SAF, { Silver } = Building.Paint;
    const fixed = RelayRack.shapes().small.still.find(([m]) => m === Silver)[1]();
    const low = Math.min(...fixed.points.filter((_, i) => i % 3 === 1));
    const gap = (travel) => { relay.travel = travel; put(0); const { armature, at } = room.rack.relays.SAF; return at[1] + low - reach(armature, Silver)[1]; };
    const out = gap(0), made = gap(1);
    relay.travel = 1;
    near(made, 0, 2e-4, 'the gap with it in');
    check(out > 0.005, `only ${out} m apart with it out`);
    return `${(1000 * out).toFixed(1)} mm apart when out`;
  });

  test('The leveling vanes reach as far as the switches say', () => {
    const { unit } = building, { marks } = lift;
    // The vanes stand at each floor; the switches at the same height on the
    // car, so a vane is in one while the car is that far off level.
    for (const [h, below, above] of [[-0.02, true, false], [0.02, false, true], [0, false, false], [marks.LevelReach - 0.005, false, true], [marks.LevelReach + 0.005, false, false]]) {
      lift.below = lift.above = false;
      put(h);
      check(lift.seen.below === below && lift.seen.above === above, `wrong at ${h}`);
    }
    check(unit.y > 0 && unit.y < Cab.Height, 'the switches are not by the car');
    void Zinc; void StopRed;
  });

  for (const [building, lift, which] of each) test(`Each slowdown vane stands where its switch on the car says, before every landing the car can come to that way${which}`, () => {
    const { slowVanes, slowing, lamps } = building;
    check(slowVanes.map((v) => v.title).join() === 'up slowdown vane, second floor,up slowdown vane, third floor,down slowdown vane, first floor,down slowdown vane, second floor', slowVanes.map((v) => v.title).join());
    for (const { name, title, from, to } of slowVanes) {
      check(to - from > 0.2, `${title} is ${to - from} long`);
      for (const [y, on] of [[from - 0.004, false], [from + 0.004, true], [to - 0.004, true], [to + 0.004, false]]) {
        put(y - slowing.y, building, lift);
        check(lift.seen[name] === on && (lamps[`vane-${name}`].glow > 0) === on, `${title}, ${y - from} from its foot`);
      }
    }
  });

  test('The car’s indicator lights the figure of the floor relay that is in, and no other', () => {
    const lift = new Lift(), { signs, lamps } = building, { relays } = lift.controller, floors = relays.filter((r) => /^\dF$/.test(r.name));
    check(floors.length === 3 && new Set(Object.values(lamps)).size === Object.keys(lamps).length, 'not three floors');
    for (const only of [null, ...floors]) {
      for (const r of floors) lift.contacts[r.name] = r === only;
      building.pose(lift, { eye });
      const shown = [1, 2, 3].filter((k) => signs[`floor${k}`].visible && [...signs[`floor${k}`].shapes.keys()].every((lamp) => lamp.glow > 0));
      check(shown.join() === (only ? only.name[0] : ''), `${shown.join() || 'nothing'} for ${only ? only.name : 'none'}`);
    }
  });

  test('Every button drawn lights with its own call, and no other', () => {
    const lift = new Lift(), { ButtonLit } = Building;
    const { car1, car2, car3, doorOpen, doorClose } = building.lamps, drawn = { car1, car2, car3, doorOpen, doorClose, ...Object.fromEntries(building.scenes.flatMap((s) => s.calls.map(({ name, lamp }) => [name, lamp]))) };
    check(Object.keys(lift.callRelays).every((name) => drawn[name]) && Object.keys(drawn).length === 9, 'not every button is drawn');
    const lit = () => { building.pose(lift, { eye }); return Object.keys(drawn).filter((k) => drawn[k].glow > 0 && drawn[k].color === ButtonLit).join(); };
    check(lit() === '', `${lit()} lit with nothing pressed`);
    for (const name of Object.keys(drawn)) {
      lift.reset();
      lift.hold(name, true);
      check(lit() === name, `${lit() || 'nothing'} lit for ${name}`);
      lift.hold(name, false);
    }
    const bright = (c) => 0.21 * c[0] + 0.72 * c[1] + 0.07 * c[2];
    check(bright(ButtonLit) > 4 * bright(Building.ButtonOff), 'hardly brighter lit than not');
  });

  test('An adjuster backed out turns counterclockwise and comes toward whoever turns it', () => {
    const { room } = building;
    for (const [name, { screw }] of Object.entries(room.adjusters)) {
      const slot = (turns) => { lift.turn(name, turns); put(0); const { local } = screw; return [Math.atan2(local[1], local[0]), local[14]]; };
      const [a, z] = slot(2), [b, out] = slot(2.125);
      const by = Math.atan2(Math.sin(b - a), Math.cos(b - a));
      near(by, Math.PI / 4, 1e-6, `${name}, an eighth of a turn`);
      check(out > z, `${name} goes in`);
      lift.turn(name, Hydraulics.Adjusters[name].turns);
    }
    put(0);
  });
}
