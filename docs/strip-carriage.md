# The strip carriage selector

A floor selector for a relay-logic DC traction elevator with a motor-generator set. It is an original design, made up for this simulation out of parts that any selector shop had around 1950. It is no maker's, and none has been built.

![The selector in the machine room](strip-carriage.jpg)

## The idea

A selector has to answer three questions: where the car is, whether it can still stop at the next floor, and how fast it may go from here. Many answer the last two with something that runs ahead of the car as it speeds up. This one has nothing that does. The answers are laid out on upright bars, once for each floor, and a carriage reads them as it goes by.

- **Five upright bars** stand for the hoistway. A tape from the car drives a carriage up and down in front of them, so that it is always as far up as the car is, to scale. It has one wiper for each bar.
- **The middle bar** has a contact at every floor, which says where the car is.
- **The two outer bars,** one for going up and one for going down, have a contact 9 ft before each floor. That is room enough to stop in from 300 fpm. If the floor is wanted, the car stops there.
- **The two bars between** have a strip of 24 contacts from there to the floor, which slows it. Each contact has the volts for as fast as the car may go so far from the floor.
- **A relay** gives the generator's field whichever is less: what the wiper finds on the strip, or what the accelerating relays have for it.

The last of these makes an advancer unnecessary. A car at 300 fpm meets its limit at the first contact and starts to slow at once. One at 100 fpm is well under it, and goes on as it was until the strip has come down to 100. Where the slowdown starts follows from the speed, with nothing to move and nothing to set.

![The carriage, with the car on its way to a floor](strip-carriage-close.jpg)

## What it does

| | |
|---|---|
| Speeds | 100 to 300 fpm, with nothing to change on the selector |
| Floors | 4 to 8, 12 ft apart |
| Finds a call | 102 to 110 in. from the floor, at any speed |
| Begins to slow | about 36 in. from the floor at 100 fpm, 65 in. at 200, 102 in. at 300 |
| After a power failure | it still knows where the car is: nothing is counted |
| What the hoistway needs | leveling vanes, and the terminal switches that any elevator has |
| Relays | 55 for four floors, against 59 with the pie plate, and no slowdown timers |

**What it gives up** is late calls. A call has to be in before the car is about 9 ft from the floor, which is 3 ft after it has left the one before. A car at 100 fpm could still have stopped well after that. It goes past instead, and answers on its way back.

## How it is built

**The drive.** A perforated steel tape, from the car and round a wheel in the pit, turns a 14 in. sprocket wheel once for every 44 in. of car. On that wheel's shaft is a gear of 16 teeth (8 diametral pitch). It turns one of 32, 48 or 64 teeth through a third gear between them, so the carriage goes the same way as the car. The shafts are 6.5 in. apart in every case, as the gear between makes up the difference: only the gears change with the number of floors.

| Floors | Gears | An inch of carriage is | A step of the strip |
|---|---|---|---|
| 4 | 16 : 28 : 32 | 9.8 in. of car | 0.36 in. |
| 5 or 6 | 16 : 20 : 48 | 14.7 in. | 0.24 in. |
| 7 or 8 | 16 : 12 : 64 | 19.6 in. | 0.18 in. |

On the last gear's shaft are two 18-tooth sprockets for half-inch roller chain. The two chains carry the carriage up the front, and behind the bars a weight as heavy as the carriage hangs from them. So the tape has only friction to overcome, and should it part, the carriage stays where it is.

**A bar** is 1.9 in. wide. It has its contacts let into a strip of fiber, and a plain copper rail beside them, all the way up.

- A strip is 84 in. of car long, in steps of 3.5 in. Before the first step is a plain contact with full volts, for the wiper to come onto. The last goes on 13 in. past the floor.
- The strips for going up are below their floors and those for going down above them, so the two need a bar each. On either bar there are 21 in. of car between one floor's strip and the next.
- All the strips are taps on one resistor, joined step for step. It is beside the frame, on eight porcelain tubes with three taps each.

**The carriage** slides on two polished rods. A wiper has two fingers with silver tips, one on the contacts and one on the rail. It only joins the two, so there is nothing on the carriage to bring a wire to. The wipers for going up are clamped to their posts so that they can be set higher, and those for going down lower.

The whole of it is about 7 ft high and 2 ft wide.

## How it is wired

```
exciter + ─┬─ ST ──[ resistor, 60 ohms, tapped to the strips' 24 steps ]── exciter −
           │                     ▼ up wiper and rail by U, down wiper and rail by D
           │                     ├───────────────── SL, made ──►|──┐
           │                     └─|◄── coil of SL ── divider      │
           ├─ accelerating resistors ─ full-speed rheostat ─ SL, open ──►|──┤
           └─ ST ── leveling resistor ──►|─────────────────────────┴─ U or D ─ generator field ─ exciter −
```

