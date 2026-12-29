'use strict';

// A controller's relays on their panel, each with its armature moving and its
// contacts closing as it pulls in, a lamp that shows its coil is fed, and a
// red stop on any that is held by hand. The covers are off.
class RelayRack {
  // On this face, the small relays and the contactors each where a function of
  // its place in its row and of the row says.
  constructor(root, controller, face, small, big) {
    const P = Hoistway.Paint, { Kinds } = this.constructor, shapes = this.constructor.shapes(), still = new Part(root);
    this.relays = {};
    this.fine = new Part(root);
    const place = (name, [x, y], kind) => {
      const { travel, letters: [low, high, out] } = Kinds[kind];
      for (const [material, shape] of shapes[kind].still) still.put(material, shape().move(x, y, face));
      still.put(P.DialInk, Look.letters(name, x, y - low, high, face + out, face + out + 0.0007));
      const armature = new Part(this.fine), lamp = new Part(this.fine), block = new Part(this.fine), glow = Look.lamp([1, 0.45, 0.1]);
      for (const [material, shape] of shapes[kind].moving) armature.shapes.set(material, shape);
      lamp.shapes.set(glow, shapes[kind].lamp);
      lamp.at(x, y, face);
      block.shapes.set(P.StopRed, shapes[kind].block);
      this.relays[name] = { armature, block, glow, at: [x, y, face], travel };
    };
    controller.rows.forEach((row, j) => row.forEach((relay, i) => place(relay.name, small(i, j), 'small')));
    controller.contactors.forEach((relay, i) => place(relay.name, big(i), this.kindOf(relay)));
  }
  // How far the armatures of each kind go, and where its name is: how far down, how
  // high and how far out.
  static Kinds = { small: { travel: 0.0065, letters: [0.0445, 0.0095, 0.0135] }, big: { travel: 0.0098, letters: [0.0675, 0.013, 0.0135] } };
  kindOf() { return 'big'; }

  // From afar the moving parts are too small to see, and are not drawn.
  pose(controller, eye, middle) {
    this.fine.visible = Math.hypot(...eye.map((v, i) => v - middle[i])) < 14;
    if (!this.fine.visible) return;
    for (const [name, { armature, block, glow, at, travel }] of Object.entries(this.relays)) {
      const r = controller.by[name];
      armature.at(at[0], at[1] + travel * r.travel, at[2]);
      glow.glow = r.fed ? 1 : 0;
      block.visible = !!r.forced;
      block.at(at[0], at[1] + travel * r.travel, at[2]);
    }
  }
  at(name) { const [x, y, z] = this.relays[name].at; return [x, y + 0.02, z + 0.04]; }

  // A relay on its base: fixed contacts over a carrier with the moving ones,
  // which its coil lifts by the armature under it. Shared by every relay of
  // its size.
  static shapes() {
    const { box, disc, Shape } = Shapes, P = Hoistway.Paint;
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
}

// The black ones on the two-speed elevator's panel: a molded body with ribs, a
// bright plate with its name held on by two screws, and over that a comb of
// silver fingers that goes up against its fixed contacts. Its contactors have a
// coil in a brass frame, copper contacts at either side of it, and the bigger
// ones, for the motor's three lines, over it too.
class FingerRack extends RelayRack {
  static Kinds = { small: { travel: 0.0062, letters: [0.018, 0.0115, 0.0377] }, double: { travel: 0.01, letters: [0.0325, 0.0145, 0.0702] }, triple: { travel: 0.0125, letters: [0.0405, 0.019, 0.0874] } };
  kindOf({ name }) { return name === '1' || name === '2' ? 'triple' : 'double'; }

