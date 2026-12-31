'use strict';

// The machinery of the elevator with no machine room: a flat gearless machine at the top
// of the hoistway, whose motor's magnets are on the sheave itself, with two brakes on
// its rim. The ropes are thin, that the sheave can be small, and go down and under the
// car, or under the counterweight's sheave, and up again to where they are made fast. So
// each is held by twice as many, and goes half as fast as they do.
//
// How far and how fast the ropes go is told here as it is at the car. For that the sheave
// is as good as half as big.
const Gearless = (() => {
  const T = Traction, { Inch, Pound, Fpm } = T, { abs, PI } = Math, D = Inverter;
  const Rated = 200 * Fpm;
  // The sheave is 12.6 in. across the ropes, 40 times their thickness, and they go half
  // round it, in V grooves of 45 degrees.
  const Sheave = 6.3 * Inch, Wrap = PI, Grip = 0.28, WornGrip = 0.0615;
  // Six of 8 mm with a steel core, each up and down: 0.16 lb a foot.
  const Ropes = 6, RopeDiameter = 0.008, Parts = 2 * Ropes;
  const RopeWeight = (Parts * 0.16 * Pound) / T.Foot, RopeStiffness = Parts * 29e-6 * 75e9;
  // How soon there is a current in the motor's windings once they are shorted.
  const ShortLag = 0.012;

  class Gearless extends DriveTraction {
    static Adjusters = { ...T.Adjusters, full: { ...T.Adjusters.full, set: 200, most: 200 } };
    // The governor for a 200 fpm car trips by 280, and its switch opens by 90% of that,
    // and going up by 250. Two brakes, each of which would hold the car by itself.
    static Make = {
      ...T.Make, ratio: 1, efficiency: 0.97, drag: 6, inertia: 1.6, sheave: Sheave / 2, wrap: Wrap, grip: Grip, wornGrip: WornGrip,
      ropeWeight: RopeWeight, ropeStiffness: RopeStiffness, hitch: 6e6, carRopes: 4.06, counterRopes: 1.28, stroke: 2.75 * Inch, bufferSpeed: 1.15 * Rated,
      brake: 1000, winding: 0, overload: D.RatedCurrent, soak: 45, rated: Rated, current: D.RatedCurrent, switchDown: 250 * Fpm, switchUp: 250 * Fpm, trip: 280 * Fpm,
    };
    static BrakeVolts = 90;
    static defaults() { return { ...super.defaults(), resistor: false, motorPhase: false, cell: false }; }

    reset() {
      this.drive = this.drive || new Inverter();
      this.lifts = [0, 0];  // how far each of the two brakes is off
      super.reset();
    }
    mend() {
      super.mend();
      this.lifts = this.lifts.map((lift) => (this.shoes < 1 ? 0 : lift));
    }

    // Its motor on the drive, or with its contactor open on itself: that shorts its
    // windings, and turned by the car its own magnets hold it back.
    feed(dt, { supply, phases, encoder, on, loop, speed, gain, limp }) {
      const d = this.drive, s = this.settings, k = D.Constant, back = (k * this.worm) / 3;
      // What it would take to hold the car, by the pull where the ropes are made fast.
      const heavier = this.carPull - T.CounterMass * T.Gravity - RopeWeight * T.Gravity * (this.make.counterRopes - this.w);
      d.step(dt, { supply, phases, on, closed: loop, speed, gain, limp, worm: encoder ? this.worm : 0, amps: this.current, needs: s.cell ? 0 : (heavier * this.make.sheave) / k, resistor: !s.resistor });
      this.volts = loop ? d.volts : 0;
      if (s.motorPhase) this.current *= Math.exp(-dt / 0.003);
      else if (!loop) {
        const across = (this.worm * D.Poles * D.Inductance) / 2, short = (-back * D.Resistance) / (D.Resistance ** 2 + across ** 2);
        this.current += (dt / ShortLag) * (short - this.current);
        if (!this.worm && abs(this.current) < 1e-3) this.current = 0;
      } else if (d.gating) this.current = (this.current + (dt / D.Inductance) * (d.out - back)) / (1 + (dt / D.Inductance) * D.Resistance);
      else this.current *= Math.exp(-dt / 0.005);
      this.field = 1;
      // What it draws from the building, or none while the car drives it.
      this.setAmps = (supply ? 0.4 : 0) + Math.max(0, (3 * d.out * this.current) / (0.95 * Math.sqrt(3) * D.Line));
    }
    get motorConstant() { return D.Constant; }

    // The two brakes: disks held by springs, each with a coil and an arm of its own.
    moveBrake(dt, { brake, release }) {
      const s = this.settings, a = this.adjusted, fed = brake && !s.brakeCoil ? this.brakeSupply(brake) : 0;
      this.brakeCurrent += (dt / (fed > this.brakeCurrent ? 0.045 : 0.025 + 0.3 * a.soft * a.soft + 0.05 * a.soft)) * (fed - this.brakeCurrent);
      const springs = Math.sqrt(a.spring);
      this.lifts = this.lifts.map((lift, k) => Math.min(1, Math.max(0, lift + (this.brakeCurrent > (lift > 0.5 ? 0.3 : 0.62) * springs || release || (s.brakeStuck && !k) ? dt : -dt) / 0.05)));
      this.shoes = (this.lifts[0] + this.lifts[1]) / 2;
      return this.lifts.reduce((sum, lift) => sum + Math.max(0, 1 - lift / 0.25) / 2, 0);
    }
    // Whether either is off, for the switches on their arms.
    get brakeOff() { return Math.max(...this.lifts) > 0.7; }
  }
  return Object.assign(Gearless, { Rated, Sheave, Ropes, RopeDiameter, Grip });
})();
