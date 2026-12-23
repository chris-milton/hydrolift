'use strict';

// The machine room, beside the hoistway at the first floor: the dry power
// unit with its valve, the controller with every relay in it, the disconnect
// and the battery unit. It is seen from the front, +z, with its near walls cut
// away and the controller's and belts' covers off.
//
// The unit is laid out as such units are, a tank on a frame over the motor and
// pump. Its tank's size is a Canton unit's; the rest is drawn to suit.
class MachineRoom {
  constructor(root, x1, back, behind) {
    const P = Building.Paint, { box } = Shapes;
    this.root = root;
    this.lamps = {};
    this.x1 = x1;
    this.x0 = x1 - 3.8;
    const z0 = -0.25 - behind, z1 = -0.078 - behind, { x0 } = this, high = 2.75;
    this.z1 = z1;
    // The oil line runs along the wall so high, and so far out from its face.
    this.along = 0.16;
    this.wallZ = z1 + 0.18;
    const still = new Part(root);
    still.put(P.Concrete, box(x0 - 0.15, -0.2, z0, x1 - 0.001, 0, back + 0.1, 0.004));
    still.put(P.Earth, box(x0 - 0.15, Hydraulics.CylinderFoot - 0.35, z0 - 0.5, x1, -0.2, z0, 0));
    this.wall = new Part(root).put(P.RoomWall, box(x0 - 0.15, 0, z0, x1 - 0.001, high, z1, 0.003));
    this.side = new Part(root).put(P.RoomWall, box(x0 - 0.15, 0, z1, x0, high, back + 0.1, 0.003));

    this.buildUnit(x0 + 1.02, z1 + 0.64);
    this.buildCabinet(x1 - 0.7);
    this.buildSupplies(x1 - 1.42);
  }

  // ---- The power unit. ----

