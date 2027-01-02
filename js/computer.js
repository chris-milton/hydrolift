'use strict';

// A controller with a computer in place of most of its relays. It reads every
// switch, button and sensor as an input, on or off, works out what to do two
// hundred times a second, and turns its outputs on and off. The few relays it
// still has are the ones its outputs feed, and what they do is all that
// reaches the motor, the valves or the brake.
//
// What is here is what both elevators' computers do: where calls go, the
// doors, the kinds of service, watching for what is wrong and keeping a log of
// it. How each moves its car and knows where it is, is its own. The names of
// the inputs and outputs, the menus and the adjustable variables go by GAL's
// GALaxy controllers; the program is this simulation's own.
//
// It stands in for a panel of relays, so the rest of the elevator finds what
// it looks for among a panel's contacts here too: IN for inspection, DO for
// the doors, 2C for a car call to the second floor.
class Computer extends RelayPanel {
  // The relay that both have for doors with a retiring cam, through the contacts that say
  // they are shut. With any other it is left without its jumper.
  static Cam = ['RC', 'Retiring cam, with doors that have one: lifts it for the car to run, every door shut, and the landing’s door locks', (c, i, o) => c.SFC && i.cam && i.gate && i.closed && o.RC, { drop: 0.05 }];
  static Scan = 0.005;
  static Boot = 1.5;
  static Leave = 2;      // seconds after nudging shut that a call there waits
  static Shown = 60;     // seconds a fault stays on the display once it is over
  static Kept = 50;      // in the log

  // A variable a mechanic can change: its name on the display, the least and
  // most it may be, what it starts at, and what it is in.
  static variable(name, least, most, set, unit = '', places = 0, title = '') { return { name, least, most, set, unit, places, title }; }

  static Groups(floors) {
    const v = Computer.variable;
    return {
      'Car Timers': {
        carDwell: v('Car Call Dwell', 1, 60, 2, 's', 1, 'How long the doors stand open for a car call'),
        hallDwell: v('Hall Call Dwell', 1, 60, 4, 's', 1, 'How long they stand open for a hall call'),
        lobbyDwell: v('Lobby Dwell Time', 1, 60, 5, 's', 1, 'How long they stand open at the lobby floor'),
        shortDwell: v('Short Dwell Time', 0, 60, 1, 's', 1, 'How long they stay open once the doorway has been cleared'),
        doorDelay: v('Door Delay Time', 0, 1.5, 0, 's', 1, 'From stopping to opening the doors'),
        doorFail: v('Door Fail Time', 10, 3200, 25, 's', 0, 'How long the doors may take to open or close'),
        nudge: v('Nudging Time', 20, 3200, 20, 's', 0, 'How long the doors, once open, may be kept from shutting before they nudge closed'),
        fault: v('Fault Time', 0.5, 10, 2, 's', 1, 'How long something must be wrong before it counts as a fault'),
        reset: v('Reset Time', 0.5, 10, 5, 's', 1, 'How long it waits after a fault before trying again'),
        park: v('Park Delay Time', 0, 120, 8, 's', 0, 'From the last call to going back to the lobby'),
      },
      'Car Options': {
        preopen: v('Preopen Doors', 0, 1, 0, '', 0, 'The doors open as soon as the car is in the door zone'),
        lobbyReturn: v('Return To Lobby', 0, 1, 0, '', 0, 'It goes back to the lobby when it has no calls'),
        lobby: v('Lobby Floor', 1, floors, 1, '', 0, 'Which floor is the lobby'),
      },
      'Fire Options': {
        fireFloor: v('Fire Main Floor', 1, floors, 1, '', 0, 'Which floor fire service recalls it to'),
      },
    };
  }

  // For so many floors, with these relays and contactors, and groups of
  // variables.
  constructor(floors, relays, contactors, groups) {
    super([relays], contactors);
    this.floors = floors;
    this.top = floors - 1;
    this.every = Array.from({ length: floors }, (_, k) => k);
    // The magnets that tell the landings between the end ones apart, by what
    // each counts for.
    this.bits = [1, 2, 4].filter((bit) => bit < this.top);
    this.groups = groups;
    this.variables = Object.assign({}, ...Object.values(groups));
    this.guard = new Guard();
    this.install();
  }

