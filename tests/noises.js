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
      for (const s of noises.strikes) heard.push({ ...s, time: lift.works.time - from, near: lift.near });
      each(noises.steady, lift);
    }
    return heard;
  };
  const started = (Kind) => { const lift = new Kind(), noises = Noises.of(lift); noises.listen(); return [lift, noises]; };
  const rings = (heard) => heard.filter(({ name }) => name === 'gong' || name === 'chime').map(({ name, near }) => `${name} ${near + 1}`).join(', ');

  for (const Kind of [Lift, TractionLift]) {
    const traction = Kind === TractionLift, which = traction ? 'Traction' : 'Hydraulic', top = traction ? 4 : 3;

    test(`${which}: every relay is heard each time it pulls in, and nothing before it is called`, () => {
      const [lift, noises] = started(Kind);
      check(run(lift, noises, 1).length === 0 && Object.keys(noises.steady).length === 0, 'it is heard at rest');
      const heard = run(lift, noises, 30, [[0, 'car2']]), { relays } = lift.controller, pulled = relays.reduce((sum, r) => sum + r.operations, 0);
      const count = (...names) => heard.filter(({ name }) => names.includes(name)).length;
      const magnets = lift.controller.magnets.reduce((sum, r) => sum + r.operations, 0), released = heard.filter(({ name, place }) => name === 'click' && place === 'stepper').length;
      check(count('click', 'slam', 'notch') - released === pulled, `${count('click', 'slam', 'notch') - released} heard of ${pulled}`);
      check(count('notch') === magnets && (magnets > 0) === traction, `${count('notch')} notches for ${magnets}`);
      return `${pulled} pulled in`;
    });

    test(`${which}: the gong rings once for up, twice for down, once with nowhere to go, and a chime for each floor passed`, () => {
      const [lift, noises] = started(Kind);
      const up = rings(run(lift, noises, 70, [[0, `car${top}`], [35, 'car1']])), passing = Array.from({ length: top - 2 }, (_, k) => k + 2);
      const want = [...passing.map((k) => `chime ${k}`), `gong ${top}`, ...passing.reverse().map((k) => `chime ${k}`), 'gong 1'].join(', ');
      check(up === want, `${up}, not ${want}`);
      const [again, ears] = started(Kind);
      const on = rings(run(again, ears, 45, [[0, 'car2'], [1, `car${top}`]])).split(', ').slice(0, 2).join();
      check(on.startsWith('gong 2') && !on.endsWith('gong 2'), `going on up: ${on}`);
      const down = rings(run(again, ears, 45, [[0, 'hall2D'], [0.5, 'car1']]));
      check(down.endsWith('gong 2, gong 2, gong 1'), `going on down: ${down}`);
      return `${want}; down ${down}`;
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
      const names = new Set(), places = new Set(), building = traction ? new TractionBuilding(Entrance.all[0]) : new Building(Entrance.all[0]);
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
    check(least < 20 && most > 110 && most < 125, `from ${least} to ${most} Hz`);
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
