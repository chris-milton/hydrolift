'use strict';

// An AC drive for a gearless motor with permanent magnets. A bridge of diodes turns
// the building's three phases into direct current, a bank of capacitors holds it, and
// six transistors make three phases of it again, at whatever voltage and frequency
// keeps the current where the motor's magnets can turn it into pull. An encoder on the
// motor says where those are. What the motor gives back when the car drives it only
// fills the capacitors, so a seventh transistor lets it out through a resistor.
//
// It is told a speed, and regulates it as the other drive does. A load cell on the
// ropes tells it, too, how hard the motor will have to hold the car as the brake
// lets go, so that the car does not drop or rise first.
//
// The motor's figures are for a machine on the market made for this duty: 2,500 lb at
// 200 fpm roped two to one, 20 poles, 465 lb-ft at 121 rpm, 340 volts and 17 amperes.
const Inverter = (() => {
  const { abs, hypot, max, min, sign, sqrt, PI } = Math, clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const Line = 460, Peak = sqrt(2) * Line, Rpm = (2 * PI) / 60;
  const Poles = 20, RatedCurrent = 17, Rated = 121, Contract = 200, Teeth = 2048;
  const Torque = 465 * 1.355818;                // its rated pull, in newton-meters
  const Constant = Torque / RatedCurrent;       // for each ampere in each of its phases
  const Resistance = 1.4, Inductance = 0.022;   // of each phase
  // The capacitors, the diodes' way into them, and the resistor, which is put on over
  // one voltage and taken off under another. The drive's own electronics live off them too.
  const Capacitors = 0.002, Way = 0.6, Bleeds = 0.8, Resistor = 60, ChopOn = 750, ChopOff = 725, High = 800, Low = 480, Own = 45;
  const TuneAmps = 6, TuneVolts = 60;

  class Inverter extends Drive {
    static Functions = {
      1: { key: 'limit', name: 'Current limit', least: 0, most: 250, set: 220, unit: '%', places: 0 },
      2: { key: 'tuned', name: 'Use self-tuned values', least: 0, most: 1, set: 0, unit: '', places: 0 },
      3: { key: 'amps', name: 'Rated motor amps', least: 5, most: 60, set: RatedCurrent, unit: 'A', places: 0 },
      4: { key: 'ohms', name: 'Stator resistance', least: 0.1, most: 9, set: Resistance, unit: 'Ω', places: 2 },
      6: { key: 'henries', name: 'Stator inductance', least: 2, most: 90, set: Inductance * 1000, unit: 'mH', places: 1 },
      7: { key: 'volts', name: 'Rated motor volts', least: 150, most: 480, set: 340, unit: 'V', places: 0 },
      8: { key: 'poles', name: 'Motor poles', least: 4, most: 64, set: Poles, unit: '', places: 0 },
      9: { key: 'line', name: 'AC input volts', least: 200, most: 500, set: Line, unit: 'V', places: 0 },
      10: { key: 'pulses', name: 'Encoder pulses', least: 600, most: 9999, set: Teeth, unit: '', places: 0 },
      11: { key: 'rpm', name: 'Motor rpm at rated car speed', least: 20, most: 500, set: Rated, unit: 'rpm', places: 0 },
      17: { key: 'speed', name: 'Rated car speed', least: 50, most: 700, set: Contract, unit: 'fpm', places: 0 },
      39: { key: 'fast', name: 'Bandwidth, high speed', least: 1, most: 20, set: 6, unit: 'rad/s', places: 1 },
      40: { key: 'slow', name: 'Bandwidth, low speed', least: 1, most: 20, set: 9, unit: 'rad/s', places: 1 },
      41: { key: 'inertia', name: 'Per-unit inertia', least: 0.1, most: 9.9, set: 0.55, unit: 's', places: 2 },
      42: { key: 'stability', name: 'Stability', least: 0.2, most: 9.9, set: 1, unit: '', places: 1 },
      43: { key: 'before', name: 'Pre-torque, by the load cell', least: 0, most: 150, set: 100, unit: '%', places: 0 },
      60: { key: 'carrier', name: 'Carrier frequency', least: 4, most: 16, set: 10, unit: 'kHz', places: 0 },
      85: { key: 'ramp', name: 'Current decay ramp', least: 0.02, most: 1, set: 0.25, unit: 's', places: 2 },
    };
    static Displays = {
      600: Drive.Displays[600],
      602: Drive.Displays[602],
      610: { name: 'Motor volts', unit: 'V', places: 0, of: (d) => d.volts },
      611: { name: 'Motor amps', unit: 'A', places: 1, of: (d) => d.amps },
      612: { name: 'Motor frequency', unit: 'Hz', places: 1, of: (d) => d.hertz },
      613: { name: 'Self-tuned resistance', unit: 'Ω', places: 2, of: (d) => d.found.ohms },
      614: { name: 'Self-tuned inductance', unit: 'mH', places: 1, of: (d) => d.found.henries },
      616: { name: 'DC bus', unit: 'V', places: 0, of: (d) => d.bus },
      617: { name: 'Load cell', unit: '%', places: 0, of: (d) => (100 * d.needs) / d.p.amps },
    };
    static Line = Line;
    static Limit = 3;
    static Title = 'AC drive';

    reset() { this.bus = 0; super.reset(); }
    idle() {
      super.idle();
      this.across = this.needs = this.short = 0;
      this.chopping = false;
    }
    // The motor's volts from line to line, and how fast its field goes round.
    get volts() { return sqrt(3) * hypot(this.out, this.across) * (this.out < 0 ? -1 : 1); }
    get hertz() { return (abs(this.speed) * this.p.poles) / (4 * PI); }
    get gating() { return this.live && (this.ready || !!this.held || !!this.tuning); }

    // As the other's, but for its magnets, which are always there, and besides what the
    // load cell says it will take to hold the car, in amperes, and whether the resistor
    // is there.
    step(dt, { supply, phases, on, closed, speed, gain, limp, worm, amps, needs, resistor }) {
      this.clock += dt;
      this.charge(dt, supply, phases, amps, resistor);
      if (!supply) {
        if (this.live) { this.idle(); this.fault = ''; this.p = { ...this.saved }; }
        this.live = false;
        this.speed = this.amps = this.asked = 0;
        return;
      }
      this.live = true;
      const { p } = this;
      this.speed += min(1, dt / 0.002) * ((worm * Teeth) / p.pulses - this.speed);
      this.amps = amps;
      this.asked = on ? speed : 0;
      if (this.tuning) { this.tune(dt, { closed, amps, moving: abs(worm) > 0.05 }); return; }

      on = on && !this.fault;
      this.enabled = on && closed;
      this.proved = this.enabled && this.bus > Low;
      if (!on) {
        // Its current is let down before its contactor opens, once the brake has the car.
        this.held = this.held && closed ? sign(this.held) * max(0, abs(this.held) - (dt * abs(this.reference || this.held)) / p.ramp) : 0;
        if (this.held) this.regulate(dt, this.held);
        else this.out = this.across = this.total = this.reference = this.open = 0;
        return;
      }
      if (this.bus > High) return this.trip('Bus Overvoltage');
      if (!phases) return this.trip('Input Phase Loss');
      if (Line < 0.8 * p.line) return this.trip('AC Line Low');
      if (Line > 1.2 * p.line) return this.trip('AC Line High');
      if (!this.ready) { this.out = this.across = this.total = this.held = this.reference = this.open = 0; this.fresh = true; return; }

      // The load is on the motor before the brake is off it.
      this.needs = needs;
      if (this.fresh) { this.total = (p.before / 100) * needs; this.fresh = false; }
      if (limp) { this.held = this.reference = this.total = 0; this.regulate(dt, 0); return; }

      const rated = p.rpm * Rpm, want = this.turning(speed), error = want - this.speed;
      const share = clamp((abs(this.speed) / rated - 0.1) / 0.2, 0, 1), width = p.slow + (p.fast - p.slow) * share;
      const stiff = (p.inertia * p.amps) / rated, most = (p.limit / 100) * p.amps;
      const total = this.total + (dt * stiff * width * width * error) / (4 * p.stability * p.stability);
      const asked = stiff * (width * error + this.turning(gain)) + total;
      if (abs(asked) < most || sign(error) !== sign(asked)) this.total = clamp(total, -most, most);
      this.held = this.reference = clamp(asked, -most, most);
      this.regulate(dt, this.held);

      if (abs(amps) > Inverter.Limit * RatedCurrent) return this.trip('Overcurrent');
      if (abs(this.speed) > 1.25 * rated) return this.trip('Overspeed');
      // A phase with no current in it, though it asks for some.
      this.short = abs(this.held) > 0.15 * p.amps && abs(amps) < 0.05 * p.amps ? this.short + dt : 0;
      if (this.short > 0.1) return this.trip('Motor Phase Loss');
      this.unseen = abs(this.speed) < 0.02 * rated && abs(this.out - amps * Resistance) > 0.12 * p.volts ? this.unseen + dt : 0;
      if (this.unseen > 0.15) return this.trip('Encoder Loss');
    }
    // Whatever stops it, the pull it was started with is for the next start.
    trip(name) { super.trip(name); this.fresh = true; }

    // The capacitors: filled by the supply up to its peaks, and by the motor when the car
    // drives it, and emptied by the motor or into the resistor.
    charge(dt, supply, phases, amps, resistor) {
      const power = 3 * this.out * amps, { bus } = this;
      if (bus > ChopOn) this.chopping = true;
      else if (bus < ChopOff) this.chopping = false;
      const flows = (supply && bus < Peak ? (Peak - bus) * Way * (phases ? 1 : 0.4) : 0) - (power + (this.live ? Own : 0)) / max(100, bus) - (this.chopping && resistor && this.live ? bus / Resistor : 0);
      this.bus = max(0, bus + (dt * flows) / Capacitors - (supply ? 0 : (dt * bus) / Bleeds));
      if (!supply && this.bus < 1) this.bus = 0;
    }

    // Each phase's volts, in step with the current: what its own resistance takes and
    // what the magnets make. A quarter turn ahead of those, what the inductance does.
    regulate(dt, wanted) {
      const { ohms, henries } = this.tuned ? this.found : this.p, quick = 350;
      const error = wanted - this.amps, total = this.open + dt * quick * ohms * error;
      this.across = (this.speed * this.p.poles * Inductance * this.amps) / 2;
      const top = this.bus / sqrt(6), most = sqrt(max(0, top * top - this.across * this.across));
      const volts = quick * (henries / 1000) * error + total;
      if (abs(volts) < most) this.open = total;
      this.out = clamp(volts, -most, most);
    }

    // With the brake set, a steady current for the resistance and a step of volts for the
    // inductance. Its magnets hold the motor in line with the current, so it pulls
    // nothing.
    startTune() { super.startTune(); this.fresh = true; }
    tune(dt, { closed, amps, moving }) {
      const u = this.tuning, next = (at) => { u.at = at; u.t = 0; };
      u.t += dt;
      this.across = 0;
      if (u.at === 'wait') {
        this.out = 0;
        if (closed && this.bus > Low && u.t > 0.5) next('ohms');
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
        if (u.last !== undefined && this.out) { this.found = { ohms: u.ohms, henries: (1000 * dt * (TuneVolts - u.ohms * amps)) / (amps - u.last), lag: 0 }; this.out = 0; this.tuning = null; }
        else { u.last = amps; this.out = TuneVolts; }
      }
    }
  }
  return Object.assign(Inverter, { Poles, RatedCurrent, Rated, Contract, Torque, Constant, Resistance, Inductance, Peak });
})();
