'use strict';

// What is heard of either elevator, checked against what it does. Whether it
// sounds right is for an ear.
const NoiseTests = ({ test, check }) => {
  const Frame = 1 / 60;
  // Runs it as the page does, a frame at a time, with calls at their times, and
  // gives all that was struck.
  const run = (lift, noises, seconds, calls = [], each = () => {}) => {
    const heard = [], todo = [...calls], from = lift.works.time;
    for (let t = 0; t < seconds; t += Frame) {
      while (todo.length && todo[0][0] <= t) { const [, what] = todo.shift(); if (typeof what === 'string') lift.press(what); else what(lift); }
      lift.frame(Frame);
      noises.listen();
      for (const s of noises.strikes) heard.push({ ...s, time: lift.works.time - from, floor: lift.floors.findIndex((_, i) => lift.indicated(i)) });
      each(noises.steady, lift);
    }
    return heard;
  };
  const started = (Kind) => { const lift = new Kind(), noises = Noises.of(lift); noises.listen(); return [lift, noises]; };
  const rings = (heard) => heard.filter(({ name }) => /^chimes?$/.test(name)).map(({ name, floor }) => `${name} ${floor + 1}`).join(', ');

  class PieLift extends TractionLift { constructor() { super('center', 4, 'pie'); } }
  class ScrewLift extends TractionLift { constructor() { super('center', 4, 'screw'); } }
  for (const Kind of [Lift, TractionLift, PieLift, ScrewLift, HydroComputerLift, TractionComputerLift, TwoSpeedLift, MrlLift]) {
    const traction = new Kind() instanceof TractionLift, which = { PieLift: 'Pie plate', ScrewLift: 'Screw drive', TwoSpeedLift: 'Two-speed AC', MrlLift: 'MRL' }[Kind.name] || `${traction ? 'Traction' : 'Hydraulic'}${Kind.name.includes('Computer') ? ' computer' : ''}`, top = traction ? 4 : 3;

    test(`${which}: every relay is heard each time it pulls in, and nothing before it is called`, () => {
      const [lift, noises] = started(Kind);
      check(run(lift, noises, 1).length === 0 && Object.keys(noises.steady).length === 0, 'it is heard at rest');
      const heard = run(lift, noises, 30, [[0, 'car2']]), { relays } = lift.controller, pulled = relays.reduce((sum, r) => sum + r.operations, 0);
      const count = (...names) => heard.filter(({ name }) => names.includes(name)).length;
      check(count('click', 'slam') === pulled, `${count('click', 'slam')} heard of ${pulled}`);
      // The selectors make no noise of their own: only their relays in the
      // controller do.
      check(heard.every(({ place }) => place !== 'selector'), 'the selector is heard');
      return `${pulled} pulled in`;
    });

    test(`${which}: the lantern chimes once for up, twice for down, once with nowhere to go`, () => {
      const [lift, noises] = started(Kind), chimes = (...calls) => rings(run(lift, noises, 60, calls));
      const up = chimes([0, 'car2'], [1, `car${top}`]), down = chimes([0, 'hall2D'], [0.5, 'car1']);
      check(up === `chime 2, chime ${top}`, `going up: ${up}`);
      check(down === 'chimes 2, chimes 2, chime 1', `going down: ${down}`);
      return `up ${up}; down ${down}`;
    });

    test(`${which}: the buzzer sounds a moment for every floor it comes to, the last of them too`, () => {
      const [lift, noises] = started(Kind);
      let at = 1;
      // By one floor and by all of them, each way, and with a stop between.
      for (const [to, ...calls] of [[2, 'car2'], [1, 'car1'], [top, `car${top}`], [1, 'car1'], [top, 'car2', `car${top}`], [top - 1, `car${top - 1}`], [1, 'car1']]) {
        const want = [], from = at;
        while (at !== to) want.push(`buzz ${at += Math.sign(to - at)}`);
        const buzzes = [];
        let on = false;
        run(lift, noises, 40, calls.map((call, k) => [k, call]), ({ buzzer }) => { if (buzzer && !on) buzzes.push({ at: lift.floors.findIndex((_, i) => lift.indicated(i)) + 1, long: 0 }); if ((on = !!buzzer)) buzzes[buzzes.length - 1].long += Frame; });
        check(buzzes.every(({ long }) => long > 0.28 && long < 0.38), `for ${buzzes.map(({ long }) => long.toFixed(2)).join(', ')} s`);
        const heard = buzzes.map(({ at }) => `buzz ${at}`).join(', ');
        check(heard === want.join(', '), `from ${from} to ${to}: ${heard || 'nothing'}, not ${want.join(', ')}`);
      }
    });

    test(`${which}: paused it is silent, and what it did unheard is let go by`, () => {
      const [lift, noises] = started(Kind);
      run(lift, noises, 5, [[0, 'car2']]);
      check(Object.keys(noises.steady).length > 2, 'it is not heard running');
      lift.setPaused(true);
      noises.listen();
      check(Object.keys(noises.steady).length === 0 && !noises.strikes.length, 'it is heard paused');
      lift.advance(20);
      check(noises.listen().strikes.length === 0, `${noises.strikes.length} strikes at once`);
      lift.setPaused(false);
      lift.reset();
      check(noises.listen().strikes.length === 0, 'the reset is heard');
    });

    test(`${which}: everything heard has a sound and a place, whatever goes wrong`, () => {
      const names = new Set(), places = new Set(), building = new (Kind === MrlLift ? MrlBuilding : traction ? TractionBuilding : Building)(Entrance.all[0], new Kind());
      const wrong = traction ? [{ ropes: true }, { wear: 1, grooves: 1 }, { brakeStuck: true, lining: 1 }] : [{ burst: true, rupture: false }, { burst: true }, { tank: 0.3 }, { belts: true }];
      for (const failing of wrong) {
        const [lift, noises] = started(Kind);
        const heard = run(lift, noises, 26, [[0, `car${top}`], [9, (l) => l.configure(failing)], [14, (l) => l.set('fire', 'on')]], (steady) => {
          for (const [name, { loud, pitch }] of Object.entries(steady)) {
            names.add(name);
            check(Sound.Steady[name], `${name} has no sound`);
            check(loud > 0 && loud < 1.5 && (Sound.Steady[name].at || pitch >= 0), `${name}: ${loud} at ${pitch}`);
            places.add(Sound.Steady[name].place);
          }
        });
        for (const { name, place, loud, pitch, ago } of heard) {
          check(Sound.Struck[name], `${name} has no sound`);
          check(loud > 0 && loud <= 1 && pitch > 0.5 && ago >= 0 && ago <= Frame + 2e-3, `${name}: ${loud}, ${pitch}, ${ago} ago`);
          names.add(name);
          places.add(place);
        }
        const at = building.places(lift);
        for (const place of places) check(at[place]?.at.every(Number.isFinite), `nowhere called ${place}`);
      }
      return [...names].join(', ');
    });
  }

  test('Hydraulic: the pump is heard while it turns, higher as it speeds up, and the valve only on the way down', () => {
    const [lift, noises] = started(Lift);
    let least = Infinity, most = 0;
    run(lift, noises, 30, [[0, 'car2']], (steady, { works: y }) => {
      check(!steady.pump || y.shaft > 0, 'the pump is heard standing');
      if (steady.pump) { least = Math.min(least, steady.pump.pitch); most = Math.max(most, steady.pump.pitch); }
      check(!steady.valve, 'the down valve is heard going up');
    });
    check(least < 20 && most > 73 && most < 84, `from ${least} to ${most} Hz`);
    let valve = 0;
    run(lift, noises, 30, [[0, 'car1']], (steady) => { check(!steady.pump && !steady.unitHum, 'the pump is heard going down'); valve = Math.max(valve, steady.valve?.loud || 0); });
    check(valve > 0.4, `the valve no louder than ${valve}`);
    return `${Math.round(most)} Hz`;
  });

  test('Traction: the generator set is heard until it has run down, and the brake once off and once on', () => {
    const [lift, noises] = started(TractionLift);
    let quiet = false;
    const heard = run(lift, noises, 140, [[0, 'car2']], (steady, { works: y }) => { check(!steady.wind || y.set > 0, 'the set is heard standing'); quiet = !Object.keys(steady).length; });
    const brake = heard.filter(({ place }) => place === 'brake').map(({ name }) => name).join();
    check(brake === 'lift,set', brake);
    check(quiet && !lift.running, 'it is never quiet again');
  });
};
