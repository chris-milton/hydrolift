'use strict';

// Makes the noises heard, with no recordings: the steady ones from tones and
// filtered hiss, and the strikes from a few rings and a burst of hiss each,
// worked out once. Each comes from where it is in the building, so it is
// louder, clearer and to one side by where the building is seen from.
class Sound {
  // The steady noises: where each is, how loud, and what it is made of. A tone
  // has its harmonics' strengths from the first up; a hiss is let through
  // around its pitch, the more narrowly the higher `q`. `at` is the pitch of
  // one whose pitch does not change, and `quick` how long one takes to start and
  // stop that does so at once.
  static Steady = {
    operator: { place: 'doors', loud: 0.036, tone: [1, 0.3, 0.5, 0.1, 0.18] },
    panels: { place: 'doors', loud: 0.21, q: 0.8 },
    grit: { place: 'landing', loud: 0.2, q: 1.5, at: 2700 },
    ride: { place: 'car', loud: 0.22, q: 0.7 },
    // The buzzer's harmonics are as measured of a real one: 362.5 Hz, with most of
    // it from its tenth to its seventeenth.
    buzzer: { place: 'car', loud: 0.1, quick: 0.004, tone: [0.06, 0.04, 0.07, 0.04, 0.12, 0.08, 0.12, 0.24, 0.35, 0.7, 0.3, 0.4, 0.25, 0.25, 0.5, 0.77, 0.56, 0.22, 0.12, 0.03, 0.05, 0.06, 0.15, 0.15, 0.15, 0.09, 0.1, 0.09, 0.08, 0.06, 0.06, 0.03], at: 362.5 },
    // The hydraulic's.
    unitHum: { place: 'unit', loud: 0.1, tone: [1, 0.42, 0.24, 0.1, 0.07, 0.04], at: 120 },
    motor: { place: 'unit', loud: 0.07, tone: [0.5, 1, 0.45, 0.8, 0.3, 0.5, 0.2, 0.3, 0.12, 0.2] },
    fan: { place: 'unit', loud: 0.12, q: 0.7 },
    pump: { place: 'unit', loud: 0.1, tone: [1, 0.6, 0.5, 0.35, 0.3, 0.22, 0.1, 0.08] },
    oil: { place: 'valve', loud: 0.24, q: 0.6 },
    valve: { place: 'valve', loud: 0.34, q: 0.6 },
    spray: { place: 'jack', loud: 0.7, q: 0.35, at: 1400 },
    gargle: { place: 'unit', loud: 0.75, q: 1.1 },
    squeal: { place: 'unit', loud: 0.06, tone: [1, 0.7, 0.5, 0.3, 0.2, 0.1] },
    // The traction one's.
    setHum: { place: 'set', loud: 0.07, tone: [1, 0.42, 0.24, 0.1, 0.07, 0.04], at: 120 },
    rotor: { place: 'set', loud: 0.06, tone: [0.6, 1, 0.5, 0.7, 0.3, 0.4, 0.2, 0.2] },
    whine: { place: 'set', loud: 0.016, tone: [1, 0.25, 0.1] },
    wind: { place: 'set', loud: 0.085, q: 0.9 },
    motorHum: { place: 'machine', loud: 0.085, tone: [1, 0.42, 0.24, 0.1, 0.07, 0.04], at: 120 },
    growl: { place: 'machine', loud: 0.05, tone: [0.5, 1, 0.55, 0.8, 0.35, 0.45, 0.25, 0.2], at: 60 },
    motorFan: { place: 'machine', loud: 0.06, q: 0.8 },
    pulses: { place: 'machine', loud: 0.072, tone: [1, 0.55, 0.4, 0.18, 0.1], at: 360 },
    choke: { place: 'drive', loud: 0.08, tone: [0.5, 0.3, 1, 0.15, 0.1, 0.5], at: 120 },
    driveFan: { place: 'drive', loud: 0.05, q: 0.8, at: 420 },
    magnets: { place: 'machine', loud: 0.035, tone: [1, 0.3, 0.12, 0.05] },
    carrier: { place: 'drive', loud: 0.0035, tone: [1] },
    armature: { place: 'machine', loud: 0.05, tone: [1, 0.4, 0.3, 0.12, 0.1] },
    gears: { place: 'machine', loud: 0.1, tone: [0.4, 0.7, 1, 0.8, 0.9, 0.5, 0.6, 0.3, 0.35, 0.2, 0.2, 0.1] },
    ropes: { place: 'machine', loud: 0.3, q: 4, at: 520 },
    governor: { place: 'governor', loud: 0.05, tone: [0.4, 1, 0.6, 0.7, 0.4, 0.3, 0.2] },
    wedges: { place: 'safeties', loud: 0.9, q: 2.2 },
  };
  // The strikes: how loud, how long, their rings as [Hz, strength, how long
  // each takes to die to about a third], their burst of hiss as [strength, how
  // long, how dull, 0 to 1], and when else they land, as [after, strength].
  static Struck = {
    click: { loud: 0.2, long: 0.06, rings: [[1850, 0.5, 0.005], [3100, 0.6, 0.004], [4700, 0.35, 0.003], [430, 0.45, 0.009]], hiss: [0.8, 0.0018, 0.2], again: [[0.0042, 0.35], [0.0075, 0.14]] },
    clack: { loud: 0.12, long: 0.05, rings: [[1350, 0.6, 0.006], [2450, 0.4, 0.004], [360, 0.5, 0.009]], hiss: [0.5, 0.002, 0.45], again: [[0.006, 0.25]] },
    slam: { loud: 0.55, long: 0.22, rings: [[135, 1, 0.03], [310, 0.8, 0.02], [820, 0.5, 0.012], [1900, 0.35, 0.007], [3300, 0.2, 0.004]], hiss: [0.7, 0.004, 0.4], again: [[0.009, 0.4], [0.017, 0.15]] },
    unslam: { loud: 0.36, long: 0.18, rings: [[165, 0.8, 0.024], [390, 0.7, 0.016], [980, 0.45, 0.01], [2300, 0.2, 0.005]], hiss: [0.5, 0.004, 0.5], again: [[0.012, 0.35]] },
    solenoid: { loud: 0.22, long: 0.1, rings: [[620, 0.8, 0.01], [1480, 0.6, 0.008], [2700, 0.25, 0.004]], hiss: [0.4, 0.002, 0.4], again: [] },
    lift: { loud: 0.5, long: 0.4, rings: [[96, 1, 0.045], [235, 0.8, 0.04], [540, 0.5, 0.03], [1230, 0.3, 0.018], [2150, 0.15, 0.01]], hiss: [0.5, 0.005, 0.5], again: [[0.014, 0.3]] },
    set: { loud: 0.7, long: 0.45, rings: [[78, 1, 0.055], [185, 0.9, 0.045], [430, 0.55, 0.035], [1010, 0.35, 0.02], [1800, 0.15, 0.012]], hiss: [0.7, 0.007, 0.55], again: [[0.011, 0.45]] },
    latch: { loud: 0.36, long: 0.25, rings: [[760, 0.6, 0.02], [1720, 0.8, 0.024], [2950, 0.5, 0.018], [4300, 0.25, 0.01]], hiss: [0.6, 0.002, 0.2], again: [[0.021, 0.45]] },
    unlatch: { loud: 0.28, long: 0.2, rings: [[640, 0.6, 0.018], [1450, 0.8, 0.018], [2600, 0.4, 0.012]], hiss: [0.5, 0.003, 0.3], again: [[0.034, 0.35]] },
    gate: { loud: 0.14, long: 0.05, rings: [[2200, 0.6, 0.004], [3900, 0.4, 0.003]], hiss: [0.6, 0.0015, 0.1], again: [] },
    bump: { loud: 0.5, long: 0.3, rings: [[88, 1, 0.04], [172, 0.7, 0.03], [410, 0.3, 0.014]], hiss: [0.35, 0.012, 0.85], again: [] },
    bang: { loud: 1, long: 0.9, rings: [[52, 1, 0.12], [97, 0.9, 0.09], [210, 0.7, 0.07], [470, 0.5, 0.05], [1130, 0.25, 0.03]], hiss: [0.9, 0.04, 0.6], again: [[0.03, 0.5], [0.075, 0.25]] },
    clank: { loud: 0.7, long: 0.8, rings: [[330, 0.6, 0.09], [870, 0.8, 0.11], [1590, 0.6, 0.08], [2740, 0.4, 0.05]], hiss: [0.7, 0.003, 0.2], again: [[0.045, 0.35]] },
    // The hall lantern's chime, as measured of a real one: an electronic tone of
    // 960 Hz, that rings a second and a half for up, and for down is cut short twice.
    chime: { loud: 0.3, long: 1.46, rings: [[960, 1, 0.39], [1921, 0.03, 0.3]], hiss: [0, 0.001, 0], again: [] },
    chimes: { loud: 0.3, long: 0.4, rings: [[960, 1, 0.9], [1921, 0.03, 0.9]], hiss: [0, 0.001, 0], again: [] },
    // The car's, at each floor: one plain tone, a fifth over the chime's, as loud from
    // its start to its end.
    beep: { loud: 0.17, long: 0.12, rings: [[1440, 1, Infinity]], hiss: [0, 0.001, 0], again: [] },
  };
  static Lull = 0.4;   // with no word for this long, the steady noises stop
  // How far off a thing is half as loud as close by: at least this, and farther
  // the farther back the whole is seen from, or little would reach there.
  static Near = 2.5;
  static Back = 0.32;

