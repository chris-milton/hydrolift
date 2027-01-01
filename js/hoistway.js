'use strict';

// All that is drawn round the doors of any elevator here: the hoistway and its
// pit, the rails, the car's frame, its operating panel and its top, and the
// switches the car works. What moves the car, and the machine room, are the
// building's own. The doors, the car's door and its cab are the door
// simulator's scene, one at each landing.
//
// x runs to the right seen from the car, y up from the first floor, and z from
// the landings toward the car. The building is cut away on the car's side.
// Sizes are this simulation's own unless they are said to be someone's.
class Hoistway {
  // A building gives what moves its car, which has the floors' heights, where
  // its switches and vanes stand, how deep its pit is and how high its hoistway
  // goes, how far down the ground is drawn, how far its walls stand from the
  // rails, and the cam that works the roller switches, by its ends' heights on
  // the car and how far before the rail it goes by. One whose controller is a
  // computer has a tape in place of vanes, and one with a selector that levels
  // the car by itself needs none. The car's doors say which interlock and
  // operator all of them have.
  constructor(kind, { works, car: { interlock, operator }, marks, pit, top, ground, clear, cam, controller, tape = null, floorSelector = null }) {
    const { floors } = works;
    Object.assign(this, { kind, works, floors, marks, pit, top, ground, cam, controller, tape, floorSelector });
    this.root = new Part();
    this.scenes = floors.map((y, floor) => {
      const scene = new Scene(kind, interlock, operator);
      Hoistway.clearHatch(scene);
      // The panel in the car is our own.
      const { Stainless, DialInk, Bright, WhitePlastic } = Hoistway.Paint;
      for (const material of [Stainless, DialInk, Bright, WhitePlastic, ...['floor', 'up', 'doorOpen', 'doorClose', 'alarm'].map((name) => scene.cab.lamps[name])]) scene.cab.front.shapes.delete(material);
      scene.root.at(0, y);
      this.root.children.push(scene.root);
      scene.nameFloor(String(floor + 1), !floor);
      // The buttons on the wall beside it, in place of the scene's own.
      scene.walls.shapes.delete(scene.lamps.call);
      const { lamps, hat, key } = Fixtures.hall(scene.walls, scene.callAt, 1.05, -0.262, this.hallCalls(floor), !floor);
      scene.calls = lamps;
      if (!floor) this.main = { hat, key };
      return scene;
    });
    const behind = this.scenes[0].behind;
    // The car's plan: its cab, and the rails to either side of its middle.
    const [x0, x1] = Cab.span(kind);
    this.cab = { x0, x1, z0: 0.21 + behind, z1: 0.245 + behind, z2: 0.245 + behind + 1.36 };
    this.middle = [(x0 + x1) / 2, this.cab.z1 + 0.68];
    this.rails = [x0 - 0.2, x1 + 0.2];
    this.left = Math.min(this.scenes[0].wall[0], this.rails[0] - clear[0]);
    this.right = Math.max(this.scenes[0].wall[1], this.rails[1] + clear[1]);
    this.back = this.cab.z2 + 0.3;
    this.lamps = {};

    this.buildHoistway(behind);
    this.buildLanterns();
    this.buildCar();
    this.buildPanel();
    if (tape) this.taped = new TapeDrawing(this, tape);
    else if (!floorSelector?.levels) this.buildVaneSwitches();
    this.buildTree();
    this.people = new People(this.root);
    this.build(behind);
    // How far the light reaches, and from how far off the names of the whole of
    // it are shown.
    const { middle, wide, high } = this.frame;
    this.light = { middle: [...middle, 0.6], radius: Math.hypot(wide, high) * 0.98, deep: Math.max(22, 2 * high), whole: 1.3 * high, beyond: Math.max(26, 2 * high + 4) };
    this.afar = 11;
  }

  // A hoistway door's panels, that they can be shown see-through like the car's.
  // Their hangers, and the lock on them, stay solid.
  static clearHatch({ hatch }) {
    const { Hatch, HatchSteel, HatchEdge, ...P } = Hoistway.Paint;
    for (const { children: [{ shapes }] } of hatch)
      for (const [solid, clear] of [[P.DoorPaint, Hatch], [P.Stainless, HatchSteel], [P.Rubber, HatchEdge]]) {
        shapes.set(clear, shapes.get(solid));
        shapes.delete(solid);
      }
  }

  // The buttons at a landing.
  hallCalls(floor) { return [...(floor < this.floors.length - 1 ? [`hall${floor + 1}U`] : []), ...(floor ? [`hall${floor + 1}D`] : [])]; }

  lamp(name, color) { return (this.lamps[name] = Look.lamp(color)); }
  // A button on the car's top: dull until it lights. Those of the fixtures light like it.
  static ButtonOff = [0.11, 0.108, 0.1];
  static ButtonLit = Fixtures.Lit;
  static light(lamp, on, lit = Hoistway.ButtonLit, off = Hoistway.ButtonOff) {
    lamp.color = on ? lit : off;
    lamp.glow = on ? 1 : 0;
  }

  // Pipe through these points, its corners eased into elbows.
  static pipe(points, r, bend = 2.2 * r) {
    const path = [points[0]];
    for (let i = 1; i < points.length - 1; ++i) {
      const [a, b, c] = [points[i - 1], points[i], points[i + 1]];
      const toward = (p) => { const l = Math.hypot(...p.map((v, k) => v - b[k])), s = Math.min(bend, 0.48 * l) / l; return b.map((v, k) => v + (p[k] - v) * s); };
      const from = toward(a), to = toward(c);
      for (let k = 0; k <= 8; ++k) { const t = k / 8; path.push(b.map((v, j) => (1 - t) ** 2 * from[j] + 2 * t * (1 - t) * v + t * t * to[j])); }
    }
    path.push(points[points.length - 1]);
    return Shapes.tube(path, r, 18);
  }
  static upright(r, y0, y1, x, z, options) { return Shapes.disc(r, y0, y1, options).alongY().move(x, 0, z); }

  // Set in place, turned about an axis along x.
  static turnX(part, x, y, z, turn) {
    const c = Math.cos(turn), s = Math.sin(turn);
    part.local = [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, x, y, z, 1];
  }

