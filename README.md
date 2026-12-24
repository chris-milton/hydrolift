# Elevator Sim

Physics simulations of two elevators, in three dimensions, in one web page:

- **Hydraulic,** of three stops: an in-ground jack, a dry belt-driven power unit with its control valve, and a relay controller.
- **Traction,** of four stops: a geared machine over the hoistway, roped to the car and a counterweight, a motor-generator set, and a relay controller that counts the floors on a stepping switch, with a governor and safeties under the car.

Both have working doors at every landing. The switch at the top of the panel goes from one to the other, and leaves each as it was.

Open `elevator-sim.html` in a browser. It is the whole thing in one file: nothing to install, no web server and no network, and it can be copied anywhere by itself. It needs WebGL 2, which current browsers have.

`index.html` is the same page in separate files, for working on. It opens from disk too. `python bin/build.py` puts them together again after a change.

The doors are those of [elevatordoors-web](https://github.com/chris-milton/elevatordoors-web), which is a submodule here, in `doors`. Clone with it:

```
git clone --recurse-submodules https://github.com/chris-milton/hydrolift.git
```

## Running it

| | |
|---|---|
| Door open and close buttons | hold `O`, `C` |
| Stop switch in the car | `S` |
| Run on inspection or hoistway access | hold `↑`, `↓` |
| Clear the faults, and leave the rest as it is | `Backspace` |
| Turn the view, slide it, zoom | drag, right-drag, scroll |
| The whole elevator | `0`, or double-click |
| Car, door operator, car top, landing, pit | `5` to `9` |
| Switches, controller | `N`, `G` |
| Keep the view with the car | `F` |
| Part labels | `A` |
| Shadows, off for a slower graphics card | `D` |
| Sound on or off, quieter, louder | `\`, `[`, `]` |

The hydraulic one's own:

| | |
|---|---|
| Car calls to floors 1 to 3 | `1` to `3` |
| Hall calls up, from 1 and 2 | `Shift` with `1`, `2` |
| Hall calls down, from 2 and 3 | `Shift` with `W`, `E` |
| Lower the car by hand at the valve | hold `M` |
| Jack, power unit, valve | `J`, `W`, `Y` |

The traction one's own:

| | |
|---|---|
| Car calls to floors 1 to 4 | `1` to `4` |
| Hall calls up, from 1, 2 and 3 | `Shift` with `1`, `2`, `3` |
| Hall calls down, from 2, 3 and 4 | `Shift` with `W`, `E`, `R` |
| Wind the car down or up on the handwheel | hold `,`, `.` |
| Let the brake off by hand | hold `/` |
| Part the hoist ropes, or mend them | `X` |
| Machine, brake, governor, stepper | `W`, `Y`, `Q`, `;` |
| Motor-generator set, safeties | `M`, `J` |

`F1` lists the rest, for whichever is showing.

## The hydraulic elevator

- **The power unit:** a 30 hp motor started in star and run in delta, V-belts that slip when they are loose, and a screw pump under the tank whose delivery falls with pressure and thin oil.
- **The valve,** after Maxton's UC4: a bypass piston and a down piston, each moved by pilot oil through its adjusters and four solenoids, with a check valve and a relief. All eleven adjusters turn, and the last run is measured the way one would to set them.
- **The oil:** a stiff spring in the pipe and the cylinder, thick when cold and thin when warm. It is warmed by its own throttling, and every gallon is accounted for. With the tank low the pump draws air along with it, and the car lurches and bounces on whatever comes through; the air that goes on into the jack leaves it springy until it has come back out or been bled.
- **The jack:** one 5 1/2 in. plunger, its packing's friction, its stop ring, and the buffers in the pit.
- **The controller:** 53 relays and three contactors, each with a coil fed through the others' contacts, and its own time to pull in and to drop out. Any of them can be blocked out or held in by hand. A switch in the hoistway for each floor pulls in that floor's relay, 36 in. out, which stays in until the car comes to another; it lights the floor's figure on the indicator in the car, and settles whether the car stops there. If it does, a slowdown vane, 20 in. below the landing or 24 in. above it, starts the slowdown. At the top and bottom landings a terminal slowdown switch, 2 in. nearer, slows the car whatever the relays have. Calls are answered in the order the car comes to them, up and then down. A car left between floors with nowhere to go goes down to the next one.
- **The doors:** the car's door and all three hoistway doors, with GAL's operator, clutch and interlocks. Center-opening, single-slide or two-speed. With advance door opening they start as soon as the car is in the door zone, while it levels.
- **Operation:** automatic, independent service, inspection from the car's top, hoistway access at the top and bottom landings, and fire service phases I and II.
- **Safety and faults:** stop switches, terminal limits, a low oil timer, leveling with the doors open, battery lowering, manual lowering and a rupture valve. A burst pipe, leaking packing, a leaking cylinder, a leaking valve seat, dirt in the check valve, loose belts, open solenoid coils, grit and gummed-up locks in the doors. **Clear faults** puts all of it right with the car where it is; **Reset** starts everything over.

## The traction elevator

- **The motor-generator set:** a 30 hp motor, started in star and run in delta, turns a DC generator and its exciter. Steps of resistance in the generator's field set its voltage, and that sets the speed. It shuts down when there is nothing to do.
- **The machine:** a 25 hp DC motor, a worm and a 49-tooth gear, and a brake set by springs and lifted by a magnet. The load slows the motor, and the generator's series field makes up for it.
- **The ropes:** five of 1/2 in., over a 30 in. sheave, with a counterweight for the car and 45% of its load. Nothing but friction in the grooves drives them: they stretch, and they slip when the grooves are worn or the stop is too hard. As they wear they stretch more, up to ten times as far, and the car bounces on them as it starts, stops and takes on a load.
- **The stepper:** a stepping switch on the controller, in place of a selector, counts the floors. A foot of vane before each landing, each way, has a magnet notch it on by one; if there is a call at the floor it comes to, the car slows down from the end of that vane, on through a slowdown vane, to the leveling vanes at the landing. Nothing but the count tells it which floor that is, so at the top and bottom landings the stepper is driven home, and a car that has lost its place goes down to the bottom first.
- **The controller:** 61 relays, eight contactors and the stepper's two magnets, answering calls in the order the car comes to them, up and then down. Any relay can be blocked out or held in by hand.
- **Safety:** a governor whose switch opens and whose jaws then grip its rope, wedges that stop the car on its rails, oil buffers, and terminal slowdowns and limits. Getting out of it by hand works too: reset the governor, wind the car up off its safeties, and reset the switch under it.
- **Faults:** parted ropes, a stuck brake, open brake, motor and generator fields, an open suicide circuit, a stepper's worn pawl, worn ropes that let the car bounce, worn grooves and oily brake linings, besides those of the doors.
- **Adjusting:** the full speed, from 100 to 300 fpm, with the slowdown vanes and terminal switches moved to suit it, the two leveling speeds, the acceleration, the slowdown, the series field and the brake, with the last run measured to set them by.

The doors, advance opening, load, inspection, hoistway access and fire service are as on the hydraulic one.

## What is heard

Each sound comes from the part that makes it, at the moment it moves: every relay as it pulls in and drops out, the contactors, the motors by their speed and current, the pump by its pressure, oil through the valve, the brake, the stepper, the door operator, the locks and the doors against their stops. Low oil can be heard in the pump, and so can loose belts. The hall lantern's gong rings once for up and twice for down, and once where the car has nowhere to go on to. A chime in the car sounds as its indicator changes, for every floor it passes and the one it stops at, and a buzzer sounds while the doors nudge closed or the car is recalled on fire service.

What is nearer to the view is louder, so looking at the controller is the way to hear its relays. The sounds are all worked out by the page, with no recordings. A browser keeps a page silent until it is clicked on or a key is pressed.

## How it runs

The machinery and relays take 1,000 steps a second and the doors 10,000, in SI units. The page shows Imperial ones.

### Where the numbers come from

- **Makers' data:** the pump's delivery (IMO's table for its 3D-250), the plunger's areas (TK Elevator's tables), the tank's size (Canton's dry units, by Nidec), and the valve's adjusters, its solenoids' order and what each run should measure (Maxton's manual for the UC4).
- **The ropes' weight and strength:** makers' tables for 8 x 19 elevator rope.
- **Rules of thumb from the code** (California's Title 8, which goes by ASME A17.1): the runbys, the most a hydraulic car may go over its rated speed downward, the relief's setting, the governor's speeds, the buffers' stroke and the size of the sheave.
- **This simulation's own:** the valve's inside, both relay circuits and how they do fire service, the motors, generator, machine, stepper, brake and safeties, the cars, the rupture valve, every leak and all the rest, chosen to behave like the real thing.

It is no guide to adjusting a real elevator.

## The code

| | |
|---|---|
| `js/elevator.js` | what both elevators share: doors, calls, switches and time |
| `js/hydraulics.js` | the hydraulic one's motor, pump, valve, oil, jack and car |
| `js/relays.js` | how a relay works, and the hydraulic controller's circuit |
| `js/lift.js` | the hydraulic elevator: all of it run together |
| `js/traction.js` | the traction one's set, machine, brake, ropes, governor, safeties and buffers |
| `js/tractionrelays.js` | its controller's circuit |
| `js/tractionlift.js` | the traction elevator: all of it run together, with its stepper |
| `js/noises.js`, `js/sound.js` | what there is to hear of either, and what plays it |
| `js/hoistway.js`, `js/relayrack.js` | the drawing both share: hoistway, car frame, switches and relays |
| `js/building.js`, `js/machineroom.js` | the hydraulic one's drawing |
| `js/tractionbuilding.js`, `js/tractionroom.js` | the traction one's drawing |
| `js/viewer.js` | where it is seen from |
| `js/desk.js` | the panel's readings and controls that both have |
| `js/hydraulicdesk.js`, `js/tractiondesk.js` | those of each |
| `js/app.js` | the page |
| `doors/js` | the doors, and what draws them: see that project |

Open `tests/index.html` to run the tests. With `python bin/serve.py` the page is at http://localhost:8138.