  constructor(context, volume = 0.6) {
    this.context = context;
    const c = context;
    this.chance = 11;
    this.places = {};
    this.voices = {};
    this.struck = {};
    this.awake = -1;

    // Everything meets here, and what is too loud is rounded off, not cut.
    this.master = c.createGain();
    this.volume = volume;
    const limit = c.createWaveShaper(), Points = 1025, knee = 0.6;
    limit.curve = Float32Array.from({ length: Points }, (_, i) => {
      const x = 3 * ((2 * i) / (Points - 1) - 1), a = Math.abs(x);
      return Math.sign(x) * (a < knee ? a : knee + (0.98 - knee) * Math.tanh((a - knee) / (0.98 - knee)));
    });
    const share = c.createGain();
    share.gain.value = 1 / 3;
    this.master.connect(share).connect(limit).connect(c.destination);
    // The hoistway's and machine room's bare walls.
    this.hiss = this.buffer(3, () => this.random());
    const Tail = 1.1;
    let dull = [0, 0];
    const echo = c.createBuffer(2, Math.ceil(Tail * c.sampleRate), c.sampleRate);
    for (const side of [0, 1]) {
      const data = echo.getChannelData(side);
      for (let i = 0; i < data.length; ++i) {
        const t = i / c.sampleRate;
        dull[side] += 0.35 * (this.random() - dull[side]);
        data[i] = t < 0.006 ? 0 : dull[side] * Math.exp(-t / 0.19);
      }
    }
    this.echo = c.createConvolver();
    this.echo.buffer = echo;
    const wet = c.createGain();
    wet.gain.value = 0.35;
    this.echo.connect(wet).connect(this.master);
  }

