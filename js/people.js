'use strict';

// The drawing of the people who use the elevator. Every one is put together from
// the same few shapes, made once and shared, so that a crowd costs little more
// than what it takes to draw them; they differ in height, build, clothes, hair
// and what they carry.
class People {
  constructor(parent) {
    this.root = new Part(parent);
    this.figures = [];
  }

  static Skins = [[0.68, 0.42, 0.29], [0.56, 0.31, 0.19], [0.4, 0.2, 0.11], [0.25, 0.12, 0.065], [0.15, 0.07, 0.04], [0.74, 0.5, 0.37]];
  static Hairs = [[0.018, 0.013, 0.01], [0.05, 0.025, 0.012], [0.13, 0.06, 0.022], [0.38, 0.23, 0.08], [0.33, 0.32, 0.31], [0.2, 0.05, 0.015]];
  static Tops = [[0.05, 0.12, 0.3], [0.36, 0.05, 0.05], [0.55, 0.55, 0.52], [0.06, 0.21, 0.13], [0.5, 0.3, 0.05], [0.1, 0.1, 0.12], [0.22, 0.11, 0.27], [0.12, 0.33, 0.4]];
  static Bottoms = [[0.025, 0.035, 0.07], [0.045, 0.045, 0.05], [0.24, 0.19, 0.12], [0.06, 0.09, 0.16], [0.11, 0.075, 0.05]];
  // The heights of the hips, knees and shoulders of someone 1.72 m tall.
  static Hip = 0.88;
  static Knee = 0.47;
  static Shoulder = 1.37;

  // Standing at the origin, facing along z.
  static shapes() {
    if (People.made) return People.made;
    const { lathe, tube, box, Shape } = Shapes, { Hip, Knee } = People;
    // Turned about the upright, and flattened front to back.
    const round = (profile, deep = 1, segments = 18) => lathe(profile, segments, 1.2).alongY().map(([x, y, z]) => [x, y, z * deep], ([x, y, z]) => [x, y, z / deep]);
    const ball = (r, high, from = -90, to = 90) => Array.from({ length: 10 }, (_, k) => { const a = ((from + ((to - from) * k) / 9) * Math.PI) / 180; return [Math.max(0, r * Math.cos(a)), high * Math.sin(a)]; });
    const limb = (points, radii) => {
      const s = new Shape();
      points.slice(1).forEach((to, k) => s.add(tube([points[k], to], radii[k], 10)));
      points.forEach((p, k) => s.add(round(ball(radii[Math.min(k, radii.length - 1)] * 1.01, radii[Math.min(k, radii.length - 1)]), 1, 10).move(...p)));
      return s;
    };
    // Down from the joint it hangs by, thinner toward its foot, both ends rounded.
    const taper = (long, r0, r1) => round([[0, -long - r1], [0.7 * r1, -long - 0.7 * r1], [r1, -long], [r0, 0], [0.7 * r0, 0.7 * r0], [0, r0]], 1, 14);
    const cap = () => round(ball(0.092, 0.124, 30, 90), 1.12, 24).move(0, 1.6, 0.011);
    return (People.made = {
      torso: round([[0, 0.9], [0.152, 0.9], [0.158, 0.96], [0.142, 1.06], [0.15, 1.18], [0.178, 1.3], [0.176, 1.37], [0.125, 1.425], [0.055, 1.45], [0, 1.45]], 0.64),
      hips: round([[0, 0.8], [0.11, 0.8], [0.155, 0.85], [0.157, 0.92], [0.148, 0.965], [0, 0.965]], 0.66),
      head: new Shape().add(round([[0.05, 1.42], [0.047, 1.52]], 1, 12), round(ball(0.083, 0.115), 1.12).move(0, 1.6, 0.012), round(ball(0.013, 0.02), 1.4, 8).move(0, 1.59, 0.108)),
      // A cap a little larger than the head, down to the hairline, and the back.
      short: cap().add(round(ball(0.084, 0.115, -48, 60), 1).move(0, 1.602, -0.018)),
      long: cap().add(round([[0, 1.4], [0.075, 1.4], [0.088, 1.48], [0.09, 1.6], [0.07, 1.68], [0, 1.68]], 0.8).move(0, 0, -0.035)),
      // Limbs hang from where they turn. An arm is a little bent.
      arm: limb([[0, 0, 0], [0.018, -0.27, -0.012], [0.012, -0.49, 0.045]], [0.045, 0.039]),
      hand: round(ball(0.038, 0.055), 0.6, 10).move(0.01, -0.545, 0.055),
      thigh: taper(Hip - Knee, 0.08, 0.056),
      shin: taper(Knee - 0.09, 0.056, 0.044),
      shoe: box(-0.042, -Knee, -0.075, 0.042, 0.075 - Knee, 0.16, 0.02),
      pack: box(-0.13, 1.0, -0.25, 0.13, 1.4, -0.1, 0.035),
      case: new Shape().add(box(-0.03, -0.92, -0.17, 0.05, -0.64, 0.25, 0.012), tube([[0.01, -0.64, -0.02], [0.01, -0.585, 0.0], [0.01, -0.585, 0.1], [0.01, -0.64, 0.12]], 0.008, 6)),
    });
  }

