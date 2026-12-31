'use strict';

// A digital DC drive, in place of the motor-generator set: two bridges of six
// SCRs that turn the building's three phases into whatever voltage the hoist
// motor needs, either way round, and give back to the building what the motor
// gives them. It is told a speed. An encoder on the motor tells it the speed
// there is; one regulator turns the difference into a current to ask for, and a
// second, much quicker, turns that into a voltage.
//
// Its parameters go by numbers on a small keypad, numbered as on the Magnetek
// DSD 412. How it regulates is this simulation's own.
const Drive = (() => {
  const { abs, min, max, sign, PI } = Math;
  const T = Traction, clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

  const Line = 230, Ceiling = 1.28;         // volts in, and the most out for each
  const Teeth = 1024, FullField = 5;        // the encoder's counts, and the motor's field amperes
  const Rated = 936, Contract = 300;        // the motor's rpm at the car's 300 fpm
  const Rpm = (2 * PI) / 60;
  const TuneAmps = 25, TuneVolts = 40;

  const functions = {
    1: { key: 'limit', name: 'Current limit', least: 0, most: 300, set: 250, unit: '%', places: 0 },
    2: { key: 'tuned', name: 'Use self-tuned values', least: 0, most: 1, set: 0, unit: '', places: 0 },
    3: { key: 'amps', name: 'Rated armature amps', least: 10, most: 200, set: T.RatedCurrent, unit: 'A', places: 0 },
    4: { key: 'ohms', name: 'Armature resistance', least: 0.02, most: 2, set: T.LoopResistance, unit: 'Ω', places: 3 },
    6: { key: 'henries', name: 'Armature inductance', least: 0.5, most: 40, set: T.LoopInductance * 1000, unit: 'mH', places: 1 },
    7: { key: 'volts', name: 'Rated armature volts', least: 150, most: 550, set: 240, unit: 'V', places: 0 },
    9: { key: 'line', name: 'AC input volts', least: 150, most: 525, set: Line, unit: 'V', places: 0 },
    10: { key: 'pulses', name: 'Encoder pulses', least: 600, most: 9999, set: Teeth, unit: '', places: 0 },
    11: { key: 'rpm', name: 'Motor rpm at rated car speed', least: 300, most: 2000, set: Rated, unit: 'rpm', places: 0 },
    17: { key: 'speed', name: 'Rated car speed', least: 50, most: 1500, set: Contract, unit: 'fpm', places: 0 },
    32: { key: 'detect', name: 'Full field detect', least: 40, most: 99, set: 85, unit: '%', places: 0 },
    39: { key: 'fast', name: 'Bandwidth, high speed', least: 1, most: 15, set: 6, unit: 'rad/s', places: 1 },
    40: { key: 'slow', name: 'Bandwidth, low speed', least: 1, most: 15, set: 8, unit: 'rad/s', places: 1 },
    41: { key: 'inertia', name: 'Per-unit inertia', least: 0.2, most: 9.9, set: 1.3, unit: 's', places: 2 },
    42: { key: 'stability', name: 'Stability', least: 0.2, most: 9.9, set: 1, unit: '', places: 1 },
    50: { key: 'field', name: 'Full field amps', least: 1, most: 10, set: FullField, unit: 'A', places: 1 },
    51: { key: 'lag', name: 'Field L/R', least: 0.1, most: 3, set: T.FieldLag, unit: 's', places: 2 },
    53: { key: 'standby', name: 'Standing field', least: 0, most: 100, set: 25, unit: '%', places: 0 },
    85: { key: 'ramp', name: 'Current decay ramp', least: 0.02, most: 1, set: 0.1, unit: 's', places: 2 },
  };
  const starts = (functions) => Object.fromEntries(Object.values(functions).map(({ key, set }) => [key, set]));

  class Drive {
    static Functions = functions;
    // What it can be asked to show, and to do.
    static Displays = {
      600: { name: 'Speed asked for', unit: 'fpm', places: 0, of: (d) => d.asked / T.Fpm },
      602: { name: 'Speed by the encoder', unit: 'fpm', places: 0, of: (d) => d.car(d.speed) / T.Fpm },
      610: { name: 'Armature volts', unit: 'V', places: 0, of: (d) => d.out },
      611: { name: 'Armature amps', unit: 'A', places: 0, of: (d) => d.amps },
      612: { name: 'Field amps', unit: 'A', places: 1, of: (d) => d.fieldAmps },
      613: { name: 'Self-tuned resistance', unit: 'Ω', places: 3, of: (d) => d.found.ohms },
      614: { name: 'Self-tuned inductance', unit: 'mH', places: 1, of: (d) => d.found.henries },
      615: { name: 'Self-tuned field L/R', unit: 's', places: 2, of: (d) => d.found.lag },
    };
    static Commands = { 800: 'Faults', 994: 'Save the parameters', 997: 'Self-tune' };
    static Line = Line;
    static Title = 'SCR drive';
    static Limit = 3.2;  // of the motor's rated current, and it shuts off at once
    static Kept = 16;

    constructor() { this.install(); this.faults = []; this.reset(); }

    // As it came.
    install() {
      this.p = starts(this.constructor.Functions);
      this.saved = { ...this.p };
      this.found = { ohms: 0, henries: 0, lag: 0 };
    }
    reset() {
      this.live = false;
      this.fault = '';
      this.faults = [];
      this.clock = 0;
      this.idle();
      this.speed = this.amps = this.fieldAmps = this.asked = 0;
    }
    idle() {
      this.out = this.total = this.held = this.reference = 0;
      this.proved = false;
      this.proving = this.unseen = this.open = 0;
      this.enabled = false;
      this.tuning = null;
    }
    // Changes are used at once, but only those saved are there after its supply
    // has been off.
    adjust(number, value) {
      const { key, least, most, places } = this.constructor.Functions[number], by = 10 ** places;
      this.p[key] = clamp(Math.round(value * by) / by, least, most);
    }
    save() { this.saved = { ...this.p }; }
    get unsaved() { return Object.keys(this.p).some((key) => this.p[key] !== this.saved[key]); }

    trip(name) {
      if (this.fault) return;
      this.fault = name;
      this.faults.unshift({ name, time: this.clock });
      if (this.faults.length > this.constructor.Kept) this.faults.pop();
      this.idle();
    }
    clear() { this.fault = ''; }

    // What it takes the car's speed to be from the motor's, and the other way.
    car(turning) { return (turning / (this.p.rpm * Rpm)) * this.p.speed * T.Fpm; }
    turning(car) { return (car / (this.p.speed * T.Fpm)) * this.p.rpm * Rpm; }

    // Ready to turn the motor: its field up, and its contactor in.
    get ready() { return this.enabled && this.proved && !this.fault; }
    // Whether its SCRs are being fired at all.
    get gating() { return this.live && (this.ready || !!this.held || !!this.tuning); }
    get tuned() { return this.p.tuned && this.found.ohms > 0; }

    // One step. It is given whether it has its supply, all of it, and whether it
    // is on, the speed and the acceleration wanted in the car's terms, and what
    // it measures: the worm's speed by the encoder, the armature's current and
    // the field's. It leaves its volts in `out`, and in `fieldFor` how much
    // field it is asking for, 1 for all of it.
    step(dt, { supply, phases, on, closed, speed, gain, limp, worm, amps, fieldAmps }) {
      this.clock += dt;
      if (!supply) {
        if (this.live) { this.idle(); this.fault = ''; this.p = { ...this.saved }; }
        this.live = false;
        this.fieldFor = 0;
        this.speed = this.amps = this.fieldAmps = this.asked = 0;
        return;
      }
      this.live = true;
      const { p } = this;
      this.speed += (min(1, dt / 0.004)) * ((worm * Teeth) / p.pulses - this.speed);
      this.amps = amps;
      this.fieldAmps = fieldAmps;
      this.asked = on ? speed : 0;
      if (this.tuning) { this.tune(dt, { closed, amps, fieldAmps, moving: abs(worm) > 0.2 }); return; }

      on = on && !this.fault;
      this.enabled = on && closed;
      this.fieldFor = (on ? 1 : p.standby / 100) * (p.field / FullField);
      if (!on) {
        // Its current is let down before its contactor opens.
        this.proving = 0;
        this.proved = false;
        this.held = this.held && closed ? sign(this.held) * max(0, abs(this.held) - (dt * abs(this.reference || this.held)) / p.ramp) : 0;
        if (this.held) this.regulate(dt, this.held);
        else this.out = this.total = this.reference = this.open = 0;
        return;
      }

      // The field has to be there first.
      const enough = fieldAmps >= (p.detect / 100) * p.field;
      this.proving = enough ? 0 : this.proving + dt;
      if (enough) this.proved = true;
      else if (this.proved ? this.proving > 0.05 : this.proving > max(1.5, 5 * p.lag)) return this.trip('Field Loss');
      if (!phases) return this.trip('AC Phase Loss');
      if (Line < 0.8 * p.line) return this.trip('AC Line Low');
      if (Line > 1.2 * p.line) return this.trip('AC Line High');
      if (!this.ready) { this.out = this.total = this.held = this.reference = this.open = 0; return; }

      // Told to wait, it keeps the armature's current at nothing.
      if (limp) { this.held = this.reference = this.total = 0; this.regulate(dt, 0); return; }

      // The speed regulator. What it takes to accelerate as fast as asked it
      // works out from the inertia it was given, and the rest is by the error.
      const rated = p.rpm * Rpm, want = this.turning(speed), error = want - this.speed;
      const share = clamp((abs(this.speed) / rated - 0.1) / 0.2, 0, 1), width = p.slow + (p.fast - p.slow) * share;
      const stiff = (p.inertia * p.amps) / rated, most = (p.limit / 100) * p.amps;
      const total = this.total + (dt * stiff * width * width * error) / (4 * p.stability * p.stability);
      const asked = stiff * (width * error + this.turning(gain)) + total;
      if (abs(asked) < most || sign(error) !== sign(asked)) this.total = clamp(total, -most, most);
      this.held = this.reference = clamp(asked, -most, most);
      this.regulate(dt, this.held);

      // What it will not go on with.
      if (abs(amps) > Drive.Limit * T.RatedCurrent) return this.trip('Overcurrent');
      if (abs(this.out) > 1.25 * p.volts) return this.trip('Overvoltage');
      if (abs(this.speed) > 1.25 * rated) return this.trip('Overspeed');
      this.unseen = abs(this.speed) < 0.02 * rated && abs(this.out - amps * T.LoopResistance) > 0.12 * p.volts ? this.unseen + dt : 0;
      if (this.unseen > 0.15) return this.trip('Encoder Loss');
    }

    // The current regulator: so many volts for the current it is off by, for the
    // armature it has been told of.
    regulate(dt, wanted) {
      const { ohms, henries } = this.tuned ? this.found : this.p, quick = 350;
      const error = wanted - this.amps;
      const total = this.open + dt * quick * ohms * error, most = Ceiling * Line;
      const volts = quick * (henries / 1000) * error + total;
      if (abs(volts) < most) this.open = total;
      this.out = clamp(volts, -most, most);
    }

    // ---- Self-tuning. ----

    // With the brake set and the motor's field off, it puts a steady current
    // through the armature, to find its resistance, and then a step of voltage,
    // to find its inductance by how fast the current rises. Then it times the
    // field coming up.
    startTune() { this.idle(); this.fault = ''; this.tuning = { at: 'wait', t: 0, volts: 0, n: 0, v: 0, i: 0 }; }
    tune(dt, { closed, amps, fieldAmps, moving }) {
      const u = this.tuning, { p } = this, full = p.field;
      u.t += dt;
      const next = (at) => { u.at = at; u.t = 0; };
      this.fieldFor = 0;
      if (u.at === 'wait') {
        this.out = 0;
        if (closed && fieldAmps < 0.03 * full && u.t > 0.5) next('ohms');
        else if (u.t > 10) this.trip('Self-Tune');
      } else if (!closed || moving) {
        this.trip('Self-Tune');
      } else if (u.at === 'ohms') {
        u.volts += dt * 40 * ((TuneAmps - amps) / TuneAmps) * (u.t < 1.5);
        this.out = u.volts;
        if (u.t > 1.7) { u.v += this.out; u.i += amps; }
        if (u.t > 2.2) { u.ohms = u.v / u.i; next('off'); }
      } else if (u.at === 'off') {
        this.out = 0;
        if (u.t > 0.4) next('henries');
      } else if (u.at === 'henries') {
        if (u.last !== undefined && this.out) { u.henries = (dt * (TuneVolts - u.ohms * amps)) / (amps - u.last); this.out = 0; next('settle'); }
        else { u.last = amps; this.out = TuneVolts; }
      } else if (u.at === 'settle') {
        this.out = 0;
        if (u.t > 0.4) next('field');
      } else if (u.at === 'field') {
        this.fieldFor = full / FullField;
        if (fieldAmps > (1 - Math.exp(-1)) * full) {
          this.found = { ohms: u.ohms, henries: 1000 * u.henries, lag: u.t };
          this.tuning = null;
        } else if (u.t > 6) this.trip('Self-Tune');
      }
    }
  }
  Drive.FullField = FullField;
  Drive.Ceiling = Ceiling;
  return Drive;
})();