1. A call is in and the car runs. The accelerating relays **1A**, **2A** and **3A** cut out the resistors in the generator's field, one at a time.
2. The outer wiper for the way it is going meets a floor's contact and picks in that floor's relay, **1F** to **8F**. If there is a call there to answer, the stop relay **ST** comes in and puts the resistor across the exciter. Until then the strips are dead, so that a floor passed costs them no sparks.
3. The coil of **SL** is between the strip's rail and a small divider. Spare contacts of the accelerating relays step that divider, so that it has the same share of the exciter's volts as they give the field. A rectifier lets current through the coil only when the strip has less. SL comes in with 3 V between them, lets go again with 1 V, and moves the field from one to the other.
4. The wiper goes along the strip and the car slows with it.
5. Nine inches out, the leveling vanes take over. The run relay **RN** drops and the car levels at 32 fpm, then at 11 for the last 3 in.

**The volts.** With the field drawing on it, step *n* has `((24 − n) / 24)^0.7` of the exciter's 125 volts. To slow evenly that would be a square root, 0.5. But the field follows up to half a second late, so the car always goes somewhat faster than the strip asks. With 0.7 it has caught up by the end. By the strip alone the car never slows harder than 2.5 ft/s².

**Arcing.** Between two neighboring steps there are at most 10.6 V, and 10.8 V as the wiper leaves one with the field's current still flowing. Common contact metals need about 12 V to hold an arc. The resistor takes about 260 W, but only while a car is slowing.

**The leveling speed** is a little higher here than the pie plate's 26 fpm. It is what the strip's last step asks for, so that nothing changes at the vanes. In the simulation a slower one had a full car on long ropes still settling as it stopped, and it would level again.

## What keeps it safe

- **The lower of the two has the field,** always. So the terminal slowdown switches, which open 1A, 2A and 3A by themselves at either end, still slow the car if the strip has full volts on it all the way.
- **A wiper that finds nothing** counts as no volts at all, by a bleed resistor from its rail to the exciter's other side. An open tap or a bad step slows the car. It never lets it run on.
- **The leveling resistor** feeds the field beside the strip, through a rectifier. So nothing on the strip can leave the car hanging between floors.
- **The tape has a switch** that opens the safety string if it parts, as the code asks where a selector is driven by one.

You can part the tape in the simulation, have it jump on its wheel, or open one of the resistor's taps.

## Adjusting it

- **Slowdown wipers** moves the wipers for each way along their posts, up to 9 in. of car later or 12 in. sooner. Later is quicker, but the car is still going faster at the vanes.
- **Full speed** and **leveling speed** are resistors in the controller, and the selector follows by itself.
- **A floor** is set by moving its contacts along the bars. That does not have to be exact, as the vanes do the leveling.

## How well it does in the simulation

The same runs with each selector, over four floors, with no load, a middling one and a full one:

| | Strip carriage | Pie plate |
|---|---|---|
| Average run at 100 fpm | 18.6 s | 18.3 s |
| at 200 fpm | 11.7 s | 11.7 s |
| at 300 fpm | 9.4 s | 9.6 s |
| Hardest slowing at 300 fpm | 3.0 ft/s² | 3.7 ft/s² |
| Farthest off the floor | 0.30 in. | 0.25 in. |

With eight floors and a full car it doesn't have to level again, which the pie plate sometimes does. With the selector dead, the terminal switches alone bring the car in within 0.3 in. at either end.

These are the simulation's own figures. They say that the principle and the circuit hold together, with this simulation's motor, generator, ropes and relays. They are not a test of a real one.

## What a real one would have to prove

- **SL.** A relay that comes in at 3 V and lets go at 1 V, with 125 V about, is a sensitive one. It would have to be set, and stay set.
- **Wear.** With seven or eight floors the steps are 0.18 in. high, and the wipers cross them at every stop and every floor passed.
- **Two feeds on one field.** The rectifiers and SL's contacts have to hand the field over without opening it.
- **The code.** Any real selector and controller needs an engineer, a listing and an inspector. This is no design to build from.

## What is new in it, and what is not

None of its parts are new, nor is slowing a car by how far it has to go. Earlier patents do that by other means:

- a controller that a small motor drives ahead of the car, setting speed by distance in a few steps ([US 1,943,114](https://patents.google.com/patent/US1943114A/en), 1934)
- a motor and clutch that set the lead, and a stepped resistor that goes by distance ([US 3,410,367](https://patents.google.com/patent/US3410367A/en), 1968)
- electronics that take the square root of the distance left ([US 3,747,710](https://patents.google.com/patent/US3747710A/en), 1973)

What is this design's own is how it is put together: a strip to every floor with the whole slowdown on it, a carriage that is always where the car is, and one relay that picks the lower of two feeds in place of a moving lead. That is not a promise that nobody ever thought of it.
