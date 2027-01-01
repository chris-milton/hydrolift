'use strict';

// The people who use these elevators, as any passengers do (core/js/passengers.js), here
// with doors of every kind: where there is room for them in each car and landing, and when
// an elevator won't take them.
class Traffic extends Passengers {
  static Capacity = Hydraulics.Capacity;
  static Slow = 0.054;  // how much deeper the doorway is with a slow panel to each door

  get plan() {
    const { entrance: kind } = this.lift.car, { Slow, Outside, Waiting } = Traffic;
    if (this.planned?.kind === kind) return this.planned;
    const behind = kind.side && kind.panels > 1 ? Slow : 0, [x0, x1] = Cab.span(kind), z1 = 0.245 + behind;
    const [w0, w1] = kind.side ? [-Entrance.Half - 0.62, 1.5] : [-1.5, 1.5];
    return (this.planned = {
      kind, spots: Traffic.rows(x0, x1, z1, [1.1, 0.7, 0.3], Math.round((x1 - x0) / 0.5)),
      car: [x0 + 0.2, x1 - 0.2, z1 + 0.2, z1 + 1.36 - 0.2], inner: z1 + 0.24, outer: Outside - behind, wall: [-0.27 - behind, z1],
      edge: [w0, w1], waiting: Waiting.map(([x, z]) => [Math.min(w1 - 0.22, Math.max(w0 + 0.22, x)), z - behind]),
    });
  }
  get serving() { const { settings: s, contacts: c } = this.lift; return super.serving && s.fire === 'off' && s.fire2 === 'off' && !c.FS && !c.LO; }
  // Nobody starts in past the buzzer.
  get nudging() { return !!this.lift.contacts.NT; }
}
// The door simulator has a hand and a gauge to put in the doorway, and here there are people.
Traffic.standIn(Mechanism, (doors) => (doors.entrance.side ? Entrance.Half + 0.2 : 0.2));
