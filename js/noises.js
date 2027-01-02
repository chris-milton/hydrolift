'use strict';

// What there is to hear of an elevator, taken from what it is doing: the steady
// noises, as loud and as high as the speeds, currents and flows behind them, and
// the strikes, each from something that moved, a relay's armature or a brake's
// shoes. Nothing here makes a sound; sound.js does, from this.
//
// A steady noise is its name with how loud it is, 0 to about 1, and its pitch
// in Hz where that changes. A strike is its name, where it is, how loud, how
// high (1 for as it is) and how long ago, in the simulation's time; and, for the recorded
// ones, which kind of that thing it is (`of`), and whose sound of its own it has (`own`).
class Noises {
  // Out of step with the elevator by more than this, it was set or run ahead
  // unheard, and what changed meanwhile is let go by.
  static Lapse = 0.25;
  static Decide = 0.12;  // for the relays to settle whether it stops
  static Strokes = 0.5;  // between the two for down

  constructor(lift) {
    this.lift = lift;
    this.time = -1;
    this.was = {};
    this.relays = new Map();
    this.due = [];
    this.strikes = [];
    this.beat = 0;
  }

  // What has happened since last asked, and what is going on now.
  listen() {
    const { lift } = this, { time } = lift.works, past = time - this.time;
    this.time = time;
    this.past = past;
    this.strikes = [];
    this.steady = {};
    this.fresh = !(past >= 0 && past <= Noises.Lapse);  // nothing to compare with
    if (this.fresh) this.due = [];
    this.hearRelays();
    this.hearSignals();
    this.hearDoors();
    this.hearCar();
    this.hearMachine(lift.works);
    if (!lift.running) this.steady = {};
    return this;
  }

  strike(name, place, loud = 1, pitch = 1, ago = 0, real = {}) { if (!this.fresh && loud > 0.02) this.strikes.push({ name, place, loud, pitch, ago: Math.min(ago, this.past), ...real }); }
  hum(name, loud, pitch) { if (loud > 0.002) this.steady[name] = { loud, pitch }; }
  // What something was when last heard.
  last(name, now) {
    const was = name in this.was && !this.fresh ? this.was[name] : now;
    this.was[name] = now;
    return was;
  }
  // Whether it has just begun, and just ended.
  began(name, now) { return !this.last(name, !!now) && !!now; }

  // Every relay and contactor as it pulls in and drops out. No two of them sound
  // quite alike. The selectors make next to no noise, but for their relays in the
  // controller.
  hearRelays() {
    const { controller } = this.lift, big = new Set(controller.contactors);
    controller.relays.forEach((r, k) => {
      const was = this.relays.get(r);
      this.relays.set(r, r.in);
      if (was === undefined || was === r.in) return;
      const pitch = 0.88 + 0.26 * ((k * 0.618) % 1);
      if (big.has(r)) this.strike(r.in ? 'slam' : 'unslam', 'controller', 1, pitch, r.since, { own: k, of: r.in ? this.throwing[r.name] : undefined });
      else this.strike(r.in ? 'click' : 'clack', 'controller', 1, pitch, r.since, { own: k });
    });
  }
  throwing = {};  // contactors that are recorded with what they throw

  // The hall lantern's chime, once for up and twice for down, and once where the
  // car has stopped with nowhere to go on to; in the car a short beep as its
  // indicator changes, at the floor it stops at too; and its buzzer, on and on
  // while the doors nudge or the car is recalled.
  hearSignals() {
    const { lift } = this, c = lift.contacts, { time } = this, { Decide, Strokes } = Noises;
    const serving = !c.IN && !c.AC && !c.FS && !c.LO && !c.BL;
    const chime = (strokes) => { this.stopping = false; for (let k = 0; k < strokes; ++k) this.due.push([time + k * Strokes, () => this.strike(strokes > 1 ? 'chimes' : 'chime', 'landing')]); };
    const up = this.began('HU', c.HU), down = this.began('HD', c.HD);
    if (this.fresh) this.stopping = false;
    if (this.began('ST', c.ST) && c.RN) this.stopping = true;
    if (serving && up) chime(1);
    if (serving && down) chime(2);
    if (this.began('DO', c.DO) && this.stopping) this.due.push([time + Decide, () => { if (serving && this.stopping) chime(1); }]);

    const at = lift.floors.findIndex((_, i) => lift.indicated(i));
    if (at >= 0 && at !== this.last('floor', at) && c.RN) this.strike('beep', 'car');

    // Those whose time has come. One may set others.
    for (let next; (next = this.due.findIndex(([when]) => when <= time)) >= 0;) this.due.splice(next, 1)[0][1]();

    const nudging = lift.controller.live && c.NT && !c.CL && !c.DO;
    const recalled = c.FS && !c.F2 && !(c['1F'] && c.LV);
    this.hum('buzzer', nudging || recalled ? 1 : 0);
  }