  // The mainline disconnect on a machine room's wall, its conduit up from it.
  // Gives back its lever, to be thrown.
  static disconnect(root, x, y, wall, high) {
    const { box, disc, tube } = Shapes, P = Hoistway.Paint, still = new Part(root), lever = new Part(root);
    still.put(P.CabinetGray, box(x - 0.13, y - 0.24, wall, x + 0.13, y + 0.2, wall + 0.15, 0.004));
    still.put(P.Tag, box(x - 0.07, y - 0.16, wall + 0.15, x + 0.07, y - 0.08, wall + 0.1515, 0.0005));
    still.put(P.DialInk, Look.letters('LIFT', x, y - 0.12, 0.026, wall + 0.1515, wall + 0.1522));
    still.put(P.Zinc, tube([[x, y + 0.2, wall + 0.07], [x, high, wall + 0.07]], 0.02, 16));
    lever.put(P.BlackSteel, box(0, -0.014, 0, 0.012, 0.014, 0.13, 0.002));
    lever.put(P.StopRed, disc(0.014, 0.105, 0.17, { bevel: 0.004 }).move(0.006, 0));
    still.put(P.Zinc, disc(0.022, 0, 0.008).alongX().move(x + 0.13, y, wall + 0.06));
    const at = [x + 0.138, y, wall + 0.06];
    return { at, set: (on) => Hoistway.turnX(lever, ...at, on ? -0.6 : 0.6) };
  }

  // ---- The hoistway. ----

  buildHoistway(behind) {
    const { box, tube } = Shapes, { Concrete, Earth, Block, RailSteel, GrayPaint, Zinc, Bright, StopRed, Tag, WhitePlastic } = Hoistway.Paint;
    const { left, right, back, rails, floors, pit: Pit, top: Top } = this, zr = this.middle[1], z0 = -0.25 - behind, z1 = -0.078 - behind;
    const [sx0, sx1] = this.scenes[0].wall, over = Entrance.Height + 0.98;

    // The landing side's wall, where the doors' own pieces of it leave off.
    const front = (this.front = new Part(this.root));
    front.put(Block, ...[...floors, Top + 0.5].map((y, k) => box(sx0, k ? floors[k - 1] + over : Pit, z0, sx1, y - 0.5, z1, 0.002)));
    for (const [a, b] of [[left - 0.2, sx0], [sx1, right + 0.2]]) if (b - a > 0.01) front.put(Block, box(a, Pit, z0, b, Top, z1, 0.002));

    const still = new Part(this.root);
    // The pit, and the ground round it, cut away with the building.
    still.put(Concrete, box(left - 0.2, Pit - 0.2, z0, right + 0.2, Pit, back + 0.1, 0.004), box(left - 0.2, Pit, z1, left, -0.02, back + 0.1, 0.004));
    still.put(Earth, box(left - 0.2, this.ground, z0 - 0.5, right + 0.2, Pit - 0.2, z0, 0));
    this.pitRight = new Part(this.root).put(Concrete, box(right, Pit, z1, right + 0.2, -0.02, back + 0.1, 0.004));

    // The rails, on brackets from piers of the side walls. A tee, its blade
    // toward the car.
    rails.forEach((x, k) => {
      const way = k ? -1 : 1, wall = k ? right : left, foot = x - 0.055 * way;
      const b = (a, c, ...rest) => box(Math.min(a, c), rest[0], rest[1], Math.max(a, c), rest[2], rest[3], 0.001);
      still.put(RailSteel, b(foot, foot + 0.012 * way, Pit, zr - 0.055, this.railTop, zr + 0.055), b(foot, x, Pit, zr - 0.008, this.railTop, zr + 0.008));
      for (let y = Pit + 0.5; y < this.railTop + 0.05; y += 1.45) {
        this.bracket(still, k, wall, foot, y);
        still.put(GrayPaint, b(foot - 0.012 * way, foot, y, zr - 0.13, y + 0.09, zr + 0.13));
        still.put(Zinc, ...[-0.075, 0.075].map((z) => Shapes.disc(0.012, 0, 0.012, { segments: 6 }).alongX().move(k ? foot - 0.012 : foot, y + 0.045, zr + z)));
      }
      const pier = new Part(this.root).put(Block, box(k ? right : left - 0.2, 0, zr - 0.22, k ? right + 0.2 : left, Top, zr + 0.22, 0.003));
      (this.piers = this.piers || []).push(pier);
    });

    // A ladder, a light and the stop switch.
    const lx = left + 0.05, lz = z1 + 0.35;
    for (const z of [lz, lz + 0.36]) still.put(GrayPaint, tube([[lx, Pit, z], [lx, 1.05, z]], 0.014, 10));
    for (let y = Pit + 0.28; y < 1.05; y += 0.3) still.put(GrayPaint, tube([[lx, y, lz], [lx, y, lz + 0.36]], 0.011, 10));
    this.pitStopAt = [left + 0.045, 0.28, lz + 0.55];
    const [px, py, pz] = this.pitStopAt;
    still.put(Tag, box(left, py - 0.07, pz - 0.05, left + 0.045, py + 0.07, pz + 0.05, 0.003));
    this.pitButton = new Part(this.root).put(StopRed, Shapes.disc(0.026, 0, 0.018, { bevel: 0.004 }).alongX());
    still.put(WhitePlastic, box(left, 0.62, pz - 0.05, left + 0.05, 0.78, pz + 0.05, 0.006));
    still.put(Bright, box(left - 0.001, 0.6, pz - 0.055, left + 0.02, 0.62, pz + 0.055));
    this.ladderAt = [lx, 0.4, lz + 0.2];
  }

  // How high the rails go.
  get railTop() { return this.top - 0.05; }
  // How high on the car the tape's head is.
  get headAt() { return TapeDrawing.At; }

  // What holds a rail off its wall.
  bracket(still, k, wall, foot, y) {
    const zr = this.middle[1], x0 = Math.min(wall, foot), x1 = Math.max(wall, foot);
    still.put(Hoistway.Paint.GrayPaint, ...[-0.09, 0.08].map((dz) => Shapes.box(x0, y, zr + dz, x1, y + 0.09, zr + dz + 0.01, 0.001)));
  }

  // In place of each landing's lantern over the door, one on the wall beside it, over the
  // call buttons, with an arrow for either way the car can go on from there; and over the
  // first floor's door an indicator like the car's.
  buildLanterns() {
    const last = this.floors.length - 1, { Stainless } = Hoistway.Paint;
    this.lanterns = this.scenes.map((scene, floor) => {
      const { walls, lamps, callAt } = scene;
      walls.shapes.delete(lamps.lantern);
      Hoistway.without(walls.shapes.get(Stainless), ([x, y]) => Math.abs(x) < 0.16 && y > Entrance.Height + 0.17);
      if (!floor) this.main.sign = Fixtures.overDoor(walls, Entrance.Height + 0.235, -0.262, last + 1);
      const { up = Look.lamp(Hoistway.ButtonOff), down = Look.lamp(Hoistway.ButtonOff) } = Fixtures.lantern(walls, callAt, Hoistway.LanternAt, -0.262, [...(floor < last ? ['up'] : []), ...(floor ? ['down'] : [])]);
      return { up, down };
    });
  }
  // How high its middle is over the landing: nobody waiting hides it.
  static LanternAt = 1.9;
  // A shape without whatever is all in there.
  static without(shape, there) {
    const { points, faces, lines } = shape, inside = (list, i) => there([list[3 * i], list[3 * i + 1], list[3 * i + 2]]);
    shape.faces = Array.from({ length: faces.length / 3 }, (_, k) => faces.slice(3 * k, 3 * k + 3)).filter((f) => !f.every((i) => inside(points, i))).flat();
    shape.lines = Array.from({ length: lines.length / 6 }, (_, k) => lines.slice(6 * k, 6 * k + 6)).filter((l) => !(inside(l, 0) && inside(l, 1))).flat();
  }