  buildUnit(u, cz) {
    const { box, disc, plate, rect, circle, lathe, tube } = Shapes, P = Building.Paint, { upright, pipe } = Building, { sin, cos, PI, hypot, asin } = Math;
    const still = new Part(this.root), W = 0.689, D = 0.489, sill = 0.76;
    this.unit = { u, cz };
    // Its frame, on rubber feet, and the tank on that: 54 1/4 by 38 1/2 in.
    for (const x of [u - W + 0.03, u + W - 0.03]) for (const z of [cz - D + 0.03, cz + D - 0.03]) {
      still.put(P.UnitBlue, box(x - 0.028, 0.03, z - 0.028, x + 0.028, sill, z + 0.028, 0.002));
      still.put(P.Rubber, upright(0.045, 0, 0.03, x, z));
    }
    for (const z of [cz - D + 0.03, cz + D - 0.03]) still.put(P.UnitBlue, box(u - W + 0.05, 0.05, z - 0.022, u + W - 0.05, 0.12, z + 0.022, 0.002), box(u - W + 0.05, sill - 0.07, z - 0.022, u + W - 0.05, sill, z + 0.022, 0.002));
    for (const x of [u - W + 0.03, u + W - 0.03]) still.put(P.UnitBlue, box(x - 0.022, 0.05, cz - D + 0.05, x + 0.022, 0.12, cz + D - 0.05, 0.002), box(x - 0.022, sill - 0.07, cz - D + 0.05, x + 0.022, sill, cz + D - 0.05, 0.002));
    const floor = (this.tankFloor = sill + 0.006), top = 1.44, t = 0.005;
    const tank = (m, ...b) => still.put(m, box(...b, 0.0015));
    tank(P.TankPaint, u - W, sill, cz - D, u + W, floor, cz + D);
    tank(P.TankPaint, u - W, floor, cz - D, u + W, top, cz - D + t);
    tank(P.TankPaint, u - W, floor, cz - D + t, u - W + t, top, cz + D - t);
    tank(P.TankPaint, u + W - t, floor, cz - D + t, u + W, top, cz + D - t);
    tank(P.TankFront, u - W, floor, cz + D - t, u + W, top, cz + D);
    tank(P.TankPaint, u - W - 0.012, top, cz - D - 0.012, u + W + 0.012, top + 0.012, cz + D + 0.012);
    still.put(P.Casting, upright(0.05, top + 0.012, top + 0.03, u - 0.4, cz + 0.2), upright(0.034, top + 0.03, top + 0.1, u - 0.4, cz + 0.2, { bevel: 0.008 }));
    still.put(P.GrayPaint, box(u + 0.05, top + 0.012, cz - 0.25, u + 0.5, top + 0.022, cz + 0.25, 0.002));
    this.oil = new Part(this.root).put(P.Oil, box(u - W + t + 0.001, 0, cz - D + t + 0.001, u + W - t - 0.001, 1, cz + D - t - 0.001, 0));
    // A sight glass on the tank's front, marked where the oil belongs.
    const gx = u - W + 0.11, gz = cz + D + 0.016;
    still.put(P.Brass, ...[0.05, 0.6].map((h) => disc(0.012, cz + D, gz + 0.012).move(gx, floor + h)));
    still.put(P.GrayPaint, box(gx - 0.02, floor + 0.07, cz + D, gx + 0.02, floor + 0.58, cz + D + 0.004));
    const mark = Hydraulics.TankOil / Hydraulics.TankArea;
    still.put(P.StopRed, box(gx - 0.02, floor + mark - 0.002, cz + D + 0.004, gx + 0.02, floor + mark + 0.002, cz + D + 0.0055, 0.0003));
    this.sight = new Part(this.root).put(P.Oil, disc(0.007, 0, 1, { segments: 16 }).alongY());
    this.sightAt = [gx, floor + 0.05, gz];
    this.sightFrom = 0.05;

    // The motor, its shaft toward us, and the pump beside it.
    const m = (this.motorAt = [u - 0.37, 0.335]), p = (this.pumpAt = [u + 0.1, 0.27]), mz = [cz - 0.36, cz + 0.17], r = 0.165;
    still.put(P.UnitBlue, disc(r, mz[0], mz[1], { bevel: 0.006, segments: 56 }).move(...m),
              lathe([[0, mz[1]], [r - 0.012, mz[1]], [r - 0.03, mz[1] + 0.035], [0.062, mz[1] + 0.055], [0.055, mz[1] + 0.075], [0, mz[1] + 0.075]], 48).move(...m),
              lathe([[0, mz[0]], [0, mz[0] - 0.05], [r - 0.05, mz[0] - 0.05], [r - 0.012, mz[0] - 0.02], [r - 0.012, mz[0]]], 48).move(...m));
    for (let k = 0; k < 26; ++k) { const a = (2 * PI * k) / 26; if (sin(a) > -0.75) still.put(P.UnitBlue, box(r - 0.004, -0.003, mz[0] + 0.02, r + 0.012, 0.003, mz[1] - 0.02, 0.0008).turnZ(a).move(...m)); }
    for (const s of [-1, 1]) still.put(P.UnitBlue, box(m[0] + s * 0.1 - 0.045, 0.145, mz[0] + 0.05, m[0] + s * 0.1 + 0.045, 0.22, mz[1] - 0.05, 0.004));
    still.put(P.GrayPaint, box(m[0] - 0.2, 0.12, cz - D + 0.05, m[0] - 0.08, 0.145, cz + D - 0.05), box(m[0] + 0.08, 0.12, cz - D + 0.05, m[0] + 0.2, 0.145, cz + D - 0.05));
    still.put(P.GrayPaint, box(m[0] - r - 0.09, m[1] - 0.05, cz - 0.16, m[0] - r + 0.01, m[1] + 0.07, cz, 0.004));
    still.put(P.Zinc, box(m[0] - 0.045, m[1] + r + 0.011, cz - 0.14, m[0] + 0.045, m[1] + r + 0.0125, cz - 0.08, 0.0003));

    const pz = [cz - 0.2, cz + 0.2];
    still.put(P.Casting, disc(0.075, pz[0], pz[1], { segments: 40 }).move(...p), ...[[pz[0], pz[0] + 0.03], [pz[1] - 0.03, pz[1]]].map(([a, b]) => disc(0.098, a, b, { segments: 40, bevel: 0.003 }).move(...p)), disc(0.05, pz[1], pz[1] + 0.06, { segments: 32 }).move(...p));
    for (const z of [pz[0] + 0.05, pz[1] - 0.09]) still.put(P.Casting, box(p[0] - 0.075, 0.145, z, p[0] + 0.075, p[1] - 0.03, z + 0.04, 0.003));
    still.put(P.GrayPaint, box(p[0] - 0.11, 0.12, cz - D + 0.05, p[0] + 0.11, 0.145, cz + D - 0.05));
    for (let k = 0; k < 6; ++k) still.put(P.Zinc, disc(0.007, pz[1], pz[1] + 0.008, { segments: 6 }).move(p[0] + 0.085 * cos((k * PI) / 3), p[1] + 0.085 * sin((k * PI) / 3)));

    // Sheaves in the ratio the pump is belted at, and three belts.
    const rm = 0.103, rp = rm / Hydraulics.Belting, sz = cz + 0.3, lanes = [0.012, 0.031, 0.05], wide = 0.062;
    const sheave = (part, radius, shaftFrom) => {
      const rim = [[0.8 * radius, 0], [radius + 0.004, 0]];
      for (const l of lanes) rim.push([radius + 0.004, l - 0.0075], [radius - 0.007, l - 0.004], [radius - 0.007, l + 0.004], [radius + 0.004, l + 0.0075]);
      rim.push([radius + 0.004, wide], [0.8 * radius, wide], [0.8 * radius, 0]);
      part.put(P.Casting, lathe(rim, 56, 0.2), plate(circle(0, 0, 0.82 * radius, 48), 0.022, 0.04, { holes: [0, 1, 2, 3].map((k) => circle(0.53 * radius * cos((k * PI) / 2 + 0.4), 0.53 * radius * sin((k * PI) / 2 + 0.4), 0.17 * radius, 18)) }), disc(0.034, 0.004, 0.058, { segments: 32 }));
      part.put(P.Bright, disc(0.021, shaftFrom, 0.072, { segments: 28 }));
      part.put(P.Tag, box(0.86 * radius, -0.004, wide - 0.0002, radius + 0.002, 0.004, wide + 0.0008, 0.0002));
    };
    this.motorSheave = new Part(this.root);
    this.pumpSheave = new Part(this.root);
    sheave(this.motorSheave, rm, -0.06);
    sheave(this.pumpSheave, rp, -0.045);
    this.sheaveZ = sz;
    this.belts = new Part(this.root);
    for (const l of lanes) this.belts.put(P.Rubber, Look.belt(m, rm - 0.002, p, rp - 0.002, sz + l - 0.0055, sz + l + 0.0055));
    // Round the belt from the top of the motor's sheave: over, round the
    // pump's, back under, and round the motor's.
    const dx = p[0] - m[0], dy = p[1] - m[1], far = hypot(dx, dy), lean = Math.atan2(dy, dx), wrap = asin((rm - rp) / far), run = far * cos(wrap);
    const arcP = rp * (PI - 2 * wrap), arcM = rm * (PI + 2 * wrap), up = lean + PI / 2 - wrap, down = lean - PI / 2 + wrap;
    this.beltLength = 2 * run + arcP + arcM;
    this.onBelt = (s) => {
      s = ((s % this.beltLength) + this.beltLength) % this.beltLength;
      const on = (c, rad, a) => [c[0] + rad * cos(a), c[1] + rad * sin(a), a];
      if (s < run) { const [x, y] = on(m, rm, up), [x2, y2] = on(p, rp, up); return [x + ((x2 - x) * s) / run, y + ((y2 - y) * s) / run, up]; }
      s -= run;
      if (s < arcP) return on(p, rp, up - s / rp);
      s -= arcP;
      if (s < run) { const [x, y] = on(p, rp, down), [x2, y2] = on(m, rm, down); return [x + ((x2 - x) * s) / run, y + ((y2 - y) * s) / run, down]; }
      return on(m, rm, down - (s - run) / rm);
    };
    this.beltRatio = rp;
    this.chalk = [0, 1, 2].map(() => new Part(this.root).put(P.WhitePlastic, box(0.0012, -0.009, sz + lanes[2] - 0.0045, 0.0026, 0.009, sz + lanes[2] + 0.0052, 0.0002)));

    // The suction from the tank, and the discharge round to the valve.
    const v = (this.valveAt = [u + 0.43, 0.5]), vz = [cz + 0.27, cz + 0.41];
    still.put(P.PipePaint, upright(0.045, p[1] + 0.06, sill, p[0], cz - 0.1), pipe([[p[0] + 0.07, p[1], cz - 0.0], [v[0], p[1], cz - 0.0], [v[0], v[1], cz - 0.0], [v[0], v[1], vz[0] + 0.01]], 0.032, 0.07));
    still.put(P.Casting, upright(0.062, sill - 0.02, sill - 0.001, p[0], cz - 0.1), upright(0.06, p[1] + 0.07, p[1] + 0.09, p[0], cz - 0.1), upright(0.026, v[1] + 0.09, sill, v[0] + 0.12, vz[0] + 0.03));

    this.buildValve(v, vz);

    // Out of the valve, through the shutoff, to the line.
    const out = [v[0] + 0.17, v[1] - 0.045, vz[0] + 0.055], hx = u + W + 0.11;
    this.outlet = [u + W + 0.2, out[1], out[2]];
    still.put(P.PipePaint, disc(0.0445, 0, this.outlet[0] - out[0] + 0.005).alongX().move(...out));
    still.put(P.Brass, disc(0.062, -0.06, 0.06, { segments: 8, bevel: 0.004 }).alongX().move(hx, out[1], out[2]), upright(0.017, out[1] + 0.05, out[1] + 0.085, hx, out[2]));
    this.shutoff = new Part(this.root);
    this.shutoff.put(P.Zinc, box(-0.02, 0.085, -0.014, 0.05, 0.091, 0.014));
    this.shutoff.put(P.StopRed, box(0.045, 0.084, -0.013, 0.2, 0.093, 0.013, 0.003));
    this.shutoffAt = [hx, out[1], out[2]];
    // Its silencer, in the line under the controller.
    const sx = [u + W + 0.62, u + W + 1.14];
    still.put(P.Casting, disc(0.088, sx[0], sx[1], { bevel: 0.02, segments: 40 }).alongX().move(0, this.along, this.wallZ));
    for (const x of [sx[0] + 0.07, sx[1] - 0.07]) still.put(P.GrayPaint, box(x - 0.015, 0, this.wallZ - 0.06, x + 0.015, this.along - 0.06, this.wallZ + 0.06));
    this.silencerAt = [(sx[0] + sx[1]) / 2, this.along + 0.08, this.wallZ];
  }