  // One of them, a part for each thing that moves.
  figure() {
    const { shapes: S } = People, s = S(), root = new Part(this.root), part = (parent, ...of) => { const p = new Part(parent); for (const [material, shape] of of) p.shapes.set(material, shape); return p; };
    const paint = () => ({ color: [0, 0, 0], rough: 0.85 });
    const wear = { skin: { color: [0, 0, 0], rough: 0.55 }, hair: { color: [0, 0, 0], rough: 0.6 }, top: paint(), bottom: paint(), shoe: { color: [0.02, 0.017, 0.015], rough: 0.4 }, bag: { color: [0, 0, 0], rough: 0.6 } };
    const f = { root, wear, look: null };
    part(root, [wear.top, s.torso], [wear.bottom, s.hips], [wear.skin, s.head]);
    f.short = part(root, [wear.hair, s.short]);
    f.long = part(root, [wear.hair, s.long]);
    f.pack = part(root, [wear.bag, s.pack]);
    f.arms = [0, 1].map(() => part(root, [wear.top, s.arm], [wear.skin, s.hand]));
    f.case = part(f.arms[0], [wear.bag, s.case]);
    f.legs = [0, 1].map(() => { const thigh = part(root, [wear.bottom, s.thigh]); return { thigh, shin: part(thigh, [wear.bottom, s.shin], [wear.shoe, s.shoe]) }; });
    return f;
  }
  // Dressed as this person, by a number that is theirs.
  static dress(f, { look, mass }) {
    if (f.look === look) return;
    f.look = look;
    let left = look;
    const of = (n) => { const k = left % n; left = Math.floor(left / n); return k; }, { wear } = f, { Skins, Hairs, Tops, Bottoms } = People;
    wear.skin.color = Skins[of(Skins.length)];
    wear.hair.color = Hairs[of(Hairs.length)];
    wear.top.color = Tops[of(Tops.length)];
    wear.bottom.color = Bottoms[of(Bottoms.length)];
    f.long.visible = of(2) === 1;
    f.short.visible = !f.long.visible;
    const bag = of(5);
    f.pack.visible = bag === 0;
    f.case.visible = bag === 1;
    wear.bag.color = Bottoms[of(Bottoms.length)];
    f.tall = 0.93 + 0.13 * (of(100) / 100);
    f.broad = Math.min(1.3, Math.max(0.86, Math.sqrt(mass / (78 * f.tall ** 2))));
  }

  // Swung about a line across them, at x and y.
  static swing(part, x, y, turn) {
    const c = Math.cos(turn), s = Math.sin(turn);
    part.local = [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, x, y, 0, 1];
  }

  // Each where they are and in step with how far they have walked. Those out of
  // the view are left out.
  pose(lift, seen = () => true) {
    const { people } = lift.traffic, { figures } = this, { Hip, Knee, Shoulder } = People;
    let used = 0;
    for (const p of people) {
      const y = p.inside ? lift.h : lift.floors[p.floor];
      if (p.shown <= 0 || !seen([p.x, y + 0.9, p.z], 1.1)) continue;
      const f = (figures[used] = figures[used] || this.figure());
      ++used;
      People.dress(f, p);
      const grown = f.tall * (1 - (1 - p.shown) ** 2), c = Math.cos(p.turn) * grown, s = Math.sin(p.turn) * grown, w = f.broad;
      // A step for each leg to so much floor; the body rises and falls with them.
      const step = (p.stride / (0.74 * f.tall)) * Math.PI, go = p.going, bob = 0.018 * go * (Math.cos(2 * step) - 1);
      f.root.visible = true;
      f.root.local = [c * w, 0, -s * w, 0, 0, grown, 0, 0, s * w, 0, c * w, 0, p.x, y + bob * grown, p.z, 1];
      f.legs.forEach(({ thigh, shin }, k) => {
        const at = step + k * Math.PI;
        People.swing(thigh, k ? 0.078 : -0.078, Hip, -0.42 * go * Math.sin(at));
        People.swing(shin, 0, Knee - Hip, go * (0.08 + 0.62 * Math.max(0, Math.cos(at)) ** 1.5));
      });
      f.arms.forEach((arm, k) => {
        const way = k ? 1 : -1, held = !k && f.case.visible ? 0.35 : 1;
        People.swing(arm, way * 0.19, Shoulder, 0.38 * held * go * Math.sin(step + k * Math.PI));
        if (!k) { arm.local[0] = -1; }  // the other's likeness
      });
    }
    for (let k = used; k < figures.length; ++k) figures[k].root.visible = false;
  }
}
