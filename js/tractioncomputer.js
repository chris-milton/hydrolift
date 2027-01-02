'use strict';

// How fast to go: worked out two hundred times a second and sent to the drive,
// so that the car gets up to speed, slows and stops without a jerk anywhere.
// Speeding up, the speed follows from the time. Slowing down, it follows from
// how far there is left to go, whatever has happened on the way.
class Pattern {
  constructor() { this.stop(); }
  stop() { this.v = this.a = 0; this.state = 'idle'; this.hurry = false; }
  start() { this.stop(); this.state = 'speeding'; }

  // The speed for so far from the floor, slowing at a steady rate until the
  // last, and then letting up on that evenly to nothing.
  static curve(left, { slow, soft }) {
    const near = slow ** 3 / (6 * soft * soft);
    if (left <= near) {
      const t = Math.cbrt((6 * Math.max(0, left)) / soft);
      return { v: (soft * t * t) / 2, a: soft * t };
    }
    return { v: Math.sqrt((slow * slow / (2 * soft)) ** 2 + 2 * slow * (left - near)), a: slow };
  }
  // How far it takes to stop from a speed, speeding up as it is.
  static stopping(v, a, { slow, soft, roll }) {
    let gone = 0;
    if (a > 0) { const t = a / roll; gone = v * t + (a * t * t) / 3; v += (a * t) / 2; }
    const most = Math.min(slow, Math.sqrt((2 * v) / (1 / roll + 1 / soft))), t = most / roll;
    gone += v * t - (roll * t ** 3) / 6;
    v -= (most * t) / 2;
    const last = (most * most) / (2 * soft);
    return gone + Math.max(0, v * v - last * last) / (2 * most || 1) + most ** 3 / (6 * soft * soft);
  }

  // On by a moment, with so far left to the floor it is to stop at, or no end
  // of it. False once it is there.
  step(dt, left, r) {
    if (this.state === 'speeding') {
      if (left <= Pattern.stopping(this.v, Math.max(0, this.a), r) + this.v * dt) this.state = 'easing';
      else {
        const over = this.v + (this.a * Math.abs(this.a)) / (2 * r.roll) - r.top;
        const goal = Math.abs(over) < 1e-4 && Math.abs(this.a) < 2 * r.roll * dt ? 0 : over > 0 ? -r.slow : r.fast;
        const by = (goal > this.a ? (this.a < 0 ? r.roll : r.start) : r.roll) * dt;
        this.a += Math.min(by, Math.max(-by, goal - this.a));
        this.v += this.a * dt;
        if (this.a >= 0 && this.v > r.top - 1e-3 && this.v < r.top + 1e-3) { this.v = r.top; this.a = 0; }
      }
    }
    if (this.state === 'easing') {
      const c = Pattern.curve(left, r);
      this.a -= r.roll * dt;
      if (this.a <= -c.a || this.v >= c.v) this.state = 'slowing';
      else this.v += this.a * dt;
    }
    if (this.state === 'slowing') {
      // In a hurry it slows from there on as hard as it takes, and never waits.
      const hard = Math.min(r.hurry, Math.max(r.slow, (1.15 * this.v * this.v) / (2 * Math.max(left, 1e-3))));
      const rate = this.hurry ? { ...r, slow: hard, soft: 4 * r.soft } : r, c = Pattern.curve(left, rate);
      const free = -c.a + (left < r.near ? 6 : 2) * (c.v - this.v), goal = this.hurry ? Math.min(0, free) : free, by = (this.hurry ? 40 : 5) * r.soft * dt;
      this.a += Math.min(by, Math.max(-by, goal - this.a));
      this.v = Math.max(this.v + this.a * dt, Math.min(this.v, r.creep));
      if (left <= this.v * Pattern.Lead) {
        // There already, faster than it should be: down as hard as it may.
        if (this.v > 2 * r.creep) return this.halt(dt, r.hurry);
        this.stop();
        return false;
      }
    }
    return true;
  }
  // Brought to a stop wherever it is.
  halt(dt, rate) {
    this.a = -rate;
    this.v -= rate * dt;
    if (this.v <= 0) this.stop();
    return this.v > 0;
  }
}
Pattern.Lead = 0.09;  // how long the car goes on after the pattern stops