  // ---- The car's frame. ----

  buildCar() {
    const { box, disc, tube } = Shapes, { Sling, SlingClear, Zinc, Bright, Rubber, DialInk, StopRed, Tag, WhitePlastic, Casting } = Hoistway.Paint;
    const car = (this.car = new Part(this.root)), [mx, zr] = this.middle, { cab, rails } = this, top = Cab.Height + 0.034;
    // Two uprights, the crosshead over the cab, the bolster under the
    // platform.
    const [a, b] = [cab.x0 - 0.075, cab.x1 + 0.075];
    this.crosshead = new Part(car);
    this.crossheadClear = new Part(car);
    for (const [x, way] of [[a, -1], [b, 1]]) {
      car.put(Sling, box(x - 0.012, -0.43, zr - 0.1, x + 0.012, top + 0.33, zr - 0.088), box(x - 0.012, -0.43, zr + 0.088, x + 0.012, top + 0.33, zr + 0.1),
              box(Math.min(x + 0.012 * way, x), -0.43, zr - 0.1, Math.max(x + 0.012 * way, x + 0.001), top + 0.33, zr + 0.1));
    }
    for (const z of [zr - 0.1, zr + 0.088]) {
      for (const [part, paint] of [[this.crosshead, Sling], [this.crossheadClear, SlingClear]]) part.put(paint, box(a - 0.012, top + 0.2, z, b + 0.012, top + 0.36, z + 0.012));
      car.put(Sling, box(a - 0.012, -0.43, z, b + 0.012, -0.25, z + 0.012));
      for (const x of [a + 0.03, b - 0.03]) for (const y of [top + 0.23, top + 0.32, -0.39, -0.29]) car.put(Zinc, disc(0.014, 0, 0.012, { segments: 6 }).move(x, y, z > zr ? z + 0.012 : z - 0.012));
    }
    car.put(Sling, box(cab.x0 - 0.05, -0.25, 0.3, cab.x0 + 0.03, -0.16, cab.z2), box(cab.x1 - 0.03, -0.25, 0.3, cab.x1 + 0.05, -0.16, cab.z2), box(mx - 0.04, -0.25, 0.3, mx + 0.04, -0.16, cab.z2));
    // Braces from the uprights to the platform's corners.
    for (const x of [a, b]) for (const z of [0.36, cab.z2 - 0.06]) car.put(Zinc, tube([[x, 1.15, zr + (z > zr ? 0.1 : -0.1)], [x, -0.17, z]], 0.008, 8));

    // Roller guides at the four corners: three rubber tires to each, on the
    // rail's blade and either side of it.
    this.guides = [];
    rails.forEach((rail, k) => {
      const way = k ? -1 : 1, x = k ? b : a;
      for (const y of [top + 0.42, -0.52]) {
        const s = y > 0 ? 1 : -1;
        car.put(Casting, box(Math.min(x, rail + 0.035 * way) - 0.03, y - 0.055 * s - 0.008, zr - 0.13, Math.max(x, rail + 0.035 * way) + 0.03, y - 0.055 * s + 0.008, zr + 0.13, 0.002));
        const wheel = (r) => { const p = new Part(car); p.put(Rubber, disc(r, -0.014, 0.014, { bore: 0.6 * r, bevel: 0.003 })); p.put(Bright, disc(0.6 * r, -0.01, 0.01, { bore: 0.18 * r }), ...[0, 1, 2].map((i) => disc(0.09 * r, -0.0125, 0.0125, { segments: 8 }).move(0.38 * r * Math.cos((i * 2 * Math.PI) / 3), 0.38 * r * Math.sin((i * 2 * Math.PI) / 3)))); return p; };
        const r = 0.046;
        this.guides.push({ part: wheel(r), at: [rail + (r + 0.0005) * way, y, zr], r, way });
        car.put(Zinc, disc(0.007, -0.03, 0.03).move(rail + (r + 0.0005) * way, y, zr), box(rail + r * way - 0.01, y - 0.055 * s, zr + 0.02, rail + r * way + 0.01, y + 0.01, zr + 0.028), box(rail + r * way - 0.01, Math.min(y, y - 0.055 * s), zr - 0.028, rail + r * way + 0.01, Math.max(y, y - 0.055 * s), zr - 0.02));
      }
    });

    // The car's top: the inspection station, a stop switch and a light.
    const y = top, ix = cab.x0 + 0.2, iz = cab.z2 - 0.3;
    car.put(Tag, box(ix - 0.13, y, iz - 0.09, ix + 0.13, y + 0.2, iz + 0.05, 0.005));
    car.put(DialInk, box(ix - 0.11, y + 0.015, iz + 0.05, ix + 0.11, y + 0.185, iz + 0.053));
    this.inspectAt = [ix, y + 0.1, iz + 0.055];
    this.topButtons = { up: [ix - 0.06, y + 0.125], down: [ix - 0.06, y + 0.065] };
    for (const [name, [bx, by]] of Object.entries(this.topButtons)) car.put(this.lamp(`top-${name}`, Hoistway.ButtonOff), Shapes.discAt(bx, by, 0.018, iz + 0.052, iz + 0.062, { bevel: 0.002 }));
    this.selector = new Part(car).at(ix + 0.055, y + 0.13);
    this.selector.put(WhitePlastic, disc(0.024, iz + 0.052, iz + 0.058, { bevel: 0.002 }), box(-0.005, -0.021, iz + 0.057, 0.005, 0.023, iz + 0.072, 0.0015));
    this.topStop = new Part(car);
    this.topStop.put(StopRed, Shapes.discAt(ix + 0.055, y + 0.055, 0.02, 0.052, 0.07, { bevel: 0.003 }));
    this.topStopZ = iz;
  }