  // As it came: every variable, and its switches.
  install() {
    this.v = Object.fromEntries(Object.entries(this.variables).map(([key, { set }]) => [key, set]));
    this.board = { doors: true, gate: false, lock: false, stop: false };
    this.guard.install();
  }
  adjust(key, value) {
    const { least, most, places } = this.variables[key], by = 10 ** places;
    this.v[key] = Math.min(most, Math.max(least, Math.round(value * by) / by));
  }

  // At the bottom floor with its doors shut, up and running, nothing logged.
  reset() {
    super.reset();
    this.clock = this.owed = 0;
    this.log = [];
    this.stats = { car: 0, up: 0, down: 0, waits: { up: [0, 0, 0, 0, 0], down: [0, 0, 0, 0, 0] } };
    this.locked = this.every.map(() => false);
    this.placed = new Set();
    this.fire = this.phase2 = this.low = false;
    this.io = {};
    this.seen = {};
    this.guard.reset();
    this.boot();
    this.booting = 0;
    this.known = true;
  }
  // Whatever it had in mind is gone when its supply goes. What is logged and
  // adjusted is kept.
  boot() {
    this.booting = Computer.Boot;
    this.guard.counts = [];
    this.car = this.every.map(() => false);
    this.up = this.every.map(() => false);
    this.down = this.every.map(() => false);
    this.asked = {};
    this.timers = {};
    this.service = 'automatic';
    this.pos = this.sure = 0;
    this.known = false;     // whether it knows which floor that is
    this.way = 1;           // it last went, or will go on
    this.lantern = 0;
    this.missed = this.every.map(() => 0);
    this.run = 0;           // the way it is running to a floor, until it is in that floor's zone
    this.stopping = false;  // it has settled where to stop
    this.still = true;      // nothing is moving the car
    this.level = this.loose = false;
    this.opens = this.nudging = this.expired = this.wereOpen = this.cycled = false;
    this.dwell = this.limit = 0;
    this.wait = 0;          // after a fault
    this.fault = null;
    this.out = {};
    this.halt();
  }
  halt() { this.run = 0; this.stopping = this.leaves = false; }

  // ---- Its supply, and a step of all of it. ----

  step(dt, i) {
    const was = this.live, c = this.contacts;
    i.live = this.live = this.supplied(i, dt);
    i.string = this.string(i);
    if (this.live) {
      if (!was) this.boot();
      this.clock += dt;
      this.owed += dt;
      if (this.owed > Computer.Scan - 1e-9) {
        this.scan(this.owed, i);
        this.owed = 0;
      }
    } else if (was) {
      this.boot();
      this.fire = this.phase2 = false;
      this.io = {};
      for (const name of Object.keys(c)) c[name] = false;
    }
    const fed = this.relays.map((r) => i.live && !!r.coil(c, i, this.out));
    this.relays.forEach((r, k) => { r.step(dt, fed[k]); c[r.name] = r.in; });
    this.wire(c);
  }
  wire() {}

  // Which inputs and outputs are wired to which board.
  get boards() {
    const { every, constructor: { Main, CarTop }, bits } = this, cars = every.map((k) => `${k + 1}C`), halls = [...every.slice(0, -1).map((k) => `${k + 1}U`), ...every.slice(1).map((k) => `${k + 1}D`)];
    return {
      'Main I/O': Main,
      'Car top': { inputs: [...CarTop, ...bits.map((bit) => `BP${bit}`), 'DOL', 'DCL', 'EE'], outputs: ['DO', 'DC', 'NUD'] },
      Car: { inputs: [...cars, 'DOB', 'DCB', 'FS2', 'FS2H', 'FS2C'], outputs: [...cars.map((name) => `${name}A`), ...every.map((k) => `P${k + 1}`), 'CUL', 'CDL', 'FB'] },
      Hall: { inputs: [...halls, 'FS', 'FSR'], outputs: [...halls.map((name) => `${name}A`), 'UDA', 'DDA'] },
    };
  }
  // The outputs both have, by name.
  outputs() {
    const { every, car, up, down, contacts: c } = this, on = {};
    for (const k of every) {
      on[`${k + 1}CA`] = car[k];
      on[`P${k + 1}`] = this.known && k === this.pos;
      if (k < this.top) on[`${k + 1}UA`] = up[k];
      if (k > 0) on[`${k + 1}DA`] = down[k];
    }
    return { ...on, DO: this.doors === 'open', DC: this.doors === 'close' && !this.io.DCL, NUD: this.nudging, CUL: c.HU, CDL: c.HD, FB: this.fire && !this.phase2 };
  }

