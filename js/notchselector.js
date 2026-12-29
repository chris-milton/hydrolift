'use strict';

// The two-speed AC elevator's notching selector: the same screw drive, that a motor
// takes on by a floor at each vane the car passes. Here a relay, NDS, stops that motor
// again, by shorting it on itself as it is switched off. Without that it coasts on, and
// the carriage ends up at some other floor. And its vanes are laid out for a car that
// slows all at once.
class NotchingSelector extends ScrewSelector {
  static Coasting = 45;   // turns a second lost in a second, with nothing to stop it
  static Ahead = 0.2;     // from the notching vane's end to the slowdown vane: time enough for the relays
  static vanes(slow) { const end = slow + NotchingSelector.Ahead; return { notch: [end + ScrewSelector.Vane, end], slow: [slow, 0.55 * slow] }; }
  spans(slow) { return NotchingSelector.vanes(slow); }
  grip({ NDS }) { return NDS ? super.grip() : NotchingSelector.Coasting; }
}
