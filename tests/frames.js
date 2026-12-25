'use strict';

// The page's drawings, by a screen that is renewed by hand.
function FrameTests({ test, check }) {
  // A screen renewed every so many milliseconds, and what is drawn on it for
  // as long as goes() says there is more to come.
  const screen = (goes, every = 1000 / 60) => {
    const s = { now: 1000, every, asked: [], drawn: 0, told: [], late: 0, time: 0 };
    // Each takes a while to draw, by the clock.
    s.frames = new Frames((seconds) => { ++s.drawn; s.time += seconds; s.late += every / 3; return goes(seconds, s); }, (step) => s.asked.push(step), () => s.now + s.late);
    s.frames.told = (rate) => s.told.push(rate);
    s.renew = (times) => {
      let most = 0;
      for (let k = 0; k < times; ++k) {
        s.now += s.every;
        s.late = 0;
        const steps = s.asked.splice(0);
        most = Math.max(most, steps.length);
        for (const step of steps) step(s.now);
      }
      return most;
    };
    return s;
  };

  test('A frame is drawn once, whatever asks for another in the midst of it', () => {
    let left = 200;
    const s = screen((seconds, { frames, drawn }) => { if (drawn % 7 === 0) { frames.refresh(); frames.refresh(); } return --left > 0; });
    s.frames.refresh();
    s.frames.refresh();
    const most = s.renew(400);
    check(most === 1, `${most} drawn at once`);
    // Asked for in the very last of them there is one more.
    check(s.drawn >= 200 && s.drawn <= 201 && !s.asked.length, `${s.drawn} drawn`);
  });

  test('A computer that falls behind is told of it once a while, however slow it is, and draws no more for it', () => {
    for (const [every, late] of [[1000 / 60, false], [1000 / 45, false], [40, true], [120, true], [260, true], [1000, false]]) {
      let behind = 0;
      const s = screen(() => true, every);
      s.frames.behind = () => { ++behind; s.frames.refresh(); };
      s.frames.refresh();
      const times = Math.round(10000 / every), most = s.renew(times);
      check(most === 1 && s.drawn === times, `${s.drawn} drawn in ${times}, ${every.toFixed(0)} ms apart`);
      check(late ? behind >= 4 && behind <= 7 : behind === 0, `told ${behind} times, ${every.toFixed(0)} ms apart`);
    }
  });

  test('The frame rate it tells is what is drawn, and at rest there is none', () => {
    for (const rate of [60, 144, 30, 7]) {
      let going = true;
      const s = screen(() => going, 1000 / rate);
      s.frames.refresh();
      s.renew(3 * rate);
      check(Math.abs(s.time - 3) < 0.01, `${s.time} s went by in three`);
      check(s.told.length >= 4 && s.told.every((r) => Math.abs(r - rate) < 0.01), `${s.told}, not ${rate}`);
      going = false;
      s.renew(2);
      check(s.told[s.told.length - 1] === 0 && !s.asked.length, 'not at rest');
      // The rest between is not counted.
      going = true;
      s.told.length = 0;
      s.now += 60000;
      s.frames.refresh();
      s.renew(2 * rate);
      check(s.told.length && s.told.every((r) => Math.abs(r - rate) < 0.01), `${s.told} after a rest, not ${rate}`);
    }
  });
}
