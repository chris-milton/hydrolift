'use strict';

// The programmer's tools: what the computer, its safety processor and the drive
// show on their displays, and what the buttons under them do. This is only the
// words and the numbers. The page draws the displays, and so does the
// controller's cabinet, both from here.

// A display of two lines with four buttons: UP and DOWN go through a list or
// change a digit, ENTER picks or stores, and MODE goes back, or on to the next
// digit. What is showing is on top of a pile, and going back takes it off.
class Display {
  constructor(across) { this.across = across; this.first = null; this.pile = []; }
  get now() { return this.pile[this.pile.length - 1] || this.first; }
  open(screen) { this.pile.push(screen); }
  back() { this.pile.pop(); }
  home() { this.pile = []; }

  get lines() {
    const lines = this.now.lines();
    return [0, 1].map((k) => (lines[k] || '').slice(0, this.across).padEnd(this.across));
  }
  // Where the digit being changed is, if one is.
  get cursor() { return this.now.cursor ? this.now.cursor() : null; }
  // What more there is to say of it than fits.
  get note() { return this.now.note || ''; }
  press(button) {
    const { now } = this;
    if (now[button]) now[button]();
    else if (button === 'mode') this.back();
  }

  // Things in a list, two showing at once with a mark by the one that ENTER
  // would pick. Each gives its words and what picking it does; a list to read
  // has no marks and goes along a line at a time.
  list(items, { read = false } = {}) {
    let at = 0, from = 0;
    const all = () => items(), text = ({ text: t }) => (typeof t === 'function' ? t() : t);
    return {
      lines: () => {
        const list = all();
        at = Math.min(at, Math.max(0, list.length - 1));
        if (read) from = at = Math.min(at, Math.max(0, list.length - 2));
        else from = Math.max(at - 1, Math.min(from, at));
        return [0, 1].map((k) => (list[from + k] ? (read ? '' : from + k === at ? '>' : ' ') + text(list[from + k]) : ''));
      },
      up: () => { at = Math.max(0, at - 1); },
      down: () => { at = Math.min(all().length - 1, at + 1); },
      enter: () => { const item = all()[at]; if (item && item.pick) item.pick(); },
    };
  }

  // A number changed a digit at a time. `store` is given it on ENTER, and
  // whatever it is held to is what then shows.
  edit(name, variable, get, store) {
    const { least, most, unit, places, title } = variable, wide = Math.max(4, String(Math.trunc(most)).length) + (places ? places + 1 : 0);
    const written = (v) => v.toFixed(places).padStart(wide, '0');
    let digits = null, at = 0, stored = false;
    const start = () => { digits = [...written(get())]; at = digits.findIndex((d) => d !== '0'); at = at < 0 || digits[at] === '.' ? wide - 1 : at; };
    const turn = (by) => { if (!digits) start(); stored = false; digits[at] = String((Number(digits[at]) + by + 10) % 10); };
    return {
      note: title && `${title}. From ${least} to ${most}${unit ? ` ${unit}` : ''}. Up and Down change a digit, Mode goes to the next one, and Enter stores it.`,
      lines: () => [name, digits ? `=${digits.join('')} ${unit}` : `=${written(get())} ${unit}${stored ? '  Stored' : ''}`],
      cursor: () => (digits ? { line: 1, at: at + 1 } : null),
      up: () => turn(1),
      down: () => turn(-1),
      mode: () => {
        if (!digits) { this.back(); return; }
        do at = (at + 1) % digits.length; while (digits[at] === '.');
      },
      enter: () => {
        if (!digits) { start(); return; }
        store(Math.min(most, Math.max(least, Number(digits.join('')))));
        digits = null;
        stored = true;
      },
    };
  }
}

// The computer's own.
class Programmer {
  static Name = 'Elevator Sim';