// The traction machinery with its hoist motor on that drive. Its brake's coil
// is on a supply of its own, that the computer turns up to lift the shoes and
// down to hold them.
class DriveTraction extends Traction {
  static BrakeVolts = 230;

  reset() {
    super.reset();
    this.drive = this.drive || new Drive();
    this.drive.reset();
    this.fieldCurrent = this.volts = 0;
  }

  // The set, its exciter and its generator are not there. What is: the drive's
  // volts across the motor, and its field.
  feed(dt, { supply, phases, encoder, on, loop, speed, gain, limp }) {
    const { LoopInductance: L, LoopResistance: R, DynamicBraking, FieldLag, MotorResidual } = Traction, d = this.drive, s = this.settings;
    d.step(dt, { supply, phases, on, closed: loop, speed, gain, limp, worm: encoder ? this.worm : 0, amps: this.current, fieldAmps: s.motorField ? 0 : this.fieldCurrent * Drive.FullField });
    this.fieldCurrent += (dt / FieldLag) * ((s.motorField ? 0 : d.fieldFor) - this.fieldCurrent);
    // Past what it is made for, more current in the field makes little more of
    // it. With none there is still what its iron remembers.
    const iron = this.fieldCurrent < 1 ? this.fieldCurrent : 1 + 0.3 * (this.fieldCurrent - 1);
    this.field = Math.max(MotorResidual, iron);
    const back = this.motorConstant * this.worm;
    this.volts = loop ? d.out : 0;
    if (!loop) this.current = -back / (DynamicBraking + R / 2);
    else if (d.gating) this.current = (this.current + (dt / L) * (this.volts - back)) / (1 + (dt / L) * R);
    else this.current *= Math.exp(-dt / 0.01);
    this.setAmps = Math.abs(this.current) * 0.82 + (supply ? 1.5 : 0);
  }
  brakeSupply(brake) { return brake; }
  get loopVolts() { return this.volts; }
  get still() { return super.still && Math.abs(this.current) < 0.01; }
}
