'use strict';

// The page's drawings: one each time the screen is renewed for as long as
// anything moves, and none when nothing does. It counts how many that comes to,
// and says when they fall behind.
class Frames {
  // draw(seconds) makes one, so long after the last, and says whether there is
  // more to come.
  constructor(draw, ask = (step) => requestAnimationFrame(step), clock = () => performance.now()) {
    Object.assign(this, { draw, ask, clock });
    this.told = () => {};    // how many a second, twice a second, and 0 at rest
    this.behind = () => {};  // most of the last second and a half's were late
    this.asked = this.drawing = this.moving = false;
    this.last = 0;
    this.count = { n: 0, time: 0 };
    this.spell = { n: 0, time: 0, late: 0 };
  }

  // Another is wanted. There is one however often it is asked for, and in the
  // midst of drawing, too: with two under way each would go on asking for its
  // next, and all of it would be drawn twice.
  refresh() {
    if (this.asked) return;
    this.asked = true;
    if (!this.drawing && !this.moving) this.last = this.clock();  // after a rest
    this.ask((now) => this.step(now));
  }

  step(now) {
    this.asked = false;
    const seconds = Math.max(0, (now - this.last) / 1000), going = this.moving;
    this.last = now;
    this.moving = false;
    this.drawing = true;
    try { this.moving = !!this.draw(seconds); } finally { this.drawing = false; }
    if (going) this.time(seconds);
    if (this.moving) { this.refresh(); return; }
    this.count = { n: 0, time: 0 };
    this.told(0);
  }

  time(seconds) {
    const { count, spell } = this;
    ++count.n;
    count.time += seconds;
    if (count.time >= 0.5) {
      this.told(count.n / count.time);
      this.count = { n: 0, time: 0 };
    }
    // A page out of sight gets about one a second, which is no sign of a slow
    // computer.
    if (seconds > 0.5) return;
    ++spell.n;
    spell.time += seconds;
    spell.late += seconds > 0.027;
    if (spell.time < 1.5) return;
    this.settle();
    if (spell.late > (2 / 3) * spell.n) this.behind();
  }
  // Judge it afresh from here.
  settle() { this.spell = { n: 0, time: 0, late: 0 }; }
}