  constructor(lift) {
    this.lift = lift;
    this.screen = new Display(24);
    this.guard = new Display(8);
    this.screen.first = this.status();
    this.guard.first = this.watching();
    if (lift.drive) this.keypad = new Keypad(lift.drive, () => { const c = this.computer; return c.service === 'inspection' && !c.driving && c.phase === 'idle' && c.fit; }, () => lift.wake());
  }
  get computer() { return this.lift.controller; }
  static clock(date) { return [date.getHours(), date.getMinutes(), date.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':'); }
  static two(left, right, across = 24) { return left.slice(0, across - right.length - 1).padEnd(across - right.length) + right; }

  press(display, button) {
    if (!this.computer.live) return;
    this[display].press(button);
    this.lift.wake();
  }
  // A list of things, and the one chosen opened on top.
  open(items, options) { this.screen.open(this.screen.list(items, options)); }

  // ---- What it shows when nothing has been asked for. ----

  status() {
    const { two } = Programmer, c = () => this.computer;
    let page = 0;
    const pages = () => {
      const k = c(), { guard } = k, pos = k.known ? `Pos ${k.pos + 1}` : 'Pos ?', fpm = `${Math.abs(guard.speed).toFixed(0)} fpm`;
      return [
        [k.faulty || k.serving, two(k.doing, pos)],
        [k.door, two(k.want > 0 || k.driving > 0 ? 'Up' : k.want < 0 || k.driving < 0 ? 'Down' : 'Stopped', fpm)],
        [two('Tape Count', String(guard.count || 0).padStart(6, '0').replace('0-', '-0')), `UL=${+!!k.io.UL} DZ=${+!!k.io.DZ} DL=${+!!k.io.DL}`],
        ...(k.pattern ? [[two('Asked For', `${((k.pattern.v * 60) / 0.3048).toFixed(0)} fpm`), two('Off Floor', `${((k.at - k.learned[k.nearest]) / 0.0254).toFixed(1)} in`)]] : []),
      ];
    };
    return {
      lines: () => pages()[Math.min(page, pages().length - 1)],
      up: () => { page = Math.max(0, page - 1); },
      down: () => { page = Math.min(pages().length - 1, page + 1); },
      mode: () => { page = 0; this.menu(); },
      enter: () => this.menu(),
    };
  }

  menu() {
    this.open(() => [
      { text: 'Elevator Status', pick: () => this.screen.home() },
      { text: 'Fault Log', pick: () => this.faults() },
      { text: 'Set Calls and Lockouts', pick: () => this.calls() },
      { text: 'Inputs and Outputs', pick: () => this.points() },
      { text: 'Job Statistics', pick: () => this.statistics() },
      { text: 'Diagnostics', pick: () => this.diagnostics() },
      { text: 'Adjustable Variables', pick: () => this.adjusting() },
      { text: 'Date and Time', pick: () => this.date() },
      { text: 'Elevator Setup', pick: () => this.setup() },
      { text: 'Software Version', pick: () => this.open(() => [{ text: `${Programmer.Name} ${this.lift.drive ? 'Traction' : 'Hydro'}` }, { text: `Version ${Version.number}, ${this.computer.floors} Stops` }], { read: true }) },
    ]);
  }

  // ---- Its menus. ----

  faults() {
    const c = this.computer, { clock, two } = Programmer;
    this.open(() => [
      {
        text: 'Display Faults',
        pick: () => this.open(() => (c.log.length ? c.log.map((f) => ({
          text: `${clock(f.when).slice(0, 5)} ${f.name}${f.count > 1 ? ` x${f.count}` : ''}`,
          // How things stood when it happened.
          pick: () => this.open(() => [
            { text: f.name }, { text: two(clock(f.when), `Pos ${f.pos || '?'}`) }, { text: two('Times', String(f.count)) }, { text: Computer.Services[f.service] }, { text: f.doing }, { text: f.door },
            { text: 'Inputs On:' }, ...Programmer.rows(f.on).map((text) => ({ text })),
          ], { read: true }),
        })) : [{ text: 'No Faults' }])),
      },
      { text: () => (c.log.length ? 'Clear Faults' : 'No Faults to Clear'), pick: () => { c.log = []; c.fault = null; } },
    ]);
  }
  // Names in a row, as many as go across.
  static rows(names, across = 24) {
    const rows = [''];
    for (const name of names) {
      const last = rows[rows.length - 1];
      if (last && last.length + name.length + 1 > across) rows.push(name);
      else rows[rows.length - 1] = last ? `${last} ${name}` : name;
    }
    return rows;
  }