// The traction elevator's computer. It knows where the car is to a fraction of
// an inch all the way up, by counting the holes in the tape from floors whose
// places it has learned, so it needs no slowdown magnets: it works out for
// itself when to begin. The magnets at each landing are for leveling, for the
// doors, and to check the count.
class TractionComputer extends Computer {
  static Relays = [
    ['SFC', 'Safety string: let go by the safety processor as well as by the string', (c, i, o) => i.string && o.SFC],
    ['RUN', 'Run: only with the doors locked, or in the door zone', (c, i, o) => c.SFC && o.RUN && (o.proved || i.tape.DZ)],
    ['RUNA', 'Run, a second one', (c, i, o) => c.SFC && o.RUNA && (o.proved || i.tape.DZ)],
    ['UP', 'Up: the drive may turn that way, short of the up limit', (c, i, o) => c.RUN && o.UP && i.upLimit],
    ['DNR', 'Down: the drive may turn that way, short of the down limit', (c, i, o) => c.RUN && o.DNR && i.downLimit],
    ['DON', 'Drive on', (c, i, o) => c.RUN && c.RUNA && o.DON],
    ['BRK', 'Brake', (c, i, o) => c.RUN && c.RUNA && o.BRK],
    Computer.Cam,
  ];
  static Contactors = [
    ['MC', 'Motor contactor: the drive to the hoist motor', (c, i, o) => i.power && c.SFC && o.MCC, { pick: 0.04, drop: 0.03 }],
    ['BK', 'Brake contactor', (c, i, o) => i.power && c.MC && c.BRK, { pick: 0.03, drop: 0.02 }],
  ];
  // What is wired to its main board, and what the tape's head has besides the
  // position sensors.
  static Main = { inputs: ['CS', 'CTS', 'HC', 'SS', 'GS', 'HDC', 'DLT', 'DLM', 'DLB', 'UN', 'DN', 'UT', 'DT', 'UTS', 'DTS', 'INS', 'IU', 'ID', 'ACC', 'AU', 'AD', 'IND', 'GBP', 'LBP', 'BLS', 'DRR', 'OL'], outputs: ['SFC', 'RUN', 'RUNA', 'RC', 'UP', 'DNR', 'DON', 'BRK', 'MCC'] };
  static CarTop = ['UL', 'DL', 'DZ'];
  static Rate = 0.3048 / 60;
  // The most its top speed may be set to, and the least, the most and what is set of the
  // volts that lift the brake and those that hold it.
  static Fastest = 300;
  static Pick = [20, 400, 230];
  static Hold = [20, 400, 160];
  static Off = 3 * Tape.Inch;  // from a floor, without its magnet, and it is not at it