  get volume() { return this.level; }
  set volume(level) {
    this.level = level;
    this.master.gain.setTargetAtTime(4 * level * level, this.context.currentTime, 0.03);
  }

  // From -1 to 1, the same ones each time.
  random() { return ((this.chance = (this.chance * 16807) % 2147483647) / 2147483647) * 2 - 1; }
  buffer(seconds, sample) {
    const { context: c } = this, b = c.createBuffer(1, Math.ceil(seconds * c.sampleRate), c.sampleRate), data = b.getChannelData(0);
    for (let i = 0; i < data.length; ++i) data[i] = sample(i / c.sampleRate, i);
    return b;
  }

  // ---- What it is made of. ----

  // A strike worked out, as loud at its loudest as 1.
  strikeOf(name) {
    if (this.struck[name]) return this.struck[name];
    const { long, rings, hiss: [strength, dies, dull], again } = Sound.Struck[name], { sampleRate } = this.context;
    const once = this.buffer(long, (t) => {
      let v = 0;
      for (const [hz, a, fade] of rings) if (t < 9 * fade) v += a * Math.exp(-t / fade) * Math.sin(2 * Math.PI * hz * t);
      return v;
    }), data = once.getChannelData(0);
    let soft = 0;
    for (let i = 0; i < Math.min(data.length, 9 * dies * sampleRate); ++i) {
      soft += (1 - dull) * (this.random() - soft);
      data[i] += strength * soft * Math.exp(-i / sampleRate / dies);
    }
    const first = data.slice();
    for (const [after, a] of again) for (let i = Math.round(after * sampleRate), j = 0; i < data.length; ++i, ++j) data[i] += a * first[j];
    const most = data.reduce((m, v) => Math.max(m, Math.abs(v)), 0), end = Math.round(0.01 * sampleRate);
    for (let i = 0; i < data.length; ++i) data[i] *= Math.min(1, (data.length - i) / end) / most;
    return (this.struck[name] = once);
  }

  // Somewhere in the building. The steady noises there pass a gate that shuts
  // by itself unless it is held open, so that none drones on when the page
  // stops running.
  place(name) {
    if (this.places[name]) return this.places[name];
    const { context: c } = this, gain = c.createGain(), far = c.createBiquadFilter(), side = c.createStereoPanner(), gate = c.createGain();
    far.type = 'lowpass';
    far.Q.value = 0.3;
    gain.gain.value = 0.5;
    far.frequency.value = 9000;
    gate.gain.value = 0;
    gate.connect(gain).connect(far).connect(side).connect(this.master);
    side.connect(this.echo);
    this.hold(gate.gain);
    return (this.places[name] = { strikes: gain, steady: gate, gate: gate.gain, gain: gain.gain, far: far.frequency, side: side.pan, set: false });
  }

