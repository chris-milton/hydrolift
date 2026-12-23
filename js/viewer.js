'use strict';

// Where the building is seen from: the door simulator's camera, let go as far
// as the building does, with places of its own to stand. Some of them go with
// the car, so that one can ride along.
class Viewer extends Camera {
  constructor(building) {
    super();
    this.now = this.copy({ ...this.now, turn: 0.42, rise: 0.1 });
    this.goal = this.copy(this.now);
    this.riding = false;
    this.height = 0;
    this.building = building;
  }

  get building() { return this.built; }
  set building(building) {
    this.built = building;
    const { frame, room } = building;
    this.limits = [[room.x0 - 0.3, building.right + 0.3], [Hydraulics.CylinderFoot - 0.3, Building.Top + 0.2], [-2.5, building.back + 0.3]];
    this.resize(this.aspect, this.covered, frame);
  }

  get home() {
    const { target, distance } = super.home;
    return { target: [target[0], target[1], 0.6], distance };
  }

  whole(at_once = false) {
    this.riding = false;
    super.whole(at_once);
  }

  // The car's height now; riding along, the view goes with it.
  follow(h) {
    const by = h - this.height;
    this.height = h;
    if (!this.riding || !by) return;
    for (const v of [this.goal, this.now]) v.target[1] += by;
  }

  pan(dx, dy) {
    const { turn, rise } = this.now;
    const right = [Math.cos(turn), 0, -Math.sin(turn)];
    const up = [-Math.sin(rise) * Math.sin(turn), Math.cos(rise), -Math.sin(rise) * Math.cos(turn)];
    for (const v of [this.goal, this.now])
      v.target = v.target.map((t, i) => Math.min(this.limits[i][1], Math.max(this.limits[i][0], t - right[i] * dx - up[i] * dy)));
  }

  // The places to look from: a point, how much is to be seen to either side
  // of it and up and down, the way to look, and whether it rides with the car.
  places(lift) {
    const b = this.built, h = lift.hydraulics.h, { room } = b, [mx, mz] = b.middle, [vx, vy] = room.valveAt, { cx, foot, top } = room.cabinet;
    const near = Lift.Floors[lift.near], pi = Math.PI, handing = lift.car.entrance.side ? 0.25 : 0;
    return {
      car: { at: [mx, h + 1.25, 0.5], wide: 1.5, high: 1.75, turn: 0.42, rise: 0.12, rides: true },
      doors: { at: [handing, h + Entrance.Height + 0.02, 0.1], wide: 0.95, high: 0.6, turn: 0.28, rise: 0.1, rides: true },
      top: { at: [mx, h + Cab.Height + 0.25, mz], wide: 1.35, high: 0.75, turn: 0.55, rise: 0.5, rides: true },
      switches: { at: [b.rails[0] + 0.03, h + 1.72, mz + 0.12], wide: 0.42, high: 0.5, turn: -0.5, rise: 0.12, rides: true },
      landing: { at: [0, near + 1.25, -0.2], wide: 1.4, high: 1.5, turn: pi + 0.35, rise: 0.08 },
      pit: { at: [mx, -0.72, mz], wide: 1.25, high: 0.62, turn: 0.4, rise: 0.22 },
      jack: { at: [mx, -2.6, mz], wide: 1.6, high: 3.1, turn: 0.3, rise: 0.05 },
      unit: { at: [room.unit.u + 0.12, 0.74, room.unit.cz], wide: 1.05, high: 0.86, turn: 0.3, rise: 0.16 },
      valve: { at: [vx - 0.05, vy + 0.03, room.unit.cz + 0.38], wide: 0.32, high: 0.16, turn: 0.12, rise: 0.12 },
      controller: { at: [cx, (foot + top) / 2, room.cabinet.face], wide: 0.5, high: 0.62, turn: 0.1, rise: 0.06 },
    };
  }
  go(name, lift) {
    const { at, wide, high, turn, rise, rides } = this.places(lift)[name];
    const t = Math.tan(Renderer.FieldOfView / 2), distance = Math.max(high / (t * (1 - this.covered)), wide / (t * this.aspect));
    this.riding = !!rides;
    this.goal = { target: [at[0], at[1] + (this.covered * distance * t) * Math.cos(rise), at[2]], distance, rise, turn: turn + 2 * Math.PI * Math.round((this.goal.turn - turn) / (2 * Math.PI)) };
  }
}