  // The valve: a block with the up side's adjusters over the down side's, its
  // four solenoids on top, a gauge, and the manual lowering valve.
  buildValve([x, y], [z0, z1]) {
    const { box, disc, plate, circle, lathe } = Shapes, P = Building.Paint, { upright } = Building, still = new Part(this.root), { cos, sin, PI } = Math;
    const half = 0.172;
    still.put(P.ValveCast, box(x - half, y - 0.1, z0, x + half, y + 0.1, z1, 0.004));
    // Its chambers' covers, bolted on either end.
    for (const s of [-1, 1]) {
      still.put(P.ValveCast, box(x + s * half, y + 0.012, z0 + 0.02, x + s * (half + 0.016), y + 0.09, z1 - 0.02, 0.003));
      for (const a of [0.024, 0.078]) for (const z of [z0 + 0.032, z1 - 0.032]) still.put(P.Zinc, disc(0.006, 0, 0.007, { segments: 6 }).alongX().move(x + s * (half + 0.016) - (s < 0 ? 0.007 : 0), y + a, z));
    }
    // The adjusters: a locknut each, and a slotted screw that comes out as it
    // is backed out.
    const rows = { up: ['BPS', 'UA', 'UT', 'UL', 'US', 'RELIEF'], down: ['D', 'DL', 'DT', 'DA', 'DS'] };
    this.adjusters = {};
    const Pitch = 0.0535;
    for (const [side, names] of Object.entries(rows)) names.forEach((name, i) => {
      const ax = x + (i - 2.5) * Pitch, ay = y + (side === 'up' ? 0.058 : -0.036);
      still.put(P.Brass, plate(circle(ax, ay, 0.0125, 6, 0.2), z1, z1 + 0.008, { crease: 0.1 }));
      const screw = new Part(this.root);
      screw.put(P.Bright, disc(0.0068, -0.03, 0.014, { segments: 24, bevel: 0.0008 }));
      screw.put(P.DialInk, box(-0.0058, -0.0009, 0.0135, 0.0058, 0.0009, 0.0143, 0.0001));
      this.adjusters[name] = { screw, at: [ax, ay, z1] };
      const h = name.length > 3 ? 0.0062 : 0.0082;
      still.put(P.DialInk, Look.letters(name, ax, ay - 0.0215, h, z1, z1 + 0.0006));
    });
    const line = (yy) => still.put(P.DialInk, box(x - half + 0.012, yy, z1, x + half - 0.012, yy + 0.0008, z1 + 0.0004, 0.0001));
    line(y + 0.022);

    // The manual lowering valve, where a sixth adjuster would be.
    this.manualAt = [x + 2.5 * Pitch, y - 0.036, z1];
    still.put(P.Brass, disc(0.012, 0, 0.018).move(...this.manualAt));
    this.manual = new Part(this.root).put(P.StopRed, disc(0.008, 0.018, 0.03), box(-0.026, -0.005, 0.022, 0.026, 0.005, 0.03, 0.002));

    // The solenoids, each with a lamp that shows its coil is fed.
    this.solenoids = ['U', 'US', 'D', 'DL'].map((name, i) => {
      const sx = x + (i - 1.5) * 0.078 - 0.012, sz = z1 - 0.036, foot = y + 0.1;
      still.put(P.Brass, upright(0.013, foot, foot + 0.012, sx, sz, { segments: 6 }));
      still.put(P.BlackSteel, box(sx - 0.026, foot + 0.012, sz - 0.024, sx + 0.026, foot + 0.062, sz + 0.024, 0.005));
      still.put(P.Bright, upright(0.01, foot + 0.062, foot + 0.074, sx, sz));
      still.put(P.Tag, box(sx - 0.019, foot + 0.018, sz + 0.024, sx + 0.019, foot + 0.037, sz + 0.0252, 0.0004));
      still.put(P.DialInk, Look.letters(name, sx, foot + 0.0275, 0.0115, sz + 0.0252, sz + 0.0258));
      const lamp = Look.lamp([1, 0.42, 0.08]);
      still.put(lamp, disc(0.0045, sz + 0.024, sz + 0.027, { segments: 16 }).move(sx, foot + 0.0485));
      const tag = new Part(this.root).put(P.StopRed, box(sx - 0.03, foot + 0.06, sz + 0.024, sx + 0.03, foot + 0.074, sz + 0.027, 0.001));
      return { name, lamp, tag, at: [sx, foot + 0.05, sz + 0.026] };
    });

    // The gauge, on the jack's side of the valve: 0 to 500 psi.
    const g = [x - half - 0.066, y + 0.085], gz = z1 - 0.03;
    still.put(P.Brass, box(g[0], y + 0.03, gz - 0.018, x - half - 0.01, y + 0.042, gz - 0.006), box(g[0] - 0.006, y + 0.03, gz - 0.018, g[0] + 0.006, g[1], gz - 0.006));
    still.put(P.BlackSteel, disc(0.047, gz - 0.02, gz + 0.008, { bore: 0.0415 }).move(...g), disc(0.045, gz - 0.02, gz - 0.004).move(...g));
    still.put(P.DialFace, disc(0.0415, gz - 0.004, gz).move(...g));
    this.gaugeAngle = (psi) => 1.25 * PI - 1.5 * PI * Math.min(1.04, Math.max(0, psi / 500));
    for (let k = 0; k <= 50; ++k) {
      const a = this.gaugeAngle(10 * k), major = k % 10 === 0, mid = k % 5 === 0;
      still.put(P.DialInk, box(major ? 0.0295 : mid ? 0.032 : 0.035, -(major ? 0.0008 : 0.0004), gz, 0.0385, major ? 0.0008 : 0.0004, gz + 0.0005, 0.0001).turnZ(a).move(...g));
    }
    still.put(P.DialInk, Look.letters('PSI', g[0], g[1] - 0.021, 0.0065, gz, gz + 0.0005));
    this.gauge = new Part(this.root).put(P.StopRed, plate([[-0.01, -0.0016], [0.034, -0.0004], [0.034, 0.0004], [-0.01, 0.0016]], gz + 0.001, gz + 0.002, { bevel: 0.0002 }), disc(0.0035, gz, gz + 0.0035));
    this.gaugeAt = [...g, gz];
    void lathe; void cos; void sin;
  }

