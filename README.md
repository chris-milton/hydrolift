# Elevator Sim

Physics simulations of two elevators, in three dimensions, in one web page:

- **Hydraulic,** of two to four floors: an in-ground jack, and a dry belt-driven power unit with its control valve, in either of two sizes.
- **Traction,** of four to eight floors: a geared machine over the hoistway, roped to the car and a counterweight, with a governor and safeties under the car.

Each comes with either of two controllers:

- **Relays,** every one of them working. The traction elevator then has a motor-generator set, and one of three selectors to keep track of the car: a strip carriage, designed for this simulation, a pie plate or a screw drive.
- **A microprocessor,** that finds the car by a steel tape with magnets on it, and has the programmer's tools to set it up with. The traction elevator then has a digital SCR drive in place of the motor-generator set.

All of them have working doors at every landing. The switches at the top of the panel go from one to another, and leave each as it was. **Floors,** under them, puts another elevator with that many in place of the one showing, starting at the first floor, with the same load and adjusted the same way. **Motor,** for the hydraulic one, and **Selector,** for the traction one with relays, do the same with another size or another selector.

Open `elevator-sim.html` in a browser. It is the whole thing in one file: nothing to install, no web server and no network, and it can be copied anywhere by itself. It needs WebGL 2, which current browsers have.

In the corner under the picture are the version and build, and how many times a second it is being drawn: *idle* while nothing moves. Where the computer can’t keep up, the picture gets less sharp by itself. A smaller window is quicker to draw, and so is one without shadows.

`index.html` is the same page in separate files, for working on. It opens from disk too. `python bin/build.py` puts them together again after a change, and gives the file the next build number.

