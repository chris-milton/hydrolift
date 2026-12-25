'use strict';

// The hydraulics: a dry power unit (a motor, V-belts and a screw pump under an
// oil tank), a Maxton UC4 control valve, the pipe to the pit, and one plunger
// in the ground under the car. In SI units, a thousandth of a second at a time.
//
// Oil is a stiff spring here. The pipe and the cylinder each hold some at a
// pressure of its own, and what runs in less what runs out changes it. The
// little between the pump and its valve has no room to store any, so there the
// flows must balance at once.
const Hydraulics = (() => {
  const { PI, sqrt, abs, sign, min, max, exp, log10, tanh } = Math;
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const Gravity = 9.80665, Inch = 0.0254, Foot = 0.3048, Pound = 0.45359237, Psi = 6894.757, Gallon = 3.785412e-3, Gpm = Gallon / 60, Fpm = Foot / 60;

  // ---- The car and its jack. ----

  const Pitch = 12 * Foot;
  // How many landings it may have, and has to begin with.
  const Stops = { least: 2, most: 4, set: 3 };
  const heights = (stops) => Array.from({ length: stops }, (_, k) => k * Pitch);
  const PlungerDiameter = 5.5 * Inch, Area = (PI / 4) * PlungerDiameter * PlungerDiameter;
  // The plunger hangs from the car's bolster, this far under its floor, and
  // its stop ring meets the cylinder's head this far over the top landing.
  const Bolster = 0.45, TopRunby = 0.2, Head = -1.0, RingUnder = 0.1;
  // The buffers stand this far under the car at the bottom landing.
  const BottomRunby = 6 * Inch, BufferStroke = 2.5 * Inch;
  const CylinderArea = (PI / 4) * (7.625 * Inch) ** 2;
  const Capacity = 2500 * Pound, CarMass = 3300 * Pound, PlungerWeight = 17 * (Pound / Foot);
  const PackingFriction = 330, GuideFriction = 170, GuideViscous = 260;
  const BufferRate = 6.5e5, SolidRate = 2e7, SolidDamping = 1.2e5;

  // ---- Oil. ----

  const Density = 870, BulkModulus = 1.35e9, HeatCapacity = 1900;
  // An ISO 32 elevator oil: 32 cSt at 40 °C and 5.4 at 100 °C, by Walther's
  // rule between and beyond.
  const walther = (v) => log10(log10(v + 0.7));
  const Slope = (walther(32) - walther(5.4)) / (log10(373.15) - log10(313.15));
  const Offset = walther(32) + Slope * log10(313.15);
  const viscosityAt = (celsius) => 10 ** (10 ** (Offset - Slope * log10(celsius + 273.15))) - 0.7;  // in cSt
  const Set = 40;  // the viscosity the valve is adjusted at

  // ---- The pump, belts and motor. ----

  // Two power units to choose from. A bigger motor by itself would lift the car
  // no faster, since it turns at the same speed: it comes with a bigger pump, and
  // with a bypass in the valve to suit. Each has its motor's horsepower and rated
  // current, what the pump gives each turn, what slips back past its screws at
  // 200 psi in oil of 100 SSU (20.6 cSt), the bypass wide open and how quickly
  // its piston opens it, in so much of its way a second, how many times the
  // smaller one's relief it has, and how heavy the pump and motor are to turn, to
  // drag through the oil and to hold by their belts.
  //
  // The smaller pump is IMO's dry 3D-250, by its table. The larger one is worked
  // out here, for the car to go up at 200 fpm. From that speed a full car would
  // slow down in much less room than an empty one, so its valve's transition is
  // compensated: it takes the same time whatever the pressure.
  const Units = {
    standard: { hp: 30, fpm: 100, current: 40, torque: 1, pump: 0.0603 * Gallon, slip: 16.8 * Gpm, bypass: 3.5e-4, relief: 1, opening: 0.62, compensated: false, pumpInertia: 0.02, motorInertia: 0.33, drag: 0.0011, grip: 260, loose: 62 },
    large: { hp: 60, fpm: 200, current: 77, torque: 2, pump: 0.11 * Gallon, slip: 26 * Gpm, bypass: 7e-4, relief: 2, opening: 0.42, compensated: true, pumpInertia: 0.05, motorInertia: 0.72, drag: 0.0019, grip: 540, loose: 129 },
  };
  const SlipPressure = 200 * Psi, SlipViscosity = 20.6;
  // Belted up from the motor's 1,750 rpm to 2,340 or so.
  const Belting = 1.35;
  const Synchronous = (1800 * 2 * PI) / 60;

  // A motor of two cages, for a good pull from rest: the smaller one's torque for
  // its slip, on full voltage.
  const cage = (slip, breakdown, at) => (abs(slip) < 1e-9 ? 0 : (2 * breakdown) / (slip / at + at / slip));
  const motorTorque = (slip) => cage(slip, 250, 0.11) + cage(slip, 160, 0.8);
  // As so many times its rated current.
  const motorCurrent = (slip) => sqrt(0.33 * 0.33 + ((6.1 * slip) / sqrt(slip * slip + 0.0256)) ** 2);

  // ---- The tank and the pipe. ----

  const TankOil = 118 * Gallon, TankArea = 1.31 * 0.93, PumpInlet = 0.07;
  const PipeArea = (PI / 4) * (3.068 * Inch) ** 2, PipeLength = 9;
  const PipeVolume = PipeArea * PipeLength, PipeInertia = (Density * PipeLength) / PipeArea;
  // The pipe's steel and hose give a little with the oil, which soaks up its
  // ringing in this long.
  const Soak = 0.0025;
  const TankWarmth = 16;  // watts to the room for each degree
  // With less oil than this over the pump's inlet, air is drawn down to it, and
  // the pump gets the two by turns.
  const Covered = 0.055, Atmosphere = 101325, MostAir = 0.2;

  // ---- The valve. ----

  const Discharge = 0.62;
  const through = (area, pressure) => Discharge * area * sign(pressure) * sqrt((2 * abs(pressure)) / Density);

  // Every adjuster as so many turns out from its seat: where it starts, and
  // what it is for. Down the valve as Maxton names them.
  const Adjusters = {
    BPS: { turns: 3, most: 6, side: 'up', name: 'Bypass size' },
    UA: { turns: 3, most: 7, side: 'up', name: 'Up acceleration' },
    UT: { turns: 3, most: 7, side: 'up', name: 'Up transition' },
    UL: { turns: 3, most: 7, side: 'up', name: 'Up leveling speed' },
    US: { turns: 2, most: 6, side: 'up', name: 'Up stop' },
    RELIEF: { turns: 3, most: 7, side: 'up', name: 'Relief' },
    D: { turns: 4, most: 7, side: 'down', name: 'Down speed' },
    DL: { turns: 3, most: 7, side: 'down', name: 'Down leveling speed' },
    DT: { turns: 3, most: 7, side: 'down', name: 'Down transition' },
    DA: { turns: 3, most: 7, side: 'down', name: 'Down acceleration' },
    DS: { turns: 2, most: 6, side: 'down', name: 'Down stop' },
  };
  const DownArea = 2.22e-4, CheckArea = 1.5e-3, CheckSpring = 5 * Psi;
  const ManualArea = 3.4e-5;
  // The rupture valve, wide open, and what it still lets by once it snaps
  // nearly shut, before it eases the rest of the way.
  const RuptureArea = 1.5e-3, RuptureTrip = 1.4, Snapped = 0.86;

  class Hydraulics {
    static Adjusters = Adjusters;
    static defaults() {
      return {
        load: 0, tank: 1, rupture: true, shutoff: true,
        // Leaks, each 0 for none to 1: past the packing into the pit can, out
        // of the cylinder into the ground, and past the down valve's seat.
        packing: 0, ground: 0, seat: 0,
        check: false, belts: false, burst: false,
        // Solenoids whose coils are open.
        coils: { U: false, US: false, D: false, DL: false },
      };
    }
    static turns() { return Object.fromEntries(Object.entries(Adjusters).map(([k, a]) => [k, a.turns])); }

    // For so many landings, with either power unit. The plunger is as long as the
    // car goes up, and the cylinder as deep.
    constructor(stops = Stops.set, size = 'standard') {
      this.size = size;
      this.unit = Units[size];
      this.floors = heights(stops);
      this.rise = this.floors[stops - 1];
      this.plungerLength = -Bolster + this.rise + TopRunby - (Head - RingUnder);
      this.plungerMass = PlungerWeight * this.plungerLength;
      this.cylinderFoot = -Bolster - BottomRunby - BufferStroke - this.plungerLength - 0.2;
      this.settings = Hydraulics.defaults();
      this.turns = Hydraulics.turns();
      this.reset();
    }

    // At rest, level at the bottom landing.
    reset() {
      this.time = 0;
      this.h = 0;
      this.v = this.a = 0;
      this.load = this.settings.load;
      this.temperature = 35;
      this.jack = this.line = this.resting();
      this.pump = this.pumpFlow = this.bypassFlow = this.reliefFlow = this.upFlow = this.downFlow = this.lineFlow = 0;
      this.leakFlow = 0;
      this.bypass = 1;
      this.down = 0;
      this.ruptured = 0;
      this.lineRate = this.jackRate = 0;
      this.tripped = false;
      this.motor = this.shaft = 0;
      this.motorTurn = this.pumpTurn = 0;  // how far they have turned, for the drawing
      this.torque = this.current = this.power = 0;
      this.slipping = false;
      this.heat = 0;
      this.inTank = TankOil * this.settings.tank;
      this.inCan = 0;
      this.lost = 0;
      // How much of what the pump draws is oil, for how much longer it will
      // draw oil or air, and the air that has gone on into the pipe and jack.
      this.wet = 1;
      this.gulping = false;
      this.spell = 0;
      this.chance = 7;
      this.air = 0;
      this.peak = 0;
      this.buffer = this.ring = 0;
      // The four solenoids, as they stand.
      this.solenoids = { U: false, US: false, D: false, DL: false };
      this.pulled = { U: 0, US: 0, D: 0, DL: 0 };
    }

    // Whatever leaks, slips or sticks mended, where the car stands: the oil
    // that was lost put back, the air bled out of the jack, and the rupture
    // valve pumped open again.
    mend() {
      const { packing, ground, seat, check, belts, burst, coils } = Hydraulics.defaults();
      this.configure({ packing, ground, seat, check, belts, burst, coils });
      this.inTank += this.inCan + this.lost;
      this.inCan = this.lost = this.heat = this.air = 0;
      if (this.tripped || this.ruptured) {
        this.tripped = false;
        this.ruptured = 0;
        this.line = this.jack;
      }
    }
    // The car stood at a height, the oil it does without back in the tank, and
    // what the pump still gives going round by the bypass.
    put(h) {
      this.inTank += Area * (this.h - h);
      this.h = h;
      this.v = this.a = 0;
      this.down = this.upFlow = this.downFlow = this.lineFlow = 0;
      this.bypass = 1;
      this.jack = this.line = this.resting();
    }

    configure(settings) {
      const tank = this.settings.tank;
      this.settings = { ...this.settings, ...settings };
      if (this.settings.tank !== tank) this.inTank = max(0, this.inTank + TankOil * (this.settings.tank - tank));
    }

    get mass() { return CarMass + this.plungerMass + this.load; }
    // The oil the plunger stands in bears some of it.
    get immersed() { return max(0, Head - (this.h - Bolster - this.plungerLength)); }
    get weight() { return this.mass * Gravity - Density * Gravity * Area * this.immersed; }
    resting() { return this.weight / Area; }
    get cylinderOil() { return CylinderArea * (Head - this.cylinderFoot) - Area * this.immersed; }
    get viscosity() { return viscosityAt(this.temperature); }
    get oilLevel() { return this.inTank / TankArea; }  // in the tank, over its floor
    get relief() { return (355 + 55 * (3 - this.turns.RELIEF)) * Psi; }
    get motorSpeed() { return this.motor; }

    // What air there is among the oil in the pipe and the jack, let up to the
    // room's pressure, as a share of it, and how stiff that leaves the oil.
    get airy() { return this.air / (PipeVolume + this.cylinderOil); }
    stiffness(pressure) { return this.air ? 1 / (1 / BulkModulus + (this.airy * Atmosphere) / (pressure + Atmosphere) ** 2) : BulkModulus; }

    // The next of a run of numbers from 0 to 1 that follow no pattern, though
    // they are the same ones each time.
    roll() { return (this.chance = (this.chance * 16807) % 2147483647) / 2147483647; }

    // What the pump draws. As the tank runs low, slugs of air come down to it
    // with the oil, more and longer ones the lower it is, until it is all air.
    draw(dt) {
      const bare = clamp(1 - (this.oilLevel - PumpInlet) / Covered, 0, 1);
      this.starved = bare > 0;
      if (!bare || this.shaft < 20) {
        this.gulping = false;
        this.spell = 0;
      } else if ((this.spell -= dt) <= 0) {
        this.gulping = !this.gulping;
        this.spell = this.gulping ? 0.05 + 0.2 * this.roll() : (0.06 + 0.34 * this.roll()) * min(8, 1 / bare - 1);
      }
      const want = bare === 1 ? 0 : this.gulping ? 0.1 * (1 - bare) : 1;
      this.wet += (want - this.wet) * min(1, dt / 0.012);
      return this.wet;
    }

    // What a pilot chamber does in oil this thick, at this pressure: slower
    // when it is cold and thick, quicker under more pressure.
    pilot(pressure) { return clamp((Set / this.viscosity) ** 0.3, 0.3, 1.5) * clamp(sqrt(pressure / (200 * Psi)), 0.25, 1.5); }

    // One step, with the motor fed 'off', 'star' or 'delta', the solenoids'
    // coils as they are fed, and the manual lowering valve held or not.
    step(dt, { motor, coils, manual }) {
      const s = this.settings, turns = this.turns, nu = this.viscosity, { unit } = this;
      this.time += dt;

      // A solenoid takes a moment to pull in and to let go.
      for (const k of ['U', 'US', 'D', 'DL']) {
        const on = coils[k] && !s.coils[k];
        this.pulled[k] = clamp(this.pulled[k] + (on ? dt : -dt) / 0.03, 0, 1);
        if (this.pulled[k] === 1) this.solenoids[k] = true;
        if (this.pulled[k] === 0) this.solenoids[k] = false;
      }
      const { U, US, D, DL } = this.solenoids;

      this.runPump(dt, motor, nu);
      this.runValve(dt, U, US, D, DL);

      // What the pump gives goes through the bypass and the relief back to
      // the tank, or through the check valve to the jack.
      const sweep = max(0, (unit.pump * this.shaft) / (2 * PI)), drawn = sweep * this.draw(dt);
      const slipFlow = (p) => unit.slip * sqrt((max(0, p) / SlipPressure) * (SlipViscosity / nu));
      const bypassArea = unit.bypass * clamp(1 + 0.13 * (turns.BPS - 3), 0.1, 2) * this.bypass;
      const reliefFlow = (p) => max(0, p - this.relief) * unit.relief * (150 * Gpm / (40 * Psi));
      const kappa = (dt * this.stiffness(this.line)) / PipeVolume;
      const out = through(DownArea * this.down, this.line) + (manual ? through(ManualArea, this.line) : 0)
                  + through(5e-7 * s.seat, this.line) + (s.check && this.pump < this.line ? through(1.1e-4, this.line - this.pump) : 0);
      this.downFlow = out;
      const checkFlow = (p) => {
        const drive = p - CheckSpring - this.line + kappa * (out + this.lineFlow);
        if (drive <= 0) return 0;
        const r = Density / (2 * (Discharge * CheckArea) ** 2);
        return (2 * drive) / (kappa + sqrt(kappa * kappa + 4 * r * drive));
      };
      let lo = 0, hi = 900 * Psi;
      if (drawn > 0) {
        for (let i = 0; i < 34; ++i) {
          const p = (lo + hi) / 2;
          if (drawn - slipFlow(p) - through(bypassArea, p) - reliefFlow(p) - checkFlow(p) > 0) lo = p;
          else hi = p;
        }
      } else {
        hi = 0;
      }
      this.pump = (lo + hi) / 2;
      this.pumpFlow = max(0, drawn - slipFlow(this.pump));
      this.bypassFlow = through(bypassArea, this.pump);
      this.reliefFlow = reliefFlow(this.pump);
      this.upFlow = drawn > 0 ? checkFlow(this.pump) : 0;

      // Along the pipe: past the shutoff valve by the unit and the rupture
      // valve at the cylinder's head. The burst is between them.
      const burst = s.burst ? through(9e-4, this.line) : 0;
      const lineWas = this.line, jackWas = this.jack;
      this.line = max(0, this.line + kappa * (this.upFlow - out - burst - this.lineFlow));
      this.lineRate = (this.line - lineWas) / dt;
      const open = (s.shutoff ? 1 : 0) * (1 - this.ruptured);
      if (open < 0.004) {
        this.lineFlow = 0;
      } else {
        const push = this.line - this.jack + Soak * (this.lineRate - this.jackRate);
        const loss = (128 * nu * 1e-6 * Density * PipeLength) / (PI * (3.068 * Inch) ** 4)
                     + ((Density * abs(this.lineFlow)) / 2) * (6 / (PipeArea * PipeArea) + 1 / (Discharge * RuptureArea * open) ** 2);
        this.lineFlow = (this.lineFlow + (dt * push) / PipeInertia) / (1 + (dt * loss) / PipeInertia);
      }
      // The rupture valve shuts when oil leaves the cylinder faster than the
      // car should ever go, and opens again once pumped against.
      if (s.rupture && -this.lineFlow > RuptureTrip * Area * 100 * Fpm) this.tripped = true;
      if (this.tripped && this.upFlow > 0 && this.jack > 40 * Psi && this.line > this.jack + 5 * Psi) this.tripped = false;
      this.ruptured = clamp(this.ruptured + (!this.tripped ? -dt / 0.3 : this.ruptured < Snapped ? dt / 0.05 : dt / 4), 0, 1);

      const packing = through(6e-7 * s.packing, this.jack), ground = through(1.5e-6 * s.ground, this.jack);
      this.leakFlow = packing + ground;
      const volume = this.cylinderOil;
      this.jack = max(0, this.jack + ((dt * this.stiffness(this.jack)) / volume) * (this.lineFlow - Area * this.v - this.leakFlow));
      this.jackRate = (this.jack - jackWas) / dt;
      this.inTank = max(0, this.inTank + dt * (out + this.bypassFlow + this.reliefFlow - this.pumpFlow));
      // Air goes on to the jack with the oil, and comes back out with it.
      const past = drawn > 0 ? this.upFlow / drawn : 0;
      this.air = clamp(this.air + dt * ((sweep - drawn) * (1 - this.bypass) * max(0.3, past) * (this.starved ? 1 : 0) - this.airy * (out + burst) - this.air / 300), 0, MostAir * (PipeVolume + volume));
      if (this.air < 1e-7) this.air = 0;
      this.inCan += dt * packing;
      this.lost += dt * (ground + burst);

      // The car, on its plunger, its buffers or its stop ring.
      const under = -BottomRunby - this.h, over = this.h - this.rise - TopRunby;
      this.buffer = under > 0 ? max(0, BufferRate * under + (under > BufferStroke ? SolidRate * (under - BufferStroke) - SolidDamping * this.v : -6000 * this.v)) : 0;
      this.ring = over > 0 ? max(0, SolidRate * over + SolidDamping * this.v) : 0;
      const before = this.v;
      let v = this.v + (dt * (this.jack * Area - this.weight + this.buffer - this.ring - GuideViscous * this.v)) / this.mass;
      const grip = (dt * (PackingFriction + GuideFriction)) / this.mass;
      v = abs(v) <= grip ? 0 : v - sign(v) * grip;
      this.v = v;
      this.h += dt * v;
      this.a += ((v - before) / dt - this.a) * min(1, dt / 0.05);

      // Heat from the pump's losses and from oil throttled back to the tank.
      const lossHeat = max(0, this.torque * this.motor - this.pump * this.upFlow) + this.line * out;
      this.temperature += (dt * (lossHeat - TankWarmth * (this.temperature - 22))) / (Density * HeatCapacity * max(0.05, this.inTank));
    }

    // The motor turns the pump by its belts, which hold until they are asked
    // for more than their grip.
    runPump(dt, feed, nu) {
      const { unit } = this, slip = 1 - this.motor / Synchronous, share = feed === 'delta' ? 1 : feed === 'star' ? 1 / 3 : 0;
      this.torque = share * unit.torque * motorTorque(slip);
      this.current = share * unit.current * motorCurrent(slip);
      this.power = share ? this.torque * this.motor : 0;
      // The load at the motor's shaft: the oil's, and dragging the screws
      // through it.
      const load = Belting * ((unit.pump * this.pump) / (2 * PI) / 0.86 + unit.drag * nu * tanh(this.shaft)) + (this.shaft > 0 ? 1.4 : 0);
      const pumpInertia = unit.pumpInertia * Belting * Belting, grip = this.settings.belts ? unit.loose : unit.grip;
      const together = (this.torque - load - 0.9 * tanh(this.motor)) / (unit.motorInertia + pumpInertia);
      const carried = load + pumpInertia * together;
      const apart = this.motor * Belting - this.shaft;
      if (!this.slipping && abs(carried) <= grip) {
        this.motor = max(0, this.motor + dt * together);
        this.shaft = this.motor * Belting;
      } else {
        // Slipping, until the pump catches up.
        const way = apart > 1e-9 ? 1 : apart < -1e-9 ? -1 : sign(carried), drag = 0.8 * grip * way;
        this.motor = max(0, this.motor + (dt * (this.torque - drag - 0.9 * tanh(this.motor))) / unit.motorInertia);
        this.shaft = max(0, this.shaft + (dt * Belting * (drag - load)) / pumpInertia);
        const now = this.motor * Belting - this.shaft;
        this.slipping = now * way > 0;
        if (!this.slipping) this.shaft = this.motor * Belting;
      }
      if (!share && this.motor < 0.5) this.motor = this.shaft = 0;
      this.motorTurn += dt * this.motor;
      this.pumpTurn += dt * this.shaft;
      // The motor's overload relay, heated by its current.
      const ratio = this.current / unit.current;
      this.heat = max(0, this.heat + (dt * (ratio * ratio - this.heat)) / 90);
    }

    // The UC4's two pistons, each moved by the oil its solenoids let into and
    // out of the chamber behind it, through its adjusters.
    runValve(dt, U, US, D, DL) {
      const t = this.turns, rate = (turns, at, whole) => (whole * max(0.06, turns)) / at;
      // The bypass stands open until the pump has pressure to close it. With
      // both up solenoids in, it closes at the rate the acceleration
      // adjuster lets it.
      const up = this.pilot(this.pump), slowing = (this.unit.compensated ? this.pilot(200 * Psi) : up) * rate(t.UT, 3, this.unit.opening);
      if (this.shaft < 20) {
        this.bypass = min(1, this.bypass + dt * 1.5);
      } else if (US && U) {
        this.bypass = max(0, this.bypass - dt * up * rate(t.UA, 3, 0.23));
      } else if (US) {
        // Leveling: open again, at the transition adjuster's rate, until as
        // much is let by as leaves the leveling speed. A heavier car levels a
        // little slower.
        const want = max(0.5, 3.6 + 2.1 * t.UL) * Fpm * Area * clamp(1.12 - 0.12 * (this.line / (190 * Psi)), 0.7, 1.2);
        const off = (this.upFlow - want) / (100 * Fpm * Area);
        // Nothing runs to the jack until the bypass has closed enough, so it
        // closes on that at the accelerating rate.
        const least = up * rate(t.UA, 3, 0.23);
        this.bypass = clamp(this.bypass + dt * clamp(6 * off, -least, slowing), 0, 1);
      } else {
        // Stopping. From full speed the transition's passage is open too.
        this.bypass = min(1, this.bypass + dt * (up * rate(t.US, 2, 0.37) + (this.upFlow > 25 * Fpm * Area ? slowing : 0)));
      }

      // The down valve opens as far as its adjuster's stop with both in, and
      // no farther than the leveling adjuster's with one.
      const press = this.pilot(this.line), full = max(0, t.D) / 4, slow = max(0, 0.032 + 0.0245 * t.DL);
      if (D && DL) this.down = this.down < full ? min(full, this.down + dt * press * rate(t.DA, 3, 0.4)) : max(full, this.down - dt);
      else if (DL) this.down = this.down > slow ? max(slow, this.down - dt * press * rate(t.DT, 3, 0.55)) : min(slow, this.down + dt * press * rate(t.DA, 3, 0.4));
      else this.down = max(0, this.down - dt * press * (rate(t.DS, 2, 0.36) + (this.down > 2 * slow ? rate(t.DT, 3, 0.55) : 0)));
    }
  }

  return Object.assign(Hydraulics, {
    Pitch, Stops, heights, Area, PlungerDiameter, Bolster, Head, TopRunby, BottomRunby, BufferStroke, Capacity, CarMass,
    Units, Belting, TankOil, TankArea, PumpInlet, viscosityAt, Inch, Foot, Pound, Psi, Gallon, Gpm, Fpm,
  });
})();
