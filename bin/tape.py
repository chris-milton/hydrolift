"""Cuts real sounds out of films and recordings and puts them on one tape,
js/recordings.js, which the page plays from.

    python bin/tape.py FOLDER... [tape.wav]     needs numpy and PyAV

The folders have the recordings, which are not in this repository. README.md says
whose they are, under "What is heard". There is nobody's voice on the tape.
core/bin/taping.py says how it is done.
"""
import sys
from pathlib import Path

root = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(root / "core" / "bin"))
from taping import Films, write

# My own films of an elevator of 1953: its relay boards, its selector and small relays, its
# motor-generator set, and rides in its car.
Room, Boards, Selector, Small, Set = "IMG_3633", "IMG_4918", "IMG_4916", "IMG_4919", "IMG_4917"
Ride, Down, Attendant = "20260215_202308", "20260201_124723", "VID_20260216_080749"
# Others' recordings, by their numbers on freesound.org: two geared machines with two-speed
# motors, each from its start to its brake, and a gearless one in its hoistway.
Geared, Other, Gearless = "33873", "742725", "498688"

# What is struck: each time it was recorded, as recording, second and how long.
Strikes = {
    # Relays and contactors, in and out.
    "click": [(Boards, 67.78, 0.3), (Boards, 143.73, 0.3), (Selector, 182.89, 0.3), (Selector, 173.44, 0.3), (Small, 2.37, 0.3), (Small, 8.59, 0.3)],
    "clack": [(Small, 0.77, 0.3), (Small, 3.61, 0.25), (Small, 5.66, 0.35), (Small, 7.1, 0.2), (Selector, 185.02, 0.24), (Selector, 182.62, 0.24)],
    "slam": [(Boards, 132.49, 0.24), (Boards, 133.14, 0.32), (Boards, 134.03, 0.45), (Boards, 73.32, 0.4)],
    "unslam": [(Boards, 56.23, 0.4), (Boards, 121.12, 0.4), (Room, 46.56, 0.3), (Selector, 162.11, 0.35)],
    # The two-speed motor's contactors: its fast winding put on, and the slow one after it.
    "start": [(Geared, 0.7, 0.28), (Other, 1.59, 0.18)],
    "shift": [(Geared, 14.71, 0.5), (Other, 8.1, 0.45)],
    # Brakes let off and set: with the two-speed motor starting, a direct-current machine's,
    # and the gearless one's plates.
    "haul": [(Geared, 1.08, 0.5), (Other, 1.76, 0.5)],
    "lift": [(Selector, 93.86, 0.33), (Boards, 132.09, 0.38)],
    "set": [(Geared, 16.09, 0.6), (Other, 10.77, 0.33)],
    "snapOff": [(Gearless, 0.42, 0.28), (Gearless, 0.81, 0.3)],
    "snapOn": [(Gearless, 13.81, 0.5), (Gearless, 29.74, 0.26)],
    # The doors.
    "gate": [(Down, 46.6, 0.18)],
    "latch": [(Down, 47.135, 0.4)],
    "unlatch": [(Ride, 156.91, 0.2)],
    "bump": [(Down, 47.735, 0.19)],
}
Low = {"lift": 45, "haul": 45, "set": 45, "shift": 60, "start": 90, "snapOff": 60, "snapOn": 60, "bump": 45, "latch": 45}

# What goes on, each run into its own beginning.
Loops = {
    "generator": dict(of=[(Set, 1.0, 10.5)], over=1.2),
    "hauling": dict(of=[(Geared, 5.0, 14.4)], over=1.2),
    "crawling": dict(of=[(Other, 9.05, 10.68)], over=0.35),
    "drawing": dict(of=[(Gearless, 3.35, 8.55)], over=0.8),
    "ride": dict(of=[(Ride, 40.6, 50.6)], over=1.2, above=200),
    "panels": dict(of=[(Down, 31.25, 32.3), (Ride, 65.65, 66.7), (Down, 45.05, 45.95), (Attendant, 32.05, 32.8)], over=0.12, level=True, above=150),
}

args = sys.argv[1:]
wav = args.pop() if args and args[-1].endswith(".wav") else None
# The second geared machine was recorded from farther off.
write(root, Films(*args, gains={Other: 2}), Strikes, Loops, Low, wav=wav, said="""\
Real sounds. Most are cut from films of my own. "elevator_motor.wav" by pempi,
https://freesound.org/s/33873/, is used under CC BY 4.0,
https://creativecommons.org/licenses/by/4.0/, and was cut up, cleaned of hum and made to
go round. "Lift #4 (engine)" by himura.kazuto and the hoisting machine sounds by sleppane,
https://freesound.org/s/742725/ and /498688/, are in the public domain (CC0).""")
