'use strict';

// The strip carriage selector drawn, in inches: x to the right, y up from the
// machine room's floor, z toward whoever is looking at its front.
//
// Five upright bars stand side by side, their faces at z = 0, each with a lane of
// contacts and a plain copper rail beside it. The carriage goes up and down in front
// of them on two rods, with a wiper for each bar that joins what is in the lane to
// the rail, so that nothing on the carriage needs a wire. Two chains carry it. They
// go round over and under the bars, and on their way down behind them hangs a
// weight as heavy as the carriage. The tape's wheel turns them through three
// gears, low in the frame.
const StripDrawing = (() => {
  const { disc, plate, hull, tube, coil, Shape } = Shapes;
  const { Paint, letters } = Look;
  const { Piece, TapeWheel, across, upright, deep, block, flow, slot, hex, light } = Pieces;
  const { Cast, Molded, Polished, Lever, Red, Dark, Frame } = Pieces.Paints;
  const { cos, sin, PI, abs, ceil, hypot, max, round } = Math;
  const { Inch, Foot } = Traction, { Turn, Teeth, Strip, Steps, Segment, Plain, Lap, Find, Finding, Here, Off } = StripSelector;
  const Link = StripSelector.Link / Inch, mod = (a, b) => ((a % b) + b) % b;

  // ---- Where things stand. ----

  // The tape's wheel, and the shaft with the lower sprockets, up from it by three
  // gears in a line. The first of those and the last are in proportion to how much
  // slower the carriage is to go, and the one between makes up the rest, so that
  // the shafts are as far apart for any number of floors.
  const Axle = 8.4, Wheel = { x: -15, z: -4, r: Turn / Inch / 2 / PI, teeth: 44 };
  const Drive = { y: Axle + 6, z: -1.5 }, Pitch = 8, Pinion = 16, Apart = 6.5;
  const Gears = -5.6;                        // where they are along the shafts
  // The carriage's mark with the car at the first floor, how far up and down from
  // its mark the carriage reaches, and how much farther than its last floors the
  // car may be, in meters.
  const Mark = 24.6, Body = { low: -2.5, high: 1.75 }, Over = 24 * Inch;
  // The bars' middles, from the left: calls and slowing going up, where the car
  // is, and slowing and calls going down. On each the lane is outward of the rail.
  const Bars = [-4.9, -2.45, 0, 2.45, 4.9], Half = 0.95, Heads = ['CALL UP', 'SLOW UP', 'CAR', 'SLOW DN', 'CALL DN'];
  const Lane = 0.36, Wide = 0.44, Rail = -0.53, Narrow = 0.22;
  const side = (n) => (n < 3 ? -1 : 1);
  const Proud = 0.2;                         // where the wipers touch them
  const Rod = { x: 6.55, z: 1.3, r: 0.3 }, Chain = 7.4, Round = Link / 2 / sin(PI / Teeth), Notch = (2 * PI) / Teeth;
  const Post = 8;
  // The wipers' blocks are a little below what they touch, to leave it in sight.
  const Holder = -0.6;

  // ---- Paints. ----

  const Slate = { color: [0.045, 0.05, 0.055], rough: 0.55 };
  const Aluminum = { color: [0.56, 0.57, 0.58], metal: 1, rough: 0.42 };
  const Fiber = { color: [0.05, 0.022, 0.016], rough: 0.55 };
  const Copper = { color: [0.86, 0.47, 0.27], metal: 1, rough: 0.36 };
  const Enamel = { color: [0.78, 0.77, 0.72], rough: 0.3 };
  const Ink = { color: [0.015, 0.015, 0.018], rough: 0.5 };
  const Porcelain = { color: [0.6, 0.57, 0.48], rough: 0.4 };
  const Wire = { color: [0.3, 0.27, 0.23], metal: 0.8, rough: 0.5 };
  const Bronze = { color: [0.7, 0.43, 0.18], metal: 1, rough: 0.34 };
  const Silver = { color: [0.8, 0.8, 0.78], metal: 1, rough: 0.3 };
  const Loom = { color: [0.07, 0.055, 0.042], rough: 0.85 };

  // An outline [up, toward us], cut from one side to the other; and one [up,
  // toward us] turned round an axle along x.
  const beside = (outline, x0, x1, bevel = 0.04) => plate(outline, x0, x1, { bevel }).alongX();
  const spun = (shape, a) => { const c = cos(a), s = sin(a), f = ([x, y, z]) => [x, y * c - z * s, y * s + z * c]; return new Shape().add(shape).map(f, f); };
  // Words, which there are only the letters for.
  const words = (text, x, y, high, z0, z1) => new Shape().add(...[...text].flatMap((c, i) => (c === ' ' ? [] : [letters(c, x + (i - (text.length - 1) / 2) * 1.02 * high, y, high, z0, z1)])));
  // A gear or a sprocket, round x: its teeth, of so many corners [along the rim,
  // out from the pitch line], the first of them so far round from the top.
  const toothed = (teeth, r, from, tooth, x0, x1) => beside(Array.from({ length: teeth }, (_, k) => tooth.map(([a, out]) => { const t = from + (2 * PI * k) / teeth + a / r; return [(r + out) * cos(t), (r + out) * sin(t)]; })).flat(), x0, x1, 0.02);

  return class StripDrawing {
    static Title = 'strip carriage selector';
    static Named = 5;                        // from how near its parts are named
    static Wheel = Wheel;
    static Axle = Axle;
    static Drive = Drive;
    static Over = Over;
    static Proud = Proud;

    // For this selector, stood here in the machine room and turned so far.
    constructor(parent, selector, [x, y, z], turn) {
      this.root = new Piece(parent).stand(x / Inch, y / Inch, z / Inch, turn);
      this.fine = new Piece(this.root);
      this.stands = [x, y, z];
      this.turn = turn;
      this.floors = selector.floors;
      this.scale = selector.scale;
      this.slower = selector.slower;
      this.level = Mark;
      const last = this.up(this.floors[this.floors.length - 1]), over = Over / Inch / this.scale;
      // The rods' feet, how far up and down the bars go, the upper sprockets, a whole
      // number of links over the lower ones, the top of it all, and where the weight
      // and the carriage would meet, twice over: at its lowest it is over the gears.
      this.feet = [Mark - over + Body.low - 0.3, last + over + Body.high + 0.15];
      this.low = Mark - over - 1.4;
      this.high = last + over + 1.7;
      this.links = ceil((this.feet[1] + 0.8 - Drive.y) / Link);
      this.idler = Drive.y + this.links * Link;
      this.top = this.idler + 2;
      this.balance = last + over + Drive.y + 6;
      this.buildFrame();
      this.buildBars();
      this.buildResistor();
      this.buildDrive();
      this.buildChains();
      this.buildCarriage();
    }

    // How far up it goes with something so far up the building.
    up(h) { return Mark + h / Inch / this.scale; }

    buildFrame() {
      const f = (this.f = new Piece(this.root)), { top, idler, feet: [foot, head] } = this, D = Drive.y;
      for (const s of [-1, 1]) {
        const b = (x0, y0, z0, x1, y1, z1, bevel) => (s > 0 ? block(x0, y0, z0, x1, y1, z1, bevel) : block(-x1, y0, z0, -x0, y1, z1, bevel));
        // An angle in front and one behind, on a foot, tied together by the shafts.
        f.put(Frame, b(Post, 0.5, 0.6, Post + 0.2, top, 2.2), b(Post, 0.5, 2, Post + 1.2, top, 2.2), b(Post, 0.5, -4.9, Post + 0.2, top, -3.6), b(Post, 0.5, -4.9, Post + 1.2, top, -4.7));
        f.put(Frame, b(Post - 0.4, 0, -6, Post + 1.8, 0.5, 3.4, 0.08));
        for (const z of [-5.4, 2.8]) f.put(Cast, hex(0.32, 0.24).alongY().move(s * (Post + 1.2), 0.5, z));
        for (const y of [D, idler]) f.put(Frame, b(Post, y - 0.9, -4.7, Post + 0.2, y + 0.9, 0.7), across(0.85, s > 0 ? Post - 0.12 : -Post - 0.7, s > 0 ? Post + 0.7 : -Post + 0.12, y, Drive.z, { bevel: 0.08 }));
        // The rod that the carriage runs on.
        f.put(Polished, upright(Rod.r, foot - 0.5, head + 0.5, s * Rod.x, Rod.z, { segments: 24 }));
        for (const y of [foot - 0.3, head + 0.35]) f.put(Paint.Zinc, deep(0.13, 2, 2.1, s * Rod.x, y, { segments: 14 }));
      }
      const from = (y0, z0, y1, z1) => block(-Post - 0.1, y0, z0, Post + 0.1, y1, z1);
      f.put(Frame, from(foot - 0.65, 0.75, foot, 2), from(head, 0.75, head + 0.7, 2), from(top - 0.2, -4.7, top - 0.01, 2.2), from(0.6, -4.9, 1.9, -4.7), from(0.6, 2, 1.9, 2.19));
      // What each bar is for.
      Heads.forEach((text, n) => f.put(Enamel, block(Bars[n] - 1, head + 0.13, 2, Bars[n] + 1, head + 0.57, 2.03, 0.008)).put(Ink, words(text, Bars[n], head + 0.35, 0.23, 2.03, 2.036)));
      // The scale: a tick to the foot, a longer one at each floor, and its number.
      const scale = new Shape(), x = -Post - 1.14, rise = this.floors[this.floors.length - 1], n = ceil(Over / Foot);
      f.put(Enamel, block(x, this.up(-Over) - 0.3, 2.2, x + 1.1, this.up(rise + Over) + 0.3, 2.23, 0.008));
      for (let k = -n; k <= rise / Foot + n + 0.01; ++k) scale.add(block(x + (k % 5 ? 0.88 : 0.78), this.up(k * Foot) - 0.014, 2.23, x + 1.08, this.up(k * Foot) + 0.014, 2.236, 0));
      this.floors.forEach((h, k) => scale.add(block(x + 0.62, this.up(h) - 0.03, 2.23, x + 1.08, this.up(h) + 0.03, 2.236, 0), letters(String(k + 1), x + 0.32, this.up(h), 0.48, 2.23, 2.236)));
      f.put(Ink, scale);
    }

    // The bars, each on two rails across the frame, with their contacts let into
    // a strip of fiber.
    buildBars() {
      const { f, low, high, floors } = this, bars = new Shape(), fiber = new Shape(), copper = new Shape(), rails = new Shape(), screws = new Shape(), looms = new Shape();
      const middle = (n) => Bars[n] + side(n) * Lane, gap = 0.1 * Segment;
      // A contact in one of the lanes, between so far under and over a floor.
      const piece = (n, floor, from, to) => block(middle(n) - Wide + 0.03, this.up(floor + from), 0.12, middle(n) + Wide - 0.03, this.up(floor + to), Proud, 0.004);
      Bars.forEach((x, n) => {
        bars.add(block(x - Half, low, -0.5, x + Half, high, 0, 0.04));
        fiber.add(block(middle(n) - Wide, low + 0.6, 0, middle(n) + Wide, high - 0.6, Proud - 0.012, 0.01));
        rails.add(block(x + side(n) * Rail - Narrow, low + 0.6, 0, x + side(n) * Rail + Narrow, high - 0.6, Proud, 0.02));
        for (const y of [low + 0.3, high - 0.3]) screws.add(deep(0.17, 0, 0.09, x, y, { segments: 14 }));
        looms.add(tube([[x, low + 2, -0.75], [x, high - 0.8, -0.75]], 0.2, 8));
      });
      // The strips, the last step of each on past its floor; and all alike but one
      // to each, whose tap may be off.
      floors.forEach((h, k) => {
        copper.add(piece(2, h, -Here, Here));
        for (const [way, call, slow] of [[1, 0, 1], [-1, 4, 3]]) {
          if (k === (way > 0 ? 0 : floors.length - 1)) continue;
          const at = (n, from, to) => copper.add(piece(n, h, ...(way > 0 ? [-from, -to] : [to, from])));
          at(call, Find + Finding, Find - Finding);
          at(slow, Strip + Plain, Strip + gap / 2);
          for (let i = 0; i < Steps; ++i) at(slow, Strip - i * Segment - gap / 2, i < Steps - 1 ? Strip - (i + 1) * Segment + gap / 2 : -Lap);
        }
      });
      f.put(Slate, bars).put(Fiber, fiber).put(Copper, copper, rails).put(Paint.Brass, screws).put(Loom, looms);
      for (const y of [low + 0.5, high - 1.3]) f.put(Frame, block(-Post - 0.1, y, -1.2, Post + 0.1, y + 0.8, -0.5));
      // The wires from them, over to the box that they leave by.
      const y = low + 2.4, x = Post + 0.65, z = -1.6;
      f.put(Loom, tube([[-5, y, z], [5, y, z], [7.6, y, z], [x, y - 0.8, z], [x, 16.4, z]], 0.3, 10));
      for (const at of Bars) f.put(Loom, tube([[at, y, z], [at, y, -0.75]], 0.18, 8));
      f.put(Frame, block(Post + 0.25, 9.2, -2.6, 10.4, 16.6, 0.3, 0.08)).put(Paint.Zinc, block(Post + 0.45, 9.5, 0.3, 10.2, 16.3, 0.36, 0.03));
      for (const at of [9.9, 15.9]) f.put(Dark, slot(0.12, 0.05).move(9.33, at, 0.37));
    }

    // The resistor that the strips tap, on eight porcelain tubes at the right: one
    // band to each step, all of the strips' alike being joined.
    buildResistor() {
      const { f } = this, y0 = this.low + 5, x0 = 9.5, x1 = 12.9, z = 0.5, each = 1.55, bands = new Shape(), leads = new Shape(), tubes = new Shape(), wound = new Shape(), y1 = y0 + 8 * each;
      f.put(Frame, block(9.2, y0 - 1.2, z - 0.6, x0 - 0.06, y1 + 0.1, z + 0.6), block(x1 + 0.06, y0 - 1.2, z - 0.6, x1 + 0.3, y1 + 0.1, z + 0.6), block(8.2, y0 - 1.4, z - 0.6, x1 + 0.3, y0 - 1.2, z + 0.6), block(8.2, y1 + 0.1, z - 0.6, x1 + 0.3, y1 + 0.3, z + 0.6));
      const one = across(0.36, x0, x1, 0, 0, { segments: 20 }), winding = coil(0.39, 0.032, x1 - x0 - 0.5, 30, 10).alongX().move(x0 + 0.25, 0, 0), band = across(0.45, -0.08, 0.08, 0, 0, { segments: 18, bevel: 0.02 });
      this.tap = {};
      for (let i = 0; i < Steps; ++i) {
        const row = Math.floor(i / 3), y = y1 - each * (row + 0.75), x = x0 + 0.65 + (i % 3) * 1.05;
        if (i % 3 === 0) { tubes.add(new Shape().add(one).move(0, y, z)); wound.add(new Shape().add(winding).move(0, y, z)); }
        bands.add(new Shape().add(band).move(x, y, z), block(x - 0.07, y - 0.2, z - 0.72, x + 0.07, y + 0.2, z - 0.42, 0.02));
        const lead = [[x, y, z - 0.68], [x - 0.1, y - 0.2, z - 1.15], [x - 0.5, y - 0.35, z - 1.5], [9.1, y - 0.5, -1.35], [8.75, y - 0.9, -1.6]];
        if (i !== Off) leads.add(tube(lead, 0.05, 6));
        else {
          // Off, its end hangs in front of the tube below.
          this.tap = { on: new Piece(this.fine).put(Loom, tube(lead, 0.05, 6)), off: new Piece(this.fine).put(Loom, tube(flow([...lead.slice(2).reverse(), [x - 0.2, y - 0.72, z - 0.7], [x, y - 0.78, z + 0.2], [x + 0.15, y - 0.72, z + 0.6], [x + 0.35, y - 0.95, z + 0.85]], 4), 0.055, 6)).put(Paint.Brass, deep(0.13, z + 0.8, z + 0.86, x + 0.37, y - 1.04, { segments: 12, bevel: 0.01 })).put(Ink, new Shape().add(disc(0.455, -0.1, 0.1, { bore: 0.4, bevel: 0.01, segments: 18 })).alongX().move(x, y, z)), at: [x, y, z + 0.5] };
        }
      }
      f.put(Porcelain, tubes).put(Wire, wound).put(Paint.Brass, bands).put(Loom, tube([[8.75, y1 - 1.6, -1.6], [8.65, this.low + 1.6, -1.6]], 0.3, 10));
      this.fine.put(Loom, leads);
      this.bank = [11.2, y1 + 0.3, z + 0.6];
    }

    // The tape's wheel, its shaft, and the gears up to the one the chains are on.
    buildDrive() {
      const { f, slower, idler } = this, { y: D, z: dz } = Drive;
      this.wheel = new TapeWheel(this.root, this.fine, Wheel.r, Wheel.teeth, [Wheel.x, Axle, Wheel.z]);
      // A pedestal by the wheel, and the plate with the gears' bearings.
      f.put(Frame, beside(hull([[Axle, Wheel.z, 1.1], [0.8, Wheel.z - 2, 0.3], [0.8, Wheel.z + 2, 0.3]], 32), -13.5, -12.8, 0.06), block(-14, 0, Wheel.z - 2.9, -12.3, 0.5, Wheel.z + 2.9, 0.08), across(1.15, -13.65, -12.65, Axle, Wheel.z, { bevel: 0.08 }));
      for (const s of [-1, 1]) f.put(Cast, hex(0.3, 0.22).alongY().move(-13.15, 0.5, Wheel.z + 2.5 * s));
      f.put(Frame, beside(hull([[Axle, Wheel.z, 1.05], [D, dz, 1.05], [D + 2.6, dz, 0.55]], 32), -6.5, -6.2, 0.06), across(0.85, -Post - 0.6, -6.1, Axle, Wheel.z, { bevel: 0.08 }), across(0.8, -6.6, -6.05, D, dz, { bevel: 0.05 }), block(-Post - 0.05, D + 2.1, dz - 0.5, -6.3, D + 2.9, dz + 0.5, 0.05));
      const t = [Pinion, 2 * Pitch * Apart - Pinion - Pinion * slower, Pinion * slower].map((n, i, all) => (i === 1 ? (2 * Pitch * Apart - all[0] - all[2]) / 2 : n)), r = t.map((n) => n / Pitch / 2);
      const line = Math.atan2(dz - Wheel.z, D - Axle), along = (d) => [Axle + d * cos(line), Wheel.z + d * sin(line)];
      const at = [along(0), along(r[0] + r[1]), along(Apart)];
      // Each has a tooth where the last has a gap, on the line of their middles.
      const from = [line];
      for (const i of [1, 2]) { const before = ((line - from[i - 1]) * t[i - 1]) / 2 / PI; from[i] = line + PI - ((0.5 - before) * 2 * PI) / t[i]; }
      const tooth = [[-0.125, -0.145], [-0.095, -0.1], [-0.045, 0.115], [0.045, 0.115], [0.095, -0.1], [0.125, -0.145]];
      this.gears = t.map((n, i) => {
        const g = Object.assign(new Piece(this.root), { teeth: n, way: i === 1 ? -1 : 1, place: at[i] });
        return g.put(i === 1 ? Bronze : Lever, toothed(n, r[i], from[i], tooth, Gears - 0.3, Gears + 0.3), across(i ? 0.62 : 0.5, Gears - 0.45, Gears + 0.5, 0, 0, { segments: 24 }));
      });
      // Holes in the great one, only drawn on it.
      if (r[2] > 1.8) for (let k = 0; k < 5; ++k) for (const x of [-0.302, 0.3]) this.gears[2].put(Dark, across(0.26 * r[2], Gears + x, Gears + x + 0.002, 0.6 * r[2] * cos((2 * PI * k) / 5), 0.6 * r[2] * sin((2 * PI * k) / 5), { segments: 20, bevel: 0 }));
      this.gears[0].put(Polished, across(0.42, Wheel.x, Gears + 0.6, 0, 0, { segments: 24 }));
      f.put(Polished, across(0.35, -6.2, Gears + 0.6, ...at[1], { segments: 18 })).put(Paint.Zinc, hex(0.3, 0.2).alongX().move(Gears + 0.6, ...at[1]));
      // The shafts with the sprockets.
      const T = [[-0.16, Round - 0.32], [-0.13, Round - 0.12], [-0.05, Round + 0.14], [0.05, Round + 0.14], [0.13, Round - 0.12], [0.16, Round - 0.32]].map(([a, q]) => [a, q - Round]);
      const sprocket = (x) => [toothed(Teeth, Round, PI / 2 + Notch / 2, T, x - 0.08, x + 0.08), across(0.72, x - 0.3, x + 0.3, 0, 0, { segments: 20 })];
      this.shafts = [D, idler].map((y) => Object.assign(new Piece(this.root), { y }).put(Lever, ...sprocket(Chain), ...sprocket(-Chain)).put(Polished, across(0.4, -Post - 0.5, Post + 0.5, 0, 0, { segments: 24 })));
    }

    // Roller chain, its pins across. The straight runs move by whole pairs of links,
    // and what is round a sprocket by one, a link longer than half way round, so
    // that the two always meet.
    buildChains() {
      const cheek = beside(hull([[0, 0, 0.17], [Link, 0, 0.17]], 6), -0.028, 0.028, 0), roller = across(0.12, -0.13, 0.13, 0, 0, { segments: 6, bevel: 0 }), pin = across(0.065, -0.25, 0.25, 0, 0, { segments: 6, bevel: 0 });
      const moved = (shape, ...by) => new Shape().add(shape).move(...by), plates = new Shape(), pins = new Shape(), bend = new Shape(), ends = new Shape();
      for (let k = 0; k < this.links; ++k) {
        const q = k % 2 ? 0.21 : 0.15;
        plates.add(moved(cheek, q, k * Link), moved(cheek, -q, k * Link), moved(roller, 0, k * Link));
        pins.add(moved(pin, 0, k * Link));
      }
      for (let k = 0; k <= Teeth / 2; ++k) {
        for (const q of [0.18, -0.18]) bend.add(spun(moved(spun(cheek, -Notch / 2), q, 0, Round), -k * Notch));
        bend.add(spun(moved(roller, 0, 0, Round), -k * Notch));
        ends.add(spun(moved(pin, 0, 0, Round), -k * Notch));
      }
      const [run, round] = [[plates, pins], [bend, ends]].map(([a, b]) => new Piece().put(Paint.ChainSteel, a).put(Paint.Bright, b).shapes);
      const all = (shapes, make) => [-Chain, Chain].flatMap((x) => [1, -1].map((s) => Object.assign(new Piece(this.root), { shapes, x, s }, make(s))));
      this.runs = all(run, (s) => ({ z: Drive.z + s * Round }));
      this.bends = all(round, (s) => ({ y: s > 0 ? this.idler : Drive.y }));
    }

    // The carriage, the wipers on it, and the weight behind.
    buildCarriage() {
      const c = (this.carriage = new Piece(this.root)), { low, high } = Body;
      for (const s of [-1, 1]) {
        const b = (x0, y0, z0, x1, y1, z1, bevel) => (s > 0 ? block(x0, y0, z0, x1, y1, z1, bevel) : block(-x1, y0, z0, -x0, y1, z1, bevel));
        // An end casting, bushed on the rod, with a clamp on the chain.
        for (const [y0, y1] of [[low, low + 0.9], [high - 0.9, high]]) c.put(Aluminum, upright(0.55, y0 + 0.06, y1 - 0.06, s * Rod.x, Rod.z, { segments: 28 }), b(5.9, y0 + 0.1, 1.4, Rod.x, y1 - 0.1, 1.9, 0.05)).put(Paint.Brass, upright(0.4, y0, y1, s * Rod.x, Rod.z, { segments: 20 }));
        c.put(Aluminum, b(Rod.x - 0.45, low + 0.2, 1.68, Rod.x + 0.45, high - 0.2, 1.92, 0.05), b(Rod.x + 0.35, -0.5, 0.16, 7.76, 0.5, 1.92, 0.05)).put(Paint.Zinc, b(7.04, -0.5, -0.44, 7.76, 0.5, -0.29, 0.03));
        for (const y of [-0.3, 0.3]) c.put(Paint.Zinc, hex(0.13, 0.1).move(s * (Chain + 0.0), y, 1.92));
      }
      c.put(Aluminum, block(-6, high - 0.42, 1.4, 6, high, 1.76, 0.04), block(-6, low, 1.4, 6, low + 0.42, 1.76, 0.04));
      // The pointer, over to the scale.
      c.put(Red, plate([[-Rod.x + 0.2, -0.3], [-Rod.x + 0.2, 0.3], [-7.6, 0.13], [-8.3, 0.012], [-8.3, -0.012], [-7.6, -0.13]], 2.3, 2.36, { bevel: 0.01 })).put(Paint.Brass, deep(0.16, 1.92, 2.42, -Rod.x, 0, { segments: 14 }));
      // The posts that the wipers are clamped to, with a scale to set them by.
      const ticks = new Shape();
      for (const x of Bars) c.put(Polished, block(x - 0.17, low + 0.4, 1.42, x + 0.17, high - 0.4, 1.7, 0.02));
      for (const n of [0, 1, 3, 4]) for (let k = -5; k <= 5; ++k) ticks.add(block(Bars[n] - (k ? 0.07 : 0.15), k * 0.2 + 0.05 - 0.008, 1.7, Bars[n] + (k ? 0.07 : 0.15), k * 0.2 + 0.05 + 0.008, 1.703, 0));
      c.put(Ink, ticks);

      // Those for going up, the one for where the car is, and those for going down.
      const leaf = beside([[Holder - 0.02, 0.9], [Holder + 0.3, 0.66], [-0.02, 0.33], [0.2, 0.44], [0.23, 0.39], [0.0, 0.27], [Holder + 0.26, 0.61], [Holder - 0.02, 0.83]], -0.2, 0.2, 0.01);
      this.wipers = [];
      this.slides = [[0, 1], [2], [3, 4]].map((all, i) => {
        const p = Object.assign(new Piece(c), { way: 1 - i });
        for (const n of all) {
          const x = Bars[n], lamp = { ...Bronze }, places = [x + side(n) * Lane, x + side(n) * Rail];
          p.put(Molded, block(x - 0.86, Holder - 0.23, 0.86, x + 0.86, Holder + 0.23, 1.94, 0.06)).put(Paint.Brass, deep(0.18, 1.94, 2.12, x, Holder, { segments: 18 }));
          p.put(Dark, slot(0.16, 0.19).move(x, Holder, 1.94));
          // The piece that joins the two of them.
          p.put(Paint.Copper, block(Math.min(...places) - 0.2, Holder - 0.18, 0.78, Math.max(...places) + 0.2, Holder + 0.18, 0.88, 0.015));
          for (const at of places) p.put(lamp, new Shape().add(leaf).move(at, 0)).put(Silver, across(0.075, at - 0.19, at + 0.19, 0, Proud + 0.075, { segments: 16, bevel: 0.02 }));
          this.wipers[n] = { lamp };
        }
        return p;
      });

      const w = (this.weight = new Piece(this.root)), z = Drive.z - Round;
      w.put(Cast, block(-6.9, -1.1, z - 0.55, 6.9, 1.1, z + 0.45, 0.08));
      for (const s of [-1, 1]) for (const q of [-0.42, 0.27]) w.put(Paint.Zinc, block(s * 6.6, -0.5, z + q, s * 7.76, 0.5, z + q + 0.15, 0.03));
    }

    // Everything where the selector has it.
    pose(s, live, eye, { tape = false, tap = false } = {}) {
      const [x, y, z] = this.stands, at = (this.level = this.up(s.x)), gone = at - Mark, turn = (-2 * PI * s.x) / Turn, round = (-2 * PI * gone) / (Teeth * Link);
      // From afar the small parts are not worth drawing.
      this.fine.visible = hypot(eye[0] - x, eye[1] - y - (this.top / 2) * Inch, eye[2] - z) < 9;
      this.wheel.pose(turn, s.x);
      this.wheel.tape.visible = !tape;
      for (const part of this.wheel.holes) part.visible = !tape;
      for (const g of this.gears) g.roll(0, ...g.place, (g.way * turn * Pinion) / g.teeth);
      for (const p of this.shafts) p.roll(0, p.y, Drive.z, round);
      for (const r of this.runs) {
        const on = mod(r.s * gone, 2 * Link);
        r.at(r.x, Drive.y + on - (on > Link ? 2 * Link : 0), r.z);
      }
      for (const b of this.bends) b.roll(b.x, b.y, Drive.z, (b.s > 0 ? 0 : PI) + mod(round, Notch));
      this.carriage.at(0, at);
      this.weight.at(0, this.balance - at);
      for (const p of this.slides) p.at(0, (p.way * s.slid) / Inch / this.scale);
      this.tap.on.visible = !tap;
      this.tap.off.visible = tap;

      if (!this.fine.visible) return;
      const { floors } = this, on = [floors.some((_, k) => k > 0 && s.finds(k, 1)), !!s.under(1), floors.some((_, k) => s.here(k)), !!s.under(-1), floors.some((_, k) => k < floors.length - 1 && s.finds(k, -1))];
      this.wipers.forEach(({ lamp }, n) => light(lamp, live && on[n]));
    }

    // From its own inches to where that is in the building.
    beyond(x, y, z) { const c = cos(this.turn), s = sin(this.turn), [ox, oy, oz] = this.stands; return [ox + (x * c + z * s) * Inch, oy + y * Inch, oz + (z * c - x * s) * Inch]; }

    // Where its name goes.
    get crown() { return this.beyond(0, this.top + 0.8, 2.2); }

    // Its places to be seen from: the whole of it, and close to the carriage, which
    // it goes up and down with.
    places() {
      const { turn } = this;
      return {
        selector: { at: this.beyond(-1.5, this.top / 2, 0), wide: 0.42, high: (this.top / 2 + 1) * Inch, turn: turn + 0.3, rise: 0.12 },
        carriage: { at: this.beyond(0, this.level + 0.1, 0.6), wide: 0.2, high: 0.13, turn: turn + 0.24, rise: 0.24, rides: 'selector' },
      };
    }

    // The names of its parts, and close to, of what is on the carriage.
    labels(lift, target, distance) {
      const { selector: s, contacts: c } = lift, { tape, tap } = lift.works.settings, { floors, level: at } = this, list = [], near = distance < 1.05, { Names } = Elevator;
      const name = (text, x, y, z, tone) => list.push({ text, at: this.beyond(x, y, z), tone }), made = (is) => (is ? 'made' : undefined), lane = (n) => Bars[n] + side(n) * Lane, slid = s.slid / Inch / this.scale;
      const allowed = c.ST && c.RN ? round((s.tapped(c, lift.works.settings) * Traction.RatedSpeed) / Traction.Fpm) : 0;
      name(`carriage, where the car is: ${Desk.feet(max(0, s.x))} up`, near ? -8.4 : 0, near ? at + 0.5 : at + Body.high, 2.3);
      for (const [n, way, going, word] of [[1, 1, c.U, 'up'], [3, -1, c.D, 'down']]) {
        const on = s.under(way), told = going && allowed ? `: asks for ${allowed} fpm` : '';
        if (near) name(`slowdown wiper, ${word}${told}`, lane(n), at + way * slid + 0.1, Proud + 0.1, made(going && c.SL));
        // The strip that it is on, or else the next.
        const k = on ? on.floor : way > 0 ? floors.findIndex((f, j) => j && f > s.x) : floors.findLastIndex((f, j) => j < floors.length - 1 && f < s.x);
        if (k >= 0) name(`slowdown strip ${word} to the ${Names[k]} floor${near ? '' : told}`, lane(n), this.up(floors[k] - way * 0.6 * Strip), Proud, near ? undefined : made(going && c.SL));
      }
      if (near) {
        name('wiper that finds a call, going up', lane(0), at + slid + Holder - 0.2, 2, made(c.U && c.RN && floors.some((_, k) => k > 0 && s.finds(k, 1))));
        name('wiper that finds a call, going down', lane(4), at - slid + Holder - 0.2, 2, made(c.D && c.RN && floors.some((_, k) => k < floors.length - 1 && s.finds(k, -1))));
        name('wiper for where the car is', 0, at + Holder - 0.2, 2);
        name('copper rail, that each wiper joins its contacts to', Bars[2] + side(2) * Rail, at + 3.2, Proud);
        name('clamp, to move a wiper along', Bars[3], at - slid + Holder, 2.15);
        name('chain', Chain, at + 2.4, 0.2);
      } else {
        const k = s.near;
        name(`${Names[k]} floor’s contact`, lane(2), this.up(floors[k]) + (abs(this.up(floors[k]) - at) < 5 ? -5 : 0), Proud, made(c[`${k + 1}F`]));
        name('weight, that balances the carriage', 3, this.balance - at, Drive.z - Round + 0.4);
        name('chains, that carry it', Chain, this.top - 8, 0.2);
        name(`gears, ${['two', 'three', 'four'][this.slower - 2]} to one`, Gears, Drive.y, 1);
        name(tap ? 'resistor of the strips: a tap open' : 'resistor of the strips, tapped at every step', this.bank[0], this.bank[1], this.bank[2], tap ? 'open' : undefined);
        name(tape ? 'tape: parted' : 'tape, to the car', Wheel.x, 2.4, Wheel.z + Wheel.r, tape ? 'open' : undefined);
        name('tape wheel', Wheel.x, Axle + 5, Wheel.z + 5);
      }
      if (near && tap) name('tap off the resistor', this.tap.at[0], this.tap.at[1], this.tap.at[2], 'open');
      return list;
    }
  };
})();