  calls() {
    const c = this.computer, { every, top } = c, mark = (on) => (on ? '*' : ' ');
    this.open(() => [
      ...every.map((k) => ({ text: `Car Call ${k + 1} ${mark(c.car[k])}`, pick: () => c.call(`${k + 1}C`) })),
      ...every.filter((k) => k < top).map((k) => ({ text: `Up Hall Call ${k + 1} ${mark(c.up[k])}`, pick: () => c.call(`${k + 1}U`) })),
      ...every.filter((k) => k > 0).map((k) => ({ text: `Down Hall Call ${k + 1} ${mark(c.down[k])}`, pick: () => c.call(`${k + 1}D`) })),
      ...every.map((k) => ({ text: `Lock Car Call ${k + 1}: ${c.locked[k] ? 'Yes' : 'No'}`, pick: () => { c.locked[k] = !c.locked[k]; } })),
    ]);
  }

  // Every input and output on a board, four to a line, and 1 for on.
  points() {
    const c = this.computer, { boards } = c;
    const rows = (names, on) => {
      const out = [];
      for (let k = 0; k < names.length; k += 4) out.push({ text: () => { const now = on(); return names.slice(k, k + 4).map((name) => `${name.padEnd(3)}=${+!!now[name]}`.padEnd(6)).join(''); } });
      return out;
    };
    this.open(() => Object.entries(boards).flatMap(([board, { inputs, outputs }]) => [
      { text: `${board} Inputs`, pick: () => { const list = rows(inputs, () => c.io); this.open(() => list, { read: true }); } },
      { text: `${board} Outputs`, pick: () => { const list = rows(outputs, () => c.outputs()); this.open(() => list, { read: true }); } },
    ]));
  }

  statistics() {
    const c = this.computer, { two } = Programmer, bands = ['0-15 s', '15-30 s', '30-45 s', '45-60 s', 'over 60 s'];
    this.open(() => {
      const { stats: s } = c;
      return [
        { text: two('Car Calls', String(s.car)) }, { text: two('Up Hall Calls', String(s.up)) }, { text: two('Down Hall Calls', String(s.down)) },
        ...[['Up', 'up'], ['Dn', 'down']].flatMap(([name, way]) => bands.map((band, k) => ({ text: two(`${name} Waits ${band}`, String(s.waits[way][k])) }))),
        ...c.relays.map((r) => ({ text: two(`Relay ${r.name === 'Δ' ? 'DEL' : r.name}`, `${r.operations}`) })),
      ];
    }, { read: true });
  }

  diagnostics() {
    const { two } = Programmer, c = this.computer, { drive } = this.lift;
    this.open(() => [
      { text: two('Safety Processor', c.guard.trip || 'OK') },
      ...(drive ? [
        { text: two('Drive', drive.fault || (drive.ready ? 'Ready' : drive.enabled ? 'Starting' : 'OK')) }, { text: two('Drive Volts', drive.out.toFixed(0)) }, { text: two('Drive Amps', drive.amps.toFixed(0)) },
        { text: drive instanceof Inverter ? two('DC Bus Volts', drive.bus.toFixed(0)) : two('Motor Field Amps', drive.fieldAmps.toFixed(1)) }, { text: two('Brake', c.io.BLS ? 'Lifted' : 'Set') },
      ] : [{ text: two('Motor', { off: 'Off', star: 'Star', delta: 'Delta' }[c.motor]) }, { text: two('Oil Pressure Switch', c.io.LPS ? 'On' : 'Off') }]),
      ...c.relays.map((r) => ({ text: two(`${r.name === 'Δ' ? 'DEL' : r.name} Coil ${r.fed ? 'On ' : 'Off'}`, r.in ? 'In' : 'Out') })),
    ], { read: true });
  }