  constructor(floors = Traction.Stops.set) {
    const v = Computer.variable, a = 'fpm/s', j = 'fpm/s²';
    super(floors, TractionComputer.Relays, TractionComputer.Contactors, {
      'Car Motion': {
        top: v('Top Speed', 100, new.target.Fastest, 200, 'fpm', 0, 'How fast it goes between floors'),
        accel: v('Acceleration', 50, 300, 92, a, 0, 'How quickly it gets up to speed'),
        decel: v('Decel Rate', 50, 300, 92, a, 0, 'How quickly it slows down'),
        start: v('Soft Start Jerk', 50, 480, 125, j, 0, 'How quickly it starts to speed up'),
        roll: v('Roll Over Jerk', 50, 480, 125, j, 0, 'How quickly it stops speeding up, and starts to slow'),
        soft: v('Decel Jerk', 50, 480, 125, j, 0, 'How quickly it lets up on slowing as it comes to the floor'),
        near: v('Floor Targ Dis', 1.2, 25, 12, 'in', 1, 'How far out it begins to follow the tape closely'),
        level: v('Leveling Speed', 1, 15, 5, 'fpm', 1, 'The slowest it comes in to a floor'),
        relevel: v('Relevel Speed', 1, 15, 6, 'fpm', 1, 'How fast it is brought back level'),
        delay: v('Relev Dly Tim', 0, 2, 0.5, 's', 1, 'How long the car must be off level before it is brought back'),
        inspect: v('Inspect Speed', 1, 150, 40, 'fpm', 0, 'How fast it goes on inspection'),
        recover: v('Recovery Speed', 15, 100, 50, 'fpm', 0, 'How fast it goes to find a floor'),
        hurry: v('Em Decel Rate', 80, 360, 180, a, 0, 'How quickly it slows if it comes to a terminal switch too fast'),
        rest: v('Stop Decel Rate', 5, 225, 90, a, 0, 'How quickly it stops when the inspection button is let go'),
        over: v('Overspeed Trip', 80, 125, 110, '%', 0, 'The share of top speed at which it stops the car'),
        pattern: v('Pattern Delay', 0, 3, 0, 's', 1, 'From the drive being ready to starting'),
        drop: v('MC Drop Dly Tim', 0.5, 3, 1, 's', 1, 'From stopping to opening the motor contactor'),
      },
      Brake: {
        pickDelay: v('Brake Pick Del', 0, 5, 0, 's', 1, 'From the drive being ready to lifting the brake'),
        take: v('Drive Pick Del', 0, 0.5, 0, 's', 2, 'From the brake being lifted to the drive taking the car, which drifts until then'),
        pickTime: v('Brake Pick Time', 0.1, 6, 3, 's', 1, 'How long the brake’s coil gets its picking voltage'),
        pick: v('Brake Pick Volt', ...new.target.Pick, 'V', 0, 'What it takes to lift the shoes'),
        hold: v('Brake Hold Volt', ...new.target.Hold, 'V', 0, 'What it takes to keep them lifted'),
        dropDelay: v('Brake Drop Del', 0, 5, 0.1, 's', 1, 'From stopping to setting the brake'),
      },
      ...Computer.Groups(floors),
    });
    this.reset();
  }

  install() {
    super.install();
    this.learned = Traction.heights(this.floors);
    this.rated = 0;
    this.limits();
  }
  adjust(key, value) { super.adjust(key, value); this.limits(); }
  // The farthest out the car's cam is long enough for. Beyond that it would have
  // gone by the switch, and let it make again, before the car was at the end.
  static Reach = 2.95;
  // Where the terminal switches belong for its speed: the slowdown just inside
  // where it should have begun to slow for the last landing, and the emergency
  // one inside that, with how fast it may be going there, which is told to the
  // safety processor whenever it comes out another.
  limits() {
    const { top } = this.v, r = this.rates(top), full = Pattern.stopping(r.top, 0, r);
    this.ends = { slow: Math.min(TractionComputer.Reach, Math.max(0.93 * full, 0.25)), emergency: Math.max(0.45 * full, 0.15) };
    const end = Math.ceil(Math.max(50, (1.25 * Pattern.curve(this.ends.emergency, r).v) / TractionComputer.Rate));
    if (end !== this.rated) this.guard.v.end = this.rated = end;
    // One moved past the car in the middle of a run has not been come to.
    if (this.io) Object.assign(this.io, { UT: false, DT: false });
  }
  // The variables that go into the pattern, in meters and seconds.
  rates(top) {
    const { v } = this, f = TractionComputer.Rate;
    return { top: top * f, fast: v.accel * f, slow: v.decel * f, start: v.start * f, roll: v.roll * f, soft: v.soft * f, creep: v.level * f, hurry: v.hurry * f, near: v.near * Tape.Inch };
  }

  boot() {
    super.boot();
    this.pattern = this.pattern || new Pattern();
    this.pattern.stop();
    this.phase = 'idle';     // then start, pick, run, hold, drop
    this.time = 0;           // in that phase
    this.driving = 0;        // the way it is being driven
    this.want = 0;           // the way it is to go
    this.gait = 'run';       // or level, or hand
    this.target = null;      // where it is to stop, once it knows
    this.next = 0;           // the floor it will come to
    this.at = this.offset = this.unread = 0;
    this.counted = null;
    this.lifted = 0;         // how long the brake's coil has been fed
    this.freed = 0;          // and how long its shoes have been off, at the start
    this.learning = null;
    this.tuning = false;
    this.unfound = this.deaf = false;
  }
  reset() { super.reset(); this.known = true; }
  halt() {
    super.halt();
    this.target = null;
    this.learning = null;
    if (this.phase === 'run' || this.phase === 'pick' || this.phase === 'start') { this.phase = 'idle'; this.pattern.stop(); this.driving = 0; }
    this.want = 0;
  }