  // Our own car operating panel over the doors' own, as tall as the car.
  buildPanel() {
    const { box, plate, rect } = Shapes, { GrayPaint, Insulator } = Hoistway.Paint, { car, cab, rails, floors } = this;
    this.fixtures = new Fixtures(car, Entrance.Half + 0.2, cab.z1, floors.length, 2500);
    this.panel = this.fixtures.panel;
    this.riding = Fixtures.riding(car, cab.z1);
    Object.assign(this.lamps, this.fixtures.lamps);

    // The traveling cable, from under the car to halfway up the hoistway.
    this.cable = { x: rails[0] + 0.12, z: cab.z2 + 0.1, from: floors[floors.length - 1] / 2 + 1.22, length: floors[floors.length - 1] / 2 + 2.72, bend: 0.07 };
    const c = this.cable;
    this.cableFar = new Part(this.root).put(Insulator, plate(rect(0, -0.004, 1, 0.004), -0.022, 0.022, { bevel: 0.001 }));
    this.cableNear = new Part(this.root).put(Insulator, plate(rect(0, -0.004, 1, 0.004), -0.022, 0.022, { bevel: 0.001 }));
    this.cableBend = new Part(this.root).put(Insulator, plate(Look.sector(c.bend - 0.004, c.bend + 0.004, Math.PI, 2 * Math.PI, 20), -0.022, 0.022, { bevel: 0.0008 }));
    this.still = new Part(this.root).put(GrayPaint, box(this.left, c.from - 0.01, c.z - 0.04, c.x - c.bend + 0.02, c.from + 0.05, c.z + 0.04, 0.003));
  }

  // ---- What tells the relays where the car is. ----

  buildVaneSwitches() {
    const { box } = Shapes, { Tag, GrayPaint, Zinc, VanePaint } = Hoistway.Paint, { marks } = this, still = new Part(this.root);
    const x = this.rails[0], z = this.middle[1];
    // On the car, by its top: three switches, each passing its own vanes.
    const y = 2.0, unit = { x: x + 0.075, y, lanes: { up: z + 0.17, zone: z + 0.21, down: z + 0.25 } };
    this.unit = unit;
    this.car.put(GrayPaint, box(x + 0.07, y - 0.07, z + 0.1, x + 0.11, y + 0.07, z + 0.28, 0.003));
    const vane = (floor, from, to, lane, material) => still.put(material, box(x - 0.045, floor + y + from, lane - 0.012, x + 0.045, floor + y + to, lane - 0.0095, 0.0006));
    for (const [name, lane] of Object.entries(unit.lanes)) {
      this.car.put(GrayPaint, box(x + 0.01, y - 0.018, lane - 0.018, x + 0.075, y + 0.018, lane - 0.014), box(x + 0.01, y - 0.018, lane - 0.0075, x + 0.075, y + 0.018, lane - 0.0035));
      this.car.put(this.lamp(`vane-${name}`, [1, 0.4, 0.1]), box(x + 0.108, y - 0.012, lane - 0.012, x + 0.114, y + 0.012, lane + 0.004, 0.001));
    }
    for (const floor of this.floors) {
      vane(floor, -marks.LevelReach, -marks.LevelOff, unit.lanes.up, VanePaint);
      vane(floor, -marks.DoorZone, marks.DoorZone, unit.lanes.zone, Tag);
      vane(floor, marks.LevelOff, marks.LevelReach, unit.lanes.down, VanePaint);
      still.put(Zinc, box(x - 0.05, floor + y - 0.26, z + 0.145, x - 0.045, floor + y + 0.26, z + 0.26));
      for (const s of [-0.2, 0.2]) still.put(Zinc, box(x - 0.05, floor + y + s - 0.015, z + 0.05, x - 0.045, floor + y + s + 0.015, z + 0.16));
    }
  }

  // ---- The switches the car's cam works. ----

  // Each has a roller on a lever this long. How far that leans from upright with
  // its spring holding it out, and with the cam pushing it in, and halfway
  // between, where its contacts change; how long the slope at either end of the
  // cam is; and the least there is room for from one switch to the next.
  static Switch = (() => {
    const Lever = 0.055, Free = 0.96, Pushed = 0.44, Slope = 0.06, out = Lever * (Math.sin(Free) - Math.sin(Pushed));
    return { Roller: 0.0095, Lever, Free, Pushed, Made: Math.asin((Math.sin(Free) + Math.sin(Pushed)) / 2), Slope, Steep: out / Slope, Room: 0.088 };
  })();

