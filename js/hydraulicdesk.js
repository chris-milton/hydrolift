'use strict';

// The hydraulic elevator's side of the page.
class HydraulicDesk extends Desk {
  static key = 'hydraulic';
  key = 'hydraulic';
  capacity = Hydraulics.Capacity;
  pages = [['run', 'Run'], ['valve', 'Valve'], ['oil', 'Oil'], ['faults', 'Faults'], ['relays', 'Relays'], ['doors', 'Doors']];
  modes = [['auto', 'Automatic'], ['independent', 'Independent service'], ['inspection', 'Inspection, from the car’s top'], ['access1', 'Hoistway access, first floor'], ['access3', 'Hoistway access, third floor']];
  hint = 'Drag to turn it · scroll to zoom in on a part · 1 to 3 send the car · F1 for the keys';

  constructor(kind) { super(new Lift(kind)); }
  build(kind) { return new Building(kind); }

  get lamps() {
    const c = () => this.c;
    return [
      ['Safety', 'Safety string: the stop switches and the top final limit', 'green', () => c().SAF],
      ['Locks', 'Hoistway door interlocks, all three landings', 'green', () => c().IL],
      ['Gate', 'Car gate switch', 'green', () => c().CG],
      ['Zone', 'Door zone', 'blue', () => c().DZ],
      ['Pump', 'The pump motor’s line contactor', 'amber', () => c().M],
      ['Up', 'An up solenoid', 'amber', () => c().U || c().US],
      ['Down', 'A down solenoid', 'amber', () => c().D || c().DL],
    ];
  }

  get readings() {
    const { lift } = this, { number, off } = Desk, { Inch, Pound, Psi, Gallon, Gpm, Fpm } = Hydraulics, y = lift.hydraulics, trip = () => this.trip;
    return {
      ride: this.rideReadings(130),
      trip: [
        ['Run', () => (trip() ? `${trip().way > 0 ? 'Up' : 'Down'}, ${number(trip().load / Pound)} lb, ${number(trip().time, 1)} s` : '—')],
        ['Full speed', () => (trip() ? `${number(trip().top / Fpm)} fpm` : '—'), () => trip()?.top > 125 * Fpm],
        ['Up to speed in', () => (trip() ? `${number(trip().upAt / Inch)} in.` : '—')],
        ['Slowdown', () => (trip()?.slowAt > 0 && trip().reached ? `${number(trip().slowAt / Inch)} in. out` : '—')],
        ['Leveling for', () => (trip()?.levelAt != null && trip().reached ? `${number(trip().levelAt / Inch, 1)} in. at ${number(trip().levelSpeed / Fpm, 1)} fpm` : '—')],
        ['Stopped', () => (trip()?.reached ? off(trip().stop) : trip() ? 'between floors' : '—'), () => trip() && (!trip().reached || Math.abs(trip().stop) > 0.5 * Inch)],
        ['Most pressure', () => (trip() ? `${number(trip().pressure / Psi)} psi` : '—')],
      ],
      hydraulics: [
        ['Pressure at the jack', () => `${number(y.jack / Psi)} psi`],
        ['Gauge, at the valve', () => `${number(y.line / Psi)} psi`],
        ['Pressure at the pump', () => `${number(y.pump / Psi)} psi`, () => y.reliefFlow > Gpm],
        ['Pump gives', () => `${number(y.pumpFlow / Gpm)} gpm`],
        ['Back by the bypass', () => `${number(y.bypassFlow / Gpm)} gpm`],
        ['Over the relief', () => `${number(y.reliefFlow / Gpm)} gpm`, () => y.reliefFlow > Gpm],
        ['To the jack', () => { const q = y.lineFlow / Gpm; return `${number(Math.abs(q))} gpm${q < -0.5 ? ' back' : ''}`; }],
        ['Bypass piston', () => (y.shaft < 20 && y.bypass > 0.99 ? 'open' : `${number(100 * (1 - y.bypass))}% closed`)],
        ['Down piston', () => (y.down < 0.001 ? 'shut' : `${number(100 * y.down)}% open`)],
        ['Motor', () => `${number((y.motorSpeed * 60) / (2 * Math.PI))} rpm, ${number(y.current)} A`, () => y.current > 1.3 * Hydraulics.RatedCurrent && lift.controller.motor === 'delta'],
        ['Pump', () => `${number((y.shaft * 60) / (2 * Math.PI))} rpm${y.slipping && y.motor > 5 ? ', belts slipping' : ''}`, () => y.slipping && y.motor > 5],
      ],
      oil: [
        ['Oil', () => `${HydraulicDesk.warmth(y.temperature)}, ${number(y.viscosity)} cSt`, () => y.temperature > 65.6],
        ['In the tank', () => `${number(y.inTank / Gallon)} gal`, () => y.starved],
        ['The pump draws', () => (y.shaft < 20 ? '—' : !y.starved ? 'oil' : y.wet > 0.95 ? 'oil, and air by turns' : `${number(100 * (1 - y.wet))}% air`), () => y.shaft > 20 && y.starved],
        ['Air in the jack’s oil', () => (y.airy < 0.0005 ? 'none' : `${number(100 * y.airy, 1)}%`), () => y.airy > 0.005],
        ['In the drip can', () => `${number(y.inCan / Gallon, 2)} gal`],
        ['Lost', () => `${number(y.lost / Gallon, 1)} gal`, () => y.lost > 0.05 * Gallon],
      ],
      doors: this.doorReadings(),
    };
  }
  static warmth(celsius) { return `${Desk.number(celsius * 1.8 + 32)} °F`; }