  read(i) { return Object.assign(super.read(i), { BLS: i.lifted, DRR: i.drive.ready, OL: !i.overload, PWR: i.power }); }

  // ---- Where the car is. ----

  // The drive says how fast the motor turns, and that carries it on between one
  // hole in the tape and the next. Once the safety processor finds that the
  // holes are not being read it goes by the motor alone, to the nearest floor.
  where(dt, io, i) {
    const { seen: was, learned, top } = this, { Count, Inch } = Tape, moved = i.drive.car * dt;
    if (this.counted === null) { this.counted = i.count; this.at = (i.count + 0.5) * Count; this.offset = 0; }
    this.at += moved;
    this.unmoved = Math.abs(i.drive.car) > 0.05;
    this.unread = i.count === this.counted ? this.unread + Math.abs(moved) : 0;
    this.counted = i.count;
    if (this.guard.trip === 'Pls Er') { this.deaf = true; this.known = false; }
    const least = i.count * Count + this.offset;
    if (!this.deaf) this.at = Math.min(least + Count, Math.max(least, this.at));
    if (this.learning) return;

    // Coming to a terminal switch, which is always in the same place.
    for (const [name, way, floor] of [['UT', 1, top], ['DT', -1, 0]]) {
      if (this.driving !== way || io[name] || !was[name]) continue;
      const place = learned[floor] - way * this.ends.slow, off = this.at - place;
      if (this.known && Math.abs(off) > 6 * Inch) this.fail(`${name} Count`, false);
      if (!this.known || Math.abs(off) > 6 * Inch) {
        this.correct(place);
        this.place(floor);
        this.known = true;
        if (this.run) { this.next = floor; this.target = learned[floor]; this.stopping = true; }
      }
      // Too fast there for the usual slowdown.
      if (this.phase === 'run' && this.gait === 'run' && this.pattern.v > 1.15 * Pattern.curve(this.ends.slow, this.rates(this.v.top)).v) {
        this.fail(`${name} Emerg Slowdown`, false);
        Object.assign(this, { target: learned[floor], stopping: true });
        Object.assign(this.pattern, { state: 'slowing', hurry: true });
      }
    }

    // At a landing, all three sensors on its magnet. Which one, by the count or
    // else by the magnets for that.
    const on = io.UL && io.DL && io.DZ, near = this.nearest;
    if (on) {
      const read = this.landing(io), off = this.at - learned[near], sure = this.known && Math.abs(off) < 6 * Inch;
      if (sure && read !== near && this.still) { if (this.just('misread', true, dt, 0.2)) this.fail('Binary Input', false); }
      else this.since('misread', false, dt);
      const floor = sure ? near : read;
      if (floor >= 0) {
        if (this.known && !sure) this.fail('Position Error', false);
        if (!sure || Math.abs(off) > 0.6 * Inch) this.correct(learned[floor]);
        if (!sure || this.still) this.place(floor);
        this.known = true;
      } else if (this.just('unread', this.still, dt, this.v.fault)) {
        this.fail('Binary Input', false);
        this.unfound = true;
      }
    }

    // The floor it is coming to is the one it shows, from when it would have to
    // begin slowing for it. That is when it settles whether to stop there.
    if (this.run && this.known && !this.stopping) {
      const { run } = this, r = this.rates(this.fastest), far = Pattern.stopping(this.pattern.v, Math.max(0, this.pattern.a), r) + 0.02;
      while (!this.stopping && run * (learned[this.next] - this.at) <= far) {
        this.pos = this.next;
        if (this.stopsAt(this.pos, run) || this.pos === (run > 0 ? top : 0)) { this.target = learned[this.pos]; this.stopping = true; }
        else this.next += run;
      }
    }
  }
  // The count put right.
  correct(at) { this.offset = at - (this.counted + 0.5) * Tape.Count; this.at = at; this.deaf = false; }
  get nearest() { return this.every.reduce((best, k) => (Math.abs(this.learned[k] - this.at) < Math.abs(this.learned[best] - this.at) ? k : best), 0); }
  // Off the landing altogether.
  get adrift() { return !this.known || (!this.zone && Math.abs(this.learned[this.nearest] - this.at) > TractionComputer.Off); }
  ahead(way) { return this.every.some((k) => way * (this.learned[k] - this.at) > TractionComputer.Off && this.called(k)); }
  get near() { return this.io.DZ; }
  // The fastest this run goes.
  get fastest() { return this.gait === 'hand' ? this.v.inspect : this.gait === 'level' ? this.v.relevel : this.known && !this.recovering ? this.v.top : this.v.recover; }