  scan(dt, i) {
    const io = this.read(i);
    this.seen = this.io;
    this.io = io;
    if (this.booting > 0) {
      this.booting -= dt;
      this.out = {};
      this.show(io);
      return;
    }
    this.guard.step(dt, io, i.count, { hand: this.since('byhand', this.hand, dt) > 2, proved: this.proved, lost: this.unmoved });
    this.wait = Math.max(0, this.wait - dt);
    this.serve(io);
    this.proved = this.proves(io, i);
    this.where(dt, io, i);
    this.remember(io);
    this.check(dt, io);
    this.move(dt, io, i);
    this.settle(dt, io);
    this.operate(dt, io);
    this.show(io);
  }

  // How long something has been so, and whether it has just been so for as
  // long as this.
  since(name, on, dt) { return (this.timers[name] = on ? (this.timers[name] || 0) + dt : 0); }
  just(name, on, dt, after) { const was = this.timers[name] || 0; return this.since(name, on, dt) >= after && was < after; }

  // ---- What it is told. ----

  read(i) {
    const { floors, board } = this, io = {}, { locks } = i;
    for (const k of this.every) {
      io[`${k + 1}C`] = i[`car${k + 1}`];
      if (k < this.top) io[`${k + 1}U`] = i[`hall${k + 1}U`];
      if (k > 0) io[`${k + 1}D`] = i[`hall${k + 1}D`];
    }
    return Object.assign(io, {
      CS: i.carStop, CTS: i.topStop, HC: i.hoistway && !board.stop, SS: i.string && !!this.contacts.SFC,
      GS: i.gate, CAM: i.cam, HDC: i.closed, DLB: locks[0], DLM: locks.slice(1, floors - 1).every(Boolean), DLT: locks[floors - 1],
      DOL: i.openLimit, DCL: i.closeLimit, DOB: i.doorOpen, DCB: i.doorClose, EE: i.curtain,
      UN: i.upLimit, DN: i.downLimit, UT: i.upTerminal, DT: i.downTerminal, UTS: i.upEmergency, DTS: i.downEmergency,
      ...i.tape,
      INS: i.inspection, IU: i.inspection && i.handUp, ID: i.inspection && i.handDown,
      ACC: i.access && !i.inspection, AU: i.access && !i.inspection && i.handUp, AD: i.access && !i.inspection && i.handDown,
      IND: i.independent, FS: i.fire === 'on', FSR: i.fire === 'reset', FS2: i.fire2 !== 'off', FS2H: i.fire2 === 'hold', FS2C: i.cancel,
      GBP: board.gate, LBP: board.lock,
    });
  }
  // The stop switches, final limits and whatever else is wired in a string,
  // which the computer has no say in.
  string(i) { return i.carStop && i.topStop && i.hoistway && !this.board.stop; }
  // The doors shut and locked, or bypassed for someone running it by hand.
  proves(io, i) {
    const by = this.hand ? this.board : {};
    return ((io.GS || by.gate) && (this.latched || by.lock)) || (io.ACC && i.accessOk);
  }

  // ---- What kind of service it is on. ----

  get hand() { return this.service === 'inspection' || this.service === 'access'; }
  // Whether it goes only to the bottom, to stay there.
  get sinking() { return this.service === 'battery' || this.service === 'stalled'; }
  get takesCar() { return ['automatic', 'independent', 'fire2'].includes(this.service); }
  get fireFloor() { return this.v.fireFloor - 1; }
  // Which landing it is by the magnets there for that, or at the ends by the
  // terminal switches; -1 if they make no sense.
  landing(io) {
    const { bits, top } = this, by = bits.reduce((sum, bit) => sum + (io[`BP${bit}`] ? bit : 0), 0);
    return by ? (by < top ? by : -1) : !io.DT ? 0 : !io.UT ? top : -1;
  }

