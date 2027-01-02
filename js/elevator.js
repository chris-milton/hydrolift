'use strict';

// What any elevator here has, whatever moves its car: a hoistway door at each
// landing and one door on the car, buttons, people and freight, and being run,
// paused and slowed. What moves it (its works) and its relays are its own.
//
// The doors are the door simulator's own. The car's one door and the hoistway
// door at the landing nearest the car are one mechanism; each other landing's
// hoistway door is another's, whose car is nowhere near. As the car passes
// halfway between two landings, too far from either for its clutch to touch a
// roller, their hoistway doors change places.
const Elevator = (() => {
  const { abs, min, max } = Math;
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const Step = 1e-3, Fine = 10;  // the doors take ten steps for each of the rest's
  // What belongs to a hoistway door, in a mechanism.
  const Ledge = 5.5 * 0.0254;    // the most anybody steps up or down through the doors
  const Hatch = ['hatch', 'hatchV', 'u', 'uV', 'shaft', 'pry', 'key', 'closerShare', 'closerGuide'];
  // A door with no operator near it.
  const Still = { on: false, frequency: 0, torqueLimit: 0, cam: false };
  const Away = 1;  // where the mechanism of a door with no car near it has its car, in meters
  // Center-opening panels go half as far as the others do. At the operator's
  // factory speeds, that the door simulator starts them with, they would still be
  // going fast as they come to their stops. Here they are run slower, and slowed as
  // quickly as the others are.
  Entrance.center.control = { ...Entrance.center.control, highOpen: 34, openDecel: 48 };

  return class Elevator {
    static SlowRate = 0.2;
    static Step = Step;
    static Names = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'];

    // What moves the car, which says how high each landing is, and its relays.
    constructor(works, controller) {
      const { floors } = works, last = floors.length - 1;
      this.floors = floors;
      // The buttons, and the relays that remember them: one in the car for each
      // floor, one at each landing for going up, and one for going down.
      this.callRelays = Object.fromEntries([
        ...floors.map((_, k) => [`car${k + 1}`, `${k + 1}C`]),
        ...floors.slice(0, last).map((_, k) => [`hall${k + 1}U`, `${k + 1}U`]),
        ...floors.slice(1).map((_, k) => [`hall${k + 2}D`, `${k + 2}D`]),
      ]);
      this.works = works;
      this.controller = controller;
      this.sim = new Simulation();
      this.landings = floors.map(() => new Mechanism());
      this.traffic = new Traffic(this);
      this.idle();
      this.near = 0;
      this.pressed = {};
      this.held = {};
      this.paused = this.slow = this.running = false;
      this.onchange = () => {};
    }

    get car() { return this.sim.mechanism; }
    get control() { return this.sim.control; }
    get contacts() { return this.controller.contacts; }
    get h() { return this.works.h; }
    get v() { return this.works.v; }
    get acceleration() { return this.works.a; }
    get top() { return this.floors[this.floors.length - 1]; }

    // Other doors, at every landing and on the car, or another interlock on them
    // or another operator. Whichever isn't given stays as it is.
    fit(kind, interlock, operator) {
      this.sim.fit(kind, interlock, operator);
      const { entrance, coupled, operator: works } = this.car;
      for (const m of this.landings) m.fit(entrance.key, coupled, works);
      this.idle();
      this.reset();
    }
    // The operators' boards at the other landings, which have nothing to do there.
    idle() { this.idles = this.landings.map((m) => (m.belt ? new BeltControl(m) : new Control(m))); }

    // Set up as another was that had more floors or fewer: loaded and adjusted
    // like it, but with nothing wrong.
    setLike(other) {
      for (const name of ['advance', 'lightCurtain', 'closers']) this.settings[name] = other.settings[name];
      this.closers = other.closers;
      this.works.settings.load = other.works.settings.load;
      this.traffic.settings = { ...other.traffic.settings };
      for (const name of ['turns', 'adjusted']) if (other.works[name]) this.works[name] = { ...other.works[name] };
      this.reset();
    }

    // The doors shut, and no hand on anything.
    resetDoors() {
      this.sim.reset();
      for (const m of this.landings) {
        m.reset(Away);
      }
      this.near = 0;
      this.hangClosers();
      this.traffic.clear();
      this.pressed = {};   // buttons, by how long they are still in
      this.held = {};      // and those a hand is on
    }
    // The operator has stalled, pushing at a car door that something holds.
    // Freed by hand, the doors are shut, for the controls to open again.
    get jammed() { return this.control.state === 'stalled'; }
    freeDoors() {
      if (!this.jammed) return;
      this.car.reset(this.car.z);
      this.control.reset();
      this.hands();
    }
    // Each hoistway door's closer, as strong as it was drawn to be, or all as they were
    // designed. None is drawn until the page does.
    hangClosers() {
      const own = this.settings.closers && this.closers !== undefined;
      this.floors.forEach((_, i) => this.at(i).hangCloser(own ? Closers.share(this.closers, i) : 1));
    }
    drawClosers(draw = Closers.draw()) {
      this.closers = draw;
      this.hangClosers();
      this.wake();
    }
    configureDoors(settings) {
      this.sim.mechanism.configure({ ...settings });
      for (const m of this.landings) m.configure({ ...settings });
      this.stir();
    }

    set(name, value) {
      this.settings[name] = value;
      if (name === 'closers') this.hangClosers();
      this.apply();
      this.hands();
      this.wake();
    }
    apply() {
      // With relays the light curtain's contact goes to them, and the operator's board
      // sees nothing of it: it neither opens the doors for it nor nudges by itself.
      this.control.configure({ ...this.control.settings, lightCurtain: this.settings.lightCurtain && !this.controller.reopens });
    }
    configure(settings) {
      this.works.configure(settings);
      this.wake();
    }

    // A button pressed and let go: car1, hall2U, doorOpen, doorClose, cancel or
    // reset, among others.
    press(name) {
      this.pressed[name] = 0.25;
      this.wake();
    }
    hold(name, on) {
      if (!!this.held[name] === on) return;
      this.held[name] = on;
      if (/^((key|pry)\d|push)$/.test(name)) this.hands();
      this.wake();
    }
    on(name) { return !!this.held[name] || this.pressed[name] > 0; }
    // Whether the lamp in a button is lit: while the button is in, and a call's
    // from then until the call is answered. None is without power.
    lit(name) { return !!this.controller.live && (this.on(name) || !!this.contacts[this.callRelays[name]]); }
    // What the lantern that rides with the car shows: which way it will go on, by the
    // same relays that light the landing's, through the car door's contact, which is made
    // only while that is shut.
    get riding() { const { HU, HD, CG } = this.contacts, on = !!this.controller.live && !CG; return { up: on && !!HU, down: on && !!HD }; }
    // What the car's floor indicator shows: whichever floor's relay is in, right or
    // not, and nothing while none is.
    indicated(floor) { return this.contacts[`${floor + 1}F`]; }
    release() { for (const name of Object.keys(this.held)) this.hold(name, false); }
    // The hands on the hoistway doors, at whichever mechanism has the landing, and on
    // the car's.
    hands() {
      this.car.push = !!this.held.push;
      this.floors.forEach((_, i) => {
        const m = this.at(i), access = this.settings.mode === `access${i + 1}` && this.accessHeld;
        m.key = !!this.held[`key${i + 1}`];
        m.pry = !!this.held[`pry${i + 1}`] || access;
      });
    }

    stir() { this.stirred = 0.3; }

    // The mechanism with this landing's door.
    at(floor) { return floor === this.near ? this.car : this.landings[floor]; }
    // As the door simulator's scene wants it.
    doorsAt(floor) {
      return floor === this.near ? { mechanism: this.car, control: this.control, sim: this.sim }
                                 : { mechanism: this.landings[floor], control: this.idles[floor], sim: { power: true, needle: 0 } };
    }
    nearest(h) {
      let near = 0;
      while (near + 1 < this.floors.length && h > (this.floors[near] + this.floors[near + 1]) / 2) ++near;
      return near;
    }

    tire(dt) { for (const k of Object.keys(this.pressed)) if ((this.pressed[k] -= dt) <= 0) delete this.pressed[k]; }

    get doorway() {
      const m = this.car;
      return m.car[0] > 0.6 * m.entrance.travel && m.hatch[0] > 0.6 * m.entrance.travel && m.inZone && abs(m.z) < Ledge;
    }
    // Freight comes and goes only while the doors stand open. People see to
    // themselves.
    board(dt) {
      const y = this.works, want = y.settings.load, { traffic } = this, people = traffic.weight;
      if (people) y.load -= people;
      if (this.doorway || this.trip.state === 'none' && !this.last && y.v === 0 && y.time < 0.01) y.load += clamp(want - y.load, -110 * dt, 110 * dt);
      this.boarding = want - y.load;
      traffic.step(dt);
      if (traffic.weight) y.load += traffic.weight;
    }

    // What the controller is told of the doors besides their locks. Those with a retiring cam
    // have contacts of their own for being shut, since the one the car is at isn't locked
    // until the cam is lifted, and a jumper that feeds the cam's relay. With any other the
    // locks say both.
    get doorContacts() {
      const cam = !!this.car.cam, every = (is) => this.floors.every((_, i) => is(this.at(i)));
      return { cam, closed: every(cam ? (m) => m.hatchShut : (m) => m.doorLock && m.hatchContact) };
    }

    // One step of every door, with the operator fed or not.
    stepDoors(dt, power) {
      const { sim } = this, m = sim.mechanism, near = this.nearest(this.h);
      if (near !== this.near) {
        this.stir();
        const left = this.landings[this.near], next = this.landings[near];
        for (const k of Hatch) [left[k], m[k], next[k]] = [m[k], next[k], left[k]];
        this.near = near;
        this.hands();
      }
      if (this.settings.mode.startsWith('access')) this.hands();
      const z = this.h - this.floors[near];
      const moved = z !== m.z && abs(z) < 0.45;
      m.z = m.zTarget = z;
      sim.power = power;
      // Doors at rest are left so. Anything done to them has them looked at
      // for a while, since what is let go starts from standing still.
      // Told nothing, the door operator stays at what it was told last.
      // A retiring cam, where the doors have one, is lifted only while the controller has
      // the car run, or about to.
      const told = this.controller.doors || sim.control.request, runs = this.controller.cam;
      if (sim.power !== this.powered || sim.run !== runs || sim.control.request !== told) this.stir();
      sim.control.request = told;
      sim.run = runs;
      this.powered = sim.power;
      this.stirred = max(0, this.stirred - dt);
      const run = this.stirred > 0 || !sim.atRest || moved;
      if (run) for (let k = 0; k < Fine; ++k) sim.step(dt / Fine);
      this.moving = run;
      this.landings.forEach((door, i) => {
        if (i === near || !(this.stirred > 0 || !door.atRest || door.pry || door.key)) return;
        for (let k = 0; k < Fine; ++k) door.step(dt / Fine, Still);
        this.moving = true;
      });
    }

    // The landing being worked from on hoistway access, and whether a mechanic
    // there holds its door open.
    get accessFloor() { return this.settings.mode.startsWith('access') ? Number(this.settings.mode.slice(6)) - 1 : -1; }
    get accessHeld() { const m = this.at(max(0, this.accessFloor)); return m.hatch[0] > 0.7 * m.entrance.travel; }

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
      this.advance(clamp(seconds, 0, 0.05) * (this.slow ? Elevator.SlowRate : 1));
      this.quiet = this.atRest && this.traffic.still ? (this.quiet || 0) + seconds : 0;
      if (this.quiet > 0.5) this.running = false;
    }
  };
})();
