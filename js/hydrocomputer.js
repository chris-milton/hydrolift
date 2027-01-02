'use strict';

// The hydraulic elevator's computer. It counts floors by the slowdown magnets:
// the first edge of the one before each landing, each way, says the car has
// come to that floor, and if it is to stop there, that is also where it starts
// to slow. The fast valve closes there, and the level sensors do the rest. At
// each landing it checks the count against the floor's own magnets, or at the
// ends against the terminal slowdown switches.
//
// Four relays work the valve's four solenoids, two more put power on them, and
// one is let go by the safety processor. The motor has its three contactors.
class HydroComputer extends Computer {
  static Relays = [
    ['SFC', 'Safety string: let go by the safety processor as well as by the string', (c, i, o) => i.string && o.SFC],
    ['RUN', 'Run: puts power on the valve’s relays', (c, i, o) => c.SFC && o.RUN],
    ['RUNA', 'Run, a second one: only with the doors locked, or in the door zone', (c, i, o) => c.SFC && o.RUNA && (o.proved || i.tape.DZ)],
    ['UP', 'Up valve: the up stop solenoid, US', (c, i, o) => c.RUN && o.UP],
    ['UPF', 'Up fast valve: the up solenoid, U', (c, i, o) => c.RUN && o.UPF],
    ['DNR', 'Down valve: the down leveling solenoid, DL', (c, i, o) => c.RUN && o.DNR],
    ['DF', 'Down fast valve: the down solenoid, D', (c, i, o) => c.RUN && o.DF],
    Computer.Cam,
  ];
  static Contactors = [
    ['M', 'Line contactor', (c, i, o) => i.power && i.string && o.MCC && !i.overload, { pick: 0.03, drop: 0.02 }],
    ['Y', 'Star contactor', (c, i, o) => c.M && !o.DEL && !c.Δ, { pick: 0.03, drop: 0.02 }],
    ['Δ', 'Delta contactor', (c, i, o) => c.M && o.DEL && !c.Y, { pick: 0.03, drop: 0.02 }],
  ];
  // What is wired to its main board, and what the tape's head has besides the
  // position sensors.
  static Main = { inputs: ['CS', 'CTS', 'HC', 'SS', 'GS', 'HDC', 'DLT', 'DLM', 'DLB', 'UN', 'DN', 'UT', 'DT', 'UTS', 'DTS', 'INS', 'IU', 'ID', 'ACC', 'AU', 'AD', 'IND', 'GBP', 'LBP', 'LPS', 'OL', 'PWR'], outputs: ['SFC', 'RUN', 'RUNA', 'RC', 'UP', 'UPF', 'DNR', 'DF', 'MCC', 'DEL'] };
  static CarTop = ['UL', 'DL', 'DZ', 'US', 'DS'];
  // A battery feeds it this long after the building's supply is lost.
  static Battery = 4;

  constructor(floors = Hydraulics.Stops.set) {
    const v = Computer.variable, { 'Car Timers': timers, ...groups } = Computer.Groups(floors);
    super(floors, HydroComputer.Relays, HydroComputer.Contactors, {
      'Car Motion': {
        relevel: v('Relev Dly Tim', 0, 2, 1, 's', 1, 'How long the car must be off level before it is brought back'),
        softStop: v('Soft Stop Time', 0.2, 30, 1, 's', 1, 'How long the pump runs on after the up valve closes'),
      },
      'Car Timers': {
        ...timers,
        stall: v('Stall Time', 20, 3200, 60, 's', 0, 'The longest a run up may take, before it is taken to be out of oil'),
        delta: v('Y Delta Time', 1, 5, 1.5, 's', 1, 'From starting the motor in star to running it in delta'),
      },
      ...groups,
    });
    this.reset();
  }

  boot() {
    this.battery = this.battery && !this.spent;
    super.boot();
    this.side = 0;         // of the floor counted, the car is: 1 above, -1 below, 0 at it
    this.inside = true;    // whether it is between that floor's slowdown magnets
    this.went = 1;
    this.passed = 0;       // the way it has just come to a floor, or 0
    this.leveling = false;
    this.trying = 0;
    this.coasting = 0;
    this.want = 0;
  }
  reset() {
    this.battery = this.spent = false;
    this.dark = 0;
    super.reset();
  }