  serve(io) {
    this.fire = io.FS || (this.fire && !io.FSR);
    this.phase2 = this.fire && io.FS2 && (this.phase2 || (io.DOL && this.known && this.pos === this.fireFloor));
    const was = this.service;
    this.service = io.INS ? 'inspection' : io.ACC ? 'access' : this.battery ? 'battery' : this.low ? 'stalled' : this.phase2 ? 'fire2' : this.fire ? 'fire1' : io.IND ? 'independent' : 'automatic';
    // Changed as it runs, it goes on to where it can next stop, unless it is
    // now to be run by hand.
    if (was !== this.service) {
      this.lantern = 0;
      if (this.hand || was === 'inspection' || was === 'access') this.halt();
    }
  }

  // ---- Calls. ----

  call(name) { this.placed.add(name); }
  remember(io) {
    const { takesCar, placed, pos } = this, halls = this.service === 'automatic';
    const pressed = (name) => io[name] || placed.has(name);
    const there = (k) => this.known && this.level && k === pos && (this.opens || this.phase2 || !this.board.doors);
    for (const k of this.every) {
      const was = this.car[k];
      this.car[k] = takesCar && !io.FS2C && !io.FS2H && !this.locked[k] && !there(k) && (was || pressed(`${k + 1}C`));
      if (this.car[k] && !was) ++this.stats.car;
      for (const [calls, letter, way, which] of [[this.up, 'U', 1, 'up'], [this.down, 'D', -1, 'down']]) {
        const name = `${k + 1}${letter}`, asked = calls[k];
        if (!(name in io)) continue;
        calls[k] = halls && !(there(k) && this.lantern === way) && (asked || pressed(name));
        if (calls[k] && !asked) { ++this.stats[which]; this.asked[name] = this.clock; }
        if (asked && !calls[k] && halls) ++this.stats.waits[which][Math.min(4, Math.floor((this.clock - this.asked[name]) / 15))];
      }
    }
    placed.clear();
  }

  // Where it is called, whoever calls it.
  called(k) {
    if (this.sinking) return k === 0;
    if (this.service === 'fire1') return k === this.fireFloor;
    return this.car[k] || this.up[k] || this.down[k] || (this.parks && k === this.v.lobby - 1);
  }
  // Whether there are calls farther on than this floor, and farther on than
  // where the car really is.
  beyond(way, from = this.pos) { return this.every.some((k) => way * (k - from) > 0 && this.called(k)); }
  ahead(way) { return this.beyond(way); }
  // Whether to stop at a floor it is coming to: for a car call, a hall call the
  // same way, or nothing further to go for.
  stopsAt(k, way) { return this.car[k] || (way > 0 ? this.up[k] : this.down[k]) || !this.beyond(way, k); }

  forget(k) { this.car[k] = this.up[k] = this.down[k] = false; }
  // It is at this floor for certain. Any floor between it and the last such
  // one went by without a sign of it: if there is a call there, and that is the
  // second time, it lets the call go.
  place(floor) {
    if (this.known)
      for (const k of this.every)
        if ((k - this.sure) * (k - floor) < 0 && this.called(k) && ++this.missed[k] > 1) { this.forget(k); this.missed[k] = 0; }
    this.pos = this.sure = floor;
  }

