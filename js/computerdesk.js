'use strict';

// Either elevator's side of the page once its controller is a computer: what
// the relay one's has, with the programmer's tools, the tape's faults and,
// for the traction elevator, the drive.
const ComputerDesk = (Base) => class extends Base {
  control = 'computer';
  pages = this.pages.flatMap((page) => (page[0] === 'faults' ? [['tool', 'Tool'], page] : [page]));

  get tool() { return this.lift.tool; }

  // Which sensor of the head can be dead, and which landing's magnets gone.
  get choices() {
    const { lift } = this, { Ordinals } = Desk;
    return {
      dead: [['', 'None'], ...Object.entries(lift.tape.sensors).map(([name, { title }]) => [name, `${name}: ${title}`])],
      gone: [['', 'None'], ...lift.floors.map((_, k) => [String(k), `${Ordinals[k]} floor’s`])],
    };
  }

  get switches() {
    const { lift } = this, all = super.switches, { board } = lift.controller, turn = (name) => [() => board[name], (on) => lift.turnOn(name, on)];
    return {
      ...all, fault: [...this.failures(all.fault), ['Holes in the tape not read', '', ...this.setting('blind')]],
      board: [['Automatic doors', '', ...turn('doors')], ['Stop, at the controller', '', ...turn('stop')], ['Gate bypass', '', ...turn('gate')], ['Interlock bypass', '', ...turn('lock')]],
    };
  }
  // What can still go wrong of what could with relays.
  failures(rows) { return rows; }

  ask(asked, pairs) {
    super.ask(asked, pairs);
    const { lift, tool } = this;
    for (const [k, v] of pairs('set')) if (k in lift.constructor.settings()) lift.set(k, typeof v === 'number' ? String(v) : v);
    for (const [k, v] of pairs('change')) if (k in lift.controller.variables) lift.change(k, v);
    // ?tool=mode.down.enter presses the buttons under its display.
    for (const button of (asked.get('tool') || '').split('.').filter(Boolean)) tool.press('screen', button);
  }
};

class HydraulicComputerDesk extends ComputerDesk(HydraulicDesk) {
  constructor(kind, stops = Hydraulics.Stops.set, size = 'standard') { super(kind, stops, size, new HydroComputerLift(kind, stops, size)); }
  views = [...this.views, ['boards', 'Computer', ';']];
  shortcuts = this.shortcuts.map(([k, what]) => (k === 'G' ? ['G, ;', 'Look at the controller, the computer in it'] : [k, what]));

  get notes() {
    const notes = super.notes;
    return { ...notes, 'relay-page': () => 'The safety string’s relay, those that switch the valve’s solenoids, and the pump motor’s contactors. The computer works them, and what they are wired through has the last word.' };
  }
}

class TractionComputerDesk extends ComputerDesk(TractionDesk) {
  static Options = null;  // its tape is its selector
  constructor(kind, stops = Traction.Stops.set, lift = new TractionComputerLift(kind, stops)) { super(kind, stops, '', lift); }
  get option() { return undefined; }
  views = this.views.flatMap((place) => (place[0] === 'set' ? [['drive', 'Drive', ';'], ['boards', 'Computer', 'M']] : [place]));
  shortcuts = this.shortcuts.map(([k, what]) => ({ 'Q, ;': [k, 'Look at the governor, the drive'], 'M, G': [k, 'Look at the computer, the controller'] })[k] || [k, what]);

  get lamps() {
    const { lift } = this;
    return super.lamps.map((lamp) => (lamp[0] === 'Set' ? ['Drive', 'The SCR drive, on and ready', 'amber', () => lift.drive.ready] : lamp[0] === '▲' ? [lamp[0], 'Going up', 'amber', lamp[3]] : lamp[0] === '▼' ? [lamp[0], 'Going down', 'amber', lamp[3]] : lamp));
  }

