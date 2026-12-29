'use strict';

// The people who use an elevator. They come to a landing, press its button and
// wait, get in when the doors are open and the car is going their way, press
// their floor's button, ride, and get out. They work the elevator only as anyone
// would, by its buttons and by standing in its light curtain, and the car feels
// each one's weight as they step over its sill.
//
// Places are as they are drawn: x to the right seen from the car, and z from the
// landings toward the car. Sizes, paces and weights are this simulation's own.
const Traffic = (() => {
  const { abs, min, max, hypot, floor: whole, log, sqrt, cos, PI } = Math;
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const { Pound, Capacity } = Hydraulics;

  const Tick = 0.01;     // they move this often
  const Pace = 1.25;     // how fast they walk, m/s
  const Room = 0.42;     // how near one another they care to be
  const Slow = 0.054;    // how much deeper the doorway is with a slow panel to each door
  const Sill = 0.09;     // the middle of the gap between the landing's sill and the car's
  const Pass = 0.26;     // how far off the doorway's middle they go through it
  const Outside = -0.62, Lobby = [-1.5, -0.42];  // where they line up to get in, and the landing's floor
  const Most = 9;        // as many as can wait at a landing
  const Full = 0.96;     // they get in until the car has this much of what it may carry
  // Where they wait, clear of those getting out.
  const Waiting = [[0.72, -0.72], [-0.72, -0.78], [1.12, -0.95], [-0.95, -1.2], [0.72, -1.3], [0.3, -1.45], [-0.45, -1.45], [1.22, -1.42], [-1.0, -0.72]];

  const Patterns = {
    all: { name: 'Between all the floors' },
    up: { name: 'Mostly up, as in the morning' },
    down: { name: 'Mostly down, as in the evening' },
  };

  // The same people again from the same seed, for the tests.
  const chances = (seed) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // In the doorway, something takes up this much of it: each panel stops this far
  // from where its leading edge stands shut. The door simulator has a hand and a
  // gauge to put there.
  const reach = Object.getOwnPropertyDescriptor(Mechanism.prototype, 'obstructionReach').get;
  Object.defineProperty(Mechanism.prototype, 'obstructionReach', {
    configurable: true,
    get() { return this.obstruction === 'person' ? (this.entrance.side ? Entrance.Half + 0.2 : 0.2) : reach.call(this); },
  });

  return class Traffic {
    static Patterns = Patterns;
    static Most = 20;  // people a minute
    static settings() { return { rate: 0, pattern: 'all' }; }

    constructor(lift, seed = whole(Math.random() * 2 ** 31)) {
      this.lift = lift;
      this.settings = Traffic.settings();
      this.seed(seed);
      this.clear();
    }
    seed(seed) { this.chance = chances(seed); }

    // Everyone gone, and nothing counted.
    clear() {
      this.people = [];
      this.time = this.owed = 0;
      this.next = null;      // when the next one comes
      this.weight = 0;       // theirs in the car, as the car feels it, in kg
      this.carried = this.boarded = this.waited = this.gaveUp = 0;
    }
    restore() { this.settings = Traffic.settings(); this.clear(); }

    set(name, value) {
      this.settings[name] = value;
      this.next = null;
      this.lift.wake();
    }
    // Everyone gone at once, and no more of them.
    dismiss() {
      const { lift } = this;
      lift.works.load -= this.weight;
      this.block(lift.car, false);
      this.settings.rate = 0;
      this.clear();
      lift.wake();
    }
    // One more, now.
    send() { this.arrive(); this.lift.wake(); }

    get still() { return !this.settings.rate && !this.people.length; }
    get waiting() { return this.people.filter((p) => p.state === 'coming' || p.state === 'waiting' || p.state === 'entering' && !p.inside); }
    get riding() { return this.people.filter((p) => p.inside); }
    get averageWait() { return this.boarded ? this.waited / this.boarded : 0; }

    // ---- Where they can stand. ----

    get plan() {
      const { entrance: kind } = this.lift.car;
      if (this.planned?.kind === kind) return this.planned;
      const behind = kind.side && kind.panels > 1 ? Slow : 0, [x0, x1] = Cab.span(kind), z1 = 0.245 + behind, spots = [];
      // In rows across the car, the back one first. The last to be taken are those
      // just inside the doors, that others have to get by.
      const across = Math.round((x1 - x0) / 0.5), wide = (x1 - x0 - 0.52) / (across - 1);
      for (const [row, deep] of [1.1, 0.7, 0.3].entries()) for (let k = 0; k < across; ++k) {
        const x = x0 + 0.26 + k * wide;
        spots.push({ x, z: z1 + deep, want: -row + 0.35 * abs(x) - (row === 2 && abs(x) < 0.5 ? 2 : 0) });
      }
      const [w0, w1] = kind.side ? [Entrance.Half + 0.62, 1.5].map((v, i) => (i ? v : -v)) : [-1.5, 1.5];
      return (this.planned = {
        kind, spots, car: [x0 + 0.2, x1 - 0.2, z1 + 0.2, z1 + 1.36 - 0.2], inner: z1 + 0.24, outer: Outside - behind, wall: [-0.27 - behind, z1],
        edge: [w0, w1], waiting: Waiting.map(([x, z]) => [clamp(x, w0 + 0.22, w1 - 0.22), z - behind]),
      });
    }

    // ---- Coming to a landing. ----

    pick(from) { return from[whole(this.chance() * from.length)]; }
    trip() {
      const all = this.lift.floors.map((_, k) => k), upper = all.slice(1), { pattern } = this.settings;
      const most = pattern !== 'all' && this.chance() < 0.85;
      if (most) return pattern === 'up' ? [0, this.pick(upper)] : [this.pick(upper), 0];
      const from = this.pick(all);
      return [from, this.pick(all.filter((k) => k !== from))];
    }
    arrive([from, to] = this.trip()) {
      const { plan } = this, there = this.people.filter((p) => p.floor === from && p.spot && !p.inside && p.state !== 'leaving');
      const spot = plan.waiting.find((s) => !there.some((p) => p.spot === s));
      if (there.length >= Most || !spot) { ++this.gaveUp; return null; }
      // Weights spread about 175 lb, few of them far from it.
      const normal = sqrt(-2 * log(1 - this.chance())) * cos(2 * PI * this.chance());
      const side = spot[0] < 0 ? 0 : 1, p = {
        from, to, floor: from, way: Math.sign(to - from), state: 'coming', spot, inside: false,
        mass: clamp(175 + 32 * normal, 105, 290) * Pound, look: whole(this.chance() * 2 ** 30), pace: Pace * (0.88 + 0.24 * this.chance()),
        x: plan.edge[side], z: clamp(spot[1] - 0.1 + 0.3 * this.chance(), ...Lobby), vx: 0, vz: 0, turn: side ? -PI / 2 : PI / 2, stride: 0, going: 0,
        since: this.time, patience: 120 + 150 * this.chance(), react: 0.4 + 0.8 * this.chance(), shown: 0, felt: 0, stuck: 0,
      };
      this.people.push(p);
      return p;
    }

    // ---- What they see of the elevator. ----

    // Whether it takes passengers.
    get serving() { const { settings: s, contacts: c } = this.lift; return s.power && s.mode === 'auto' && s.fire === 'off' && s.fire2 === 'off' && !c.FS && !c.LO && !s.carStop; }
    look() {
      const { lift } = this, m = lift.car, open = min(m.car[0], m.hatch[0]) / m.entrance.travel, clear = m.obstruction === 'none' || m.obstruction === 'person';
      const level = abs(lift.h - lift.floors[lift.near]) < 0.045 && abs(lift.v) < 0.05;
      const { serving } = this, up = lift.goingUp, down = lift.goingDown, nudging = !!lift.contacts.NT;
      this.seen = {
        floor: lift.near, serving, way: up === down ? 0 : up ? 1 : -1,
        // Wide enough to go through, and to start for. Nobody starts in past the
        // buzzer.
        passable: level && clear && open > 0.6, inviting: level && clear && open > 0.75 && lift.control.state !== 'closing' && !nudging,
        away: abs(lift.h - lift.floors[lift.near]) > 0.5,
      };
      this.load = lift.works.load;  // the freight alone, as board() has it
    }
    // A button pressed, unless its lamp says someone has.
    press(p, name) {
      if (this.lift.lit(name)) { p.react = max(p.react, 0.6); return; }
      if ((p.react -= Tick) > 0) return;
      p.react = 1.5 + this.chance();
      this.lift.press(name);
    }

    // ---- What each does next. ----

    decide(p) {
      const s = this.seen, { plan } = this, here = s.floor === p.floor, at = (x, z, near = 0.12) => hypot(p.x - x, p.z - z) < near;
      switch (p.state) {
        case 'coming':
        case 'waiting': {
          p.goal = p.spot;
          if (p.state === 'coming' && at(...p.spot, 0.25)) p.state = 'waiting';
          if (this.time - p.since > p.patience && !(here && s.inviting) || !s.serving && p.state === 'waiting' && (p.put = (p.put || 0) + Tick) > 4) { ++this.gaveUp; this.leave(p); break; }
          if (p.state === 'coming') break;
          // Those getting out go first.
          if (here && s.inviting && s.serving && (s.way === 0 || s.way === p.way)) {
            if (this.alighting) break;
            const room = this.boarding(p);
            if (room) { p.state = 'entering'; p.place = room; p.via = 0; } else p.refused = true;
          } else if (p.refused) {
            // Left behind by a full car, they press again once it has gone.
            if (!here || s.away) p.refused = false;
          } else if (s.serving) {
            this.press(p, `hall${p.floor + 1}${p.way > 0 ? 'U' : 'D'}`);
          }
          break;
        }
        case 'entering':
          if (p.via === 0) {
            p.goal = [clamp(p.x, -Pass, Pass), plan.outer];
            if (!s.passable || !here || !s.serving) { p.state = 'waiting'; p.place = null; break; }
            if (abs(p.x) < Pass + 0.06 && p.z > plan.outer - 0.25) {
              if (!s.inviting || !this.free(p, 1)) break;
              p.via = 1;
            }
          }
          if (p.via === 1) {
            p.goal = [clamp(p.x, -Pass, Pass), plan.inner];
            if (p.z > plan.inner - 0.08) { p.via = 2; p.state = 'riding'; p.react = 0.3 + 0.5 * this.chance(); this.waited += this.time - p.since; ++this.boarded; }
          }
          break;
        case 'riding': {
          p.goal = [p.place.x, p.place.z];
          const stop = s.floor === p.to || !s.serving;
          if (stop && s.passable) { p.state = 'alighting'; p.via = 0; break; }
          if (s.serving && !(s.floor === p.to && !s.away)) this.press(p, `car${p.to + 1}`);
          // Too late for the doors, they press it again.
          else if (s.serving && this.lift.control.state === 'closed') this.press(p, `car${p.to + 1}`);
          break;
        }
        case 'alighting':
          if (p.via === 0) {
            p.goal = [clamp(p.x, -Pass, Pass), plan.inner];
            if (!s.passable) { p.state = 'riding'; break; }
            if (abs(p.x) < Pass + 0.06 && p.z < plan.inner + 0.25 && this.free(p, -1)) { p.via = 1; p.floor = s.floor; }
          }
          if (p.via === 1) {
            p.goal = [clamp(p.x, -Pass, Pass), plan.outer];
            if (p.z < plan.outer + 0.1) { if (s.floor === p.to) ++this.carried; this.leave(p); }
          }
          break;
        case 'leaving':
          if (abs(p.x - p.goal[0]) < 0.1) p.gone = true;
          break;
      }
    }
    leave(p) {
      const { edge } = this.plan, side = p.x + 0.6 * (this.chance() - 0.5) < 0 ? 0 : 1;
      Object.assign(p, { state: 'leaving', place: null, spot: null, goal: [edge[side], -1.12 - 0.12 * this.chance()] });
    }
    // A place in the car for one more, if there is one and it can bear them.
    boarding(p) {
      const aboard = this.people.filter((q) => q.place);
      if (this.load + aboard.reduce((sum, q) => sum + q.mass, p.mass) > Full * Capacity) return null;
      let best = null;
      for (const spot of this.plan.spots) if (!aboard.some((q) => q.place === spot) && (!best || spot.want > best.want)) best = spot;
      return best;
    }
    // Whether the doorway is free for one more going this way.
    free(p, way) {
      const { outer, inner } = this.plan;
      return !this.people.some((q) => {
        if (q === p || q.via !== 1 || q.state !== 'entering' && q.state !== 'alighting') return false;
        return (q.state === 'entering' ? 1 : -1) !== way || (way > 0 ? q.z - outer : inner - q.z) < 0.55;
      });
    }

    // ---- Walking. ----

    move(p) {
      const { plan } = this, [gx, gz] = p.goal, dx = gx - p.x, dz = gz - p.z, far = hypot(dx, dz), set = p.state === 'waiting' || p.state === 'riding';
      // Easing off as they get there, to a standstill.
      const want = far < 0.03 ? 0 : min(p.pace, 3 * far), k = min(1, Tick / 0.18);
      let ux = far ? (dx / far) * want : 0, uz = far ? (dz / far) * want : 0;
      // Round one another; whoever is standing gives way most. Held up long, they
      // squeeze by, and in the end get by regardless.
      const press = p.stuck > 5 ? 0 : p.stuck > 2.5 ? 0.15 : 1;
      for (const q of this.people) {
        if (q === p || q.floor !== p.floor && !(q.inside && p.inside) || q.inside !== p.inside) continue;
        const ax = p.x - q.x, az = p.z - q.z, d = hypot(ax, az) || 0.01;
        if (d >= Room) continue;
        const push = (press * (set ? 1.5 : 0.8) * (Room - d)) / Room / d;
        ux += (ax || 0.01) * push;
        uz += az * push;
      }
      p.vx += (ux - p.vx) * k;
      p.vz += (uz - p.vz) * k;
      const speed = hypot(p.vx, p.vz);
      // On their way in or out, an inch off their line is as bad as a yard: they
      // may not start through the doorway from there.
      p.stuck = (far > 0.2 || p.state === 'entering' || p.state === 'alighting') && speed < 0.15 ? p.stuck + Tick : max(0, p.stuck - 2 * Tick);
      p.x += p.vx * Tick;
      p.z += p.vz * Tick;
      this.bound(p, plan);
      p.stride += speed * Tick;
      p.going += (min(1, speed / Pace) - p.going) * min(1, Tick / 0.12);
      // Facing where they go, and once there the doors.
      const facing = speed > 0.25 ? Math.atan2(p.vx, p.vz) : set ? (p.inside ? PI : Math.atan2(-0.5 * p.x, 1)) : p.turn;
      const by = Math.atan2(Math.sin(facing - p.turn), cos(facing - p.turn));
      p.turn += clamp(by, -5 * Tick, 5 * Tick);
      p.shown = p.gone ? p.shown - Tick / 0.2 : min(1, p.shown + Tick / 0.25);
    }
    // Kept off the walls, the car's and the landing's, and in the doorway to its
    // middle.
    bound(p, { car: [x0, x1, , z1], inner, outer, edge }) {
      if (p.via === 1 && (p.state === 'entering' || p.state === 'alighting')) {
        p.x = clamp(p.x, -Pass - 0.06, Pass + 0.06);
        p.z = clamp(p.z, outer - 0.4, inner + 0.4);
      } else if (p.inside) {
        p.x = clamp(p.x, x0, x1);
        p.z = clamp(p.z, inner - 0.06, z1);
      } else {
        p.x = clamp(p.x, ...edge);
        p.z = clamp(p.z, Lobby[0], Lobby[1]);
      }
    }

    // ---- All of them, run on with the elevator. ----

    step(dt) {
      if (this.still) return;
      this.owed += dt;
      if (this.owed < Tick - 1e-9) return;
      this.owed -= Tick;
      this.time += Tick;
      const { rate } = this.settings, { lift } = this;
      this.look();
      if (rate && this.seen.serving) {
        // Coming by chance, so many a minute.
        const gap = () => (-log(1 - this.chance()) * 60) / rate;
        if (this.next === null) this.next = this.time + min(3, gap());
        if (this.time >= this.next) { this.arrive(); this.next = this.time + gap(); }
      }
      this.alighting = this.people.some((p) => p.state === 'alighting' || p.state === 'riding' && this.seen.floor === p.to);
      for (const p of this.people) this.decide(p);
      let weight = 0, blocked = false;
      for (const p of this.people) {
        this.move(p);
        // Over the sill, a foot at a time.
        p.inside = p.z > Sill;
        const { wall: [w0, w1] } = this.plan;
        weight += p.mass * clamp((p.z - Sill + 0.15) / 0.3, 0, 1);
        blocked = blocked || p.z > w0 + 0.12 && p.z < w1 - 0.02;
      }
      this.weight = weight < 1e-6 ? 0 : weight;
      this.people = this.people.filter((p) => !p.gone || p.shown > 0);
      this.block(lift.car, blocked);
    }
    // Someone in the doorway breaks the light curtain, and if that is off the doors
    // close on them.
    block(m, blocked) {
      if (blocked) {
        if (m.obstruction !== 'none' || !(min(m.car[0], m.hatch[0]) > 0)) return;
        m.setObstruction('person');
        this.lift.stir();
      } else if (m.obstruction === 'person') {
        m.setObstruction('none');
        this.lift.stir();
      }
    }
  };
})();