  // All of them stand in one line beside the car's rail, before it, where the landings
  // are, a tree of them to a landing, on a channel that the rail holds: whichever the
  // building has at the landings, and at the top and bottom ones the slowdown switches,
  // the limits and the finals. Their levers swing toward the rail, and one long cam on the
  // car, its flat side to them, pushes in the roller of each as it comes to it.
  buildTree() {
    const { box, disc, plate, tube, Shape } = Shapes, { GrayPaint, Zinc, Rubber, Tag } = Hoistway.Paint, { Roller, Lever, Pushed, Made, Slope, Steep } = Hoistway.Switch;
    const { car, floors, cam: { foot, top, aside } } = this, still = new Part(this.root), x = this.rails[0], z = this.middle[1], lane = (this.lane = x + 0.013), face = (this.face = z - aside);
    // Laid out as it is looked at from the car, but the other way about: how far toward the
    // rail from the cam's face, how high, and how far toward the car from the line that
    // the rollers are in.
    const set = (shape, out = lane, along = face) => {
      shape.map(([u, y, w]) => [out + w, y, along + u], ([u, y, w]) => [w, y, u]);
      for (let i = 0; i < shape.faces.length; i += 3) [shape.faces[i + 1], shape.faces[i + 2]] = [shape.faces[i + 2], shape.faces[i + 1]];
      return shape;
    };
    // The cam, its ends sloped back so that they ease the rollers in, and its arms
    // from the car's upright, none of them across the tape's head.
    const half = Slope / 2, tip = half + 0.015, away = Steep * (half + tip), thick = 0.004;
    car.put(Zinc, set(plate([[0, foot + half], [0, top - half], [away, top + tip], [away + thick, top + tip - 0.0015], [thick, top - half - 0.0015], [thick, foot + half + 0.0015], [away + thick, foot - tip + 0.0015], [away, foot - tip]], -0.022, 0.022, { bevel: 0.0004, crease: 0.1 })));
    for (const y of [foot + 0.15, ...(top - foot > 1.6 ? [1.35] : []), Math.min(top - 0.13, this.headAt - 0.25)]) {
      car.put(GrayPaint, box(x + 0.113, y, z - 0.104, x + 0.137, y + 0.035, z - 0.1, 0.0008), box(x + 0.113, y, face + thick, x + 0.118, y + 0.035, z - 0.104, 0.0008), box(lane - 0.016, y, face + thick, x + 0.113, y + 0.035, face + thick + 0.005, 0.0008));
      car.put(Zinc, disc(0.008, z - 0.11, z - 0.104, { segments: 6 }).move(x + 0.128, y + 0.0175), disc(0.006, face + thick + 0.005, face + thick + 0.01, { segments: 6 }).move(lane, y + 0.0175));
    }

    // A switch as it hangs from its shaft: its body, with a cover toward the car and
    // its wires out at the back; and its lever and roller, standing up. Drawn
    // once, for all of them.
    const shaft = -Roller - Lever * Math.sin(Pushed), body = () => set(new Shape().add(box(-0.058, -0.062, -0.046, -0.019, 0.018, -0.014, 0.0025), tube([[-0.04, -0.022, -0.044], [-0.04, -0.022, -0.056], [-0.04, -0.036, -0.063]], 0.0042, 8)));
    const cover = () => set(box(-0.055, -0.058, -0.0142, -0.022, -0.018, -0.0125, 0.0006)), lens = () => set(box(-0.045, -0.046, -0.0127, -0.032, -0.033, -0.0108, 0.0004));
    const lever = set(new Shape().add(plate([[-0.007, -0.007], [0.007, -0.007], [0.0045, Lever + 0.005], [-0.0045, Lever + 0.005]], -0.0095, -0.0065, { bevel: 0.0005 }), disc(0.003, -0.0065, 0.008, { segments: 10 }).move(0, Lever), disc(0.0085, -0.0142, -0.0105, { segments: 20 }), disc(0.004, -0.0105, -0.003, { segments: 12 })), lane, 0);
    const roller = set(disc(Roller, -0.0055, 0.0065, { bevel: 0.001 }).move(0, Lever), lane, 0), moved = new Map([[GrayPaint, body()], [Tag, cover()]]);
    this.pivot = face + shaft;
    this.rollers = this.rollerSwitches().map((s) => {
      const r = { ...s, arm: new Part(this.root), at: [lane - 0.011, 0, face - 0.038] }, lamp = this.lamp(s.name, Hoistway.ButtonOff);
      r.arm.shapes.set(Zinc, lever);
      r.arm.shapes.set(Rubber, roller);
      if (s.moves) {
        r.seat = new Part(this.root);
        r.seat.shapes = new Map(moved);
        r.seat.put(lamp, lens());
      }
      this.stand(r, s.high);
      if (!s.moves) for (const [paint, shape] of [[GrayPaint, body()], [Tag, cover()], [lamp, lens()]]) still.put(paint, shape.move(0, r.pivot[1]));
      return r;
    });

    // The channels, as long as there may be switches on them, each on straps bolted across
    // the front of the rail's flange, clear of the rail's own brackets, and with the wires
    // down the back of it.
    floors.forEach((floor, k) => {
      const at = this.rollers.filter((r) => r.floor === k).flatMap((r) => (r.moves ? [r.high, ...r.moves] : [r.high])).map((high) => high - Lever * Math.cos(Made));
      if (!at.length) return;
      const y0 = Math.min(...at) - 0.11, y1 = Math.max(...at) + 0.05;
      still.put(GrayPaint, set(box(-0.082, y0, -0.052, -0.0795, y1, -0.01, 0.0004)), ...[-0.052, -0.0125].map((w) => set(box(-0.0795, y0, w, -0.058, y1, w + 0.0025, 0.0004))));
      const ends = [[y0 + 0.015, 1], ...(y1 - y0 > 1.2 ? [[(y0 + y1) / 2, 1]] : []), [y1 - 0.06, -1]].map(([y, way]) => this.clearOfBrackets(y, 0.04, way));
      for (const y of ends) {
        still.put(Zinc, box(x - 0.043, y, face - 0.084, x - 0.039, y + 0.04, z - 0.012, 0.0006), box(x - 0.059, y, z - 0.062, x - 0.055, y + 0.04, z - 0.02, 0.0006), box(x - 0.059, y, z - 0.062, x - 0.039, y + 0.04, z - 0.057, 0.0006));
        still.put(Zinc, disc(0.007, x - 0.039, x - 0.033, { segments: 6 }).alongX().move(0, y + 0.02, z - 0.036), disc(0.005, x - 0.0365, x - 0.0325, { segments: 6 }).alongX().move(0, y + 0.02, face - 0.069));
      }
      const wx = lane - 0.066, wz = face - 0.04, low = this.clearOfBrackets(y0 - 0.03, 0.01, 1);
      still.put(GrayPaint, Hoistway.pipe([[wx, Math.max(...at) - 0.03, wz], [wx, low, wz], ...this.wiring([wx, low, wz])], 0.0055, 0.03));
    });
  }
  // The nearest height, up or down from there, that something so tall has clear of
  // the brackets that hold the rail.
  clearOfBrackets(y, tall, way) {
    const from = this.pit + 0.5, over = y - (from + 1.45 * Math.round((y - from) / 1.45));
    return over > -tall - 0.01 && over < 0.1 ? y - over + (way > 0 ? 0.105 : -tall - 0.015) : y;
  }
  // Where their wires go from the foot of a tree: to the wall beside it.
  wiring([, y, z]) { return [[this.left, y, z]]; }

  // Put where its roller is so high up when it is halfway in.
  stand(r, high) {
    const { Lever, Made } = Hoistway.Switch;
    r.high = high;
    r.pivot = [this.pivot, high - Lever * Math.cos(Made)];
    r.at[1] = r.pivot[1] - 0.025;
    if (r.seat) r.seat.at(0, r.pivot[1]);
  }
  // How far over a roller's lever leans with the car this high: as far as its
  // spring holds it out, or as the cam lets it.
  lean({ pivot: [z, y] }, h) {
    const { Roller, Lever, Free, Made, Slope, Steep } = Hoistway.Switch, { face, cam: { foot, top } } = this;
    let lean = Made;
    // Leaning, its roller is lower down too, and meets the slope elsewhere.
    for (let k = 0; k < 8; ++k) {
      const roller = y + Lever * Math.cos(lean) - h, past = Math.max(foot - roller, roller - top) + Slope / 2;
      lean = past >= Slope ? Free : Math.min(Free, Math.asin((face + Steep * Math.max(0, past) - Roller - z) / Lever));
    }
    return lean;
  }
  // Those that slow the car or stop it are made until the cam opens them, and show
  // red then. Those at the landings are made while it is on them.
  poseTree({ seen, h }) {
    for (const r of this.rollers) {
      const made = !!this.madeIn(seen, r.name), lamp = this.lamps[r.name];
      const a = this.lean(r, h), c = Math.cos(a), s = Math.sin(a);
      r.arm.local = [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, r.pivot[1], r.pivot[0], 1];
      Hoistway.light(lamp, made || r.opens, made ? [0.1, 0.8, 0.25] : [0.9, 0.08, 0.05]);
      lamp.glow *= 0.85;
    }
  }

  // ---- Everything where the elevator has it. ----