  // The way it will go on from here, or 0.
  get heading() {
    if (this.run) return this.run;
    if (this.lantern) return this.lantern;
    const up = this.ahead(1), down = this.ahead(-1);
    return up && (this.way > 0 || !down) ? 1 : down ? -1 : 0;
  }
  // What the lanterns say on stopping: on the way it was going while there are
  // calls that way, or the way of the hall call here.
  onward() {
    const up = this.beyond(1), down = this.beyond(-1), callUp = this.up[this.pos], callDown = this.down[this.pos];
    if (this.way > 0 ? up : down) return this.way;
    if (callUp && callDown) return this.way;
    return callUp ? 1 : callDown ? -1 : up ? 1 : down ? -1 : 0;
  }
  // A call at the landing the car is standing at, that it would answer now.
  get here() {
    const { pos, heading } = this;
    return this.known && !this.run && this.io.DZ && (this.car[pos] || (this.up[pos] && heading >= 0) || (this.down[pos] && heading <= 0));
  }
  // Going back to the lobby, with nothing else to do.
  get parks() { return !!this.v.lobbyReturn && this.service === 'automatic' && (this.timers.idle || 0) >= this.v.park; }

  // ---- The doors. ----

  get zone() { const { UL, DL, DZ } = this.io; return UL || DL || DZ; }
  // Every door shut; and every landing's locked. Where the car is, a retiring cam has that
  // door unlocked until the car is to run.
  get shut() { return this.io.DCL && this.io.GS && this.io.HDC; }
  get latched() { return this.io.DLB && this.io.DLM && this.io.DLT; }
  // What the cam's relay is told: to lift it once it wants to run, until it has stopped.
  // Brought level within the door zone the doors needn't be locked, and farther off they do.
  lifting(io, want) {
    const button = this.hand && (io.IU || io.ID || io.AU || io.AD), off = !this.hand && io.UL !== io.DL && !io.DZ;
    return !this.opens && !!(this.leaves || this.run || button || off || this.learning || (want && this.contacts.RC));
  }

  // Stopped, and level by the sensors. Should one of those have failed, the
  // doors open all the same after a while, wherever in the zone it is.
  settle(dt, io) {
    const off = io.DZ && !(io.UL && io.DL) && this.still && this.stopping;
    if (this.just('off', off, dt, this.v.fault)) { this.fail('UL or DL Off', false); this.loose = true; }
    if (!this.still) this.loose = false;
    // Without the door zone sensor they cannot, so it gives up on the call.
    if (this.just('unzoned', this.still && this.known && !this.run && !this.hand && io.UL && io.DL && !io.DZ && this.called(this.pos), dt, this.v.fault)) {
      this.fail('Door Zone', false);
      this.forget(this.pos);
      this.stopping = false;
    }
    this.level = this.since('level', this.still && io.DZ && ((io.UL && io.DL) || this.loose), dt) >= 0.1 + this.v.doorDelay;
    this.since('idle', this.level && this.shut && !this.car.some(Boolean) && !this.up.some(Boolean) && !this.down.some(Boolean), dt);
  }

  // The stop switch in the car, thrown at a landing with the doors not shut: that opens
  // them and keeps them so, whatever would have them shut.
  held(io) { return !io.CS && io.DZ && !io.DCL && !this.run && !this.hand; }
  // Whether they are to open, or stay open.
  opening(io) {
    const { opens: stay, service, v } = this, early = v.preopen && this.stopping && this.near;
    if (service === 'inspection') return false;
    if (service === 'access') return stay || (io.DZ && io.DOB);
    if (this.held(io)) return true;
    if (!io.DZ || this.run || !(this.level || stay || early)) return false;
    if (!this.known) return io.DOB;
    if (this.sinking) return !this.expired && ((this.pos === 0 && this.level && !this.cycled) || stay || io.DOB);
    if (service === 'fire2') return io.FS2H ? stay || this.wereOpen : !io.DCB && (io.DOB || this.wereOpen);
    if (service === 'fire1') return this.pos === this.fireFloor;
    if (service === 'independent') return !io.DCB && (io.DOB || this.wereOpen || stay || this.here);
    if (this.nudging || !this.board.doors) return false;
    return !(this.expired || io.DCB) && (stay || io.DOB || this.here || (io.EE && !io.DCL));
  }

