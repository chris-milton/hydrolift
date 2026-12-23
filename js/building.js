'use strict';

// All that is drawn round the doors: the hoistway and its pit, the car's
// frame and rails, the jack in the ground, the switches the car works, and the
// machine room. The doors, the car's door and its cab are the door
// simulator's own scene, one at each landing.
//
// x runs to the right seen from the car, y up from the first floor, and z from
// the landings toward the car. The building is cut away on the car's side.
// Sizes are this simulation's own, but for the plunger, the tank and the pump.
class Building {
  static Pit = -1.2192;
  static Top = 7.35;

  constructor(kind) {
    this.kind = kind;
    this.root = new Part();
    const H = Hydraulics;
    this.scenes = Lift.Floors.map((y) => {
      const scene = new Scene(kind);
      scene.root.at(0, y);
      this.root.children.push(scene.root);
      // The hall button's ring lights with it.
      scene.walls.put(scene.lamps.call, Shapes.discAt(scene.callAt, 1.05, 0.026, -0.272, -0.268, { bore: 0.0195 }));
      return scene;
    });
    const behind = this.scenes[0].behind;
    // The car's plan: its cab, and the rails to either side of the plunger.
    const [x0, x1] = Cab.span(kind);
    this.cab = { x0, x1, z0: 0.21 + behind, z1: 0.245 + behind, z2: 0.245 + behind + 1.36 };
    this.middle = [(x0 + x1) / 2, this.cab.z1 + 0.68];
    this.rails = [x0 - 0.2, x1 + 0.2];
    this.left = Math.min(this.scenes[0].wall[0], this.rails[0] - 0.16);
    this.right = Math.max(this.scenes[0].wall[1], this.rails[1] + 0.16);
    this.back = this.cab.z2 + 0.3;
    this.lamps = {};

    this.buildHoistway(behind);
    this.buildCar(H);
    this.buildJack(H);
    this.buildSwitches(H);
    this.room = new MachineRoom(this.root, this.left - 0.2, this.back, behind);
    this.buildPipe(H);
    // What to see all of it by.
    const low = H.CylinderFoot - 0.35, wide = this.right + 0.2 - (this.room.x0 - 0.1);
    this.frame = { middle: [(this.right + this.room.x0) / 2, (Building.Top + low) / 2], wide: wide / 2 + 0.6, high: (Building.Top - low) / 2 + 0.6 };
  }