  voice(name) {
    if (this.voices[name]) return this.voices[name];
    const { context: c } = this, { place, tone, q, at = 200 } = Sound.Steady[name], out = c.createGain();
    out.gain.value = 0;
    let pitch, source;
    if (tone) {
      source = c.createOscillator();
      const most = Math.sqrt(tone.reduce((sum, v) => sum + v * v, 0) / 2);
      // Each harmonic starts elsewhere in its turn, or they would all peak as one.
      const real = new Float32Array(tone.length + 1), imaginary = new Float32Array(tone.length + 1);
      tone.forEach((v, k) => { real[k + 1] = (v / most) * Math.cos(2.4 * k * k); imaginary[k + 1] = (v / most) * Math.sin(2.4 * k * k); });
      source.setPeriodicWave(c.createPeriodicWave(real, imaginary, { disableNormalization: true }));
      source.connect(out);
      pitch = source.frequency;
    } else {
      source = c.createBufferSource();
      source.buffer = this.hiss;
      source.loop = true;
      const band = c.createBiquadFilter();
      band.type = 'bandpass';
      band.Q.value = q;
      source.connect(band).connect(out);
      pitch = band.frequency;
    }
    pitch.value = at;
    source.start(c.currentTime, tone ? 0 : (Object.keys(this.voices).length * 0.37) % 2.5);
    out.connect(this.place(place).steady);
    return (this.voices[name] = { loud: out.gain, pitch, level: 0, hz: at, set: false });
  }

  // ---- Playing. ----

  // What Noises heard, where things are now, and who is listening: their eye,
  // which way is right to them and how far off is what they look at. With no
  // picture everything is at a middling
  // distance, in the middle. The time passed was `past` seconds of the
  // simulation's, at `rate` of its to one of ours.
  play({ steady, strikes, past }, { places = null, eye = null, right = null, distance = 0, rate = 1 } = {}) {
    this.near = Sound.Near + Sound.Back * distance;
    const { context: c } = this, now = c.currentTime;
    for (const [name, { loud, pitch }] of Object.entries(steady)) {
      const v = this.voice(name), { loud: most, at, quick = 0.03 } = Sound.Steady[name], level = most * loud;
      if (Math.abs(level - v.level) > 1e-4) v.loud.setTargetAtTime((v.level = level), now, quick);
      const hz = at || Math.min(12000, Math.max(10, pitch));
      if (Math.abs(hz - v.hz) > 0.001 * hz) {
        // One that was silent begins at its pitch, and does not slide to it.
        if (v.set) v.pitch.setTargetAtTime(hz, now, 0.03);
        else v.pitch.setValueAtTime(hz, now);
        v.hz = hz;
      }
      v.set = true;
    }
    for (const [name, v] of Object.entries(this.voices)) if (!(name in steady) && v.set) { v.loud.setTargetAtTime((v.level = 0), now, Sound.Steady[name].quick || 0.04); v.set = false; }
    // Held open a while longer.
    if (now > this.awake + Sound.Lull / 4) {
      this.awake = now;
      for (const { gate } of Object.values(this.places)) this.hold(gate);
    }

    for (const [name, p] of Object.entries(this.places)) this.put(p, places?.[name]?.at, eye, right, now);
    for (const { name, place, loud, pitch, ago } of strikes) {
      const source = c.createBufferSource(), gain = c.createGain(), p = this.place(place);
      if (!p.set) this.put(p, places?.[place]?.at, eye, right, now);
      source.buffer = this.strikeOf(name);
      source.playbackRate.value = pitch;
      gain.gain.value = Sound.Struck[name].loud * loud;
      source.connect(gain).connect(p.strikes);
      source.start(now + 0.004 + Math.max(0, past - ago) / rate);
    }
  }
  hold(gate) {
    const now = this.context.currentTime;
    gate.cancelScheduledValues(now);
    gate.setTargetAtTime(1, now, 0.015);
    gate.setTargetAtTime(0, now + Sound.Lull, 0.05);
  }

  // As it is heard from there: quieter and duller the farther off, and to
  // whichever side it is.
  put(p, at, eye, right, now) {
    if (!at || !eye) return;
    const to = at.map((v, i) => v - eye[i]), off = Math.hypot(...to), across = off > 0.01 ? to.reduce((sum, v, i) => sum + v * right[i], 0) / off : 0;
    const set = (param, value, last) => { if (!p.set) param.setValueAtTime(value, now); else if (Math.abs(value - last) > 0.002 * Math.abs(value) + 1e-4) param.setTargetAtTime(value, now, 0.05); return value; };
    p.gainNow = set(p.gain, (1.15 * this.near) / (this.near + off), p.gainNow);
    p.farNow = set(p.far, 16000 / (1 + off / 9), p.farNow);
    p.sideNow = set(p.side, 0.75 * across, p.sideNow);
    p.set = true;
  }
}