  // ---- What moves it. ----

  move(dt, io, i) {
    const { v, fit, proved, contacts: c, pattern: p } = this, o = {}, may = fit && proved, { drive } = i;
    this.time += dt;
    if (drive.fault && !this.wait) this.fail(`Drive ${drive.fault}`);
    this.tuning = drive.tuning && this.service === 'inspection' && c.SFC && !this.guard.trip;

    // Where it wants to go, and in what way: by hand, to a floor, or level.
    let want = 0;
    this.leaves = false;
    if (this.hand) {
      // It waits for a retiring cam to let the door lock first, but not for good.
      const locking = io.CAM ? this.just('locking', !!this.learning && !this.driving && !may, dt, 3) : !may;
      if (this.learning && this.service === 'inspection' && fit && !locking) want = may ? this.learn(io) : 0;
      else { this.learning = null; if (may && !drive.tuning) want = (io.IU || io.AU) && io.UN ? 1 : (io.ID || io.AD) && io.DN ? -1 : 0; }
      if (want) this.gait = 'hand';
    } else {
      this.learning = null;
      if (!this.run) this.begin(dt, io);
      const off = io.UL && !io.DL ? 1 : io.DL && !io.UL ? -1 : 0;
      this.since('unlevel', !this.run && off !== 0, dt);
      if (this.run) want = this.run;
      else if (fit && (proved || io.DZ) && off && !this.loose && (this.timers.unlevel >= v.delay || this.leveling)) { want = off; if (this.phase === 'idle' || this.phase === 'drop') this.gait = 'level'; }
    }
    this.leveling = !!want && this.gait === 'level';
    if (this.driving && ((!fit && !this.pattern.v) || (!this.leveling && !may))) { this.halt(); want = 0; }

    this.want = want;
    this.go(dt, io, i, want);
    o.RC = this.lifting(io, this.driving);

    const { phase } = this, live = phase !== 'idle', turning = phase === 'run' || phase === 'pick';
    o.SFC = !this.guard.trip;
    o.proved = proved;
    o.RUN = o.RUNA = live;
    o.MCC = live || this.tuning;
    o.DON = live && phase !== 'drop';
    o.UP = turning && this.driving > 0;
    o.DNR = turning && this.driving < 0;
    o.BRK = (phase === 'pick' && this.time >= v.pickDelay) || phase === 'run' || (phase === 'hold' && this.time < v.dropDelay);
    this.lifted = o.BRK ? this.lifted + dt : 0;
    o.brake = this.lifted <= v.pickTime ? v.pick : v.hold;
    // Until the drive is to take the car, it is on but pushes neither way.
    o.limp = phase === 'pick' && v.take > 0;
    const free = this.driving > 0 ? c.UP : c.DNR;
    o.speed = free ? this.driving * p.v : 0;
    o.gain = free ? this.driving * p.a : 0;
    // A drive that has shut off is told to try again as the wait runs out.
    o.clear = !!drive.fault && this.wait > 0 && this.wait < 0.3;
    this.out = o;
    this.still = !turning && phase !== 'start';
  }

