'use strict';

// The elevators with a computer for a controller: what one of them has in
// place of its vanes, floor switches and relays, whatever moves its car.
const ComputerLift = (() => {
  const { Inch } = Tape;

  // What an elevator with relays becomes with a tape for its selector and a
  // computer to read it.
  const Computered = (Base) => class extends Base {
    constructor(...given) {
      super(...given);
      this.tool = new Programmer(this);
    }
    // One sensor in the head dead, one landing's magnets gone, or the tape's
    // holes not read.
    static settings() { return { ...Base.settings(), dead: '', gone: '', blind: false }; }

    reset() {
      this.tape = this.tape || this.hang();
      this.tape.reset();
      super.reset();
    }
    restore() {
      this.controller.install();
      super.restore();
    }

    setLike(other) {
      const { controller: c } = this, { controller: was } = other;
      for (const [key, value] of Object.entries(was.v)) c.adjust(key, value);
      for (const [key, value] of Object.entries(was.guard.v)) c.guard.adjust(key, value);
      super.setLike(other);
    }

    // What the computer is wired to, besides what the relays would be.
    switches(dt) {
      const i = super.switches(dt), { settings: s, h } = this, { dead, gone, blind } = s, end = this.ends;
      const tape = this.tape.read(h, { dead, gone: gone === '' ? -1 : Number(gone), blind });
      return {
        ...i, tape, count: tape.count,
        carStop: !s.carStop, topStop: !s.topStop, hoistway: this.string(i),
        locks: this.floors.map((_, k) => { const m = this.at(k); return m.doorLock && m.hatchContact; }),
        upTerminal: h < this.top - end.up, downTerminal: h > end.down, upEmergency: h < this.top - end.emergency, downEmergency: h > end.emergency,
      };
    }

    // The mechanic's changes to the computer's variables. One of them is on the
    // page too.
    change(key, value) {
      this.controller.adjust(key, value);
      if (key === 'preopen') this.settings.advance = !!this.controller.v.preopen;
      this.apply();
      this.wake();
    }
    set(name, value) {
      if (name === 'advance') this.controller.v.preopen = Number(value);
      super.set(name, value);
    }
    turnOn(name, on) { this.controller.board[name] = on; this.wake(); }

    get faults() {
      const { dead, gone, blind } = this.settings, computer = this.controller;
      return [
        ...super.faults,
        ...[[dead, `${dead} sensor dead`], [gone !== '', `magnets gone at the ${Elevator.Names[Number(gone)]} floor`], [blind, 'tape holes not read'], [computer.guard.trip, `safety processor: ${computer.guard.trip}`]].filter(([wrong]) => wrong).map(([, name]) => name),
      ];
    }
    clearFaults() {
      const { controller: c } = this;
      Object.assign(this.settings, { dead: '', gone: '', blind: false });
      c.wait = 0;
      c.fault = null;
      c.wrong = c.guard.trip = '';
      c.low = false;
      super.clearFaults();
      c.guard.counts = [];  // the car may have been put back where it belongs
    }

    get goingUp() { const { want, lantern } = this.controller; return want > 0 && !this.controller.leveling || lantern > 0; }
    get goingDown() { const { want, lantern } = this.controller; return want < 0 && !this.controller.leveling || lantern < 0; }

    get status() {
      const { controller: c, contacts: k } = this;
      if (c.live && this.settings.power) {
        if (c.booting > 0) return ['The computer is starting up', 'busy'];
        if (k.SAF && !c.hand) {
          if (c.wrong) return [`Stopped: ${c.wrong} relay stuck in`, 'bad'];
          if (c.wait > 0 && c.fault) return [`Fault: ${c.fault.name}`, 'bad'];
          if (c.board.gate || c.board.lock) return ['Stopped: a bypass switch is on', 'bad'];
          if (c.homing) return [`Finding its floor, going ${c.homing > 0 ? 'up' : 'down'}`, 'busy'];
        } else if (!k.SAF && c.guard.trip) return [`Safety processor: ${c.guard.trip}`, 'bad'];
      }
      return super.status;
    }
    get atRest() { return super.atRest && !this.controller.busy && !this.controller.waking; }
  };

  // ---- The hydraulic one. ----

  // The car meets its slowdown magnets where the relays' vanes would be, below
  // each landing and above it, and the terminal slowdown switches a little nearer.
  // The emergency ones are nearer yet.
  const Emergency = 10 * Inch;

  class HydroComputerLift extends Computered(Lift) {
    constructor(kind = 'center', stops = Hydraulics.Stops.set, size = 'standard') { super(kind, stops, size, new HydroComputer(stops)); }

    hang() { return new Tape(this.floors, { up: this.marks.UpSlowdown, down: this.marks.DownSlowdown }); }
    get ends() { return { up: this.marks.UpTerminal, down: this.marks.DownTerminal, emergency: Emergency }; }
    // The pit's stop switch and the final limit.
    string(i) { return !this.settings.pitStop && i.topFinal; }
  }

  // ---- The traction one. ----

  class TractionComputerLift extends Computered(TractionLift) {
    // The drive's encoder not read, or one of the three phases that feed it lost.
    static settings() { return { ...super.settings(), encoder: false, phase: false }; }
    constructor(kind = 'center', stops = Traction.Stops.set) { super(kind, stops, 'stepper', new DriveTraction(stops), new TractionComputer(stops)); }

    hang() { return new Tape(this.floors); }
    get ends() { const { slow, emergency } = this.controller.ends; return { up: slow, down: slow, emergency }; }
    get slowdowns() { const { slow, emergency } = this.controller.ends; return [slow, emergency]; }
    get drive() { return this.works.drive; }
    // The pit's stop switch, the finals, the governor and the car's safeties.
    string(i) { return !this.settings.pitStop && i.topFinal && i.bottomFinal && i.governor && i.plank; }

    switches(dt) {
      const { drive } = this;
      return { ...super.switches(dt), drive: { ready: drive.ready, fault: drive.fault, tuning: !!drive.tuning, car: drive.car(drive.speed) } };
    }
    reset() {
      super.reset();
      this.settle();
    }
    restore() {
      this.drive.install();
      super.restore();
      this.rerate();
    }
    change(key, value) {
      super.change(key, value);
      this.rerate();
    }
    setLike(other) {
      this.drive.p = { ...other.drive.p };
      super.setLike(other);
      this.rerate();
    }
    // The rest of the machine room goes by the speed it is set for.
    rerate() { this.works.adjusted.full = this.controller.v.top; }

    step(dt) {
      const { works: y, controller: c, settings: s } = this, { out: o, contacts: k } = c;
      this.tire(dt);
      this.seen = this.switches(dt);
      c.step(dt, this.seen);
      if (y.heat > 1.6) this.overload = true;
      else if (this.overload && y.heat < 0.6) this.overload = false;
      if (c.out.clear) this.drive.clear();
      const hands = !k.BK && !k.MC, wind = this.held.windUp ? 1 : this.held.windDown ? -1 : 0;
      y.step(dt, { supply: s.power, phases: !s.phase, encoder: !s.encoder, on: k.DON, loop: k.MC, speed: o.speed || 0, gain: o.gain || 0, limp: !!o.limp,
                   brake: k.BK ? (o.brake || 0) / DriveTraction.BrakeVolts : 0, release: hands && !!this.held.lever, wind: hands ? wind : 0 });
      this.settle();
      this.board(dt);
      this.stepDoors(dt, s.power);
      this.watch();
    }
    // The hall lanterns and the rest look for the car where a stepper would be.
    settle() { this.stepper.at = this.stepper.turn = this.controller.pos; this.stepper.lost = false; }
    indicated(floor) { return this.contacts[`${floor + 1}F`]; }

    get faults() {
      const { drive, settings: s } = this;
      return [...super.faults, ...[[s.encoder, 'encoder not read'], [s.phase, 'supply phase lost'], [drive.fault, `drive: ${drive.fault}`]].filter(([wrong]) => wrong).map(([, name]) => name)];
    }
    clearFaults() {
      Object.assign(this.settings, { encoder: false, phase: false });
      this.drive.clear();
      super.clearFaults();
    }

    get status() {
      const { controller: c } = this, moving = this.works.worm !== 0;
      if (this.settings.power && c.live && c.contacts.SAF && !c.wait) {
        if (c.tuning) return ['The drive is tuning itself', 'busy'];
        if (c.learning) return [`Learning the hoistway, going ${c.driving > 0 ? 'up' : 'down'}`, 'busy'];
        if (c.recovering && c.run) return ['Going to the nearest floor', 'busy'];
        if (c.timers.unset > 0) return ['Held by the motor: the brake has not set', 'bad'];
        if (moving && c.phase === 'hold') return ['Stopping', 'busy'];
      }
      return super.status;
    }
    get atRest() { return super.atRest && !this.drive.tuning && !this.drive.held; }
  }

  return { Computered, HydroComputerLift, TractionComputerLift };
})();
const { HydroComputerLift, TractionComputerLift } = ComputerLift;
