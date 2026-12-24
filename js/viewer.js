'use strict';

// Where the building is seen from: the door simulator's camera, let go as far
// as the building does, with places of its own to stand. Some of them go with
// the car, so that one can ride along, or with what goes up and down in a
// selector.
class Viewer extends Camera {
  constructor(building) {
    super();
    this.now = this.copy({ ...this.now, turn: 0.42, rise: 0.1 });
    this.goal = this.copy(this.now);
    // Whether the view goes with what it is on, which that is, and how high it
    // was.
    this.riding = false;
    this.mount = 'car';
    this.height = 0;
    this.building = building;
  }

  get building() { return this.built; }
  set building(building) {
    this.built = building;
    this.limits = building.limits;
    this.resize(this.aspect, this.covered, building.frame);
  }

  get home() {
    const { target, distance } = super.home;
    return { target: [target[0], target[1], 0.6], distance };
  }

  whole(at_once = false) {
    this.riding = false;
    this.mount = 'car';
    super.whole(at_once);
  }

  // Riding along, the view goes up and down with the car or the like.
  follow(lift) {
    const h = this.mount === 'car' ? lift.h : this.built.room.selectorLevel, by = h - this.height;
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

  // To one of the building's places.
  go(name, lift) {
    const { at, wide, high, turn, rise, rides } = this.built.places(lift)[name];
    const t = Math.tan(Renderer.FieldOfView / 2), distance = Math.max(high / (t * (1 - this.covered)), wide / (t * this.aspect));
    this.riding = !!rides;
    this.mount = rides === 'selector' ? rides : 'car';
    this.follow(lift);
    this.goal = { target: [at[0], at[1] + (this.covered * distance * t) * Math.cos(rise), at[2]], distance, rise, turn: turn + 2 * Math.PI * Math.round((this.goal.turn - turn) / (2 * Math.PI)) };
  }
}