  // The order things go in: the contactor and the drive, the brake, the car;
  // and then the car, the brake, the drive and the contactor.
  go(dt, io, i, want) {
    const { v, contacts: c, pattern: p } = this, turn = (phase) => { this.phase = phase; this.time = 0; };
    const same = want && want === this.driving;
    switch (this.phase) {
      case 'idle':
        if (!want) break;
        this.driving = want;
        turn('start');
        break;
      case 'drop':
        if (want) { this.driving = want; turn('start'); }
        else if (this.time >= v.drop) turn('idle');
        break;
      case 'start':
        if (!same) { this.driving = 0; turn('hold'); }
        else if (c.MC && c.DON && i.drive.ready) { if (this.time >= v.pattern) { this.freed = 0; turn('pick'); } }
        else if (this.time > 3 + v.fault) this.fail(c.MC ? 'Drive Not Ready' : 'MC Fault');
        break;
      case 'pick':
        if (!same) { this.driving = 0; turn('hold'); }
        else if (io.BLS && this.time >= v.pickDelay) { this.freed += dt; if (this.freed >= v.take || i.past) { p.start(); turn('run'); } }
        else if (this.time > v.pickDelay + v.fault) this.fail('Brake Lift Switch');
        break;
      case 'run':
        if (!this.advance(dt, io, want)) { this.driving = 0; turn('hold'); this.arrive(io); }
        break;
      case 'hold':
        // Held still by the motor until the brake has set. One that never does
        // leaves it holding.
        if (io.BLS && this.time > v.dropDelay + v.fault) { if (this.just('unset', true, dt, dt)) this.fail('Brake Drop Fault', false); }
        else this.since('unset', false, dt);
        if (!io.BLS && this.time >= v.dropDelay + 0.25) turn('drop');
        break;
    }
    if (this.phase === 'idle') this.driving = 0;
  }

  // The car on by a moment. False once it has stopped.
  advance(dt, io, want) {
    const { v, pattern: p, driving } = this, same = want === driving, r = this.rates(this.fastest), f = TractionComputer.Rate;
    if (this.gait === 'run') {
      if (!same) return false;
      // Looking for a floor, it stops at the first magnet it comes to.
      if (!this.known && this.target === null && io.DZ && !this.seen.DZ) { this.target = this.at + driving * (Tape.Zone / 2); this.stopping = true; }
      if (driving > 0 ? !io.UN : !io.DN) { this.fail('Door Zone', false); this.halt(); return false; }
      return p.step(dt, this.target === null ? Infinity : driving * (this.target - this.at), r);
    }
    if (this.gait === 'level') {
      if (!same || !this.zone) { p.stop(); return false; }
      return p.step(dt, Infinity, r);
    }
    // By hand, until the button is let go or the limit switch opens.
    if (driving > 0 ? !io.UN : !io.DN) { p.stop(); return false; }
    return same ? p.step(dt, Infinity, r) : p.halt(dt, v.rest * f);
  }
  // Stopped. A landing with no magnet to tell it the car is there cannot have
  // its doors opened. Anywhere else, it will go back.
  arrive(io) {
    if (this.gait !== 'run') return;
    this.run = 0;
    this.target = null;
    this.recovering = false;
    if (!this.known || this.zone) return;
    this.stopping = false;
    if (!this.adrift) { this.fail('Door Zone', false); this.forget(this.pos); }
  }

  // Starts a run, if there is one to make.
  begin(dt, io) {
    const ready = this.fit && this.shut && !this.opens && (this.nudging || !this.here) && (this.phase === 'idle' || this.phase === 'drop') && !(this.zone && this.stopping && !this.unfound);
    const lost = this.since('lost', ready && this.adrift, dt) >= 2;
    if (!ready) return;
    let way = this.known ? this.heading : lost ? -1 : 0;
    this.recovering = !way && lost;
    if (this.recovering) way = Math.sign(this.learned[this.nearest] - this.at);
    if (lost && !(way > 0 ? io.UN : io.DN)) way = -way;
    if (!way || !(way > 0 ? io.UN : io.DN) || !io.OL) return;
    // The cam first, for the door it is at to lock.
    this.leaves = true;
    if (!this.proved) return;
    this.run = this.way = way;
    this.gait = 'run';
    this.stopping = this.unfound = false;
    this.target = null;
    const on = this.every.filter((k) => way * (this.learned[k] - this.at) > TractionComputer.Off);
    this.next = way > 0 ? Math.min(...on, this.top) : Math.max(...on, 0);
  }

  // ---- Learning the hoistway. ----