  // Whether a ball of this size, there, would show in the view from here.
  static inView({ eye, target, distance, aspect }, middle, radius) {
    const wide = Math.atan(Math.tan(Renderer.FieldOfView / 2) * Math.hypot(1, aspect)), way = target.map((t, i) => (t - eye[i]) / distance), to = middle.map((v, i) => v - eye[i]);
    const along = to.reduce((sum, v, i) => sum + v * way[i], 0), aside = Math.sqrt(Math.max(0, to.reduce((sum, v) => sum + v * v, 0) - along * along));
    return aside * Math.cos(wide) - along * Math.sin(wide) < radius;
  }

  // The doors at landings out of view are left out, to spare the graphics
  // card.
  pose(lift, { eye, walls = true, cab: wanted = true, camera = null, ...shown }) {
    const { controller, contacts: c, settings: s, h } = lift, cab = wanted && !(camera && shown.phantom === false && this.pastCab(lift, camera));
    this.scenes.forEach((scene, floor) => {
      scene.root.visible = !camera || Hoistway.inView(camera, [0.2, this.floors[floor] + 1.35, -0.2], 2.7);
      if (!scene.root.visible) return;
      scene.pose(lift.doorsAt(floor), { walls, cab, eye, ...shown });
      scene.car.visible = floor === lift.near;
      if (floor !== lift.near) scene.hand.visible = scene.gauge.visible = scene.reach.visible = scene.pushArrow.visible = false;
      for (const { name, lamp } of scene.calls) Fixtures.light(lamp, lift.lit(name));
    });
    this.front.visible = walls;
    this.piers[0].visible = walls;
    this.piers[1].visible = walls && eye[0] < this.right + 0.2;
    this.pitRight.visible = eye[0] < this.right + 0.1;
    this.car.at(0, h);
    this.people.pose(lift, camera ? (middle, radius) => Hoistway.inView(camera, middle, radius) : undefined);
    this.panel.visible = this.riding.part.visible = cab;
    // Seen from low behind the car, it would hide the door operator.
    const over = Math.atan2(eye[1] - h - 2.7, Math.hypot(eye[0] - this.middle[0], eye[2] - this.middle[1])) > 0.3 || eye[2] < this.middle[1];
    this.crosshead.visible = over;
    this.crossheadClear.visible = !over;
    for (const g of this.guides) g.part.at(...g.at, (g.way * h) / g.r);

    const k = this.cable, under = h - 0.25, loop = (k.from + under - k.length) / 2;
    const run = (part, x, from, to) => part.stretch([x, to, k.z], [x, from]);
    run(this.cableFar, k.x - k.bend, k.from, loop);
    run(this.cableNear, k.x + k.bend, under, loop);
    this.cableBend.at(k.x, loop, k.z);

    // The switches and lamps.
    const lit = (name, on, glow = 0.9) => { this.lamps[name].glow = on ? glow : 0; };
    const i = lift.seen;
    this.poseTree(lift);
    if (this.taped) {
      this.taped.pose(lift);
      // What can't be shown see-through would hide the sensors.
      this.taped.cover.visible = shown.phantom !== false;
    }
    else if (this.unit) { lit('vane-up', i.below); lit('vane-down', i.above); lit('vane-zone', i.doorZone); if (this.lamps['vane-low']) { lit('vane-low', i.low); lit('vane-high', i.high); } }
    const supply = controller.live;
    // See-through, its plate is solid all the same to whoever stands before it.
    this.fixtures.pose(lift, supply, !!shown.phantom && !(camera && camera.distance < 6 && this.atPanel(lift, camera)));
    Fixtures.show(this.main.sign, lift, supply);
    Fixtures.light(this.main.hat, c.FS, Fixtures.Fire);
    this.main.key.turn({ reset: 55, off: 0, on: -50 }[s.fire]);
    for (const way of ['up', 'down']) Hoistway.light(this.lamps[`top-${way}`], c.IN && lift.lit(way));
    this.selector.at(this.inspectAt[0] + 0.055, this.inspectAt[1] + 0.03, 0, c.IN ? 0.6 : -0.6);
    this.topStop.at(0, 0, this.topStopZ - (s.topStop ? 0.009 : 0));
    this.pitButton.at(this.pitStopAt[0] - (s.pitStop ? 0.009 : 0), this.pitStopAt[1], this.pitStopAt[2]);
    // Which way passengers are told it will go, at the landing it is coming to
    // or stands at, by what the elevator goes by.
    const stops = c.ST || !c.RN;
    this.lanterns.forEach(({ up, down }, floor) => {
      const here = stops && lift.indicated(floor);
      Fixtures.light(up, here && c.HU, Fixtures.Up, Fixtures.White);
      Fixtures.light(down, here && c.HD, Fixtures.Down, Fixtures.White);
    });
    const { up, down } = lift.riding;
    Fixtures.light(this.riding.up, up, Fixtures.Up, Fixtures.White);
    Fixtures.light(this.riding.down, down, Fixtures.Down, Fixtures.White);
    this.poseWorks(lift, { eye, walls });
    this.room.pose(lift, eye, { walls, camera });
  }

  // ---- Names. ----