  // The operator's motor, the panels on their tracks, the lock, the gate switch
  // and the doors coming up against their stops.
  hearDoors() {
    // One with a belt holds the doors by the motor's torque, standing still, and
    // is heard only while its belt runs.
    const { lift } = this, m = lift.car, turning = !lift.sim.power ? 0 : m.belt ? Math.abs(m.belt.beltV) / Nxt.PerHertz : Math.abs(lift.control.frequency);
    this.hum('operator', turning > 2.5 ? Math.min(1, 0.35 + turning / 60) : 0, 40 + 11 * turning);
    let rolling = Math.abs(m.carV[0]) + Math.abs(m.carV[1]);
    lift.floors.forEach((_, i) => {
      const d = lift.at(i), locked = d.doorLock, was = this.last(`lock${i}`, locked);
      if (was !== locked) this.strike(locked ? 'latch' : 'unlatch', 'landing', i === lift.near ? 1 : 0.5);
      rolling += Math.abs(d.hatchV[0]) + Math.abs(d.hatchV[1]);
      this.meet(`hatch${i}`, d.hatch[0], d.hatchV[0], d.hatchTravel[0], 'landing');
    });
    this.hum('panels', Math.min(1, rolling / 1.4), 300 + 160 * rolling);
    this.hum('grit', m.settings.debris ? Math.min(1, Math.abs(m.hatchV[0]) / 0.3) : 0);
    if (this.last('gate', m.gateSwitch) !== m.gateSwitch) this.strike('gate', 'doors');
    this.meet('panel', m.car[0], m.carV[0], m.carTravel[0], 'doors');
    // A retiring cam coming down, and lifted.
    if (m.cam) {
      const down = m.cam.rise < 0.05 * Freight.RetiringCam.Lift;
      if (this.last('cam', down) !== down && down) this.strike('solenoid', 'doors', 0.7, 0.62);
      if (this.began('lifted', m.cam.lifted)) this.strike('solenoid', 'doors', 0.5, 0.75);
    }
  }
  // A panel meeting its stop at either end of its travel.
  meet(name, x, v, travel, place) {
    const speed = Math.abs(this.last(`${name}V`, v));
    if (this.began(name, x < 0.001 || x > travel - 0.001)) this.strike('bump', place, Math.min(1, speed / 0.3));
  }

  // Its rollers on the rails.
  hearCar() {
    const speed = Math.abs(this.lift.v);
    this.hum('ride', Math.min(1.3, speed / 0.8), 170 + 170 * speed);
  }

  // What comes up against something solid: the first of it, by how fast.
  hit(name, on, place, sound, speed) { if (this.began(name, on)) this.strike(sound, place, Math.min(1, 0.15 + speed), 1); }

  // An induction motor's hum rises and falls as it slips behind the supply.
  slipping(speed, most, on) {
    this.beat = (this.beat + 120 * Math.max(0, 1 - speed / most) * Math.max(0, Math.min(this.past, 0.1))) % 1;
    return on ? 1 + 0.22 * Math.sin(2 * Math.PI * this.beat) : 0;
  }

  hearMachine() {}
  static of(lift) { return lift instanceof TwoSpeedLift ? new TwoSpeedNoises(lift) : lift instanceof MrlLift ? new GearlessNoises(lift) : lift instanceof TractionComputerLift ? new DriveNoises(lift) : lift instanceof TractionLift ? new TractionNoises(lift) : new HydraulicNoises(lift); }
}

