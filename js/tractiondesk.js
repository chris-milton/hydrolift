'use strict';

// The traction elevator's side of the page.
class TractionDesk extends Desk {
  static key = 'traction';
  key = 'traction';
  capacity = Traction.Capacity;
  pages = [['run', 'Run'], ['machine', 'Machine'], ['faults', 'Faults'], ['relays', 'Relays'], ['doors', 'Doors']];
  modes = [['auto', 'Automatic'], ['independent', 'Independent service'], ['inspection', 'Inspection, from the car’s top'], ['access1', 'Hoistway access, first floor'], ['access4', 'Hoistway access, fourth floor']];
  hint = 'Drag to turn it · scroll to zoom in on a part · 1 to 4 send the car · F1 for the keys';

  constructor(kind) { super(new TractionLift(kind)); }
  build(kind) { return new TractionBuilding(kind); }

  get lamps() {
    const c = () => this.c;
    return [
      ['Safety', 'Safety string: stop switches, final limits, governor, safeties and overload', 'green', () => c().SAF],
      ['Locks', 'Hoistway door interlocks, all four landings', 'green', () => c().IL],
      ['Gate', 'Car gate switch', 'green', () => c().CG],
      ['Zone', 'Door zone', 'blue', () => c().DZ],
      ['Set', 'The motor-generator set, up to speed', 'amber', () => c().GR],
      ['Brake', 'The brake, lifted', 'amber', () => this.lift.works.brakeLifted],
      ['▲', 'The up contactor', 'amber', () => c().U],
      ['▼', 'The down contactor', 'amber', () => c().D],
    ];
  }

  get readings() {
    const { lift } = this, { number, off } = Desk, T = Traction, { Inch, Pound, Fpm, Foot } = T, y = lift.works, trip = () => this.trip, rpm = (v) => `${number((Math.abs(v) * 60) / (2 * Math.PI))} rpm`;
    const floorRun = () => trip() && trip().reached && !trip().short && !trip().hand;
    return {
      ride: this.rideReadings((1.15 * T.RatedSpeed) / Fpm),
      trip: [
        ['Run', () => (trip() ? `${trip().way > 0 ? 'Up' : 'Down'} ${number(trip().gone / T.Pitch, trip().reached ? 0 : 1)} ${trip().gone / T.Pitch > 1.05 || trip().gone / T.Pitch < 0.95 ? 'floors' : 'floor'}, ${number(trip().load / Pound)} lb, ${number(trip().time, 1)} s` : '—')],
        ['Full speed', () => (trip() ? `${number(trip().top / Fpm)} fpm` : '—'), () => trip()?.top > 1.1 * T.RatedSpeed],
        ['Hardest starting, slowing', () => (trip() ? `${number(trip().gain / Foot, 1)}, ${number(trip().loss / Foot, 1)} ft/s²` : '—'), () => trip() && Math.max(trip().gain, trip().loss) > 7 * Foot],
        ['Slowdown', () => (floorRun() && trip().slowAt ? `${number(trip().slowAt / Inch)} in. out` : '—')],
        ['Into leveling at', () => (floorRun() && trip().levelAt !== null ? `${number(trip().levelAt / Fpm)} fpm` : '—'), () => floorRun() && trip().levelAt > 75 * Fpm],
        ['Slid on the brake', () => (trip() ? (trip().slid < 0.3 * Foot ? `${number(trip().slid / Inch, 2)} in.` : Desk.feet(trip().slid)) : '—')],
        ['Stopped', () => (trip()?.reached ? off(trip().stop) : trip() ? 'between floors' : '—'), () => trip() && (!trip().reached || Math.abs(trip().stop) > 0.5 * Inch)],
        ['Most current', () => (trip() ? `${number(trip().peak)} A` : '—'), () => trip()?.peak > 2.6 * T.RatedCurrent],
        ['Ropes slipped', () => (trip() ? (trip().slipped < 0.002 ? 'no' : Desk.feet(trip().slipped)) : '—'), () => trip()?.slipped > 0.01],
      ],
      drive: [
        ['The set', () => `${rpm(y.set)}, ${number(y.setAmps)} A`],
        ['Exciter', () => `${number(y.exciter)} V`],
        ['Generator’s field', () => (lift.field ? `set for ${number(Math.abs(lift.field) / Fpm)} fpm ${lift.field > 0 ? 'up' : 'down'}` : lift.contacts.U || lift.contacts.D ? 'on' : y.set > 20 ? 'killed by the suicide circuit' : 'off')],
        ['Loop', () => `${number(y.loopVolts)} V, ${number(y.current)} A`, () => Math.abs(y.current) > 2.6 * T.RatedCurrent],
        ['Hoist motor', () => `${rpm(y.worm)}, field ${number(100 * y.field)}%`],
        ['Overload', () => `${number(Math.min(999, (100 * y.heat) / 1.6))}%`, () => y.heat > 1.1],
        ['Brake', () => `${y.shoes === 0 ? 'set' : y.shoes === 1 ? 'lifted' : 'moving'}, would hold ${number(100 * y.brakeHolds)}% load`, () => y.brakeHolds < 1.25],
      ],
      ropes: [
        ['Pull on the car’s side', () => (y.settings.ropes ? 'parted' : `${number(y.carPull / T.Gravity / Pound)} lb`), () => y.settings.ropes],
        ['Counterweight’s side', () => (y.settings.ropes ? 'parted' : `${number(y.counterPull / T.Gravity / Pound)} lb`), () => y.settings.ropes],
        ['One to the other', () => (y.settings.ropes || !Number.isFinite(y.pullRatio) ? '—' : `${number(y.pullRatio, 2)}, of the ${number(y.traction, 2)} the grooves hold`), () => y.sliding],
        ['Stretched by the car', () => (y.settings.ropes ? '—' : `${number(y.carStretch / Inch, 2)} in.`), () => !y.settings.ropes && y.settings.wear > 0.5],
        ['Ropes', () => (y.settings.ropes ? 'parted' : y.sliding ? 'slipping' : y.slipped < 0.002 ? 'have not slipped' : `slipped ${Desk.feet(y.slipped)} so far`), () => y.sliding],
        ['Governor', () => (y.jaws ? 'jaws on its rope' : y.governorOpen ? 'its switch is open' : `turning at ${number(Math.abs(y.v) / Fpm)} fpm`), () => y.governorOpen],
        ['Safeties', () => (y.wedges ? 'set on the rails' : y.lever ? 'being drawn up' : 'clear of the rails'), () => y.wedges > 0],
      ],
      doors: this.doorReadings(),
    };
  }