  // ---- The controller. ----

  buildCabinet(cx) {
    const { box, disc, tube } = Shapes, P = Building.Paint, { z1 } = this, still = new Part(this.root);
    const half = 0.45, foot = 0.79, top = 1.94, face = z1 + 0.03, deep = 0.15;
    this.cabinet = { cx, half, foot, top, face };
    // An open box on the wall, and its steel panel.
    still.put(P.CabinetGray, box(cx - half, foot, z1, cx + half, top, z1 + 0.006), box(cx - half, foot, z1, cx - half + 0.004, top, z1 + deep), box(cx + half - 0.004, foot, z1, cx + half, top, z1 + deep),
              box(cx - half, foot, z1, cx + half, foot + 0.004, z1 + deep), box(cx - half, top - 0.004, z1, cx + half, top, z1 + deep));
    still.put(P.PanelWhite, box(cx - half + 0.015, foot + 0.015, face - 0.004, cx + half - 0.015, top - 0.015, face));

    // One relay's shapes serve them all.
    const shapes = MachineRoom.relayShapes();
    this.relays = {};
    this.fine = new Part(this.root);
    const place = (name, x, y, kind) => {
      for (const [material, shape] of shapes[kind].still) still.put(material, shape().move(x, y, face));
      still.put(P.DialInk, Look.letters(name, x, y - (kind === 'big' ? 0.0675 : 0.0445), kind === 'big' ? 0.013 : 0.0095, face + 0.0135, face + 0.0142));
      const armature = new Part(this.fine), lamp = new Part(this.fine), block = new Part(this.fine), glow = Look.lamp([1, 0.45, 0.1]);
      for (const [material, shape] of shapes[kind].moving) armature.shapes.set(material, shape);
      lamp.shapes.set(glow, shapes[kind].lamp);
      lamp.at(x, y, face);
      block.shapes.set(P.StopRed, shapes[kind].block);
      this.relays[name] = { armature, block, glow, at: [x, y, face], travel: kind === 'big' ? 0.0098 : 0.0065 };
    };
    const by = new Controller();
    by.rows.forEach((row, j) => row.forEach((relay, i) => place(relay.name, cx + (i - 3.5) * 0.102, top - 0.095 - 0.137 * j, 'small')));
    by.contactors.forEach((relay, i) => place(relay.name, cx - 0.29 + 0.16 * i, top - 0.095 - 0.137 * 5 - 0.045, 'big'));
    // Wiring duct between the rows, a transformer, fuses and terminals.
    for (let j = 0; j < 5; ++j) still.put(P.GrayPaint, box(cx - half + 0.03, top - 0.17 - 0.137 * j, face, cx + half - 0.03, top - 0.157 - 0.137 * j, face + 0.03, 0.001));
    const low = top - 0.095 - 0.137 * 5 - 0.045;
    still.put(P.BlackSteel, box(cx + 0.17, low - 0.06, face, cx + 0.31, low + 0.05, face + 0.08, 0.003));
    still.put(P.CoilWrap, box(cx + 0.185, low - 0.035, face + 0.02, cx + 0.295, low + 0.025, face + 0.095, 0.008));
    for (let k = 0; k < 3; ++k) {
      still.put(P.Phenolic, box(cx + 0.33 + 0.028 * k, low - 0.05, face, cx + 0.352 + 0.028 * k, low + 0.04, face + 0.02));
      still.put(P.WhitePlastic, disc(0.007, low - 0.03, low + 0.02, { segments: 16 }).alongY().move(cx + 0.341 + 0.028 * k, 0, face + 0.028));
    }
    const strip = foot + 0.075;
    still.put(P.Phenolic, box(cx - half + 0.04, strip - 0.016, face, cx + half - 0.04, strip + 0.016, face + 0.016));
    for (let k = 0; k < 40; ++k) {
      const x = cx - half + 0.06 + 0.0198 * k;
      still.put(P.Brass, disc(0.0045, face + 0.016, face + 0.02, { segments: 10 }).move(x, strip));
      still.put([P.StopRed, P.Insulator, P.KeyBlue, P.WhitePlastic][(k * 7) % 4], box(x - 0.0013, foot + 0.006, face + 0.006, x + 0.0013, strip - 0.012, face + 0.0086, 0.0005));
    }
    this.cabinetAt = [cx, top, z1 + deep];

    // Conduit, from the disconnect and to the motor.
    still.put(P.Zinc, tube([[cx - half - 0.18, 1.5, z1 + 0.05], [cx - half, 1.5, z1 + 0.05]], 0.014, 14),
              Building.pipe([[cx - half + 0.12, foot, z1 + 0.12], [cx - half + 0.12, 0.42, z1 + 0.12], [cx - half + 0.12, 0.42, z1 + 0.06], [this.motorAt[0] - 0.2, 0.42, z1 + 0.06], [this.motorAt[0] - 0.2, 0.42, this.unit.cz - 0.12]], 0.014, 0.05));
  }