  lamp(name, color) { return (this.lamps[name] = Look.lamp(color)); }
  // A button's cap and the ring round it: dull until it lights.
  static ButtonOff = [0.11, 0.108, 0.1];
  static ButtonLit = [1, 0.36, 0.04];
  static light(lamp, on) {
    lamp.color = on ? Building.ButtonLit : Building.ButtonOff;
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

  // ---- The hoistway. ----

  buildHoistway(behind) {
    const { box, tube } = Shapes, { Concrete, Earth, Block, RailSteel, GrayPaint, Zinc, Bright, StopRed, Tag, WhitePlastic } = Building.Paint;
    const { left, right, back, rails } = this, Pit = Building.Pit, Top = Building.Top, zr = this.middle[1], z0 = -0.25 - behind, z1 = -0.078 - behind;
    const [sx0, sx1] = this.scenes[0].wall, over = Entrance.Height + 0.98, Rise = Hydraulics.Rise;

    // The landing side's wall, where the doors' own pieces of it leave off.
    const front = (this.front = new Part(this.root));
    front.put(Block, box(sx0, Pit, z0, sx1, -0.5, z1, 0.002), box(sx0, over, z0, sx1, Rise - 0.5, z1, 0.002), box(sx0, Rise + over, z0, sx1, Top, z1, 0.002));
    for (const [a, b] of [[left - 0.2, sx0], [sx1, right + 0.2]]) if (b - a > 0.01) front.put(Block, box(a, Pit, z0, b, Top, z1, 0.002));

    const still = new Part(this.root);
    // The pit, and the ground round it: cut away with the building, the earth
    // stands behind the jack.
    still.put(Concrete, box(left - 0.2, Pit - 0.2, z0, right + 0.2, Pit, back + 0.1, 0.004), box(left - 0.2, Pit, z1, left, -0.02, back + 0.1, 0.004),
              box(left - 0.2, Top, z0, right + 0.2, Top + 0.18, back + 0.1, 0.004));
    still.put(Earth, box(left - 0.2, Hydraulics.CylinderFoot - 0.35, z0 - 0.5, right + 0.2, Pit - 0.2, z0, 0));
    this.pitRight = new Part(this.root).put(Concrete, box(right, Pit, z1, right + 0.2, -0.02, back + 0.1, 0.004));

    // The rails, on brackets from piers of the side walls. A tee, its blade
    // toward the car.
    rails.forEach((x, k) => {
      const way = k ? -1 : 1, wall = k ? right : left, foot = x - 0.055 * way;
      const b = (a, c, ...rest) => box(Math.min(a, c), rest[0], rest[1], Math.max(a, c), rest[2], rest[3], 0.001);
      still.put(RailSteel, b(foot, foot + 0.012 * way, Pit, zr - 0.055, Top - 0.05, zr + 0.055), b(foot, x, Pit, zr - 0.008, Top - 0.05, zr + 0.008));
      for (let y = Pit + 0.5; y < Top; y += 1.45) {
        still.put(GrayPaint, b(wall, foot, y, zr - 0.09, y + 0.09, zr - 0.08), b(wall, foot, y, zr + 0.08, y + 0.09, zr + 0.09), b(foot - 0.012 * way, foot, y, zr - 0.13, y + 0.09, zr + 0.13));
        still.put(Zinc, ...[-0.075, 0.075].map((z) => Shapes.disc(0.012, 0, 0.012, { segments: 6 }).alongX().move(k ? foot - 0.012 : foot, y + 0.045, zr + z)));
      }
      const pier = new Part(this.root).put(Block, box(k ? right : left - 0.2, 0, zr - 0.22, k ? right + 0.2 : left, Top, zr + 0.22, 0.003));
      (this.piers = this.piers || []).push(pier);
    });

    // The buffers under the car's frame, on their channel, and each spring.
    const [mx] = this.middle, top = -Hydraulics.Bolster - Hydraulics.BottomRunby;
    this.bufferTop = top;
    this.buffers = [-0.62, 0.62].map((dx) => {
      const x = mx + dx;
      still.put(GrayPaint, box(x - 0.09, Pit, zr - 0.09, x + 0.09, Pit + 0.012, zr + 0.09), Building.upright(0.05, Pit, Pit + 0.16, x, zr));
      still.put(Zinc, Building.upright(0.085, Pit + 0.16, Pit + 0.17, x, zr));
      const spring = new Part(this.root).put(StopRed, Shapes.coil(0.062, 0.011, 1, 6).alongY().move(0, 0, 0));
      const cap = new Part(this.root).put(Zinc, Building.upright(0.08, -0.012, 0, 0, 0));
      return { x, spring, cap, foot: Pit + 0.17 };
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

  // ---- The car's frame. ----

  buildCar(H) {
    const { box, disc, plate, rect, tube } = Shapes, { Sling, SlingClear, GrayPaint, Zinc, Bright, Rubber, Stainless, DialInk, StopRed, Tag, WhitePlastic, Insulator, Casting } = Building.Paint;
    const car = (this.car = new Part(this.root)), [mx, zr] = this.middle, { cab, rails } = this, top = Cab.Height + 0.034;
    // Two uprights, the crosshead over the cab, the bolster under the
    // platform, and a plate where the plunger is bolted on.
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
    car.put(GrayPaint, box(mx - 0.17, -0.45, zr - 0.13, mx + 0.17, -0.43, zr + 0.13, 0.002));
    for (const dx of [-0.62, 0.62]) car.put(GrayPaint, box(mx + dx - 0.09, -0.45, zr - 0.11, mx + dx + 0.09, -0.43, zr + 0.11, 0.002));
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
    for (const [name, [bx, by]] of Object.entries(this.topButtons)) car.put(this.lamp(`top-${name}`, Building.ButtonOff), Shapes.discAt(bx, by, 0.018, iz + 0.052, iz + 0.062, { bevel: 0.002 }));
    this.selector = new Part(car).at(ix + 0.055, y + 0.13);
    this.selector.put(WhitePlastic, disc(0.024, iz + 0.052, iz + 0.058, { bevel: 0.002 }), box(-0.005, -0.021, iz + 0.057, 0.005, 0.023, iz + 0.072, 0.0015));
    this.topStop = new Part(car);
    this.topStop.put(StopRed, Shapes.discAt(ix + 0.055, y + 0.055, 0.02, 0.052, 0.07, { bevel: 0.003 }));
    this.topStopZ = iz;

    // Our own car operating panel over the doors' own: a floor lamp, two
    // floors, the doors' buttons, the stop switch, and the fire service key.
    const px = Entrance.Half + 0.2, f = cab.z1 + 0.009, panel = (this.panel = new Part(car));
    panel.airy = true;
    panel.put(Stainless, box(px - 0.102, 0.62, cab.z1, px + 0.102, 1.5, f, 0.0014));
    panel.put(DialInk, box(px - 0.058, 1.335, f - 0.0004, px + 0.058, 1.43, f + 0.001, 0.0004));
    const digit = (outline) => plate(outline, f + 0.0008, f + 0.0018, { bevel: 0.0001 }).move(px + 0.02, 1.383);
    const amber = [1, 0.35, 0.06];
    const sign = (name, ...shapes) => { this.signs[name] = new Part(panel).put(this.lamp(name, amber), ...shapes); };
    this.signs = {};
    sign('floor1', digit([[-0.004, -0.028], [0.005, -0.028], [0.005, 0.028], [-0.001, 0.028], [-0.013, 0.016], [-0.009, 0.011], [-0.004, 0.0165]]));
    const s = (p, q) => plate([[Math.min(p[0], q[0]) - 0.0042, Math.min(p[1], q[1]) - 0.0042], [Math.max(p[0], q[0]) + 0.0042, Math.min(p[1], q[1]) - 0.0042], [Math.max(p[0], q[0]) + 0.0042, Math.max(p[1], q[1]) + 0.0042], [Math.min(p[0], q[0]) - 0.0042, Math.max(p[1], q[1]) + 0.0042]], f + 0.0008, f + 0.0018, { bevel: 0.0001 }).move(px + 0.02, 1.383);
    sign('floor2', s([-0.012, 0.024], [0.012, 0.024]), s([0.012, 0.024], [0.012, 0]), s([-0.012, 0], [0.012, 0]), s([-0.012, 0], [-0.012, -0.024]), s([-0.012, -0.024], [0.012, -0.024]));
    for (const [name, way] of [['up', 1], ['down', -1]]) sign(name, plate(way > 0 ? [[-0.014, -0.009], [0.014, -0.009], [0, 0.014]] : [[-0.014, 0.009], [0, -0.014], [0.014, 0.009]], f + 0.0008, f + 0.0018, { bevel: 0.0001 }).move(px - 0.028, 1.383 + 0.021 * way));
    const button = (x, y, name) => {
      panel.put(Bright, Shapes.discAt(x, y, 0.019, f - 0.0005, f + 0.003, { bore: 0.0158 }));
      panel.put(this.lamp(name, Building.ButtonOff), Shapes.discAt(x, y, 0.0155, f - 0.0005, f + 0.0042, { bevel: 0.001 }), Shapes.discAt(x, y, 0.024, f - 0.0005, f + 0.002, { bore: 0.0193 }));
    };
    button(px, 1.235, 'car2');
    button(px, 1.165, 'car1');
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
    this.cable = { x: rails[0] + 0.12, z: cab.z2 + 0.1, from: 3.05, length: 4.55, bend: 0.07 };
    const c = this.cable;
    this.cableFar = new Part(this.root).put(Insulator, plate(rect(0, -0.004, 1, 0.004), -0.022, 0.022, { bevel: 0.001 }));
    this.cableNear = new Part(this.root).put(Insulator, plate(rect(0, -0.004, 1, 0.004), -0.022, 0.022, { bevel: 0.001 }));
    this.cableBend = new Part(this.root).put(Insulator, plate(Look.sector(c.bend - 0.004, c.bend + 0.004, Math.PI, 2 * Math.PI, 20), -0.022, 0.022, { bevel: 0.0008 }));
    this.still = new Part(this.root).put(GrayPaint, box(this.left, c.from - 0.01, c.z - 0.04, c.x - c.bend + 0.02, c.from + 0.05, c.z + 0.04, 0.003));
  }

  // ---- The jack. ----

  buildJack(H) {
    const { box, disc, lathe } = Shapes, { Chrome, Casing, Barrel, OilClear, Casting, Bright, Zinc, Copper, Galvanized, Oil } = Building.Paint, { upright, Pit } = Building;
    const [x, z] = this.middle, r = H.PlungerDiameter / 2, still = new Part(this.root);
    // The plunger goes with the car; its stop ring is at its foot.
    this.car.put(Chrome, upright(r, -H.Bolster - H.PlungerLength + 0.02, -H.Bolster, x, z, { segments: 64 }));
    this.car.put(Casting, upright(r + 0.012, -H.Bolster - H.PlungerLength, -H.Bolster - H.PlungerLength + 0.03, x, z, { segments: 48 }), upright(0.11, -0.47, -0.45, x, z, { segments: 48 }));
    // The cylinder, down its cased hole, with its head and packing gland in
    // the pit. Below the pit it can be seen into.
    const out = 0.1095, head = H.Head;
    still.put(Barrel, upright(out, H.CylinderFoot, Pit - 0.2, x, z, { bore: out - 0.012, segments: 48 }));
    still.put(Casting, upright(out, H.CylinderFoot - 0.03, H.CylinderFoot, x, z, { segments: 48 }));
    still.put(OilClear, upright(out - 0.013, H.CylinderFoot + 0.001, Pit - 0.2, x, z, { bore: r + 0.014, segments: 40 }));
    still.put(Casing, upright(0.2, H.CylinderFoot - 0.2, Pit - 0.2, x, z, { bore: 0.19, segments: 48 }));
    still.put(Casting, upright(out, Pit - 0.2, head - 0.07, x, z, { bore: out - 0.012, segments: 48 }), upright(0.155, head - 0.07, head - 0.045, x, z, { bore: r + 0.004, segments: 48 }),
              upright(0.145, head - 0.045, head - 0.018, x, z, { bore: r + 0.003, segments: 48 }));
    still.put(Copper, upright(r + 0.02, head - 0.018, head, x, z, { bore: r + 0.0008, segments: 48, bevel: 0.004 }));
    for (let k = 0; k < 8; ++k) { const a = (k * Math.PI) / 4 + 0.2; still.put(Zinc, upright(0.011, head - 0.018, head - 0.002, x + 0.125 * Math.cos(a), z + 0.125 * Math.sin(a), { segments: 6 })); }
    // The two channels it hangs on, and the can for what the packing lets by.
    for (const s of [-1, 1]) still.put(Casting, box(x - 0.4, Pit, z + s * 0.155 - 0.02, x + 0.4, Pit + 0.1, z + s * 0.155 + 0.02));
    this.canAt = [x + 0.36, z + 0.34];
    still.put(Galvanized, lathe([[0.075, 0], [0.092, 0.2], [0.095, 0.2], [0.078, -0.003], [0, -0.003], [0, 0]].reverse(), 32).alongY().move(this.canAt[0], Pit + 0.004, this.canAt[1]));
    still.put(Copper, Shapes.tube([[x + 0.09, head - 0.03, z + 0.09], [x + 0.2, head - 0.03, z + 0.2], [this.canAt[0], Pit + 0.23, this.canAt[1]], [this.canAt[0], Pit + 0.17, this.canAt[1]]], 0.005, 8));
    this.canOil = new Part(this.root).put(Oil, upright(0.078, -0.002, 0, 0, 0));
    this.head = [x, head, z];
  }

  // ---- What tells the relays where the car is. ----

  buildSwitches(H) {
    const { box } = Shapes, { Tag, GrayPaint, Zinc, VanePaint, Rubber } = Building.Paint, marks = Lift.Marks, still = new Part(this.root);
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
    for (const floor of Lift.Floors) {
      vane(floor, -marks.LevelReach, -marks.LevelOff, unit.lanes.up, VanePaint);
      vane(floor, -marks.DoorZone, marks.DoorZone, unit.lanes.zone, Tag);
      vane(floor, marks.LevelOff, marks.LevelReach, unit.lanes.down, VanePaint);
      still.put(Zinc, box(x - 0.05, floor + y - 0.26, z + 0.145, x - 0.045, floor + y + 0.26, z + 0.26));
      for (const s of [-0.2, 0.2]) still.put(Zinc, box(x - 0.05, floor + y + s - 0.015, z + 0.05, x - 0.045, floor + y + s + 0.015, z + 0.16));
    }
    // The terminal switches, on the rail's other side, worked by the ends of
    // a long cam on the car.
    const cz = z - 0.2, foot = 0.62, top = 1.72;
    this.car.put(Zinc, box(x + 0.02, foot, cz - 0.03, x + 0.024, top, cz + 0.03, 0.001), ...[foot + 0.1, top - 0.1].map((h) => box(x + 0.024, h, cz - 0.015, x + 0.12, h + 0.02, cz + 0.015)));
    this.terminals = [
      ['upSlow', top + H.Rise - marks.UpSlowdown, 'up slowdown'], ['upLimit', top + H.Rise + marks.Limit, 'up limit'], ['topFinal', top + H.Rise + marks.FinalLimit, 'final limit'],
      ['downSlow', foot + marks.DownSlowdown, 'down slowdown'], ['downLimit', foot - marks.Limit, 'down limit'],
    ].map(([name, at, title], k) => {
      const lane = cz + (name === 'upLimit' ? 0.018 : name === 'topFinal' ? -0.018 : 0);
      still.put(GrayPaint, box(x - 0.05, at - 0.02, lane - 0.015, x - 0.018, at + 0.07, lane + 0.015, 0.002));
      const arm = new Part(this.root).at(x - 0.02, at, lane - 0.0);
      arm.put(Zinc, box(0, -0.003, -0.002, 0.045, 0.003, 0.002, 0.0008));
      arm.put(Rubber, Shapes.disc(0.0085, -0.006, 0.006).move(0.045, 0));
      still.put(this.lamp(name, [0.2, 0.9, 0.3]), box(x - 0.019, at + 0.045, lane - 0.006, x - 0.0165, at + 0.06, lane + 0.006, 0.0006));
      return { name, title, at: [x - 0.02, at, lane], arm };
    });
  }

  // The pipe from the unit, through the wall and down the pit, to the
  // cylinder's head, with the rupture valve at the end of it.
  buildPipe() {
    const { box, disc } = Shapes, { PipePaint, Casting, Tag, Galvanized, Zinc } = Building.Paint, r = 0.0445;
    const [jx, head, jz] = this.head, [ux, uy, uz] = this.room.outlet, y = head - 0.14, x = jx - 0.46;
    const still = new Part(this.root);
    const { along: ay, wallZ: pz } = this.room, down = this.left + 0.17;
    this.lineAt = [down, -0.72, pz];
    still.put(PipePaint, Building.pipe([[ux, uy, uz], [ux + 0.2, uy, uz], [ux + 0.2, ay, uz], [ux + 0.2, ay, pz], [down, ay, pz], [down, y, pz], [x, y, pz], [x, y, jz], [jx - 0.31, y, jz]], r, 0.11));
    still.put(Galvanized, disc(0.075, -0.22, 0.02).alongX().move(this.left, ay, pz));
    // Grooved couplings.
    for (const [cx, cy, cz, way] of [[ux + 0.2, 0.36, uz, 'y'], [down, -0.45, pz, 'y'], [jx - 0.36, y, jz, 'x']]) {
      const ring = disc(r + 0.016, -0.028, 0.028, { bore: r - 0.002, bevel: 0.004 });
      still.put(Casting, (way === 'y' ? ring.alongY() : ring.alongX()).move(cx, cy, cz));
    }
    this.rupture = new Part(this.root);
    this.rupture.put(Tag, disc(0.068, -0.31, -0.13, { bevel: 0.006, segments: 6 }).alongX().move(jx, y, jz));
    this.rupture.put(Zinc, disc(0.012, 0.05, 0.1).alongY().move(jx - 0.22, y, jz));
    still.put(Casting, disc(0.058, -0.14, -0.09).alongX().move(jx, y, jz));
    this.plainEnd = new Part(this.root).put(PipePaint, disc(r, -0.32, -0.1).alongX().move(jx, y, jz));
    this.ruptureAt = [jx - 0.22, y, jz];
    // Where it bursts, when it does, and what comes out.
    this.burstAt = [down, -0.72, pz];
    this.spray = new Part(this.root);
    const lines = new Shapes.Shape();
    for (let k = 0; k < 90; ++k) { const a = k * 2.4, s = 0.12 + 0.5 * ((k * 0.618) % 1), t = 0.35 * ((k * 0.377) % 1) + 0.02; lines.lines.push(0, 0, 0.04, s * Math.cos(a) * 0.45, -0.1 - t, 0.04 + s); }
    this.spray.put(Building.Spray, lines);
  }

  // ---- Everything where the elevator has it. ----

  pose(lift, { eye, walls = true, cab = true, ...shown }) {
    const { hydraulics: y, controller, contacts: c, settings: s } = lift, h = y.h;
    this.scenes.forEach((scene, floor) => {
      scene.pose(lift.doorsAt(floor), { walls, cab, eye, ...shown });
      scene.car.visible = floor === lift.near;
      if (floor !== lift.near) scene.hand.visible = scene.gauge.visible = scene.reach.visible = scene.pushArrow.visible = false;
      Building.light(scene.lamps.call, lift.lit(floor ? 'hall2' : 'hall1'));
    });
    this.front.visible = walls;
    this.piers[0].visible = walls;
    this.piers[1].visible = walls && eye[0] < this.right + 0.2;
    this.pitRight.visible = eye[0] < this.right + 0.1;
    this.car.at(0, h);
    this.panel.visible = cab;
    // Seen from low behind the car, it would hide the door operator.
    const over = Math.atan2(eye[1] - h - 2.7, Math.hypot(eye[0] - this.middle[0], eye[2] - this.middle[1])) > 0.3 || eye[2] < this.middle[1];
    this.crosshead.visible = over;
    this.crossheadClear.visible = !over;
    for (const g of this.guides) g.part.at(...g.at, (g.way * h) / g.r);
    const press = Math.max(0, this.bufferTop + 0 - (h - Hydraulics.Bolster));
    for (const { x, spring, cap, foot } of this.buffers) {
      const top = this.bufferTop - press;
      spring.local = [1, 0, 0, 0, 0, top - 0.012 - foot, 0, 0, 0, 0, 1, 0, x, foot, this.middle[1], 1];
      cap.at(x, top, this.middle[1]);
    }

    const k = this.cable, under = h - 0.25, loop = (k.from + under - k.length) / 2;
    const run = (part, x, from, to) => part.stretch([x, to, k.z], [x, from]);
    run(this.cableFar, k.x - k.bend, k.from, loop);
    run(this.cableNear, k.x + k.bend, under, loop);
    this.cableBend.at(k.x, loop, k.z);

    this.canOil.at(this.canAt[0], Building.Pit + 0.01 + Math.min(0.185, y.inCan / 0.021), this.canAt[1]);
    this.canOil.visible = y.inCan > 1e-6;
    this.rupture.visible = y.settings.rupture;
    this.plainEnd.visible = !y.settings.rupture;
    this.spray.visible = y.settings.burst && y.line > 2 * Hydraulics.Psi;
    const force = Math.min(1.6, 0.3 + Math.sqrt(y.line / (150 * Hydraulics.Psi)));
    this.spray.local = [force, 0, 0, 0, 0, 1, 0, 0, 0, 0, force, 0, ...this.burstAt, 1];

    // The switches and lamps.
    const lit = (name, on, glow = 0.9) => { this.lamps[name].glow = on ? glow : 0; };
    const i = lift.seen;
    for (const t of this.terminals) {
      const made = i[t.name];
      t.arm.at(...t.at, made ? 0 : t.name.startsWith('down') ? -0.75 : 0.75);
      lit(t.name, true, 0.8);
      this.lamps[t.name].color = made ? [0.1, 0.8, 0.25] : [0.9, 0.08, 0.05];
    }
    lit('vane-up', i.below); lit('vane-down', i.above); lit('vane-zone', i.doorZone);
    const supply = controller.live;
    lit('floor1', supply && lift.near === 0, 1); lit('floor2', supply && lift.near === 1, 1);
    lit('up', c.UP || (y.v > 0.004 && c.US)); lit('down', c.DN || (y.v < -0.004 && c.DL));
    for (const [name, part] of Object.entries(this.signs)) part.visible = this.lamps[name].glow > 0;
    for (const name of ['car1', 'car2', 'doorOpen', 'doorClose']) Building.light(this.lamps[name], lift.lit(name));
    lit('hat', c.FS && (!c.F2 || true), 1);
    for (const way of ['up', 'down']) Building.light(this.lamps[`top-${way}`], c.IN && lift.lit(way));
    this.selector.at(this.inspectAt[0] + 0.055, this.inspectAt[1] + 0.03, 0, c.IN ? 0.6 : -0.6);
    this.topStop.at(0, 0, this.topStopZ - (s.topStop ? 0.009 : 0));
    this.stopKnob.at(0, 0, this.stopZ + (s.carStop ? -0.007 : 0));
    this.pitButton.at(this.pitStopAt[0] - (s.pitStop ? 0.009 : 0), this.pitStopAt[1], this.pitStopAt[2]);
    this.fireKey.at(this.panelAt[0] - 0.035, 0.915, 0, { off: 0.8, hold: 0, on: -0.8 }[s.fire2]);
    this.room.pose(lift, eye, { walls });
  }

  // ---- Names. ----

  // Those of the whole, from afar.
  labels(lift) {
    const h = lift.hydraulics.h, [mx, mz] = this.middle, { cab, rails, room } = this, out = [];
    const add = (text, at, tone) => out.push({ text, at, tone });
    add('car', [cab.x1, h + 1.3, cab.z2]);
    add('car frame', [cab.x0 - 0.07, h + 2.66, mz + 0.1]);
    add('guide rail', [rails[1], 5.9, mz]);
    add('first floor', [-0.9, 0.02, -1.2]);
    add('second floor', [-0.9, Hydraulics.Rise + 0.02, -1.2]);
    add('plunger', [mx, Math.max(-0.95, h - 1.2), mz + 0.07]);
    add('cylinder', [mx + 0.1, -2.7, mz]);
    add('cased hole', [mx + 0.19, -4.2, mz]);
    add('buffer', [this.buffers[1].x, -0.8, mz + 0.06]);
    add('controller', room.cabinetAt);
    add('power unit', room.unitAt);
    add('traveling cable', [this.cable.x, Math.max(-1, (this.cable.from + h - 0.25 - this.cable.length) / 2), this.cable.z]);
    return out;
  }
  pitLabels(lift) {
    const h = lift.hydraulics.h, [mx, mz] = this.middle, [jx, head, jz] = this.head, out = [];
    const add = (text, at, tone) => out.push({ text, at, tone });
    add('plunger', [mx + 0.06, Math.min(-0.65, h - 0.5), mz + 0.03]);
    add('packing gland', [jx + 0.08, head - 0.01, jz + 0.03]);
    add('cylinder head', [jx + 0.14, head - 0.06, jz + 0.04]);
    if (lift.hydraulics.settings.rupture) add(lift.hydraulics.ruptured > 0.5 ? 'rupture valve: shut' : 'rupture valve', this.ruptureAt, lift.hydraulics.ruptured > 0.5 ? 'open' : undefined);
    add('drip can', [this.canAt[0], Building.Pit + 0.15, this.canAt[1] + 0.08]);
    add('spring buffer', [this.buffers[1].x + 0.05, -0.85, mz]);
    add('spring buffer', [this.buffers[0].x - 0.05, -0.85, mz]);
    add(lift.hydraulics.settings.burst ? 'oil line: burst' : 'oil line', lift.hydraulics.settings.burst ? this.burstAt : this.lineAt, lift.hydraulics.settings.burst ? 'open' : undefined);
    add(lift.settings.pitStop ? 'pit stop switch: pushed' : 'pit stop switch', this.pitStopAt, lift.settings.pitStop ? 'open' : undefined);
    add('ladder', this.ladderAt);
    add('guide shoe rollers', [this.rails[1], h - 0.52, mz]);
    return out;
  }
  // The switches by the car's rail, for whichever are near what is looked at.
  switchLabels(lift, at) {
    const h = lift.hydraulics.h, out = [], u = this.unit, i = lift.seen;
    for (const t of this.terminals) if (Math.abs(t.at[1] - at[1]) < 1.3) out.push({ text: `${t.title}: ${i[t.name] ? 'made' : 'open'}`, at: t.at, tone: i[t.name] ? 'made' : 'open' });
    out.push({ text: 'leveling and door zone switches', at: [u.x, h + u.y, u.lanes.zone] });
    for (const [k, floor] of Lift.Floors.entries()) if (Math.abs(floor + u.y - at[1]) < 1.3) {
      out.push({ text: 'level-up vane', at: [this.rails[0] - 0.02, floor + u.y - 0.15, u.lanes.up] }, { text: 'door zone vane', at: [this.rails[0] - 0.02, floor + u.y + 0.03, u.lanes.zone] }, { text: 'level-down vane', at: [this.rails[0] - 0.02, floor + u.y + 0.15, u.lanes.down] });
      void k;
    }
    return out;
  }
  topLabels(lift) {
    const h = lift.hydraulics.h, [ix, iy, iz] = this.inspectAt, [mx, mz] = this.middle;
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

  static Spray = { color: [0.6, 0.4, 0.1], ink: [0.85, 0.6, 0.2, 0.55] };
  static Paint = {
    ...Look.Paint,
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
  };
}