  get sliders() {
    const { amount } = Desk;
    return { load: [this.loadSlider()], fault: [['wear', 'Ropes worn and stretchy', 0, 1, '', amount, ...this.slides('wear')], ['grooves', 'Sheave’s grooves worn', 0, 1, '', amount, ...this.slides('grooves')], ['lining', 'Oil on the brake’s linings', 0, 1, '', amount, ...this.slides('lining')]] };
  }

  get switches() {
    return {
      safety: this.stopSwitches(),
      fault: [
        ['Hoist ropes part', 'X', ...this.failing('ropes')], ['Brake sticks open', '', ...this.failing('brakeStuck')], ['Brake’s coil open', '', ...this.failing('brakeCoil')], ['Hoist motor’s field open', '', ...this.failing('motorField')],
        ['Generator’s field open', '', ...this.failing('generatorField')], ['Suicide circuit open', '', ...this.failing('suicide')], ['Stepper’s pawl worn', '', ...this.failing('pawl')],
      ],
      doors: this.doorSwitches(),
    };
  }

  static What = {
    full: 'the generator’s field with every accelerating relay in. The slowdown vanes and terminal switches are moved to suit', level: 'the generator’s field from 9 in. out to 3', land: 'the generator’s field for the last 3 in.', accel: 'how long each dashpot holds its relay back', slow: 'how far before each landing the notching vane ends and the slowdown starts',
    series: 'makes up for what a load takes off the speed: too strong and a heavy car runs away with it', spring: 'how hard the brake holds, and how suddenly', soft: 'how slowly the magnet lets the shoes down',
  };
  get adjusters() {
    const { lift } = this, { number } = Desk;
    return Object.entries(Traction.Adjusters).map(([name, a]) => {
      const k = a.unit === '%' ? 100 : 1, decimals = a.unit === 's' ? 2 : 0;
      return {
        where: `${['spring', 'soft'].includes(name) ? 'brake' : 'speed'}-adjusters`, id: name, name: a.name, title: `${a.name}: ${TractionDesk.What[name]}`, least: a.least, most: a.most, step: a.step || (a.most - a.least) / 28, fine: a.fine || (a.most - a.least) / 140, ends: a.ends,
        // The vanes' in inches from the landing, which go by the speed too.
        shown: name === 'slow' ? (v) => `${number((v * lift.works.slowing) / Traction.Inch)} in.` : (v) => `${number(k * v, decimals)}${a.unit === '%' ? '%' : ` ${a.unit}`}`, get: () => lift.works.adjusted[name], set: (v) => lift.adjust(name, v), factory: a.set,
      };
    });
  }

