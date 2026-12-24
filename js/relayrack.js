'use strict';

// A controller's relays on their panel, each with its armature moving and its
// contacts closing as it pulls in, a lamp that shows its coil is fed, and a
// red stop on any that is held by hand. The covers are off.
class RelayRack {
  // On this face, the small relays and the contactors each where a function of
  // its place in its row and of the row says. The selector's own go with it,
  // unless they are drawn there.
  constructor(root, controller, face, small, big, own = null) {
    const P = Hoistway.Paint, shapes = RelayRack.shapes(), still = new Part(root);
    this.relays = {};
    this.fine = new Part(root);
    const place = (name, [x, y], kind) => {
      for (const [material, shape] of shapes[kind].still) still.put(material, shape().move(x, y, face));
      still.put(P.DialInk, Look.letters(name, x, y - (kind === 'big' ? 0.0675 : 0.0445), kind === 'big' ? 0.013 : 0.0095, face + 0.0135, face + 0.0142));
      const armature = new Part(this.fine), lamp = new Part(this.fine), block = new Part(this.fine), glow = Look.lamp([1, 0.45, 0.1]);
      for (const [material, shape] of shapes[kind].moving) armature.shapes.set(material, shape);
      lamp.shapes.set(glow, shapes[kind].lamp);
      lamp.at(x, y, face);
      block.shapes.set(P.StopRed, shapes[kind].block);
      this.relays[name] = { armature, block, glow, at: [x, y, face], travel: kind === 'big' ? 0.0098 : 0.0065 };
    };
    controller.rows.forEach((row, j) => row.forEach((relay, i) => place(relay.name, small(i, j), 'small')));
    controller.contactors.forEach((relay, i) => place(relay.name, big(i), 'big'));
    if (own) controller.magnets.forEach((relay, i) => place(relay.name, own(i), 'big'));
  }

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