  // A relay on its base: fixed contacts over a carrier with the moving ones,
  // which its coil lifts by the armature under it. Shared by every relay of
  // its size.
  static relayShapes() {
    const { box, disc, Shape } = Shapes, P = Building.Paint;
    const make = (k, poles) => {
      const b = (x0, y0, z0, x1, y1, z1, e = 0.0008) => box(x0 * k, y0 * k, z0 * k, x1 * k, y1 * k, z1 * k, e);
      const at = Array.from({ length: poles }, (_, i) => (i - (poles - 1) / 2) * (0.064 / poles));
      const all = (f) => () => new Shape().add(...at.flatMap(f));
      return {
        still: [
          [P.Phenolic, () => new Shape().add(b(-0.038, -0.034, 0, 0.038, 0.053, 0.012, 0.0015), ...at.map((x) => b(x - 0.0062, 0.039, 0.012, x + 0.0062, 0.0425, 0.022)))],
          [P.Silver, all((x) => [b(x - 0.0045, 0.0355, 0.016, x + 0.0045, 0.039, 0.03)])],
          [P.Brass, all((x) => [b(x - 0.005, 0.0425, 0.012, x + 0.005, 0.0515, 0.0145), disc(0.0032 * k, 0.0145 * k, 0.0168 * k, { segments: 10 }).move(x * k, 0.047 * k)])],
          [P.CoilWrap, () => disc(0.0165 * k, -0.0165 * k, 0.011 * k, { segments: 26 }).alongY().move(0, 0, 0.03 * k)],
          [P.Zinc, () => new Shape().add(b(-0.021, 0.011, 0.012, 0.021, 0.0145, 0.044), b(-0.021, -0.0195, 0.012, 0.021, -0.0165, 0.044))],
          [P.Tag, () => box(-0.021, k > 1 ? -0.0765 : -0.0525, 0.0118, 0.021, k > 1 ? -0.0585 : -0.0365, 0.0135, 0.0004)],
          [P.GrayPaint, () => box(-0.03 * (k > 1 ? 1.2 : 1), k > 1 ? -0.08 : -0.056, 0, 0.03 * (k > 1 ? 1.2 : 1), k > 1 ? -0.052 : -0.034, 0.0118, 0.0006)],
        ],
        // As it hangs with the coil dead.
        moving: new Map([
          [P.CarrierIvory, new Shape().add(b(-0.034, 0.0165, 0.017, 0.034, 0.0245, 0.03), b(-0.034, -0.032, 0.025, -0.0285, 0.0165, 0.031), b(0.0285, -0.032, 0.025, 0.034, 0.0165, 0.031))],
          [P.Silver, new Shape().add(...at.map((x) => b(x - 0.0045, 0.0245, 0.016, x + 0.0045, 0.029, 0.031)))],
          [P.BlackSteel, b(-0.0285, -0.032, 0.014, 0.0285, -0.026, 0.044)],
        ]),
        lamp: disc(0.0034 * (k > 1 ? 1.4 : 1), 0.0118, 0.0142, { segments: 12 }).move(0.0255 * (k > 1 ? 1.15 : 1), k > 1 ? -0.0675 : -0.0445),
        block: new Shape().add(b(-0.014, 0.0235, 0.031, 0.014, 0.0275, 0.05, 0.001), b(-0.016, -0.006, 0.047, 0.016, 0.0275, 0.0495, 0.001)),
      };
    };
    return { small: make(1, 4), big: make(1.5, 3) };
  }

