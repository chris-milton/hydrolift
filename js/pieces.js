'use strict';

// What the two selectors' drawings are made of: parts placed in inches, a few
// shapes used over and over, the paints they have in common, and the wheel that
// the tape from the car turns. Angles round an upright are seen from above,
// counterclockwise from the right.
const Pieces = (() => {
  const { box, disc, plate, circle, hull, lathe, Shape } = Shapes;
  const { cos, sin, PI, abs, hypot } = Math;
  const { Inch } = Traction;

  const Paints = {
    Cast: { color: [0.05, 0.051, 0.055], rough: 0.5, metal: 0.3 },
    Molded: { color: [0.026, 0.027, 0.029], rough: 0.42 },
    Browned: { color: [0.43, 0.32, 0.27], metal: 1, rough: 0.36 },
    Polished: { color: [0.72, 0.71, 0.69], metal: 1, rough: 0.2 },
    Lever: { color: [0.42, 0.42, 0.43], metal: 1, rough: 0.46 },
    Engraved: { color: [0.86, 0.86, 0.84], rough: 0.6 },
    Red: { color: [0.62, 0.07, 0.06], rough: 0.5 },
    Rail: { color: [0.62, 0.6, 0.55], metal: 1, rough: 0.42 },
    Dark: { color: [0.004, 0.004, 0.005], rough: 0.9 },
    Frame: { color: [0.03, 0.032, 0.037], rough: 0.36, phantom: true },
    Tape: { color: [0.5, 0.51, 0.53], metal: 1, rough: 0.32 },
  };
  const Glow = [1, 0.5, 0.05];

  class Piece extends Part {
    // In inches, as everything here is.
    put(material, ...shapes) { return super.put(material, ...shapes.map((s) => new Shape().add(s).map((p) => p.map((v) => v * Inch)))); }
    // Moved, and turned about the upright.
    stand(x, y, z, turn = 0) { const c = cos(turn), s = sin(turn); this.local = [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, x * Inch, y * Inch, z * Inch, 1]; return this; }
    // Moved, and turned about an axle along x.
    roll(x, y, z, turn = 0) { const c = cos(turn), s = sin(turn); this.local = [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, x * Inch, y * Inch, z * Inch, 1]; return this; }
    at(x, y, z = 0, turn = 0) { return super.at(x * Inch, y * Inch, z * Inch, turn); }
    // A shape a unit long along x, laid from one point to another.
    span(a, b) {
      const d = b.map((v, i) => (v - a[i]) * Inch), l = hypot(...d) || 1e-9, x = d.map((v) => v / l);
      const u = abs(x[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0];
      const y = [u[1] * x[2] - u[2] * x[1], u[2] * x[0] - u[0] * x[2], u[0] * x[1] - u[1] * x[0]], m = hypot(...y);
      const v = y.map((q) => q / m), w = [x[1] * v[2] - x[2] * v[1], x[2] * v[0] - x[0] * v[2], x[0] * v[1] - x[1] * v[0]];
      this.local = [...d, 0, ...v, 0, ...w, 0, ...a.map((q) => q * Inch), 1];
      return this;
    }
  }
  const turnY = (shape, t) => { const c = cos(t), s = sin(t), f = ([x, y, z]) => [x * c + z * s, y, z * c - x * s]; return shape.map(f, f); };
  // From facing the front to facing up, its top away from the front.
  const lay = (shape) => { const f = ([x, y, z]) => [x, z, -y]; return shape.map(f, f); };
  const upright = (r, y0, y1, x = 0, z = 0, options = {}) => disc(r, y0, y1, { bevel: 0.03, ...options }).alongY().move(x, 0, z);
  const across = (r, x0, x1, y = 0, z = 0, options = {}) => disc(r, x0, x1, { bevel: 0.03, ...options }).alongX().move(0, y, z);
  const deep = (r, z0, z1, x = 0, y = 0, options = {}) => disc(r, z0, z1, { bevel: 0.03, ...options }).move(x, y);
  const block = (x0, y0, z0, x1, y1, z1, bevel = 0.03) => box(x0, y0, z0, x1, y1, z1, bevel);
  const round = (a, r) => [r * cos(a), -r * sin(a)];
  // A section [out from the shaft, up], run round the shaft from one angle to
  // another; `drop` is how far down it bends on the way.
  function sweep(section, from, to, steps, drop = () => 0) {
    const s = new Shape(), n = section.length;
    const angle = (k) => from + ((to - from) * k) / steps;
    const place = ([r, y], a) => [r * cos(a), y - drop(a), -r * sin(a)];
    const way = Shapes.area(section) > 0 ? 1 : -1;
    for (let i = 0; i < n; ++i) {
      const p = section[i], q = section[(i + 1) % n], nr = way * (q[1] - p[1]), ny = -way * (q[0] - p[0]);
      let last = null;
      for (let k = 0; k <= steps; ++k) {
        const a = angle(k), here = [p, q].map((c) => s.vertex(...place(c, a), nr * cos(a), ny, -nr * sin(a)));
        if (last) s.quad(last[0], last[1], here[1], here[0]);
        last = here;
      }
    }
    for (const [a, side] of [[from, -1], [to, 1]]) {
      const ends = section.map((c) => s.vertex(...place(c, a), -side * sin(a), 0, -side * cos(a)));
      for (let i = 1; i + 1 < n; ++i) s.tri(ends[0], ends[i], ends[i + 1]);
    }
    return s;
  }
  // A line through a few points, smoothed.
  const flow = (points, n = 5) => {
    const at = (i) => points[Math.max(0, Math.min(points.length - 1, i))], out = [];
    for (let i = 0; i + 1 < points.length; ++i) {
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      for (let k = 0; k < n; ++k) { const t = k / n; out.push(b.map((v, m) => 0.5 * (2 * v + (c[m] - a[m]) * t + (2 * a[m] - 5 * v + 4 * c[m] - d[m]) * t * t + (3 * v - a[m] - 3 * c[m] + d[m]) * t * t * t))); }
    }
    return [...out, at(points.length - 1)];
  };
  const screw = (r, high = 0.12) => new Shape().add(disc(r, 0, high, { bevel: 0.03, segments: 20 }));
  const slot = (r, high = 0.12) => box(-r * 0.92, -0.025, high - 0.02, r * 0.92, 0.025, high + 0.006, 0.002);
  const hex = (r, high) => plate(circle(0, 0, r, 6, 0.3), 0, high, { crease: 0.1, bevel: 0.03 });

  // What is making contact glows, if it is wanted to.
  const light = (lamp, on) => {
    lamp.plain = lamp.plain || { color: lamp.color, metal: lamp.metal || 0 };
    Object.assign(lamp, on ? { color: Glow, metal: 0, glow: 0.85 } : { ...lamp.plain, glow: 0 });
  };

  // The tape's wheel, on an axle along x, and the tape that comes up from the car
  // over it and goes down again. How big it is, how many of its studs go in the
  // holes of the tape, and where its middle is.
  class TapeWheel {
    constructor(root, fine, r, teeth, [x, high, z]) {
      const { Frame, Tape, Dark } = Paints, w = (this.wheel = new Piece(root));
      Object.assign(this, { r, x, high, z });
      const rim = (r0, r1, x0, x1) => lathe([[r0, x0], [r1, x0], [r1, x1], [r0, x1], [r0, x0]], 72).alongX();
      w.put(Frame, rim(r - 0.75, r - 0.02, -0.5, 0.5), rim(r - 0.55, r + 0.16, -0.62, -0.5), rim(r - 0.55, r + 0.16, 0.5, 0.62), across(1.15, -0.9, 0.9, 0, 0, { bevel: 0.08 }));
      w.put(Look.Paint.Bright, rim(r + 0.1, r + 0.18, -0.6, -0.52), rim(r + 0.1, r + 0.18, 0.52, 0.6), across(0.5, -1.1, 1.1));
      const turned = (a) => { const c = cos(a), s = sin(a); return ([q, y, v]) => [q, y * c - v * s, y * s + v * c]; };
      // An outline [out, wide], stood up along y.
      for (let k = 0; k < 5; ++k) { const f = turned((2 * PI * k) / 5); w.put(Frame, plate(hull([[0.6, 0, 0.7], [r - 0.6, 0, 0.42]], 20), -0.28, 0.28, { bevel: 0.08 }).alongX().map(f, f)); }
      for (let k = 0; k < teeth; ++k) { const f = turned((2 * PI * k) / teeth); w.put(Look.Paint.Bright, disc(0.1, 0, 0.16, { segments: 10, bevel: 0.05 }).alongY().move(0, r - 0.02).map(f, f)); }
      // The tape goes over it, up on the car's side and down on the other.
      const t = (this.tape = new Piece(root)), over = Array.from({ length: 49 }, (_, k) => (PI * k) / 48), face = new Shape();
      for (const [rr, out] of [[r + 0.05, 1], [r + 0.015, -1]]) {
        let last = null;
        for (const a of over) { const here = [-0.42, 0.42].map((q) => face.vertex(q, rr * sin(a), rr * cos(a), 0, out * sin(a), out * cos(a))); if (last) face.quad(last[0], last[1], here[1], here[0]); last = here; }
      }
      t.put(Tape, face.move(x, high, z), block(x - 0.42, 0, z + r + 0.015, x + 0.42, high, z + r + 0.05, 0.005), block(x - 0.42, 0, z - r - 0.05, x + 0.42, high, z - r - 0.015, 0.005));
      const holes = new Shape();
      for (let k = 0; k < Math.floor(high) - 1; ++k) holes.add(disc(0.11, -0.004, 0.004, { segments: 12 }).move(0, k + 0.5));
      this.holes = [1, -1].map((side) => new Piece(fine).put(Dark, new Shape().add(holes)));
    }
    // Turned so far, with so much of the tape gone by, in meters.
    pose(turn, gone) {
      const { x, high, z, r } = this, past = gone / Inch, mod = (a, b) => ((a % b) + b) % b;
      this.wheel.roll(x, high, z, turn);
      this.holes.forEach((t, k) => t.at(x, mod(k ? -past : past, 1), z + (k ? -r - 0.05 : r + 0.05)));
    }
  }

  return { Piece, TapeWheel, Paints, turnY, lay, upright, across, deep, block, round, sweep, flow, screw, slot, hex, light };
})();