  // The building's supply, or for a while after that is lost a battery's, which
  // lowers the car once.
  supplied(i, dt) {
    if (i.power) { this.battery = this.spent = false; this.dark = 0; return true; }
    if (this.battery && this.cycled && this.io.DCL) { this.battery = false; this.spent = true; }
    if (!i.battery) this.battery = false;
    else if (!this.battery && !this.spent && (this.dark += dt) > HydroComputer.Battery) this.battery = true;
    return this.battery;
  }

  read(i) { return Object.assign(super.read(i), { LPS: i.pressure, OL: !i.overload, PWR: i.power, RST: i.reset }); }

  // ---- Where the car is. ----

  // The valve that is open says which way the car is going. (Between a floor's
  // magnet for coming up and the one for coming down, the count is of the floor
  // it last came to.)
  where(dt, io) {
    const { seen: was, contacts: c, top } = this, dir = (this.went = c.UP ? 1 : c.DNR ? -1 : this.went);
    const zoned = io.UL || io.DL || io.DZ, onto = (name) => io[name] && !was[name];
    this.passed = 0;
    if (zoned) {
      this.inside = true;
      this.side = 0;
    } else {
      if (was.UL || was.DL || was.DZ) this.side = dir;
      for (const [name, way] of [['US', 1], ['DS', -1]]) {
        if (!onto(name)) continue;
        if (dir === way) {
          // Coming to a floor. Unless it has only gone back and forth, it is
          // the next one.
          if (this.side !== -way) this.pos = Math.min(top, Math.max(0, this.pos + way));
          this.side = -way;
          this.inside = true;
          this.passed = way;
        } else {
          // Leaving one, or going by it without having found its magnet.
          if (this.side === way && this.stopping) { this.fail('Door Zone', false); this.forget(this.pos); }
          this.side = dir;
          this.inside = false;
        }
      }
    }
    // The ends of the hoistway, by their switches.
    for (const [name, way, floor] of [['UT', 1, top], ['DT', -1, 0]])
      if (dir === way && !io[name] && this.pos !== floor) {
        if (this.known) this.fail(`${name} Count`, false);
        this.place(floor);
        this.side = -way;
        this.inside = true;
      }
    // Which floor this is, by its magnets.
    const on = io.UL && io.DL && io.DZ, floor = this.landing(io);
    if (on && floor >= 0) {
      if (this.known && floor !== this.pos) this.fail('Binary Input', false);
      this.place(floor);
      this.known = true;
    } else if (this.just('unread', on && this.still, dt, this.v.fault)) {
      this.fail('Binary Input', false);
    }
  }
  ahead(way) { return this.beyond(way, this.pos + this.side / 2); }
  get near() { return this.io.DZ; }

  // ---- What moves it. ----

