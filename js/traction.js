'use strict';

// The traction machinery: a motor-generator set, the DC hoist motor its
// generator feeds, a worm-geared machine with its brake, and over its sheave
// the ropes, with the car on one end of them and the counterweight on the
// other. Then what stands by for when all that fails: the governor, the car's
// safeties and the buffers. In SI units, a thousandth of a second at a time.
//
// Nothing here is told how fast to go. The generator's field is given a step,
// its voltage follows, the motor turns until its own voltage comes near that,
// and the ropes go along for as long as the sheave's grooves can hold them.
const Traction = (() => {
  const { PI, sqrt, abs, sign, min, max, exp } = Math;
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const Gravity = 9.80665, Inch = 0.0254, Foot = 0.3048, Pound = 0.45359237, Fpm = Foot / 60;

  // ---- The building, the car and the counterweight. ----

  const Pitch = 12 * Foot;
  // How many landings it may have, and has to begin with.
  const Stops = { least: 4, most: 8, set: 4 };
  const heights = (stops) => Array.from({ length: stops }, (_, k) => k * Pitch);
  const RatedSpeed = 300 * Fpm;  // the most it is meant for
  const Capacity = 2500 * Pound, CarMass = 3800 * Pound, Balance = 0.45;
  const CounterMass = CarMass + Balance * Capacity;
  const GuideFriction = 160, GuideViscous = 45;
  // The car's frame reaches this far under its floor, and the buffers stand
  // so far under that, and under the counterweight at the other end.
  const Bolster = 0.45, Runby = 6 * Inch;
  // An oil buffer's stroke for 300 fpm: from 115% of that to rest at no more
  // than gravity.
  const BufferStroke = 6.25 * Inch, BufferSpeed = 1.15 * RatedSpeed, BufferMass = 2300, BufferReturn = 0.12;
  const SolidRate = 2e7, SolidDamping = 1.2e5;
  // How far the car may rise past the top landing before it meets the slab.
  const Overhead = 1.15;

  // ---- The ropes. ----

  // Five of 1/2 in., 8 x 19 with a fiber core: 0.36 lb a foot each, and
  // stretchy as such ropes are.
  const Ropes = 5, RopeDiameter = 0.5 * Inch, RopeWeight = (Ropes * 0.36 * Pound) / Foot;
  const RopeStiffness = Ropes * 56e-6 * 60e9, HitchSprings = 4.5e6, RopeDamping = 0.004;
  // Worn right out, with broken wires and their cores gone, they stretch this
  // many times as far.
  const WornStretch = 10;
  // From the sheave to the car's hitch at the top landing, and to the
  // counterweight's when it is up there.
  const CarRopes = 2.37, CounterRopes = 3.6;

  // ---- The machine. ----

  const SheaveRadius = 15 * Inch, Ratio = 24.5;  // 49 teeth to a worm of two threads
  const GearEfficiency = 0.72, GearDrag = 4;
  // How far round the sheave the ropes go, with the deflector bringing them
  // out over the counterweight, and how the undercut grooves grip.
  const Wrap = (135 * PI) / 180, Grip = 0.236, WornGrip = 0.082, Sliding = 0.85;
  const MachineInertia = 1.05;

  // The brake: two shoes on a drum on the worm's shaft, set by springs and
  // lifted by a coil on the exciter.
  const BrakeTorque = 125, BrakeHold = 1.15, OiledLining = 0.18;
  // Two people on the handwheel.
  const HandTorque = 175, WindingSpeed = 4, HandGrip = 250;

  // ---- The hoist motor and the generator. ----

  // 25 hp at 1,150 rpm on 240 volts and 90 amperes. Volts a radian a second,
  // and newton-meters an ampere, with its field at running strength.
  const MotorConstant = 1.8, LoopResistance = 0.25, LoopInductance = 0.004, RatedCurrent = 90;
  const DynamicBraking = 2.8;  // the resistor across the motor with the loop open
  const FieldLag = 0.35, StandingField = 0.5, FieldProved = 0.85;
  // With no field the motor has only what its iron remembers.
  const MotorResidual = 0.06;
  const GeneratorResidual = 0.03 * 240;
  const SeriesLag = 0.15;
  const volts = (speed) => (speed / SheaveRadius) * Ratio * MotorConstant;
  const RatedVolts = 206;  // of its own, at its rated speed

  // The set's own motor, 30 hp at 1,750 rpm on the building's supply.
  const Synchronous = (1800 * 2 * PI) / 60, SetSpeed = 187, SetInertia = 1.3, SetCurrent = 40;
  const cage = (slip, breakdown, at) => (abs(slip) < 1e-9 ? 0 : (2 * breakdown) / (slip / at + at / slip));
  const setTorque = (slip) => cage(slip, 250, 0.11) + cage(slip, 160, 0.8);
  const setCurrent = (slip) => SetCurrent * sqrt(0.33 * 0.33 + ((6.1 * slip) / sqrt(slip * slip + 0.0256)) ** 2);
  const ExciterVolts = 125;

  // ---- The governor and the safeties. ----

  // California's table for a 300 fpm car: the governor's switch opens at 355
  // fpm down and its jaws drop at 395. Up, the switch opens by 395.
  const SwitchSpeed = 355 * Fpm, SwitchUp = 385 * Fpm, TripSpeed = 395 * Fpm;
  const GovernorRadius = 7 * Inch;
  // The car runs down so far on a held governor rope before its wedges meet
  // the rails, and so much more before they are home. They then hold with a
  // force of their own, however heavy the car.
  const LeverTravel = 0.05, WedgeTravel = 0.06, SafetyForce = 43e3, PullThrough = 1500;
  const ReleaseLift = 0.09;

  // ---- What is set on it. ----

  // How far out from a landing it slows down, as so long at its full speed.
  // The terminal switches are moved to suit that, and the selector's brushes or
  // the vanes that slow the car, whichever it has.
  const SlowdownTime = 1.3;
  // The adjusters: where they start, how far they go, and what is said of
  // either end. The slowdown's is a share of what it should be.
  const Adjusters = {
    full: { set: 200, least: 100, most: 300, step: 10, fine: 5, name: 'Full speed', unit: 'fpm', ends: ['slower', 'faster'] },
    level: { set: 26, least: 12, most: 50, name: 'Leveling speed', unit: 'fpm', ends: ['slower', 'faster'] },
    land: { set: 11, least: 4, most: 25, name: 'Landing speed', unit: 'fpm', ends: ['slower', 'faster'] },
    accel: { set: 0.45, least: 0.15, most: 1.2, name: 'Accelerating dashpots', unit: 's', ends: ['quicker', 'gentler'] },
    slow: { set: 1, least: 0.7, most: 1.4, step: 0.05, fine: 0.01, name: 'Slowdown', ends: ['later', 'sooner'] },
    series: { set: 0.92, least: 0, most: 1.3, name: 'Series field', unit: '%', ends: ['weaker', 'stronger'] },
    spring: { set: 1, least: 0.3, most: 1.6, name: 'Brake springs', unit: '%', ends: ['looser', 'tighter'] },
    soft: { set: 0.3, least: 0, most: 1, name: 'Brake setting', unit: '%', ends: ['harder', 'softer'] },
    // When the motor is given its power, counted from the brake's lifting. Until
    // then only the load moves the car.
    wait: { set: 0, least: -0.5, most: 0.5, step: 0.05, fine: 0.01, name: 'Power after the brake', unit: 's', ends: ['less drift', 'more drift'] },
  };

  // Moved along by a push, against a friction that differs by which way it is
  // going, and stopped by it.
  const slide = (v, push, mass, dt, up, down) => {
    const free = v + (dt * push) / mass;
    return free > 0 ? max(0, free - (dt * up) / mass) : min(0, free + (dt * down) / mass);
  };

  class Traction {
    static Adjusters = Adjusters;
    // What one kind of machine has otherwise than another: how it is geared and
    // braked, how fast its handwheel is wound, what warms its overload relay and how
    // long that takes, the speed it is made for, and those its governor goes by. Then
    // its sheave, how far round it the ropes go and how it grips them, new and worn, the
    // ropes themselves, all of them together, and the buffers in the pit.
    static Make = {
      sheave: SheaveRadius, wrap: Wrap, grip: Grip, wornGrip: WornGrip, drag: GearDrag,
      ropeWeight: RopeWeight, ropeStiffness: RopeStiffness, hitch: HitchSprings, carRopes: CarRopes, counterRopes: CounterRopes,
      stroke: BufferStroke, bufferSpeed: BufferSpeed,
      ratio: Ratio, efficiency: GearEfficiency, inertia: MachineInertia, brake: BrakeTorque, winding: WindingSpeed, overload: RatedCurrent, soak: 45,
      rated: RatedSpeed, current: RatedCurrent, switchDown: SwitchSpeed, switchUp: SwitchUp, trip: TripSpeed,
    };
    static defaults() {
      return {
        load: 0,
        // Worn or oily, each 0 for not at all to 1.
        grooves: 0, lining: 0, wear: 0,  // the ropes', which makes them stretchy
        ropes: false,       // parted
        brakeStuck: false,  // its shoes stay off the drum
        brakeCoil: false,   // its coil is open
        motorField: false, generatorField: false, suicide: false,  // circuits open
        // What can be wrong with the selector, by which it is: the pie plate's ring's
        // magnet open, the ring hung up, a finger that makes no contact; the strip
        // carriage's tape parted, or jumped on its wheel, or a tap off its resistor;
        // and the screw drive's motor open, or its notching switch sticking.
        magnet: false, stuck: false, finger: false,
        tape: false, jumped: false, tap: false,
        screw: false, sticks: false,
      };
    }
    static adjustment() { return Object.fromEntries(Object.entries(this.Adjusters).map(([k, a]) => [k, a.set])); }

    // For so many landings.
    constructor(stops = Stops.set) {
      this.floors = heights(stops);
      this.top = this.floors[stops - 1];
      this.make = this.constructor.Make;
      this.carRopes = this.top + this.make.carRopes;  // with the car at the bottom
      this.settings = this.constructor.defaults();
      this.adjusted = this.constructor.adjustment();
      this.reset();
    }

    // At rest, level at the bottom landing, with the set stopped.
    reset() {
      this.time = 0;
      this.load = this.settings.load;
      this.place();
      this.hang(0);
      this.v = this.a = this.counterV = 0;
      this.ropeV = 0;
      this.slipped = 0;  // how far the ropes have slid in the grooves
      this.sliding = false;
      // The worm's shaft, in radians a second, up positive, and how far each
      // thing has turned, for the drawing.
      this.worm = 0;
      this.wormTurn = this.sheaveTurn = this.setTurn = this.governorTurn = 0;
      this.set = 0;
      this.exciter = 0;
      this.shunt = this.residual = this.series = 0;
      this.generator = 0;
      this.field = 0;
      this.current = 0;
      this.setAmps = 0;
      this.heat = 0;
      this.brakeCurrent = 0;
      this.shoes = 0;  // how far off the drum: 0 set, 1 lifted
      this.governorOpen = this.jaws = this.plank = false;
      this.jawsAt = 0;
      this.lever = this.wedges = 0;
      this.setAt = 0;
      this.carBuffer = this.counterBuffer = 0;  // how far each is pressed in
      this.peakCurrent = 0;
    }

    // The car hung at a height with the ropes stretched as its weight has
    // them, and the counterweight where that puts it.
    hang(h) {
      this.h = h;
      this.rope = h + (this.carWeight / this.carRate(h) - this.emptyStretch);
      this.w = -this.rope;
      this.carPull = this.carHeld = this.carWeight;
      this.counterPull = this.counterHeld = CounterMass * Gravity;
    }

    // Whatever has failed mended, where the car stands.
    mend() {
      const { load, ropes } = this.settings;
      this.configure({ ...this.constructor.defaults(), load, ropes });
      this.settings.ropes = false;
      this.heat = 0;
      this.governorOpen = this.jaws = this.plank = false;
      this.lever = this.wedges = 0;
      this.residual = 0;
      // A car that has fallen, or run past the last landing, is put back.
      if (ropes || this.pastEnd) {
        this.hang(clamp(this.h, 0, this.top));
        this.v = this.a = this.counterV = this.ropeV = this.worm = 0;
        this.shunt = this.series = this.generator = this.current = 0;  // or it might be driven off again
        this.carBuffer = this.counterBuffer = 0;
      }
    }

    configure(settings) {
      const { ropes: parted, wear } = this.settings, pulls = [this.carStretch * this.carRate(this.h), this.weightStretch * this.counterRate(this.w)];
      this.settings = { ...this.settings, ...settings };
      if (parted && !this.settings.ropes) this.hang(this.h);
      else if (this.settings.wear !== wear) this.rehang(pulls);
    }
    // Ropes that stretch more or less than those before, taken up at their
    // hitches so that each side pulls as it did, with the car where it is.
    rehang([car, counter]) {
      this.rope = this.h - this.emptyStretch + car / this.carRate(this.h);
      const from = this.w;
      for (let k = 0; k < 12; ++k) this.w = -this.rope + this.counterStretch - counter / this.counterRate(this.w);
      if (!Number.isFinite(this.w)) this.w = from;
    }
    resetGovernor() { this.governorOpen = this.jaws = false; }
    resetPlank() { this.plank = false; }

    get pastEnd() { return this.h < -5 * Inch || this.h > this.top + 5 * Inch; }
    get carMass() { return CarMass + this.load; }
    get carWeight() { return this.carMass * Gravity; }
    get counterHeight() { return this.w; }  // from where it is with the car at the bottom
    // How stiff each side is, by how much rope there is in it.
    get ropeStiffness() { return this.make.ropeStiffness / (1 + (WornStretch - 1) * this.settings.wear); }
    carRate(h) { return 1 / ((this.carRopes - h) / this.ropeStiffness + 1 / this.make.hitch); }
    counterRate(w) { return 1 / ((this.make.counterRopes - w) / this.ropeStiffness + 1 / this.make.hitch); }
    // How far the car's side is stretched, and the counterweight's.
    get carStretch() { return this.rope - this.h + this.emptyStretch; }
    get weightStretch() { return -this.rope - this.w + this.counterStretch; }
    get emptyStretch() { return (CarMass * Gravity) / this.carRate(0); }
    get counterStretch() { return (CounterMass * Gravity) / this.counterRate(0); }
    // The most one side may pull for what the other does before the ropes
    // slide.
    get traction() { const { grip, wornGrip, wrap } = this.make; return exp((grip + (wornGrip - grip) * this.settings.grooves) * wrap); }
    get pullRatio() { const [a, b] = [this.carPull, this.counterPull].sort((x, y) => x - y); return a > 1 ? b / a : Infinity; }
    // How far out it ought to slow down for its speed, and where its vanes are
    // set for.
    get slowing() { return SlowdownTime * this.placed.full * Fpm; }
    get slowdown() { return this.placed.slow * this.slowing; }
    // The terminal switches moved to suit its adjusters.
    place() { const { full, slow } = this.adjusted; this.placed = { full, slow }; }
    // The fastest it should go, set as it is.
    get fastest() { return max(this.adjusted.full, this.placed.full) * Fpm; }
    get motorConstant() { return MotorConstant * this.field; }
    get torque() { return this.motorConstant * this.current; }
    get setReady() { return this.exciter / ExciterVolts; }
    get fieldProved() { return this.field > FieldProved; }
    get brakeLifted() { return this.shoes > 0.7; }
    get brakeTorque() { return this.make.brake * this.adjusted.spring * (1 + (OiledLining - 1) * this.settings.lining); }
    // What the brake would hold still, as a share of the rated load.
    get brakeHolds() { return Balance + (this.brakeTorque * BrakeHold * this.make.ratio) / (this.make.sheave * Capacity * Gravity * (1 - (1 / this.make.efficiency - 1))); }
    get wormSpeed() { return this.worm; }
    // The generator's voltage at the motor, and what the set gives or takes.
    get loopVolts() { return this.generator - 0.1 * this.current; }

    // One step. The controller gives the set's motor 'off', 'wye' or 'delta';
    // the way and the speed its generator's field is set for, so many meters a
    // second, up positive; whether the loop is closed, the hoist motor's field
    // at full strength, the brake's coil fed, and the generator's field turned
    // on itself to kill what is left of it; and what hands are doing in the
    // machine room: holding the brake off, and winding the worm up or down.
    step(dt, given) {
      const { wind } = given;
      this.time += dt;
      this.feed(dt, given);
      if (abs(this.current) > this.peakCurrent) this.peakCurrent = abs(this.current);
      // The overload relay, warmed by the current.
      const over = this.current / this.make.overload;
      this.heat = max(0, this.heat + (dt * (over * over - this.heat)) / this.make.soak);

      const press = this.moveBrake(dt, given);
      this.pullRopes(dt, this.torque + (wind ? clamp(HandGrip * (wind * this.make.winding - this.worm), -HandTorque, HandTorque) : 0), press);
      this.moveCar(dt);
      this.moveCounterweight(dt);
      this.watchSpeed(dt);
    }

    // The brake's coil, and its shoes: off the drum while it pulls harder than the
    // springs push. Gives back how much of the brake is on.
    moveBrake(dt, { brake, release, wind }) {
      const s = this.settings, a = this.adjusted;
      const fed = brake && !s.brakeCoil ? this.brakeSupply(brake) : 0;
      this.brakeCurrent += (dt / (fed > this.brakeCurrent ? 0.13 : 0.035 + 0.3 * a.soft * a.soft + 0.05 * a.soft)) * (fed - this.brakeCurrent);
      const springs = sqrt(a.spring), pulls = this.brakeCurrent > (this.shoes > 0.5 ? 0.3 : 0.62) * springs;
      this.shoes = clamp(this.shoes + (pulls || release || wind || s.brakeStuck ? dt : -dt) / 0.06, 0, 1);
      return max(0, 1 - this.shoes / 0.25);
    }

    // What feeds the hoist motor: how its field and its current come to be
    // what they are. Here it is the set.
    feed(dt, { set, speed, loop, field, suicide }) {
      const s = this.settings, a = this.adjusted;
      // The set, and the exciter on its shaft, which feeds every field and the
      // brake. It builds up once it is turning.
      const slip = 1 - this.set / Synchronous, share = set === 'delta' ? 1 : set === 'wye' ? 1 / 3 : 0;
      const output = this.generator * this.current;
      const drive = share * setTorque(slip) - (output >= 0 ? output / 0.86 : output * 0.86) / max(20, this.set) - (5 + 2e-4 * this.set * this.set) * min(1, this.set);
      this.set = max(0, this.set + (dt * drive) / SetInertia);
      if (!share && this.set < 0.3) this.set = 0;
      this.setAmps = share * setCurrent(slip);
      this.setTurn += dt * this.set;
      const turning = this.set / SetSpeed;
      this.exciter += (dt / 0.4) * ((turning > 0.55 ? ExciterVolts * min(1.03, turning * turning) : 0) - this.exciter);
      const excited = this.exciter / ExciterVolts;

      // The generator's field, slower the more of it there is to change. At
      // rest its iron remembers a little, whichever way it last went, and with
      // its series field to help, that much can drive the car. So the suicide
      // contacts turn its field against what is left.
      const killing = suicide && !s.suicide;
      const asked = s.generatorField ? 0 : killing ? -2 * this.generator : volts(speed) * excited;
      this.shunt += (dt / (0.14 + 0.46 * min(1, (abs(this.shunt) + abs(asked)) / (0.5 * RatedVolts)))) * (asked - this.shunt);
      if (abs(this.shunt) > 20) this.residual = sign(this.shunt) * GeneratorResidual;
      else if (killing) this.residual -= (dt / 0.25) * this.residual;
      this.series += (dt / SeriesLag) * (a.series * LoopResistance * this.current - this.series);
      const left = max(0, 1 - abs(this.shunt) / 5);
      this.generator = (this.shunt + this.residual * left * excited + this.series) * turning;

      // The hoist motor's field, and the loop. Open, the loop leaves the motor
      // turning into a resistor of its own.
      const strength = s.motorField ? MotorResidual : (field ? 1 : StandingField) * excited;
      this.field += (dt / FieldLag) * (strength - this.field);
      const k = this.motorConstant, back = k * this.worm;
      if (loop) this.current = (this.current + (dt / LoopInductance) * (this.generator - back)) / (1 + (dt / LoopInductance) * LoopResistance);
      else this.current = -back / (DynamicBraking + LoopResistance / 2);
    }
    // The brake's coil is on the exciter.
    brakeSupply() { return this.exciter / ExciterVolts; }

    // The ropes over the sheave, and what they and the motor do to the worm.
    pullRopes(dt, torque, press) {
      const { settings: s, make: { ratio, efficiency, inertia, sheave, drag: turning, ropeWeight, counterRopes } } = this, rim = (this.worm / ratio) * sheave;
      const hang = ropeWeight * Gravity;
      let car = 0, counter = 0, carHung = 0, counterHung = 0;
      if (s.ropes) {
        this.ropeV = rim;
        this.sliding = false;
      } else {
        // Each side as a spring with a little damping, by where the ropes are
        // over the sheave and where its load is.
        const kc = this.carRate(this.h), kw = this.counterRate(this.w), dc = kc * RopeDamping, dw = kw * RopeDamping;
        const xc = this.carStretch, xw = this.weightStretch;
        carHung = xc > 0 ? hang * (this.carRopes - this.h) : 0;
        counterHung = xw > 0 ? hang * (counterRopes - this.w) : 0;
        const pc = xc > 0 ? kc * xc + carHung : 0, pw = xw > 0 ? kw * xw + counterHung : 0;
        const carAt = (p) => (xc > 0 ? max(0, pc + dc * (p - this.v)) : 0), counterAt = (p) => (xw > 0 ? max(0, pw + dw * (-p - this.counterV)) : 0);
        let p = rim;
        car = carAt(p);
        counter = counterAt(p);
        const still = this.traction, moving = exp(Math.log(still) * Sliding);
        const most = this.sliding ? moving : still;
        const way = car > most * counter ? -1 : counter > most * car ? 1 : 0;
        if (way) {
          // Sliding toward the heavier side, at whatever rate leaves it
          // pulling as much harder as the grooves can hold.
          this.sliding = true;
          if (way < 0) p = xc > 0 ? (moving * (pw - dw * this.counterV) * (xw > 0) - pc + dc * this.v) / (dc + moving * dw * (xw > 0)) : rim;
          else p = xw > 0 ? (pw - dw * this.counterV - moving * (pc - dc * this.v) * (xc > 0)) / (dw + moving * dc * (xc > 0)) : rim;
          p = way < 0 ? min(rim, p) : max(rim, p);
          car = carAt(p);
          counter = counterAt(p);
        } else {
          this.sliding = false;
        }
        this.slipped += dt * abs(p - rim);
        this.ropeV = p;
      }
      this.rope += dt * this.ropeV;
      this.carPull = car;
      this.counterPull = counter;
      // What is left of it at the ropes' far ends, after their own weight.
      this.carHeld = max(0, car - carHung);
      this.counterHeld = max(0, counter - counterHung);

      const load = ((car - counter) * sheave) / ratio;
      const drag = turning + abs(load) * (1 / efficiency - 1) + this.brakeTorque * press * (this.worm === 0 ? BrakeHold : 1);
      this.worm = slide(this.worm, torque - load, inertia, dt, drag, drag);
      this.wormTurn += dt * this.worm;
      this.sheaveTurn += (dt * this.worm) / ratio;
    }

    moveCar(dt) {
      const before = this.v, mass = this.carMass, h = this.h;
      // Its buffer, which gives back its stroke slowly once let up.
      const under = -Runby - h;
      const pressed = max(0, under), buffer = this.buffer(pressed, this.v, dt, this.carBuffer);
      this.carBuffer = buffer.at;
      this.carBufferForce = buffer.force;
      const past = h - this.top - Overhead, slab = past > 0 ? SolidRate * past + SolidDamping * max(0, this.v) : 0;
      const guide = GuideFriction + GuideViscous * abs(this.v);
      this.v = slide(this.v, this.carHeld - mass * Gravity + buffer.force - slab, mass, dt, guide, guide + SafetyForce * this.wedges + (this.jaws ? PullThrough : 0));
      this.h += dt * this.v;
      this.a += ((this.v - before) / dt - this.a) * min(1, dt / 0.05);
    }

    // The counterweight on its own rails, over a buffer of its own.
    moveCounterweight(dt) {
      const under = -this.top - Runby - this.w, buffer = this.buffer(max(0, under), this.counterV, dt, this.counterBuffer);
      this.counterBuffer = buffer.at;
      const guide = 90 + 30 * abs(this.counterV);
      this.counterV = slide(this.counterV, this.counterHeld - CounterMass * Gravity + buffer.force, CounterMass, dt, guide, guide);
      this.w += dt * this.counterV;
    }

    // An oil buffer: its plunger forces oil through holes that it covers as it
    // goes, so that it holds back about as hard the whole way down.
    buffer(pressed, v, dt, was) {
      const at = max(pressed, was - dt * BufferReturn, 0);
      if (!pressed || pressed < at - 1e-9) return { at, force: 0 };
      const { stroke, bufferSpeed } = this.make, left = max(0.06, 1 - pressed / stroke), speed = max(0, -v);
      const oil = (BufferMass * 1.85 * Gravity * speed * speed) / (bufferSpeed * bufferSpeed * left);
      const solid = pressed > stroke ? max(0, SolidRate * (pressed - stroke) - SolidDamping * v) : 0;
      return { at, force: min(oil, 4e5) + 900 + 2600 * pressed + solid };
    }

    // The governor turns with its rope, and the rope goes with the car. Too
    // fast, and its switch opens; faster yet, going down, and its jaws take
    // hold of the rope, which then pulls the car's safeties on.
    watchSpeed(dt) {
      if (!this.jaws) this.governorTurn += (dt * this.v) / GovernorRadius;
      const { switchDown, switchUp, trip } = this.make;
      if (this.v < -switchDown || this.v > switchUp) this.governorOpen = true;
      if (this.v < -trip && !this.jaws) this.trip();
      if (this.jaws) {
        if (this.h > this.jawsAt) this.jawsAt = this.h;
        this.lever = clamp((this.jawsAt - this.h) / LeverTravel, 0, 1);
        if (this.lever > 0.4) this.plank = true;
        const home = clamp((this.jawsAt - this.h - LeverTravel) / WedgeTravel, 0, 1);
        if (home > this.wedges) { this.wedges = home; this.setAt = this.h; }
        // Past what the wedges need, the rope pulls through the jaws.
        this.jawsAt = min(this.jawsAt, this.h + LeverTravel + WedgeTravel);
      } else if (!this.wedges) {
        this.lever = max(0, this.lever - dt / 0.2);
      }
      // The wedges hold until the car is raised off them.
      if (this.wedges) {
        this.setAt = min(this.setAt, this.h);
        if (this.h > this.setAt + ReleaseLift) { this.wedges = 0; if (this.jaws) this.jawsAt = this.h; }
      }
    }
    // Its jaws dropped, by the governor or by hand.
    trip() {
      this.governorOpen = this.jaws = true;
      this.jawsAt = this.h;
    }

    get still() { return abs(this.v) < 2e-5 && abs(this.counterV) < 2e-5 && this.worm === 0; }
  }

  return Object.assign(Traction, {
    Gravity, Inch, Foot, Pound, Fpm, Pitch, Stops, heights, RatedSpeed, Capacity, CarMass, CounterMass, Balance, Bolster, Runby, BufferStroke, Overhead, SlowdownTime,
    Ropes, RopeDiameter, CounterRopes, SheaveRadius, Ratio, GearEfficiency, Wrap, MotorConstant, LoopResistance, RatedCurrent, RatedVolts, SetCurrent, SetSpeed,
    cage, ExciterVolts, LoopInductance, DynamicBraking, FieldLag, MotorResidual, SwitchSpeed, SwitchUp, TripSpeed, GovernorRadius, BufferSpeed, LeverTravel, WedgeTravel, volts,
  });
})();