  static shapes() {
    const { box, disc, tube, Shape } = Shapes, P = Hoistway.Paint, plain = (...a) => box(...a, 0), many = (n, step, f) => Array.from({ length: n }, (_, k) => f((k - (n - 1) / 2) * step));
    const small = {
      still: [
        [P.Phenolic, () => new Shape().add(box(-0.0435, -0.05, 0, 0.0435, 0.008, 0.0335, 0.0015), ...many(14, 0.0062, (x) => plain(x - 0.0016, -0.0485, 0.0335, x + 0.0016, -0.0295, 0.0362)), ...many(14, 0.0062, (x) => plain(x - 0.0016, -0.0065, 0.0335, x + 0.0016, 0.0065, 0.0362)), box(-0.041, 0.039, 0, 0.041, 0.054, 0.014, 0.001))],
        [P.NamePlate, () => box(-0.0365, -0.0265, 0.0335, 0.0365, -0.0095, 0.0377, 0.0005)],
        [P.Zinc, () => new Shape().add(...[-1, 1].map((s) => disc(0.0023, 0.0377, 0.0389, { segments: 10 }).move(s * 0.0325, -0.018)))],
        [P.Silver, () => new Shape().add(...many(6, 0.013, (x) => plain(x - 0.0034, 0.0355, 0.012, x + 0.0034, 0.039, 0.0285)))],
        [P.Brass, () => new Shape().add(...many(6, 0.013, (x) => disc(0.0029, 0.014, 0.0165, { segments: 10 }).move(x, 0.047)))],
      ],
      moving: new Map([
        [P.Insulator, box(-0.0395, 0.0095, 0.012, 0.0395, 0.0155, 0.031, 0.0008)],
        [P.Silver, new Shape().add(...many(6, 0.013, (x) => plain(x - 0.0031, 0.0155, 0.0195, x + 0.0031, 0.0293, 0.0225)))],
      ]),
      lamp: disc(0.0029, 0.0377, 0.0398, { segments: 12 }).move(0.0235, -0.018),
      block: new Shape().add(box(-0.011, 0.0155, 0.026, 0.011, 0.0195, 0.047, 0.001), box(-0.013, -0.004, 0.045, 0.013, 0.0195, 0.0475, 0.001)),
    };
    const contactor = (k, wide, poles) => {
      const b = (x0, y0, z0, x1, y1, z1, e = 0.0008) => box(x0 * k, y0 * k, z0 * k, x1 * k, y1 * k, z1 * k, e), d = (r, a, c, x, y, segments = 14) => disc(r * k, a * k, c * k, { segments }).move(x * k, y * k), each = (f) => () => new Shape().add(...poles.flatMap(f));
      return {
        still: [
          [P.Phenolic, () => b(-wide, -0.08, 0, wide, 0.072, 0.011, 0.0015)],
          [P.Insulator, () => disc(0.0225 * k, -0.05 * k, -0.014 * k, { segments: 28 }).alongY().move(0, 0, 0.039 * k)],
          [P.Brass, () => new Shape().add(b(-0.034, -0.0145, 0.011, 0.034, -0.0095, 0.066), b(-0.034, -0.051, 0.011, -0.0285, -0.0145, 0.066), b(0.0285, -0.051, 0.011, 0.034, -0.0145, 0.066), ...poles.flatMap((x) => [d(0.0055, 0.011, 0.017, x, 0.06), ...(x ? [d(0.0055, 0.011, 0.017, x, -0.066)] : [])]))],
          [P.NamePlate, () => b(-0.031, -0.0425, 0.066, 0.031, -0.0225, 0.0702, 0.0005)],
          [P.Zinc, () => new Shape().add(...[-1, 1].map((s) => d(0.0026, 0.0702, 0.0715, s * 0.0275, -0.0325, 10)))],
          [P.Copper, () => new Shape().add(...poles.map((x) => b(x - 0.0115, 0.0385, 0.011, x + 0.0115, 0.0465, 0.05)),
            // The braids to the moving contacts.
            ...poles.filter((x) => x).map((x) => tube([[x, 0.012, 0.05], [x + 0.002, -0.004, 0.062], [x + 0.003, -0.026, 0.058], [x + 0.002, -0.05, 0.036], [x, -0.066, 0.017]].map((p) => p.map((v) => v * k)), 0.0042 * k, 8)))],
        ],
        moving: new Map([
          [P.Insulator, b(-wide + 0.006, 0.003, 0.026, wide - 0.006, 0.013, 0.043, 0.001)],
          [P.Copper, each((x) => [b(x - 0.0105, 0.013, 0.024, x + 0.0105, 0.0285, 0.048)])()],
          [P.BlackSteel, new Shape().add(b(-0.04, -0.0695, 0.018, 0.04, -0.0615, 0.062), b(-0.04, -0.0615, 0.03, -0.0362, 0.003, 0.039), b(0.0362, -0.0615, 0.03, 0.04, 0.003, 0.039))],
        ]),
        lamp: d(0.0036, 0.0702, 0.0728, 0.019, -0.0325, 12),
        block: new Shape().add(b(-0.016, 0.013, 0.048, 0.016, 0.0175, 0.078, 0.001), b(-0.018, -0.014, 0.076, 0.018, 0.0175, 0.079, 0.001)),
      };
    };
    return { small, double: contactor(1, 0.074, [-0.056, 0.056]), triple: contactor(1.245, 0.09, [-0.064, 0, 0.064]) };
  }
}