  // ---- The disconnect and the battery unit. ----

  buildSupplies(x) {
    const { box, disc, tube } = Shapes, P = Building.Paint, { z1 } = this, still = new Part(this.root);
    still.put(P.CabinetGray, box(x - 0.13, 1.28, z1, x + 0.13, 1.72, z1 + 0.15, 0.004));
    still.put(P.Tag, box(x - 0.07, 1.36, z1 + 0.15, x + 0.07, 1.44, z1 + 0.1515, 0.0005));
    still.put(P.DialInk, Look.letters('LIFT', x, 1.4, 0.026, z1 + 0.1515, z1 + 0.1522));
    still.put(P.Zinc, tube([[x, 1.72, z1 + 0.07], [x, 2.75, z1 + 0.07]], 0.02, 16));
    this.lever = new Part(this.root);
    this.lever.put(P.BlackSteel, box(0, -0.014, 0, 0.012, 0.014, 0.13, 0.002));
    this.lever.put(P.StopRed, disc(0.014, 0.105, 0.17, { bevel: 0.004 }).move(0.006, 0));
    still.put(P.Zinc, disc(0.022, 0, 0.008).alongX().move(x + 0.13, 1.52, z1 + 0.06));
    this.leverAt = [x + 0.138, 1.52, z1 + 0.06];
    // The battery lowering unit under it, with a lamp for each of its two
    // states.
    still.put(P.MotorPaint, box(x - 0.13, 0.86, z1, x + 0.13, 1.16, z1 + 0.13, 0.004));
    still.put(P.WhitePlastic, box(x - 0.09, 1.02, z1 + 0.13, x + 0.09, 1.12, z1 + 0.1315, 0.0004));
    still.put(P.DialInk, Look.letters('BATTERY', x, 1.095, 0.014, z1 + 0.1315, z1 + 0.1322));
    this.lamps.ready = Look.lamp([0.1, 0.8, 0.25]);
    this.lamps.lowering = Look.lamp([1, 0.45, 0.05]);
    still.put(this.lamps.ready, disc(0.009, z1 + 0.1312, z1 + 0.137).move(x - 0.04, 1.052));
    still.put(this.lamps.lowering, disc(0.009, z1 + 0.1312, z1 + 0.137).move(x + 0.04, 1.052));
    still.put(P.Zinc, tube([[x, 1.16, z1 + 0.05], [x, 1.28, z1 + 0.05]], 0.012, 12));
    this.supplies = { x };
  }

