'use strict';

// The people: that they get where they are going in every elevator, that the car
// feels their weight, and that nothing done to it leaves them stranded or stuck.
function TrafficTests({ test, check }) {
  const { Pound, Capacity } = Hydraulics;
  const Kinds = {
    'Hydraulic': (doors) => new Lift(doors), 'Hydraulic computer': (doors) => new HydroComputerLift(doors), 'Traction, strip carriage': (doors) => new TractionLift(doors, 4, 'strip'),
    'Traction, pie plate': (doors) => new TractionLift(doors, 4, 'pie'), 'Traction, screw drive': (doors) => new TractionLift(doors, 4, 'screw'), 'Traction computer': (doors) => new TractionComputerLift(doors),
    'Two-speed AC': (doors) => new TwoSpeedLift(doors), 'MRL': (doors) => new MrlLift(doors),
  };
  const start = (make = Kinds.Hydraulic, doors = 'center') => { const lift = make(doors); lift.traffic.seed(11); return lift; };
  // What those in the car weigh, by where they stand.
  const aboard = ({ traffic }) => traffic.people.reduce((sum, p) => sum + (p.inside ? p.mass : 0), 0);
  const until = (lift, what, so, most = 90, each = () => {}) => {
    const from = lift.works.time;
    while (!so(lift)) {
      check(lift.works.time - from < most, `waited ${most} s for ${what}: ${lift.status[0]}, ${lift.traffic.people.map((p) => `${p.state} at ${p.floor + 1} for ${p.to + 1}`).join(', ')}`);
      lift.advance(0.05);
      each(lift);
    }
    return lift.works.time - from;
  };
  const riding = (n) => ({ traffic }) => traffic.people.filter((p) => p.state === 'riding').length === n;
  // One of them in the car, on the way up, away from any floor.
  const underWay = (make, doors) => {
    const lift = start(make, doors);
    lift.traffic.arrive([0, 2]);
    until(lift, 'the car under way', (l) => riding(1)(l) && l.h > 1);
    return lift;
  };

  for (const [name, make] of Object.entries(Kinds)) for (const doors of name === 'Hydraulic' ? ['center', 'single', 'two'] : ['center'])
    test(`${name}, ${Entrance[doors].name.toLowerCase()} doors: people get in, ride, and get out where they are going, and the car feels each one`, () => {
      const lift = start(make, doors), { traffic } = lift, trips = [[0, 2], [0, 1], [2, 0], [1, 0], [1, 2]], people = trips.map((t) => traffic.arrive(t)), out = new Set();
      let most = 0;
      until(lift, 'everyone to be carried', () => traffic.still, 240, () => {
        most = Math.max(most, lift.works.load);
        // Each foot over the sill counts for its share, so only between steps are the two the same.
        const crossing = traffic.people.some((p) => Math.abs(p.z - 0.09) < 0.16);
        if (!crossing) check(Math.abs(lift.works.load - aboard(lift)) < 1e-6, `the car has ${lift.works.load} kg, and they weigh ${aboard(lift)}`);
        for (const p of people) if (p.state === 'leaving' && !out.has(p)) { out.add(p); check(p.floor === p.to, `one for ${p.to + 1} got out at ${p.floor + 1}`); }
      });
      check(traffic.carried === trips.length && out.size === trips.length, `${traffic.carried} carried`);
      check(lift.works.load === 0 && most > 120 * Pound, `${lift.works.load} kg left in an empty car, ${most} at most`);
      check(!lift.faults.length, lift.faults.join(', '));
      return `${Math.round(lift.works.time)} s`;
    });

  test('Traffic: a hydraulic’s pressure and a traction machine’s current go by who is in the car', () => {
    const run = (make, people, measure) => { const lift = start(make); for (let k = 0; k < people; ++k) lift.traffic.arrive([0, 2]); lift.press('car3'); until(lift, 'everyone in, and at speed', (l) => riding(people)(l) && l.v > 0.4 && l.h > 1.2); return measure(lift.works); };
    const [a, b] = [0, 6].map((n) => run(Kinds.Hydraulic, n, (y) => y.jack / Hydraulics.Psi)), [c, d] = [0, 6].map((n) => run(Kinds['Traction, strip carriage'], n, (y) => y.current));
    check(b > a + 25, `${a} and ${b} psi`);
    check(d > c + 10, `${c} and ${d} A`);
    return `${a.toFixed(0)} and ${b.toFixed(0)} psi, ${c.toFixed(0)} and ${d.toFixed(0)} A`;
  });

  test('Traffic: nobody gets into a car that is full, and whoever is left behind is fetched once it has gone', () => {
    const lift = start(), { traffic } = lift;
    lift.configure({ load: 2200 * Pound });
    lift.advance(0.1);
    lift.reset();
    traffic.arrive([0, 2]);
    traffic.arrive([0, 2]);
    let most = 0;
    until(lift, 'both to be carried', () => traffic.carried === 2, 200, () => { most = Math.max(most, lift.works.load); });
    check(most <= Capacity, `${most / Pound} lb`);
    check(Math.abs(lift.works.load - 2200 * Pound) < 1e-6, 'the freight did not stay as it was');
  });

  for (const curtain of [true, false])
    test(`Traffic: with the light curtain ${curtain ? 'on, the doors never touch anyone' : 'off, they close on people and open again, and everyone gets through'}`, () => {
      const lift = start(), { traffic } = lift;
      lift.set('lightCurtain', curtain);
      for (let k = 0; k < 7; ++k) traffic.arrive([0, 2]);
      let force = 0, hold = 0;
      until(lift, 'all of them', () => traffic.carried === 7, 240, () => {
        force = Math.max(force, lift.car.obstruction === 'person' ? lift.car.obstructionForce : 0);
        // The doors are held to close as someone goes through.
        if (!curtain && !hold && lift.car.obstruction === 'person') { lift.hold('doorClose', true); hold = lift.works.time; }
        if (hold && lift.works.time > hold + 8) lift.hold('doorClose', false);
      });
      check(!curtain || force === 0, `${force} N on someone`);
      check(lift.car.obstruction === 'none' && !lift.jammed, 'the doorway was left blocked');
    });

  test('Traffic: a hand the user has put in the doorway stays there', () => {
    const lift = start();
    lift.hold('doorOpen', true);
    until(lift, 'the doors', (l) => l.control.state === 'open');
    lift.car.setObstruction('hand');
    lift.traffic.arrive([0, 1]);
    lift.advance(8);
    check(lift.car.obstruction === 'hand' && lift.traffic.people[0].state === 'waiting', `${lift.car.obstruction}, ${lift.traffic.people[0].state}`);
  });

  for (const name of ['Hydraulic', 'Traction, strip carriage', 'Traction computer'])
    test(`${name}: on a fire recall those in the car get out at the first floor, and the rest take the stairs`, () => {
      const lift = underWay(Kinds[name]), { traffic } = lift;
      traffic.arrive([2, 0]);
      lift.set('fire', 'on');
      until(lift, 'everyone out', () => !traffic.people.length, 120);
      check(lift.near === 0 && traffic.carried === 0 && lift.works.load === 0, `at ${lift.near + 1}, ${lift.works.load} kg`);
    });

  test('Traffic: with the power off between floors whoever is in the car rides on once it is back', () => {
    const lift = underWay(Kinds['Traction, strip carriage']);
    lift.set('power', false);
    lift.advance(10);
    check(riding(1)(lift) && lift.works.load > 0, 'nobody is in it');
    lift.set('power', true);
    until(lift, 'them to get there', (l) => l.traffic.carried === 1, 120);
  });

  test('Traffic: faults cleared leave them be, and a reset, other doors or Nobody has them gone, with their weight', () => {
    const lift = underWay();
    lift.clearFaults();
    check(lift.traffic.riding.length === 1, 'they went with the faults');
    lift.configure({ load: 300 });
    lift.traffic.dismiss();
    check(lift.traffic.still && Math.abs(lift.works.load) < 1e-6, `${lift.works.load} kg left`);
    for (const act of [(l) => l.reset(), (l) => l.restore(), (l) => l.fit('two')]) {
      const other = underWay();
      act(other);
      check(!other.traffic.people.length && other.works.load === other.works.settings.load, 'someone is left');
    }
    lift.traffic.set('rate', 5);
    lift.restore();
    check(lift.traffic.still, 'they still come after a reset');
  });

  test('Traffic: it keeps the elevator running while there is any, and lets it rest after', () => {
    const lift = start(), rest = () => { for (let k = 0; k < 40 * 60 && lift.running; ++k) lift.frame(1 / 30); return !lift.running; };
    check(rest(), 'it never rested');
    lift.traffic.send();
    check(lift.running && !lift.traffic.still, 'nobody came');
    for (let k = 0; k < 60; ++k) lift.frame(1 / 30);
    check(lift.running, 'it rested with someone there');
    check(rest() && lift.traffic.still, 'it did not rest once they had gone');
  });

  test('Traffic: more floors keep how many come and where they go', () => {
    const was = new Lift('center', 3), now = new Lift('center', 4);
    was.traffic.set('rate', 7);
    was.traffic.set('pattern', 'down');
    now.setLike(was);
    check(now.traffic.settings.rate === 7 && now.traffic.settings.pattern === 'down' && now.traffic.settings !== was.traffic.settings, 'they do not');
    check(new Lift().traffic.settings.rate === 0, 'there is traffic to start with');
  });

  // In this crowd one getting out was once held a millimeter too far over to start
  // through, by those standing round them, and everyone at the landing waited.
  test('Traffic: in a full car no one getting in or out is held in the open doorway by the rest', () => {
    const lift = new TractionComputerLift('center', 6), { traffic } = lift, since = new Map();
    lift.advance(0.3);
    traffic.seed(20);
    traffic.set('pattern', 'down');
    traffic.set('rate', 18);
    let worst = 0;
    for (let k = 0; k < 130 * 10; ++k) {
      lift.advance(0.1);
      for (const p of traffic.people) {
        const crossing = (p.state === 'entering' || p.state === 'alighting') && traffic.seen.passable, s = crossing ? (since.get(p) || 0) + 0.1 : 0;
        since.set(p, s);
        worst = Math.max(worst, s);
        check(s < 15, `one ${p.state} has been ${s.toFixed(0)} s in the open doorway, at ${p.x.toFixed(4)}, ${p.z.toFixed(4)}`);
      }
    }
    return `${worst.toFixed(1)} s at most, ${traffic.carried} carried`;
  });

  test('Traffic: in the rush no one is stuck, stands in a wall or is lost count of', () => {
    const lift = start(Kinds['Traction computer']), { traffic } = lift, { car, edge } = traffic.plan;
    traffic.set('pattern', 'up');
    traffic.set('rate', 20);
    let most = 0;
    for (let k = 0; k < 150 * 10; ++k) {
      lift.advance(0.1);
      most = Math.max(most, traffic.riding.length);
      check(lift.works.load <= Capacity, `${lift.works.load / Pound} lb`);
      for (const p of traffic.people) {
        check(Number.isFinite(p.x + p.z + p.turn) && p.stuck < 10, `one ${p.state} is stuck at ${p.x.toFixed(2)}, ${p.z.toFixed(2)}`);
        if (p.state === 'riding') check(p.x >= car[0] - 1e-9 && p.x <= car[1] + 1e-9 && p.z <= car[3] + 1e-9, `one stands in the cab’s wall at ${p.x.toFixed(2)}, ${p.z.toFixed(2)}`);
        else check(p.x >= edge[0] - 1e-9 && p.x <= edge[1] + 1e-9, 'one is off the landing');
      }
    }
    check(most >= 6 && traffic.carried >= 8, `${most} at most, ${traffic.carried} carried`);
    return `${traffic.carried} carried in 150 s, ${most} at once`;
  });

  test('People: each is drawn where they are, on the car’s floor in the car and on the landing’s out of it', () => {
    const lift = underWay(), building = new Building(lift.car.entrance, lift);
    lift.traffic.arrive([1, 0]);
    lift.advance(1);
    building.pose(lift, { eye: [2, 2, 9], camera: null });
    const { people } = lift.traffic, seen = building.people.figures.filter(({ root }) => root.visible);
    check(seen.length === people.length && people.length === 2, `${seen.length} drawn of ${people.length}`);
    seen.forEach(({ root: { local } }, k) => {
      const p = people[k], floor = p.inside ? lift.h : lift.floors[p.floor];
      check(local.every(Number.isFinite) && local[12] === p.x && local[14] === p.z && local[13] <= floor + 1e-9 && local[13] > floor - 0.05, `at ${local.slice(12, 15)}`);
    });
    // They share their shapes, however many there are.
    const [a, b] = seen.map(({ root }) => [...root.children[0].shapes.values()][0]);
    check(a === b, 'each has shapes of their own');
    lift.traffic.clear();
    building.pose(lift, { eye: [2, 2, 9], camera: null });
    check(building.people.figures.every(({ root }) => !root.visible), 'someone is still drawn');
  });
}