The doors are those of [elevatordoors-web](https://github.com/chris-milton/elevatordoors-web), which is a submodule here, in `doors`. Clone with it:

```
git clone --recurse-submodules https://github.com/chris-milton/hydrolift.git
```

## Traffic

**Traffic,** on the Run page, has people come to use the elevator, up to twenty a minute: between all the floors, mostly up from the first as in the morning, or mostly down to it as in the evening. **One more person** sends someone now, and **Nobody** has them all gone. They work it only as anyone would. Each comes to a landing, presses its button unless it is lit, and waits; lets others out first, gets in if the lantern shows their way and the car isn’t full, presses their floor’s button, and gets out there. In the doorway they stand in the light curtain, and with that off the doors close on them.

No crowd holds the car for good. **Nudging** starts 20 s after the doors are fully open, if by then they haven’t shut, whether it is a hall button, the car’s button for that floor or the light curtain that keeps them. The buzzer sounds, they close slowly, and neither calls nor the curtain open them again; the car then has two seconds to be off before a call there can. The call stays in, for the next time by. The door open button still holds them, as do independent and fire service. With a microprocessor it is **Nudging Time** among the car timers, 20 s to begin with.

The car carries each one’s weight, 175 lb or so, from the moment they step over the sill: it shows in the pressure at the jack or the motor’s current, in how the car settles on its oil or ropes, and in how it levels again. **Freight** is a load of its own beside them. Too long a wait and they take the stairs, as they do with the elevator on inspection, independent or fire service or without power; whoever is in the car then gets out as soon as the doors are open.

`?traffic=8&pattern=up` in the page’s address starts with it.

## Running it

| | |
|---|---|
| Car calls | the floor's number |
| Hall calls up | `Shift` with the floor's number |
| Hall calls down | `Shift` with the key under the number: `W` for 2, `E` for 3, and on to `I` for 8 |
| Door open and close buttons | hold `O`, `C` |
| Stop switch in the car | `S` |
| Run on inspection or hoistway access | hold `↑`, `↓` |
| Clear the faults, and leave the rest as it is | `Backspace` |
| Turn the view, slide it, zoom | drag, right-drag, scroll |
| The whole elevator | `0`, or double-click |
| Car, door operator, car top, landing, pit | `5` to `9`, but for those that are floors' numbers |
| Switches, controller | `N`, `G` |
| Keep the view with the car | `F` |
| Part labels | `A` |
| See through the doors, the car's and the landings', and through the cab and the covers | `V` |
| Shadows, off for a slower graphics card | `D` |
| Sound on or off, quieter, louder | `\`, `[`, `]` |

The hydraulic one's own:

| | |
|---|---|
| Lower the car by hand at the valve | hold `M` |
| Jack, power unit, valve | `J`, `W`, `Y` |

The traction one's own:

| | |
|---|---|
| Wind the car down or up on the handwheel | hold `,`, `.` |
| Let the brake off by hand | hold `/` |
| Part the hoist ropes, or mend them | `X` |
| Machine, brake, governor, selector | `W`, `Y`, `Q`, `;` |
| The strip carriage's wipers, the pie plate's ring or the screw drive's carriage, close to | `'` |
| Motor-generator set, safeties | `M`, `J` |

With a microprocessor, `;` looks at the hydraulic one's computer. On the traction one `M` looks at the computer, and `;` at the drive.

`F1` lists the rest, for whichever is showing.

## The hydraulic elevator

- **The power unit:** a 30 hp motor started in star and run in delta, V-belts that slip when they are loose, and a screw pump under the tank whose delivery falls with pressure and thin oil. It takes the car up at about 100 fpm. The other size, 60 hp with a pump to match and a larger bypass and relief in the valve, takes it up at up to 200. The valve lowers the car at the same speed with either.
- **The valve,** after Maxton's UC4: a bypass piston and a down piston, each moved by pilot oil through its adjusters and four solenoids, with a check valve and a relief. All eleven adjusters turn, and the last run is measured the way one would to set them.
- **The oil:** a stiff spring in the pipe and the cylinder, thick when cold and thin when warm. It is warmed by its own throttling, and every gallon is accounted for. With the tank low the pump draws air along with it, and the car lurches and bounces on whatever comes through; the air that goes on into the jack leaves it springy until it has come back out or been bled.
- **The jack:** one 5 1/2 in. plunger, its packing's friction, its stop ring, and the buffers in the pit.
- **The controller:** 52 relays for three floors, four more or fewer for each floor more or fewer, and three contactors, each with a coil fed through the others' contacts, and its own time to pull in and to drop out. Any of them can be blocked out or held in by hand. Each landing has two roller switches, one over the other, pushed in by a long vane on the car. Coming up, the vane meets the lower one 20 in. below the landing, or 44 in. with the larger motor; coming down it meets the upper one 24 in. above it. At the floor it is on both. Either one pulls in that floor's relay, which stays in until the car comes to another and lights the floor's figure on the indicator in the car. The first one met is also the slowdown signal: if the car is to stop there, it slows from that point. Vanes at each landing, and the inductor switches on the car that pass them, do the fine leveling. At the top and bottom landings a terminal slowdown switch, 4 or 5 in. nearer, slows the car whatever the relays have. All of these, with the limits and the final limits, are roller switches in one line up the hoistway, and the same vane works every one. Calls are answered in the order the car comes to them, up and then down. A car left between floors with nowhere to go goes down to the next one.
- **The doors:** the car's door and one at every landing. Center-opening, single-slide or two-speed. They come with GAL's MOVFR operator, LWZ-2 clutch and interlocks. The **Doors** page of the panel has two others: Westinghouse's E5A, a long vane fixed to the car door that runs between two blocks on each hoistway door's lock, and GAL's MONXT, a belt-driven operator with a clutch of its own and interlocks on the car door too. With advance door opening they start as soon as the car is in the door zone, while it levels. A lantern over each says which way the car goes on, white for up and red for down.
- **Operation:** automatic, independent service, inspection from the car's top, hoistway access at the top and bottom landings, and fire service phases I and II.
- **Safety and faults:** stop switches, terminal limits, a low oil timer, leveling with the doors open, battery lowering, manual lowering and a rupture valve. A burst pipe, leaking packing, a leaking cylinder, a leaking valve seat, dirt in the check valve, loose belts, open solenoid coils, grit and gummed-up locks in the doors. **Clear faults** puts all of it right with the car where it is; **Reset** starts everything over.

## The traction elevator

- **The motor-generator set:** a 30 hp motor, started in star and run in delta, turns a DC generator and its exciter. Steps of resistance in the generator's field set its voltage, and that sets the speed. It shuts down when there is nothing to do.
- **The machine:** a 25 hp DC motor, a worm and a 49-tooth gear, and a brake set by springs and lifted by a magnet. The load slows the motor, and the generator's series field makes up for it.
- **The ropes:** five of 1/2 in., over a 30 in. sheave, with a counterweight for the car and 45% of its load. Nothing but friction in the grooves drives them: they stretch, and they slip when the grooves are worn or the stop is too hard. As they wear they stretch more, up to ten times as far, and the car bounces on them as it starts, stops and takes on a load.
- **The selector,** any of three. The first two are turned by the car itself, by a steel tape from it, so they always know where it is, and a car stopped between floors just goes down to the next one.
  - **The strip carriage** is this simulation's own design, out of parts that selectors were made of around 1950. The tape drives a carriage up and down in front of five upright bars, so that it stands where the car is, to scale. Nothing on it runs ahead of the car. A contact 9 ft before each floor finds the calls. From there a strip of 24 contacts leads to the floor, each with the volts for as fast as the car may go so far out, and a relay gives the generator's field whichever is less, those or what the accelerating relays have for it. So a fast car slows at once and a slow one later, with nothing to set for it. [How it works, and how it is built and wired](docs/strip-carriage.md) has a page to itself. Leveling vanes in the hoistway do the last few inches.
  - **The pie plate** needs no vane in the hoistway. A crosshead climbs its shaft as a small copy of the car. Brushes on it, ahead of the car, find the calls and slow it down. A ring of sprung fingers hangs from it on a magnet, which holds it up clear of every floor's plate until the car comes to the one where it is to stop. There the ring drops, and the plate, pushing up some of the fingers and not others, levels the car.
  - **The screw drive** is after Westinghouse's, on the controller itself. It only counts floors. Before each landing, each way, stands a 24 in. vane, and as a switch on the car comes to one, a motor turns a lead screw until its carriage has gone a floor along, in about a quarter of a second. There two cams push over that floor's contacts, which find the calls. The end of that vane and both ends of a second one slow the car, and the leveling vanes do the rest. It can lose count, so standing at the top or bottom landing the car drives it home, and after being run by hand, or stopped between floors with nothing further on to go for, it goes down to the bottom one first. The real one used a tape where this one has vanes.
- **The controller:** 55 relays for four floors, 59 with the pie plate or 61 with the screw drive, four more for each floor over that, and eight contactors, or ten with the two that run the screw. They answer calls in the order the car comes to them, up and then down. Any relay can be blocked out or held in by hand.
- **Safety:** a governor whose switch opens and whose jaws then grip its rope, wedges that stop the car on its rails, oil buffers, and terminal slowdowns, limits and final limits, which are roller switches in one line up the hoistway, all worked by one cam on the car. Getting out of it by hand works too: reset the governor, wind the car up off its safeties, and reset the switch under it. A switch at the handwheel opens the safety string while it is in use, so that the controller doesn’t level the car straight back.
- **Faults:** parted ropes, a stuck brake, open brake, motor and generator fields, an open suicide circuit, a selector tape that parts or jumps on its wheel, an open tap on the strips' resistor, a ring that is stuck up or dropped for good, a dirty finger, a screw that does not turn or a notching switch that sticks, worn ropes that let the car bounce, worn grooves and oily brake linings, besides those of the doors.
- **Adjusting:** the full speed, from 100 to 300 fpm, with the pie plate's brushes, the screw drive's vanes and the terminal switches moved to suit it, the two leveling speeds, the acceleration, the slowdown, by the carriage's wipers, the brushes or the vanes, the series field and the brake, with the last run measured to set them by. *Power after the brake* sets how far the car drifts as its brake lifts, before the motor takes it: up when empty, down when full.

The doors, advance opening, load, inspection, hoistway access and fire service are as on the hydraulic one.

## With a microprocessor

It is modeled on what such controllers do, from the manuals for two of them, but the program, the menus' wording and the boards are this simulation's own.

- **The tape:** hung beside the car's rail, with a head on the car that slides along it. At each landing one 8 in. magnet is passed by three sensors, one over another: with the car level all three are on it, and when the top or the bottom one comes off its end, the car is brought back. Smaller magnets number the floors between the end ones. Two more sensors count the holes punched down the tape, 64 counts to the foot.
- **The hydraulic one's computer** starts to slow the car at a magnet before each landing, 20 in. below or 24 in. above, and works the valve and the motor's starter through seven relays and three contactors.
- **The traction one's** knows where the car is to a fraction of an inch all the way up, from floors it has learned the places of. It works out for itself when to slow down, and gives the drive a speed to follow, with its jerk, acceleration and speeds all to be set. **Learn Hoistway** has it find the floors again, on inspection.
- **The drive** turns the building's three phases straight into direct current for the hoist motor, and back again when the car drives the motor. It holds the speed by the motor's encoder. Its keypad shows what it is doing and changes its parameters, which are lost with its supply unless they are saved, and it can tune itself to the motor.
- **The safety processor** watches the tape by itself, and drops the safety string's relay if the car goes too fast on inspection, with its doors open or toward either end of the hoistway, or if the holes stop coming while it runs.
- **The programmer's tools,** on the panel's **Tool** page and live on the boards in the machine room: the computer's display and its four buttons, the safety processor's, and the drive's keypad. With them you can read its status and its fault log, place calls and lock floors out, see every input and output, read its statistics, and change any of its variables a digit at a time. Every one of them does something.
- **Faults:** any of the tape's sensors dead, a floor's magnets gone, or the holes not read, and for the traction one its encoder or one of the drive's phases lost, besides those of the machinery. It logs what it finds wrong, stops if it has to and tries again, but nothing shuts it down for good.

## What is heard

Each sound comes from the part that makes it, at the moment it moves: every relay as it pulls in and drops out, the contactors, the motors by their speed and current, the pump by its pressure, oil through the valve, the brake, the drive's hum and the motor's as the current through them goes up, the door operator, the locks and the doors against their stops. The traction one's selectors make next to none of their own. Low oil can be heard in the pump, and so can loose belts. The hall lantern's gong rings once for up and twice for down, and once where the car has nowhere to go on to. A chime in the car sounds as its indicator changes, for every floor it passes and the one it stops at, and a buzzer sounds while the doors nudge closed or the car is recalled on fire service.

What is nearer to the view is louder, so looking at the controller is the way to hear its relays. The sounds are all worked out by the page, with no recordings. A browser keeps a page silent until it is clicked on or a key is pressed.

## How it runs

The machinery and relays take 1,000 steps a second and the doors 10,000, in SI units. The page shows Imperial ones.

### Where the numbers come from

- **Makers' data:** the pump's delivery (IMO's table for its 3D-250), the plunger's areas (TK Elevator's tables), the tank's size (Canton's dry units, by Nidec), and the valve's adjusters, its solenoids' order and what each run should measure (Maxton's manual for the UC4).
- **The ropes' weight and strength:** makers' tables for 8 x 19 elevator rope.
- **The microprocessor controllers:** GAL's manuals for its GALaxy hydraulic and traction controllers, for what is on the tape, what the computer looks at and does in what order, and how the tool is used.
- **Rules of thumb from the code** (California's Title 8, which goes by ASME A17.1): the runbys, the most a hydraulic car may go over its rated speed downward, the relief's setting, the governor's speeds, the buffers' stroke and the size of the sheave.
- **The pie plate and the screw drive:** photographs and videos of real ones, for how each goes together and its proportions.
- **The strip carriage:** the law of stopping, and the figures worked out from it on [its own page](docs/strip-carriage.md). There is no real one.
- **This simulation's own:** the valve's inside, the larger power unit, the relay circuits, what each selector's contacts do and at what distances, both computers' programs and the drive's, how they do fire service, the other motors, the generator, machine, brake and safeties, the cars, the rupture valve, every leak and all the rest, chosen to behave like the real thing.

It is no guide to adjusting a real elevator.

## The code

| | |
|---|---|
| `js/elevator.js` | what all the elevators share: doors, calls, switches and time |
| `js/traffic.js` | the people who use any of them: where they go, what they press and what they weigh |
| `js/hydraulics.js` | the hydraulic one's motor, pump, valve, oil, jack and car |
| `js/relays.js` | how a relay works, and the hydraulic controller's circuit |
| `js/lift.js` | the hydraulic elevator: all of it run together |
| `js/traction.js` | the traction one's set, machine, brake, ropes, governor, safeties and buffers |
| `js/stripselector.js`, `js/pieselector.js`, `js/screwselector.js` | its selectors |
| `js/tractionrelays.js` | its controller's circuit, with each selector |
| `js/tractionlift.js` | the traction elevator: all of it run together |
| `js/tape.js` | the steel tape, its magnets and the head that reads them |
| `js/computer.js` | what both computers share, and the safety processor |
| `js/hydrocomputer.js`, `js/tractioncomputer.js` | each one's own program |
| `js/drive.js` | the SCR drive, and the traction machinery fed by it |
| `js/computerlift.js` | each elevator with a computer: all of it run together |
| `js/programmer.js` | what the programmer's tools show, and what their buttons do |
| `js/noises.js`, `js/sound.js` | what there is to hear of either, and what plays it |
| `js/hoistway.js`, `js/relayrack.js` | the drawing both share: hoistway, car frame, switches and relays |
| `js/people.js` | the drawing of the people |
| `js/building.js`, `js/machineroom.js` | the hydraulic one's drawing |
| `js/tractionbuilding.js`, `js/tractionroom.js` | the traction one's drawing |
| `js/pieces.js`, `js/stripdrawing.js`, `js/piedrawing.js`, `js/screwdrawing.js` | the drawing of each selector |
| `js/displays.js`, `js/computercabinet.js`, `js/tapedrawing.js` | the drawing of the displays, the computer's boards and the drive, and the tape |
| `js/viewer.js`, `js/viewrenderer.js` | where it is seen from, and how a whole building is drawn quickly |
| `js/frames.js`, `js/version.js` | when it is drawn, and which build it is |
| `js/desk.js` | the panel's readings and controls that both have |
| `js/hydraulicdesk.js`, `js/tractiondesk.js` | those of each |
| `js/computerdesk.js`, `js/toolview.js` | what is added with a computer, and the tools on the page |
| `js/app.js` | the page |
| `doors/js` | the doors, and what draws them: see that project |

Open `tests/index.html` to run the tests. With `python bin/serve.py` the page is at http://localhost:8138.
