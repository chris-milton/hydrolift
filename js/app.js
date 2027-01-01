'use strict';

// The page: the building in three dimensions, the elevator's controls,
// readings and settings beside it, and the keys. The simulation works in SI;
// the page shows Imperial units, as the trade does in North America.
{
  const page = new Page({ name: 'hydrolift', show: { labels: true, phantom: true, cab: true, walls: true, shadows: true } });
  const { $, make, bind, text, kept, asked, wanted, refresh } = page;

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
  // How strong each hoistway door's closer is, whichever elevator it is of.
  const drawn = Closers.draw(asked.get('closers'));
  // Relays or a computer, as last asked for: it is kept for the next elevator, though
  // this one may have only the other.
  let controlled = 'relay';

  // Each elevator has a building for each kind of doors with each interlock,
  // built when wanted. The last few are kept, since every one takes up a good
  // deal of memory.
  const buildings = new Map(), Keep = 4;
  const setBuilding = () => {
    const { entrance: kind, interlock } = lift.car, name = `${desk.id} ${kind.key} ${interlock}`;
    if (page.building?.name === name) return;
    const building = page.building = buildings.get(name) || Object.assign(desk.build(kind), { name });
    buildings.delete(name);
    buildings.set(name, building);
    if (buildings.size > Keep) buildings.delete(buildings.keys().next().value);
    page.renderer.room = building.light;
    if (page.camera) page.camera.building = building;
  };
  page.prepare = setBuilding;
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

  // What each elevator has done, as it was last heard.
  const heard = {};
  page.noises = () => (heard[desk.id] = heard[desk.id] || Noises.of(lift));

  // The panel put together for the elevator chosen, in place of the other's.
  const panel = $('panel');
  page.around();
  const always = page.live;
  function fill() {
    page.live = [...always];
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

    page.lamps(desk.lamps);
    page.readings({ ...desk.readings, traffic: desk.trafficReadings() });
    page.switches(desk.switches);
    page.sliders({ ...desk.sliders, traffic: [desk.trafficSlider()] });
    page.adjusters(desk.adjusters);
    page.listPlaces();

    // The relays, as they stand in the cabinet.
    const relays = lift.controller;
    let shownRelay = null;
    for (const row of [...relays.rows, relays.contactors]) if (row.length) $('relays').append(page.relayLine(relays, row, (r) => { shownRelay = r; }));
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
      const what = b.dataset.hold;
      page.holds(b, () => what, () => (b.classList.contains('lights') ? lift.lit(what) : !!lift.held[what]));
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

    page.running();
    page.wrong();
    page.tabs(desk.pages, 'run');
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
      made.lift.settings.closers = asked.get('closers') !== 'alike';
      made.lift.drawClosers(drawn);
      if (was) {
        made.lift.setLike(was.lift);
        delete heard[id];
        for (const known of [...buildings.keys()]) if (known.startsWith(`${id} `)) buildings.delete(known);
        page.building = null;
      }
    }
    desk = desks[id];
    page.desk = desk;
    ({ lift, places } = desk);
    hang();
    if (looked) { kept.set('elevator', name); kept.set('control', wants); }
    controlled = wants;
    if (page.renderer) {
      try {
        setBuilding();
        page.camera = page.camera || new Viewer(page.building);
        page.camera.follow(lift);
        if (!same) page.camera.whole(!looked);
      } catch (error) {
        page.broken(error);
      }
    }
    fill();
    page.listKeys();
    commands = { ...desk.keys, ...page.commands, ...Object.fromEntries(places.map(([place, , k]) => [k.toLowerCase(), () => page.goTo(place)])) };
    refresh();
  }

  // The keys. Shift and a number is for a landing's button, and the arrows run the car only
  // on inspection.
  let commands = {};
  page.onKeys({
    first(k, e) {
      const name = e.shiftKey && desk.shifted?.[e.code];
      if (name && !e.repeat) lift.press(name);
      return !!name;
    },
    held: () => (lift.contacts.IN || lift.contacts.AC ? desk.held : Object.fromEntries(Object.entries(desk.held).filter(([k]) => !k.startsWith('arrow')))),
    commands: () => commands, repeats: ['h', 'q'],
    leave: (k, e) => e.target.matches?.('button, input') && [' ', 'enter', 'arrowup', 'arrowdown', 'home'].includes(k),
  });
  page.watch();
  page.themed();
  const first = asked.has('elevator') ? (asked.get('elevator') in Desks ? asked.get('elevator') : 'hydraulic') : wanted('elevator', Object.keys(Desks), 'hydraulic');
  if (mayHave(first, Number(asked.get('floors')))) floors[first] = Number(asked.get('floors'));
  choose(first, wanted('control', ['relay', 'computer'], 'relay'));

  // ?elevator=traction&selector=pie&floors=6&load=1500&call=car2&after=12
  // &look=machine starts there and stops, for a link or a screenshot. ?set=mode:inspection,pitStop:1 has
  // settings of the elevator, and ?with=burst:1 of its machinery. ?traffic=8&pattern=up has so many
  // people a minute come.
  page.start(Traction.Pound);
  page.lookFrom((camera, look) => { if (places.some(([name]) => name === look && name !== 'whole')) camera.go(look, lift); });
  refresh();
  // The time of day is on one of the computer's displays, and goes on while
  // the elevator rests.
  setInterval(() => { if (desk.tool && !lift.running && !document.hidden) refresh(); }, 1000);

  // For the tests, and for looking into it from the console.
  window.elevator = { page, show: page.show, paint: page.paint, goTo: page.goTo, choose, setFloors, setOption, Player: page.player, get renderer() { return page.renderer; }, get desk() { return desk; }, get lift() { return lift; }, get camera() { return page.camera; }, get building() { return page.building; } };
}
