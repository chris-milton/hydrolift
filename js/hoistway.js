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
  // the car and how far behind the rail it goes by. One whose controller is a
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
      scene.root.at(0, y);
      this.root.children.push(scene.root);
      // The hall buttons' rings light with them. Where there are two, the
      // scene's own is the upper one.
      scene.calls = this.hallCalls(floor).map((name, k) => {
        const at = 1.05 - 0.068 * k, lamp = k ? Look.lamp(Hoistway.ButtonOff) : scene.lamps.call;
        if (k) scene.walls.put(lamp, Shapes.discAt(scene.callAt, at, 0.017, -0.273, -0.268));
        scene.walls.put(lamp, Shapes.discAt(scene.callAt, at, 0.026, -0.272, -0.268, { bore: 0.0195 }));
        return { name, lamp };
      });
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
  // A button's cap and the ring round it: dull until it lights.
  static ButtonOff = [0.11, 0.108, 0.1];
  static ButtonLit = [1, 0.36, 0.04];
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
      still.put(RailSteel, b(foot, foot + 0.012 * way, Pit, zr - 0.055, Top - 0.05, zr + 0.055), b(foot, x, Pit, zr - 0.008, Top - 0.05, zr + 0.008));
      for (let y = Pit + 0.5; y < Top; y += 1.45) {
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

  // What holds a rail off its wall.
  bracket(still, k, wall, foot, y) {
    const zr = this.middle[1], x0 = Math.min(wall, foot), x1 = Math.max(wall, foot);
    still.put(Hoistway.Paint.GrayPaint, ...[-0.09, 0.08].map((dz) => Shapes.box(x0, y, zr + dz, x1, y + 0.09, zr + dz + 0.01, 0.001)));
  }

  // In place of each landing's lantern, one for either way it can go on from
  // there.
  buildLanterns() {
    const { plate } = Shapes, y = Entrance.Height + 0.235, last = this.floors.length - 1;
    this.lanterns = this.scenes.map((scene, floor) => {
      scene.walls.shapes.delete(scene.lamps.lantern);
      const up = Look.lamp(Hoistway.ButtonOff), down = Look.lamp(Hoistway.ButtonOff), aside = floor > 0 && floor < last ? 0.065 : 0;
      const arrow = (x, way) => plate([[-0.036, -0.026 * way], [0.036, -0.026 * way], [0, 0.034 * way]], -0.277, -0.27, { bevel: 0.001 }).move(x, y);
      if (floor < last) scene.walls.put(up, arrow(-aside, 1));
      if (floor > 0) scene.walls.put(down, arrow(aside, -1));
      return { up, down };
    });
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

  // Our own car operating panel over the doors' own: a floor lamp, the floors,
  // the doors' buttons, the stop switch, and the fire service key.
  buildPanel() {
    const { box, plate, rect } = Shapes, { GrayPaint, Bright, Stainless, DialInk, StopRed, Tag, Insulator } = Hoistway.Paint, { car, cab, rails, floors } = this;
    const px = Entrance.Half + 0.2, f = cab.z1 + 0.009, panel = (this.panel = new Part(car));
    // The floors' buttons one over the other, or where there are more than
    // three, two and two. Past three rows of them the lamp goes up, and the
    // panel with it.
    const across = floors.length < 4 ? 1 : 2, taller = 0.07 * Math.max(0, Math.ceil(floors.length / across) - 3), sy = 1.383 + taller;
    panel.airy = true;
    panel.put(Stainless, box(px - 0.102, 0.62, cab.z1, px + 0.102, 1.5 + taller, f, 0.0014));
    panel.put(DialInk, box(px - 0.058, sy - 0.048, f - 0.0004, px + 0.058, sy + 0.047, f + 0.001, 0.0004));
    const digit = (outline) => plate(outline, f + 0.0008, f + 0.0018, { bevel: 0.0001 }).move(px + 0.02, sy);
    const amber = [1, 0.35, 0.06];
    const sign = (name, ...shapes) => { this.signs[name] = new Part(panel).put(this.lamp(name, amber), ...shapes); };
    this.signs = {};
    sign('floor1', digit([[-0.004, -0.028], [0.005, -0.028], [0.005, 0.028], [-0.001, 0.028], [-0.013, 0.016], [-0.009, 0.011], [-0.004, 0.0165]]));
    const s = (p, q) => plate([[Math.min(p[0], q[0]) - 0.0042, Math.min(p[1], q[1]) - 0.0042], [Math.max(p[0], q[0]) + 0.0042, Math.min(p[1], q[1]) - 0.0042], [Math.max(p[0], q[0]) + 0.0042, Math.max(p[1], q[1]) + 0.0042], [Math.min(p[0], q[0]) - 0.0042, Math.max(p[1], q[1]) + 0.0042]], f + 0.0008, f + 0.0018, { bevel: 0.0001 }).move(px + 0.02, sy);
    // The seven strokes a figure is made of, and the ones each needs.
    const strokes = { a: [[-0.012, 0.024], [0.012, 0.024]], b: [[0.012, 0.024], [0.012, 0]], c: [[0.012, 0], [0.012, -0.024]], d: [[-0.012, -0.024], [0.012, -0.024]], e: [[-0.012, 0], [-0.012, -0.024]], f: [[-0.012, 0.024], [-0.012, 0]], g: [[-0.012, 0], [0.012, 0]] };
    ['abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg'].slice(0, floors.length - 1).forEach((figure, k) => sign(`floor${k + 2}`, ...[...figure].map((name) => s(...strokes[name]))));
    for (const [name, way] of [['up', 1], ['down', -1]]) sign(name, plate(way > 0 ? [[-0.014, -0.009], [0.014, -0.009], [0, 0.014]] : [[-0.014, 0.009], [0, -0.014], [0.014, 0.009]], f + 0.0008, f + 0.0018, { bevel: 0.0001 }).move(px - 0.028, sy + 0.021 * way));
    const button = (x, y, name) => {
      panel.put(Bright, Shapes.discAt(x, y, 0.019, f - 0.0005, f + 0.003, { bore: 0.0158 }));
      panel.put(this.lamp(name, Hoistway.ButtonOff), Shapes.discAt(x, y, 0.0155, f - 0.0005, f + 0.0042, { bevel: 0.001 }), Shapes.discAt(x, y, 0.024, f - 0.0005, f + 0.002, { bore: 0.0193 }));
    };
    floors.forEach((_, k) => (across < 2 ? button(px, 1.165 + 0.07 * k, `car${k + 1}`) : button(px + (k % 2 ? 0.036 : -0.036), 1.165 + 0.07 * (k >> 1), `car${k + 1}`)));
    button(px - 0.036, 1.07, 'doorOpen');
    button(px + 0.036, 1.07, 'doorClose');
    // The fire service key, its hat lamp, and the stop switch.
    panel.put(StopRed, box(px - 0.075, 0.845, f - 0.0004, px + 0.075, 0.985, f + 0.0008, 0.0004));
    panel.put(this.lamp('hat', [1, 0.12, 0.05]), plate([[-0.022, -0.008], [0.022, -0.008], [0.016, 0], [0.012, 0.013], [-0.012, 0.013], [-0.016, 0]], f + 0.0008, f + 0.0026, { bevel: 0.0004 }).move(px + 0.035, 0.915));
    panel.put(Bright, Shapes.discAt(px - 0.035, 0.915, 0.017, f, f + 0.004, { bevel: 0.0015 }));
    this.fireKey = new Part(panel).at(px - 0.035, 0.915);
    this.fireKey.put(DialInk, box(-0.002, -0.011, f + 0.0035, 0.002, 0.011, f + 0.0045, 0.0002));
    this.fireKey.put(Bright, box(-0.0014, -0.009, f + 0.004, 0.0014, 0.009, f + 0.03, 0.0005), box(-0.0016, -0.013, f + 0.022, 0.0016, 0.013, f + 0.046, 0.002));
    this.stopKnob = new Part(panel);
    this.stopKnob.put(StopRed, Shapes.discAt(px, 0.76, 0.02, 0, 0.016, { bevel: 0.003 }));
    this.stopZ = f;
    panel.put(Tag, Shapes.discAt(px, 0.76, 0.03, f - 0.0004, f + 0.0012, { bore: 0.0205 }));
    for (let k = 0; k < 5; ++k) panel.put(DialInk, box(px - 0.045, 0.65 + 0.012 * k, f - 0.0004, px + 0.045, 0.655 + 0.012 * k, f + 0.0004, 0.0001));
    this.panelAt = [px, 1.1, f];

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
    // On the car, by its top: three switches, each passing its own vanes, and two
    // more where a second pair of leveling vanes ends nearer the floor.
    const y = 2.0, unit = { x: x + 0.075, y, lanes: { up: z + 0.17, zone: z + 0.21, down: z + 0.25, ...(marks.BackOff ? { low: z + 0.13, high: z + 0.15 } : {}) } };
    this.unit = unit;
    this.car.put(GrayPaint, box(x + 0.07, y - 0.07, z + 0.1, x + 0.11, y + 0.07, z + 0.28, 0.003));
    const vane = (floor, from, to, lane, material) => still.put(material, box(x - 0.045, floor + y + from, lane - 0.012, x + 0.045, floor + y + to, lane - 0.0095, 0.0006));
    for (const [name, lane] of Object.entries(unit.lanes)) {
      this.car.put(GrayPaint, box(x + 0.01, y - 0.018, lane - 0.018, x + 0.075, y + 0.018, lane - 0.014), box(x + 0.01, y - 0.018, lane - 0.0075, x + 0.075, y + 0.018, lane - 0.0035));
      this.car.put(this.lamp(`vane-${name}`, [1, 0.4, 0.1]), box(x + 0.108, y - 0.012, lane - 0.012, x + 0.114, y + 0.012, lane + 0.004, 0.001));
    }
    // Where the leveling vanes' inner ends can be moved, each is a plate that slides on
    // the vane, up to where that ends.
    const { LevelEnd = marks.LevelOff } = marks, slide = 0.07;
    if (marks.LevelEnd) this.levelEnds = [['up', -1], ['down', 1]].map(([name, way]) => new Part(this.root).put(VanePaint, ...this.floors.map((floor) => box(x - 0.045, floor + y + Math.min(0, way * slide), unit.lanes[name] - 0.0095, x + 0.045, floor + y + Math.max(0, way * slide), unit.lanes[name] - 0.007, 0.0006))));
    for (const floor of this.floors) {
      vane(floor, -marks.LevelReach, -LevelEnd, unit.lanes.up, VanePaint);
      vane(floor, -marks.DoorZone, marks.DoorZone, unit.lanes.zone, Tag);
      vane(floor, LevelEnd, marks.LevelReach, unit.lanes.down, VanePaint);
      if (marks.BackOff) { vane(floor, -marks.LevelReach, -marks.BackOff, unit.lanes.low, VanePaint); vane(floor, marks.BackOff, marks.LevelReach, unit.lanes.high, VanePaint); }
      still.put(Zinc, box(x - 0.05, floor + y - 0.26, z + (marks.BackOff ? 0.112 : 0.145), x - 0.045, floor + y + 0.26, z + 0.26));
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

  // All of them stand in one line beside the car's rail, a tree of them to a
  // landing, on a channel that the rail holds: whichever the building has at the
  // landings, and at the top and bottom ones the slowdown switches, the limits
  // and the finals. One long cam on the car pushes in the roller of each as it
  // comes to it.
  buildTree() {
    const { box, disc, plate, tube, Shape } = Shapes, { GrayPaint, Zinc, Rubber, Tag } = Hoistway.Paint, { Roller, Lever, Pushed, Made, Slope, Steep } = Hoistway.Switch;
    const { car, floors, cam: { foot, top, aside } } = this, still = new Part(this.root), x = this.rails[0], z = this.middle[1], lane = z + aside, face = x + 0.02;
    // The cam, its ends sloped back so that they ease the rollers in, and its arms
    // from the car's upright.
    const half = Slope / 2, tip = half + 0.015, away = Steep * (half + tip), thick = 0.004;
    car.put(Zinc, plate([[0, foot + half], [0, top - half], [away, top + tip], [away + thick, top + tip - 0.0015], [thick, top - half - 0.0015], [thick, foot + half + 0.0015], [away + thick, foot - tip + 0.0015], [away, foot - tip]].map(([u, y]) => [face + u, y]),
                         lane - 0.022, lane + 0.022, { bevel: 0.0004, crease: 0.1 }));
    for (const y of [foot + 0.15, ...(top - foot > 1.6 ? [1.35] : []), top - 0.13]) {
      car.put(GrayPaint, box(x + 0.113, y, z + 0.1, x + 0.137, y + 0.035, z + 0.104, 0.0008), box(x + 0.113, y, z + 0.104, x + 0.118, y + 0.035, lane + 0.018, 0.0008), box(face + thick, y, lane - 0.014, x + 0.113, y + 0.005, lane + 0.018, 0.0008));
      car.put(Zinc, disc(0.008, z + 0.104, z + 0.11, { segments: 6 }).move(x + 0.128, y + 0.0175));
    }

    // A switch as it hangs from its shaft: its body, with a cover toward us and
    // its wires out at the back; and its lever and roller, standing up. Drawn
    // once, for all of them.
    const pivot = (this.pivot = face - Roller - Lever * Math.sin(Pushed)), body = () => new Shape().add(box(x - 0.038, -0.062, lane - 0.046, x + 0.001, 0.018, lane - 0.014, 0.0025), tube([[x - 0.02, -0.022, lane - 0.044], [x - 0.02, -0.022, lane - 0.056], [x - 0.02, -0.036, lane - 0.063]], 0.0042, 8));
    const cover = () => box(x - 0.035, -0.058, lane - 0.0142, x - 0.002, -0.018, lane - 0.0125, 0.0006), lens = () => box(x - 0.025, -0.046, lane - 0.0127, x - 0.012, -0.033, lane - 0.0108, 0.0004);
    const lever = new Shape().add(plate([[-0.007, -0.007], [0.007, -0.007], [0.0045, Lever + 0.005], [-0.0045, Lever + 0.005]], lane - 0.0095, lane - 0.0065, { bevel: 0.0005 }), disc(0.003, lane - 0.0065, lane + 0.008, { segments: 10 }).move(0, Lever), disc(0.0085, lane - 0.0142, lane - 0.0105, { segments: 20 }), disc(0.004, lane - 0.0105, lane - 0.003, { segments: 12 }));
    const roller = disc(Roller, lane - 0.0055, lane + 0.0065, { bevel: 0.001 }).move(0, Lever), moved = new Map([[GrayPaint, body()], [Tag, cover()]]);
    this.lane = lane;
    this.face = face;
    this.rollers = this.rollerSwitches().map((s) => {
      const r = { ...s, arm: new Part(this.root), at: [x - 0.018, 0, lane - 0.012] }, lamp = this.lamp(s.name, Hoistway.ButtonOff);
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

    // The channels, as long as there may be switches on them, each held off the
    // rail's back by brackets that miss the rail's own, and with the wires down
    // the back of it.
    floors.forEach((floor, k) => {
      const at = this.rollers.filter((r) => r.floor === k).flatMap((r) => (r.moves ? [r.high, ...r.moves] : [r.high])).map((high) => high - Lever * Math.cos(Made));
      if (!at.length) return;
      const y0 = Math.min(...at) - 0.095, y1 = Math.max(...at) + 0.05;
      still.put(GrayPaint, box(x - 0.062, y0, lane - 0.052, x - 0.0595, y1, lane - 0.01, 0.0004), ...[-0.052, -0.0125].map((dz) => box(x - 0.0595, y0, lane + dz, x - 0.038, y1, lane + dz + 0.0025, 0.0004)));
      const ends = [[y0 + 0.02, 1], ...(y1 - y0 > 1.2 ? [[(y0 + y1) / 2, 1]] : []), [y1 - 0.06, -1]].map(([y, way]) => this.clearOfBrackets(y, 0.04, way));
      for (const y of ends) {
        still.put(Zinc, box(x - 0.0665, y, z + 0.02, x - 0.062, y + 0.04, lane - 0.008, 0.0006), box(x - 0.0665, y, z + 0.02, x - 0.055, y + 0.04, z + 0.052, 0.0006), box(x - 0.043, y, z + 0.022, x - 0.038, y + 0.04, z + 0.07, 0.0006), box(x - 0.0665, y, z + 0.0565, x - 0.038, y + 0.04, z + 0.07, 0.0006));
        still.put(Zinc, disc(0.007, x - 0.038, x - 0.032, { segments: 6 }).alongX().move(0, y + 0.02, z + 0.036));
      }
      const wx = x - 0.02, wz = lane - 0.066, low = this.clearOfBrackets(y0 - 0.03, 0.01, 1);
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
  lean({ pivot: [x, y] }, h) {
    const { Roller, Lever, Free, Made, Slope, Steep } = Hoistway.Switch, { face, cam: { foot, top } } = this;
    let lean = Made;
    // Leaning, its roller is lower down too, and meets the slope elsewhere.
    for (let k = 0; k < 8; ++k) {
      const roller = y + Lever * Math.cos(lean) - h, past = Math.max(foot - roller, roller - top) + Slope / 2;
      lean = past >= Slope ? Free : Math.min(Free, Math.asin((face + Steep * Math.max(0, past) - Roller - x) / Lever));
    }
    return lean;
  }
  // Those that slow the car or stop it are made until the cam opens them, and show
  // red then. Those at the landings are made while it is on them.
  poseTree({ seen, h }) {
    for (const r of this.rollers) {
      const made = !!this.madeIn(seen, r.name), lamp = this.lamps[r.name];
      r.arm.at(...r.pivot, 0, -this.lean(r, h));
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
  pose(lift, { eye, walls = true, cab = true, camera = null, ...shown }) {
    const { controller, contacts: c, settings: s, h } = lift;
    this.scenes.forEach((scene, floor) => {
      scene.root.visible = !camera || Hoistway.inView(camera, [0.2, this.floors[floor] + 1.35, -0.2], 2.7);
      if (!scene.root.visible) return;
      scene.pose(lift.doorsAt(floor), { walls, cab, eye, ...shown });
      scene.car.visible = floor === lift.near;
      if (floor !== lift.near) scene.hand.visible = scene.gauge.visible = scene.reach.visible = scene.pushArrow.visible = false;
      for (const { name, lamp } of scene.calls) Hoistway.light(lamp, lift.lit(name));
    });
    this.front.visible = walls;
    this.piers[0].visible = walls;
    this.piers[1].visible = walls && eye[0] < this.right + 0.2;
    this.pitRight.visible = eye[0] < this.right + 0.1;
    this.car.at(0, h);
    this.people.pose(lift, camera ? (middle, radius) => Hoistway.inView(camera, middle, radius) : undefined);
    this.panel.visible = cab;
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
    if (this.taped) this.taped.pose(lift);
    else if (this.unit) { lit('vane-up', i.below); lit('vane-down', i.above); lit('vane-zone', i.doorZone); if (this.lamps['vane-low']) { lit('vane-low', i.low); lit('vane-high', i.high); } }
    const supply = controller.live;
    this.floors.forEach((_, floor) => lit(`floor${floor + 1}`, supply && lift.indicated(floor), 1));
    lit('up', lift.goingUp); lit('down', lift.goingDown);
    for (const [name, part] of Object.entries(this.signs)) part.visible = this.lamps[name].glow > 0;
    for (const name of [...this.floors.map((_, floor) => `car${floor + 1}`), 'doorOpen', 'doorClose']) Hoistway.light(this.lamps[name], lift.lit(name));
    lit('hat', c.FS, 1);
    for (const way of ['up', 'down']) Hoistway.light(this.lamps[`top-${way}`], c.IN && lift.lit(way));
    this.selector.at(this.inspectAt[0] + 0.055, this.inspectAt[1] + 0.03, 0, c.IN ? 0.6 : -0.6);
    this.topStop.at(0, 0, this.topStopZ - (s.topStop ? 0.009 : 0));
    this.stopKnob.at(0, 0, this.stopZ + (s.carStop ? -0.007 : 0));
    this.pitButton.at(this.pitStopAt[0] - (s.pitStop ? 0.009 : 0), this.pitStopAt[1], this.pitStopAt[2]);
    this.fireKey.at(this.panelAt[0] - 0.035, 0.915, 0, { off: 0.8, hold: 0, on: -0.8 }[s.fire2]);
    // Which way passengers are told it will go, at the landing it is coming to
    // or stands at, by what the elevator goes by.
    const stops = c.ST || !c.RN;
    this.lanterns.forEach(({ up, down }, floor) => {
      const here = stops && lift.indicated(floor);
      Hoistway.light(up, here && c.HU, [0.95, 0.95, 0.82], [0.3, 0.3, 0.27]);
      Hoistway.light(down, here && c.HD, [1, 0.1, 0.05], [0.16, 0.03, 0.025]);
    });
    this.poseWorks(lift, { eye, walls });
    this.room.pose(lift, eye, { walls });
  }

  // ---- Names. ----

  // Those of the switches by the car's rail, for whichever are near what is
  // looked at.
  switchLabels(lift, at) {
    const { h, seen } = lift, out = [], u = this.unit, { cam: { top }, face, lane } = this;
    for (const r of this.rollers) if (Math.abs(r.high - at[1]) < 1.6) { const made = this.madeIn(seen, r.name); out.push({ text: `${r.title}: ${made ? 'made' : 'open'}`, at: r.at, tone: made ? 'made' : r.opens ? 'open' : undefined }); }
    if (Math.abs(h + top - 0.2 - at[1]) < 1.6) out.push({ text: 'cam that works the roller switches', at: [face, h + top - 0.2, lane] });
    if (this.taped) return [...out, ...this.taped.labels(lift, at)];
    if (!u) return out;
    out.push({ text: 'leveling and door zone switches', at: [u.x, h + u.y, u.lanes.zone] });
    for (const floor of this.floors) if (Math.abs(floor + u.y - at[1]) < 1.3) {
      out.push({ text: 'level-up vane', at: [this.rails[0] - 0.02, floor + u.y - 0.15, u.lanes.up] }, { text: 'door zone vane', at: [this.rails[0] - 0.02, floor + u.y + 0.03, u.lanes.zone] }, { text: 'level-down vane', at: [this.rails[0] - 0.02, floor + u.y + 0.15, u.lanes.down] });
      if (u.lanes.low) out.push({ text: 'vanes to relevel by, up and down', at: [this.rails[0] - 0.02, floor + u.y + 0.09, u.lanes.high] });
    }
    return out;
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
    // On the car, the floor it goes by itself; else whichever is looked at.
    const onCar = h > lift.h - 0.3 && h < lift.h + Cab.Height + 0.6;
    const floor = onCar ? lift.near : this.floors.reduce((best, y, k) => (Math.abs(h - y - 1.2) < Math.abs(h - this.floors[best] - 1.2) ? k : best), 0), low = this.floors[floor];
    if (z > 0.55 && h - lift.h > Cab.Height - 0.1 && distance < 6) return this.topLabels(lift);
    if (floor !== lift.near) return [];
    const landing = eye[2] < -0.3;
    return this.scenes[floor].labels(lift.doorsAt(floor), { close: distance < 1.6, landing, above: camera.now.rise > 0.7, walls: show.walls, cab: show.cab, hidden: !show.phantom && eye[2] > Scene.CarDoorFace })
      .filter(({ text }) => text !== 'car operating panel').map((l) => ({ ...l, at: [l.at[0], l.at[1] + low, l.at[2]] }));
  }

  // The places to look from that any building has: a point, how much is to be
  // seen to either side of it and up and down, the way to look, and whether it
  // rides with the car.
  commonPlaces(lift) {
    const [mx, mz] = this.middle, { h } = lift, near = this.floors[lift.near], handing = this.kind.side ? 0.25 : 0;
    return {
      car: { at: [mx, h + 1.25, 0.5], wide: 1.5, high: 1.75, turn: 0.42, rise: 0.12, rides: true },
      doors: { at: [handing, h + Entrance.Height + 0.02, 0.1], wide: 0.95, high: 0.6, turn: 0.28, rise: 0.1, rides: true },
      top: { at: [mx, h + Cab.Height + 0.25, mz], wide: 1.35, high: 0.75, turn: 0.55, rise: 0.5, rides: true },
      switches: this.switchPlace(lift),
      landing: { at: [0, near + 1.25, -0.2], wide: 1.4, high: 1.5, turn: Math.PI + 0.35, rise: 0.08 },
      pit: { at: [mx, -0.72, mz], wide: 1.25, high: 0.62, turn: 0.4, rise: 0.22 },
    };
  }

  // The leveling switches or the tape's head; at a landing with roller switches
  // those as well; or those alone, if they are far below.
  switchPlace({ h, near }) {
    const mz = this.middle[1], { taped, unit, floors, cam } = this, by = this.rollers.filter((r) => r.floor === near && Math.abs(h - floors[near]) < 0.6).map((r) => r.high - h);
    const from = taped ? TapeDrawing.At : unit ? unit.y : (cam.foot + cam.top) / 2, around = taped ? 0.26 : unit ? 0.4 : 0.7;
    if (!by.length) return { at: taped ? [taped.x + 0.03, h + from, taped.z] : [this.rails[0] + 0.03, h + from - 0.05, mz + 0.12], wide: taped ? 0.2 : 0.42, high: around, turn: taped ? -0.16 : -0.35, rise: 0.08, rides: true };
    const both = (unit || taped) && from - Math.min(...by) < 1.7, low = Math.min(...by, both ? from - 0.2 : Infinity) - 0.12, high = Math.max(...by, both ? from + 0.2 : -Infinity) + 0.1;
    return { at: [this.rails[0] + 0.03, h + (low + high) / 2, mz + 0.18], wide: 0.46, high: (high - low) / 2, turn: -0.4, rise: 0.08, rides: true };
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
