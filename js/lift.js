'use strict';

// The whole elevator: the hydraulics, the relays, the car's switches, and the
// doors at both landings, run together.
//
// The doors are the door simulator's own. The car's one door and the hoistway
// door at the landing nearer the car are one mechanism; the hoistway door at
// the other landing is another's, whose car is nowhere near. As the car
// passes the middle, too far from either for its clutch to touch a roller,
// the two change places.
const Lift = (() => {
  const H = Hydraulics, { Inch, Rise, Fpm, Pound } = H;
  const { abs, min, max, sign } = Math;
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const Step = 1e-3, Fine = 10;  // the doors take ten steps for each of the rest's
  const Floors = [0, Rise];

  // Where the vanes and cams in the hoistway stand, from each floor.
  const Zone = 8 * Inch, LevelReach = 9 * Inch, DoorZone = 2.75 * Inch;
  const LevelOn = 0.5 * Inch, LevelOff = 0.3 * Inch;  // off level, and near enough again
  const UpSlowdown = 20 * Inch, DownSlowdown = 24 * Inch;
  const Limit = 2 * Inch, FinalLimit = 5 * Inch;
  // Hoistway access: down from the top landing until the car's top is at its
  // floor, and up from the bottom one until the car's apron clears the door.
  const AccessDown = 2.1, AccessUp = 1.9;

  // What belongs to a hoistway door, in a mechanism.
  const Hatch = ['hatch', 'hatchV', 'u', 'uV', 'grip', 'gripV', 'r', 'rV', 'pry', 'key'];

  const Settings = {
    power: true, battery: true, carStop: false, topStop: false, pitStop: false,
    mode: 'auto',  // or independent, inspection, access1, access2
    fire: 'off', smoke1: false, smoke2: false, fire2: 'off', lightCurtain: true,
  };

  class Lift {
    static SlowRate = 0.2;
    static Floors = Floors;
    static Marks = { UpSlowdown, DownSlowdown, Limit, FinalLimit, LevelReach, LevelOff, LevelOn, DoorZone };
    static settings() { return { ...Settings }; }

    constructor(kind = 'center', equipment = 'gal') {
      this.hydraulics = new Hydraulics();
      this.controller = new Controller();
      this.sim = new Simulation();
      this.far = new Mechanism();
      this.idle = new Control(this.far);
      this.settings = Lift.settings();
      this.paused = this.slow = this.running = false;
      this.onchange = () => {};
      this.fit(kind, equipment);
    }

    get car() { return this.sim.mechanism; }
    get control() { return this.sim.control; }
    get contacts() { return this.controller.contacts; }
    static CallRelays = { car1: '1C', car2: '2C', hall1: '1U', hall2: '2D' };

    // Other doors or interlocks, at both landings and on the car.
    fit(kind, equipment = this.car.equipment) {
      this.sim.fit(equipment, kind);
      this.far.fit(equipment, kind);
      this.idle.fit(this.far);
      this.reset();
    }

    // The car at the first floor, its doors shut, and all as it should be.
    reset() {
      this.hydraulics.reset();
      this.controller.reset();
      this.sim.reset();
      this.far.reset();
      this.far.z = this.far.zTarget = 0.3;
      this.near = 0;
      this.pressed = {};   // buttons, by how long they are still in
      this.held = {};      // and those a hand is on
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
      for (let k = 0; k < 200; ++k) this.controller.step(Step, (this.seen = this.switches(Step)));
      for (const r of this.controller.relays) r.operations = 0;
      this.wake();
    }

    // Everything back to how it was installed.
    restore() {
      this.settings = Lift.settings();
      this.hydraulics.settings = Hydraulics.defaults();
      this.hydraulics.turns = Hydraulics.turns();
      for (const r of this.controller.relays) r.forced = '';
      this.sim.mechanism.configure(Mechanism.defaults());
      this.far.configure(Mechanism.defaults());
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
        [y.lost + y.inCan > 0.05 * H.Gallon, 'oil lost'], [c.LO, 'locked out on low oil'], [this.overload, 'motor overload tripped'],
        [doors.debris, 'grit in the sills'], [doors.stickyLock, 'lock pivots gummed up'],
        ...this.controller.forced.map((r) => [true, `${r.name} relay ${r.forced === 'in' ? 'held in' : 'blocked out'}`]),
      ].filter(([wrong]) => wrong).map(([, name]) => name);
    }
    // All of it put right with the car where it is, and its load, its oil's
    // warmth, the valve's adjusters and the way it is run left alone.
    clearFaults() {
      const { debris, stickyLock } = Mechanism.defaults();
      this.hydraulics.mend();
      this.overload = false;
      for (const r of this.controller.relays) r.forced = '';
      for (const m of [this.car, this.far]) m.configure({ ...m.settings, debris, stickyLock });
      if (this.contacts.LO) this.press('reset');
      this.controller.by.LT.wait = 0;  // the low oil timer, which a run going nowhere had started
      this.wake();
    }

    set(name, value) {
      this.settings[name] = value;
      this.apply();
      this.hands();
      this.wake();
    }
    apply() {
      this.control.configure({ ...this.control.settings, lightCurtain: this.settings.lightCurtain });
    }
    configure(settings) {
      this.hydraulics.configure(settings);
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

    // A button pressed and let go: car1, car2, hall1, hall2, doorOpen,
    // doorClose, cancel or reset.
    press(name) {
      this.pressed[name] = 0.25;
      this.wake();
    }
    hold(name, on) {
      if (!!this.held[name] === on) return;
      this.held[name] = on;
      if (name === 'key1' || name === 'key2' || name === 'pry1' || name === 'pry2') this.hands();
      this.wake();
    }
    // Whether the lamp in a button is lit: while the button is in, and a call's
    // from then until the call is answered. None is without power.
    lit(name) { return !!this.controller.live && (!!this.held[name] || this.pressed[name] > 0 || !!this.contacts[Lift.CallRelays[name]]); }
    release() { for (const name of Object.keys(this.held)) this.hold(name, false); }
    // The hands on the hoistway doors, at whichever mechanism has the landing.
    hands() {
      for (const i of [0, 1]) {
        const m = this.at(i), access = this.settings.mode === `access${i + 1}` && this.accessHeld;
        m.key = !!this.held[`key${i + 1}`];
        m.pry = !!this.held[`pry${i + 1}`] || access;
      }
    }

    stir() { this.stirred = 0.3; }

    // The mechanism with this landing's door.
    at(floor) { return floor === this.near ? this.car : this.far; }
    // As the door simulator's scene wants it.
    doorsAt(floor) {
      return floor === this.near ? { mechanism: this.car, control: this.control, sim: this.sim }
                                 : { mechanism: this.far, control: this.idle, sim: { power: true, needle: 0 } };
    }

    // The switches the relays see, with the car where it is.
    switches(dt) {
      const { settings: s, hydraulics: y } = this, h = y.h, c = this.contacts;
      const on = (name) => !!this.held[name] || this.pressed[name] > 0;
      const floor = this.near, from = h - Floors[floor];
      // The leveling switches, on their vanes: on when the car is off level,
      // and off again nearer than that.
      const beyond = (was, off) => off < LevelReach && off > (was ? LevelOff : LevelOn);
      this.below = beyond(this.below, -from);
      this.above = beyond(this.above, from);
      const locked = [0, 1].map((i) => { const m = this.at(i); return m.doorLock && m.hatchContact; });
      const access = s.mode === 'access1' ? 0 : s.mode === 'access2' ? 1 : -1;
      return {
        power: s.power, battery: s.battery,
        stops: !s.carStop && !s.topStop && !s.pitStop, topFinal: h < Rise + FinalLimit,
        interlocks: locked[0] && locked[1], gate: this.car.gateSwitch,
        doorZone: abs(from) < DoorZone, zone1: abs(h) < Zone, zone2: abs(h - Rise) < Zone,
        below: this.below, above: this.above,
        upSlow: h < Rise - UpSlowdown, downSlow: h > DownSlowdown,
        upLimit: h < Rise + Limit, downLimit: h > -Limit, pressure: y.line > 40 * H.Psi,
        car1: on('car1'), car2: on('car2'), hall1: on('hall1'), hall2: on('hall2'),
        doorOpen: on('doorOpen'), doorClose: on('doorClose'), cancel: on('cancel') || s.fire2 === 'hold', reset: on('reset'),
        openLimit: this.sim.power && this.control.openLimit, closeLimit: this.sim.power && this.control.closeLimit,
        curtain: this.car.obstructionIn && s.lightCurtain,
        inspection: s.mode === 'inspection', independent: s.mode === 'independent',
        access: access >= 0, accessOk: access >= 0 && locked[1 - access],
        handUp: on('up') && (access !== 0 || h < AccessUp), handDown: on('down') && (access !== 1 || h > Rise - AccessDown),
        fire: s.fire, smoke1: s.smoke1, smoke2: s.smoke2, fire2: s.fire2,
        overload: this.overload,
      };
    }

    step(dt) {
      const { hydraulics: y, controller, settings: s } = this;
      for (const k of Object.keys(this.pressed)) if ((this.pressed[k] -= dt) <= 0) delete this.pressed[k];
      this.seen = this.switches(dt);
      controller.step(dt, this.seen);
      if (y.heat > 1.6) this.overload = true;
      else if (this.overload && y.heat < 0.6) this.overload = false;
      y.step(dt, { motor: s.power ? controller.motor : 'off', coils: controller.live ? controller.coils : {}, manual: !!this.held.manual });
      this.board(dt);
      this.stepDoors(dt);
      this.watch(dt);
    }

    // People and freight come and go only while the doors stand open.
    board(dt) {
      const y = this.hydraulics, want = y.settings.load, m = this.car;
      const open = m.car[0] > 0.6 * m.entrance.travel && m.hatch[0] > 0.6 * m.entrance.travel && m.inZone;
      if (open || this.trip.state === 'none' && !this.last && y.v === 0 && y.time < 0.01) y.load += clamp(want - y.load, -110 * dt, 110 * dt);
      this.boarding = want - y.load;
    }

    stepDoors(dt) {
      const { sim, far, hydraulics: y } = this, m = sim.mechanism;
      const near = y.h > Rise / 2 ? 1 : 0;
      if (near !== this.near) {
        this.stir();
        for (const k of Hatch) [m[k], far[k]] = [far[k], m[k]];
        this.near = near;
        this.hands();
      }
      if (this.settings.mode.startsWith('access')) this.hands();
      const z = y.h - Floors[near];
      const moved = z !== m.z && abs(z) < 0.45;
      m.z = m.zTarget = z;
      sim.power = this.settings.power || this.contacts.BL;
      sim.control.request = this.controller.doors;
      // Doors at rest are left so. Anything done to them has them looked at
      // for a while, since what is let go starts from standing still.
      if (sim.power !== this.powered) this.stir();
      this.powered = sim.power;
      this.stirred = max(0, this.stirred - dt);
      const run = this.stirred > 0 || !sim.atRest || moved, runFar = this.stirred > 0 || !far.atRest || far.pry || far.key;
      if (run) for (let k = 0; k < Fine; ++k) sim.step(dt / Fine);
      if (runFar) for (let k = 0; k < Fine; ++k) far.step(dt / Fine, Still);
      this.moving = run || runFar;
    }

    // Whether a mechanic at the landing holds its door open for access.
    get accessHeld() { const m = this.settings.mode === 'access2' ? this.at(1) : this.at(0); return m.hatch[0] > 0.7 * m.entrance.travel; }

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
        if (this.wasLevel && !level && !this.held.manual) ++this.relevels;
        this.wasLevel = level;
        return;
      }
      const speed = abs(y.v), gone = abs(y.h - t.from), floor = t.way > 0 ? Rise : 0, left = t.way * (floor - y.h);
      t.top = max(t.top, speed);
      if (valve && y.time - t.start > 0.02 * t.path.length) t.path.push([gone, speed]);
      t.pressure = max(t.pressure, y.pump, y.jack);
      if (!valve && !t.slowAt) t.slowAt = left;
      // Leveling once its speed has settled.
      if (t.slowAt && t.levelAt === null && speed < 16 * Fpm && abs(y.a) < 0.05) t.levelAt = left;
      if (t.levelAt !== null && speed > 0.01 && !(this.near === (t.way > 0 ? 1 : 0) && !c.US && !c.DL)) t.levelSpeed = speed;
      if (!c.US && !c.DL && !c.U && !c.D && speed < 1e-4 && !y.down) {
        t.state = 'done';
        t.upAt = (t.path.find(([, v]) => v > 0.9 * t.top) || [0])[0];
        t.time = y.time - t.start;
        t.stop = y.h - Floors[this.near];
        t.reached = abs(y.h - floor) < 0.15;
        this.last = t;
        this.wasLevel = !this.below && !this.above;
      }
    }

    // ---- What it is doing, for whoever looks. ----

    get acceleration() { return this.hydraulics.a; }
    get status() {
      const c = this.contacts, s = this.settings, y = this.hydraulics, moving = abs(y.v) > 0.004;
      const where = c['1F'] ? 'at the first floor' : c['2F'] ? 'at the second floor' : 'between floors';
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
        return [c.U || c.D ? (c.FS && !c.F2 ? `Fire recall, going ${way}` : `Going ${way}`) : abs(y.v) > 25 * Fpm ? `Slowing, going ${way}` : `Leveling ${way}`, 'busy'];
      }
      const door = this.control.state;
      if (door === 'opening') return ['Doors opening', 'busy'];
      if (door === 'closing') return [this.control.nudging ? 'Nudging the doors closed' : 'Doors closing', 'busy'];
      if (c.M && !c.Δ) return ['Starting the pump', 'busy'];
      if (c.M) return ['Pump running', 'busy'];
      if (door === 'open') return [`Doors open, ${this.near ? 'second' : 'first'} floor`, 'busy'];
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

    // ---- Running. ----

    wake() {
      this.stir();
      this.quiet = 0;
      if (!this.paused) this.running = true;
      this.onchange();
    }
    setPaused(paused) {
      this.paused = paused;
      this.running = !paused;
      this.onchange();
    }
    setSlow(slow) {
      this.slow = slow;
      this.onchange();
    }

    advance(seconds) {
      for (this.owed = (this.owed || 0) + seconds; this.owed > Step / 2; this.owed -= Step) this.step(Step);
    }
    frame(seconds) {
      if (!this.running) return;
      this.advance(clamp(seconds, 0, 0.05) * (this.slow ? Lift.SlowRate : 1));
      this.quiet = this.atRest ? (this.quiet || 0) + seconds : 0;
      if (this.quiet > 0.5) this.running = false;
    }
  }

  // A door with no operator near it.
  const Still = { on: false, frequency: 0, torqueLimit: 0 };

  return Lift;
})();