  get sliders() {
    const { lift } = this, y = lift.hydraulics, { warmth } = HydraulicDesk, { amount, number } = Desk;
    return {
      load: [this.loadSlider()],
      oil: [
        ['temperature', 'Temperature', 5, 75, 'Q', warmth, () => y.temperature, (v) => lift.setTemperature(v)],
        ['tank', 'In the system', 0.05, 1.4, '', (v) => `${number((Hydraulics.TankOil * v) / Hydraulics.Gallon)} gal`, ...this.slides('tank')],
      ],
      fault: [['packing', 'Packing leaks', 0, 1, '', amount, ...this.slides('packing')], ['seat', 'Down valve’s seat leaks', 0, 1, '', amount, ...this.slides('seat')], ['ground', 'Cylinder leaks into the ground', 0, 1, '', amount, ...this.slides('ground')]],
    };
  }

  get switches() {
    const { lift } = this, coil = (name) => [() => this.worn.coils[name], (on) => lift.configure({ coils: { ...this.worn.coils, [name]: on } })], [power, ...stops] = this.stopSwitches();
    return {
      safety: [power, ['Battery lowering unit', '', ...this.setting('battery')], ...stops, ['Shutoff valve open', '', ...this.failing('shutoff')], ['Rupture valve fitted', '', ...this.failing('rupture')]],
      fault: [
        ['Pipe bursts', 'X', ...this.failing('burst')], ['Belts loose', '', ...this.failing('belts')], ['Check valve held open by dirt', '', ...this.failing('check')],
        ...['U', 'US', 'D', 'DL'].map((name) => [`${name} solenoid’s coil open`, '', ...coil(name)]),
      ],
      doors: this.doorSwitches(),
    };
  }

  // The valve's adjusters, by the side of it each is on.
  static What = {
    BPS: 'how much the pump sends back with neither up solenoid in: too few turns out and the car starts with a jump', UA: 'out for a quicker start', UT: 'out to slow down sooner to leveling speed', UL: 'out for faster leveling', US: 'out for a quicker stop',
    RELIEF: 'in for more pressure before oil goes back over the relief', D: 'out for a faster run down', DL: 'out for faster leveling', DT: 'out to slow down sooner to leveling speed', DA: 'out for a quicker start', DS: 'out for a quicker stop',
  };
  static turned(turns) {
    if (turns < 1 / 16) return 'seated';
    const eighths = Math.round(turns * 8), whole = Math.floor(eighths / 8), part = ['', '⅛', '¼', '⅜', '½', '⅝', '¾', '⅞'][eighths % 8];
    return `${whole || !part ? whole : ''}${part} out`;
  }
  get adjusters() {
    const { lift } = this;
    return Object.entries(Hydraulics.Adjusters).map(([name, a]) => ({
      where: `${a.side}-adjusters`, id: name, mark: name, name: a.name, title: `${a.name}: ${HydraulicDesk.What[name]}`, least: 0, most: a.most, step: 0.5, fine: 0.125, shown: HydraulicDesk.turned, ends: ['↻ in', 'out ↺'],
      get: () => lift.hydraulics.turns[name], set: (v) => lift.turn(name, Math.round(v * 8) / 8), factory: a.turns,
    }));
  }