  operate(dt, io) {
    const { v, service } = this, was = this.opens;
    // The lanterns, from settling where to stop until the doors have closed. One
    // lit for another floor may point on past the last landing here, where it
    // would only try to go that way for ever.
    if (!(this.pos + this.lantern in this.every)) this.lantern = 0;
    if (this.takesCar && this.known && (this.stopping || this.opens)) this.lantern = this.lantern || this.onward();
    else if (io.DCL) this.lantern = 0;
    if (this.lantern) this.way = this.lantern;

    this.opens = this.opening(io);
    if (this.opens && !was) {
      const { pos } = this, hall = this.lantern > 0 ? this.up[pos] : this.lantern < 0 && this.down[pos];
      this.limit = Math.max(this.car[pos] ? v.carDwell : 0, hall ? v.hallDwell : 0, io.DCL && pos === v.lobby - 1 ? v.lobbyDwell : 0) || v.shortDwell;
      this.unopened = false;
    }
    this.wereOpen = (service === 'independent' || service === 'fire2') && (io.DOL || (this.wereOpen && !io.DCL));
    // Doors that never get all the way open are taken to have, and those that
    // never close are opened to try again.
    if (this.just('opening', this.opens && !io.DOL, dt, v.doorFail)) { this.fail('Door Open Fault', false); this.unopened = true; }
    const again = this.just('closing', !this.opens && !this.shut && !this.hand && this.still, dt, v.doorFail);
    if (again) this.fail('Door Close Fault', false);
    // With a retiring cam that is once it is lifted, and the lock has had time to go home.
    const loose = io.CAM ? this.shut && !this.latched && !!this.contacts.RC : io.DCL && !this.shut;
    const unlocked = this.just('unlocked', loose && !this.opens && !this.hand && this.still, dt, v.fault + (io.CAM ? 1 : 0));
    if (unlocked) this.fail('Gate or Interlock', false);
    if ((again || unlocked) && io.DZ && this.level) { this.opens = true; this.nudging = false; this.timers.kept = 0; this.limit = v.shortDwell; }

    const open = this.opens && (io.DOL || this.unopened), held = this.held(io), blocked = io.EE || io.DOB || held;
    if (open && blocked) this.limit = Math.min(this.limit, v.shortDwell);
    this.dwell = open && !blocked && !this.here ? this.dwell + dt : 0;
    this.expired = open && this.dwell >= this.limit;
    if (this.expired && this.sinking && this.pos === 0) this.cycled = true;
    if (!this.sinking) this.cycled = false;
    // Kept from shutting too long, by whatever it is, they nudge: neither a call nor
    // the light curtain opens them again. It counts from when they are open till
    // they are shut, however often they start to close, and only the door open
    // button starts it over. Shut, the car has a moment to be off before a call
    // there can open them again.
    const kept = this.since('kept', !io.DCL && !io.DOB && !held && service === 'automatic' && (open || this.timers.kept > 0), dt) >= v.nudge;
    const off = this.since('nudged', this.nudging && io.DCL, dt) >= Computer.Leave;
    this.nudging = (this.nudging || kept) && !off && !this.hand && !held;
    // Stopped where it was going, and the doors told what to do about it.
    if (this.level) { this.stopping = false; if (this.known) this.missed[this.pos] = 0; }
  }
  get cam() { const c = this.contacts; return !!c.RC; }
  get doors() { return this.opens ? 'open' : this.nudging || (this.service === 'fire1' && this.live) ? 'nudge' : 'close'; }

  // ---- What goes wrong. ----

  // Into the log, with how things stood. Most stop the car, and it waits a
  // while before it tries again; it never gives up for good.
  fail(name, stops = true) {
    const last = this.log[0], pos = this.known ? this.pos + 1 : 0;
    if (last && last.name === name && last.pos === pos) {
      ++last.count;
      last.time = this.clock;
      last.when = new Date();
    } else {
      this.log.unshift({ name, pos, time: this.clock, when: new Date(), count: 1, service: this.service, doing: this.doing, door: this.door, on: Object.keys(this.io).filter((k) => this.io[k]) });
      if (this.log.length > Computer.Kept) this.log.pop();
    }
    this.fault = { name, time: this.clock };
    if (stops) {
      this.wait = this.v.reset;
      this.halt();
    }
  }
  // Whether it may move the car at all.
  get fit() { return !this.wait && this.contacts.SFC && !this.wrong && !(!this.hand && (this.board.gate || this.board.lock)); }

