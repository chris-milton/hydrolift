'use strict';

// That the elevators with relays are run by them: that a coil is fed by contacts and
// switches and nothing else, and that whatever the elevator does, a contact has it do.
function RelayLogicTests({ test, check }) {
  const Lifts = {
    'Hydraulic': () => new Lift('center'), 'Hydraulic, four floors': () => new Lift('center', 4), 'Strip carriage': () => new TractionLift('center', 4, 'strip'),
    'Pie plate': () => new TractionLift('center', 4, 'pie'), 'Screw drive': () => new TractionLift('center', 4, 'screw'), 'Screw drive, six floors': () => new TractionLift('center', 6, 'screw'),
    'Two-speed AC': () => new TwoSpeedLift('center', 4), 'Two-speed AC, eight floors': () => new TwoSpeedLift('center', 8),
  };
  const until = (lift, what, so, most, each = () => {}) => {
    for (const from = lift.works.time; !so(lift);) {
      check(lift.works.time - from < most, `waited ${most} s for ${what}: ${lift.status[0]}`);
      each(lift);
      lift.advance(0.01);
    }
  };
  const open = (l) => l.control.state === 'open' && l.contacts.OL, closing = (l) => l.control.state === 'closing' && l.car.car[0] < 0.75 * l.car.entrance.travel;
  const started = (make) => { const lift = make(); lift.advance(0.3); return lift; };
  // The names asked for of something, as they are.
  const spied = (o, asked) => new Proxy(o, { get: (t, k) => { asked.add(k); return t[k]; } });
  const chances = (seed) => () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648 < 0.5;

  for (const [name, make] of Object.entries(Lifts)) {
    test(`${name}: every coil goes by contacts and switches alone, and so does all that the relays work`, () => {
      const lift = started(make), { controller } = lift, seen = lift.switches(Elevator.Step), chance = chances(7), asked = new Set();
      const shaken = (v) => (Array.isArray(v) ? v.map(chance) : typeof v === 'string' ? (chance() ? 'on' : chance() ? 'hold' : 'off') : chance());
      for (let k = 0; k < 200; ++k) {
        const c = Object.fromEntries(Object.keys(controller.contacts).map((r) => [r, chance()])), i = Object.fromEntries([...Object.entries(seen), ['live', true]].map(([s, v]) => [s, shaken(v)]));
        for (const r of controller.relays) check(!!r.coil(c, spied(i, asked)) === !!r.coil({ ...c }, { ...i }), `${r.name} was fed once and not again by the same contacts`);
      }
      const unknown = [...asked].filter((s) => s !== 'live' && !(s in seen));
      check(!unknown.length, `it goes by ${unknown.join()}, that no switch gives`);
      // What the relays work, with everything of the controller's but their contacts
      // taken away, and what the lamps look at.
      for (const what of ['motor', 'coils', 'way', 'notch', 'doors', 'cam', 'winding', 'eased', 'braking']) {
        const { get } = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(controller), what) || {}, looked = new Set();
        get?.call(spied({ contacts: controller.contacts }, looked));
        check([...looked].every((k) => k === 'contacts'), `${what} goes by ${[...looked].join()}`);
      }
      for (const what of ['goingUp', 'goingDown', 'indicated']) {
        const looked = new Set(), of = spied({ contacts: lift.contacts }, looked), own = (p) => (Object.getOwnPropertyDescriptor(p, what) ? p : own(Object.getPrototypeOf(p))), { get, value } = Object.getOwnPropertyDescriptor(own(lift), what);
        if (get) get.call(of); else value.call(of, 0);
        check([...looked].every((k) => k === 'contacts'), `${what} goes by ${[...looked].join()}`);
      }
      return `${controller.relays.length} relays, ${asked.size - 1} switches`;
    });

    test(`${name}: with its switches left as they were, it doesn’t know the floor it was called to has gone by`, () => {
      const lift = started(make);
      lift.press('car2');
      until(lift, 'it to run', (l) => l.h > 0.6 && l.contacts.RN, 30);
      const still = lift.switches(Elevator.Step);
      lift.switches = () => ({ ...still });
      let highest = 0;
      for (let t = 0; t < 30; t += 0.01) { lift.advance(0.01); highest = Math.max(highest, lift.h); }
      check(highest > lift.top, `it went no higher than ${highest.toFixed(2)} m`);
      check(lift.car.car[0] < 0.01, 'its doors opened');
      return `called to ${lift.floors[1].toFixed(1)} m, went on to ${highest.toFixed(1)}`;
    });

    test(`${name}: with every relay blocked out nothing works, and no lamp is lit`, () => {
      const lift = started(make);
      for (const r of lift.controller.relays) lift.controller.force(r.name, 'out');
      lift.wake();
      lift.advance(1);
      const { h } = lift, buttons = Object.keys(lift.callRelays), noises = Noises.of(lift);
      for (const b of [...buttons, 'doorOpen', 'reset']) lift.press(b);
      for (let t = 0; t < 12; t += 0.05) {
        lift.advance(0.05);
        noises.listen();
        check(Math.abs(lift.h - h) < 1e-3, 'the car moved');
        check(lift.car.car[0] < 0.002, 'the doors opened');
        check(!lift.works.set && !(lift instanceof Lift && lift.works.motor) && !lift.works.shoes, 'the motor or the brake is on');
        // The two-speed one's figures are lit by its selector's own contacts, with no relay.
        check(!lift.goingUp && !lift.goingDown && !lift.floors.some((_, k) => lift.indicated(k) && !(lift instanceof TwoSpeedLift && lift.seen.step[k])), 'its indicator is lit');
        check(t < 0.5 || !buttons.some((b) => lift.lit(b)), 'a call’s lamp is lit');
        check(!noises.steady.buzzer, 'the buzzer is on');
      }
    });

    test(`${name}: the floor shown is the one whose relay is in, all the way up and down`, () => {
      const lift = started(make), { floors } = lift, same = (l) => floors.forEach((_, k) => check(!!l.indicated(k) === !!l.contacts[`${k + 1}F`], `the ${k + 1} is ${l.indicated(k) ? 'lit' : 'dark'}`));
      for (const to of [floors.length, 1]) {
        lift.press(`car${to}`);
        until(lift, `floor ${to}`, (l) => l.near === to - 1 && open(l), 90, same);
      }
    });

    test(`${name}: the light curtain opens the doors again by its relay, and by nothing else`, () => {
      const said = [];
      for (const out of [[], ['RO']]) {
        const lift = started(make);
        lift.press('car1');
        until(lift, 'open doors', open, 15);
        until(lift, 'closing doors', closing, 20);
        for (const r of out) lift.controller.force(r, 'out');
        lift.car.setObstruction('hand');
        until(lift, 'a hand in them', (l) => l.car.obstructionIn, 2);
        const from = lift.car.car[0];
        // Until they would come up against the hand, which the operator feels for itself.
        let least = from, most = from;
        for (let t = 0; t < 0.4; t += 0.01) { lift.advance(0.01); least = Math.min(least, lift.car.car[0]); most = Math.max(most, lift.car.car[0]); }
        check(!out.length === (lift.control.state === 'opening'), `with ${out.join() || 'nothing'} blocked out they are ${lift.control.state}`);
        check(!!lift.contacts.RO === !out.length, 'RO');
        said.push(lift.control.state);
        if (out.length) continue;
        // Held while it is in the way, and closed once it is gone.
        lift.advance(5);
        check(open(lift) && lift.contacts.RO, `they are ${lift.control.state}`);
        lift.car.setObstruction('none');
        until(lift, 'shut doors', (l) => l.contacts.CL, 8);
      }
      return `${said.join(' with it, ')} without`;
    });

    test(`${name}: only its relay nudges, and sounds the buzzer`, () => {
      const lift = started(make), noises = Noises.of(lift);
      lift.press('car1');
      lift.controller.force('NT', 'out');
      until(lift, 'open doors', open, 15);
      // Once DO has let them go, so that nothing else has the operator hold them.
      until(lift, 'closing doors', closing, 20);
      lift.car.setObstruction('hand');
      for (let t = 0; t < 30; t += 0.05) { lift.advance(0.05); noises.listen(); check(!lift.control.nudging && !noises.steady.buzzer, `it nudged after ${t.toFixed(0)} s`); }
      lift.controller.force('NT', '');
      until(lift, 'nudging', (l) => l.control.nudging && l.contacts.NT, 25);
      noises.listen();
      check(noises.steady.buzzer, 'no buzzer');
    });
  }

  test('Hydraulic: a relay remembers that the battery has lowered it, and it does so once for each loss of power', () => {
    const lift = started(Lifts.Hydraulic), lowered = () => { until(lift, 'the battery', (l) => l.contacts.BL, 6); until(lift, 'it to let go', (l) => !l.contacts.BL, 90); };
    lift.press('car2');
    until(lift, 'the second floor', (l) => l.near === 1 && open(l), 40);
    lift.set('power', false);
    lowered();
    check(lift.near === 0 && lift.contacts.BX, 'BX is out');
    for (let t = 0; t < 15; t += 0.05) { lift.advance(0.05); check(!lift.contacts.BL, 'it came on again'); }
    lift.set('power', true);
    lift.advance(1);
    check(lift.contacts.PW && !lift.contacts.BX, 'BX stayed in with the power back');
    lift.set('power', false);
    lowered();
    // With that relay out of the way there is nothing to stop it.
    lift.controller.force('BX', 'out');
    until(lift, 'the battery again', (l) => l.contacts.BL, 6);
  });

  test('Traction: a timing relay holds the motor’s power back after the brake, and one lets the brake go if it never comes', () => {
    const said = [];
    for (const wait of [0.2, 0.5]) {
      const lift = started(Lifts['Strip carriage']);
      lift.adjust('wait', wait);
      lift.press('car2');
      until(lift, 'the brake off', (l) => l.works.brakeLifted, 30);
      const from = lift.works.time;
      until(lift, 'its power', (l) => l.contacts.P, 2, (l) => check(!l.contacts.BF, 'BF is in'));
      const took = lift.works.time - from;
      check(lift.contacts.BT && Math.abs(took - wait - 0.03) < 0.03, `${took.toFixed(2)} s, set for ${wait}`);
      said.push(took.toFixed(2));
    }
    const lift = started(Lifts['Strip carriage']);
    lift.adjust('wait', 0.3);
    lift.controller.force('P', 'out');
    lift.press('car2');
    until(lift, 'the brake off', (l) => l.works.brakeLifted, 30);
    until(lift, 'it to be let go', (l) => l.contacts.BF && !l.contacts.BK, 1);
    return `${said.join(' and ')} s`;
  });
}