  // On inspection it goes down to the limit switch, and then up the whole way,
  // and writes down the count at the middle of every landing's magnet. It
  // starts on the bottom one and ends on the top one.
  startLearn() {
    if (this.service !== 'inspection' || this.driving) return false;
    this.learning = { way: -1, found: [], on: null };
    return true;
  }
  learn(io) {
    const l = this.learning, { seen: was, at } = this;
    if (l.way < 0) {
      if (!io.DN) { l.way = 1; l.wait = 0; }
      return io.DN ? -1 : 0;
    }
    if (this.phase === 'drop' || (this.phase === 'hold' && !this.driving)) return 0;
    if (io.DZ && !was.DZ) l.on = at;
    if (!io.DZ && was.DZ) l.found.push(at - Tape.Zone / 2 - Tape.Hold);
    if (io.UN) return 1;
    if (io.DZ && l.on !== null) l.found.push(l.on + Tape.Zone / 2);
    if (l.found.length === this.floors) {
      const from = l.found[0];
      this.learned = l.found.map((x) => x - from);
      this.correct(this.at - from);
      this.known = true;
      this.pos = this.sure = this.nearest;
      this.learnt = this.clock;
    } else {
      this.fail('Learn Hoistway', false);
    }
    this.learning = null;
    return 0;
  }

  // ---- What goes wrong. ----

  check(dt, io) {
    super.check(dt, io);
    const { v, guard, pattern: p } = this, f = TractionComputer.Rate, real = guard.speed, asked = (this.driving * p.v) / f;
    // Faster than it should ever go, or than it is still being told to when that
    // has just been lowered, or not as fast as it was told. With no holes counted
    // at all, that is for the safety processor to say.
    if (this.just('over', !this.hand && Math.abs(real) > (v.over / 100) * Math.max(v.top, p.v / f) && Math.abs(real) > 40, dt, 0.05)) this.fail('Overspeed');
    if (this.just('tracking', this.phase === 'run' && this.unread < Tape.Inch && Math.abs(real - asked) > Math.max(30, 0.25 * v.top), dt, 0.4)) this.fail('Velocity Tracking');
    if (this.just('overload', !io.OL, dt, 0.01)) this.fail('Motor Overload');
  }
  get owes() { return this.phase !== 'idle' || this.tuning || !!this.learning || (!this.hand && this.fit && !this.loose && this.io.DZ && this.io.UL !== this.io.DL) || (!this.hand && this.fit && this.adrift && this.shut); }

  // ---- For the rest of the elevator. ----

  wire(c) {
    const { driving, phase } = this;
    Object.assign(c, { P: c.MC, U: driving > 0 && c.DON, D: driving < 0 && c.DON, FF: c.DON, LN: phase === 'hold' });
  }
  show(io) {
    super.show(io);
    const c = this.contacts;
    c.UPR = this.run > 0;
    c.DNN = this.run < 0;
  }
  get motor() { return 'off'; }

  outputs() {
    const { out: o } = this;
    return { ...super.outputs(), SFC: o.SFC, RUN: o.RUN, RUNA: o.RUNA, RC: o.RC, UP: o.UP, DNR: o.DNR, DON: o.DON, BRK: o.BRK, MCC: o.MCC, UDA: this.driving > 0, DDA: this.driving < 0 };
  }

  get motion() {
    const { phase, pattern: p, v } = this, f = TractionComputer.Rate, way = this.driving > 0 ? 'Up' : 'Down';
    if (this.tuning) return 'Drive Self-Tune';
    if (this.learning) return 'Learning Hoistway';
    if (this.hand || phase === 'idle' || phase === 'drop') return '';
    if (phase === 'start') return 'Drive On';
    if (phase === 'pick') return 'Brake Pick';
    if (phase === 'hold') return this.opens ? '' : 'Brake Drop';
    if (this.gait === 'level') return `Leveling ${way}`;
    if (p.hurry) return 'Emergency Slowdown';
    if (p.state === 'easing') return 'Roll Over Decel';
    if (p.state === 'slowing') return Math.abs((this.target ?? this.at) - this.at) < v.near * Tape.Inch ? 'Targeting Floor' : 'Constant Decel';
    const r = this.rates(this.fastest);
    if (!p.a) return p.v ? 'Constant Velocity' : 'Soft Start Mode';
    return p.a >= r.fast - 1e-6 ? 'Constant Accel' : p.v + (p.a * p.a) / (2 * r.roll) >= r.top - 0.02 ? 'Roll Over Max Vel' : 'Soft Start Mode';
  }
}
