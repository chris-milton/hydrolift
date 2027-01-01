'use strict';

// What these elevators are heard by, for the sound player (core/js/sound.js), which says how
// each is put. The relays, brakes, machines, doors and rails are recordings of real ones
// (recordings.js). What there is no recording of is made up: the steady ones here first, then
// the strikes. The rest of those are for until the tape has been read, or where it can't be.
Sound.Steady = {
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
Sound.Struck = {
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
// The recorded ones, and how much louder or softer than they were recorded, so that each is as
// loud as the made up one it stands in for.
Sound.Scales = { click: 0.36, clack: 0.55, slam: 0.6, unslam: 0.45, start: 0.38, shift: 0.85, haul: 0.33, lift: 0.34, set: 1, snapOff: 0.8, snapOn: 0.35, gate: 1.4, latch: 11, unlatch: 1.2, bump: 2.5 };
Sound.scaleOf = (name) => Sound.Scales[name];
// What goes on. The machines' and the set's give way to the made up ones as they run up and
// down, each told how fast it turns, 1 for the speed it is made for.
{
  const running = (speed) => 0.5 + 0.5 * speed;
  Sound.Filmed = {
    generator: { place: 'set', more: 1.2, rate: (speed) => speed, yields: true, hushes: { setHum: 0, rotor: 0, whine: 0, wind: 0 } },
    hauling: { place: 'machine', more: 1.7, rate: running, yields: true, hushes: { motorHum: 0.4, motorFan: 0, armature: 0.35, gears: 0.2 } },
    crawling: { place: 'machine', more: 0.42, rate: () => 1, yields: true, hushes: { motorHum: 0.2, growl: 0, gears: 0.4 } },
    drawing: { place: 'machine', more: 0.16, rate: running, yields: true, hushes: { magnets: 0.4 } },
    ride: { place: 'car', more: 4.8, rate: (hz) => 0.75 + 0.25 * Math.min(1.1, (hz - 170) / 260), hushes: { ride: 0 } },
    panels: { place: 'doors', more: 0.92, rate: (hz) => 0.8 + 0.2 * Math.min(1.2, (hz - 300) / 220), hushes: { panels: 0, operator: 0.6 } },
  };
}