  places = [
    ['whole', 'Whole', '0'], ['car', 'Car', '5'], ['doors', 'Operator', '6'], ['top', 'Car top', '7'], ['switches', 'Switches', 'N'], ['landing', 'Landing', '8'], ['pit', 'Pit', '9'], ['jack', 'Jack', 'J'],
    ['unit', 'Power unit', 'W'], ['valve', 'Valve', 'Y'], ['controller', 'Controller', 'G'],
  ];
  shortcuts = [
    ['1 to 3', 'Car calls'], ['Shift+1 Shift+2', 'Hall calls up, from the first and second floors'], ['Shift+W Shift+E', 'Hall calls down, from the second and third: the keys under 2 and 3'], ...Desk.Running,
    ['M', 'Hold: lower the car by hand at the valve'], ['Q', 'Warmer oil (Shift: colder)'], ['X', 'Burst the pipe, or mend it'], ...Desk.Viewing,
    ['0', 'The whole elevator (or double-click)'], ['5 to 9', 'Look at the car, its door operator, its top, the landing, the pit'], ['J, N', 'Look at the jack, the hoistway switches'], ['W, Y', 'Look at the power unit, its valve'], ['G', 'Look at the controller'],
  ];
  get keys() {
    const { lift } = this, y = lift.hydraulics;
    return {
      ...this.commonKeys(), ...Object.fromEntries([1, 2, 3].map((k) => [k, () => lift.press(`car${k}`)])),
      x: () => lift.configure({ burst: !this.worn.burst }), q: (e) => lift.setTemperature(Math.min(75, Math.max(5, y.temperature + (e.shiftKey ? -5 : 5) / 1.8))),
    };
  }
  shifted = { Digit1: 'hall1U', Digit2: 'hall2U', Digit3: 'hall3D', KeyW: 'hall2D', KeyE: 'hall3D' };
  get held() { return { ...this.commonHeld(), m: () => 'manual' }; }

  get notes() {
    const { Inch } = Hydraulics;
    return {
      mode: () => ({
        auto: 'Calls are answered in the order the car comes to them, those up while it goes up and those down on its way back.',
        independent: 'Only car calls are answered. The doors stay open; hold Close until they are shut.',
        inspection: 'The car goes only while Up or Down is held at its top, with every door shut. It runs no slower than the valve has it.',
        access1: 'Pry the first floor’s door open, or bring the car there with its doors open, and hold Up: the car moves with the doors open until its apron clears the opening.',
        access3: 'With the third floor’s door open, hold Down: the car moves with the doors open until its top is at the floor.',
      })[this.lift.settings.mode],
      trip: () => {
        const t = this.trip;
        if (!t || !t.reached || t.levelAt === null || t.inspection) return 'Run the car and its ride is measured here, as one would to adjust the valve.';
        if (t.levelAt > 7 * Inch) return `It leveled a long way: turn ${t.way > 0 ? 'UT' : 'DT'} in, or let the oil warm.`;
        if (t.levelAt < 2 * Inch) return `It was barely down to leveling speed: turn ${t.way > 0 ? 'UT' : 'DT'} out.`;
        return 'The usual aim is 4 to 6 in. of leveling, at 10 to 12 fpm.';
      },
    };
  }

  // ?temp=60 and the like, for a link or a screenshot.
  ask(asked, pairs) {
    const { lift } = this;
    if (asked.has('temp')) lift.setTemperature((Math.min(170, Math.max(40, Number(asked.get('temp')) || 95)) - 32) / 1.8);
    for (const [k, v] of pairs('set')) if (k in Lift.settings()) lift.set(k, v);
    for (const [k, v] of pairs('with')) if (k in Hydraulics.defaults()) lift.configure({ [k]: v });
  }
}