  check(dt, io) {
    const { v } = this, broken = !(io.CS && io.CTS && io.HC);
    if (this.just('string', broken, dt, 0.01)) this.fail(io.CS && io.CTS ? 'Safety String' : 'Stop Switch', !this.still);
    if (this.just('bypass', !this.hand && (io.GBP || io.LBP), dt, 0.01)) this.fail('Gate/Lock Byp Sw');
    if (this.just('guard', !!this.guard.trip, dt, 0.001)) this.fail(`Safety Proc ${this.guard.trip}`);
    // Each relay tells it, by a contact of its own, whether it did as it was
    // told. One that stays in is not to be run with.
    this.wrong = '';
    for (const r of this.relays) {
      const t = this.since(`relay ${r.name}`, r.fed !== r.in, dt);
      if (t < 0.5) continue;
      if (t - dt < 0.5) this.fail(`${r.name} I/O Failed ${r.in ? 'ON' : 'OFF'}`);
      if (r.in) this.wrong = r.name;
    }
  }

  // ---- What the rest of the elevator sees. ----

  // Whether something is still going to happen by itself.
  get busy() {
    if (!this.live) return false;
    if (this.booting > 0 || this.wait > 0 || this.guard.trip || !this.still || this.contacts.RC) return true;
    if (this.hand || !this.fit) return this.owes;
    return this.owes || !this.known || this.stopping || (this.opens ? !this.stays : !this.shut) || (!!this.v.lobbyReturn && !this.parks && this.pos !== this.v.lobby - 1);
  }
  get owes() { return false; }
  // Doors that stand open until someone does something.
  get stays() { return this.service === 'fire1' || (this.wereOpen && this.io.DOL); }

  show(io) {
    const c = this.contacts, { service, pos } = this, up = this.beyond(1), down = this.beyond(-1);
    for (const k of this.every) {
      c[`${k + 1}F`] = this.known && k === pos;
      c[`${k + 1}C`] = this.car[k];
      if (k < this.top) c[`${k + 1}U`] = this.up[k];
      if (k > 0) c[`${k + 1}D`] = this.down[k];
    }
    Object.assign(c, {
      SAF: !!c.SFC, IL: this.latched, CG: io.GS, DR: this.proved, RN: !!this.run, ST: this.stopping, UA: up, DA: down,
      LZ: this.zone, DZ: io.DZ, LU: io.UL && !io.DL, LD: io.DL && !io.UL, LV: this.level, HU: this.lantern > 0, HD: this.lantern < 0,
      DO: this.opens, DT: this.expired, NT: this.nudging, OL: io.DOL, CL: io.DCL,
      IN: service === 'inspection', AC: service === 'access', IS: service === 'independent', FS: this.fire, F2: this.phase2, LO: this.low, BL: !!this.battery, LX: this.cycled,
    });
  }

  // ---- What its display says. ----

  static Services = {
    automatic: 'Automatic Service', independent: 'Independent Service', inspection: 'Inspection Service', access: 'Hoistway Access', battery: 'Battery Lowering', stalled: 'Stalled Out of Service',
    fire1: 'Fire Phase 1 Main Return', fire2: 'Fire Service Phase 2',
  };
  // A fault is on the top line while there is one, and a minute after.
  get faulty() { return this.fault && (this.wait > 0 || this.guard.trip || this.wrong || this.clock - this.fault.time < Computer.Shown) ? this.fault.name : ''; }
  get serving() {
    if (this.booting > 0) return 'Starting Up';
    if (!this.known && !this.hand) return this.homing < 0 ? 'Reset Going Down' : this.homing > 0 ? 'Reset Going Up' : 'Out of Service';
    return this.parks && this.run ? 'Return to Lobby' : Computer.Services[this.service];
  }
  get homing() { return this.known ? 0 : this.run; }
  get doing() {
    if (this.booting > 0) return 'Reset Mode';
    if (!this.contacts.SFC) return 'Safety String Open';
    if (this.wait > 0) return 'Reset Mode';
    return this.motion || (this.hand ? 'Inspection Mode' : this.shut ? 'Elevator Parked' : 'Door Procedure');
  }
  get door() {
    const { io } = this, phase = this.service === 'fire1' && this.opens && io.DOL ? 'F1RET Door' : this.service === 'fire2' ? (io.FS2H ? 'F2HLD Door' : this.opens ? 'F2CPO Door' : 'F2CPC Door') : 'Elev Door';
    if (this.opens) return `${phase} ${!io.DOL ? 'Opening' : phase === 'Elev Door' && !this.wereOpen ? 'Dwelling' : 'Open'}`;
    return `${phase} ${io.DCL ? 'Closed' : this.nudging ? 'Nudging' : io.DOL ? 'Open' : 'Closing'}`;
  }
}

