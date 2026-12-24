'use strict';

// The pie plate selector drawn, in inches: x to the right, y up from the machine
// room's floor, z toward whoever is looking at its front. The upright shaft
// stands at x = 0, z = 0. Angles round it are seen from above, counterclockwise
// from the right. Laid out from photographs of a real one; what they don't show
// is left plain.
const PieDrawing = (() => {
  const { disc, lathe, plate, hull, tube, coil, Shape } = Shapes;
  const { Paint, letters, prism } = Look;
  const { Piece, turnY, lay, upright, across, deep, block, round, sweep, flow, screw, slot, hex, light } = Pieces;
  const { Cast, Molded, Browned, Polished, Lever, Engraved, Red, Rail, Dark } = Pieces.Paints;
  const { cos, sin, PI, abs, sqrt, sinh, cosh, hypot } = Math;
  const { Inch } = Traction, { Turn, Tracks, Fingers, Brushes, Press, Ramp, Slope } = PieSelector;
  const Degree = PI / 180;

  // ---- Where things stand. ----

  const Table = 11, Axle = 8.2, Dial = 12;
  const Lowest = 20.2;                       // the lowest plate's top
  const Rise = PieSelector.Pitch / Inch;     // from one turn to the next
  const Above = 4.35;                        // over the highest, for the ring held up
  const Tube = [-7.6, 1.5], Chain = [-9.7, 0.6, 3.2], Coil = -4.1;
  // The tape's wheel stands out at its left, over the hoistway.
  const Wheel = { x: -13.2, r: Turn / Inch / 2 / PI, teeth: 44 };
  const Bars = -4.3;                         // the floor bars, below the fingers' tips
  const Column = (k) => -8.1 + 0.95 * k;
  const Pivot = 2.95;
  // How far up the thread it is, so far round it. The plates and the fingers'
  // tips are both pitched so; the ring itself is level, a little under the
  // lowest finger.
  const thread = (a) => (Rise * a) / 2 / PI, Under = 0.215;
  const Anchor = [6.35, 27, 4.9];

  // ---- Paints. ----

  const FramePaint = { color: [0.03, 0.032, 0.037], rough: 0.36, phantom: true };
  const PanelBlack = { color: [0.02, 0.021, 0.023], rough: 0.34, phantom: true };
  const PlateMetal = { color: [0.72, 0.725, 0.74], metal: 1, rough: 0.34 };
  const Collar = { color: [0.27, 0.275, 0.285], metal: 0.85, rough: 0.5 };
  const RingBrass = { color: [0.52, 0.4, 0.2], metal: 1, rough: 0.4 };
  const DialSteel = { color: [0.3, 0.3, 0.305], metal: 0.55, rough: 0.55 };
  const Pad = { color: [0.42, 0.13, 0.11], rough: 0.6 };
  const Label = { color: [0.6, 0.59, 0.55], rough: 0.5 };
  const Foil = { color: [0.62, 0.61, 0.57], metal: 0.4, rough: 0.42 };
  const Braids = [[0.36, 0.1, 0.08], [0.13, 0.13, 0.135], [0.3, 0.33, 0.28], [0.42, 0.35, 0.22]].map((color) => ({ color, rough: 0.85 }));
  const Braid = { color: [0.06, 0.053, 0.048], rough: 0.8, phantom: true };
  const Tape = { color: [0.5, 0.51, 0.53], metal: 1, rough: 0.32 };

  // A chain hanging loose between two points: where it is at so many places
  // along it, [across, up].
  function hang(across_, up, length, n) {
    const reach = sqrt(Math.max(length * length - up * up, across_ * across_ * 1.0001)), want = reach / across_;
    let lo = 1e-4, hi = 12;
    for (let k = 0; k < 40; ++k) { const u = (lo + hi) / 2; if (sinh(u) / u < want) lo = u; else hi = u; }
    const a = across_ / (lo + hi), middle = across_ / 2 - a * Math.asinh(up / (2 * a * sinh(across_ / (2 * a))));
    const base = a * cosh(-middle / a);
    // Even along its length, which is what keeps the pieces alike.
    const from = a * sinh(-middle / a), to = a * sinh((across_ - middle) / a);
    return Array.from({ length: n + 1 }, (_, k) => { const x = middle + a * Math.asinh((from + ((to - from) * k) / n) / a); return [x, a * cosh((x - middle) / a) - base]; });
  }

  return class PieDrawing {
    static Wheel = Wheel;
    static Axle = Axle;

    // For this selector, stood here in the machine room and turned so far.
    constructor(parent, { floors }, [x, y, z], turn) {
      this.root = new Piece(parent).stand(x / Inch, y / Inch, z / Inch, turn);
      this.fine = new Piece(this.root);
      this.stands = [x, y, z];
      this.turn = turn;
      this.floors = floors;
      this.at = floors.map((h) => Lowest + (h / Turn) * Rise);
      this.top = this.at[floors.length - 1] + Above;
      this.level = Lowest;
      this.buildFrame();
      this.buildDrive();
      this.buildShaft();
      this.buildBars();
      this.buildCrosshead();
      this.buildCables();
    }

    // The frame, its table, the guide tube and the rails.
    buildFrame() {
      const f = new Piece(this.root), Top = this.top, { at: At } = this, L = -11.2, R = 7, B = -8.6, F = 5.6;
      for (const [x, sx] of [[L, 1], [R, -1]])
        for (const [z, sz] of [[B, 1], [F, -1]])
          f.put(FramePaint, block(x, 0.25, z, x + sx * 1.5, Top, z + sz * 0.2), block(x, 0.25, z, x + sx * 0.2, Top, z + sz * 1.5), block(x - sx * 0.3, 0, z - sz * 0.3, x + sx * 2.2, 0.25, z + sz * 2.2));
      // The cap and the box on it, which come off to look down from above.
      const cap = (this.cap = new Piece(f));
      cap.put(FramePaint, block(L - 0.15, Top, B - 0.15, R + 0.15, Top + 4, F + 0.15, 0.12), block(L + 1.1, Top + 4.3, B + 1, R - 1.4, Top + 9.6, F - 1.4, 0.08));
      f.put(FramePaint, block(L + 0.2, 0.5, B + 0.2, R - 0.2, 0.7, F - 0.2),
            // The side by the gears, closed.
            plate([[0.5, B + 0.2], [0.5, F - 0.2], [9.5, F - 0.2], [16.5, B + 0.2]], L - 0.02, L + 0.1, { bevel: 0.03 }).alongX());
      for (const x of [L + 0.75, R - 0.75]) for (const y of [Top + 0.7, Top + 3.3]) cap.put(Cast, hex(0.3, 0.2).move(x, y, F + 0.15));
      for (const x of [L + 2.2, R - 2.6]) cap.put(Paint.Brass, screw(0.16, 0.08).move(x, Top + 6.4, F - 1.4));
      f.put(Cast, block(L + 0.3, Table - 0.9, B + 0.3, R - 0.3, Table, F - 0.3, 0.1), block(L + 0.3, Table - 1.7, F - 0.55, R - 0.3, Table, F - 0.3, 0.08), block(-1.2, Table - 3.2, F - 0.55, 0.4, Table - 1.6, F - 0.3, 0.2));
      f.put(Cast, upright(1.25, Table, Table + 0.7, ...Tube, { bevel: 0.1 }), upright(1.05, Table + 0.7, Table + 0.85, ...Tube), upright(1.1, Table, Dial - 0.25));
      f.put(Polished, upright(0.75, Table + 0.8, Top, ...Tube));
      f.put(Rail, block(-9.95, Table, -6.8, -9.05, Top, -6.2), block(-9.95, Table, -6.8, -9.75, Top, -5.4), block(1.7, Table, -6.8, 2.6, Top, -6.2), block(2.4, Table, -6.8, 2.6, Top, -5.4));
      // The last stops' switches, on their own rail.
      f.put(Rail, block(-10.75, Table, -3.4, -10.45, Top, -2.6));
      for (const y of [Table + 3.6, Top - 5]) f.put(Molded, block(-10.45, y, -3.7, -9.75, y + 1.9, -2.3)).put(Paint.Brass, block(-9.75, y + 0.5, -3.3, -9.55, y + 1.4, -2.7));
      // The floors' names, level with their plates.
      f.put(Label, block(2.75, Table + 5, -5.45, 3.35, Top - 3, -5.4, 0.005));
      At.forEach((_, j) => f.put(Red, block(2.76, At[j] - 0.27, -5.4, 3.34, At[j] + 0.27, -5.385, 0.003)).put(Engraved, letters(String(j + 1), 3.05, At[j], 0.27, -5.385, -5.375)));
    }

    // The tape, its wheel, the axle and gears, and the chain.
    buildDrive() {
      const { r, x, teeth } = Wheel, w = (this.wheel = new Piece(this.root));
      const rim = (r0, r1, x0, x1) => lathe([[r0, x0], [r1, x0], [r1, x1], [r0, x1], [r0, x0]], 72).alongX();
      w.put(FramePaint, rim(r - 0.75, r - 0.02, -0.5, 0.5), rim(r - 0.55, r + 0.16, -0.62, -0.5), rim(r - 0.55, r + 0.16, 0.5, 0.62), across(1.15, -0.9, 0.9, 0, 0, { bevel: 0.08 }));
      w.put(Paint.Bright, rim(r + 0.1, r + 0.18, -0.6, -0.52), rim(r + 0.1, r + 0.18, 0.52, 0.6), across(0.5, -1.1, 1.1));
      for (let k = 0; k < 5; ++k) {
        const a = (2 * PI * k) / 5, c = cos(a), s = sin(a), f = ([q, y, z]) => [q, y * c - z * s, y * s + z * c];
        // An outline [out, wide], stood up along y.
        w.put(FramePaint, plate(hull([[0.6, 0, 0.7], [r - 0.6, 0, 0.42]], 20), -0.28, 0.28, { bevel: 0.08 }).alongX().map(f, f));
      }
      for (let k = 0; k < teeth; ++k) {
        const a = (2 * PI * k) / teeth, c = cos(a), s = sin(a), f = ([q, y, z]) => [q, y * c - z * s, y * s + z * c];
        w.put(Paint.Bright, disc(0.1, 0, 0.16, { segments: 10, bevel: 0.05 }).alongY().move(0, r - 0.02).map(f, f));
      }
      // The tape goes over it, up on the car's side and down on the other.
      const t = new Piece(this.root);
      const over = Array.from({ length: 49 }, (_, k) => (PI * k) / 48), face = new Shape();
      for (const [rr, out] of [[r + 0.05, 1], [r + 0.015, -1]]) {
        let last = null;
        for (const a of over) { const here = [-0.42, 0.42].map((q) => face.vertex(q, rr * sin(a), rr * cos(a), 0, out * sin(a), out * cos(a))); if (last) face.quad(last[0], last[1], here[1], here[0]); last = here; }
      }
      t.put(Tape, face.move(x, Axle, 0), block(x - 0.42, 0, r + 0.015, x + 0.42, Axle, r + 0.05, 0.005), block(x - 0.42, 0, -r - 0.05, x + 0.42, Axle, -r - 0.015, 0.005));
      const holes = new Shape();
      for (let k = 0; k < Math.floor(Axle) - 1; ++k) holes.add(disc(0.11, -0.004, 0.004, { segments: 12 }).move(0, k + 0.5));
      this.tape = [1, -1].map((side) => new Piece(this.fine).put(Dark, new Shape().add(holes)));

      const axle = (this.axle = new Piece(this.root));
      axle.put(Polished, across(0.45, x, -0.55));
      // Two bevel gears alike, with their points where the axles would meet.
      const gear = () => {
        const s = lathe([[0, 0.62], [0.62, 0.62], [1.1, 1.1], [0.9, 1.3], [0.62, 1.3], [0.62, 1.7], [0, 1.7]], 40);
        for (let k = 0; k < 24; ++k) s.add(tube([[0.64, 0, 0.62], [1.13, 0, 1.1]], 0.05, 6).turnZ((2 * PI * k) / 24));
        return s;
      };
      const facing = gear(), f = ([q, y, z]) => [-z, y, q];
      axle.put(Lever, facing.map(f, f));
      this.gear = new Piece(this.root).put(Lever, gear().alongY());
      const g = new Piece(this.root);
      g.put(Cast, block(-10.7, 5.4, -1.2, -8.3, Table - 0.9, 4.6, 0.2), across(1.2, -8.3, -8, Axle, 0), across(0.9, -11.7, -10.7, Axle, 0));
      for (const z of [-0.8, 4.2]) for (const y of [5.9, 9.5]) g.put(Cast, hex(0.2, 0.15).alongX().move(-8.3, y, z));

      // Roller chain, its pins across. It moves by whole pairs of links, and its
      // ends are out of sight.
      const Half = 0.5, runs = new Shape(), pins = new Shape();
      const side = (y, q) => plate(hull([[y, 0, 0.19], [y + Half, 0, 0.19]], 12), q - 0.03, q + 0.03, { bevel: 0.015 }).alongX();
      for (let y = Table - 1; y < this.top + 1; y += 2 * Half) {
        runs.add(side(y, -0.17), side(y, 0.17), side(y + Half, -0.24), side(y + Half, 0.24));
        for (const q of [y, y + Half]) { runs.add(across(0.14, -0.14, 0.14, q, 0, { segments: 12 })); pins.add(across(0.07, -0.3, 0.3, q, 0, { segments: 8 })); }
      }
      this.chain = [Chain[1], Chain[2]].map(() => new Piece(this.fine).put(Paint.ChainSteel, runs).put(Paint.Bright, pins));
      g.put(Dark, block(Chain[0] - 0.45, Table, Chain[1] - 0.4, Chain[0] + 0.45, Table + 0.02, Chain[1] + 0.4, 0.002), block(Chain[0] - 0.45, Table, Chain[2] - 0.4, Chain[0] + 0.45, Table + 0.02, Chain[2] + 0.4, 0.002));
    }

    // The upright shaft with its dial and plates.
    buildShaft() {
      const s = (this.shaft = new Piece(this.root));
      s.put(Browned, upright(0.55, Table + 0.9, this.top + 0.5, 0, 0, { segments: 40 })).put(Polished, upright(0.45, Axle + 1.2, Table + 1));
      s.put(DialSteel, upright(3.6, Dial, Dial + 0.06, 0, 0, { segments: 96, bevel: 0.01 }));
      // Half an inch of the car's travel to each mark.
      const marks = new Shape(), Marks = Turn / Inch * 2;
      for (let k = 0; k < Marks; ++k) marks.add(turnY(block(3.6 - (k % 2 ? 0.14 : 0.24), Dial + 0.055, -0.009, 3.603, Dial + 0.066, 0.009, 0.001), (2 * PI * k) / Marks));
      s.put(Engraved, marks);
      for (const a of [20, 200]) s.put(Collar, turnY(upright(0.12, Dial + 0.06, Dial + 0.1, 1.05, 0, { segments: 16 }), a * Degree));
      this.floors.forEach((h, j) => {
        const flat = (shape) => turnY(lay(shape).move(0, Dial), (2 * PI * h) / Turn);
        s.put(Red, flat(plate([[1.2, 0], [1.75, -0.12], [2.75, -0.14], [3.3, 0], [2.75, 0.14], [1.75, 0.12]], 0.06, 0.067, { bevel: 0.002 })));
        s.put(Engraved, flat(letters(String(j + 1), 2.25, 0, 0.21, 0.067, 0.074)));
      });
      // What the arrows are read against, which does not turn.
      const index = new Piece(this.root), edge = Array.from({ length: 17 }, (_, k) => round((-26 + (52 * k) / 16) * Degree, 3.68));
      index.put(Paint.Galvanized, prism([...edge, [5.9, -1.65], [5.9, 1.65]], Dial, Dial + 0.06, { bevel: 0.01 }));
      index.put(Cast, block(4.6, Table, -1.2, 5.8, Dial, 1.2));
      for (let k = -6; k <= 6; ++k) index.put(k ? Paint.DialInk : Red, turnY(block(3.72, Dial + 0.055, k ? -0.01 : -0.022, k % 2 ? 3.9 : k ? 4.02 : 4.5, Dial + 0.066, k ? 0.01 : 0.022, 0.001), k * 3.75 * Degree));

      this.plates = this.at.map((_, j) => {
        const p = new Piece(s), y = -PieSelector.Thick / Inch;
        // Its middle is along x here, and it climbs like a thread. Each track
        // stands a little proud of the grooves beside it, and its ends are
        // turned down, the inner ones further round.
        // Between the outer band and the next is a dark groove.
        const bounds = [1, 1.34, 1.67, 2.07], Groove = 0.05;
        p.put(Dark, sweep([[bounds[2] - 0.01, y + 0.005], [bounds[2] + Groove, y + 0.005], [bounds[2] + Groove, -0.028], [bounds[2] - 0.01, -0.028]], -Tracks[2].half, Tracks[2].half, 50, (a) => -thread(a)));
        Tracks.forEach(({ half }, k) => {
          const r0 = bounds[k] + (k === 2 ? Groove - 0.01 : 0), r1 = bounds[k + 1], end = half + Slope;
          p.put(PlateMetal, sweep([[r0, y], [r1, y], [r1, -0.03], [r1 - 0.04, 0], [r0 + 0.04, 0], [r0, -0.03]], -end, end, Math.round(end / Degree),
                                  (a) => { const past = Math.max(0, abs(a) - half) / Slope; return (Ramp / Inch) * past * past - thread(a); }));
        });
        // Inside them it is plain, where it is riveted on.
        p.put(PlateMetal, sweep([[0.8, y], [1, y], [1, -0.03], [0.8, -0.03]], -88 * Degree, 88 * Degree, 88, (a) => -thread(a)));
        const ring = (from, to) => sweep([[0.55, -0.5], [0.84, -0.5], [0.84, 0.05], [0.78, 0.1], [0.55, 0.1]], from * Degree, to * Degree, 20);
        // The clamp is all beneath the plate, so lower at its low end, and inside
        // where any finger goes.
        p.put(Molded, ring(-90, 90), block(-0.02, -0.6, 0.5, 0.48, -0.25, 0.86, 0.04), block(-0.02, -0.5, -0.86, 0.48, 0, -0.5, 0.04));
        p.put(Collar, ring(90, 270), block(-0.48, -0.6, 0.5, -0.04, -0.25, 0.86, 0.04), block(-0.48, -0.5, -0.86, -0.04, 0, -0.5, 0.04));
        for (const z of [0.64, -0.64]) p.put(Dark, upright(0.07, 0.09, 0.104, 0.26, z, { segments: 14 }));
        // Its clamp's screws, and its floor stamped between them.
        const away = ([q, v, z]) => [-z, v, q];
        for (const [v, z] of [[-0.42, 0.69], [-0.25, -0.69]]) p.put(Paint.Brass, screw(0.15).map(away, away).move(-0.48, v, z)).put(Dark, slot(0.15).map(away, away).move(-0.48, v, z));
        p.put(Engraved, turnY(letters(String(j + 1), 0, -0.22, 0.24, 0.835, 0.845), -90 * Degree));
        for (const a of [-24, 0, 24]) p.put(Lever, upright(0.03, thread(a * Degree) - 0.03, thread(a * Degree) + 0.006, ...round(a * Degree, 0.92), { segments: 10, bevel: 0.004 }));
        return p;
      });
    }

    // The floor bars across the back, with a contact for each brush.
    buildBars() {
      const b = new Piece(this.root);
      const { at: At } = this;
      this.contacts = At.map((_, j) => {
        const y = At[j] - Press / Inch + Bars;
        b.put(Molded, block(-9.6, y - 0.24, -6.2, 2.2, y + 0.24, -5.86, 0.02));
        for (let k = 0; k <= 10; ++k) b.put(Molded, block(Column(k - 0.5) - 0.04, y - 0.24, -6.45, Column(k - 0.5) + 0.04, y + 0.24, -6.2, 0.01), block(Column(k - 0.5) - 0.04, y - 0.24, -5.86, Column(k - 0.5) + 0.04, y + 0.24, -5.76, 0.01));
        for (const x of [-9.5, 2.1]) b.put(Paint.Zinc, hex(0.2, 0.14).move(x, y, -5.86));
        return Brushes.map(({ column }) => {
          const x = Column(column), lamp = { color: [0.72, 0.68, 0.58], metal: 1, rough: 0.3, glow: 0 };
          // Its nut behind lights with it.
          const c = new Piece(this.fine).put(lamp, block(x - 0.2, y - 0.15, -5.86, x + 0.2, y + 0.15, -5.72, 0.03), hex(0.2, 0.15).move(x, y, -6.42));
          b.put(Paint.Brass, deep(0.09, -6.75, -6.2, x, y, { segments: 12 }));
          c.lamp = lamp;
          return c;
        });
      });
      // Each brush's contacts are wired together from floor to floor, all but
      // the indicator's.
      for (const { column } of Brushes.slice(1))
        for (let j = 0; j + 1 < At.length; ++j) {
          const x = Column(column), y0 = At[j] - Press / Inch + Bars, y1 = At[j + 1] - Press / Inch + Bars;
          b.put(Braids[1], tube(Shapes.curve([x, y0, -6.65], [x + 0.55, (y0 + y1) / 2, -7], [x, y1, -6.65], 10).map(([q, y], i) => [q, y, -6.65 - 0.3 * sin((PI * i) / 10)]), 0.045, 6));
        }
    }

    // What the chain carries: the magnet, the ring with its fingers, and the
    // brushes at the back.
    buildCrosshead() {
      const c = (this.crosshead = new Piece(this.root));
      const [tx, tz] = Tube;
      c.put(Cast, upright(1.2, -7.6, -2.4, tx, tz, { bevel: 0.1, bore: 0.76 }), prism(hull([[tx, tz, 1.05], [Coil, 0, 0.95]], 24), -7.1, -6.6, { bevel: 0.06 }),
            prism(hull([[tx, tz, 0.75], [Coil + 0.1, 0, 0.62]], 24), -3.45, -3.1, { bevel: 0.05 }), block(tx - 0.45, -5.6, -4.5, tx + 0.45, -4.7, tz - 0.6, 0.08),
            block(Chain[0] - 0.4, -6.4, Chain[2] - 0.1, tx, -5, Chain[2] + 0.42, 0.08), block(tx - 0.6, -6.4, tz + 0.6, tx + 0.4, -5, Chain[2] + 0.42, 0.08));
      c.put(Paint.Brass, hex(0.22, 0.2).move(-8.7, -5.7, Chain[2] + 0.42));
      // The magnet: its coil between two caps.
      c.put(Cast, upright(1, -3.5, -2.9, Coil, 0, { bevel: 0.08 }), upright(1, -6.65, -6.1, Coil, 0, { bevel: 0.08 }));
      this.coil = { ...Foil };
      c.put(this.coil, upright(0.88, -6.1, -3.5, Coil, 0)).put(Pad, upright(0.9, -3.68, -3.5, Coil, 0));

      // The slotted board, and its brushes behind.
      const [x0, x1] = [Column(-0.5), Column(9.5)];
      for (let k = 0; k < 10; ++k) for (const q of [-1, 1]) c.put(PanelBlack, block(Column(k) + q * 0.28 - 0.17, -7.2, -4.8, Column(k) + q * 0.28 + 0.17, -1.5, -4.62), block(Column(k) + q * 0.44 - 0.03, -7.2, -4.62, Column(k) + q * 0.44 + 0.03, -1.5, -4.5));
      c.put(Rail, block(x0, -1.55, -4.85, x1, -1.1, -4.55), block(x0, -7.6, -4.85, x1, -7.15, -4.55));
      for (let k = 0; k < 10; ++k) c.put(Paint.Brass, deep(0.14, -4.55, -4.48, Column(k), -1.32, { segments: 14 }), deep(0.14, -4.55, -4.48, Column(k), -7.37, { segments: 14 }));
      this.brushes = Brushes.map(({ column }) => {
        const b = new Piece(c), lamp = { color: [0.66, 0.66, 0.66], metal: 1, rough: 0.3, glow: 0 };
        b.put(Molded, block(-0.26, -0.15, -5.02, 0.26, 0.75, -4.8), block(-0.09, 0.1, -4.8, 0.09, 0.5, -4.45, 0.01)).put(Paint.Brass, hex(0.16, 0.12).move(0, 0.3, -4.45));
        // A spring strip, its end curled onto the bar.
        const strip = [[-5.02, 0.62], [-5.12, 0.6], [-5.3, 0.36], [-5.52, 0.14], [-5.6, 0.02]];
        for (let k = 0; k + 1 < strip.length; ++k) {
          const [z, y] = strip[k], [u, v] = strip[k + 1];
          b.put(Lever, plate([[-0.17, 0], [0.17, 0], [0.17, 1], [-0.17, 1]], -0.02, 0.02, { bevel: 0.004 }).map(([q, t, n]) => { const l = hypot(u - z, v - y); return [q, y + (v - y) * t - (n * (u - z)) / l, z + (u - z) * t + (n * (v - y)) / l]; }, ([q, , n]) => { const l = hypot(u - z, v - y); return n ? [0, (-n * (u - z)) / l, (n * (v - y)) / l] : [q, 0, 0]; }));
        }
        b.put(lamp, across(0.11, -0.17, 0.17, 0, -5.61, { segments: 18 }));
        b.lamp = lamp;
        b.column = column;
        return b;
      });

      // The ring, on the magnet's plunger.
      const r = (this.ring = new Piece(c));
      const lip = (y0, y1, out) => sweep([[2.78, y0], [out, y0], [out, y1], [2.78, y1]], 22 * Degree, 348 * Degree, 72);
      r.put(RingBrass, ...[[-1.3, -1.2, 3.1], [-1.2, -0.95, 3], [-0.95, -0.87, 3.07], [-0.87, -0.5, 3], [-0.5, -0.42, 3.07]].map(([y0, y1, out]) => lip(y0 - Under, y1 - Under, out)));
      // The slots each finger's block is bolted through, to slide round in.
      for (const { at: a } of Fingers) r.put(Dark, sweep([[2.99, -0.78 - Under], [3.004, -0.78 - Under], [3.004, -0.59 - Under], [2.99, -0.59 - Under]], a - 9 * Degree, a + 9 * Degree, 12));
      r.put(Cast, block(Coil - 0.5, -1.6 - Under, -0.55, -2.95, -0.65 - Under, 0.55, 0.08), upright(0.58, -2.9, -0.55 - Under, Coil, 0, { bevel: 0.06 }));
      r.put(Polished, upright(0.32, -4.6, -2.9, Coil, 0));
      this.fingers = Fingers.map(({ id, track, at }) => this.buildFinger(r, Tracks[track].r / Inch, id, thread(at - PieSelector.Level)));
      // Their wires, gathered under the ring and in at the magnet.
      Fingers.forEach((f, i) => {
        const a = f.at, way = PieSelector.wrap(PI - a), high = thread(a - PieSelector.Level), y = -1.62 - Under - 0.11 * (i % 4), out = 3.3 + 0.1 * (i % 3), n = Math.max(3, Math.round(abs(way) / 0.16));
        const path = [[4.05, high - 0.3, a], [4.22, high - 0.55, a], [4.15, -1.05 - Under, a + way * 0.02], [3.75, y + 0.1, a + way * 0.05]];
        for (let k = 0; k <= n; ++k) path.push([out + 0.04 * sin(3 * k + i), y - 0.12 * sin((PI * k) / n), a + way * (0.1 + 0.82 * (k / n))]);
        r.put(Braids[i % 4], tube(flow([...path.map(([q, v, b]) => { const [x, z] = round(b, q); return [x, v, z]; }), [Coil + 0.35 * sin(i), -2.45, 1.05 * cos(i) + 0.2], [Coil + 0.3 * sin(i), -3.1, 1.1]]), 0.055, 7));
      });
    }

    // One finger, out from the shaft along x: a molded block standing so high
    // over the ring, its name on its sides, and an arm on a pin with a spring
    // under its tail and its shoe at the plates.
    buildFinger(ring, tip, id, high) {
      const f = new Piece(ring), arm = new Piece(f), lamp = { color: [0.7, 0.7, 0.7], metal: 1, rough: 0.3, glow: 0 };
      f.put(Molded, block(2.55, -0.42, -0.28, 3.95, -0.16, 0.28), block(2.6, -0.16, -0.28, 3.4, 0.2, -0.2), block(2.6, -0.16, 0.2, 3.4, 0.2, 0.28));
      const named = letters(id, 3, 0.02, 0.22, 0.28, 0.288);
      f.put(Engraved, named, turnY(letters(id, -3, 0.02, 0.22, 0.28, 0.288), PI));
      f.put(Cast, block(2.6, -0.45 - Under - high, -0.2, 3.35, -0.42, 0.2, 0.02));
      f.put(Paint.Bright, deep(0.06, -0.31, 0.31, Pivot, 0.12, { segments: 12 })).put(Collar, across(0.17, 2.98, 3.16, -0.685 - Under - high, 0, { segments: 16 }));
      // The arm, about its pin.
      const t = tip - Pivot;
      arm.put(Lever, block(t - 0.1, 0.0, -0.13, 0.75, 0.06, 0.13, 0.01));
      // The shoe wraps its end.
      arm.put(lamp, block(t - 0.12, -0.06, -0.15, t + 0.16, 0.08, 0.15, 0.015), block(t - 0.12, -0.12, -0.13, t + 0.12, -0.05, 0.13, 0.03));
      arm.put(Dark, upright(0.05, 0.08, 0.086, t + 0.02, 0, { segments: 10 }));
      // Its button is out past the plates' edge.
      arm.put(Pad, upright(0.17, 0.06, 0.15, -0.58, 0, { segments: 20, bevel: 0.04 }));
      arm.put(Lever, block(t + 0.72, 0.06, -0.24, 0.8, 0.1, 0.24, 0.01)).put(Paint.Brass, block(-0.35, 0.1, -0.2, 0.3, 0.14, 0.2, 0.01), upright(0.05, 0.14, 0.17, -0.18, 0, { segments: 10 }), upright(0.05, 0.14, 0.17, 0.14, 0, { segments: 10 }));
      for (const z of [-0.17, 0.17]) {
        f.put(Paint.BlackSteel, block(3.9, -0.42, z - 0.12, 4.02, 0.5, z + 0.12, 0.02), block(3.45, 0.44, z - 0.12, 4.02, 0.52, z + 0.12, 0.02)).put(Paint.Zinc, screw(0.13, 0.08).alongX().move(4.02, 0.02, z));
        f.put(Red, tube(flow([[4.1, -0.05, z], [4.14, -0.2, z], [4.12, -0.5, z * 0.9]], 3), 0.085, 10));
      }
      f.spring = new Piece(f).put(Paint.Copper, coil(0.11, 0.022, 1, 5, 14).alongY());
      return Object.assign(f, { arm, lamp, tip });
    }

    // The cables from the crosshead to the frame, each in short pieces.
    buildCables() {
      const piece = new Piece().put(Braid, disc(1, 0, 1, { bevel: 0, segments: 12 }).alongX());
      // Round once it is stretched: only its length is in proportion.
      piece.shapes.get(Braid).map(([x, y, z]) => [x / Inch, y * 0.27, z * 0.27]);
      this.cables = [0, 1, 2].map((k) => ({ k, parts: Array.from({ length: 24 }, () => { const p = new Piece(this.fine); p.shapes = piece.shapes; return p; }) }));
      new Piece(this.root).put(FramePaint, block(5.6, Anchor[1] - 0.6, Anchor[2] - 0.6, 6.9, Anchor[1] + 0.6, Anchor[2] + 0.55, 0.06));
      this.hung = NaN;
    }
    hangCables(y) {
      if (abs(y - this.hung) < 0.004) return;
      this.hung = y;
      for (const { k, parts } of this.cables) {
        const a = [-5.9 + 0.62 * k, y - 6.9, 2.6 + 0.15 * k], b = [Anchor[0] - 0.05, Anchor[1] + 0.3 - 0.62 * k * 0.4, Anchor[2] - 0.35 + 0.5 * k * 0.5];
        const flat = hypot(b[0] - a[0], b[2] - a[2]), points = hang(flat, b[1] - a[1], 20.6 + 0.35 * k, parts.length).map(([x, up]) => [a[0] + ((b[0] - a[0]) * x) / flat, a[1] + up, a[2] + ((b[2] - a[2]) * x) / flat]);
        // A little into the next one, so that no gap shows at the bends.
        parts.forEach((p, i) => { const [u, v] = [points[i], points[i + 1]]; p.span(u, v.map((q, d) => q + 0.06 * (q - u[d]))); });
      }
    }

    // Everything where the selector has it.
    pose(s, live, eye) {
      // From afar the small parts are not worth drawing. Its cap is off while
      // looking down from over it.
      const [x, up, z] = this.stands, aside = hypot(eye[0] - x, eye[2] - z), over = eye[1] - up - this.top * Inch;
      this.fine.visible = hypot(aside, over) < 9;
      this.cap.visible = !(over > 0 && over > 1.2 * aside);
      const turn = s.angle, y = Lowest - Press / Inch + s.height / Inch;
      this.level = y;
      this.shaft.stand(0, 0, 0, turn);
      this.gear.stand(0, Axle, 0, turn);
      this.axle.roll(0, Axle, 0, turn);
      this.wheel.roll(Wheel.x, Axle, 0, turn);
      this.plates.forEach((p, j) => p.stand(0, this.at[j], 0, s.facing(j) - s.angle));
      const past = s.x / Inch, mod = (a, b) => ((a % b) + b) % b;
      this.tape.forEach((t, k) => t.at(Wheel.x, mod(k ? -past : past, 1), k ? -Wheel.r - 0.05 : Wheel.r + 0.05));
      this.chain.forEach((c, k) => c.at(Chain[0], mod(k ? s.height / Inch : -s.height / Inch, 1) - 0.5, Chain[1 + k]));
      this.crosshead.at(0, y);
      this.ring.at(0, s.ring.up / Inch);
      s.fingers.forEach((f, i) => {
        const p = this.fingers[i], bend = f.bend / Inch, tilt = -Math.asin(Math.max(-0.5, Math.min(0.5, bend / (Pivot - p.tip))));
        p.stand(0, thread(f.at - PieSelector.Level), 0, f.at);
        p.arm.at(Pivot, 0.12, 0, tilt);
        // The spring under the arm's tail is squeezed as its tip is lifted.
        const tail = Math.max(0.05, 0.28 + 0.4 * sin(tilt));
        p.spring.local = [1, 0, 0, 0, 0, tail, 0, 0, 0, 0, 1, 0, (Pivot + 0.4) * Inch, -0.16 * Inch, 0, 1];
        light(p.lamp, live && f.closed);
      });
      s.brushes.forEach((b, i) => {
        const p = this.brushes[i];
        p.at(Column(p.column), Bars + (b.off * PieSelector.Pitch) / Turn / Inch);
        light(p.lamp, live && b.closed);
        this.contacts.forEach((row, j) => light(row[i].lamp, live && b.floor === j));
      });
      if (this.fine.visible) this.hangCables(y);
    }

    // From its own inches to where that is in the building.
    beyond(x, y, z) { const c = cos(this.turn), s = sin(this.turn), [ox, oy, oz] = this.stands; return [ox + (x * c + z * s) * Inch, oy + y * Inch, oz + (z * c - x * s) * Inch]; }

    // Its places to be seen from: the whole of it, and close to the ring, which
    // goes up and down with it.
    places() {
      const { turn } = this;
      return {
        selector: { at: this.beyond(-0.6, (this.top + 9) / 2, 0), wide: 0.3, high: ((this.top + 4) / 2) * Inch, turn: turn + 0.13, rise: 0.27 },
        ring: { at: this.beyond(-0.4, this.level - 0.3, 0.3), wide: 0.135, high: 0.11, turn: turn + 0.2, rise: 0.52, rides: 'selector' },
      };
    }

    // The names of its parts: of the whole, or close to the ring, of its
    // fingers, or behind it of the brushes.
    labels(lift, [, ty], distance, eye) {
      const { selector: s } = lift, { stuck, magnet } = lift.works.settings, y = this.level, up = s.ring.up / Inch, near = distance < 0.9, [ox, , oz] = this.stands;
      const back = (eye[0] - ox) * sin(this.turn) + (eye[2] - oz) * cos(this.turn) < 0, low = (ty - this.stands[1]) / Inch < 16;
      const list = [], name = (text, x, v, z, tone) => list.push({ text, at: this.beyond(x, v, z), tone }), made = (on) => (on ? 'made' : undefined);
      const ring = magnet ? 'ring’s magnet: open' : `ring’s magnet: ${lift.contacts.RM ? 'holding' : 'let go'}`, wrong = magnet ? 'open' : made(lift.contacts.RM);
      if (near && back) {
        s.brushes.forEach((b) => name(`${b.id}, ${b.name.toLowerCase()}`, Column(b.column), y + Bars + (b.off * PieSelector.Pitch) / Turn / Inch, -5.65, made(b.closed)));
        name('floor bar', -9.4, this.at[s.near] - Press / Inch + Bars, -6.1);
      } else if (near && !low) {
        s.fingers.forEach((f) => { const [x, z] = round(f.at, 3.2), dirty = f.id === 'UL' && lift.works.settings.finger; name(`${f.id}, ${f.name.toLowerCase()}${dirty ? ': dirty' : ''}`, x, y + up + 0.15, z, dirty ? 'open' : made(f.closed)); });
        const [x, z] = round(s.facing(s.near), 1.9);
        name(`${Elevator.Names[s.near]} floor’s plate`, x, this.at[s.near], z);
        name(ring, Coil, y - 4.8, 0.85, wrong);
      } else {
        name('pie plates, one for each floor', 1.6, this.at[this.at.length - 1] - 0.2, 0);
        name(stuck ? 'ring of fingers: stuck up' : `ring of fingers: ${s.ring.up > PieSelector.Lift / 2 ? 'up' : 'down'}`, 2.8, y + up - 0.9, 1, stuck ? 'open' : undefined);
        name(ring, Coil, y - 4.8, 0.85, wrong);
        name('guide tube', Tube[0], y + 3.5 > this.top - 1 ? y - 9.5 : y + 3.5, Tube[1] + 0.7);
        name('chain', Chain[0], Table + 3, Chain[2] + 0.2);
        name('dial', -2, Dial, 2.4);
        name('tape wheel', Wheel.x, Axle + 5, 5);
        name('tape, to the car', Wheel.x, 2.2, Wheel.r);
        name('bevel gears', -0.4, Axle + 0.6, 1);
        name('crosshead', Tube[0], y - 5, Tube[1] + 1.2);
        name('floor bars and brushes', -5, y - 3.2, -4.6);
      }
      return list;
    }
  };
})();