class HydraulicNoises extends Noises {
  hearMachine(y) {
    const { Psi, Gpm, Fpm, Area, Belting } = Hydraulics, Synchronous = 60 * Math.PI, turn = 2 * Math.PI;
    const run = y.motor / Synchronous, pumping = Math.min(1.1, y.shaft / (Synchronous * Belting));
    // The motor, then the pump, whose screws whine the harder it is pushed: two
    // strokes to a turn.
    this.hum('unitHum', this.slipping(y.motor, Synchronous, y.current > 0) * Math.min(1, 0.3 + 0.13 * (y.current / y.unit.current)));
    this.hum('motor', run * run, y.motor / turn);
    this.hum('fan', run * run, 250 + 450 * run);
    this.hum('pump', pumping * (0.25 + (0.75 * y.pump) / (300 * Psi)), (2 * y.shaft) / turn);
    // Oil throttled through the bypass and over the relief, or let down through
    // the valve, and any that gets out.
    const spent = (flow, pressure) => Math.sqrt(Math.max(0, flow * pressure) / (100 * Gpm * 200 * Psi));
    this.hum('oil', Math.min(1.2, spent(y.bypassFlow + 1.5 * y.reliefFlow, y.pump)), 500 + 500 * pumping);
    const down = y.downFlow / (100 * Fpm * Area);
    this.hum('valve', Math.min(1.2, spent(y.downFlow, y.line)), 700 + 900 * Math.min(1.5, down));
    this.hum('spray', y.settings.burst ? Math.min(1, Math.sqrt(y.line / (150 * Psi))) : 0);
    // Air going through the pump, and belts that slip.
    this.hum('gargle', y.starved ? pumping * (0.15 + 0.85 * (1 - y.wet)) : 0, 700 + 900 * (1 - y.wet));
    this.hum('squeal', y.slipping ? Math.min(1, Math.abs(y.motor * Belting - y.shaft) / 40) : 0, 700 + 2.2 * y.motor);

    for (const [name, open] of Object.entries(y.solenoids)) if (this.last(name, open) !== open) this.strike('solenoid', 'valve', open ? 1 : 0.6, open ? 1 : 0.85);
    const speed = Math.abs(this.last('speed', y.v));
    this.hit('buffer', y.buffer > 0, 'pit', 'bang', speed);
    this.hit('ring', y.ring > 0, 'jack', 'clank', speed);
    this.hit('ruptured', y.tripped, 'jack', 'clank', 1);
  }
}

class TractionNoises extends Noises {
  threads = 2;  // of the worm
  // What feeds the hoist motor. Here it is the motor-generator set: its
  // motor's hum, and its fans and slots, which climb as it runs up and take a
  // while to run down.
  hearSupply(y) {
    const { SetSpeed, SetCurrent } = Traction, Synchronous = 60 * Math.PI, turn = 2 * Math.PI, set = y.set / SetSpeed, whole = set * set;
    this.hum('generator', whole, set);
    this.hum('setHum', this.slipping(y.set, Synchronous, y.setAmps > 0) * Math.min(1, 0.25 + 0.13 * (y.setAmps / SetCurrent)));
    this.hum('rotor', whole, y.set / turn);
    this.hum('whine', whole, (24 * y.set) / turn);
    this.hum('wind', whole, 200 + 500 * set);
  }

  hearMachine(y) {
    const { ratio: Ratio, sheave: SheaveRadius } = y.make;
    this.hearSupply(y);
    this.hearMotor(y);
    this.hum('ropes', y.sliding ? Math.min(1, Math.abs(y.ropeV - (y.worm / Ratio) * SheaveRadius) / 0.3) : 0);
    this.hum('governor', y.jaws ? 0 : Math.min(1, Math.abs(y.v) / 1.5), 30 + 60 * Math.abs(y.v));
    const speed = Math.abs(this.last('speed', y.v)), counter = Math.abs(this.last('counter', y.counterV));
    this.hum('wedges', y.wedges * Math.min(1, Math.abs(y.v) / 0.8), 1500 + 700 * Math.min(1, Math.abs(y.v)));

    this.hearBrake(y);
    this.hit('switched', y.governorOpen, 'governor', 'gate', 1);
    this.hit('jaws', y.jaws, 'governor', 'clank', 1);
    this.hit('home', y.wedges > 0, 'safeties', 'bang', speed);
    this.hit('parted', y.settings.ropes, 'machine', 'bang', 1);
    this.hit('carBuffer', y.h < -Traction.Runby, 'pit', 'bang', speed);
    this.hit('counterBuffer', y.w < -y.top - Traction.Runby, 'pit', 'bang', counter);
  }
  // The hoist motor, by how fast it turns and what it draws, and its worm.
  hearMotor(y) {
    const { worm, current, make } = y, turns = Math.abs(worm) / (2 * Math.PI), quick = Math.min(1, turns / 12), speed = this.speed(y);
    this.hum('hauling', Math.min(1, speed), speed);
    this.hum('armature', quick * Math.min(1, 0.25 + 0.6 * Math.abs(current / make.current)), 60 + 26 * turns);
    this.hum('gears', quick, this.threads * turns);
  }