  get readings() {
    const { lift } = this, { number } = Desk, { drive, works: y } = lift, T = Traction, all = super.readings, trip = () => this.trip;
    const row = (rows, name) => rows.find(([label]) => label === name), floorRun = () => trip() && trip().reached && !trip().short && !trip().hand;
    return {
      ...all,
      trip: all.trip.filter(([label]) => label !== 'Into leveling at').map((r) => (r[0] === 'Slowdown' ? ['Slowdown', () => (floorRun() && trip().slowAt ? `${number(trip().slowAt / T.Inch)} in. out` : '—')] : r)),
      drive: [
        ['Drive', () => (!drive.live ? 'off' : drive.fault ? `tripped: ${drive.fault.toLowerCase()}` : drive.tuning ? 'tuning itself' : drive.ready ? 'on' : 'standing by'), () => !!drive.fault],
        ['Told to go', () => `${number(Math.abs(drive.asked) / T.Fpm)} fpm`],
        ['To the armature', () => `${number(drive.out)} V, ${number(drive.amps)} A`, () => Math.abs(drive.amps) > 2.6 * y.make.current],
        ['To the field', () => `${number(drive.fieldAmps, 1)} A`],
        ['From the supply', () => `${number(Math.abs(y.setAmps))} A`],
        row(all.drive, 'Hoist motor'), row(all.drive, 'Overload'), row(all.drive, 'Brake'),
      ],
    };
  }

  failures(rows) {
    const lost = ['Generator’s field open', 'Suicide circuit open'];
    return [...rows.filter(([name]) => !lost.includes(name)), ['One of the drive’s three phases lost', '', ...this.setting('phase')], ['Encoder not read', '', ...this.setting('encoder')]];
  }

  // The computer's variables that the ride goes by. The brake's springs are
  // still set with a wrench.
  static Ride = { speed: ['top', 'accel', 'decel', 'start', 'roll', 'soft', 'level', 'relevel', 'inspect'], brake: ['take', 'pickDelay', 'pickTime', 'pick', 'hold', 'dropDelay', 'drop'] };
  static Names = {
    top: 'Top speed', accel: 'Acceleration', decel: 'Slowing down', start: 'Easing off the floor', roll: 'Easing in to full speed', soft: 'Easing in to the floor', level: 'Leveling speed', relevel: 'Releveling speed', inspect: 'Inspection speed',
    take: 'Power after the brake', pickDelay: 'Wait before it is lifted', pickTime: 'Time to lift it', pick: 'Volts to lift it', hold: 'Volts to hold it', dropDelay: 'Wait before it is let go', drop: 'Time to let it down',
  };
  // What lies either way of each.
  static Ends = {
    top: ['slower', 'faster'], accel: ['gentler', 'quicker'], decel: ['gentler', 'quicker'], start: ['softer', 'sharper'], roll: ['softer', 'sharper'], soft: ['softer', 'sharper'], level: ['slower', 'faster'], relevel: ['slower', 'faster'], inspect: ['slower', 'faster'],
    take: ['less drift', 'more drift'], pickDelay: ['sooner', 'later'], pickTime: ['shorter', 'longer'], pick: ['less', 'more'], hold: ['less', 'more'], dropDelay: ['sooner', 'later'], drop: ['harder', 'softer'],
  };
  get adjusters() {
    const { lift } = this, { v, variables } = lift.controller, { Ride, Ends, Names } = TractionComputerDesk, { number } = Desk;
    const spring = super.adjusters.find(({ id }) => id === 'spring');
    return [
      ...Object.entries(Ride).flatMap(([group, keys]) => keys.map((key) => {
        const { least, most, set, unit, places, title, name } = variables[key], fine = 10 ** -places;
        return { where: `${group}-adjusters`, id: key, name: Names[key], title: `${name} on the tool: ${title[0].toLowerCase()}${title.slice(1)}`, least, most, ends: Ends[key], step: Math.max(fine, (most - least) / 40), fine: Math.max(fine, (most - least) / 200), shown: (x) => `${number(x, places)} ${unit}`, get: () => v[key], set: (x) => lift.change(key, Number(x.toFixed(places))), factory: set };
      })),
      spring,
    ];
  }

  get notes() {
    const notes = super.notes, { Inch, Foot } = Traction, { lift } = this;
    return {
      ...notes,
      trip: () => {
        const t = this.trip;
        if (!t || t.hand || t.short) return 'Run the car and its ride is measured here, as one would to adjust it.';
        if (!t.reached) return 'It stopped short of a floor.';
        if (t.slipped > 0.01) return 'The ropes slid in the sheave’s grooves: a gentler start or stop would spare them.';
        if (t.loss > 7 * Foot) return 'It slowed hard: have it slow down less quickly, or ease in more gently.';
        if (Math.abs(t.stop) > 0.5 * Inch) return 'It stopped off level: look at the drive’s bandwidths, or the floors’ places it has learned.';
        return 'Riders notice little under 4 or 5 ft/s². The computer works out for itself when to slow down, from how far there is to go.';
      },
      'relay-page': () => 'The safety string’s relay, and those that tell the drive to run and the brake to lift. The computer works them, and what they are wired through has the last word.',
    };
  }
}