  adjusting() {
    const { computer: c, lift } = this;
    this.open(() => Object.entries(c.groups).map(([group, variables]) => ({
      text: group,
      pick: () => this.open(() => Object.entries(variables).map(([key, variable]) => ({
        text: variable.name,
        pick: () => this.screen.open(this.screen.edit(variable.name, { ...variable, unit: Programmer.plain(variable.unit) }, () => c.v[key], (value) => lift.change(key, value))),
      }))),
    })));
  }
  // What a display that knows only plain letters can show.
  static plain(unit) { return unit.replace('²', '2').replace('Ω', 'ohm'); }

  date() {
    const date = () => { const d = new Date(); return `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()]} ${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`; };
    this.open(() => [{ text: date }, { text: () => Programmer.clock(new Date()) }], { read: true });
  }

  setup() {
    const { computer: c, lift } = this, { two } = Programmer, inches = (m) => `${(m / 0.0254).toFixed(1)} in`;
    this.open(() => [
      ...(lift.drive ? [
        { text: 'Learn Hoistway', pick: () => this.learning() },
        { text: 'Floor Positions', pick: () => this.open(() => c.learned.map((at, k) => ({ text: two(`Floor ${k + 1}`, inches(at)) })), { read: true }) },
        { text: 'Terminal Switches', pick: () => this.open(() => [{ text: two('UT, DT From End', inches(c.ends.slow)) }, { text: two('UTS,DTS From End', inches(c.ends.emergency)) }], { read: true }) },
      ] : []),
      { text: 'Default Variables', pick: () => this.open(() => [{ text: 'ENTER to Set Defaults', pick: () => { for (const [key, { set }] of Object.entries(c.variables)) lift.change(key, set); this.screen.back(); } }, { text: 'MODE to Go Back', pick: () => this.screen.back() }]) },
    ]);
  }
  learning() {
    const c = this.computer;
    let done = '';
    this.screen.open({
      lines: () => {
        if (c.learning) return ['Learning Hoistway', c.learning.way < 0 ? 'Going to the Bottom' : `Going Up  Found ${c.learning.found.length}`];
        if (done) return [c.learnt ? 'Hoistway Learned' : 'Not Learned: See Faults', 'MODE to Go Back'];
        return ['Learn Hoistway', c.service === 'inspection' ? 'ENTER to Start' : 'First Put on Inspection'];
      },
      enter: () => { c.learnt = 0; if (c.startLearn()) done = 'yes'; },
      mode: () => { if (c.learning) c.learning = null; this.screen.back(); },
    });
  }

  // ---- The safety processor's, eight letters across. ----

  watching() {
    const g = () => this.computer.guard;
    return {
      lines: () => (g().trip ? ['Fault', g().trip] : ['Safety', 'OK']),
      enter: () => this.guardMenu(),
      mode: () => this.guardMenu(),
    };
  }
  guardMenu() {
    const c = this.computer, g = () => c.guard, { guard: d } = this, show = (items, options) => d.open(d.list(items, options));
    show(() => [
      { text: 'Pls Cnt', pick: () => show(() => [{ text: 'Pls Cnt' }, { text: String(g().count || 0) }], { read: true }) },
      { text: 'Car Spd', pick: () => show(() => [{ text: 'Car Spd' }, { text: `${Math.abs(g().speed).toFixed(0)} fpm` }], { read: true }) },
      { text: 'Service', pick: () => show(() => [{ text: 'Service' }, { text: c.service === 'inspection' ? 'INS' : c.service === 'access' ? 'Access' : 'Auto' }], { read: true }) },
      { text: 'Adj Var', pick: () => show(() => Object.entries(Guard.Variables).map(([key, v]) => ({ text: v.name, pick: () => d.open(d.edit(v.name, { ...v, unit: '' }, () => g().v[key], (value) => g().adjust(key, value))) }))) },
      { text: 'Inp/Out', pick: () => show(() => [...['SS', 'GS', 'DLT', 'DLM', 'DLB', 'UTS', 'DTS', 'DZ', 'INS'].map((name) => ({ text: `${name.padEnd(4)} =${+!!c.io[name]}` })), { text: `SFC  =${+!g().trip}` }], { read: true }) },
      { text: 'Lim Vel', pick: () => show(() => ['UTS', 'DTS'].flatMap((name) => [{ text: `${name} fpm` }, { text: g().at[name] ? g().at[name].toFixed(0) : 'none yet' }]), { read: true }) },
      { text: 'Faults', pick: () => show(() => (g().faults.length ? g().faults.map((f) => ({ text: f.name })) : [{ text: 'None' }]), { read: true }) },
      { text: 'ClrFlts', pick: () => { g().faults = []; d.home(); } },
      { text: 'Reset', pick: () => { g().trip = ''; d.home(); } },
    ]);
  }
}

