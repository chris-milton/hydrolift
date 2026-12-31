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
  const wanted = (name, from, fallback) => [asked.get(name), kept.get(name)].find((v) => from.includes(v)) || fallback;

  // Each elevator with either kind of controller. The two-speed one has only relays, and
  // the one with no machine room only a computer.
  const Desks = { hydraulic: { relay: HydraulicDesk, computer: HydraulicComputerDesk }, traction: { relay: TractionDesk, computer: TractionComputerDesk }, twospeed: { relay: TwoSpeedDesk }, mrl: { computer: MrlDesk } }, desks = {};
  // How many floors each has, whichever its controller.
  const Stops = { hydraulic: Hydraulics.Stops, traction: Traction.Stops, twospeed: Traction.Stops, mrl: MrlDesk.Stops }, floors = {};
  const mayHave = (name, n) => Number.isInteger(n) && n >= Stops[name].least && n <= Stops[name].most;
  // What else there is to choose of each: its motor's size, or its selector.
  const chosen = {};
  for (const [name, { relay: { Options } = {} }] of Object.entries(Desks)) if (Options) { const { ask, of } = Options; chosen[name] = [asked.get(ask), kept.get('options', {})?.[name]].find((v) => of.some(([key]) => key === v)) || of[0][0]; }
  for (const name of Object.keys(Desks)) floors[name] = [Number(kept.get('floors', {})?.[name]), Stops[name].set].find((n) => mayHave(name, n));
  // The one chosen, its side of the page, and what is drawn of it. The others,
  // once they have been looked at, wait as they were left.
  let desk, lift, places;
  // Relays or a computer, as last asked for: it is kept for the next elevator, though
  // this one may have only the other.
  let controlled = 'relay';

  const show = { labels: kept.get('labels', true), phantom: kept.get('phantom', true), cab: kept.get('cab', true), walls: true, shadows: kept.get('shadows', true) };
  const toggleShow = (name) => {
    show[name] = !show[name];
    if (name !== 'walls') kept.set(name, show[name]);
    if (name === 'shadows') sharpen();
    refresh();
  };

  // Drawn as sharply as the screen shows, until that proves too much.
  let sharpen = () => {};
  const frames = new Frames(tick);

  const canvas = $('scene'), overlay = $('labels');
  let renderer, building, camera;
  // Each elevator has a building for each kind of doors with each interlock,
  // built when wanted. The last few are kept, since every one takes up a good
  // deal of memory.
  const buildings = new Map(), Keep = 4;
  const setBuilding = () => {
    const { entrance: kind, interlock } = lift.car, name = `${desk.id} ${kind.key} ${interlock}`;
    if (building?.name === name) return;
    building = buildings.get(name) || Object.assign(desk.build(kind), { name });
    buildings.delete(name);
    buildings.set(name, building);
    if (buildings.size > Keep) buildings.delete(buildings.keys().next().value);
    renderer.room = building.light;
    if (camera) camera.building = building;
  };
  const broken = (error) => {
    console.error(error);
    renderer = camera = null;
    $('broken').hidden = false;
  };
  try {
    renderer = new ViewRenderer(canvas);
  } catch (error) {
    broken(error);
  }
  // The kind of doors, their interlock and their operator, kept for the next
  // visit. The MONXT has an interlock of its own, and the one chosen is for when
  // the MOVFR is back.
  const doors = { doors: wanted('doors', Entrance.all.map(({ key }) => key), 'center'), interlock: wanted('interlock', Mechanism.Interlocks, 'gal'), operator: wanted('operator', Mechanism.Operators, 'movfr') };
  const hang = () => {
    const { entrance, coupled, operator } = lift.car;
    if (entrance.key !== doors.doors || coupled !== doors.interlock || operator !== doors.operator) lift.fit(doors.doors, doors.interlock, doors.operator);
  };
  const fit = (name, key) => {
    kept.set(name, (doors[name] = key));
    hang();
  };

  // ---- The panel beside it. ----

  // Whatever the page shows of the elevator, each written only when it
  // changes. What is on one of the panel's pages, as where it stands says, is
  // left alone while another is open.
  let live = [], untold = Infinity;  // how long since it was all looked over
  const bind = (read, write, where = null) => {
    let last, page;
    live.push(() => {
      if (page === undefined) page = where?.closest('.page') || null;
      if (page?.hidden) return;
      const v = read();
      if (v !== last) write((last = v));
    });
  };
  const text = (source, element) => {
    if (typeof source === 'function') bind(source, (v) => { element.textContent = v; }, element);
    else element.textContent = source;
    return element;
  };
  const key = (k) => make('kbd', { textContent: k });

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
    bind(() => Math.round((get() - lo) / (hi - lo) * 1000), () => { input.value = get(); }, input);
    const value = text(() => shown(get()), make('output', { htmlFor: input.id }));
    bind(() => value.textContent, (v) => input.setAttribute('aria-valuetext', v), input);
    return make('div', { className: 'slider' }, make('label', { htmlFor: input.id }, ...[label].flat()), value,
                ends ? make('div', { className: 'ends' }, make('span', { textContent: ends[0], ariaHidden: 'true' }), input, make('span', { textContent: ends[1], ariaHidden: 'true' })) : input,
                ...(hint ? [make('span', { className: 'hint' }, key(hint), ' more, ', key(`Shift+${hint}`), ' less')] : []));
  };
  const goTo = (name) => {
    if (!camera) return;
    camera.follow(lift);
    if (name === 'whole') camera.whole();
    else camera.go(name, lift);
    refresh();
  };
  const ride = () => { if (camera) { camera.riding = !camera.riding; refresh(); } };
  $('ride').onclick = ride;

  const pause = () => lift.setPaused(!lift.paused), slowly = () => lift.setSlow(!lift.slow);
  const reset = () => { lift.restore(); desk.obstruct('none'); };
  const clear = () => lift.clearFaults();

  // ---- Its sound. ----

  // A browser lets a page make none until it has been clicked on or a key
  // pressed, so it starts with the first of either.
  const Player = window.AudioContext && { on: kept.get('sound', true), volume: kept.get('volume', 0.6), sound: null, resting: 0 };
  const heard = {};
  const begin = () => {
    if (!Player?.on) return;
    if (!Player.sound) Player.sound = new Sound(new AudioContext(), Player.volume);
    if (Player.sound.context.state === 'suspended') Player.sound.context.resume().catch(() => { /* not yet, then */ });
  };
  for (const type of ['pointerdown', 'pointerup', 'keydown']) document.addEventListener(type, begin, true);
  const setSound = (on) => {
    if (!Player) return;
    kept.set('sound', (Player.on = on));
    if (on) begin();
    else Player.sound?.context.suspend();
    refresh();
  };
  const setVolume = (level) => {
    if (!Player) return;
    kept.set('volume', (Player.volume = Math.round(100 * Math.min(1, Math.max(0, level))) / 100));
    if (Player.sound) Player.sound.volume = Player.volume;
    if (!Player.on) setSound(true);
    refresh();
  };
  // What the elevator has done since the last frame, as heard from where it is
  // seen. Once it has been at rest a while, with nothing left ringing, the
  // sound is put to sleep.
  const hear = () => {
    const { sound, on } = Player || {};
    if (!sound) return;
    const now = (heard[desk.id] = heard[desk.id] || Noises.of(lift)).listen();
    if (!on) return;
    if (lift.running && sound.context.state === 'suspended') sound.context.resume().catch(() => {});
    clearTimeout(Player.resting);
    if (!lift.running) Player.resting = setTimeout(() => { if (!lift.running) sound.context.suspend(); }, 4000);
    const { turn } = camera ? camera.now : { turn: 0 };
    sound.play(now, { rate: lift.slow ? Elevator.SlowRate : 1, ...(camera && { places: building.places(lift), eye: camera.eye, distance: camera.distance, right: [Math.cos(turn), 0, -Math.sin(turn)] }) });
  };
  if (Player) {
    $('sound').onclick = () => setSound(!Player.on);
    $('volume').oninput = (e) => setVolume(Number(e.target.value));
    bind(() => Player.on, (on) => { $('sound').setAttribute('aria-pressed', on); $('loudness').hidden = !on; });
    bind(() => Player.volume, (v) => { $('volume').value = v; });
  } else {
    $('sound').parentElement.remove();
  }

  // The panel put together for the elevator chosen, in place of the other's.
  const panel = $('panel');
  for (const b of document.querySelectorAll('[data-show]')) {
    b.onclick = () => toggleShow(b.dataset.show);
    bind(() => show[b.dataset.show], (on) => b.setAttribute('aria-pressed', on));
  }
  bind(() => !!camera?.riding, (on) => $('ride').setAttribute('aria-pressed', on));
  bind(() => (lift.paused ? 'Paused' : lift.slow ? 'Slow motion' : ''), (v) => { $('pace').textContent = v; });
  bind(() => (camera?.zoomed ? 'Drag to turn · right-drag to slide · scroll to zoom · double-click for the whole elevator' : desk.hint), (v) => { $('hint').textContent = v; });
  const always = live;
  function fill() {
    live = [...always];
    const parts = $('panel-parts').content.cloneNode(true);
    for (const e of parts.querySelectorAll('[data-only]')) if (!e.dataset.only.split(' ').every((one) => desk.words.includes(one))) e.remove();
    panel.replaceChildren(parts);
    for (const b of $('which').children) { b.setAttribute('aria-pressed', b.dataset.elevator === desk.key); b.onclick = () => choose(b.dataset.elevator, controlled, true); }
    for (const b of $('control').children) { b.setAttribute('aria-pressed', b.dataset.control === desk.control); b.onclick = () => choose(desk.key, b.dataset.control, true); b.disabled = !Desks[desk.key][b.dataset.control]; }
    const { least, most } = Stops[desk.key], stops = lift.floors.length;
    $('floors').append(...Array.from({ length: most - least + 1 }, (_, i) => least + i).map((n) => {
      const b = make('button', { type: 'button', textContent: n, title: `An elevator of ${Desk.Numbers[n]} floors, starting at the first`, onclick: () => setFloors(n) });
      b.setAttribute('aria-pressed', n === stops);
      return b;
    }));
    const { Options } = desk.constructor;
    if (Options) {
      $('options-name').textContent = Options.name;
      $('options').append(...Options.of.map(([key, textContent, title]) => {
        const b = make('button', { type: 'button', textContent, title, onclick: () => setOption(key) });
        b.setAttribute('aria-pressed', key === desk.option);
        return b;
      }));
    } else {
      $('options').parentElement.remove();
    }
    // The calls: one button for each floor in the car, and at the landings one
    // for each way there is to go. With many floors they stand in line, each
    // floor's under the other's.
    const call = (name, title, ...inside) => {
      const b = make('button', { type: 'button', className: 'call', title }, ...inside);
      b.dataset.press = name;
      return b;
    };
    const names = Elevator.Names, { Under } = Desk, row = (...of) => make('div', { className: 'row' }, ...of);
    const inCar = (k) => call(`car${k}`, `Car call to the ${names[k - 1]} floor (${k})`, `${k}`);
    const arrow = (way) => { const e = make('span', { textContent: way === 'up' ? '▲' : '▼' }); e.setAttribute('aria-label', way); return e; };
    const up = (k) => call(`hall${k}U`, `Hall call at the ${names[k - 1]} floor, up (Shift+${k})`, `${k} `, arrow('up'));
    const down = (k) => call(`hall${k}D`, `Hall call at the ${names[k - 1]} floor, down (${k === stops ? `Shift+${k} or ` : ''}Shift+${Under[k]})`, `${k} `, arrow('down'));
    const every = lift.floors.map((_, i) => i + 1), lower = every.slice(0, -1), many = stops > 4;
    $('stations').classList.toggle('many', many);
    $('car-calls').append(...(stops === 4 ? [row(inCar(3), inCar(4)), row(inCar(1), inCar(2))] : [row(...every.map(inCar))]));
    $('hall-calls').append(...(many ? [row(...lower.map(up), make('i')), row(make('i'), ...lower.map((k) => down(k + 1)))] : lower.reverse().map((k) => row(up(k), down(k + 1)))));

    for (const [name, title, tone, on] of desk.lamps) {
      const lamp = make('span', { className: `lamp ${tone}`, textContent: name, title });
      bind(on, (v) => lamp.classList.toggle('on', !!v));
      bind(() => `${title}: ${on() ? 'on' : 'off'}`, (v) => lamp.setAttribute('aria-label', v));
      $('lamps').append(lamp);
    }
    for (const [where, rows] of Object.entries({ ...desk.readings, traffic: desk.trafficReadings() }))
      for (const [label, value, warn] of rows) {
        const dd = text(value, make('dd'));
        if (warn) bind(() => !!warn(), (on) => dd.classList.toggle('warn', on), dd);
        $(`${where}-readings`).append(make('div', {}, make('dt', { textContent: label }), dd));
      }
    for (const [where, rows] of Object.entries(desk.switches))
      for (const [label, hint, read, write] of rows) {
        const box = make('input', { type: 'checkbox', role: 'switch', onchange: () => write(box.checked) });
        bind(() => !!read(), (on) => { box.checked = on; }, box);
        $(`${where}-switches`).append(make('label', { className: 'switch' }, box, make('span', { textContent: label }), key(hint)));
      }

    for (const [where, rows] of Object.entries({ ...desk.sliders, traffic: [desk.trafficSlider()] }))
      for (const [name, label, lo, hi, hint, shown, get, set] of rows)
        $(`${where}-sliders`).append(slider(name, label, lo, hi, (hi - lo) / 40, (hi - lo) / 200, shown, get, set, hint));
    const { adjusters } = desk;
    for (const a of adjusters) {
      const row = slider(`turn-${a.id}`, a.mark ? [make('b', { textContent: a.mark }), a.name] : a.name, a.least, a.most, a.step, a.fine, a.shown, a.get, a.set, '', a.ends);
      row.title = a.title;
      $(a.where).append(row);
    }
    $('factory').onclick = () => { for (const a of adjusters) a.set(a.factory); };

    $('places').replaceChildren(...places.map(([name, label, hint]) => make('button', { type: 'button', textContent: label, title: hint ? `${label} (${hint})` : label, onclick: () => goTo(name) })));

    // The relays, as they stand in the cabinet.
    const relays = lift.controller;
    const force = (r) => { relays.force(r.name, { '': 'out', out: 'in', in: '' }[r.forced]); lift.wake(); };
    let shownRelay = null;
    for (const row of [...relays.rows, relays.contactors]) {
      if (!row.length) continue;
      const line = make('div');
      for (const r of row) {
        const b = make('button', { type: 'button', textContent: r.name, title: r.title, onclick: () => force(r) });
        b.onpointerenter = b.onfocus = () => { shownRelay = r; refresh(); };
        bind(() => r.in, (on) => b.classList.toggle('in', on), b);
        bind(() => r.forced, (how) => { if (how) b.dataset.forced = how; else delete b.dataset.forced; }, b);
        bind(() => `${r.name}, ${r.title}: ${r.in ? 'in' : 'out'}${r.forced ? `, held ${r.forced}` : ''}`, (v) => b.setAttribute('aria-label', v), b);
        line.append(b);
      }
      $('relays').append(line);
    }
    text(() => Desk.relayNote(shownRelay), $('relay-note'));
    $('free').onclick = () => { for (const r of relays.relays) r.forced = ''; lift.wake(); };
    bind(() => relays.forced.length === 0, (none) => { $('free').disabled = none; });

    // The programmer's tools, and what can be chosen to fail.
    if (desk.tool) new ToolView($, lift, bind, refresh);
    for (const [name, from] of Object.entries(desk.choices || {})) {
      $(name).append(...from.map(([value, textContent]) => make('option', { value, textContent })));
      $(name).onchange = (e) => lift.set(name, e.target.value);
      bind(() => lift.settings[name], (v) => { $(name).value = v; });
    }

    // The people.
    const { traffic } = lift;
    $('pattern').append(...Object.entries(Traffic.Patterns).map(([value, { name }]) => make('option', { value, textContent: name })));
    $('pattern').onchange = (e) => traffic.set('pattern', e.target.value);
    bind(() => traffic.settings.pattern, (v) => { $('pattern').value = v; });
    $('send').onclick = () => traffic.send();
    $('dismiss').onclick = () => { traffic.dismiss(); };
    bind(() => traffic.still, (none) => { $('dismiss').disabled = none; });

    // Hands on the hoistway doors.
    const hands = lift.floors.map((_, i) => [['key', 'Key'], ['pry', 'Pry']].map(([what, name]) => make('button', { type: 'button', textContent: `${name}, ${Desk.Ordinals[i]}`, ariaLabel: `${name}, ${Desk.Ordinals[i]} floor’s hoistway door` })));
    hands.forEach((pair, i) => { pair[0].dataset.hold = `key${i + 1}`; pair[1].dataset.hold = `pry${i + 1}`; });
    $('hands').append(...[0, 1].map((k) => hands.map((pair) => pair[k])).map((row) => make('div', { className: 'row' }, ...row)));

    // Buttons pressed, and those held down. Those that are on the elevator light
    // as they do there.
    for (const b of panel.querySelectorAll('[data-press]')) {
      b.onclick = () => lift.press(b.dataset.press);
      bind(() => lift.lit(b.dataset.press), (on) => b.setAttribute('aria-pressed', on));
    }
    for (const b of panel.querySelectorAll('[data-hold]')) {
      const what = b.dataset.hold, hold = (on) => lift.hold(what, on);
      b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); hold(true); });
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) b.addEventListener(type, () => hold(false));
      b.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); hold(true); } });
      b.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') hold(false); });
      b.addEventListener('contextmenu', (e) => e.preventDefault());
      bind(() => (b.classList.contains('lights') ? lift.lit(what) : !!lift.held[what]), (on) => b.setAttribute('aria-pressed', on));
    }
    for (const [name, [act, may]] of Object.entries(desk.buttons || {})) {
      $(name).onclick = act;
      bind(() => !!may(), (on) => { $(name).disabled = !on; });
    }

    $('mode').append(...desk.modes.map(([value, textContent]) => make('option', { value, textContent })));
    for (const name of ['mode', 'fire', 'fire2']) {
      $(name).onchange = (e) => lift.set(name, e.target.value);
      bind(() => lift.settings[name], (v) => { $(name).value = v; });
    }
    bind(() => lift.contacts.IN || lift.contacts.AC, (on) => { for (const b of $('by-hand').children) b.disabled = !on; });
    text(() => desk.fireNote(), $('fire-note'));
    text(() => desk.boardingNote(), $('boarding'));
    for (const [name, note] of Object.entries(desk.notes)) text(note, $(`${name}-note`));

    for (const [name, fitted] of [['doors', () => lift.car.entrance.key], ['operator', () => lift.car.operator], ['interlock', () => lift.car.interlock]]) {
      const from = $(name === 'doors' ? 'entrance' : name);
      from.onchange = () => fit(name, from.value);
      bind(fitted, (v) => { from.value = v; });
    }
    bind(() => !!lift.car.belt, (on) => { $('interlock').disabled = on; });
    $('obstruction').onchange = (e) => desk.obstruct(e.target.value);
    bind(() => (lift.car.obstruction === 'person' ? 'none' : lift.car.obstruction), (v) => { $('obstruction').value = v; });

    bind(() => lift.paused, (on) => $('pause').setAttribute('aria-pressed', on));
    bind(() => lift.slow, (on) => $('slow').setAttribute('aria-pressed', on));
    $('pause').onclick = pause;
    $('slow').onclick = slowly;
    $('reset').onclick = reset;
    $('help-open').onclick = toggleHelp;
    text(() => lift.status[0], $('status'));
    bind(() => lift.status[1], (v) => { $('status').className = v; });
    bind(() => Math.round(1000 * Math.min(1, Math.max(0, desk.travel))), (v) => { $('travel').style.transform = `scaleX(${v / 1000})`; });

    // What is wrong, and all of it put right.
    const wrong = () => lift.faults;
    $('clear').onclick = clear;
    bind(() => wrong().length > 0, (any) => { $('clear').disabled = !any; $('wrong').classList.toggle('any', any); });
    bind(() => wrong().join(', '), (all) => {
      const names = wrong(), few = names.length > 3 ? [...names.slice(0, 2), `and ${names.length - 2} more`] : names;
      $('fault-list').textContent = all ? few.join(', ').replace(', and', ' and').replace(/^./, (a) => a.toUpperCase()) : 'No faults';
      $('fault-list').title = names.length > 3 ? all : '';
    });

    // The panel's pages, of which the one last open is kept.
    $('tabs').append(...desk.pages.map(([page, name]) => { const tab = make('button', { type: 'button', role: 'tab', id: `tab-${page}`, textContent: name }); tab.setAttribute('aria-controls', `page-${page}`); return tab; }));
    const tabs = [...$('tabs').children], pageOf = (tab) => tab.id.slice(4);
    const turnTo = (page) => {
      for (const tab of tabs) {
        const on = pageOf(tab) === page;
        tab.setAttribute('aria-selected', on);
        tab.tabIndex = on ? 0 : -1;
        $(`page-${pageOf(tab)}`).hidden = !on;
      }
      kept.set('page', page);
      untold = Infinity;
      refresh();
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
  }

  // So many floors: another elevator in place of this one, set up like it.
  function setFloors(n) {
    if (!mayHave(desk.key, n) || n === floors[desk.key]) return;
    floors[desk.key] = n;
    kept.set('floors', { ...floors });
    choose(desk.key, desk.control, true);
  }

  // The same with another motor, or another selector.
  function setOption(key) {
    if (key === desk.option) return;
    chosen[desk.key] = key;
    kept.set('options', { ...chosen });
    choose(desk.key, desk.control, true);
  }

  // One elevator or the other, with relays or a computer. Each is made when
  // first wanted, or wanted with other floors or the like, and has the doors last
  // chosen.
  function choose(name, wants = desk?.control || 'relay', looked = false) {
    const control = Desks[name][wants] ? wants : Object.keys(Desks[name])[0], id = `${name} ${control}`, stops = floors[name], was = desks[id], Side = Desks[name][control], option = Side.Options ? chosen[name] : undefined;
    const fits = was?.stops === stops && was.option === option;
    if (fits && desk === was) return;
    const same = desk?.key === name && desk.stops === stops;
    lift?.release();
    if (!fits) {
      const made = (desks[id] = new Side(doors.doors, stops, option));
      made.lift.onchange = () => { if (desk === made) refresh(); };
      if (was) {
        made.lift.setLike(was.lift);
        delete heard[id];
        for (const known of [...buildings.keys()]) if (known.startsWith(`${id} `)) buildings.delete(known);
        building = null;
      }
    }
    desk = desks[id];
    ({ lift, places } = desk);
    hang();
    if (looked) { kept.set('elevator', name); kept.set('control', wants); }
    controlled = wants;
    if (renderer) {
      try {
        setBuilding();
        camera = camera || new Viewer(building);
        camera.follow(lift);
        if (!same) camera.whole(!looked);
      } catch (error) {
        broken(error);
      }
    }
    fill();
    $('keys').replaceChildren(...desk.shortcuts.map(([k, action]) => make('div', {}, make('dt', {}, ...k.split(' ').map((w) => (w === 'to' ? ' to ' : key(w.length > 1 ? w.replace(',', '') : w)))), make('dd', { textContent: action }))));
    commands = { ...desk.keys, ...Common, ...Object.fromEntries(places.map(([place, , k]) => [k.toLowerCase(), () => goTo(place)])) };
    hands = desk.held;
    refresh();
  }

  // A button clicked gives the keyboard back to the elevator.
  document.addEventListener('click', (e) => { if (e.detail > 0) e.target.closest('button, .switch')?.querySelector('input')?.blur(); if (e.detail > 0) e.target.closest('button')?.blur(); });
  document.addEventListener('change', (e) => { if (e.target.matches('select, input[type=checkbox]')) e.target.blur(); });

  const help = $('help');
  const toggleHelp = () => (help.open ? help.close() : help.showModal());
  help.addEventListener('click', (e) => { if (e.target === help) help.close(); });

  // ---- The keys. ----

  const Common = {
    backspace: clear, r: reset, ' ': pause, t: slowly, f: ride, a: () => toggleShow('labels'), v: () => toggleShow('phantom'), u: () => toggleShow('cab'), z: () => toggleShow('walls'), d: () => toggleShow('shadows'),
    '\\': () => setSound(!Player?.on), '[': () => setVolume(Player?.volume - 0.05), ']': () => setVolume(Player?.volume + 0.05),
    '+': () => zoomBy(1 / 1.5), '=': () => zoomBy(1 / 1.5), '-': () => zoomBy(1.5), '?': toggleHelp, f1: toggleHelp,
  };
  let commands = {}, hands = {};
  const holding = {};
  // These may be held down to go on.
  const Repeats = new Set(['h', 'q', '+', '=', '-', '[', ']']);
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (help.open && k !== '?' && k !== 'f1') return;
    // A control with the keyboard keeps the keys it works by.
    if (e.target.matches?.('select') || (e.target.matches?.('button, input') && [' ', 'enter', 'arrowup', 'arrowdown', 'home'].includes(k))) return;
    if (e.shiftKey && desk.shifted?.[e.code]) {
      if (!e.repeat) lift.press(desk.shifted[e.code]);
    } else if (hands[k]) {
      if (k.startsWith('arrow') && !(lift.contacts.IN || lift.contacts.AC)) return;
      if (!e.repeat) lift.hold((holding[e.code] = hands[k]()), true);
    } else if (commands[k]) {
      if (!e.repeat || Repeats.has(k)) commands[k](e);
    } else {
      return;
    }
    e.preventDefault();
  });
  document.addEventListener('keyup', (e) => {
    // By where the key is: with Shift down by then it may type something else.
    const { code } = e;
    if (holding[code]) { lift.hold(holding[code], false); delete holding[code]; }
  });
  addEventListener('blur', () => lift.release());

  // ---- The view: drag to turn it, scroll to zoom toward the pointer. ----

  let ratio = 1, width = 0, height = 0, sharpness = 1;
  let labeled = null;  // the labels as they were last drawn
  const zoomBy = (factor) => { camera?.zoom(factor, camera.goal.target); refresh(); };
  if (renderer) {
    const fitView = () => {
      const r = canvas.getBoundingClientRect();
      if (!r.width || !r.height || !camera) return;
      ratio = Math.min(2, devicePixelRatio || 1);
      ({ width, height } = r);
      for (const [e, scale] of [[canvas, ratio * sharpness], [overlay, ratio]]) {
        e.width = Math.round(width * scale);
        e.height = Math.round(height * scale);
      }
      labeled = null;
      const under = $('bar').offsetTop + $('bar').offsetHeight;
      $('pace').style.top = `${under + 4}px`;
      camera.resize(width / height, under / height, building.frame);
      refresh();
    };
    new ResizeObserver(fitView).observe(canvas);
    // Where drawing can't keep up, it is drawn less sharply.
    frames.behind = () => {
      if (ratio * sharpness <= 0.75) return;
      sharpness *= 0.8;
      fitView();
    };
    // With no shadows to draw it may keep up after all.
    sharpen = () => {
      frames.settle();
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
    labeled = null;
  };

  // In the corner: which build this is, and how many times a second it is
  // drawn. With nothing moving it isn't.
  $('version').textContent = `v${Version.number} build ${Version.build}`;
  frames.told = (rate) => { $('fps').textContent = rate ? `${Math.round(rate)} fps` : 'idle'; };

  function refresh() { frames.refresh(); }
  function tick(seconds) {
    lift.frame(seconds);
    camera?.follow(lift);
    const easing = camera ? camera.ease(Math.min(seconds, 0.05)) : false, more = lift.running || easing;
    paint(more ? seconds : Infinity);
    hear();
    return more;
  }

  // The panel is brought up to date thirty times a second while there is more to
  // come, which is as fast as anyone reads it, and whenever there is not.
  function paint(seconds = Infinity) {
    untold += seconds;
    if (untold > 0.03) {
      untold = 0;
      // One that fails is reported, and leaves the rest of it running.
      for (const update of live) { try { update(); } catch (error) { reportError(error); } }
    }
    if (!camera || !width) return;
    setBuilding();
    building.pose(lift, { ...show, eye: camera.eye, camera });
    renderer.draw(building.root, camera, { phantom: show.phantom, shadows: show.shadows, ...theme });
    const view = renderer.view(camera, canvas.width, canvas.height);
    const project = (p) => {
      const q = Matrix.apply(view, p);
      return q[3] > 0 ? [((q[0] / q[3] + 1) / 2) * width, ((1 - q[1] / q[3]) / 2) * height] : null;
    };
    // The labels again only where one has moved by enough to see.
    const labels = show.labels ? building.labelsFor(lift, camera, show) : [];
    const as = labels.map(({ text, tone, at }) => `${text} ${tone} ${project(at)?.map((v) => Math.round(4 * v))}`).join('|');
    if (as === labeled) return;
    labeled = as;
    drawLabels(overlay.getContext('2d'), labels, project, { width, height, ratio, colors: theme.labels });
  }

  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { readTheme(); refresh(); });
  new MutationObserver(() => { readTheme(); refresh(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
  readTheme();
  const first = asked.has('elevator') ? (asked.get('elevator') in Desks ? asked.get('elevator') : 'hydraulic') : wanted('elevator', Object.keys(Desks), 'hydraulic');
  if (mayHave(first, Number(asked.get('floors')))) floors[first] = Number(asked.get('floors'));
  choose(first, wanted('control', ['relay', 'computer'], 'relay'));

  // ?elevator=traction&selector=pie&floors=6&load=1500&call=car2&after=12
  // &look=machine starts there and stops, for a link or a screenshot. ?set=mode:inspection,pitStop:1 has
  // settings of the elevator, and ?with=burst:1 of its machinery. ?traffic=8&pattern=up has so many
  // people a minute come.
  const pairs = (name) => (asked.get(name) || '').split(',').filter(Boolean).map((p) => p.split(':')).map(([k, v]) => [k, v === '1' ? true : v === '0' ? false : Number.isNaN(Number(v)) ? v : Number(v)]);
  for (const name of ['labels', 'phantom', 'walls', 'cab', 'shadows']) if (asked.has(name)) show[name] = asked.get(name) !== '0';
  if (asked.has('load')) { desk.load(-Infinity); desk.load(Number(asked.get('load')) * Traction.Pound || 0); lift.reset(); }
  if (asked.get('pattern') in Traffic.Patterns) lift.traffic.set('pattern', asked.get('pattern'));
  if (asked.has('traffic')) lift.traffic.set('rate', Math.min(Traffic.Most, Math.max(0, Number(asked.get('traffic')) || 0)));
  desk.ask(asked, pairs);
  for (const name of (asked.get('call') || '').split(',')) if (name in lift.callRelays) lift.press(name);
  if (asked.has('after')) { lift.advance(Math.min(120, Math.max(0, Number(asked.get('after')) || 0))); lift.setPaused(true); }
  if (camera) {
    const settle = () => {
      camera.follow(lift);
      if (places.some(([name]) => name === asked.get('look') && name !== 'whole')) camera.go(asked.get('look'), lift);
      if (asked.has('at')) Object.assign(camera.goal, { target: asked.get('at').split(',').map(Number), distance: Number(asked.get('distance')) || 2 });
      for (const k of ['turn', 'rise']) if (asked.has(k)) camera.goal[k] = Number(asked.get(k)) || 0;
      camera.now = camera.copy(camera.goal);
    };
    settle();
    // Again once the view has its size.
    requestAnimationFrame(() => requestAnimationFrame(() => { settle(); refresh(); }));
  }
  refresh();
  // The time of day is on one of the computer's displays, and goes on while
  // the elevator rests.
  setInterval(() => { if (desk.tool && !lift.running && !document.hidden) refresh(); }, 1000);

  // For the tests, and for looking into it from the console.
  window.elevator = { renderer, show, paint, goTo, choose, setFloors, setOption, Player, get desk() { return desk; }, get lift() { return lift; }, get camera() { return camera; }, get building() { return building; } };
}