  // Those of the switches by the car's rail, for whichever are near what is
  // looked at.
  switchLabels(lift, at) {
    const { h, seen } = lift, out = [], u = this.unit, { cam: { top }, face, lane } = this;
    for (const r of this.rollers) if (Math.abs(r.high - at[1]) < 1.6) { const made = this.madeIn(seen, r.name); out.push({ text: `${r.title}: ${made ? 'made' : 'open'}`, at: r.at, tone: made ? 'made' : r.opens ? 'open' : undefined }); }
    if (Math.abs(h + top - 0.2 - at[1]) < 1.6) out.push({ text: 'cam that works the roller switches', at: [lane + 0.022, h + top - 0.2, face] });
    if (this.taped) return [...out, ...this.taped.labels(lift, at)];
    if (!u) return out;
    out.push({ text: 'leveling and door zone switches', at: [u.x, h + u.y, u.lanes.zone] });
    for (const floor of this.floors) if (Math.abs(floor + u.y - at[1]) < 1.3) out.push(...this.levelLabels(floor));
    return out;
  }
  levelLabels(floor) {
    const u = this.unit;
    return [{ text: 'level-up vane', at: [this.rails[0] - 0.02, floor + u.y - 0.15, u.lanes.up] }, { text: 'door zone vane', at: [this.rails[0] - 0.02, floor + u.y + 0.03, u.lanes.zone] }, { text: 'level-down vane', at: [this.rails[0] - 0.02, floor + u.y + 0.15, u.lanes.down] }];
  }
  // Whether the car's operating panel is what is looked at, from inside.
  atPanel({ h }, { target: [x, y, z], eye }) {
    const { x: at, f } = this.fixtures;
    return eye[2] > f + 0.3 && Math.abs(x - at) < 0.35 && Math.abs(z - f) < 0.35 && y > h && y < h + Cab.Height;
  }
  // What is on it, down its left edge, each by its own height.
  panelLabels(lift) {
    const { settings: s, contacts: c } = lift, { where } = this.fixtures, name = (key, text, tone) => { const [x, y, z] = where[key]; return { text, at: [x, lift.h + y, z], tone }; };
    const pressed = ['doorOpen', 'doorClose'].map((b) => (lift.lit(b) ? 'made' : undefined));
    return [
      name('indicator', 'position indicator'), name('emergency', s.power ? 'emergency light' : 'emergency light: on, the power is off', s.power ? undefined : 'open'),
      name('hat', c.FS ? 'fire service lamp: lit' : 'fire service lamp', c.FS ? 'open' : undefined),
      ...(c.FS || s.fire2 !== 'off' ? [name('fire2', `phase II key switch: ${s.fire2}`, s.fire2 === 'off' ? undefined : 'made'), name('cancel', 'call cancel button')] : [name('firefighters', 'firefighters’ cabinet')]),
      name('independent', `independent service key switch: ${s.mode === 'independent' ? 'on' : 'off'}`, s.mode === 'independent' ? 'made' : undefined),
      name('access', `hoistway access key switch: ${s.mode.startsWith('access') ? 'on' : 'off'}`, s.mode.startsWith('access') ? 'made' : undefined),
      name(`car${this.floors.length}`, 'floor buttons'), name('doorOpen', 'door open button', pressed[0]), name('doorClose', 'door close button', pressed[1]),
      name('stop', `stop key switch: ${s.carStop ? 'stop' : 'run'}`, s.carStop ? 'open' : undefined), name('phone', 'emergency telephone'), name('speaker', 'its speaker'),
    ];
  }
  topLabels(lift) {
    const h = lift.h, [ix, iy, iz] = this.inspectAt, [mx, mz] = this.middle;
    return [
      { text: 'inspection station', at: [ix + 0.1, h + iy + 0.07, iz] },
      { text: lift.settings.topStop ? 'car top stop switch: pushed' : 'car top stop switch', at: [ix + 0.055, h + iy - 0.045, iz + 0.01], tone: lift.settings.topStop ? 'open' : undefined },
      { text: lift.contacts.IN ? 'switch: inspection' : 'switch: normal', at: [ix + 0.055, h + iy + 0.03, iz + 0.01] },
      { text: 'crosshead', at: [mx, h + Cab.Height + 0.32, mz + 0.1] },
      { text: 'roller guide', at: [this.rails[1], h + Cab.Height + 0.45, mz] },
      { text: 'roller guide', at: [this.rails[0], h + Cab.Height + 0.45, mz] },
      { text: 'door operator', at: [0.2, h + Cab.Height + 0.25, 0.25] },
    ];
  }

  // What a switch is called, and whether it is made.
  madeIn(i, name) { return i[name]; }

  // The names for whatever is being looked at: the whole from afar, and nearer,
  // the room, the pit, the car or a landing.
  labelsFor(lift, camera, show) {
    const { target, distance, eye } = camera, [x, h, z] = target;
    if (distance > this.afar) return this.labels(lift);
    const own = this.ownLabels(lift, target, distance, eye);
    if (own) return own;
    if (x < this.rails[0] + 0.3 && distance < 6) return this.switchLabels(lift, target);
    if (distance < 4 && show.cab && this.atPanel(lift, camera)) return this.panelLabels(lift);
    // On the car, the floor it goes by itself; else whichever is looked at.
    const onCar = h > lift.h - 0.3 && h < lift.h + Cab.Height + 0.6;
    const floor = onCar ? lift.near : this.floors.reduce((best, y, k) => (Math.abs(h - y - 1.2) < Math.abs(h - this.floors[best] - 1.2) ? k : best), 0), low = this.floors[floor];
    if (z > 0.55 && h - lift.h > Cab.Height - 0.1 && distance < 6) return this.topLabels(lift);
    if (floor !== lift.near) return [];
    const landing = eye[2] < -0.3;
    return this.scenes[floor].labels(lift.doorsAt(floor), { close: distance < 1.6, landing, above: camera.now.rise > 0.7, aside: eye[0], walls: show.walls, cab: show.cab, hidden: !show.phantom && eye[2] > Scene.CarDoorFace })
      .filter(({ text }) => text !== 'car operating panel').map((l) => (l.text === 'hall lantern' ? { ...l, at: [this.scenes[floor].callAt, Hoistway.LanternAt, l.at[2]] } : l))
      .concat(show.cab && (!landing || lift.doorway) ? [{ text: 'riding lantern', at: this.riding.at[landing ? 1 : 0] }] : []).map((l) => ({ ...l, at: [l.at[0], l.at[1] + low, l.at[2]] }));
  }

  // The places to look from that any building has: a point, how much is to be
  // seen to either side of it and up and down, the way to look, and whether it
  // rides with the car.
  commonPlaces(lift) {
    const [mx, mz] = this.middle, { h } = lift, near = this.floors[lift.near], handing = this.kind.side ? 0.25 : 0;
    return {
      car: { at: [mx, h + 1.25, 0.5], wide: 1.5, high: 1.75, turn: 0.42, rise: 0.12, rides: true },
      panel: { at: [this.fixtures.x, h + 1.23, this.fixtures.f], wide: 0.42, high: 0.8, turn: 0.06, rise: 0.03, rides: true },
      doors: { at: [handing, h + Entrance.Height + 0.02, 0.1], wide: 0.95, high: 0.6, turn: 0.28, rise: 0.1, rides: true },
      top: { at: [mx, h + Cab.Height + 0.25, mz], wide: 1.35, high: 0.75, turn: 0.55, rise: 0.5, rides: true },
      switches: this.switchPlace(lift),
      landing: { at: [0, near + 1.25, -0.2], wide: 1.4, high: 1.5, turn: Math.PI + 0.35, rise: 0.08 },
      pit: { at: [mx, -0.72, mz], wide: 1.25, high: 0.62, turn: 0.4, rise: 0.22 },
    };
  }

