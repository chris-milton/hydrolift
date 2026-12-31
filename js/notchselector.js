'use strict';

// The two-speed AC elevator's notching selector: the same screw drive, that a motor
// takes on by a floor at each vane the car passes. Here a relay, NDS, stops that motor
// again, by shorting it on itself as it is switched off. Without that it coasts on, and
// the carriage ends up at some other floor. And it needs only one vane before each
// landing, each way, for a car that slows all at once: coming onto it notches the
// selector, and coming off it is where a car that is to stop there slows.
class NotchingSelector extends ScrewSelector {
  static Coasting = 45;   // turns a second lost in a second, with nothing to stop it
  // Long enough for the carriage to get there at full speed, and then the relays.
  static Vane = ScrewSelector.Vane + 0.2;
  static vanes(slow) { return { notch: [slow + NotchingSelector.Vane, slow] }; }
  vanes = ['notchUp', 'notchDown'];
  spans(slow) { return NotchingSelector.vanes(slow); }
  grip({ NDS }) { return NDS ? super.grip() : NotchingSelector.Coasting; }
}