  // How fast the machine turns, of what it is made for.
  speed({ worm, make }) { return Math.min(1.2, (Math.abs(worm) * make.sheave) / (make.ratio * make.rated)); }

  // The brake's shoes off its drum, and back on it.
  hearBrake({ shoes, adjusted }) {
    const was = this.last('shoes', shoes);
    if (was < 0.95 && shoes >= 0.95) this.strike('lift', 'brake', 1, 1, 0, { of: this.lifting });
    if (was > 0.05 && shoes <= 0.05) this.strike('set', 'brake', 1 - 0.55 * adjusted.soft);
  }
}

// The two-speed motor hums on its winding, and growls on the slow one, whose many poles
// hold it back, and its own fan goes round with it.
class TwoSpeedNoises extends TractionNoises {
  threads = 1;
  throwing = { 4: 'start', 3: 'shift' };
  lifting = 'haul';
  hearSupply(y) {
    const turns = Math.abs(y.worm) / (2 * Math.PI), { fast, slow } = y.windings, slowly = y.winding === 'slow', w = slowly ? slow : fast, pull = y.on ? Math.min(1, 0.2 + 0.16 * (y.current / w.rated)) : 0;
    this.hum('motorHum', this.slipping(Math.min(Math.abs(y.worm), w.sync), w.sync, y.on) * pull);
    this.hum('growl', slowly && y.on ? Math.min(1, 0.15 + 0.2 * (y.current / w.rated)) : 0);
    this.hum('motorFan', Math.min(1, (turns / 27) ** 2), 180 + 15 * turns);
    // Down at the slow winding's own speed, it sings with it.
    this.hum('crawling', slowly && y.on ? Math.max(0, 1 - Math.abs(Math.abs(y.worm) / w.sync - 1) / 0.8) : 0, 1);
  }
}

// With an SCR drive nothing turns but its fan. It gives the motor current in
// six pulses to each cycle of the supply, and the motor and the drive's
// transformer both sing with them, the louder the more it draws.
class DriveNoises extends TractionNoises {
  hearSupply({ drive, current }) {
    const pulsing = drive.gating ? Math.min(1.2, 0.12 + 0.6 * Math.abs(current / Traction.RatedCurrent)) : 0;
    this.hum('pulses', pulsing);
    this.hum('choke', pulsing);
    this.hum('driveFan', drive.gating ? 1 : 0);
  }
}

// The gearless machine is all but silent: its magnets going by the windings, six pushes to
// each turn of the field, the whistle of the drive's transistors, as high as they are set
// to switch, and its fan. The two brakes' plates have only a hair to go, and snap.
class GearlessNoises extends TractionNoises {
  hearSupply({ drive }) {
    this.hum('carrier', drive.gating ? 1 : 0, 1000 * drive.p.carrier);
    this.hum('driveFan', drive.gating ? 1 : 0);
  }
  hearMotor(y) {
    const { drive, worm, current, make } = y, speed = this.speed(y);
    this.hum('drawing', Math.min(1, speed), speed);
    const hertz = (Math.abs(worm) * Inverter.Poles) / (4 * Math.PI);
    this.hum('magnets', Math.min(1, hertz / 8) * Math.min(1.2, 0.3 + 0.7 * Math.abs(current / make.current)) * (drive.gating || current ? 1 : 0), 6 * hertz);
  }
  hearBrake({ lifts, adjusted }) {
    lifts.forEach((lift, k) => {
      const was = this.last(`brake${k}`, lift), pitch = 1.55 + 0.12 * k;
      if (was < 0.95 && lift >= 0.95) this.strike('lift', 'brake', 0.4, pitch, 0, { of: 'snapOff' });
      if (was > 0.05 && lift <= 0.05) this.strike('set', 'brake', 0.5 - 0.27 * adjusted.soft, pitch, 0, { of: 'snapOn' });
    });
  }
}