// The second, smaller computer, that watches the first. It works out the car's
// speed for itself from the holes in the tape, and if the car is going faster
// than it may where it is, it opens the safety string.
class Guard {
  static Window = 0.2;  // it counts holes over this long
  static Variables = {
    ins: Computer.variable('INS Vel', 20, 150, 140, 'fpm', 0, 'The fastest on inspection'),
    level: Computer.variable('LEV Vel', 20, 150, 140, 'fpm', 0, 'The fastest in the door zone with the doors open'),
    end: Computer.variable('UTS/DTS', 20, 400, 100, 'fpm', 0, 'The fastest past the emergency slowdown switch at either end'),
    pulse: Computer.variable('Pls Ftim', 0.5, 10, 2, 's', 1, 'How long the car may move with no holes counted, and how long after a fault it clears'),
  };
  static Kept = 10;

  install() { this.v = Object.fromEntries(Object.entries(Guard.Variables).map(([key, { set }]) => [key, set])); this.starts = { ...this.v }; }
  adjust(key, value) { const { least, most, places } = Guard.Variables[key], by = 10 ** places; this.v[key] = Math.min(most, Math.max(least, Math.round(value * by) / by)); }

  reset() {
    this.trip = '';
    this.faults = [];
    this.clear = 0;
    this.counts = [];
    this.speed = 0;
    this.passed = 0;
    this.lost = 0;
    this.io = null;
    this.clock = 0;
    this.at = { UTS: 0, DTS: 0 };  // the speed at which it last passed each switch
  }

  step(dt, io, count, { hand, proved, lost }) {
    this.clock += dt;
    const { v, counts, io: was } = this, Fpm = 0.3048 / 60;
    counts.push([this.clock, count]);
    while (counts.length > 2 && counts[1][0] <= this.clock - Guard.Window) counts.shift();
    this.count = count;
    this.speed = ((count - counts[0][1]) * Tape.Count) / Math.max(Guard.Window / 2, this.clock - counts[0][0]) / Fpm;
    // Magnets going by, or the machine turning, with no holes counted.
    if (counts[0][1] !== count) this.passed = 0;
    else if (was && ['UL', 'DL', 'DZ', 'US', 'DS'].some((name) => io[name] !== was[name])) ++this.passed;
    this.lost = lost && counts[0][1] === count ? this.lost + dt : 0;
    const fast = Math.abs(this.speed), up = this.speed > 0;
    if (was) for (const [name, way] of [['UTS', up], ['DTS', !up]]) if (was[name] && !io[name] && way && fast) this.at[name] = fast;
    this.io = io;

    const wrong = hand && fast > v.ins ? 'INS Sp' : !proved && !hand && io.DZ && fast > v.level ? 'LEV Sp'
      : up && !io.UTS && fast > v.end ? 'UTS Sp' : !up && !io.DTS && fast > v.end ? 'DTS Sp'
      : this.passed > 2 || this.lost > v.pulse ? 'Pls Er' : '';
    if (wrong) {
      if (!this.trip) {
        this.trip = wrong;
        this.faults.unshift({ name: wrong, time: this.clock, speed: fast });
        if (this.faults.length > Guard.Kept) this.faults.pop();
      }
      this.clear = v.pulse;
    } else if (this.trip && (this.clear -= dt) <= 0) {
      this.trip = '';
    }
    if (wrong === 'Pls Er') this.passed = this.lost = 0;
  }
}