  // ---- As the elevator has it. ----

  pose(lift, eye, { walls = true } = {}) {
    const { hydraulics: y, controller, settings: s } = lift, m = this.motorAt, p = this.pumpAt;
    this.wall.visible = walls;
    this.side.visible = walls && eye[0] > this.x0 - 0.15;
    const level = Math.max(0.001, Math.min(0.66, y.oilLevel));
    this.oil.local = [1, 0, 0, 0, 0, level, 0, 0, 0, 0, 1, 0, 0, this.tankFloor, 0, 1];
    this.oil.visible = y.oilLevel > 0.002;
    const glass = Math.max(0.001, Math.min(0.55, y.oilLevel - this.sightFrom));
    this.sight.local = [1, 0, 0, 0, 0, glass, 0, 0, 0, 0, 1, 0, ...this.sightAt, 1];
    this.sight.visible = y.oilLevel > this.sightFrom + 0.002;

    this.motorSheave.at(...m, this.sheaveZ, -y.motorTurn);
    this.pumpSheave.at(...p, this.sheaveZ, -y.pumpTurn);
    this.chalk.forEach((mark, k) => { const [x, yy, a] = this.onBelt(y.pumpTurn * this.beltRatio + (k * this.beltLength) / 3); mark.at(x, yy, 0, a); });

    for (const [name, { screw, at }] of Object.entries(this.adjusters)) screw.at(at[0], at[1], at[2] + 0.0016 * y.turns[name], 2 * Math.PI * y.turns[name] + 0.35);
    for (const v of this.solenoids) {
      v.lamp.glow = controller.live && controller.coils[v.name] ? 1 : 0;
      v.tag.visible = y.settings.coils[v.name];
    }
    this.gauge.at(this.gaugeAt[0], this.gaugeAt[1], 0, this.gaugeAngle(y.line / Hydraulics.Psi));
    this.manual.at(...this.manualAt, lift.held.manual ? 1.2 : 0);
    const way = y.settings.shutoff ? 0 : -Math.PI / 2, c = Math.cos(way), d = Math.sin(way);
    this.shutoff.local = [c, 0, -d, 0, 0, 1, 0, 0, d, 0, c, 0, ...this.shutoffAt, 1];

    const { cx, face } = this.cabinet;
    this.fine.visible = Math.hypot(eye[0] - cx, eye[1] - 1.4, eye[2] - face) < 14;
    if (this.fine.visible) for (const r of controller.relays) {
      const { armature, block, glow, at, travel } = this.relays[r.name];
      armature.at(at[0], at[1] + travel * r.travel, at[2]);
      glow.glow = r.fed ? 1 : 0;
      block.visible = !!r.forced;
      block.at(at[0], at[1] + travel * r.travel, at[2]);
    }
    const on = s.power ? 0.6 : -0.6;
    this.lever.local = [1, 0, 0, 0, 0, Math.cos(on), -Math.sin(on), 0, 0, Math.sin(on), Math.cos(on), 0, ...this.leverAt, 1];
    this.lamps.ready.glow = s.battery ? 0.9 : 0;
    this.lamps.lowering.glow = lift.contacts.BL ? 1 : 0;
  }