// The one with no machine room: a gearless machine, an inverter, two brakes, and in place of
// a handwheel only a lever that lets those off.
class MrlDesk extends TractionComputerDesk {
  static key = 'mrl';
  key = 'mrl';
  static Stops = { least: 2, most: 8, set: 4 };
  constructor(kind, stops = MrlDesk.Stops.set) { super(kind, stops, new MrlLift(kind, stops)); }
  get words() { return ['traction', 'mrl', this.control]; }
  build(kind) { return new MrlBuilding(kind, this.lift); }

  views = this.views.flatMap((place) => (place[0] === 'safeties' ? [place, ['under', 'Under car', 'Y']] : place[0] === 'brake' ? [] : [place]));
  shortcuts = this.shortcuts.filter(([k]) => k !== ', .').map(([k, what]) => ({ '/': [k, 'Hold: let the brakes off by hand, at the cabinet'], 'J, N': ['J, Y, N', 'Look at the car’s safeties, the sheaves under it, the hoistway switches'], 'W, Y': ['W', 'Look at the machine and its two brakes'] })[k] || [k, what]);
  get held() { const { ',': down, '.': up, ...rest } = super.held; return rest; }

  get lamps() {
    return super.lamps.map((lamp) => (lamp[0] === 'Drive' ? ['Drive', 'The AC drive, on and ready', ...lamp.slice(2)] : lamp[0] === 'Brake' ? ['Brake', 'Both brakes, off their disk', 'amber', () => this.lift.works.brakeLifted] : lamp));
  }
  get readings() {
    const { lift } = this, { number } = Desk, { Pound } = Traction, { drive, works: y } = lift, all = super.readings, row = (name) => all.drive.find(([label]) => label === name), k = y.make;
    return {
      ...all,
      drive: [
        row('Drive'), row('Told to go'),
        ['To the motor', () => `${number(Math.abs(drive.volts))} V, ${number(Math.abs(drive.amps), 1)} A, ${number(drive.hertz, 1)} Hz`, () => Math.abs(drive.amps) > 2.2 * k.current],
        ['Its DC bus', () => `${number(drive.bus)} V${drive.chopping ? ', into the resistor' : ''}`, () => drive.bus > 780],
        row('From the supply'),
        ['Load cell', () => (y.settings.cell ? 'not connected' : `${number((y.carPull / Traction.Gravity) / Pound)} lb`), () => y.settings.cell],
        ['Machine', () => `${number((Math.abs(y.worm) * 30) / Math.PI, 1)} rpm, ${number(Math.abs(y.torque) * 0.7376)} lb-ft`],
        row('Overload'),
        ['Brakes', () => `${y.lifts.map((lift) => (lift === 0 ? 'set' : lift === 1 ? 'off' : 'moving')).join(' and ')}, would hold ${number(100 * y.brakeHolds)}% load`, () => y.brakeHolds < 1.25],
      ],
    };
  }
  get motorFaults() { return [['One of the motor’s phases open', 'motorPhase'], ['Braking resistor open', 'resistor'], ['Load cell not connected', 'cell']]; }
  failures(rows) {
    const names = { 'Brake sticks open': 'One of its brakes sticks open', 'Brake’s coil open': 'Brakes’ supply open' };
    return super.failures(rows).map(([name, ...rest]) => [names[name] || name, ...rest]);
  }

  get notes() {
    const { lift } = this, y = lift.works;
    return {
      ...super.notes,
      hands: () => {
        if (!lift.manned && lift.held.lever) return 'The machine is running. Its brakes can be let off by hand once it stops.';
        if (y.settings.ropes && y.wedges) return 'The safeties hold the car on its rails, with no ropes to raise it by: mend them first.';
        if (y.jaws || y.wedges) return 'To free the safeties: reset the governor and the switch under the car, and run the car up on inspection until they let go of the rails.';
        if (y.plank) return 'The switch under the car, that the safeties opened, has to be reset by hand.';
        if (y.governorOpen) return 'The governor’s switch stays open until it is reset.';
        if (lift.manned && lift.held.lever && !y.v && !y.settings.ropes) return 'With both brakes off it goes nowhere: it is balanced. Put some freight in or take it out.';
        return 'Nobody can get at the machine, so its brakes are let off by cables from the cabinet. The car then goes whichever way its weight takes it, and slowly, power or none: the motor’s contactor shorts its windings, and turned by the car its magnets hold it back.';
      },
    };
  }
}
