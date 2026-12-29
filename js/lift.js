'use strict';

// The hydraulic elevator, whole: the hydraulics, the relays, the car's
// switches, and the doors at every landing, run together.
const Lift = (() => {
  const H = Hydraulics, { Inch, Fpm } = H;
  const { abs, max } = Math;
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const { Step, Names } = Elevator;

  // Where the vanes and cams in the hoistway stand, from each floor.
  const LevelReach = 9 * Inch, DoorZone = 2.75 * Inch;
  const LevelOn = 0.5 * Inch, LevelOff = 0.3 * Inch;  // off level, and near enough again
  // How far off each landing the car starts to slow, coming up to it or down: where
  // the vane on the car meets the lower of the landing's two roller switches, or the
  // upper one. And the terminal slowdown switches, a few inches nearer than those at
  // the top and bottom landings, that slow it there whatever the relays have. The larger
  // motor brings the car up faster, and it needs longer to slow; down, it goes no
  // faster than the valve lets it.
  const Down = { DownSlowdown: 24 * Inch, DownTerminal: 19 * Inch };
  const Slowing = {
    standard: { UpSlowdown: 20 * Inch, UpTerminal: 16 * Inch, ...Down },
    large: { UpSlowdown: 44 * Inch, UpTerminal: 40 * Inch, ...Down },
  };
  // The vane is long enough to be on both rollers with the car at the floor. Going
  // up it leaves the lower one this far past it, inside the leveling vanes, so with
  // only the upper one made the car is above the floor.
  const Past = 8 * Inch;
  const Limit = 2 * Inch, FinalLimit = 5.5 * Inch;
  // Hoistway access: down from the top landing until the car's top is at its
  // floor, and up from the bottom one until the car's apron clears the door.
  const AccessDown = 2.1, AccessUp = 1.9;

  const Settings = {
    power: true, battery: true, carStop: false, topStop: false, pitStop: false,
    mode: 'auto',  // or independent, inspection, and access at the first floor, access1, or the top one
    fire: 'off', fire2: 'off', lightCurtain: true,
    advance: false,  // the doors open as soon as it is in the door zone
  };

  class Lift extends Elevator {
    // Where they all are with either power unit.
    static marks(size) { return { ...Slowing[size], Vane: Slowing[size].UpSlowdown + Past, Limit, FinalLimit, LevelReach, LevelOff, LevelOn, DoorZone }; }
    static settings() { return { ...Settings }; }

    // With doors of this kind, so many floors, and a power unit of this size.
    constructor(kind = 'center', stops = H.Stops.set, size = 'standard', controller = new Controller(stops)) {
      super(new Hydraulics(stops, size), controller);
      this.marks = Lift.marks(size);
      this.settings = this.constructor.settings();
      this.fit(kind);
    }

    get hydraulics() { return this.works; }

    // The car at the first floor, its doors shut, and all as it should be.
    reset() {
      this.hydraulics.reset();
      this.controller.reset();
      this.resetDoors();
      this.below = this.above = false;
      this.overload = false;
      this.boarding = this.hydraulics.settings.load;
      this.trip = { state: 'none' };
      this.last = null;
      this.level = null;
      this.wasLevel = true;
      this.relevels = 0;
      this.apply();
      // The relays that stand in with the car at rest pull in before anyone
      // looks.
      for (let k = 0; k < 400; ++k) this.controller.step(Step, (this.seen = this.switches(Step)));
      for (const r of this.controller.relays) r.operations = 0;
      this.wake();
    }

    // Everything back to how it was installed.
    restore() {
      this.settings = this.constructor.settings();
      this.hydraulics.settings = Hydraulics.defaults();
      this.hydraulics.turns = Hydraulics.turns();
      this.traffic.restore();
      for (const r of this.controller.relays) r.forced = '';
      this.configureDoors(Mechanism.defaults());
      this.reset();
    }

    // What is wrong with it: what has been made to fail, and what that has
    // brought on. A switch or a key someone has turned is not a fault.
    get faults() {
      const { hydraulics: y, contacts: c } = this, s = y.settings, doors = this.car.settings;
      return [
        [s.burst, 'pipe burst'], [y.tripped, 'rupture valve shut'], [s.belts, 'belts loose'], [s.check, 'check valve held open'],
        ...Object.entries(s.coils).map(([name, open]) => [open, `${name} coil open`]),
        [s.packing > 0, 'packing leaking'], [s.seat > 0, 'down valve leaking'], [s.ground > 0, 'cylinder leaking'],
        [y.lost + y.inCan > 0.05 * H.Gallon, 'oil lost'], [y.airy > 0.005, 'air in the jack'], [c.LO, 'locked out on low oil'], [this.overload, 'motor overload tripped'], [this.past, 'past the final limit'],
        [doors.debris, 'grit in the sills'], [doors.stickyLock, 'lock pivots gummed up'], [this.jammed, 'car door jammed'],
        ...this.controller.forced.map((r) => [true, `${r.name} relay ${r.forced === 'in' ? 'held in' : 'blocked out'}`]),
      ].filter(([wrong]) => wrong).map(([, name]) => name);
    }
    // Up past the top final limit, where only its manual lowering would move it.
    get past() { return this.hydraulics.h >= this.top + FinalLimit; }
    // All of it put right with the car where it is, unless that is past the final
    // limit, and its load, its oil's warmth, the valve's adjusters and the way it
    // is run left alone.
    clearFaults() {
      const { debris, stickyLock } = Mechanism.defaults();
      this.hydraulics.mend();
      if (this.past) this.hydraulics.put(this.top);
      this.overload = false;
      this.controller.free();
      this.configureDoors({ ...this.car.settings, debris, stickyLock });
      this.freeDoors();
      if (this.contacts.LO) this.press('reset');
      const { LT } = this.controller.by;
      if (LT) LT.wait = 0;  // the low oil timer, which a run going nowhere had started
      this.wake();
    }

    turn(name, turns) {
      this.hydraulics.turns[name] = clamp(turns, 0, H.Adjusters[name].most);
      this.wake();
    }
    setTemperature(celsius) {
      this.hydraulics.temperature = celsius;
      this.wake();
    }

    // The switches the relays see, with the car where it is.
    switches(dt) {
      const { settings: s, hydraulics: y, floors, top } = this, h = y.h, last = floors.length - 1, { marks: m } = this;
      const on = (name) => this.on(name);
      const floor = this.near, from = h - floors[floor];
      // The leveling switches, on their vanes: on when the car is off level,
      // and off again nearer than that.
      const beyond = (was, off) => off < LevelReach && off > (was ? LevelOff : LevelOn);
      this.below = beyond(this.below, -from);
      this.above = beyond(this.above, from);
      const locked = floors.map((_, i) => { const door = this.at(i); return door.doorLock && door.hatchContact; });
      const access = this.accessFloor, calls = {};
      for (const name of Object.keys(this.callRelays)) calls[name] = on(name);
      return {
        ...calls,
        power: s.power, battery: s.battery,
        stops: !s.carStop && !s.topStop && !s.pitStop, topFinal: h < top + FinalLimit,
        interlocks: locked.every(Boolean), gate: this.car.gateSwitch,
        advance: s.advance, doorZone: abs(from) < DoorZone, zone: abs(from) < LevelReach,
        below: this.below, above: this.above,
        // Each landing's two roller switches, made while the car's vane is on them.
        lower: floors.map((f) => f - h < m.UpSlowdown && h - f < m.Vane - m.UpSlowdown), upper: floors.map((f) => h - f < m.DownSlowdown && f - h < m.Vane - m.DownSlowdown),
        upSlow: h < top - m.UpTerminal, downSlow: h > m.DownTerminal,
        upLimit: h < top + Limit, downLimit: h > -Limit, pressure: y.line > 40 * H.Psi,
        doorOpen: on('doorOpen'), doorClose: on('doorClose'), cancel: on('cancel') || s.fire2 === 'hold', reset: on('reset'),
        openLimit: this.sim.power && this.control.openLimit, closeLimit: this.sim.power && this.control.closeLimit,
        curtain: this.car.obstructionIn && s.lightCurtain,
        quick: y.unit.fpm > 150,  // faster up than anyone may ride the car's top
        inspection: s.mode === 'inspection', independent: s.mode === 'independent',
        access: access >= 0, accessOk: access >= 0 && locked.every((is, i) => is || i === access),
        handUp: on('up') && (access !== 0 || h < AccessUp), handDown: on('down') && (access !== last || h > top - AccessDown),
        fire: s.fire, fire2: s.fire2,
        overload: this.overload,
      };
    }

    step(dt) {
      const { hydraulics: y, controller, settings: s } = this;
      this.tire(dt);
      this.seen = this.switches(dt);
      controller.step(dt, this.seen);
      if (y.heat > 1.6) this.overload = true;
      else if (this.overload && y.heat < 0.6) this.overload = false;
      y.step(dt, { motor: s.power ? controller.motor : 'off', coils: controller.live ? controller.coils : {}, manual: !!this.held.manual });
      this.board(dt);
      this.stepDoors(dt, this.settings.power || this.contacts.BL);
      this.watch(dt);
    }

    // Each run, as a mechanic adjusting the valve would measure it: how far
    // the car takes to get up to speed, how long it levels, and where it
    // stops.
    watch(dt) {
      const y = this.hydraulics, c = this.contacts, t = this.trip, valve = c.U || c.D;
      if (t.state !== 'running' && valve) {
        this.trip = { state: 'running', way: c.U ? 1 : -1, from: y.h, start: y.time, top: 0, upAt: 0, path: [], slowAt: 0, levelAt: null, levelSpeed: 0, pressure: 0, load: y.load, inspection: c.IN || c.AC };
        return;
      }
      if (t.state !== 'running') {
        const level = !this.below && !this.above;
        if (this.wasLevel && !level && !this.held.manual && !c.IN && !c.AC) ++this.relevels;
        this.wasLevel = level;
        return;
      }
      const speed = abs(y.v), gone = abs(y.h - t.from), left = t.way * (this.floors[this.near] - y.h);
      t.top = max(t.top, speed);
      if (valve && y.time - t.start > 0.02 * t.path.length) t.path.push([gone, speed]);
      t.pressure = max(t.pressure, y.pump, y.jack);
      if (!valve && !t.slowAt) t.slowAt = left;
      // Leveling once its speed has settled.
      if (t.slowAt && t.levelAt === null && speed < 16 * Fpm && abs(y.a) < 0.05) t.levelAt = left;
      if (t.levelAt !== null && speed > 0.01 && (c.US || c.DL)) t.levelSpeed = speed;
      if (!c.US && !c.DL && !c.U && !c.D && speed < 1e-4 && !y.down) {
        t.state = 'done';
        t.upAt = (t.path.find(([, v]) => v > 0.9 * t.top) || [0])[0];
        t.time = y.time - t.start;
        t.stop = y.h - this.floors[this.near];
        t.reached = abs(t.stop) < 0.15;
        this.last = t;
        this.wasLevel = !this.below && !this.above;
      }
    }

    // ---- What it is doing, for whoever looks. ----

    // What the car's floor indicator shows: whichever floor relay is in, so it
    // changes as the car's vane meets the next landing's first switch, and is dark
    // while none is in.
    indicated(floor) { return this.contacts[`${floor + 1}F`]; }

    // Which way the arrows in the car point: the way it is going, or will go on
    // from the landing it stands at.
    get goingUp() { const c = this.contacts; return c.UP || c.HU || (this.v > 0.004 && c.US && !c.HD); }
    get goingDown() { const c = this.contacts; return c.DN || c.HD || (this.v < -0.004 && c.DL && !c.HU); }

    get status() {
      const c = this.contacts, s = this.settings, y = this.hydraulics, moving = abs(y.v) > 0.004;
      const where = abs(y.h - this.floors[this.near]) > LevelReach ? 'between floors' : `at the ${Names[this.near]} floor`;
      if (y.settings.burst && y.v < -0.3) return ['Falling: the pipe has burst', 'bad'];
      if (y.buffer > 0) return ['Down on the buffers', 'bad'];
      if (y.ruptured > 0.5) return ['Held by the rupture valve', 'bad'];
      if (!s.power && !c.BL) return [moving ? 'Moving, no power' : `No power, ${where}`, 'bad'];
      if (c.BL) return [moving ? 'Lowering on the battery' : 'On the battery', 'busy'];
      if (!c.SAF) return [`Stopped, ${where}`, 'bad'];
      if (c.LO) return [moving ? 'Low oil: going down' : 'Low oil: out of service', 'bad'];
      if (this.overload) return ['Motor overload tripped', 'bad'];
      if (c.IN) return [moving ? `Inspection, going ${y.v > 0 ? 'up' : 'down'}` : 'On inspection', 'busy'];
      if (c.AC) return [moving ? `Hoistway access, ${y.v > 0 ? 'up' : 'down'}` : 'On hoistway access', 'busy'];
      if (moving) {
        const way = y.v > 0 ? 'up' : 'down';
        if (c.M && y.starved) return ['Cavitating: the tank is low', 'bad'];
        return [c.U || c.D ? (c.FS && !c.F2 ? `Fire recall, going ${way}` : `Going ${way}`) : abs(y.v) > 25 * Fpm ? `Slowing, going ${way}` : `Leveling ${way}`, 'busy'];
      }
      const door = this.control.state;
      if (door === 'opening') return ['Doors opening', 'busy'];
      if (door === 'closing') return [this.control.nudging ? 'Nudging the doors closed' : 'Doors closing', 'busy'];
      if (c.M && !c.Δ) return ['Starting the pump', 'busy'];
      if (c.M) return ['Pump running', 'busy'];
      if (door === 'open') return [`Doors open, ${Names[this.near]} floor`, 'busy'];
      if (c.FS) return [c.F2 ? 'Fire service, phase II' : 'Fire service, phase I', 'busy'];
      return [`Standing ${where}`, ''];
    }

    get atRest() {
      const y = this.hydraulics, c = this.contacts;
      return !this.moving && abs(y.v) < 1e-6 && !c.M && !c.DL && !c.UP && !c.DN && !Object.keys(this.pressed).length && !Object.values(this.held).some(Boolean)
             && y.shaft === 0 && y.motor === 0 && this.controller.relays.every((r) => r.fed === r.in || r.forced) && !this.sinking;
    }
    // Something that will move the car by and by.
    get sinking() {
      const s = this.hydraulics.settings;
      return s.packing > 0 || s.ground > 0 || s.seat > 0 || s.check || s.burst || abs(this.boarding) > 1 && this.car.car[0] > 0.6 * this.car.entrance.travel;
    }

  }

  return Lift;
})();
