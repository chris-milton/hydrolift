'use strict';

// What the pie plate's and the screw drive's drawings are made of: parts placed
// in inches, a few shapes used over and over, and the paints they have in common. Angles round
// an upright are seen from above, counterclockwise from the right.
const Pieces = (() => {
  const { box, disc, plate, circle, Shape } = Shapes;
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

  return { Piece, Paints, turnY, lay, upright, across, deep, block, round, sweep, flow, screw, slot, hex, light };
})();