  // The leveling switches or the tape's head; at a landing with roller switches
  // those as well; or those alone, if they are far from it. All from the car, which the
  // roller switches and the tape face.
  switchPlace({ h, near }) {
    const mz = this.middle[1], x = this.rails[0] + 0.03, { taped, unit, floors, cam } = this, by = this.rollers.filter((r) => r.floor === near && Math.abs(h - floors[near]) < 0.6).map((r) => r.high - h);
    const from = taped ? taped.up : unit ? unit.y : (cam.foot + cam.top) / 2, around = taped ? 0.26 : unit ? 0.4 : 0.7;
    // A head that is low is looked at past the crosshead.
    const side = taped && taped.up < Cab.Height + 0.4 && 1.75;
    if (!by.length) return { at: taped ? [x, h + from, taped.z] : [x, h + from - 0.05, mz], wide: taped ? 0.2 : 0.42, high: around, turn: taped ? side || 1.2 : 1.05, rise: 0.06, rides: true };
    const both = (unit || taped) && from - Math.min(...by) < 1.7, low = Math.min(...by, both ? from - 0.2 : Infinity) - 0.12, high = Math.max(...by, both ? from + 0.2 : -Infinity) + 0.1;
    return { at: [x, h + (low + high) / 2, mz - (unit ? 0.1 : 0.24)], wide: 0.46, high: (high - low) / 2, turn: unit ? 1.05 : side || 1.25, rise: 0.06, rides: true };
  }
  // Whether they are looked at from the car or from beyond it, close enough to see them:
  // the cab is left out of the way then, if it isn't see-through.
  pastCab({ h }, { target: [x, y], eye, distance }) {
    return distance < 6 && x < this.rails[0] + 0.3 && eye[0] > this.cab.x0 && Math.min(y, eye[1]) < h + Cab.Height + 0.1 && Math.max(y, eye[1]) > h;
  }

  static Paint = {
    ...Look.Paint,
    Hatch: { ...Look.Paint.DoorPaint, phantom: true },
    HatchSteel: { ...Look.Paint.Stainless, phantom: true },
    HatchEdge: { ...Look.Paint.Rubber, phantom: true },
    Concrete: { color: [0.2, 0.196, 0.186], rough: 0.95, pattern: 4 },
    Earth: { color: [0.062, 0.04, 0.024], rough: 1, pattern: 4 },
    RailSteel: { color: [0.42, 0.42, 0.43], metal: 1, rough: 0.38 },
    Sling: { color: [0.32, 0.075, 0.045], rough: 0.5, pattern: 4 },
    SlingClear: { color: [0.32, 0.075, 0.045], rough: 0.5, phantom: true },
    OilClear: { color: [0.75, 0.36, 0.04], rough: 0.3, phantom: true },
    Chrome: { color: [0.8, 0.81, 0.83], metal: 1, rough: 0.14 },
    Barrel: { color: [0.24, 0.25, 0.27], rough: 0.5, phantom: true },
    Casing: { color: [0.45, 0.46, 0.44], rough: 0.6, phantom: true },
    PipePaint: { color: [0.13, 0.135, 0.145], rough: 0.4, pattern: 4 },
    Oil: { color: [0.33, 0.145, 0.014], rough: 0.08, metal: 0.1 },
    UnitBlue: { color: [0.022, 0.075, 0.165], rough: 0.42, pattern: 4 },
    TankPaint: { color: [0.22, 0.226, 0.23], rough: 0.48, pattern: 4 },
    TankFront: { color: [0.22, 0.226, 0.23], rough: 0.48, phantom: true },
    ValveCast: { color: [0.5, 0.51, 0.52], metal: 0.9, rough: 0.42 },
    CabinetGray: { color: [0.3, 0.315, 0.325], rough: 0.5, pattern: 4 },
    PanelWhite: { color: [0.44, 0.445, 0.43], rough: 0.55 },
    CarrierIvory: { color: [0.62, 0.52, 0.3], rough: 0.45 },
    Phenolic: { color: [0.028, 0.026, 0.026], rough: 0.4 },
    CoilWrap: { color: [0.42, 0.07, 0.035], rough: 0.45 },
    Silver: { color: [0.85, 0.85, 0.84], metal: 1, rough: 0.22 },
    RoomWall: { color: [0.25, 0.258, 0.245], rough: 0.92, pattern: 3 },
    // The traction machine and what hangs from it.
    Rope: { color: [0.23, 0.21, 0.185], metal: 0.7, rough: 0.5 },
    Weight: { color: [0.085, 0.086, 0.09], rough: 0.65, pattern: 4 },
    CounterFrame: { color: [0.04, 0.085, 0.16], rough: 0.5, pattern: 4 },
    SafetyPaint: { color: [0.5, 0.3, 0.02], rough: 0.45, phantom: true },
    MachinePaint: { color: [0.05, 0.115, 0.095], rough: 0.4, pattern: 4 },
    CaseClear: { color: [0.05, 0.115, 0.095], rough: 0.4, phantom: true },
    // The two-speed motor's machine, and its controller.
    MachineGray: { color: [0.215, 0.23, 0.235], rough: 0.42, pattern: 4 },
    GrayClear: { color: [0.215, 0.23, 0.235], rough: 0.42, phantom: true },
    GovernorGreen: { color: [0.018, 0.075, 0.04], rough: 0.4, pattern: 4 },
    NamePlate: { color: [0.62, 0.63, 0.62], rough: 0.35, metal: 0.2 },
    PanelBlack: { color: [0.022, 0.023, 0.025], rough: 0.5 },
    CabinetClear: { color: [0.3, 0.315, 0.325], rough: 0.5, phantom: true },
    SetPaint: { color: [0.17, 0.18, 0.19], rough: 0.42, pattern: 4 },
    SlowPaint: { color: [0.42, 0.13, 0.02], rough: 0.5, pattern: 4 },
    Bronze: { color: [0.78, 0.47, 0.18], metal: 1, rough: 0.3 },
    // The computer's boards and displays, the drive, and the tape.
    Board: { color: [0.012, 0.085, 0.045], rough: 0.38 },
    DisplayInk: { color: [0.012, 0.02, 0.008], rough: 0.7 },
    GearlessBlue: { color: [0.018, 0.06, 0.15], rough: 0.4, pattern: 4 },
    SafetyYellow: { color: [0.75, 0.5, 0.01], rough: 0.5 },
    LampOff: { color: [0.13, 0.13, 0.12], rough: 0.3 },
    LampGreen: { color: [0.12, 1, 0.25], rough: 0.3, glow: 1 },
    LampAmber: { color: [1, 0.42, 0.05], rough: 0.3, glow: 1 },
    LampRed: { color: [1, 0.07, 0.03], rough: 0.3, glow: 1 },
    DriveCover: { color: [0.46, 0.475, 0.48], rough: 0.45, pattern: 4 },
    TapeSteel: { color: [0.52, 0.53, 0.55], metal: 1, rough: 0.3 },
    Hole: { color: [0.004, 0.004, 0.005], rough: 1 },
    ZoneMagnet: { color: [0.75, 0.5, 0.02], rough: 0.5 },
    SlowMagnet: { color: [0.55, 0.12, 0.02], rough: 0.5 },
    PresetMagnet: { color: [0.03, 0.2, 0.55], rough: 0.5 },
    HeadClear: { color: [0.5, 0.55, 0.6], rough: 0.2, phantom: true },
    Lining: { color: [0.2, 0.13, 0.08], rough: 0.85 },
  };
}
