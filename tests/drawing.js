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
      // The lantern in the car's doorway is all in its jambs, and stands out of them no more than you'd feel.
      for (const { points: p } of building.riding.part.shapes.values()) for (let i = 0; i < p.length; i += 3)
        check(p[i + 2] > building.cab.z1 - 0.0805 && p[i + 2] < building.cab.z1 - 0.004 && Math.abs(p[i]) > Entrance.Half - 0.003 && Math.abs(p[i]) < Entrance.Half + 0.018, `the riding lantern sticks out at ${[p[i], p[i + 1], p[i + 2]].map((v) => v.toFixed(3))}`);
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
    const { marks } = lift, { foot, top } = building.cam, { Lever, Made, Room } = Hoistway.Switch, all = building.rollers;
    const at = Object.fromEntries(all.map((r) => [r.name, r.high])), made = (name, h) => { put(h, building, lift); return building.madeIn(lift.seen, name); };
    for (const [name, end, where] of [
      ['upSlow', top, Rise - marks.UpTerminal], ['upLimit', top, Rise + marks.Limit], ['topFinal', top, Rise + marks.FinalLimit], ['downSlow', foot, marks.DownTerminal], ['downLimit', foot, -marks.Limit],
    ]) {
      near(at[name], end + where, 1e-9, name);
      check(made(name, where - 0.002) !== made(name, where + 0.002), `${name} does not change there`);
    }
    // One line of them, each with room for itself, and each open just while the
    // cam holds its roller in, however far past the end the car goes.
    for (const r of all) {
      near(r.pivot[1] + Lever * Math.cos(Made), r.high, 1e-9, `${r.title} stands`);
      check(all.every((other) => (other === r || Math.abs(other.high - r.high) > Room) && other.pivot[0] === r.pivot[0] && other.at[2] === r.at[2]), `${r.title} is in another's way`);
      if (r.opens) for (let h = -0.21; h < Rise + 0.2; h += 0.013) check(made(r.name, h) === !(building.lean(r, h) < Made), `${r.title} at ${h}`);
    }
    return `${all.length} switches`;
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

  for (const [building, lift, which] of each) test(`Each landing has two roller switches, and each is made just while the car’s vane holds its roller in${which}`, () => {
    const { lamps, cam, face } = building, rollers = building.rollers.filter((r) => r.which), { marks } = lift, { Lever, Roller, Free, Pushed, Made, Slope, Steep } = Hoistway.Switch;
    check(rollers.map((r) => r.name).join() === 'lower1,upper1,lower2,upper2,lower3,upper3', rollers.map((r) => r.name).join());
    near(cam.top - cam.foot, marks.UpSlowdown + marks.DownSlowdown - (Building.Landing.upper - Building.Landing.lower), 1e-9, 'the cam’s length');
    for (const r of rollers) {
      const floor = H.heights(3)[r.floor], low = r.which === 'lower', made = low ? [-marks.UpSlowdown, marks.Vane - marks.UpSlowdown] : [marks.DownSlowdown - marks.Vane, marks.DownSlowdown];
      for (const [off, on] of [[made[0] - 0.002, false], [made[0] + 0.002, true], [0, true], [made[1] - 0.002, true], [made[1] + 0.002, false]]) {
        put(floor + off, building, lift);
        check(lift.seen[r.which][r.floor] === on && (lamps[r.name].glow > 0) === on && building.lean(r, lift.h) < Made === on, `${r.title}, ${off} from the floor`);
      }
      // The roller, as drawn, all the way by: on the vane or held out by its
      // spring, and never in the vane.
      for (let off = made[0] - 0.1; off < made[1] + 0.1; off += 0.0015) {
        put(floor + off, building, lift);
        const [, y, x] = Matrix.apply(r.arm.local, [0, Lever, 0]), into = Math.min(lift.h + cam.top - y, y - lift.h - cam.foot), lean = building.lean(r, lift.h);
        const gap = face + Math.max(0, Slope / 2 - into) * Steep - Roller - x;
        check(gap > -5e-5 && (lean > Free - 1e-9 || gap < 5e-5) && lean > Pushed - 1e-9, `${r.title}: ${gap} m off the vane, ${off} from the floor`);
      }
    }
    return `the vane is ${(marks.Vane / H.Inch).toFixed(0)} in. long, the rollers ${((rollers[1].high - rollers[0].high) / H.Inch).toFixed(0)} in. apart`;
  });

  test('The car’s indicator lights the figure of the floor relay that is in, and no other', () => {
    const lift = new Lift(), { lamps, fixtures: { sign }, main } = building, { relays } = lift.controller, floors = relays.filter((r) => /^\dF$/.test(r.name));
    check(floors.length === 3 && new Set(Object.values(lamps)).size === Object.keys(lamps).length, 'not three floors');
    for (const only of [null, ...floors]) {
      for (const r of floors) lift.contacts[r.name] = r === only;
      building.pose(lift, { eye });
      for (const { floors: figures } of [sign, main.sign]) {
        const shown = [1, 2, 3].filter((k) => figures[k - 1].visible && [...figures[k - 1].shapes.keys()].every((lamp) => lamp.glow > 0));
        check(shown.join() === (only ? only.name[0] : ''), `${shown.join() || 'nothing'} for ${only ? only.name : 'none'}`);
      }
    }
  });

  test('Whatever is on the car’s panel is below the head of its doorway, and none of its buttons lower than 35 in. but the telephone’s', () => {
    const { where } = building.fixtures, least = 35 * 0.0254 - 0.001;
    for (const [name, [, y]] of Object.entries(where)) check(y < Entrance.Height - 0.1, `${name} at ${y.toFixed(2)} m`);
    for (const [name, [, y]] of Object.entries(where)) if (/^car|^door|alarm|stop/.test(name)) check(y > least && y < 48 * 0.0254, `${name} at ${y.toFixed(3)} m`);
  });

  test('The lantern in the car is lit through its door’s contact: only while that is open, and the way it goes on', () => {
    const lift = new Lift(), lit = () => { building.pose(lift, { eye }); const { up, down } = building.riding; return (up.glow ? 'U' : '') + (down.glow ? 'D' : ''); };
    lift.advance(0.5);
    check(!lit(), 'it is lit at rest');
    lift.press('hall2U');
    lift.press('car3');
    let open = 0, shut = 0;
    for (let t = 0; t < 40 && !(open && shut > 2 && lift.near === 2); t += 0.05) {
      lift.advance(0.05);
      const { CG, HU, HD } = lift.contacts, said = lit();
      check(said === (CG ? '' : (HU ? 'U' : '') + (HD ? 'D' : '')), `${said || 'nothing'} with the contact ${CG ? 'made' : 'open'}`);
      if (said) ++open; else if (HU) ++shut;
    }
    check(open > 20 && shut, `lit ${open} times, dark ${shut}`);
    lift.set('power', false);
    lift.advance(0.2);
    check(!lit(), 'it is lit with no power');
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
    // White lenses, lit amber: as red beside their blue as they are not when dark.
    check(ButtonLit[0] > 8 * ButtonLit[2] && Fixtures.LensOff[0] < Fixtures.LensOff[2], 'hardly different lit than not');
  });

  test('Every landing says which it is on both jambs, and the first has the star', () => {
    building.scenes.forEach((scene, k) => {
      const ours = new Part();
      JambPlate.put(ours, String(k + 1), { half: Entrance.Half, z: -0.158, main: !k });
      check(scene.walls.shapes.get(JambPlate.Raised)?.points.join() === ours.shapes.get(JambPlate.Raised).points.join(), `floor ${k + 1} has another's, or none`);
    });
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