  places = [
    ['whole', 'Whole', '0'], ['car', 'Car', '5'], ['doors', 'Operator', '6'], ['top', 'Car top', '7'], ['switches', 'Switches', 'N'], ['landing', 'Landing', '8'], ['pit', 'Pit', '9'], ['safeties', 'Safeties', 'J'],
    ['machine', 'Machine', 'W'], ['brake', 'Brake', 'Y'], ['governor', 'Governor', 'Q'], ['stepper', 'Stepper', ';'], ['set', 'MG set', 'M'], ['controller', 'Controller', 'G'],
  ];
  shortcuts = [
    ['1 to 4', 'Car calls'], ['Shift+1 Shift+2 Shift+3', 'Hall calls up, from the first, second and third floors'], ['Shift+W Shift+E Shift+R', 'Hall calls down, from the second, third and fourth: the keys under 2, 3 and 4'], ...Desk.Running,
    [', .', 'Hold: wind the car down or up on the machine’s handwheel, the brake let off'], ['/', 'Hold: let the brake off by hand'], ['X', 'Part the hoist ropes, or mend them'], ...Desk.Viewing,
    ['0', 'The whole elevator (or double-click)'], ['5 to 9', 'Look at the car, its door operator, its top, the landing, the pit'], ['J, N', 'Look at the car’s safeties, the hoistway switches'], ['W, Y', 'Look at the machine, its brake'], ['Q, ;', 'Look at the governor, the stepper'],
    ['M, G', 'Look at the motor-generator set, the controller'],
  ];
  get keys() {
    const { lift } = this;
    return { ...this.commonKeys(), ...Object.fromEntries([1, 2, 3, 4].map((k) => [k, () => lift.press(`car${k}`)])), x: () => lift.configure({ ropes: !this.worn.ropes }) };
  }
  shifted = { Digit1: 'hall1U', Digit2: 'hall2U', Digit3: 'hall3U', Digit4: 'hall4D', KeyW: 'hall2D', KeyE: 'hall3D', KeyR: 'hall4D' };
  get held() { return { ...this.commonHeld(), ',': () => 'windDown', '.': () => 'windUp', '/': () => 'lever' }; }

  get notes() {
    const { Inch, Fpm, Foot } = Traction, { lift } = this, y = lift.works;
    return {
      mode: () => ({
        auto: 'Calls are answered in the order the car comes to them, those up while it goes up and those down on its way back.',
        independent: 'Only car calls are answered. The doors stay open; hold Close until they are shut.',
        inspection: 'The car goes only while Up or Down is held at its top, with every door shut, and slowly.',
        access1: 'Pry the first floor’s door open, or bring the car there with its doors open, and hold Up: the car moves with the doors open until its apron clears the opening.',
        access4: 'With the fourth floor’s door open, hold Down: the car moves with the doors open until its top is at the floor.',
      })[lift.settings.mode],
      trip: () => {
        const t = this.trip;
        if (!t || t.hand || t.short) return 'Run the car and its ride is measured here, as one would to adjust it.';
        if (!t.reached) return 'It stopped short of a floor.';
        if (t.slipped > 0.01) return 'The ropes slid in the sheave’s grooves: a gentler start or stop would spare them.';
        if (t.levelAt > 75 * Fpm) return 'It was still quick at the leveling vanes: set the slowdown vanes sooner.';
        if (t.loss > 7 * Foot) return 'It slowed hard: set the slowdown vanes sooner, or the brake softer.';
        if (Math.abs(t.stop) > 0.5 * Inch) return 'It stopped off level: a slower landing speed, or the brake set harder, stops it closer.';
        return 'Riders notice little under 4 or 5 ft/s². The usual aim is to stop within ¼ to ½ in. of the floor.';
      },
      hands: () => {
        if (y.settings.ropes && y.wedges) return 'The safeties hold the car on its rails. With no ropes there is nothing to wind it up by: mend them first.';
        if (y.jaws || y.wedges) return 'To free the safeties: reset the governor, wind the car up until they let go of the rails, then reset the switch under the car.';
        if (y.plank) return 'The safeties are off the rails. The switch under the car, that they opened, has to be reset by hand.';
        if (y.governorOpen) return 'The governor’s switch stays open until it is reset.';
        return 'The handwheel turns the worm, and the brake is off only while it is turned. Let the brake off by itself and a car that is not balanced goes where its weight takes it.';
      },
    };
  }
  get buttons() {
    const { lift } = this, y = lift.works;
    return { 'trip-governor': [() => lift.tripGovernor(), () => !y.jaws], 'reset-governor': [() => lift.resetGovernor(), () => y.governorOpen || y.jaws], 'reset-plank': [() => lift.resetPlank(), () => y.plank] };
  }

  ask(asked, pairs) {
    const { lift } = this;
    for (const [k, v] of pairs('set')) if (k in TractionLift.settings()) lift.set(k, v);
    for (const [k, v] of pairs('with')) if (k in Traction.defaults()) lift.configure({ [k]: v });
    for (const [k, v] of pairs('adjust')) if (k in Traction.Adjusters) lift.adjust(k, v);
    if (asked.has('trip')) lift.tripGovernor();
  }
}