  move(dt, io, i) {
    const { v, contacts: c, fit, proved } = this, may = fit && proved, o = {};
    let want = 0, fast = false;
    this.leaves = false;
    if (this.hand) {
      this.leveling = false;
      if (may) want = (io.IU || io.AU) && io.UN ? 1 : (io.ID || io.AD) && io.DN ? -1 : 0;
      // The larger motor would take it up too fast for that.
      fast = want < 0 || !i.quick;
    } else {
      if (!this.run) this.begin(dt, io);
      if (this.run && !may) this.halt();
      if (this.run) {
        const { run } = this, ending = run > 0 ? !io.UT : !io.DT;
        if (ending || (this.passed === run && this.known && this.stopsAt(this.pos, run))) this.stopping = true;
        // The level sensors take over in the zone, if it is stopping there. At
        // the end of its travel without having come to one, that landing's
        // magnet is gone.
        if (this.stopping && this.zone && !this.side) { this.run = 0; this.leveling = true; }
        else if (run > 0 ? !io.UN : !io.DN) { this.fail('Door Zone', false); this.forget(this.pos); this.halt(); }
      }
      const off = io.UL && !io.DL ? 1 : io.DL && !io.UL ? -1 : 0, free = fit && (proved || io.DZ);
      if (this.run) {
        want = this.run;
        fast = !this.stopping;
      } else if (free) {
        if (this.since('leveling', off !== 0, dt) >= v.relevel) this.leveling = true;
        if (!off) this.leveling = false;
        if (this.leveling) want = off;
      } else {
        this.leveling = false;
      }
    }
    this.want = want;
    this.still = !want;
    o.RC = this.lifting(io, want);

    // Up on the pump, which runs on a moment after its valve has closed; down on
    // the car's own weight.
    this.coasting = want > 0 ? v.softStop : Math.max(0, this.coasting - dt);
    o.MCC = want > 0 || this.coasting > 0;
    o.DEL = this.since('star', c.M, dt) >= v.delta;
    o.SFC = !this.guard.trip;
    o.proved = proved;
    o.RUN = o.RUNA = want !== 0;
    o.UP = want > 0 && c.Δ && !c.DNR && io.UN;
    o.UPF = o.UP && fast && io.UT;
    o.DNR = want < 0 && !c.UP && io.LPS && io.DN;
    o.DF = o.DNR && fast && io.DT;
    this.out = o;

    // Too long at it with the pump running: out of oil. It goes down to the
    // bottom, lets people out and stays there until someone resets it.
    if (this.run > 0 && c.M) this.trying += dt;
    else if (this.level || this.want < 0 || this.hand) this.trying = 0;
    if (this.trying >= v.stall && !this.low) { this.trying = 0; this.fail('Stalled'); this.low = true; }
    if (io.RST) this.low = false;
  }

  // Starts a run, if there is one to make.
  begin(dt, io) {
    const ready = this.fit && this.shut && !this.opens && !this.leveling && (this.nudging || !this.here) && !(this.stopping && !this.adrift);
    const lost = this.since('lost', ready && (!this.known || this.adrift), dt) >= 2;
    if (!ready) return;
    // With no notion where it is, it goes down until it reads a floor.
    let way = this.known ? this.heading : lost ? -1 : 0;
    // Between floors with nowhere to go, it goes to the nearest.
    if (!way && lost) way = this.inside ? -this.side : -1;
    if (lost && !(way > 0 ? io.UN : io.DN)) way = -way;
    if (!way || (way > 0 && (!io.OL || !io.PWR || !io.UN)) || (way < 0 && !io.DN)) return;
    // The cam first, for the door it is at to lock.
    this.leaves = true;
    if (!this.proved) return;
    this.run = this.way = way;
    this.stopping = this.known && this.inside && this.side === -way && this.stopsAt(this.pos, way);
  }
  get adrift() { return !this.zone; }

  wire(c) {
    // The valve's solenoids by the names on them: they are fed through both run
    // relays' contacts.
    const fed = c.RUN && c.RUNA;
    Object.assign(c, { US: fed && c.UP, U: fed && c.UPF, DL: fed && c.DNR, D: fed && c.DF, P: !!this.out.MCC, DN: c.DNR });
  }
  get motor() { const c = this.contacts; return !c.M ? 'off' : c.Δ ? 'delta' : c.Y ? 'star' : 'off'; }
  get coils() { const { U, US, D, DL } = this.contacts; return { U, US, D, DL }; }

  get owes() { return this.coasting > 0 || this.leveling || (!this.hand && this.fit && this.io.UL !== this.io.DL); }

  // Every output, by name, for its lamp.
  outputs() {
    const { out: o, contacts: c } = this;
    return { ...super.outputs(), SFC: o.SFC, RUN: o.RUN, RUNA: o.RUNA, RC: o.RC, UP: o.UP, UPF: o.UPF, DNR: o.DNR, DF: o.DF, MCC: o.MCC, DEL: o.DEL, UDA: c.UP, DDA: c.DNR };
  }

  get motion() {
    const { want, contacts: c } = this, way = want > 0 ? 'Up' : 'Down';
    if (this.hand || !want) return '';
    if (want > 0 && !c.Δ) return 'Soft Start Mode';
    if (this.leveling) return `Leveling ${way}`;
    return `${way} ${this.stopping ? 'Transition' : 'Fast'}`;
  }
}
