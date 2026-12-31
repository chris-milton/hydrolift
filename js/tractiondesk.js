'use strict';

// The traction elevator's side of the page.
class TractionDesk extends Desk {
  static key = 'traction';
  key = 'traction';
  capacity = Traction.Capacity;
  pages = [['run', 'Run'], ['machine', 'Machine'], ['faults', 'Faults'], ['relays', 'Relays'], ['doors', 'Doors']];

  // What the relays can keep track of the car with.
  static Options = {
    name: 'Selector', ask: 'selector', of: [
      ['strip', 'Strip carriage', 'A selector in the machine room with a carriage that a tape from the car drives up and down a panel, over a strip of contacts to each floor that slows the car by how far it has to go. The car starts at the first floor'],
      ['pie', 'Pie plate', 'A pie plate selector in the machine room, turned by a tape from the car, with a ring of fingers that comes down to level it. The car starts at the first floor'],
      ['screw', 'Screw drive', 'A screw drive in the controller, run on a floor at a time by its own motor as vanes in the hoistway go by. The car starts at the first floor'],
    ],
  };

  constructor(kind, stops = Traction.Stops.set, selector = 'strip', lift = new TractionLift(kind, stops, selector)) { super(lift); }
  get option() { return this.lift.selector.key; }
  get words() { return ['traction', 'generator', 'wheel', this.control]; }
  build(kind) { return new TractionBuilding(kind, this.lift); }

