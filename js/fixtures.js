'use strict';

// The signal fixtures: the car's operating panel, from the floor to the ceiling, and at
// the landings the call buttons, the lanterns and, over the first floor's doors, an
// indicator; and the lantern in the jambs of the car's doorway. They are after photographs
// of real ones. The panel has black oval bezels with a round lens at one end and what it is
// for at the other, figures of seven slanted strokes, key switches with their positions
// round them, and the firefighters' switches behind a door of their own. The lanterns are
// brushed plates with thick white arrows.
//
// All of it is flat on a plate and seen from its front, x to the right and y up. What
// lights, and which way a key is turned, is for the building to say, by the elevator's
// own contacts and switches.
const Fixtures = (() => {
  const { box, disc, discAt, plate, rect, roundRect, circle, lathe, Shape } = Shapes;
  const { Paint, lamp } = Look, { Bright, CarStainless, Stainless } = Paint;
  const { cos, sin, PI, hypot, abs, tan, acos, min, max } = Math;

  const Bezel = { color: [0.014, 0.014, 0.016], rough: 0.36 }, Red = { color: [0.42, 0.012, 0.016], rough: 0.34 }, Ink = { color: [0.05, 0.05, 0.065], rough: 0.6 };
  // Satin, so that it is as pale as the light on it even where it has nothing to mirror.
  const Steel = { ...Stainless, metal: 0.62, rough: 0.42 }, SteelClear = { ...CarStainless, metal: 0.62, rough: 0.42 };
  const White = { color: [0.8, 0.8, 0.79], rough: 0.5 }, Black = { color: [0.006, 0.006, 0.008], rough: 0.16 }, RedInk = { color: [0.4, 0.02, 0.02], rough: 0.5 }, Slot = { color: [0.02, 0.02, 0.022], rough: 0.5 };
  // A lens, and the bar over the emergency light, with nothing lit behind them.
  const LensOff = [0.5, 0.52, 0.57], Lit = [1, 0.36, 0.04], Segment = [1, 0.055, 0.035], Diffuser = [0.68, 0.68, 0.7];

  // ---- Lettering: engraved, or filled with paint, so flat, each letter a pen's strokes. ----

  // The pen's way, in letters one high: straight on from point to point, or round part of
  // an oval, by its middle, half its width and height, and from which angle to which.
  const round = (x, y, rx, ry, from, to) => Array.from({ length: Math.ceil(abs(to - from) / 24) + 1 }, (_, k, a = Math.ceil(abs(to - from) / 24)) => { const t = ((from + ((to - from) * k) / a) * PI) / 180; return [x + rx * cos(t), y + ry * sin(t)]; });
  const Letters = {
    A: [0.66, [[0, 0], [0.33, 1], [0.66, 0]], [[0.12, 0.33], [0.54, 0.33]]], B: [0.58, [[0, 0], [0, 1], ...round(0.31, 0.76, 0.22, 0.24, 90, -90), [0, 0.52]], [[0.3, 0.52], ...round(0.33, 0.26, 0.25, 0.26, 90, -90), [0, 0]]],
    C: [0.64, round(0.34, 0.5, 0.34, 0.5, 48, 312)], D: [0.62, [[0, 0], [0, 1], ...round(0.25, 0.5, 0.37, 0.5, 90, -90), [0, 0]]],
    E: [0.5, [[0.5, 1], [0, 1], [0, 0], [0.5, 0]], [[0, 0.52], [0.44, 0.52]]], F: [0.48, [[0.48, 1], [0, 1], [0, 0]], [[0, 0.52], [0.42, 0.52]]],
    G: [0.67, [...round(0.34, 0.5, 0.34, 0.5, 48, 318), [0.66, 0.26], [0.66, 0.47], [0.38, 0.47]]], H: [0.6, [[0, 0], [0, 1]], [[0.6, 0], [0.6, 1]], [[0, 0.52], [0.6, 0.52]]],
    I: [0, [[0, 0], [0, 1]]], K: [0.58, [[0, 0], [0, 1]], [[0.56, 1], [0, 0.4]], [[0.2, 0.6], [0.58, 0]]], L: [0.46, [[0, 1], [0, 0], [0.46, 0]]],
    M: [0.74, [[0, 0], [0, 1], [0.37, 0.14], [0.74, 1], [0.74, 0]]], N: [0.6, [[0, 0], [0, 1], [0.6, 0], [0.6, 1]]], O: [0.72, round(0.36, 0.5, 0.36, 0.5, 0, 360)],
    P: [0.55, [[0, 0], [0, 1], ...round(0.3, 0.74, 0.25, 0.26, 90, -90), [0, 0.48]]], R: [0.57, [[0, 0], [0, 1], ...round(0.3, 0.74, 0.25, 0.26, 90, -90), [0, 0.48]], [[0.3, 0.48], [0.57, 0]]],
    S: [0.55, [...round(0.28, 0.745, 0.25, 0.255, 25, 270), ...round(0.28, 0.245, 0.27, 0.245, 90, -155)]], T: [0.56, [[0, 1], [0.56, 1]], [[0.28, 1], [0.28, 0]]],
    U: [0.6, [[0, 1], ...round(0.3, 0.3, 0.3, 0.3, 180, 360), [0.6, 1]]], V: [0.64, [[0, 1], [0.32, 0], [0.64, 1]]], W: [0.92, [[0, 1], [0.23, 0], [0.46, 0.9], [0.69, 0], [0.92, 1]]],
    X: [0.6, [[0, 0], [0.6, 1]], [[0, 1], [0.6, 0]]], Y: [0.62, [[0, 1], [0.31, 0.46], [0.62, 1]], [[0.31, 0.46], [0.31, 0]]],
    0: [0.54, round(0.27, 0.5, 0.27, 0.5, 0, 360)], 1: [0.22, [[0, 0.8], [0.2, 1], [0.2, 0]]], 2: [0.54, [...round(0.27, 0.72, 0.26, 0.28, 165, -25), [0, 0], [0.54, 0]]],
    3: [0.54, [...round(0.26, 0.755, 0.24, 0.245, 150, -90), ...round(0.26, 0.255, 0.27, 0.255, 90, -150)]], 4: [0.56, [[0.42, 0], [0.42, 1], [0, 0.3], [0.56, 0.3]]],
    5: [0.54, [[0.48, 1], [0.09, 1], ...round(0.26, 0.32, 0.27, 0.32, 135, -150)]], 6: [0.55, round(0.28, 0.3, 0.27, 0.3, 0, 360), [...round(0.28, 0.5, 0.27, 0.5, 48, 180), [0.01, 0.3]]],
    7: [0.52, [[0, 1], [0.52, 1], [0.16, 0]]], 8: [0.54, round(0.27, 0.75, 0.23, 0.25, 0, 360), round(0.27, 0.25, 0.27, 0.25, 0, 360)], 9: [0.54, round(0.27, 0.7, 0.27, 0.3, 0, 360), round(0.27, 0.5, 0.27, 0.5, 0, -130)],
    '.': [0, [[0, 0], [0, 0.02]]], ',': [0, [[0, 0.03], [-0.04, -0.12]]], '’': [0, [[0, 1], [0, 0.78]]],
  };
  // A stroke so wide along those points. Where it turns hard it is squared off, and where
  // it bends the two sides follow.
  const stroke = (s, path, half, z) => {
    const points = path.filter((p, k) => !k || hypot(p[0] - path[k - 1][0], p[1] - path[k - 1][1]) > 1e-7);
    const way = points.slice(1).map((p, k) => { const [x, y] = [p[0] - points[k][0], p[1] - points[k][1]], l = hypot(x, y); return [x / l, y / l]; });
    const end = (k, d, out) => { const [x, y] = points[k]; return [[x + d[0] * out - d[1] * half, y + d[1] * out + d[0] * half], [x + d[0] * out + d[1] * half, y + d[1] * out - d[0] * half]]; };
    const vertex = ([x, y]) => s.vertex(x, y, z, 0, 0, 1);
    let from = end(0, way[0], -half).map(vertex);
    way.forEach((d, k) => {
      const next = way[k + 1], turn = next ? acos(max(-1, min(1, d[0] * next[0] + d[1] * next[1]))) : PI;
      let to;
      if (turn < 0.75) {
        const m = [d[0] + next[0], d[1] + next[1]], l = hypot(...m), [x, y] = points[k + 1], w = half / cos(turn / 2);
        to = [[x - (m[1] / l) * w, y + (m[0] / l) * w], [x + (m[1] / l) * w, y - (m[0] / l) * w]].map(vertex);
      } else to = end(k + 1, d, half * (next ? min(1, tan(turn / 2)) : 1)).map(vertex);
      s.quad(from[0], from[1], to[1], to[0]);
      from = turn < 0.75 || !next ? to : end(k + 1, next, -half * min(1, tan(turn / 2))).map(vertex);
    });
  };
  const Between = 0.24, Space = 0.42;
  const wide = (text, pen) => [...text].reduce((sum, c, k) => sum + (c === ' ' ? Space : Letters[c][0] + pen + (k ? Between : 0)), 0);
  // Words about that place, so high, with a pen so wide for their height; squeezed across
  // if they are to be narrower than they would be.
  const words = (text, x, y, high, z, { pen = 0.13, most = Infinity } = {}) => {
    const s = new Shape(), k = high / (1 + pen), long = wide(text, pen), squeeze = min(1, most / (long * k));
    let at = -long / 2 + pen / 2;
    [...text].forEach((c, i) => {
      if (c === ' ') { at += Space; return; }
      if (i) at += Between;
      const [across, ...paths] = Letters[c];
      for (const path of paths) stroke(s, path.map(([a, b]) => [x + (at + a) * k * squeeze, y + (b - 0.5) * k]), (pen * k) / 2, z);
      at += across + pen;
    });
    return s;
  };
  // Words round a circle, their middle at that angle: over the top with their feet
  // toward the middle, or along the bottom with their heads to it.
  const arched = (text, x, y, r, middle, high, z, { pen = 0.15, under = false } = {}) => {
    const s = new Shape(), k = high / (1 + pen), long = wide(text, pen), way = under ? 1 : -1;
    let at = -long / 2 + pen / 2;
    [...text].forEach((c, i) => {
      if (c === ' ') { at += Space; return; }
      if (i) at += Between;
      const [across, ...paths] = Letters[c], a = (middle * PI) / 180 + (way * (at + across / 2) * k) / r, tilt = a + (under ? PI / 2 : -PI / 2);
      for (const path of paths) stroke(s, path.map(([u, v]) => { const p = (u - across / 2) * k, q = (v - 0.5) * k; return [x + r * cos(a) + p * cos(tilt) - q * sin(tilt), y + r * sin(a) + p * sin(tilt) + q * cos(tilt)]; }), (pen * k) / 2, z);
      at += across + pen;
    });
    return s;
  };

  // ---- Figures of seven strokes, leaning a little, and the arrow beside them. ----

  const Strokes = { a: [[0, 1], [1, 1]], b: [[1, 1], [1, 0]], c: [[1, 0], [1, -1]], d: [[0, -1], [1, -1]], e: [[0, 0], [0, -1]], f: [[0, 1], [0, 0]], g: [[0, 0], [1, 0]] };
  const Figures = ['bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg'];
  // One stroke, pointed at either end, with a hair's gap to the next.
  const bar = (p, q, half, gap, z) => {
    const d = [q[0] - p[0], q[1] - p[1]], l = hypot(...d), [u, v] = [d[0] / l, d[1] / l], at = (a, b) => [p[0] + u * a - v * b, p[1] + v * a + u * b];
    return plate([at(gap, 0), at(gap + half, -half), at(l - gap - half, -half), at(l - gap, 0), at(l - gap - half, half), at(gap + half, half)], z, z + 0.0004, { bevel: 0 });
  };
  const figure = (n, x, y, high, z) => {
    const w = 0.29 * high, h = high / 2, lean = 0.17, place = ([a, b]) => [x + (a - 0.5) * 2 * w + b * h * lean, y + b * h];
    return [...Figures[n - 1]].map((name) => bar(...Strokes[name].map(place), 0.042 * high, 0.012 * high, z));
  };
  const arrow = (way, x, y, high, z) => {
    const h = high / 2, w = 0.36 * high, t = 0.042 * high, on = (points) => plate(way > 0 ? points : points.map(([a, b]) => [a, -b]), z, z + 0.0004, { bevel: 0 }).move(x, y);
    const barb = (s) => on([[s * 1.35 * t, h - 0.02 * high], [s * w, 0.04 * high], [s * w, -0.09 * high], [s * 1.35 * t, h - 0.19 * high]]);
    return [on([[-t, -h], [t, -h], [t, h], [-t, h]]), barb(-1), barb(1)];
  };

  // ---- What the plates are made up of. ----

  // The other way round, for a plate that is seen from the landing.
  const about = (x, y, z) => (shape) => { const f = ([a, b, c]) => [-a, b, -c]; return shape.map(f, f).move(x, y, z); };
  // Turned in its own plane, there, with its front to the car or to the landing.
  const turned = (part, [x, y, z], turn, facing = 1) => { const c = cos(turn), s = sin(turn); part.local = [facing * c, s, 0, 0, -facing * s, c, 0, 0, 0, 0, facing, 0, x, y, z, 1]; };

  // Things put on a plate whose face is so deep, by way of `place` if it stands elsewhere.
  class Plate {
    constructor(part, f, place = (s) => s) { Object.assign(this, { part, f, place }); }
    put(material, ...shapes) { this.part.put(material, ...shapes.map(this.place)); return this; }
    words(text, x, y, high, material = White, options = {}) { return this.put(material, words(text, x, y, high, this.f + (options.up ?? 0.0016), options)); }
    // A sign, black or red, with its lines of words.
    sign(x, y, w, h, lines, { high = 0.008, step = 1.45 * high, material = Bezel, ...options } = {}) {
      this.put(material, plate(roundRect(x - w / 2, y - h / 2, x + w / 2, y + h / 2, 0.0025, 4), this.f - 0.0003, this.f + 0.0012, { bevel: 0.0003 }));
      lines.forEach((text, k) => this.words(text, x, y + ((lines.length - 1) / 2 - k) * step, high, White, { up: 0.0014, most: w - 0.008, ...options }));
      return this;
    }
    // A bezel, and in its right end the lens of a button, with what is written on it.
    pill(x, y, lens, on, { material = Bezel, ink = Ink } = {}) {
      const { f } = this, bx = x + Fixtures.Lens, W = Fixtures.PillWide / 2, H = Fixtures.PillHigh / 2;
      this.put(material, plate(roundRect(x - W, y - H, x + W, y + H, H - 0.0001, 10), f - 0.0003, f + 0.0016, { bevel: 0.0006 }), lathe([[0.0148, f + 0.0014], [0.0186, f + 0.0014], [0.0181, f + 0.0032], [0.0158, f + 0.0032], [0.0148, f + 0.0022]], 32).move(bx, y));
      this.put(lens, discAt(bx, y, 0.0149, f, f + 0.0034, { bevel: 0.0008, segments: 32 }));
      const lines = [on].flat(), high = lines.length > 1 ? 0.0033 : lines[0].length > 1 ? 0.0039 : 0.0125;
      lines.forEach((text, k) => this.words(text, bx, y + ((lines.length - 1) / 2 - k) * 1.42 * high, high, ink, { up: 0.0036, pen: lines[0].length > 1 ? 0.12 : 0.09, most: 0.023 }));
      return this;
    }
    // What it is for, in the bezel's other end.
    legend(x, y, ...shapes) { return this.put(White, ...shapes.map((s) => s.move(x - 0.0195, y + 0.0045, this.f + 0.0017))); }
    // A lock's barrel, and round it where the key can stand.
    lock(x, y, { ring = 0, material = Bezel, r = 0.0085, marks = [] } = {}) {
      const { f } = this;
      if (ring) this.put(material, discAt(x, y, ring, f - 0.0003, f + 0.0014, { bevel: 0.0004, segments: 32 }));
      this.put(Bright, lathe([[0, f + 0.0032], [0.0048, f + 0.0032], [0.0052, f + 0.0026], [0.0064, f + 0.0026], [r - 0.0004, f + 0.0042], [r, f + 0.0036], [r, f]].reverse(), 28).move(x, y));
      for (const [text, angle, under] of marks) this.put(White, arched(text, x, y, (ring + r) / 2 + 0.0003, angle, 0.0036, f + 0.0016, { under }));
      return this;
    }
    // A round lens in a red ring, with a firefighter's hat on it.
    jewel(x, y, lens) {
      const { f } = this, hat = [[-0.0092, -0.0044], [0.0092, -0.0044], [0.0088, -0.0026], [0.0056, -0.001], [0.0046, 0.0034], [0.0016, 0.0058], [-0.002, 0.0058], [-0.005, 0.0032], [-0.0056, -0.0012], [-0.0088, -0.0028]];
      this.put(Red, lathe([[0.0142, f], [0.021, f], [0.0204, f + 0.0036], [0.016, f + 0.0036], [0.0142, f + 0.0024]], 32).move(x, y));
      this.put(lens, discAt(x, y, 0.0144, f, f + 0.003, { bevel: 0.0008, segments: 32 }));
      const s = new Shape();
      stroke(s, [...hat, hat[0]].map(([a, b]) => [x + a, y + b]), 0.00045, f + 0.0032);
      stroke(s, [[x - 0.0056, y - 0.0012], [x + 0.0056, y - 0.001]], 0.0004, f + 0.0032);
      return this.put(RedInk, s);
    }
    // The dark glass over an indicator's figures and arrow.
    glass(x, y, w, h) { return this.put(Black, box(x - w / 2, y - h / 2, this.f - 0.0004, x + w / 2, y + h / 2, this.f + 0.0008, 0.0003)); }
    // Holes to be heard through.
    grille(x, y, r, rings) {
      const s = new Shape(), { f } = this;
      for (let k = 0; k <= rings; ++k) for (let j = 0, n = k ? 6 * k : 1; j < n; ++j) {
        const a = (2 * PI * j) / n + 0.3 * k, [cx, cy] = [x + ((k * r) / rings) * cos(a), y + ((k * r) / rings) * sin(a)], ring = Array.from({ length: 8 }, (_, i) => s.vertex(cx + 0.0019 * cos((PI * i) / 4), cy + 0.0019 * sin((PI * i) / 4), f + 0.0003, 0, 0, 1));
        for (let i = 1; i < 7; ++i) s.tri(ring[0], ring[i], ring[i + 1]);
      }
      return this.put(Slot, s);
    }
  }
  // A key's slot, and the key, which is only in it while it is turned.
  class Key {
    constructor(parent, at, facing = 1) {
      Object.assign(this, { at, facing, part: new Part(parent) });
      this.part.put(Slot, box(-0.0007, -0.0042, 0.0031, 0.0007, 0.0042, 0.0035, 0.0001));
      this.key = new Part(this.part).put(Bright, box(-0.0011, -0.0036, 0.003, 0.0011, 0.0036, 0.017, 0.0003), plate(roundRect(-0.0095, 0.0155, 0.0095, 0.036, 0.007, 6), -0.0011, 0.0011, { bevel: 0.0004, holes: [circle(0, 0.0305, 0.0022, 12)] }).alongX().turnZ(PI));
      this.turn(0);
    }
    turn(degrees, inserted = degrees !== 0) { turned(this.part, this.at, (degrees * PI) / 180, this.facing); this.key.visible = inserted; }
  }

  // What is drawn on the bezels, about their own middles.
  const tip = (x, way, h = 0.0066) => plate([[x + way * h, 0], [x, 0.0062], [x, -0.0062]], 0, 0.0003, { bevel: 0 });
  const post = (h = 0.0064) => plate(rect(-0.0009, -h, 0.0009, h), 0, 0.0003, { bevel: 0 });
  const Signs = {
    opens: () => [tip(-0.0042, -1), post(), tip(0.0042, 1)], closes: () => [tip(-0.0108, 1), post(), tip(0.0108, -1)],
    up: () => [plate([[-0.0068, -0.0052], [0.0068, -0.0052], [0, 0.0072]], 0, 0.0003, { bevel: 0 })], down: () => [plate([[-0.0068, 0.0052], [0, -0.0072], [0.0068, 0.0052]], 0, 0.0003, { bevel: 0 })],
    star: (x) => [plate(Array.from({ length: 10 }, (_, k) => { const r = k % 2 ? 0.0032 : 0.0078, a = PI / 2 + (k * PI) / 5; return [x + r * cos(a), r * sin(a)]; }), 0, 0.0003, { bevel: 0 })],
    bell: () => [plate([[-0.0072, -0.0044], [0.0072, -0.0044], [0.0052, -0.0016], [0.0046, 0.0036], [0.0022, 0.0062], [0, 0.0074], [-0.0022, 0.0062], [-0.0046, 0.0036], [-0.0052, -0.0016]], 0, 0.0003, { bevel: 0 }), plate(circle(0, -0.0058, 0.0017, 10), 0, 0.0003, { bevel: 0 })],
    phone: () => [plate([[0.0034, 0.0078], [0.0006, 0.0076], [-0.0026, 0.005], [-0.004, 0], [-0.0026, -0.005], [0.0006, -0.0076], [0.0034, -0.0078], [0.0044, -0.0046], [0.0014, -0.0036], [-0.0004, -0.0024], [-0.001, 0], [-0.0004, 0.0024], [0.0014, 0.0036], [0.0044, 0.0046]], 0, 0.0003, { bevel: 0 })],
  };

  // The indicator: whichever floor's figure, and either way's arrow, each a part of its own
  // that is only there while it is lit.
  const indicator = (parent, parts, floors, [x, y, z], high, place = (s) => s) => {
    const red = (...shapes) => { const m = lamp(Segment); m.glow = 1; return new Part(parent).put(m, ...shapes.map(place)); };
    parts.floors = Array.from({ length: floors }, (_, k) => red(...figure(k + 1, x + 0.86 * high, y, high, z)));
    parts.up = red(...arrow(1, x - 0.86 * high, y, 1.12 * high, z));
    parts.down = red(...arrow(-1, x - 0.86 * high, y, 1.12 * high, z));
    return parts;
  };

  return class Fixtures {
    static PillWide = 0.081;
    static PillHigh = 0.0395;
    static Lens = 0.0195;
    static LensOff = LensOff;
    static Lit = Lit;
    static Fire = [1, 0.12, 0.05];
    static Up = [0.95, 0.97, 0.86];
    static Down = [1, 0.1, 0.05];
    static White = [0.6, 0.61, 0.62];  // a lantern's arrow, unlit
    static words = words;

    // ---- In the car. ----

    // On the return beside its door: how far across its middle is, and the depth of the
    // cab's front, whose own small panel it takes the place of.
    static HalfWide = 0.17;
    static Thick = 0.016;
    constructor(car, x, z, stops, capacity) {
      const W = Fixtures.HalfWide, foot = 0.03, head = Cab.Height - 0.03, f = z + Fixtures.Thick, panel = (this.panel = new Part(car).at(x, 0));
      panel.airy = true;
      this.x = x;
      this.f = f;
      this.lamps = {};
      this.keys = {};
      this.where = {};
      const on = new Plate(panel, f), lens = (name, color = LensOff) => (this.lamps[name] = lamp(color)), mark = (name, a, b) => { this.where[name] = [x + a, b, f + 0.004]; };
      const key = (name, a, b, deep = f, parent = panel) => { this.keys[name] = new Key(parent, [a, b, deep]); mark(name, a, b); };

      // Its plate, with the firefighters' door let into it, hung on the right.
      const door = { x0: -0.104, x1: 0.108, y0: 1.33, y1: 1.569 }, gap = 0.0009;
      // See-through, it is drawn clear instead, and what is behind the door left out.
      const both = (parent, ...shapes) => { this.solid.push(new Part(parent).put(Steel, ...shapes)); this.clear.push(new Part(parent).put(SteelClear, ...shapes)); };
      this.solid = [];
      this.clear = [];
      both(panel, plate(rect(-W, foot, W, head), z, f, { bevel: 0.0012, holes: [rect(door.x0, door.y0, door.x1, door.y1)] }));
      this.door = new Part(panel);
      this.cabinet = new Part(panel);
      this.hinge = [door.x1 - gap, f - 0.0012];
      const own = new Plate(this.door, 0.0012, (s) => s.move(-this.hinge[0], 0, 0));
      both(this.door, box(door.x0 + gap, door.y0 + gap, -0.0012, door.x1 - gap, door.y1 - gap, 0.0012, 0.0003).move(-this.hinge[0], 0, 0));
      own.words('FIREFIGHTERS’', 0, 1.5465, 0.0165, RedInk, { up: 0.0002, pen: 0.09 });
      own.words('OPERATION', 0, 1.5255, 0.0165, RedInk, { up: 0.0002, pen: 0.09 });
      own.lock(-0.0755, 1.4495, { r: 0.0115 });
      new Key(this.door, [-0.0755 - this.hinge[0], 1.4495, 0.0012]);
      mark('firefighters', 0, 1.45);
      // Behind it: phase II's key, and the button that drops the calls.
      const back = z + 0.0036, inside = new Plate(this.cabinet, back);
      inside.put(Slot, box(door.x0, door.y0, z + 0.0006, door.x1, door.y1, z + 0.001, 0)).put(Steel, box(door.x0 + 0.002, door.y0 + 0.002, z + 0.001, door.x1 - 0.002, door.y1 - 0.002, back, 0.0003));
      inside.words('FIRE OPERATION', 0.002, 1.5495, 0.0078, RedInk, { up: 0.0002 });
      inside.lock(0.002, 1.4955, { ring: 0.024, material: Red, r: 0.0095, marks: [['OFF', 135], ['HOLD', 90], ['ON', 45]] });
      key('fire2', 0.002, 1.4955, back, this.cabinet);
      inside.pill(0.002, 1.4355, lens('cancel'), ['CALL', 'CANCEL']);
      inside.words('CANCEL', 0.002 - 0.0185, 1.4355, 0.0048, White, { up: 0.0018 });
      mark('cancel', 0.002, 1.4355);
      inside.sign(0.002, 1.3745, 0.16, 0.046, ['TO SEND CAR, PRESS A FLOOR,', 'THEN HOLD DOOR CLOSE UNTIL SHUT.', 'TO OPEN, HOLD DOOR OPEN.'], { high: 0.0052, step: 0.0105 });

      // From the top, which is lower than the doorway's: which car it is, the indicator, the
      // emergency light and the hat.
      on.sign(0.005, 1.9375, 0.103, 0.034, ['ELEVATOR NO. 1'], { high: 0.0125, pen: 0.12 });
      on.glass(0.003, 1.865, 0.176, 0.088);
      this.sign = indicator(panel, {}, stops, [0.003, 1.865, f + 0.0009], 0.066);
      mark('indicator', 0.003, 1.865);
      const light = this.lamps.emergency = lamp(Diffuser);
      on.put(Bezel, plate(roundRect(-0.0865, 1.726, 0.0925, 1.794, 0.004, 4), f - 0.0003, f + 0.0003, { bevel: 0 }));
      panel.put(light, plate(roundRect(-0.0855, 1.727, 0.0915, 1.793, 0.0035, 4), f, f + 0.0012, { bevel: 0.0004 }));
      mark('emergency', 0.003, 1.76);
      on.jewel(0.003, 1.647, lens('hat'));
      mark('hat', 0.003, 1.647);

      // The key switches.
      const row = 1.24;
      [['light', -0.0757, [['OFF', 90], ['ON', 0], ['LIGHT', -90, true]]], ['fan', -0.0242, [['OFF', 90], ['LOW', 180], ['HIGH', 0], ['FAN', -90, true]]], ['independent', 0.0285, [['OFF', 90], ['ON', 0], ['IND SVC', -90, true]]], ['access', 0.0795, [['ON', 180], ['OFF', 0], ['ACCESS ENABLE', -90, true]]]]
        .forEach(([name, a, marks]) => { on.lock(a, row, { ring: 0.0208, r: 0.0093, marks }); key(name, a, row); });

      // The floors' buttons, two and two from the first up, the main floor with its
      // star; under them the doors', the alarm, the stop switch and the telephone. The alarm
      // and the stop switch are 35 in. up, the least that is allowed.
      const left = -0.0567, right = 0.0567, pitch = 0.047, low = 0.983, digit = (text, a = 0) => words(text, a, 0, 0.015, 0, { pen: 0.17 });
      for (let k = 0; k < stops; ++k) {
        const a = k % 2 ? right : left, b = low + pitch * (k >> 1), n = String(k + 1);
        on.pill(a, b, lens(`car${n}`), n);
        if (k) on.legend(a, b, digit(n)); else on.legend(a, b, ...Signs.star(-0.0055), digit(n, 0.0072));
        mark(`car${n}`, a + Fixtures.Lens, b);
      }
      on.pill(left, low - pitch, lens('doorOpen'), ['DOOR', 'OPEN']).legend(left, low - pitch, ...Signs.opens());
      on.pill(right, low - pitch, lens('doorClose'), ['DOOR', 'CLOSE']).legend(right, low - pitch, ...Signs.closes());
      on.pill(left, low - 2 * pitch, lens('alarm'), 'ALARM', { material: Red, ink: RedInk }).legend(left, low - 2 * pitch, ...Signs.bell());
      on.put(Bezel, plate(roundRect(right - 0.0405, low - 2 * pitch - 0.01975, right + 0.0405, low - 2 * pitch + 0.01975, 0.0196, 10), f - 0.0003, f + 0.0012, { bevel: 0.0005 }));
      on.words('STOP', right - 0.02, low - 2 * pitch, 0.0088, White, { up: 0.0014, pen: 0.17 });
      on.lock(right + Fixtures.Lens, low - 2 * pitch, { ring: 0.0199, material: Red, r: 0.0085, marks: [['RUN', 180], ['STOP', 0]] });
      key('stop', right + Fixtures.Lens, low - 2 * pitch);
      on.pill(left, low - 3 * pitch, lens('phone'), ['PUSH', 'TO', 'CALL']).legend(left, low - 3 * pitch, ...Signs.phone());
      on.sign(0.0555, low - 3 * pitch - 0.0065, 0.098, 0.029, ['WHEN FLASHING', 'HELP IS ON THE WAY'], { high: 0.0062, step: 0.0105 });
      for (const [name, a, b] of [['doorOpen', left, 1], ['doorClose', right, 1], ['alarm', left, 2], ['phone', left, 3]]) mark(name, a + Fixtures.Lens, low - b * pitch);
      // And what the telephone is heard through, and what the car may carry.
      on.grille(0.0005, 0.69, 0.046, 5);
      mark('speaker', 0.0005, 0.69);
      on.sign(0, 0.531, 0.098, 0.029, ['CAPACITY', `${capacity} LBS.`], { high: 0.0062, step: 0.0105 });
      this.keys.light.turn(-90, false);
      this.openDoor(false);
    }
    openDoor(open) {
      const [x, z] = this.hinge, a = open ? 1.95 : 0, c = cos(a), s = sin(a);
      this.door.local = [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, x, 0, z, 1];
    }

    // As the elevator has it: its buttons' lamps, the floor and the way its relays or its
    // computer give, and its keys as they are turned.
    pose(lift, supply, clear) {
      const { settings: s, contacts: c } = lift, { lamps, keys } = this;
      for (const name of Object.keys(lamps)) if (name in lift.callRelays || ['doorOpen', 'doorClose', 'cancel'].includes(name)) Fixtures.light(lamps[name], lift.lit(name));
      Fixtures.light(lamps.hat, c.FS, Fixtures.Fire);
      Fixtures.light(lamps.emergency, !s.power, [1, 0.97, 0.88], Diffuser);
      Fixtures.show(this.sign, lift, supply);
      keys.independent.turn(s.mode === 'independent' ? -90 : 0);
      keys.access.turn(s.mode.startsWith('access') ? 90 : -90, s.mode.startsWith('access'));
      keys.stop.turn(s.carStop ? -90 : 90, s.carStop);
      const open = c.FS || s.fire2 !== 'off';
      this.openDoor(open);
      this.cabinet.visible = open || !clear;
      for (const part of this.solid) part.visible = !clear;
      for (const part of this.clear) part.visible = clear;
      keys.fire2.turn({ off: 45, hold: 0, on: -45 }[s.fire2], open);
    }
    static show(sign, lift, supply) {
      sign.floors.forEach((part, k) => { part.visible = !!(supply && lift.indicated(k)); });
      sign.up.visible = !!(supply && lift.goingUp);
      sign.down.visible = !!(supply && lift.goingDown);
    }
    static light(of, on, lit = Lit, off = LensOff) {
      of.color = on ? lit : off;
      of.glow = on ? 1 : 0;
    }

    // ---- At a landing. ----

    // The buttons beside the door, on the lobby's wall: up over down, whichever there are.
    // The first floor's has the fire service key over them. Gives back the lamp of
    // each, the key and the hat's lamp.
    static hall(walls, x, y, z, calls, main) {
      // Not less than hides the scene's own plate.
      const high = max(0.25, 0.124 + 0.047 * calls.length + (main ? 0.107 : 0)), place = about(x, y, z), on = new Plate(walls, 0.0085, place), top = high / 2, out = { lamps: [] };
      on.put(Steel, box(-0.058, -high / 2, -0.001, 0.058, high / 2, 0.0085, 0.0012));
      let v = top - 0.035;
      if (main) {
        out.hat = lamp(LensOff);
        on.jewel(0, v, out.hat);
        v -= 0.052;
        on.lock(0, v, { ring: 0.0235, material: Red, r: 0.0093, marks: [['RESET', 145], ['OFF', 90], ['ON', 40], ['FIRE SERVICE', -90, true]] });
        out.key = new Key(walls, [x, y + v, z - 0.0085], -1);
        v -= 0.028;
      } else v = top;
      // What there is of buttons, midway from there to the sign.
      v = (v - top + 0.073) / 2 + 0.0235 * (calls.length - 1);
      for (const name of calls) {
        const lens = lamp(LensOff), way = name.endsWith('U') ? 'up' : 'down';
        on.pill(0, v, lens, '').legend(0, v, ...Signs[way]());
        out.lamps.push({ name, lamp: lens });
        v -= 0.047;
      }
      on.sign(0, -top + 0.047, 0.09, 0.052, ['IN CASE OF FIRE', 'DO NOT USE', 'ELEVATOR.', 'USE STAIRS.'], { high: 0.0058, step: 0.0108 });
      return out;
    }

    // The first floor's indicator, over its door.
    static overDoor(walls, y, z, floors) {
      const f = 0.01, place = about(0, y, z), on = new Plate(walls, f, place);
      on.put(Steel, box(-0.12, -0.07, -0.001, 0.12, 0.07, f, 0.0014));
      on.glass(0, 0, 0.176, 0.088);
      return indicator(walls, {}, floors, [0, 0, f + 0.0009], 0.066, place);
    }

    // A lantern: a brushed plate, standing up, with a screw at either end, and on it a
    // thick white arrow for either way the car can go on, up over down. Gives back their
    // lamps. Its face is so far out from what it is on and its back so deep in it, the
    // arrows so thick, and the screws' heads so much of their usual height.
    static arrows(part, ways, w, place, { f = 0.0035, deep = 0.001, thick = 0.085 * w, screw = 1 } = {}) {
      const on = new Plate(part, f, place), pitch = 1.38 * w, high = pitch * ways.length + 0.62 * w, half = 0.385 * w, r = 0.045 * w, out = {};
      on.put(Steel, box(-w / 2, -high / 2, -deep, w / 2, high / 2, f, Math.min(0.0008, 0.6 * f)));
      for (const s of [-1, 1]) {
        const y = s * (high / 2 - 0.27 * w);
        on.put(Bright, lathe([[0, f - 0.0003], [0.05 * w, f - 0.0003], [0.047 * w, f + 0.012 * w * screw], [0.03 * w, f + 0.024 * w * screw], [0, f + 0.028 * w * screw]], 20, 0.5).move(0, y)).put(Slot, plate(circle(0, y, 0.017 * w, 6), f + 0.0265 * w * screw, f + 0.0285 * w * screw, { bevel: 0 }));
      }
      ways.forEach((way, k) => {
        const y = (0.5 * (ways.length - 1) - k) * pitch, s = way === 'up' ? 1 : -1, tall = 0.37 * w, corners = [[-half, -tall * s], [half, -tall * s], [0, tall * s]];
        // Each corner rounded, about a middle as far in from both sides.
        const round = corners.flatMap((p, i) => {
          const [a, b] = [corners[(i + 2) % 3], corners[(i + 1) % 3]].map((q) => { const l = hypot(q[0] - p[0], q[1] - p[1]); return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; });
          const m = [a[0] + b[0], a[1] + b[1]], l = hypot(...m), lean = acos(max(-1, min(1, a[0] * b[0] + a[1] * b[1]))) / 2, d = r / sin(lean), c = [p[0] + (m[0] / l) * d, p[1] + (m[1] / l) * d];
          const foot = (v) => { const t = r / tan(lean); return Math.atan2(p[1] + v[1] * t - c[1], p[0] + v[0] * t - c[0]); };
          let from = foot(a), to = foot(b);
          while (to - from > PI) to -= 2 * PI;
          while (to - from < -PI) to += 2 * PI;
          return Array.from({ length: 7 }, (_, j) => { const t = from + ((to - from) * j) / 6; return [c[0] + r * cos(t), c[1] + r * sin(t) + y]; });
        });
        out[way] = lamp(Fixtures.White);
        on.put(out[way], plate(s > 0 ? round : round.reverse(), f - 0.0003, f + thick, { bevel: 0.26 * thick }));
      });
      return out;
    }
    static lantern(walls, x, y, z, ways) { return Fixtures.arrows(walls, ways, 0.115, about(x, y, z)); }

    // The one that rides with the car: in either jamb of its doorway, so that whoever waits
    // sees one as its door opens, and whoever is in it sees the other. Each is let into the
    // jamb, no wider than that is deep, with its plate and its arrows all but flush: nothing
    // stands out into the doorway or the car. z1 is the back of the car's front.
    static riding(car, z1) {
      const part = new Part(car), w = 0.07, z = z1 - 0.0405, y = 1.88, H = Entrance.Half, out = { part, at: [], up: null, down: null };
      part.airy = true;
      for (const s of [-1, 1]) {
        // Facing the other jamb.
        const f = ([a, b, c]) => [-s * c, b, s * a], { up, down } = Fixtures.arrows(part, ['up', 'down'], w, (shape) => shape.map(f, f).move(s * H, y, z), { f: 0.001, deep: 0.014, thick: 0.0012, screw: 0.2 });
        // Both are on the one pair of lamps.
        if (out.up) { for (const [mine, theirs] of [[up, out.up], [down, out.down]]) { const shape = part.shapes.get(mine); part.shapes.delete(mine); part.put(theirs, shape); } } else Object.assign(out, { up, down });
        out.at.push([s * (H - 0.002), y, z]);
      }
      return out;
    }
  };
})();