  get unitAt() { return [this.unit.u, 1.45, this.unit.cz + 0.3]; }

  labels(lift) {
    const { u, cz } = this.unit, y = lift.hydraulics, out = [], add = (text, at, tone) => out.push({ text, at, tone });
    add('oil tank', [u + 0.2, 1.42, cz + 0.49]);
    add('oil', [u - 0.2, this.tankFloor + 0.8 * y.oilLevel, cz + 0.48]);
    add('sight glass', [this.sightAt[0], this.sightAt[1] + 0.3, this.sightAt[2]]);
    add('motor, 30 hp', [this.motorAt[0] - 0.12, this.motorAt[1] + 0.1, cz + 0.17]);
    add('screw pump', [this.pumpAt[0] + 0.06, this.pumpAt[1] + 0.04, cz + 0.2]);
    add(y.slipping && y.motor > 5 ? 'V-belts: slipping' : 'V-belts', [this.onBelt(0.25)[0], this.onBelt(0.25)[1], this.sheaveZ + 0.06], y.slipping && y.motor > 5 ? 'open' : undefined);
    add('suction', [this.pumpAt[0], 0.62, cz - 0.06]);
    add('control valve', [this.valveAt[0], this.valveAt[1] - 0.09, cz + 0.41]);
    add('pressure gauge', this.gaugeAt);
    add(y.settings.shutoff ? 'shutoff valve: open' : 'shutoff valve: shut', [this.shutoffAt[0], this.shutoffAt[1] + 0.05, this.shutoffAt[2]], y.settings.shutoff ? undefined : 'open');
    add('silencer', this.silencerAt);
    add(lift.settings.power ? 'disconnect: on' : 'disconnect: off', this.leverAt, lift.settings.power ? undefined : 'open');
    add('battery lowering unit', [this.supplies.x, 0.95, this.z1 + 0.13]);
    add('controller', this.cabinetAt);
    return out;
  }
  valveLabels(lift) {
    const y = lift.hydraulics, out = [];
    for (const [name, { at }] of Object.entries(this.adjusters)) out.push({ text: `${Hydraulics.Adjusters[name].name.toLowerCase()}`, at: [at[0], at[1], at[2] + 0.02] });
    for (const v of this.solenoids) out.push({ text: `${v.name} solenoid${y.settings.coils[v.name] ? ': coil open' : ''}`, at: v.at, tone: y.settings.coils[v.name] ? 'open' : y.solenoids[v.name] ? 'made' : undefined });
    out.push({ text: 'manual lowering', at: this.manualAt }, { text: 'pressure gauge', at: this.gaugeAt });
    return out;
  }
  cabinetLabels() {
    const at = (name) => { const [x, y, z] = this.relays[name].at; return [x, y + 0.02, z + 0.04]; };
    const { cx, face, foot } = this.cabinet;
    return [{ text: 'line contactor', at: at('M') }, { text: 'star contactor', at: at('Y') }, { text: 'delta contactor', at: at('Δ') }, { text: 'control transformer', at: [cx + 0.24, at('M')[1], face + 0.12] },
            { text: 'fuses', at: [cx + 0.37, at('M')[1], face + 0.03] }, { text: 'terminals', at: [cx + 0.1, foot + 0.075, face + 0.02] }, { text: 'safety string relay', at: at('SAF') }, { text: 'inspection relay', at: at('IN') }];
  }
}