// The drive's keypad: a number for a function, and then what is in it.
class Keypad {
  // It tunes itself only if it may: with the car standing, on inspection.
  constructor(drive, may, wake) {
    const { Functions, Displays, Commands } = drive.constructor;
    Object.assign(this, { drive, Functions, Displays, Commands });
    this.may = may;
    this.wake = wake;
    this.numbers = [...Object.keys(Functions), ...Object.keys(Displays), ...Object.keys(Commands)].map(Number).sort((a, b) => a - b);
    this.number = 611;
    this.data = true;
    this.at = 0;
    this.said = '';
  }
  // The letters on it, and in words what they are.
  get shown() {
    const { drive: d, number: n, Functions, Displays, Commands } = this;
    if (!d.live) return { text: '', name: '', data: false };
    const f = Functions[n], s = Displays[n], name = f ? f.name : s ? s.name : Commands[n];
    if (d.fault && !this.data) return { text: d.fault === 'Field Loss' ? 'F 905' : 'FAULT', name: `Drive fault: ${d.fault.toLowerCase()}`, data: true };
    if (!this.data) return { text: String(n), name, data: false };
    if (f) return { text: d.p[f.key].toFixed(f.places), name, unit: f.unit, data: true };
    if (s) return { text: s.of(d).toFixed(s.places).replace(/^-(0(\.0*)?)$/, '$1'), name, unit: s.unit, data: true };
    if (n === 800) { const fault = d.faults[this.at]; return { text: fault ? String(this.at + 1) : 'none', name: fault ? fault.name : 'No faults', data: true }; }
    return { text: d.tuning ? 'tESt' : this.said || 'Go', name: d.tuning ? 'Tuning itself' : this.said === 'no' ? 'Only on inspection, with the car stopped' : this.said ? name : `${name}: press ENTER`, data: true };
  }
  press(button) {
    const { drive: d, number: n, numbers, Functions } = this;
    if (!d.live) return;
    const by = button === 'up' ? 1 : button === 'down' ? -1 : 0;
    if (button === 'reset') d.clear();
    else if (button === 'mode') { this.data = !this.data; this.said = ''; this.at = 0; }
    else if (button === 'enter') {
      if (!this.data) { this.data = true; this.said = ''; this.at = 0; }
      else if (n === 994) { d.save(); this.said = 'SAVEd'; }
      else if (n === 997) { if (this.may()) d.startTune(); else this.said = 'no'; }
      else this.data = false;
    } else if (!this.data) {
      this.number = numbers[(numbers.indexOf(n) + by + numbers.length) % numbers.length];
    } else if (Functions[n]) {
      // By more at a time, the bigger it is.
      const { key, places } = Functions[n], v = Math.abs(d.p[key]), least = 10 ** -places;
      d.adjust(n, d.p[key] + by * Math.max(least, 10 ** (Math.floor(Math.log10(Math.max(v, least))) - 1)));
    } else if (n === 800) {
      this.at = Math.min(Math.max(0, d.faults.length - 1), Math.max(0, this.at - by));
    }
    this.wake();
  }
}
