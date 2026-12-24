'use strict';

// The page: the building in three dimensions, the elevator's controls,
// readings and settings beside it, and the keys. The simulation works in SI;
// the page shows Imperial units, as the trade does in North America.
{
  const $ = (id) => document.getElementById(id);
  const make = (tag, props = {}, ...children) => {
    const e = Object.assign(document.createElement(tag), props);
    e.append(...children);
    return e;
  };

  const { Inch, Pound, Psi, Gallon, Gpm, Fpm } = Hydraulics;
  const number = (value, decimals = 0) => {
    const v = Math.abs(value) < 0.5 * 10 ** -decimals ? 0 : value;  // no minus sign on nothing
    return v.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  };
  const warmth = (celsius) => `${number(celsius * 1.8 + 32)} °F`;
  const feet = (meters) => {
    const inches = meters / Inch, whole = Math.trunc(Math.round(inches * 10) / 120), rest = Math.abs(inches - 12 * whole);
    return whole ? `${whole} ft ${number(rest, 1)} in.` : `${number(inches, 1)} in.`;
  };

  // Kept in this browser from one visit to the next, where it can be.
  const kept = (() => {
    const key = 'hydrolift';
    let all = {};
    try { all = JSON.parse(localStorage.getItem(key)) || {}; } catch { /* kept nowhere, then */ }
    return {
      get: (name, fallback) => (name in all ? all[name] : fallback),
      set(name, value) {
        all[name] = value;
        try { localStorage.setItem(key, JSON.stringify(all)); } catch { /* as above */ }
      },
    };
  })();
  const asked = new URLSearchParams(location.search);
  const Kinds = Entrance.all.map(({ key }) => key);
  const wanted = (name, from, fallback) => [asked.get(name), kept.get(name)].find((v) => from.includes(v)) || fallback;

  const lift = new Lift(wanted('doors', Kinds, 'center'), wanted('equipment', ['gal', 'otis'], 'gal'));
  const y = lift.hydraulics, relays = lift.controller;
  const show = { labels: kept.get('labels', true), phantom: kept.get('phantom', true), cab: kept.get('cab', true), walls: true, shadows: kept.get('shadows', true) };
  const toggleShow = (name) => {
    show[name] = !show[name];
    if (name !== 'walls') kept.set(name, show[name]);
    if (name === 'shadows') sharpen();
    refresh();
  };

  // Drawn as sharply as the screen shows, until that proves too much.
  let sharpen = () => {};

  const canvas = $('scene'), overlay = $('labels');
  let renderer, building, camera;
  // Each kind of doors has a building of its own, built when first wanted.
  const buildings = new Map();
  const setBuilding = () => {
    const kind = lift.car.entrance;
    if (building?.kind === kind) return;
    if (!buildings.has(kind)) buildings.set(kind, new Building(kind));
    building = buildings.get(kind);
    if (camera) camera.building = building;
  };
  try {
    renderer = new Renderer(canvas);
    setBuilding();
    const { frame } = building;
    renderer.room = { middle: [frame.middle[0], frame.middle[1], 0.6], radius: Math.hypot(frame.wide, frame.high) * 0.95, deep: 12, whole: 12, beyond: 14 };
    camera = new Viewer(building);
  } catch (error) {
    console.error(error);
    $('broken').hidden = false;
  }
  // Other doors or another interlock, kept for the next visit.
  const fit = (kind, equipment) => {
    lift.fit(kind, equipment);
    kept.set('doors', kind);
    kept.set('equipment', equipment);
  };

  // ---- The panel beside it. ----

  const c = () => lift.contacts, m = () => lift.car, trip = () => lift.last, s = () => y.settings;
  const Lamps = [
    ['Safety', 'Safety string: the stop switches and the top final limit', 'green', () => c().SAF],
    ['Locks', 'Hoistway door interlocks, both landings', 'green', () => c().IL],
    ['Gate', 'Car gate switch', 'green', () => c().CG],
    ['Zone', 'Door zone', 'blue', () => c().DZ],
    ['Pump', 'The pump motor’s line contactor', 'amber', () => c().M],
    ['Up', 'An up solenoid', 'amber', () => c().U || c().US],
    ['Down', 'A down solenoid', 'amber', () => c().D || c().DL],
  ];
  const off = (h) => (Math.abs(h) < 0.0004 ? 'level' : `${number(Math.abs(h) / Inch, 2)} in. ${h > 0 ? 'above' : 'below'}`);
  const Readings = {
    ride: [
      ['Car floor', () => (c()['1F'] || c()['2F'] ? off(y.h - Lift.Floors[lift.near]) : `${feet(y.h)} up`), () => (c()['1F'] || c()['2F']) && y.v === 0 && Math.abs(y.h - Lift.Floors[lift.near]) > 0.5 * Inch],
      ['Speed', () => { const v = y.v / Fpm; return Math.abs(v) < 0.05 ? '0 fpm' : `${number(Math.abs(v), Math.abs(v) < 20 ? 1 : 0)} fpm ${v > 0 ? 'up' : 'down'}`; }, () => Math.abs(y.v) > 130 * Fpm],
      ['Acceleration', () => `${number(y.a / 0.3048, 2)} ft/s²`],
      ['Releveled', () => `${lift.relevels} ${lift.relevels === 1 ? 'time' : 'times'}`],
    ],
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
      ['Motor', () => `${number((y.motorSpeed * 60) / (2 * Math.PI))} rpm, ${number(y.current)} A`, () => y.current > 1.3 * Hydraulics.RatedCurrent && relays.motor === 'delta'],
      ['Pump', () => `${number((y.shaft * 60) / (2 * Math.PI))} rpm${y.slipping && y.motor > 5 ? ', belts slipping' : ''}`, () => y.slipping && y.motor > 5],
    ],
    oil: [
      ['Oil', () => `${warmth(y.temperature)}, ${number(y.viscosity)} cSt`, () => y.temperature > 65.6],
      ['In the tank', () => `${number(y.inTank / Gallon)} gal`, () => y.starved],
      ['In the drip can', () => `${number(y.inCan / Gallon, 2)} gal`],
      ['Lost', () => `${number(y.lost / Gallon, 1)} gal`, () => y.lost > 0.05 * Gallon],
    ],
    doors: [
      ['Car door open', () => `${number(Math.max(0, m().car[0]) / Inch, 1)} in.`],
      ['Hoistway doors open', () => [0, 1].map((i) => number(Math.max(0, lift.at(i).hatch[0]) / Inch, 1)).join(' and ') + ' in.'],
      ['Interlocks', () => [0, 1].map((i) => { const d = lift.at(i); return `${['1st', '2nd'][i]} ${d.doorLock && d.hatchContact ? 'made' : 'open'}`; }).join(', ')],
      ['Clutch', () => (m().equipment === 'otis' ? (m().inZone ? 'on its rollers’ level' : 'clear of the landing') : m().inZone ? (m().clutch.locked ? 'zone lock caught' : 'in the unlocking zone') : 'zone lock set')],
    ],
  };
  // Sliders: what they set, from and to, and as shown.
  const lb = (v) => `${number(v / Pound)} lb`;
  const amount = (v) => (v < 0.005 ? 'none' : `${number(100 * v)}%`);
  const Sliders = {
    load: [
      ['load', 'In the car', 0, 1.25 * Hydraulics.Capacity, 'H', lb, () => s().load, (v) => lift.configure({ load: v })],
    ],
    oil: [
      ['temperature', 'Temperature', 5, 75, 'Q', warmth, () => y.temperature, (v) => lift.setTemperature(v)],
      ['tank', 'In the system', 0.05, 1.4, '', (v) => `${number((Hydraulics.TankOil * v) / Gallon)} gal`, () => s().tank, (v) => lift.configure({ tank: v })],
    ],
    fault: [
      ['packing', 'Packing leaks', 0, 1, '', amount, () => s().packing, (v) => lift.configure({ packing: v })],
      ['seat', 'Down valve’s seat leaks', 0, 1, '', amount, () => s().seat, (v) => lift.configure({ seat: v })],
      ['ground', 'Cylinder leaks into the ground', 0, 1, '', amount, () => s().ground, (v) => lift.configure({ ground: v })],
    ],
  };
  const setting = (name) => [() => lift.settings[name], (on) => lift.set(name, on)];
  const plumbing = (name) => [() => s()[name], (on) => lift.configure({ [name]: on })];
  const coil = (name) => [() => s().coils[name], (on) => lift.configure({ coils: { ...s().coils, [name]: on } })];
  const Switches = {
    fire: [['Smoke at the first floor', '', ...setting('smoke1')], ['Smoke at the second floor', '', ...setting('smoke2')]],
    safety: [
      ['Power (the disconnect)', 'P', ...setting('power')], ['Battery lowering unit', '', ...setting('battery')],
      ['Stop switch, in the car', 'S', ...setting('carStop')], ['Stop switch, car top', '', ...setting('topStop')], ['Stop switch, pit', '', ...setting('pitStop')],
      ['Shutoff valve open', '', ...plumbing('shutoff')], ['Rupture valve fitted', '', ...plumbing('rupture')],
    ],
    fault: [
      ['Pipe bursts', 'X', ...plumbing('burst')], ['Belts loose', '', ...plumbing('belts')], ['Check valve held open by dirt', '', ...plumbing('check')],
      ['U solenoid’s coil open', '', ...coil('U')], ['US solenoid’s coil open', '', ...coil('US')], ['D solenoid’s coil open', '', ...coil('D')], ['DL solenoid’s coil open', '', ...coil('DL')],
    ],
    doors: [
      ['Light curtain', 'E', ...setting('lightCurtain')],
      ['Grit in the hoistway doors’ sills', '', () => m().settings.debris, (on) => doorFault('debris', on)],
      ['Gummed-up lock pivots', '', () => m().settings.stickyLock, (on) => doorFault('stickyLock', on)],
    ],
  };
  const doorFault = (name, on) => {
    for (const d of [lift.car, lift.far]) d.configure({ ...d.settings, [name]: on });
    lift.wake();
  };
  const obstruct = (what) => { lift.car.setObstruction ? lift.car.setObstruction(what) : (lift.car.obstruction = what); lift.wake(); };
  const Places = [
    ['whole', 'Whole', '0'], ['car', 'Car', '5'], ['doors', 'Operator', '6'], ['top', 'Car top', '7'], ['switches', 'Switches', 'N'], ['landing', 'Landing', '8'], ['pit', 'Pit', '9'], ['jack', 'Jack', 'J'],
    ['unit', 'Power unit', 'W'], ['valve', 'Valve', 'Y'], ['controller', 'Controller', 'G'],
  ];
  const Shortcuts = [
    ['1, 2', 'Car calls to the first and second floors'], ['3, 4', 'Hall calls: up from the first floor, down from the second'], ['O', 'Hold: door open button'], ['C', 'Hold: door close button'],
    ['S', 'Stop switch in the car'], ['P', 'Power on or off'], ['M', 'Hold: lower the car by hand at the valve'], ['↑ ↓', 'Hold: run up or down, on inspection or hoistway access'],
    ['I', 'Next operation: automatic, independent, inspection, access'], ['H', '250 lb more in the car (Shift: less)'], ['Q', 'Warmer oil (Shift: colder)'], ['X', 'Burst the pipe, or mend it'], ['E', 'Light curtain on or off'], ['B', 'Put a hand, a force gauge or nothing in the doorway'],
    ['K, L', 'Hold: the key in the hoistway door where the car is, and pry it'],
    ['Backspace', 'Clear the faults, and leave the rest as it is'], ['R', 'Reset everything'], ['Space', 'Pause or resume'], ['T', 'Slow motion'], ['F', 'Keep the view with the car, or not'],
    ['A', 'Part labels on or off'], ['V', 'See through the car door, cab, tank and cylinder, or not'], ['U', 'Cab shown or hidden'], ['Z', 'Walls shown or hidden'], ['D', 'Shadows on or off: off is easier on the graphics card'],
    ['0', 'The whole elevator (or double-click)'], ['5 to 9', 'Look at the car, its door operator, its top, the landing, the pit'], ['J, N', 'Look at the jack, the hoistway switches'], ['W, Y', 'Look at the power unit, its valve'], ['G', 'Look at the controller'],
    ['+ −', 'Zoom in, out (or scroll, toward the pointer)'], ['F1, ?', 'Show or hide these keys'],
  ];

  // Whatever the page shows of the elevator, each written only when it
  // changes.
  const live = [];
  const bind = (read, write) => {
    let last;
    live.push(() => {
      const v = read();
      if (v !== last) write((last = v));
    });
  };
  const text = (source, element) => {
    if (typeof source === 'function') bind(source, (v) => { element.textContent = v; });
    else element.textContent = source;
    return element;
  };
  const key = (k) => make('kbd', { textContent: k });

  for (const [name, title, tone, on] of Lamps) {
    const lamp = make('span', { className: `lamp ${tone}`, textContent: name, title });
    bind(on, (v) => lamp.classList.toggle('on', !!v));
    bind(() => `${title}: ${on() ? 'on' : 'off'}`, (v) => lamp.setAttribute('aria-label', v));
    $('lamps').append(lamp);
  }
  for (const [where, rows] of Object.entries(Readings))
    for (const [label, value, warn] of rows) {
      const dd = text(value, make('dd'));
      if (warn) bind(() => !!warn(), (on) => dd.classList.toggle('warn', on));
      $(`${where}-readings`).append(make('div', {}, make('dt', { textContent: label }), dd));
    }
  for (const [where, rows] of Object.entries(Switches))
    for (const [label, hint, read, write] of rows) {
      const box = make('input', { type: 'checkbox', role: 'switch', onchange: () => write(box.checked) });
      bind(() => !!read(), (on) => { box.checked = on; });
      $(`${where}-switches`).append(make('label', { className: 'switch' }, box, make('span', { textContent: label }), key(hint)));
    }

  // A slider, which the arrow keys move by its step, or with Shift a finer
  // one. What lies either way can stand at its ends.
  const slider = (id, label, lo, hi, step, fine, shown, get, set, hint = '', ends = null) => {
    const input = make('input', { type: 'range', min: lo, max: hi, step: 'any', id: `set-${id}`, oninput: () => set(Number(input.value)) });
    input.addEventListener('keydown', (e) => {
      const way = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
      if (!way) return;
      e.preventDefault();
      set(Math.min(hi, Math.max(lo, get() + way * (e.shiftKey ? fine : step))));
    });
    bind(() => Math.round((get() - lo) / (hi - lo) * 1000), () => { input.value = get(); });
    const value = text(() => shown(get()), make('output', { htmlFor: input.id }));
    bind(() => value.textContent, (v) => input.setAttribute('aria-valuetext', v));
    return make('div', { className: 'slider' }, make('label', { htmlFor: input.id }, ...[label].flat()), value,
                ends ? make('div', { className: 'ends' }, make('span', { textContent: ends[0], ariaHidden: 'true' }), input, make('span', { textContent: ends[1], ariaHidden: 'true' })) : input,
                ...(hint ? [make('span', { className: 'hint' }, key(hint), ' more, ', key(`Shift+${hint}`), ' less')] : []));
  };
  for (const [where, rows] of Object.entries(Sliders))
    for (const [name, label, lo, hi, hint, shown, get, set] of rows)
      $(`${where}-sliders`).append(slider(name, label, lo, hi, (hi - lo) / 40, (hi - lo) / 200, shown, get, set, hint));
  const fraction = (turns) => {
    const eighths = Math.round(turns * 8), whole = Math.floor(eighths / 8), part = ['', '⅛', '¼', '⅜', '½', '⅝', '¾', '⅞'][eighths % 8];
    return `${whole || !part ? whole : ''}${part}`;
  };
  const What = {
    BPS: 'how much the pump sends back with neither up solenoid in: too few turns out and the car starts with a jump', UA: 'out for a quicker start', UT: 'out to slow down sooner to leveling speed', UL: 'out for faster leveling', US: 'out for a quicker stop',
    RELIEF: 'in for more pressure before oil goes back over the relief', D: 'out for a faster run down', DL: 'out for faster leveling', DT: 'out to slow down sooner to leveling speed', DA: 'out for a quicker start', DS: 'out for a quicker stop',
  };
  for (const [name, a] of Object.entries(Hydraulics.Adjusters)) {
    const row = slider(`turn-${name}`, [make('b', { textContent: name }), a.name], 0, a.most, 0.5, 0.125, (turns) => (turns < 1 / 16 ? 'seated' : `${fraction(turns)} out`),
                       () => y.turns[name], (v) => lift.turn(name, Math.round(v * 8) / 8), '', ['↻ in', 'out ↺']);
    row.title = `${a.name}: ${What[name]}`;
    $(`${a.side}-adjusters`).append(row);
  }
  $('factory').onclick = () => { for (const [name, a] of Object.entries(Hydraulics.Adjusters)) lift.turn(name, a.turns); };

  for (const [name, label, hint] of Places) {
    const b = make('button', { type: 'button', textContent: label, title: `${label} (${hint})`, onclick: () => goTo(name) });
    $('places').append(b);
  }
  const goTo = (name) => {
    if (!camera) return;
    camera.follow(y.h);
    if (name === 'whole') camera.whole();
    else camera.go(name, lift);
    refresh();
  };
  const ride = () => { if (camera) { camera.riding = !camera.riding; refresh(); } };
  $('ride').onclick = ride;
  bind(() => !!camera?.riding, (on) => $('ride').setAttribute('aria-pressed', on));

  // The relays, as they stand in the cabinet.
  const force = (r) => { relays.force(r.name, { '': 'out', out: 'in', in: '' }[r.forced]); lift.wake(); };
  let shownRelay = null;
  for (const row of [...relays.rows, relays.contactors]) {
    const line = make('div');
    for (const r of row) {
      const b = make('button', { type: 'button', textContent: r.name, title: r.title, onclick: () => force(r) });
      b.onpointerenter = b.onfocus = () => { shownRelay = r; refresh(); };
      bind(() => r.in, (on) => b.classList.toggle('in', on));
      bind(() => r.forced, (how) => { if (how) b.dataset.forced = how; else delete b.dataset.forced; });
      bind(() => `${r.name}, ${r.title}: ${r.in ? 'in' : 'out'}${r.forced ? `, held ${r.forced}` : ''}`, (v) => b.setAttribute('aria-label', v));
      line.append(b);
    }
    $('relays').append(line);
  }
  text(() => {
    const r = shownRelay;
    if (!r) return 'Click a relay to block it out, again to hold it in, and again to free it.';
    const state = r.forced ? `${r.forced === 'in' ? 'Held in' : 'Blocked out'} by hand` : r.in ? 'In' : 'Out';
    return `${r.name}: ${r.title}. ${state}${r.timer && r.fed !== r.in ? `, timing (${number(r.wait, 1)} s)` : ''}, pulled in ${number(r.operations)} ${r.operations === 1 ? 'time' : 'times'}. Click to ${{ '': 'block it out', out: 'hold it in', in: 'free it' }[r.forced]}.`;
  }, $('relay-note'));
  $('free').onclick = () => { for (const r of relays.relays) r.forced = ''; lift.wake(); };
  bind(() => relays.forced.length === 0, (none) => { $('free').disabled = none; });

  // Buttons pressed, and those held down. Those that are on the elevator light
  // as they do there.
  for (const b of document.querySelectorAll('[data-press]')) {
    b.onclick = () => lift.press(b.dataset.press);
    bind(() => lift.lit(b.dataset.press), (on) => b.setAttribute('aria-pressed', on));
  }
  for (const b of document.querySelectorAll('[data-hold]')) {
    const what = b.dataset.hold, hold = (on) => lift.hold(what, on);
    b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); hold(true); });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) b.addEventListener(type, () => hold(false));
    b.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); hold(true); } });
    b.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') hold(false); });
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    bind(() => (b.classList.contains('lights') ? lift.lit(what) : !!lift.held[what]), (on) => b.setAttribute('aria-pressed', on));
  }
  for (const b of document.querySelectorAll('[data-show]')) {
    b.onclick = () => toggleShow(b.dataset.show);
    bind(() => show[b.dataset.show], (on) => b.setAttribute('aria-pressed', on));
  }

  for (const name of ['mode', 'fire', 'fire2']) {
    $(name).onchange = (e) => lift.set(name, e.target.value);
    bind(() => lift.settings[name], (v) => { $(name).value = v; });
  }
  bind(() => c().IN || c().AC, (on) => { for (const b of $('by-hand').children) b.disabled = !on; });
  const ModeNotes = {
    auto: 'Calls are answered from the car and both landings.',
    independent: 'Only car calls are answered. The doors stay open; hold Close until they are shut.',
    inspection: 'The car goes only while Up or Down is held at its top, with every door shut. It runs no slower than the valve has it.',
    access1: 'Pry the first floor’s door open, or bring the car there with its doors open, and hold Up: the car moves with the doors open until its apron clears the opening.',
    access2: 'With the second floor’s door open, hold Down: the car moves with the doors open until its top is at the floor.',
  };
  text(() => ModeNotes[lift.settings.mode], $('mode-note'));
  text(() => {
    if (c().F2) return 'Phase II: a firefighter in the car. Hold Open or Close the whole way; let go early and the doors go back.';
    if (c().FS) return `Phase I: the car has gone to the ${c().FA ? 'second' : 'first'} floor and waits there with its doors open. Turn the phase II key to run it from the car.`;
    return 'Turn the phase I key, or set off a smoke detector, and the car is recalled to the first floor, or to the second if the smoke is at the first.';
  }, $('fire-note'));
  text(() => (Math.abs(lift.boarding) > 1 ? (m().car[0] > 0.6 * m().entrance.travel ? 'Loading…' : 'The load changes when the doors are open.') : ''), $('boarding'));
  text(() => {
    const t = trip();
    if (!t || !t.reached || t.levelAt === null || t.inspection) return 'Run the car and its ride is measured here, as one would to adjust the valve.';
    if (t.levelAt > 7 * Inch) return `It leveled a long way: turn ${t.way > 0 ? 'UT' : 'DT'} in, or let the oil warm.`;
    if (t.levelAt < 2 * Inch) return `It was barely down to leveling speed: turn ${t.way > 0 ? 'UT' : 'DT'} out.`;
    return 'The usual aim is 4 to 6 in. of leveling, at 10 to 12 fpm.';
  }, $('trip-note'));

  $('entrance').onchange = (e) => fit(e.target.value, m().equipment);
  bind(() => m().entrance.key, (v) => { $('entrance').value = v; });
  $('equipment').onchange = (e) => fit(m().entrance.key, e.target.value);
  bind(() => m().equipment, (v) => { $('equipment').value = v; });
  $('obstruction').onchange = (e) => obstruct(e.target.value);
  bind(() => m().obstruction, (v) => { $('obstruction').value = v; });

  bind(() => (lift.paused ? 'Paused' : lift.slow ? 'Slow motion' : ''), (v) => { $('pace').textContent = v; });
  bind(() => lift.paused, (on) => $('pause').setAttribute('aria-pressed', on));
  bind(() => lift.slow, (on) => $('slow').setAttribute('aria-pressed', on));
  const pause = () => lift.setPaused(!lift.paused), slowly = () => lift.setSlow(!lift.slow);
  const reset = () => { lift.restore(); obstruct('none'); };
  $('pause').onclick = pause;
  $('slow').onclick = slowly;
  $('reset').onclick = reset;
  text(() => lift.status[0], $('status'));
  bind(() => lift.status[1], (v) => { $('status').className = v; });
  bind(() => Math.round((1000 * Math.min(1, Math.max(0, y.h / Hydraulics.Rise)))), (v) => { $('travel').style.transform = `scaleX(${v / 1000})`; });

  // What is wrong, and all of it put right.
  const wrong = () => lift.faults, clear = () => lift.clearFaults();
  $('clear').onclick = clear;
  bind(() => wrong().length > 0, (any) => { $('clear').disabled = !any; $('wrong').classList.toggle('any', any); });
  bind(() => wrong().join(', '), (all) => {
    const names = wrong(), few = names.length > 3 ? [...names.slice(0, 2), `and ${names.length - 2} more`] : names;
    $('fault-list').textContent = all ? few.join(', ').replace(', and', ' and').replace(/^./, (a) => a.toUpperCase()) : 'No faults';
    $('fault-list').title = names.length > 3 ? all : '';
  });

  // The panel's pages, of which the one last open is kept.
  const tabs = [...$('tabs').children], pageOf = (tab) => tab.id.slice(4);
  const turnTo = (page) => {
    for (const tab of tabs) {
      const on = pageOf(tab) === page;
      tab.setAttribute('aria-selected', on);
      tab.tabIndex = on ? 0 : -1;
      $(`page-${pageOf(tab)}`).hidden = !on;
    }
    kept.set('page', page);
    // Where the whole panel scrolls, or the window with it, to the page's top.
    const past = $('tabs').getBoundingClientRect().bottom - $(`page-${page}`).getBoundingClientRect().top;
    if (past > 1) for (const e of [$('panel'), document.scrollingElement]) e.scrollTop -= past;
  };
  tabs.forEach((tab, i) => {
    tab.onclick = () => turnTo(pageOf(tab));
    tab.addEventListener('keydown', (e) => {
      const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      const next = tabs[(to + tabs.length) % tabs.length];
      turnTo(pageOf(next));
      next.focus();
    });
  });
  turnTo(wanted('page', tabs.map(pageOf), 'run'));

  // A button clicked gives the keyboard back to the elevator.
  document.addEventListener('click', (e) => { if (e.detail > 0) e.target.closest('button, .switch')?.querySelector('input')?.blur(); if (e.detail > 0) e.target.closest('button')?.blur(); });
  document.addEventListener('change', (e) => { if (e.target.matches('select, input[type=checkbox]')) e.target.blur(); });

  const help = $('help');
  $('keys').append(...Shortcuts.map(([k, action]) => make('div', {}, make('dt', {}, ...k.split(' ').map((w) => (w === 'to' ? ' to ' : key(w.replace(',', ''))))), make('dd', { textContent: action }))));
  const toggleHelp = () => (help.open ? help.close() : help.showModal());
  $('help-open').onclick = toggleHelp;
  help.addEventListener('click', (e) => { if (e.target === help) help.close(); });

  // ---- The keys. ----

  const Modes = ['auto', 'independent', 'inspection', 'access1', 'access2'], Things = ['none', 'hand', 'gauge'];
  const next = (list, v) => list[(list.indexOf(v) + 1) % list.length];
  const flip = (name) => () => lift.set(name, !lift.settings[name]);
  const Keys = {
    1: () => lift.press('car1'), 2: () => lift.press('car2'), 3: () => lift.press('hall1'), 4: () => lift.press('hall2'),
    s: flip('carStop'), p: flip('power'), e: flip('lightCurtain'), x: () => lift.configure({ burst: !s().burst }), i: () => lift.set('mode', next(Modes, lift.settings.mode)),
    h: (e) => lift.configure({ load: Math.min(1.25 * Hydraulics.Capacity, Math.max(0, s().load + (e.shiftKey ? -250 : 250) * Pound)) }),
    q: (e) => lift.setTemperature(Math.min(75, Math.max(5, y.temperature + (e.shiftKey ? -5 : 5) / 1.8))), b: () => obstruct(next(Things, m().obstruction)),
    backspace: clear, r: reset, ' ': pause, t: slowly, f: ride, a: () => toggleShow('labels'), v: () => toggleShow('phantom'), u: () => toggleShow('cab'), z: () => toggleShow('walls'), d: () => toggleShow('shadows'),
    '+': () => zoomBy(1 / 1.5), '=': () => zoomBy(1 / 1.5), '-': () => zoomBy(1.5), '?': toggleHelp, f1: toggleHelp,
    ...Object.fromEntries(Places.map(([name, , k]) => [k.toLowerCase(), () => goTo(name)])),
  };
  const Held = { o: () => 'doorOpen', c: () => 'doorClose', m: () => 'manual', arrowup: () => 'up', arrowdown: () => 'down', k: () => `key${lift.near + 1}`, l: () => `pry${lift.near + 1}` };
  const holding = {};
  // These may be held down to go on.
  const Repeats = new Set(['h', 'q', '+', '=', '-']);
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (help.open && k !== '?' && k !== 'f1') return;
    // A control with the keyboard keeps the keys it works by.
    if (e.target.matches?.('select') || (e.target.matches?.('button, input') && [' ', 'enter', 'arrowup', 'arrowdown', 'home'].includes(k))) return;
    if (Held[k]) {
      if (k.startsWith('arrow') && !(c().IN || c().AC)) return;
      if (!e.repeat) lift.hold((holding[k] = Held[k]()), true);
    } else if (Keys[k]) {
      if (!e.repeat || Repeats.has(k)) Keys[k](e);
    } else {
      return;
    }
    e.preventDefault();
  });
  document.addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    if (holding[k]) { lift.hold(holding[k], false); delete holding[k]; }
  });
  addEventListener('blur', () => lift.release());

  // ---- The view: drag to turn it, scroll to zoom toward the pointer. ----

  let ratio = 1, width = 0, height = 0, sharpness = 1;
  let keepUp = () => {};
  const zoomBy = (factor) => { camera?.zoom(factor, camera.goal.target); refresh(); };
  if (camera) {
    const fitView = () => {
      const r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) return;
      ratio = Math.min(2, devicePixelRatio || 1);
      ({ width, height } = r);
      for (const [e, scale] of [[canvas, ratio * sharpness], [overlay, ratio]]) {
        e.width = Math.round(width * scale);
        e.height = Math.round(height * scale);
      }
      camera.resize(width / height, ($('bar').offsetTop + $('bar').offsetHeight) / height, building.frame);
      refresh();
    };
    new ResizeObserver(fitView).observe(canvas);
    // Where drawing can't keep up, it is drawn less sharply. (A page out of
    // sight runs far slower still, which is no sign of that.)
    let late = 0, seen = 0;
    keepUp = (seconds) => {
      if (seconds > 0.1) return;
      ++seen;
      late += seconds > 0.027;
      if (seen < 45) return;
      if (late > 30 && ratio * sharpness > 0.75) {
        sharpness *= 0.8;
        fitView();
      }
      late = seen = 0;
    };
    // With no shadows to draw it may keep up after all.
    sharpen = () => {
      late = seen = 0;
      if (show.shadows || sharpness === 1) return;
      sharpness = 1;
      fitView();
    };

    const at = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    // What is under the pointer; where there is nothing, as deep as what is
    // being looked at.
    const under = ([px, py]) => {
      const k = canvas.width / width;
      const p = renderer.pick(building.root, camera, px * k, py * k, show.phantom);
      if (p) return p;
      const ray = renderer.ray(camera, px * k, py * k), eye = camera.eye;
      const forward = camera.target.map((t, i) => (t - eye[i]) / camera.distance);
      const along = camera.distance / ray.reduce((sum, v, i) => sum + v * forward[i], 0);
      return ray.map((v, i) => eye[i] + v * along);
    };
    const perPixel = () => (2 * camera.distance * Math.tan(Renderer.FieldOfView / 2)) / height;

    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const steps = (e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY) / 100;
      camera.zoom(1.25 ** Math.min(4, Math.max(-4, steps)), steps < 0 ? under(at(e)) : null);
      refresh();
    }, { passive: false });

    const fingers = new Map();
    let pinch = null;
    const spread = () => {
      const [a, b] = [...fingers.values()];
      return { middle: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], wide: Math.hypot(a[0] - b[0], a[1] - b[1]) };
    };
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      fingers.set(e.pointerId, at(e));
      pinch = fingers.size === 2 ? spread() : null;
      canvas.classList.add('dragging');
    });
    canvas.addEventListener('pointermove', (e) => {
      const from = fingers.get(e.pointerId);
      if (!from) return;
      const to = at(e);
      fingers.set(e.pointerId, to);
      if (fingers.size === 1) {
        const dx = to[0] - from[0], dy = to[1] - from[1];
        if (e.buttons & 6 || e.shiftKey) camera.pan(dx * perPixel(), -dy * perPixel());
        else camera.orbit(dx * 0.006, dy * 0.006);
      } else if (fingers.size === 2 && pinch) {
        const now = spread();
        camera.pan((now.middle[0] - pinch.middle[0]) * perPixel(), -(now.middle[1] - pinch.middle[1]) * perPixel());
        if (now.wide > 10) camera.zoom(pinch.wide / now.wide, under(now.middle));
        pinch = now;
      }
      refresh();
    });
    for (const type of ['pointerup', 'pointercancel'])
      canvas.addEventListener(type, (e) => {
        fingers.delete(e.pointerId);
        pinch = null;
        if (!fingers.size) canvas.classList.remove('dragging');
      });
    canvas.addEventListener('dblclick', () => goTo('whole'));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
    canvas.addEventListener('webglcontextrestored', () => { renderer.start(); refresh(); });
  }

  // ---- Drawing. ----

  // The page's colors, light or dark, as the view needs them.
  let theme;
  const readTheme = () => {
    // Asked of an element, since a variable's own value is not yet a color.
    const swatch = make('i');
    document.body.append(swatch);
    const get = (name) => {
      swatch.style.color = `var(${name})`;
      return getComputedStyle(swatch).color;
    };
    const rgb = (name) => get(name).match(/[\d.]+/g).slice(0, 3).map((v) => v / 255);
    theme = {
      top: rgb('--sky'), bottom: rgb('--ground'), edge: [...rgb('--phantom'), 0.75],
      labels: { text: get('--ink'), halo: get('--halo'), car: get('--blue'), made: get('--green'), open: get('--red') },
    };
    swatch.remove();
  };

  let due = 0, last = 0, moving = false;
  function refresh() {
    if (!due) {
      last = performance.now();
      due = requestAnimationFrame(tick);
    }
  }
  function tick(now) {
    due = 0;
    const seconds = Math.max(0, (now - last) / 1000);
    last = now;
    lift.frame(seconds);
    camera?.follow(y.h);
    const easing = camera ? camera.ease(Math.min(seconds, 0.05)) : false;
    paint();
    if (moving) keepUp(seconds);
    moving = lift.running || easing;
    if (moving) due = requestAnimationFrame(tick);
  }

  // The names for whatever is being looked at.
  function labelsFor() {
    const { target, distance, eye } = camera, [x, h, z] = target, { room } = building;
    if (distance > 8.5) return building.labels(lift);
    if (x < room.x1 + 0.1) {
      const { cx, half } = room.cabinet;
      if (distance < 3.2 && x > cx - half - 0.1 && h > 0.6) return room.cabinetLabels(lift);
      if (distance < 1.3 && Math.hypot(x - room.valveAt[0], h - room.valveAt[1]) < 0.35) return room.valveLabels(lift);
      return room.labels(lift);
    }
    if (h < -1.4) return building.labels(lift);
    if (h < -0.2) return building.pitLabels(lift);
    if (x < building.rails[0] + 0.3 && distance < 3) return building.switchLabels(lift, target);
    // On the car, the floor it goes by itself; else whichever is looked at.
    const onCar = h > y.h - 0.3 && h < y.h + Cab.Height + 0.6;
    const floor = onCar ? lift.near : Math.abs(h - Hydraulics.Rise - 1.2) < Math.abs(h - 1.2) ? 1 : 0, low = Lift.Floors[floor], here = floor === lift.near;
    if (z > 0.55 && h - y.h > Cab.Height - 0.1 && distance < 6) return building.topLabels(lift);
    if (!here) return [];
    const landing = eye[2] < -0.3;
    return building.scenes[floor].labels(lift.doorsAt(floor), { close: distance < 1.6, landing, above: camera.now.rise > 0.7, walls: show.walls, cab: show.cab, hidden: !show.phantom && eye[2] > Scene.CarDoorFace })
      .filter(({ text: t }) => t !== 'car operating panel').map((l) => ({ ...l, at: [l.at[0], l.at[1] + low, l.at[2]] }));
  }

  function paint() {
    for (const update of live) update();
    if (!camera || !width) return;
    setBuilding();
    building.pose(lift, { ...show, eye: camera.eye });
    renderer.draw(building.root, camera, { phantom: show.phantom, shadows: show.shadows, ...theme });
    const view = renderer.view(camera, canvas.width, canvas.height);
    const project = (p) => {
      const q = Matrix.apply(view, p);
      return q[3] > 0 ? [((q[0] / q[3] + 1) / 2) * width, ((1 - q[1] / q[3]) / 2) * height] : null;
    };
    drawLabels(overlay.getContext('2d'), show.labels ? labelsFor() : [], project, { width, height, ratio, colors: theme.labels });
    $('hint').textContent = camera.zoomed ? 'Drag to turn · right-drag to slide · scroll to zoom · double-click for the whole elevator'
                                          : 'Drag to turn it · scroll to zoom in on a part · 1 and 2 send the car · F1 for the keys';
  }

  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { readTheme(); refresh(); });
  new MutationObserver(() => { readTheme(); refresh(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
  readTheme();
  lift.onchange = refresh;

  // ?load=1500&temp=60&call=car2&after=12&look=valve starts there and stops,
  // for a link or a screenshot. ?set=mode:inspection,pitStop:1 has settings of
  // the elevator, and ?with=burst:1 of its hydraulics.
  const pairs = (name) => (asked.get(name) || '').split(',').filter(Boolean).map((p) => p.split(':')).map(([k, v]) => [k, v === '1' ? true : v === '0' ? false : Number.isNaN(Number(v)) ? v : Number(v)]);
  for (const name of ['labels', 'phantom', 'walls', 'cab', 'shadows']) if (asked.has(name)) show[name] = asked.get(name) !== '0';
  if (asked.has('load')) { lift.configure({ load: Math.min(1.25 * Hydraulics.Capacity, Math.max(0, Number(asked.get('load')) * Pound || 0)) }); lift.reset(); }
  if (asked.has('temp')) lift.setTemperature((Math.min(170, Math.max(40, Number(asked.get('temp')) || 95)) - 32) / 1.8);
  for (const [k, v] of pairs('set')) if (k in Lift.settings()) lift.set(k, v);
  for (const [k, v] of pairs('with')) if (k in Hydraulics.defaults()) lift.configure({ [k]: v });
  for (const name of (asked.get('call') || '').split(',')) if (name in Lift.CallRelays) lift.press(name);
  if (asked.has('after')) { lift.advance(Math.min(120, Math.max(0, Number(asked.get('after')) || 0))); lift.setPaused(true); }
  if (camera) {
    const settle = () => {
      camera.follow(y.h);
      if (Places.some(([name]) => name === asked.get('look') && name !== 'whole')) camera.go(asked.get('look'), lift);
      if (asked.has('at')) Object.assign(camera.goal, { target: asked.get('at').split(',').map(Number), distance: Number(asked.get('distance')) || 2 });
      for (const k of ['turn', 'rise']) if (asked.has(k)) camera.goal[k] = Number(asked.get(k)) || 0;
      camera.now = camera.copy(camera.goal);
    };
    settle();
    // Again once the view has its size.
    requestAnimationFrame(() => requestAnimationFrame(() => { settle(); refresh(); }));
  }
  refresh();

  // For the tests, and for looking into it from the console.
  window.elevator = { lift, camera, renderer, show, paint, goTo, get building() { return building; } };
}
