'use strict';

// The traction elevator, whole: the machinery, the relays, the selector they
// keep track of the floors with, the car's switches and the vanes they pass, and
// the doors at every landing, run together.
const TractionLift = (() => {
  const T = Traction, { Inch, Fpm } = T;
  const { abs, max, min, sign } = Math;
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const { Step, Names } = Elevator;

  // Where the vanes and cams in the hoistway stand, from each floor.
  const LevelReach = 9 * Inch, Inner = 3 * Inch, DoorZone = 2.75 * Inch;
  const LevelOn = 0.4 * Inch, LevelOff = 0.22 * Inch;  // off level, and near enough again
  // The terminal switches, that slow it at either end whatever the selector
  // says: just inside where the vanes should have, as parts of that distance,
  // the last of them never nearer than the leveling vanes. Then the limit and
  // the final.
  const Terminals = [0.91, 0.6, 0.28], LastTerminal = 11 * Inch, Limit = 2 * Inch, FinalLimit = 5.5 * Inch;
  // Hoistway access: down from the top landing until the car's top is at its
  // floor, and up from the bottom one until the car's apron clears the door.
  const AccessDown = 2.1, AccessUp = 1.9;

  // How far out the pie plate's and the screw drive's three steps of the slowdown
  // begin, as parts of the distance they are set for.
  const Slowing = [0.96, 0.66, 0.32];
  const Selectors = Object.fromEntries([PieSelector, StripSelector, ScrewSelector].map((one) => [one.key, one]));
  // The one with a computer has none: what tells it where the car is is a tape.
  const None = { key: '', homing: '', state: '', still: true, lost: false, reset() {}, place() {}, step() {}, faults: () => [], read: (lift) => lift.vaned() };

  const Settings = {
    power: true, carStop: false, topStop: false, pitStop: false,
    mode: 'auto',  // or independent, inspection, and access at the first floor, access1, or the top one
    fire: 'off', fire2: 'off', lightCurtain: true,
    closers: true,   // each hoistway door's closer as strong as its own draw has it, or all alike
    advance: false,  // the doors open as soon as it is in the door zone
  };

  class TractionLift extends Elevator {
    static Marks = { LevelReach, Inner, DoorZone, LevelOn, LevelOff, Limit, FinalLimit };
    static Terminals = Terminals;
    static Farthest = Terminals[0] * T.SlowdownTime * T.RatedSpeed;  // the first of them, at full speed
    static Slowing = Slowing;
    static Waking = 800;  // how many steps its relays have to pull in, at rest, as it starts
    static settings() { return { ...Settings }; }

    // With doors of this kind, so many floors, and one of the selectors by its name, a
    // selector of its own, or none.
    constructor(kind = 'center', stops = T.Stops.set, selector = 'strip', works = new Traction(stops), controller = new TractionController(stops, selector)) {
      super(works, controller);
      this.selector = selector ? new (Selectors[selector] || selector)(this.floors) : None;
      works.adjusted = this.factory;
      this.settings = this.constructor.settings();
      this.fit(kind);
    }

    get machine() { return this.works; }
    // How its adjusters are set as it is installed: the works' own way, but for
    // what its selector wants otherwise.
    get factory() { return { ...this.works.constructor.adjustment(), ...this.selector.factory }; }
    // Adjusted like another, but whatever that had as it was installed, this has as
    // it is.
    setLike(other) {
      super.setLike(other);
      const { factory } = this, { factory: was, works: { adjusted } } = other;
      for (const name of Object.keys(factory)) if (was && adjusted[name] === was[name]) this.works.adjusted[name] = factory[name];
    }
    // How far from either end each terminal slowdown switch is.
    get slowdowns() { return this.constructor.Terminals.map((part) => max(LastTerminal, part * this.works.slowing)); }
    // How far off level the leveling switches come on, and how near they go off.
    get level() { return { on: LevelOn, off: LevelOff, reach: LevelReach }; }

    // Which way the arrows in the car point: the way it is going, or will go
    // on from the landing it stands at; run by hand, the way it is driven.
    get goingUp() { const c = this.contacts; return c.UP || c.HU || (c.U && (c.IN || c.AC)); }
    get goingDown() { const c = this.contacts; return c.DN || c.HD || (c.D && (c.IN || c.AC)); }

    // The car at the first floor, its doors shut, the set stopped, and all as
    // it should be.
    reset() {
      this.works.reset();
      this.controller.reset();
      this.resetDoors();
      this.selector.reset();
      this.below = this.above = false;
      this.overload = false;
      this.boarding = this.works.settings.load;
      this.trip = { state: 'none' };
      this.last = null;
      this.wasLevel = true;
      this.relevels = 0;
      this.manned = false;  // hands are on the machine
      this.strained = 0;  // since when it has been driven, its brake off, and not moved
      this.apply();
      // The relays that stand in with the car at rest pull in before anyone
      // looks.
      for (let k = 0; k < this.constructor.Waking; ++k) this.controller.step(Step, (this.seen = this.switches()));
      for (const r of this.controller.relays) {
        if (['MT', 'MG', 'Y', 'YT'].includes(r.name)) { r.reset(); this.contacts[r.name] = false; }
        r.operations = 0;
      }
      this.wake();
    }

    // Everything back to how it was installed.
    restore() {
      this.settings = this.constructor.settings();
      this.works.settings = this.works.constructor.defaults();
      this.works.adjusted = this.factory;
      this.traffic.restore();
      for (const r of this.controller.relays) r.forced = '';
      this.configureDoors(Mechanism.defaults());
      this.reset();
    }

    apply() {
      super.apply();
      this.controller.setTimers?.(this.works.adjusted);
    }
    adjust(name, value) {
      const { least, most } = this.works.constructor.Adjusters[name];
      this.works.adjusted[name] = clamp(value, least, most);
      this.rehang();
      this.apply();
      this.wake();
    }

    // Things done by hand at the machine and under the car.
    tripGovernor() { this.works.trip(); this.wake(); }
    resetGovernor() { this.works.resetGovernor(); this.wake(); }
    resetPlank() { this.works.resetPlank(); this.wake(); }

    // What is wrong with it: what has been made to fail, and what that has
    // brought on. A switch or a key someone has turned is not a fault.
    get faults() {
      const { works: y, contacts: c } = this, s = y.settings, doors = this.car.settings;
      return [
        [s.ropes, 'hoist ropes parted'], [y.jaws, 'governor tripped'], [y.governorOpen && !y.jaws, 'governor switch open'], [y.wedges > 0, 'safeties set'],
        [y.plank && !y.jaws, 'safety switch open'], [y.pastEnd, 'past the final limit'],
        [s.wear > 0, 'hoist ropes worn'], [s.grooves > 0, 'sheave grooves worn'], [s.lining > 0, 'oil on the brake'], [s.brakeStuck, 'brake stuck open'], [s.brakeCoil, 'brake coil open'],
        ...this.electrical(s), ...this.selector.faults(s),
        [this.overload, 'motor overload tripped'],
        [doors.debris, 'grit in the sills'], [doors.stickyLock, 'lock pivots gummed up'], [this.jammed, 'car door jammed'],
        ...this.controller.forced.map((r) => [true, `${r.name} relay ${r.forced === 'in' ? 'held in' : 'blocked out'}`]),
      ].filter(([wrong]) => wrong).map(([, name]) => name);
    }
    // What may be wrong with what feeds its motor.
    electrical(s) { return [[s.motorField, 'motor field open'], [s.generatorField, 'generator field open'], [s.suicide, 'suicide circuit open']]; }
    // All of it put right with the car where it is, and its load, its
    // adjustments and the way it is run left alone.
    clearFaults() {
      const { debris, stickyLock } = Mechanism.defaults();
      this.works.mend();
      this.overload = false;
      this.controller.free();
      this.configureDoors({ ...this.car.settings, debris, stickyLock });
      this.freeDoors();
      this.selector.place(this.near, this);
      this.wake();
    }

    // Whatever is set to suit its speed is moved only between runs. Moved past the
    // car in the middle of one, it would slow it too late or not at all.
    rehang() {
      const { U, D, RN } = this.contacts, { adjusted: a, placed } = this.works;
      if (!U && !D && !RN && Object.keys(placed).some((name) => a[name] !== placed[name])) this.works.place();
    }

    // The leveling switches on the car, as they pass the vanes at a landing.
    vaned() {
      const { floors, level } = this, from = this.works.h - floors[this.near];
      // On when the car is off level, and off again nearer than that.
      const beyond = (was, off) => off < level.reach && off > (was ? level.off : level.on);
      this.below = beyond(this.below, -from);
      this.above = beyond(this.above, from);
      return { doorZone: abs(from) < this.constructor.Marks.DoorZone, zone: abs(from) < LevelReach, inner: abs(from) < Inner, below: this.below, above: this.above };
    }

    // The switches the relays see, with the car and the selector where they are.
    switches() {
      const { settings: s, works: y, floors, top } = this, h = y.h, last = floors.length - 1, on = (name) => this.on(name), { Limit: limit } = this.constructor.Marks;
      const locked = floors.map((_, i) => { const m = this.at(i); return m.doorLock && m.hatchContact; });
      const access = this.accessFloor, slowdowns = this.slowdowns;
      const calls = {};
      for (const name of Object.keys(this.callRelays)) calls[name] = on(name);
      return {
        ...calls,
        power: s.power,
        stopThrown: s.carStop, stops: !s.carStop && !s.topStop && !s.pitStop, wheel: !this.manned, topFinal: h < top + FinalLimit, bottomFinal: h > -FinalLimit,
        governor: !y.governorOpen, plank: !y.plank, overload: this.overload,
        ...this.doorContacts, interlocks: locked.every(Boolean), gate: this.car.gateSwitch,
        ready: y.setReady > 0.9 && y.set > 0.93 * T.SetSpeed, field: y.fieldProved, lifted: y.brakeLifted,
        brakeFirst: y.adjusted.wait > 0,  // a link on the panel, moved over as its timer is set to wait at all
        advance: s.advance, ...this.selector.read(this),
        upSlow: slowdowns.map((d) => h < top - d), downSlow: slowdowns.map((d) => h > d),
        upLimit: h < top + limit, downLimit: h > -limit,
        doorOpen: on('doorOpen'), doorClose: on('doorClose'), cancel: on('cancel') || s.fire2 === 'hold',
        openLimit: this.sim.power && this.control.openLimit, closeLimit: this.sim.power && this.control.closeLimit,
        curtain: this.car.obstructionIn && s.lightCurtain,
        inspection: s.mode === 'inspection', independent: s.mode === 'independent',
        access: access >= 0, accessOk: access >= 0 && locked.every((is, i) => is || i === access),
        handUp: on('up') && (access !== 0 || h < AccessUp), handDown: on('down') && (access !== last || h > top - AccessDown),
        fire: s.fire, fire2: s.fire2,
      };
    }

    step(dt) {
      const { works: y, controller, settings: s } = this, c = controller.contacts;
      this.tire(dt);
      this.rehang();
      this.seen = this.switches();
      controller.step(dt, this.seen);
      this.warm();
      y.step(dt, { ...this.fed(c, s.power), ...this.byHand(c.BK || c.P) });
      this.selector.step(dt, this);
      this.board(dt);
      this.stepDoors(dt, s.power);
      this.watch();
    }
    // The motor's overload relay, that trips when hot and is in again once it has cooled.
    warm() { const { heat } = this.works; this.overload = this.overload ? heat >= 0.6 : heat > 1.6; }
    // How fast the relays would have it go, in fpm: by the accelerating ones that
    // are in, or for leveling. No faster than its slowdown is set for, if it was
    // turned up during this run.
    get asked() {
      const { works: { adjusted: a, placed }, controller: { notch } } = this;
      return notch === -2 ? a.land : notch === -1 ? a.level : min(a.full, placed.full) * TractionController.Steps[notch];
    }
    // What the relays give the set, the hoist motor and the brake. With the strip
    // carriage the generator's field may be fed from a strip instead. The leveling
    // resistor is then beside either from when there is a stop to be made, each
    // through a rectifier, so that nothing on the strip, nor an open step in it,
    // makes the car slower than leveling before it is at the vanes.
    fed(c, power) {
      const { works: y, controller: { way, motor }, selector } = this, strips = selector.key === 'strip';
      const wanted = strips && c.SL ? (selector.tapped(c, y.settings) * T.RatedSpeed) / Fpm : this.asked;
      this.field = way * Fpm * (strips && c.ST && c.RN ? max(y.adjusted.level, wanted) : wanted);
      return { set: power ? motor : 'off', speed: this.field, loop: c.P, field: c.FF, brake: c.BK, suicide: !c.U && !c.D };
    }
    // Whether it has begun to slow for the floor it is to stop at: with the screw
    // drive, not until it is off the notching vane.
    get slowed() { const c = this.contacts; return c.ST && !c.UV && !c.DV; }

    // What hands are doing at the machine, on its brake's lever or its wheel.
    // They take hold once it is let go. There is a switch there that opens the
    // safety string for as long as they do, or the controller would level the
    // car straight back to the floor.
    byHand(driven) {
      const { windUp, windDown, lever } = this.held;
      this.manned = !!(windUp || windDown || lever) && (this.manned || !driven);
      const may = this.manned && !driven;
      return { release: may && !!lever, wind: may ? !!windUp - !!windDown : 0 };
    }

    // Each run, as a mechanic adjusting it would measure it: how it gets up to
    // speed and slows, what the motor draws, and where the car stops.
    watch() {
      const y = this.works, c = this.contacts, t = this.trip, driven = c.U || c.D;
      if (!driven || y.shoes < 1 || abs(y.v) > 0.002) this.strained = y.time;
      if (c.LV) this.wasLevel = true;
      else if (driven && this.wasLevel) {
        if (!c.RN && !c.IN && !c.AC) ++this.relevels;
        this.wasLevel = false;
      }
      if (t.state !== 'running') {
        // Where it stopped is where it is once it has done bobbing on its ropes, if
        // nothing has changed by then.
        if (t.state === 'done' && !t.settled) {
          if (driven || abs(y.load - t.load) > 2) t.settled = true;
          else if (abs(y.v) > 5e-4) t.since = y.time;
          else if (y.time - t.since > 0.06) { t.stop = y.h - this.floors[this.near]; t.settled = true; }
        }
        if (driven) {
          this.trip = { state: 'running', way: c.U ? 1 : -1, from: y.h, start: y.time, floor: this.near, top: 0, back: 0, peak: 0, gain: 0, loss: 0, slowAt: 0, levelAt: null, levelSpeed: 0, slid: 0, at: y.h, load: y.load,
                        slipped: y.slipped, short: !c.RN, hand: c.IN || c.AC };
        }
        return;
      }
      const speed = abs(y.v), quicker = y.a * sign(y.v || t.way);
      t.top = max(t.top, speed);
      t.back = max(t.back, t.way * (t.from - y.h));
      t.peak = max(t.peak, abs(y.current));
      if (!c.SAF && t.emergency === undefined) t.emergency = y.h;
      // Not as it rolls back at the start, or bounces on its ropes at the stop.
      if (t.way * y.v > 0) {
        t.gain = max(t.gain, quicker);
        if (t.emergency === undefined) t.loss = max(t.loss, -quicker);
      }
      // Where the slowdown starts, from the landing ahead.
      if (!t.slowAt && this.slowed) t.slowAt = min(...this.floors.map((f) => t.way * (f - y.h)).filter((d) => d > 0), 9);
      if (c.LZ && c.ST && t.levelAt === null) t.levelAt = speed;
      if (t.levelAt !== null && !c.LN && driven) t.levelSpeed = speed;
      if (driven) t.at = y.h;
      if (!driven && !c.P && speed < 1e-4 && y.worm === 0) {
        t.state = 'done';
        t.since = y.time;
        t.time = y.time - t.start;
        t.slid = abs(y.h - (t.emergency === undefined ? t.at : t.emergency));
        t.stop = y.h - this.floors[this.near];
        t.gone = abs(y.h - t.from);
        t.reached = abs(t.stop) < LevelReach;
        t.slipped = y.slipped - t.slipped;
        if (!t.short || !this.last) this.last = t;
      }
    }

    // ---- What it is doing, for whoever looks. ----

    get status() {
      const c = this.contacts, s = this.settings, y = this.works, speed = abs(y.v), moving = y.worm !== 0 || speed > 0.06, way = (y.worm || y.v) > 0 ? 'up' : 'down';
      const off = abs(y.h - this.floors[this.near]) > LevelReach, where = off ? 'between floors' : `at the ${Names[this.near]} floor`;
      if (y.settings.ropes && y.v < -0.3) return [y.wedges ? 'The safeties are stopping it' : 'Falling: the ropes have parted', 'bad'];
      if (y.carBufferForce > 1500) return ['Down on the car’s buffer', 'bad'];
      if (y.wedges) return ['Held by the safeties', 'bad'];
      if (moving && speed > 1.2 * y.fastest) return [`Running away ${way}`, 'bad'];
      if (this.manned && (this.held.windUp || this.held.windDown)) return [moving ? `Being wound ${way} by hand` : 'On the handwheel', 'busy'];
      if (!s.power) return [moving ? 'Moving, no power' : `No power, ${where}`, 'bad'];
      if (y.jaws || y.governorOpen) return ['Governor tripped', 'bad'];
      if (!c.SAF) return [`${moving ? 'Stopping' : 'Stopped'}, ${where}`, 'bad'];
      if (c.IN) return [moving ? `Inspection, going ${way}` : 'On inspection', 'busy'];
      if (c.AC) return [moving ? `Hoistway access, ${way}` : 'On hoistway access', 'busy'];
      if (y.time - this.strained > 2) return [this.stalled, 'bad'];
      if (moving && (c.U || c.D || c.P)) {
        if (c.RN && c.HR) return [this.selector.homing, 'busy'];
        if (c.RN) return [recalling(c) ? `Fire recall, going ${way}` : c.ST ? `Slowing, going ${way}` : `Going ${way}`, 'busy'];
        return [`Leveling ${way}`, 'busy'];
      }
      if (moving) return this.landing ? ['Stopping on its brake', 'busy'] : [`Moving ${way}, undriven`, 'bad'];
      const door = this.control.state;
      if (door === 'opening') return ['Doors opening', 'busy'];
      if (door === 'closing') return [this.control.nudging ? 'Nudging the doors closed' : 'Doors closing', 'busy'];
      if (door === 'open') return [`Doors open, ${Names[this.near]} floor`, 'busy'];
      if (c.MG && !c.GR && (c.UP || c.DN)) return ['Starting the generator', 'busy'];
      if (c.FS) return [c.F2 ? 'Fire service, phase II' : 'Fire service, phase I', 'busy'];
      return [`Standing ${where}`, ''];
    }

    get stalled() { return 'Stalled: the field is too weak'; }
    // Let go of a little short of the floor, for its brake to stop it there.
    get landing() { return false; }

    get atRest() {
      const y = this.works, c = this.contacts;
      return !this.moving && y.still && !c.MG && !Object.keys(this.pressed).length && !Object.values(this.held).some(Boolean)
             && y.set === 0 && y.exciter < 1 && y.shoes === 0 && this.selector.still && !(abs(this.boarding) > 1 && this.doorway)
             && this.controller.relays.every((r) => r.fed === r.in || r.forced);
    }
  }
  const recalling = (c) => c.FS && !c.F2;
  return TractionLift;
})();