  get lamps() {
    const c = () => this.c;
    return [
      ['Safety', 'Safety string: stop switches, final limits, governor, safeties and overload', 'green', () => c().SAF],
      ['Locks', 'Hoistway door interlocks, every landing', 'green', () => c().IL],
      ['Gate', 'Car gate switch, or the contact of the car door’s interlock', 'green', () => c().CG],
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
      ride: this.rideReadings((1.15 * y.make.rated) / Fpm),
      trip: [
        ['Run', () => (trip() ? `${trip().way > 0 ? 'Up' : 'Down'} ${number(trip().gone / T.Pitch, trip().reached ? 0 : 1)} ${trip().gone / T.Pitch > 1.05 || trip().gone / T.Pitch < 0.95 ? 'floors' : 'floor'}, ${number(trip().load / Pound)} lb, ${number(trip().time, 1)} s` : '—')],
        ['Full speed', () => (trip() ? `${number(trip().top / Fpm)} fpm` : '—'), () => trip()?.top > 1.1 * y.make.rated],
        ['Hardest starting, slowing', () => (trip() ? `${number(trip().gain / Foot, 1)}, ${number(trip().loss / Foot, 1)} ft/s²` : '—'), () => trip() && Math.max(trip().gain, trip().loss) > 7 * Foot],
        ['Rolled back at the start', () => (trip() ? `${number(trip().back / Inch, 2)} in.` : '—')],
        ['Slowdown', () => (floorRun() && trip().slowAt ? `${number(trip().slowAt / Inch)} in. out` : '—')],
        ['Into leveling at', () => (floorRun() && trip().levelAt !== null ? `${number(trip().levelAt / Fpm)} fpm` : '—'), () => floorRun() && trip().levelAt > 75 * Fpm],
        ['Slid on the brake', () => (trip() ? (trip().slid < 0.3 * Foot ? `${number(trip().slid / Inch, 2)} in.` : Desk.feet(trip().slid)) : '—')],
        ['Stopped', () => (trip()?.reached ? off(trip().stop) : trip() ? 'between floors' : '—'), () => trip() && (!trip().reached || Math.abs(trip().stop) > 0.5 * Inch)],
        ['Most current', () => (trip() ? `${number(trip().peak)} A` : '—'), () => trip()?.peak > 2.6 * y.make.current],
        ['Ropes slipped', () => (trip() ? (trip().slipped < 0.002 ? 'no' : Desk.feet(trip().slipped)) : '—'), () => trip()?.slipped > 0.01],
      ],
      drive: [
        ['Selector', () => lift.selector.state, () => lift.selector.lost],
        ['The set', () => `${rpm(y.set)}, ${number(y.setAmps)} A`],
        ['Exciter', () => `${number(y.exciter)} V`],
        ['Generator’s field', () => (lift.field ? `set for ${number(Math.abs(lift.field) / Fpm)} fpm ${lift.field > 0 ? 'up' : 'down'}` : lift.contacts.U || lift.contacts.D ? 'on' : y.set > 20 ? 'killed by the suicide circuit' : 'off')],
        ['Loop', () => `${number(y.loopVolts)} V, ${number(y.current)} A`, () => Math.abs(y.current) > 2.6 * y.make.current],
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

  // What can be wrong with what feeds the motor, and with each selector.
  get motorFaults() { return [['Hoist motor’s field open', 'motorField'], ['Generator’s field open', 'generatorField'], ['Suicide circuit open', 'suicide']]; }
  get wrongs() {
    return {
      strip: [['Selector’s tape parted', 'tape'], ['Tape jumped on its wheel', 'jumped'], ['Slowdown resistor’s tap open', 'tap']],
      pie: [['Ring’s magnet open', 'magnet'], ['Ring stuck up', 'stuck'], ['Up leveling finger dirty', 'finger']],
      screw: [['Selector’s motor open', 'screw'], ['Notching switch sticks', 'sticks']],
    }[this.lift.selector.key] || [];
  }

  get switches() {
    return {
      safety: this.stopSwitches(),
      fault: [
        ['Hoist ropes part', 'X', ...this.failing('ropes')], ['Brake sticks open', '', ...this.failing('brakeStuck')], ['Brake’s coil open', '', ...this.failing('brakeCoil')],
        ...[...this.motorFaults, ...this.wrongs].map(([label, name]) => [label, '', ...this.failing(name)]),
      ],
      doors: this.doorSwitches(),
    };
  }

  static What = {
    full: 'the generator’s field with every accelerating relay in. The terminal switches are moved to suit between runs, and it goes no faster until they are', level: 'the generator’s field from 9 in. out to 3', land: 'the generator’s field for the last 3 in.', accel: 'how long each dashpot holds its relay back',
    series: 'makes up for what a load takes off the speed: too strong and a heavy car runs away with it', spring: 'how hard the brake holds, and how suddenly', soft: 'how slowly the magnet lets the shoes down', wait: 'how long after the shoes are off the motor has its power. Until then the car drifts the way its load takes it, up with it empty and down with it full. Below nothing, the motor pulls before they are off. Rolling off an end landing cuts it short',
  };
  // Where the slowdown starts is set on the selector, or by the vanes, and what it
  // is there.
  static Slow = {
    strip: { name: 'Slowdown wipers', title: 'how far ahead they are clamped on the carriage, and so where the slowdown starts and how fast the car still is at the leveling vanes. They are moved between runs. The slower its full speed, the nearer the floor it starts, with nothing to move for that' },
    pie: { name: 'Slowdown brushes', title: 'how far ahead of the car the selector’s brushes find the calls, and so where the slowdown starts. They are moved between runs, and for its full speed too' },
    screw: { name: 'Slowdown vanes', title: 'how far before each landing the notching vane ends and the slowdown starts. They are moved between runs, and for its full speed too' },
  };
  get adjusters() {
    const { lift } = this, { number } = Desk, { Inch, Fpm } = Traction, y = lift.works, strips = lift.selector.key === 'strip';
    return Object.entries(y.constructor.Adjusters).map(([name, was]) => {
      const a = { title: this.constructor.What[name], ...was, ...(name === 'slow' ? TractionDesk.Slow[lift.selector.key] : {}) };
      const k = a.unit === '%' ? 100 : 1, decimals = a.unit === 's' || a.unit === 'Ω' ? 2 : 0;
      return {
        where: `${['spring', 'soft', 'wait'].includes(name) ? 'brake' : 'speed'}-adjusters`, id: name, name: a.name, title: `${a.name}: ${a.title}`, least: a.least, most: a.most, step: a.step || (a.most - a.least) / 28, fine: a.fine || (a.most - a.least) / 140, ends: a.ends,
        // The slowdown's in inches from the landing, which go by the speed too.
        shown: name === 'slow' ? (v) => `${number((strips ? StripSelector.starts(y.placed.full * Fpm, v) : v * y.slowing) / Inch)} in.` : (v) => `${number(k * v, decimals)}${a.unit === '%' ? '%' : ` ${a.unit}`}`, get: () => y.adjusted[name], set: (v) => lift.adjust(name, v), factory: lift.factory[name],
      };
    });
  }

  // The places on each selector to look at.
  static Looks = {
    strip: [['selector', 'Selector', ';'], ['carriage', 'Carriage', '\'']],
    pie: [['selector', 'Selector', ';'], ['ring', 'Ring', '\'']],
    screw: [['selector', 'Selector', ';'], ['carriage', 'Carriage', '\'']],
  };
  views = [
    ['whole', 'Whole', '0'], ['car', 'Car', '5'], ['panel', 'Panel', '`'], ['doors', 'Operator', '6'], ['top', 'Car top', '7'], ['switches', 'Switches', 'N'], ['landing', 'Landing', '8'], ['pit', 'Pit', '9'], ['safeties', 'Safeties', 'J'],
    ['machine', 'Machine', 'W'], ['brake', 'Brake', 'Y'], ['governor', 'Governor', 'Q'], ...(TractionDesk.Looks[this.lift.selector.key] || []), ['set', 'MG set', 'M'], ['controller', 'Controller', 'G'],
  ];
  shortcuts = [
    ...this.calling, ...Desk.Running,
    [', .', 'Hold: wind the car down or up on the machine’s handwheel, the brake let off'], ['/', 'Hold: let the brake off by hand'], ['X', 'Part the hoist ropes, or mend them'], ...Desk.Viewing,
    ['0', 'The whole elevator (or double-click)'], this.looking, ['`', 'Look at the car’s operating panel'], ['J, N', 'Look at the car’s safeties, the hoistway switches'], ['W, Y', 'Look at the machine, its brake'], ['Q, ;', 'Look at the governor, the selector'], ...(TractionDesk.Looks[this.lift.selector.key] || []).slice(1).map(([, name, key]) => [key, `Look at the selector’s ${name.toLowerCase()}, close to`]),
    ['M, G', 'Look at the motor-generator set, the controller'],
  ];
  get keys() {
    const { lift } = this;
    return { ...this.commonKeys(), x: () => lift.configure({ ropes: !this.worn.ropes }) };
  }
  get held() { return { ...this.commonHeld(), ',': () => 'windDown', '.': () => 'windUp', '/': () => 'lever' }; }

  get notes() {
    const { Inch, Fpm, Foot } = Traction, { lift } = this, y = lift.works, moved = { strip: ' wipers', screw: ' vanes' }[lift.selector.key] || '';
    return {
      mode: () => this.modeNote(', and slowly.'),
      trip: () => {
        const t = this.trip;
        if (!t || t.hand || t.short) return 'Run the car and its ride is measured here, as one would to adjust it.';
        if (!t.reached) return 'It stopped short of a floor.';
        if (t.slipped > 0.01) return 'The ropes slid in the sheave’s grooves: a gentler start or stop would spare them.';
        if (t.levelAt > 75 * Fpm) return `It was still quick ${moved ? 'at the leveling vanes' : 'as the ring came down to level it'}: set the slowdown${moved} sooner.`;
        if (t.loss > 7 * Foot) return `It slowed hard: set the slowdown${moved} sooner, or the brake softer.`;
        if (Math.abs(t.stop) > 0.5 * Inch) return 'It stopped off level: a slower landing speed, or the brake set harder, stops it closer.';
        return 'Riders notice little under 4 or 5 ft/s². The usual aim is to stop within ¼ to ½ in. of the floor.';
      },
      hands: () => {
        if (!lift.manned && ['windUp', 'windDown', 'lever'].some((what) => lift.held[what])) return 'The machine is running. Hands can take hold of it once it stops.';
        if (y.settings.ropes && y.wedges) return 'The safeties hold the car on its rails. With no ropes there is nothing to wind it up by: mend them first.';
        if (y.jaws || y.wedges) return 'To free the safeties: reset the governor, wind the car up until they let go of the rails, then reset the switch under the car.';
        if (y.plank) return 'The safeties are off the rails. The switch under the car, that they opened, has to be reset by hand.';
        if (y.governorOpen) return 'The governor’s switch stays open until it is reset.';
        return 'The handwheel turns the worm, and the brake is off only while it is turned. A switch there keeps the controller from running the car meanwhile. Let the brake off by itself and a car that is not balanced goes where its weight takes it.';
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
    for (const [k, v] of pairs('with')) if (k in lift.works.constructor.defaults()) lift.configure({ [k]: v });
    for (const [k, v] of pairs('adjust')) if (k in lift.works.constructor.Adjusters) lift.adjust(k, v);
    if (asked.has('trip')) lift.tripGovernor();
  }
}
