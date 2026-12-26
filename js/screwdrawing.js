'use strict';

// The screw drive selector drawn, in inches: x to the right, y up, z toward
// whoever is looking at its front. The lead screw stands at x = 0, z = 0. It is
// laid out from videos of real ones, and stands in the controller, with the two
// contactors that run its motor under it.
const ScrewDrawing = (() => {
  const { plate, lathe, tube, Shape } = Shapes;
  const { Paint, letters } = Look;
  const { Piece, upright, across, deep, block, round, flow, screw, slot, hex, light } = Pieces;
  const { Molded, Polished, Lever, Engraved, Dark } = Pieces.Paints;
  const { cos, sin, PI, max, exp } = Math;
  const { Inch } = Traction, S = ScrewSelector;
  const Degree = PI / 180;

  // ---- Where things stand. ----

  // Up from under its lower casting: the first floor's followers, and where the
  // screw comes out of that. The rest goes by how many floors there are.
  const Step = S.Spacing / Inch, First = 4.3, Low = 2;
  const Tip = 1.6, Point = S.Point / Inch, Head = S.Head / Inch, Reach = S.Reach / Inch;
  const Button = Tip + Head - Reach;         // the middle of a follower's head, at rest
  const Rods = 0.475, Front = 0.86, Back = -2.1, Touch = -0.55;
  const Panel = -3.62;                       // the controller's, behind it
  const Leaves = [2.67, 3.47, 4.27, 5.07];

  // ---- Paints. ----

  const Green = { color: [0.05, 0.068, 0.066], rough: 0.46 };
  const GreenCast = { color: [0.062, 0.084, 0.082], rough: 0.5, metal: 0.1 };
  const Guide = { color: [0.022, 0.036, 0.031], rough: 0.5 };
  const Strip = { color: [0.33, 0.32, 0.3], metal: 0.9, rough: 0.55 };
  const ScrewSteel = { color: [0.27, 0.22, 0.19], metal: 1, rough: 0.4 };
  const Thread = { color: [0.5, 0.44, 0.39], metal: 1, rough: 0.34 };
  const Bronze = { color: [0.36, 0.21, 0.1], metal: 0.9, rough: 0.45 };
  const CamMetal = { color: [0.42, 0.4, 0.3], metal: 0.85, rough: 0.48 };
  const CamEdge = { color: [0.6, 0.58, 0.5], metal: 1, rough: 0.34 };
  const BarPaint = { color: [0.42, 0.41, 0.37], rough: 0.55 };
  const TapeGreen = { color: [0.012, 0.085, 0.05], rough: 0.35 };
  const Rod = { color: [0.042, 0.043, 0.048], rough: 0.4 };
  const Leaf = { color: [0.27, 0.26, 0.24], metal: 1, rough: 0.45 };
  const Lug = { color: [0.72, 0.72, 0.7], metal: 1, rough: 0.3 };
  const Wire = { color: [0.055, 0.054, 0.056], rough: 0.8 };
  const MotorBlack = { color: [0.024, 0.025, 0.028], rough: 0.3 };
  const Name = { color: [0.36, 0.36, 0.34], metal: 0.5, rough: 0.5 };
  const SwitchGray = { color: [0.28, 0.29, 0.3], rough: 0.5 };
  const silver = () => ({ color: [0.78, 0.77, 0.74], metal: 1, rough: 0.25, glow: 0 });

  // The other side of it, as in a mirror.
  const mirror = (shape) => {
    const f = ([x, y, z]) => [-x, y, z], s = new Shape().add(shape);
    s.map(f, f);
    for (let k = 0; k < s.faces.length; k += 3) [s.faces[k + 1], s.faces[k + 2]] = [s.faces[k + 2], s.faces[k + 1]];
    return s;
  };

  return class ScrewDrawing {
    static Title = 'screw drive selector';
    static Named = 1.9;                      // from how near its parts are named
    static Within = 0.24;                    // and how far to either side of it
    static Button = Button;
    // How tall it is with so many floors, in inches.
    static tall(floors) { return 18.9 + Step * (floors - 1); }

    // For this selector, stood here on the controller's panel: the middle of its
    // foot.
    constructor(parent, { last }, [x, y, face]) {
      this.stands = [x, y, face - Panel * Inch];
      this.root = new Piece(parent).stand(x / Inch, y / Inch, face / Inch - Panel);
      this.fine = new Piece(this.root);
      this.at = Array.from({ length: last + 1 }, (_, j) => First + Step * j);
      this.high = this.at[last] + 4.3;         // where the screw goes into the upper casting
      this.tall = ScrewDrawing.tall(last + 1);
      this.level = First;
      this.time = 0;
      this.buildFrame();
      this.buildMotor();
      this.buildScrew();
      this.buildBanks();
    }

    // The two castings that hold it, each on a bar across the panel, and what
    // stands between them.
    buildFrame() {
      const f = new Piece(this.root), { high: High } = this;
      for (const m of [(s) => s, mirror]) {
        for (const [y0, y1] of [[High + 0.9, High + 2.6], [0.3, 1.9]]) {
          f.put(Green, m(block(2, y0, -1.6, 7.4, y1, -1.35)), m(block(6.9, y0, Panel, 7.4, y1, -1.6)));
          // The castings' ears and their bolts.
          f.put(GreenCast, m(block(1.4, y0 - 0.1, -1.35, 3.9, y1, -0.7, 0.12))).put(Paint.Zinc, m(hex(0.32, 0.24).move(3.3, (y0 + y1) / 2, -0.7)), ...[y0 + 0.3, y1 - 0.3].map((y) => m(hex(0.2, 0.14).move(7.1, y, -1.35))));
        }
        // The plates each side that the rods run through, and those behind that
        // carry the contacts.
        f.put(Strip, m(block(2.2, 1.4, -3.2, 2.32, High + 1, 0.5, 0.01)), m(block(5.75, 1.4, -3.3, 5.87, High + 1, -1.85, 0.01)));
        f.put(Guide, m(block(1.08, 1.6, -0.75, 1.3, High + 0.4, 0.12)));
      }
      f.put(GreenCast, upright(2.3, High + 0.6, High + 3.1, 0, -0.1, { bevel: 0.16, segments: 48 }), upright(1.05, High, High + 0.7, 0, -0.1, { bevel: 0.05 }),
            upright(2.05, 0, 1.7, 0, -0.1, { bevel: 0.16, segments: 48 }), upright(1.05, 1.6, Low, 0, -0.1, { bevel: 0.05 }));
      f.put(Dark, block(-0.55, High + 1.35, 2.1, 0.55, High + 2.35, 2.205, 0.01));
      // The bar with the floors marked on it, before the screw and between the
      // cams.
      f.put(BarPaint, block(-0.375, 1.4, 0.8, 0.375, High + 0.62, 1.14));
      for (const y of [High + 0.32, 1.75]) f.put(Paint.Zinc, screw(0.17, 0.09).move(0, y, 1.14)).put(Dark, slot(0.17, 0.09).turnZ(0.5).move(0, y, 1.14));
      this.at.forEach((y, j) => f.put(TapeGreen, block(-0.385, y - 0.2, 1.12, 0.385, y + 0.2, 1.15, 0.003)).put(Engraved, letters(String(j + 1), 0, y, 0.25, 1.15, 1.157)));
    }

    // The motor that steps it, on top.
    buildMotor() {
      const m = new Piece(this.root), M = this.high + 3.1;
      m.put(GreenCast, upright(3, M, M + 0.8, 0, -0.1, { bevel: 0.2, segments: 56 }), upright(2.5, M + 0.8, M + 1.3, 0, -0.1, { bevel: 0.15, segments: 48 }));
      for (let k = 0; k < 6; ++k) { const [x, z] = round((30 + 60 * k) * Degree, 2.72); m.put(Paint.Zinc, upright(0.16, M + 0.75, M + 0.95, x, z - 0.1, { segments: 6 })); }
      m.put(MotorBlack, upright(1.95, M + 1.3, M + 6.5, 0, -0.1, { bevel: 0.12, segments: 56 }), upright(1.8, M + 6.5, M + 7.2, 0, -0.1, { bevel: 0.3, segments: 48 }), upright(2.02, M + 1.6, M + 1.95, 0, -0.1, { bevel: 0.05, segments: 56 }), upright(2.02, M + 5.9, M + 6.25, 0, -0.1, { bevel: 0.05, segments: 56 }));
      // Its plate, bent round it, with nothing on it that can be read.
      const bent = (x0, x1, y0, y1, r) => plate([...Array.from({ length: 9 }, (_, k) => { const x = x0 + ((x1 - x0) * k) / 8; return [Math.sqrt(r * r - x * x) - 0.1, x]; }), ...Array.from({ length: 9 }, (_, k) => { const x = x1 + ((x0 - x1) * k) / 8; return [Math.sqrt(1.9 * 1.9 - x * x) - 0.1, x]; })], y0, y1, { bevel: 0.002 }).alongY();
      m.put(Name, bent(-1, 1, M + 2.9, M + 5.1, 1.975));
      for (let k = 0; k < 6; ++k) m.put(Paint.DialInk, bent(-0.85, k % 3 === 1 ? 0.4 : 0.8 - 0.2 * (k % 2), M + 4.6 - 0.29 * k, M + 4.67 - 0.29 * k, 1.982));
      // Its leads, in through the panel.
      m.put(SwitchGray, block(1.6, M + 2.7, -1.1, 2.7, M + 4.3, 0.6, 0.1));
      m.put(Wire, tube(flow([[2.6, M + 3, -0.2], [3.4, M + 2.7, -0.4], [4.7, M + 1.6, -1.8], [5.4, M + 0.8, -2.8], [5.7, M + 0.5, Panel - 0.1]]), 0.13, 8));
    }

    // The screw, and the carriage on it with its cams.
    buildScrew() {
      const s = (this.screw = new Piece(this.root)), { high: High } = this, lead = Step / S.Turns, turns = (High - Low + 0.2) / lead, steps = Math.ceil(turns * 14);
      s.put(ScrewSteel, upright(0.5, Low - 0.6, High + 0.4, 0, 0, { segments: 32 }));
      // A right-hand thread: it climbs counterclockwise, seen from above.
      for (let k = 0; k < S.Starts; ++k) s.put(Thread, tube(Array.from({ length: steps + 1 }, (_, i) => { const a = (2 * PI * turns * i) / steps, [x, z] = round(a + (2 * PI * k) / S.Starts, 0.495); return [x, Low - 0.1 + (lead * a) / 2 / PI, z]; }), 0.046, 6));

      const c = (this.carriage = new Piece(this.root));
      c.put(Bronze, block(-1, -1.35, -0.6, 1, 1.35, 0.74, 0.08), upright(0.8, 1.3, 1.45, 0, 0), upright(0.8, -1.45, -1.3, 0, 0));
      const outline = [[0.44, -1.2], [Tip + Point - 1.2, -1.2], [Tip, -Point], [Tip, Point], [Tip + Point - 1.2, 1.2], [0.44, 1.2]];
      const pocket = [[0.54, -1.08], [1.5, -0.12], [1.5, 0.12], [0.54, 1.08]];
      for (const m of [(q) => q, mirror]) {
        c.put(CamMetal, m(plate(outline, 0.74, 0.96, { bevel: 0.01 }))).put(CamEdge, m(plate(outline, 0.96, 1.09, { holes: [pocket], bevel: 0.015 })));
        c.put(CamMetal, m(deep(0.41, 0.94, 1.1, 0.95, 0)));
        c.put(Paint.Bright, m(deep(0.35, 1.1, 1.15, 0.95, 0)), m(screw(0.24, 0.12).move(0.95, 0, 1.15))).put(Dark, m(slot(0.24, 0.12).turnZ(0.6).move(0.95, 0, 1.15)));
      }
    }

    // A follower each side for every floor, and what is on its two rods.
    buildBanks() {
      const fixed = new Piece(this.root), dome = [...Array.from({ length: 9 }, (_, k) => [Head * sin((k * PI) / 16), -Head * cos((k * PI) / 16)]), [Head, 0.02], [0.2, 0.06], [0, 0.06]];
      const sleeve = lathe([[0, 0], [0.17, 0], [0.17, 0.07], [0.148, 0.1], [0.148, 0.62], [0.17, 0.65], [0.17, 0.73], [0, 0.73]], 18).alongX();
      this.banks = [-1, 1].map((side) => this.at.map((y, j) => {
        const m = side > 0 ? (s) => s : mirror, rods = new Piece(this.fine), leaves = new Piece(this.fine), lamps = [silver(), silver()];
        rods.put(Paint.Bright, m(lathe(dome, 28).alongX().move(Button, 0, 0.92))).put(Lever, m(block(Button + 0.05, -0.74, 0.62, Button + 0.17, 0.74, 1.14, 0.02)));
        [Rods, -Rods].forEach((up, k) => {
          rods.put(Lever, m(across(0.07, Button + 0.1, 5.98, up, Front, { segments: 10, bevel: 0.01 })), m(hex(0.13, 0.08).alongX().move(Button + 0.17, up, Front)));
          for (let n = 0; n < 5; ++n) rods.put(Rod, m(new Shape().add(sleeve).move(1.92 + 0.8 * n, up, Front)));
          fixed.put(Paint.Nylon, m(block(2.05, y + up - 0.24, -0.1, 2.2, y + up + 0.24, 0.5, 0.02)));
          fixed.put(Molded, m(block(2.45, y + up - 0.21, -2.5, 5.75, y + up + 0.21, Back + 0.05)));
          Leaves.forEach((x, n) => {
            leaves.put(Leaf, m(block(x - 0.014, up - 0.17, Back, x + 0.014, up + 0.17, Front + 0.12, 0.004)));
            leaves.put(lamps[k], m(across(0.075, x + 0.01, x + 0.055, up, Touch, { segments: 12, bevel: 0.01 })));
            // Its tip is taller than the rod before it, to be seen past it.
            fixed.put(Leaf, m(block(x + 0.225, y + up - 0.15, Back, x + 0.25, y + up + 0.15, Touch - 0.4, 0.004))).put(lamps[k], m(block(x + 0.225, y + up - 0.27, Touch - 0.4, x + 0.25, y + up + 0.27, Touch + 0.2, 0.004)));
            fixed.put(lamps[k], m(across(0.075, x + 0.18, x + 0.226, y + up, Touch, { segments: 12, bevel: 0.01 })));
            fixed.put(Lug, m(block(x - 0.07, y + up - 0.06, -3.05, x + 0.07, y + up + 0.06, -2.48, 0.01)));
            // Two of the four are wired from here.
            if (n % 2) fixed.put(Wire, m(tube(flow([[x, y + up, -3], [x + 0.25, y + up - 0.05, -3.35], [6.1, y + up - 0.3, -3.3 + 0.1 * k], [6.55 + 0.09 * ((j + n) % 5), y + up - 1, -2.75 + 0.14 * ((j + k) % 4)]], 4), 0.048, 6)));
          });
        });
        return { side, rods, leaves, lamps };
      }));
      // The wires, laced up behind them, and in through the panel.
      const top = this.at[this.at.length - 1];
      for (const m of [(s) => s, mirror]) {
        for (let k = 0; k < 9; ++k) { const x = 6.55 + 0.12 * (k % 4), z = -2.75 + 0.17 * Math.floor(k / 2); fixed.put(Wire, m(tube(flow([[x, top + 1.6 - 0.35 * k, z], [x + 0.06 * sin(k), 0.7 * top, z], [x - 0.05 * cos(k), 0.4 * top, z + 0.05], [x, 2.6, z], [x - 0.05, 2.1 - 0.06 * k, z - 0.4], [x - 0.1, 1.6, Panel - 0.1]]), 0.075, 7))); }
        for (let y = 3.4; y < top + 1; y += 3.8) fixed.put(Molded, m(block(6.42, y - 0.07, -2.9, 7.05, y + 0.07, -1.95, 0.05)));
      }
    }

    // Everything where the selector has it, at this time.
    pose(s, live, eye, settings, time) {
      const y = First + s.height / Inch, past = time - this.time, [x, up, z] = this.stands;
      this.time = time;
      // What is looked at follows the carriage without its jerk.
      this.level = past > 0 && past < 0.5 ? y + (this.level - y) * exp(-past / 0.16) : past ? y : this.level;
      this.screw.stand(0, 0, 0, s.angle);
      this.carriage.at(0, y);
      // From afar the small parts are not worth drawing.
      this.fine.visible = Math.hypot(eye[0] - x, eye[1] - up - 0.4, eye[2] - z) < 9;
      if (!this.fine.visible) return;
      for (const bank of this.banks) bank.forEach(({ side, rods, leaves, lamps }, j) => {
        const over = s.over(j);
        rods.at((side * over) / Inch, this.at[j]);
        // Each leaf bends over from where it is held at the back.
        const lean = (side * over) / Inch / (Front - Back);
        leaves.local = [1, 0, 0, 0, 0, 1, 0, 0, lean, 0, 1, 0, -lean * Back * Inch, this.at[j] * Inch, 0, 1];
        light(lamps[0], live && over > S.Throw);
        light(lamps[1], live && over > (side < 0 ? S.Throw : S.Stop));
      });
    }

    // From its own inches to where that is in the building.
    beyond(x, y, z) { const [ox, oy, oz] = this.stands; return [ox + x * Inch, oy + y * Inch, oz + z * Inch]; }

    // Where its name goes.
    get crown() { return this.beyond(1.2, this.tall - 3, 1.4); }

    // Its places to be seen from: the whole of it, and close to the carriage,
    // which goes up and down.
    places() {
      return {
        selector: { at: this.beyond(0, this.tall / 2 - 0.6, 0), wide: 0.24, high: (this.tall / 2 + 1.4) * Inch, turn: 0.3, rise: 0.12 },
        carriage: { at: this.beyond(0, this.level, 0.9), wide: 0.125, high: 0.08, turn: 0.14, rise: 0.16, rides: 'selector' },
      };
    }

    // The names of its parts: of the whole, or close to the carriage.
    labels(lift, target, distance) {
      const { selector: s } = lift, { screw } = lift.works.settings, { SNU, SND } = lift.contacts, y = First + s.height / Inch, j = s.floor, over = s.over(j) / Inch, { at: At } = this;
      const list = [], name = (text, x, v, z, tone) => list.push({ text, at: this.beyond(x, v, z), tone }), made = (on) => (on ? 'made' : undefined);
      const motor = screw ? 'its motor: open' : `its motor: ${SNU ? 'up a floor' : SND ? 'down a floor' : 'stopped'}`, running = screw ? 'open' : made(SNU || SND);
      if (distance < 0.8) {
        const next = j < s.last ? j + 1 : j - 1, low = j > s.last / 2;
        name('cam', 1, y - 0.5, 1.1);
        name('lead screw', 0.5, y + (low ? -2.3 : 2.3), 0.15);
        name('floor bar', 0, y + (low ? -2.85 : 2.85), 1.14);
        name('carriage', 0.7, y + 1.3, 0.7);
        name('follower', -Button - s.over(next) / Inch, At[next], 1.1);
        name(`${Elevator.Names[j]} floor’s contacts`, -4.6 - over, At[j] + Rods, Front, made(s.over(j) > S.Throw));
        name(`${Elevator.Names[j]} floor’s screw stop`, 4.6 + over, At[j] - Rods, Front, made(s.over(j) > S.Stop));
      } else {
        name(motor, -1.4, this.high + 8.4, 1.2, running);
        name('lead screw', 0.4, y > this.high / 2 ? 2.9 : this.high - 0.8, 0.4);
        name('carriage, with its cams', -0.9, y, 1.1);
        name('followers and contacts, a pair for each floor', -4.4, At[j ? 0 : 1], Front);
        name('floor bar', 0, y > this.high / 2 ? 1.75 : this.high + 0.3, 1.14);
      }
      return list;
    }
  };
})();
