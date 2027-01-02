# Elevator Sim

Physics simulations of four elevators, in three dimensions, in one web page:

- **Hydraulic,** of two to four floors: an in-ground jack, and a dry belt-driven power unit with its control valve, in either of two sizes.
- **Traction,** of four to eight floors: a geared machine over the hoistway, roped to the car and a counterweight, with a governor and safeties under the car.
- **2-speed AC,** of four to eight floors: the same, but for its machine, its motor and what controls it. The motor has two windings, one to run on and one to land on, and relays put them straight across the building's supply.
- **MRL,** of two to eight floors: a gearless traction elevator with no machine room. Its machine is small enough to stand at the top of the hoistway, and its controller is in the wall beside the top landing's door.

The first two come with either of two controllers, the third with relays only and the fourth with a microprocessor only:

- **Relays,** every one of them working. The traction elevator then has a motor-generator set, and one of three selectors to keep track of the car: a strip carriage, designed for this simulation, a pie plate or a screw drive.
- **A microprocessor,** that finds the car by a steel tape with magnets on it, and has the programmer's tools to set it up with. The traction elevator then has a digital SCR drive in place of the motor-generator set.

All of them have working doors at every landing. The switches at the top of the panel go from one to another, and leave each as it was. **Floors,** under them, puts another elevator with that many in place of the one showing, starting at the first floor, with the same load and adjusted the same way. **Motor,** for the hydraulic one, and **Selector,** for the DC traction one with relays, do the same with another size or another selector.

Open `elevator-sim.html` in a browser. It is the whole thing in one file: nothing to install, no web server and no network, and it can be copied anywhere by itself. It needs WebGL 2, which current browsers have.

In the corner under the picture are the version and build, and how many times a second it is being drawn: *idle* while nothing moves. Where the computer can’t keep up, the picture gets less sharp by itself. A smaller window is quicker to draw, and so is one without shadows.

`index.html` is the same page in separate files, for working on. It opens from disk too. `python bin/build.py` puts them together again after a change, and gives the file the next build number.

The doors are those of [elevatordoors-web](https://github.com/chris-milton/elevatordoors-web), which is a submodule here, in `doors`. What all my elevators have in common, the drawing, the people, the sound player and the page around it, is [elevator-core](https://github.com/chris-milton/elevator-core), in `core`. Clone with both:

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
| The car's operating panel | `` ` `` |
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

The 2-speed AC one has the same keys, but that `M` looks at its motor.

With a microprocessor, `;` looks at the hydraulic one's computer. On the traction one and the MRL `M` looks at the computer, and `;` at the drive.

The MRL has the traction one's keys but for the handwheel's, as it has none. `W` looks at its machine and both brakes, `Y` at the sheaves under the car, and `/` lets the brakes off by hand from the cabinet.

`F1` lists the rest, for whichever is showing.

## The hydraulic elevator

- **The power unit:** a 30 hp motor started in star and run in delta, V-belts that slip when they are loose, and a screw pump under the tank whose delivery falls with pressure and thin oil. It takes the car up at about 100 fpm. The other size, 60 hp with a pump to match and a larger bypass and relief in the valve, takes it up at up to 200. The valve lowers the car at the same speed with either.
- **The valve,** after Maxton's UC4: a bypass piston and a down piston, each moved by pilot oil through its adjusters and four solenoids, with a check valve and a relief. All eleven adjusters turn, and the last run is measured the way one would to set them.
- **The oil:** a stiff spring in the pipe and the cylinder, thick when cold and thin when warm. It is warmed by its own throttling, and every gallon is accounted for. With the tank low the pump draws air along with it, and the car lurches and bounces on whatever comes through; the air that goes on into the jack leaves it springy until it has come back out or been bled.
- **The jack:** one 5 1/2 in. plunger, its packing's friction, its stop ring, and the buffers in the pit.
- **The controller:** 55 relays for three floors, four more or fewer for each floor more or fewer, and three contactors, each with a coil fed through the others' contacts, and its own time to pull in and to drop out. Any of them can be blocked out or held in by hand. Each landing has two roller switches, one over the other, pushed in by a long vane on the car. Coming up, the vane meets the lower one 20 in. below the landing, or 44 in. with the larger motor; coming down it meets the upper one 24 in. above it. At the floor it is on both. Either one pulls in that floor's relay, which stays in until the car comes to another and lights the floor's figure on the indicator in the car. The first one met is also the slowdown signal: if the car is to stop there, it slows from that point. Vanes at each landing, and the inductor switches on the car that pass them, do the fine leveling. At the top and bottom landings a terminal slowdown switch, 4 or 5 in. nearer, slows the car whatever the relays have. All of these, with the limits and the final limits, are roller switches in one line up the hoistway, and the same vane works every one. Calls are answered in the order the car comes to them, up and then down. A car left between floors with nowhere to go goes down to the next one.
- **The doors:** the car's door and one at every landing. Center-opening, single-slide or two-speed. They come with GAL's MOVFR operator, LWZ-2 clutch and interlocks. The **Doors** page of the panel has others. Two are interlocks: Westinghouse's E5A, a long vane fixed to the car door that runs between two blocks on each hoistway door's lock; and its older B-2, a solid drive block with a slot for such a vane, and a lock over the door that a retiring cam on the car works. Two are operators: GAL's MONXT, driven by a belt, with a clutch of its own and interlocks on the car door too; and the Westinghouse operator of 1956 that the B-2 went with, its “Master Type”, with a worm gear, one crank, and a bar from one drive arm to the other. With advance door opening they start as soon as the car is in the door zone, while it levels. A lantern over each says which way the car goes on, white for up and red for down.
- **Operation:** automatic, independent service, inspection from the car's top, hoistway access at the top and bottom landings, and fire service phases I and II.
- **Safety and faults:** stop switches (the car’s, thrown at a landing, also opens the doors again and keeps them open), terminal limits, a low oil timer, leveling with the doors open, battery lowering, manual lowering and a rupture valve. A burst pipe, leaking packing, a leaking cylinder, a leaking valve seat, dirt in the check valve, loose belts, open solenoid coils, grit and gummed-up locks in the doors. **Clear faults** puts all of it right with the car where it is; **Reset** starts everything over.

## What the relays do

With the retiring cam, the door at the landing where the car stands is shut but not locked. A relay of its own on every controller, `RC`, has the cam lifted for the car to run, that door locks, and only then does the car go. As it stops, or is to open its doors, the cam drops and unlocks the door again.

With any of the relay controllers, whatever the elevator does is done by a contact. Each relay's coil is fed through other relays' contacts and the switches: buttons, keys, roller and leveling switches, door interlocks and limits, the selector's contacts, the pressure switch, the overloads, the governor's. The coils know nothing else, not where the car is nor how fast it goes, and they remember nothing but by a relay that holds itself in. The contacts then feed the motors, the valve, the brake, the fields, the door operator, the lamps, the lanterns and the buzzer. With the switches left as they were in the middle of a run, the car goes on past its floor to the end of the hoistway; with every relay blocked out, nothing works at all.

Two things are electronic, as they are on the real ones. The light curtain has a contact for the relays, which open the doors again by it. The door operators have a board or a drive of their own, that is told to open, close or nudge. How fast the doors then go is up to that, and so are turning back from something they push against, and the second it waits before it closes them.

## The traction elevator

- **The motor-generator set:** a 30 hp motor, started in star and run in delta, turns a DC generator and its exciter. Steps of resistance in the generator's field set its voltage, and that sets the speed. It shuts down when there is nothing to do.
- **The machine:** a 25 hp DC motor, a worm and a 49-tooth gear, and a brake set by springs and lifted by a magnet. The load slows the motor, and the generator's series field makes up for it.
- **The ropes:** five of 1/2 in., over a 30 in. sheave, with a counterweight for the car and 45% of its load. Nothing but friction in the grooves drives them: they stretch, and they slip when the grooves are worn or the stop is too hard. As they wear they stretch more, up to ten times as far, and the car bounces on them as it starts, stops and takes on a load.
- **The selector,** any of three. The first two are turned by the car itself, by a steel tape from it, so they always know where it is, and a car stopped between floors just goes down to the next one.
  - **The strip carriage** is this simulation's own design, out of parts that selectors were made of around 1950. The tape drives a carriage up and down in front of five upright bars, so that it stands where the car is, to scale. Nothing on it runs ahead of the car. A contact 9 ft before each floor finds the calls. From there a strip of 24 contacts leads to the floor, each with the volts for as fast as the car may go so far out, and a relay gives the generator's field whichever is less, those or what the accelerating relays have for it. So a fast car slows at once and a slow one later, with nothing to set for it. [How it works, and how it is built and wired](docs/strip-carriage.md) has a page to itself. Leveling vanes in the hoistway do the last few inches.
  - **The pie plate** needs no vane in the hoistway. A crosshead climbs its shaft as a small copy of the car. Brushes on it, ahead of the car, find the calls and slow it down. A ring of sprung fingers hangs from it on a magnet, which holds it up clear of every floor's plate until the car comes to the one where it is to stop. There the ring drops, and the plate, pushing up some of the fingers and not others, levels the car.
  - **The screw drive** is after Westinghouse's, on the controller itself. It only counts floors. Before each landing, each way, stands a 24 in. vane, and as a switch on the car comes to one, a motor turns a lead screw until its carriage has gone a floor along, in about a quarter of a second. There two cams push over that floor's contacts, which find the calls. The end of that vane and both ends of a second one slow the car, and the leveling vanes do the rest. It can lose count, so standing at the top or bottom landing the car drives it home. The indicator in the car goes by its contacts, and is dark while the carriage is between two floors. After being run by hand, or stopped between floors with nothing further on to go for, it goes down to the bottom one first. The real one used a tape where this one has vanes.
- **The controller:** 58 relays for four floors, 62 with the pie plate or 64 with the screw drive, four more for each floor over that, and eight contactors, or ten with the two that run the screw. They answer calls in the order the car comes to them, up and then down. Any relay can be blocked out or held in by hand.
- **Safety:** a governor whose switch opens and whose jaws then grip its rope, wedges that stop the car on its rails, oil buffers, and terminal slowdowns, limits and final limits, which are roller switches in one line up the hoistway, all worked by one cam on the car. Getting out of it by hand works too: reset the governor, wind the car up off its safeties, and reset the switch under it. A switch at the handwheel opens the safety string while it is in use, so that the controller doesn’t level the car straight back.
- **Faults:** parted ropes, a stuck brake, open brake, motor and generator fields, an open suicide circuit, a selector tape that parts or jumps on its wheel, an open tap on the strips' resistor, a ring that is stuck up or dropped for good, a dirty finger, a screw that does not turn or a notching switch that sticks, worn ropes that let the car bounce, worn grooves and oily brake linings, besides those of the doors.
- **Adjusting:** the full speed, from 100 to 300 fpm, with the pie plate's brushes, the screw drive's vanes and the terminal switches moved to suit it, the two leveling speeds, the acceleration, the slowdown, by the carriage's wipers, the brushes or the vanes, the series field and the brake, with the last run measured to set them by. *Power after the brake* sets how far the car drifts as its brake lifts, before the motor takes it: up when empty, down when full.

The doors, advance opening, load, inspection, hoistway access and fire service are as on the hydraulic one.

## The 2-speed AC traction elevator

- **The motor:** 10 hp, 208 volts, with a winding of 4 poles that takes the car up at 150 fpm when it is full, and one of 24 poles that lands it at about 28. Each is put on through resistors, that relays cut out in two steps. Changed over from the fast winding to the slow one it is a generator, and slows the car by giving its work back to the building. There is no motor-generator set, and no field to set.
- **The machine:** a worm of one thread and an 85-tooth gear, with a brake whose magnet stands on top in a can.
- **The controller** goes by the relay numbers of Mitsubishi's AC2 elevators: 59 relays for four floors, three more for each floor over that, and six contactors, in a cabinet with a black panel. They are from a text of the overall sequence, of a training course for the people who maintain them ([on Scribd](https://www.scribd.com/document/901992133/11-1-Evaluation-Sheet-Text-for-AC2-Sequence-Rev-Type-a)). That gives each relay's number, what it is for and the order they come in, and the wiring of one circuit, 29's, the safety circuit. Those are kept to here. **The rest of the wiring is this simulation's own,** worked out from what the text says each relay does; it is no drawing of Mitsubishi's. The relays with letters for names are for what the text leaves out: releveling, nudging, the lanterns, hoistway access and fire service. The text's 21A and 22B are left out, as they would have nothing to do.
- **A trip:** a call picks 81U or 81D. The doors shut, 41 and 41G prove them, and 80 starts it: 32 is in, 35 picks for high speed, then 1 or 2 for the way, and 4 puts the fast winding on. A vane before each floor pulls in NA, and the selector is notched on by a floor. If that floor is wanted 39P finds it so, and 34 holds. Where the car comes off that vane 35 drops, and the motor goes over from 4 to 3, while 4T holds the brake off. A little short of the floor the leveling switch comes off its plate, 32 lets go, and the brake stops the car. That has no relay of its own: its coil is fed through the contacts of the others.
- **The vanes:** one before each floor, each way, that notches the selector as the car comes onto it and slows the car as it comes off; and at each landing one plate for all five leveling switches, which stand one over another on the car.
- **The safety circuit:** once anything has opened 29 it stays out until 70 has let go, so not while the doors are timing. A blown line fuse opens it by PP, and either winding's overload by OCR3 or OCR4. 4TA stops a car that has been slowing for 14 s, and with more than 110% of its load 29W keeps the doors open.
- **The selector** is the screw drive, that here a relay, NDS, stops dead at each floor by shorting its motor. If it is found out of step at either end 290 drops, and the car goes to the bottom floor to have it put right.
- **Stopping level:** only the brake stops it, and how far the car slides goes by its load. It stops within about 1/8 in. of the floor, empty or full, and much nearer with a middling load. If it sinks by 1/2 in. as people get in, RL brings it back, a little at a time.
- **Adjusting:** the full speed, from 100 to 175 fpm; the slow winding's poles, from 16 to 36, more of which land it slower and nearer level; the resistors of both windings and their timers; the slowdown, the stopping point and the brake. The vanes, the terminal switches and the governor are moved to suit.
- **Faults:** a line fuse blown and the slow winding open, besides those of the ropes, the brake, the selector and the doors.

## The MRL elevator

- **The machine:** a flat permanent magnet motor of 20 poles with the driving sheave on its own shaft and no gear: 10.7 hp at 121 rpm. It stands on a frame on the ends of the guide rails, over the counterweight.
- **The ropes:** six of 8 mm, over a sheave only 12.6 in. across. They are doubled: down from the machine, under the car on two sheaves and up to where they are made fast, and the same at the counterweight. So the ropes go twice as fast as the car, and the machine lifts half the weight.
- **The brakes:** two, each by itself on the one disk, each with a switch that tells the computer whether it is off. Either alone stops a full car and holds it.
- **The drive** makes the motor its own three phases from the building's, by way of direct current. When the car drives the motor, what comes back goes into a resistor beside the drive. A load cell where the ropes are made fast tells the drive how hard to hold before the brakes let go. Without it the car drops an inch or so as it starts with a full load, or rises when empty.
- **The controller** is a tall, narrow cabinet in the wall by the top landing's door, which opens as the view turns to it from the landing. The computer is the same as the traction one's with a microprocessor, and in the cabinet, too, is what would otherwise be done at the machine: the lever that lets the brakes off, and the pulls that trip the governor and reset it.
- **Getting someone out:** there is no handwheel. With the car stopped, the lever lets the brakes off and the car drifts the way its weight takes it. The motor's magnets hold it back to about 20 fpm, power or none.
- **Faults:** one of the brakes stuck open, their supply open, a phase of the motor's open, the braking resistor open and the load cell not connected, besides those of the ropes, the drive, the tape and the doors.

## With a microprocessor

It is modeled on what such controllers do, from the manuals for two of them, but the program, the menus' wording and the boards are this simulation's own.

- **The tape:** hung beside the car's rail, toward the landings and facing the car, with a head on the car's top that slides along it. At each landing one 8 in. magnet is passed by three sensors, one over another: with the car level all three are on it, and when the top or the bottom one comes off its end, the car is brought back. Smaller magnets number the floors between the end ones. Two more sensors count the holes punched down the tape, 64 counts to the foot.
- **The hydraulic one's computer** starts to slow the car at a magnet before each landing, 20 in. below or 24 in. above, and works the valve and the motor's starter through seven relays and three contactors.
- **The traction one's** knows where the car is to a fraction of an inch all the way up, from floors it has learned the places of. It works out for itself when to slow down, and gives the drive a speed to follow, with its jerk, acceleration and speeds all to be set. **Learn Hoistway** has it find the floors again, on inspection.
- **The drive** turns the building's three phases straight into direct current for the hoist motor, and back again when the car drives the motor. It holds the speed by the motor's encoder. Its keypad shows what it is doing and changes its parameters, which are lost with its supply unless they are saved, and it can tune itself to the motor.
- **The safety processor** watches the tape by itself, and drops the safety string's relay if the car goes too fast on inspection, with its doors open or toward either end of the hoistway, or if the holes stop coming while it runs.
- **The programmer's tools,** on the panel's **Tool** page and live on the boards in the machine room: the computer's display and its four buttons, the safety processor's, and the drive's keypad. With them you can read its status and its fault log, place calls and lock floors out, see every input and output, read its statistics, and change any of its variables a digit at a time. Every one of them does something.
- **Faults:** any of the tape's sensors dead, a floor's magnets gone, or the holes not read, and for the traction one its encoder or one of the drive's phases lost, besides those of the machinery. It logs what it finds wrong, stops if it has to and tries again, but nothing shuts it down for good.

## Buttons, lanterns and indicators

The signal fixtures are drawn after a photograph of a real car operating panel, and are the same on every elevator. In the car are the indicator with its direction arrows, the emergency light, the floor buttons, those for the doors and the alarm, the key switches, the stop switch among them, and behind a door of their own the firefighters'. At the landings are the call buttons, over them the lantern, a white arrow for either way the car can go on from there, and over the first floor's doors an indicator. Both jambs of every entrance have a plate with the floor, raised and in braille, with a star at the first. Another lantern rides with the car, in both jambs of its doorway: the relays that light the landing's light it too, but through the car door's contact, so that it is only lit while that door is open. What lights and how each key is turned come from the elevator's own relays and switches. **Panel** looks at the one in the car.

## Door closers

Each hoistway door has a spring arm closer. An arm stands on a base bolted down at the end of the sill, and a link from its top pulls the door shut. A spring beside the arm does the work, squeezed between the base and a guide clamped to the arm. On two-speed doors another link, from the middle of the arm, has the slow door. Each is set up to its own strength, drawn by chance each time the page is opened, and never alike on two floors in a row: it pulls with 7 to 14 lb, its door shut, and up to twice that, open. The stronger it is, the farther down the arm its guide. The weakest still shuts and locks its door by itself from anywhere. It shows most with the E5A, where a door with a weak closer falls behind the car door and is knocked along, and one with a strong closer stays with it all the way; and with any of them when a door shuts with the car away. GAL's clutch holds the door both ways, and lets little of it be seen. A switch on the **Doors** page makes them all alike. In the address `?closers=0.3`, or any number from 0 to 0.99, has the same ones again, and `?closers=alike` all alike.

## What is heard

Each sound comes from the part that makes it, at the moment it moves: every relay as it pulls in and drops out, the contactors, the motors by their speed and current, the pump by its pressure, oil through the valve, the brake, the drive's hum and the motor's as the current through them goes up, the door operator, the locks and the doors against their stops. The traction one's selectors make next to none of their own. Low oil can be heard in the pump, and so can loose belts. The hall lantern's chime rings once for up and twice for down, and once where the car has nowhere to go on to. The car beeps as its indicator changes, at every floor it passes and the one it stops at. Its buzzer sounds on and on while the doors nudge closed or the car is recalled on fire service.

What is nearer to the view is louder, so looking at the controller is the way to hear its relays. A browser keeps a page silent until it is clicked on or a key is pressed.

The relays, contactors, brakes, machines, generator set, doors and rails are recordings of real ones, with a few takes of each, so that no two stops sound the same. The rest is worked out by the page: the hydraulic motor, pump and valve, the chime, the beep, the buzzer, and what nobody has recorded, such as a rope parting. There is nobody's voice on the tape.

| Sound | From |
|---|---|
| Relays, most contactors, a direct-current machine's brake, the generator set, the doors, the ride | my own films of an elevator of 1953 |
| The two-speed AC motor's contactors, its brake and its machine at full speed, and the brake and machine of the other geared ones | [elevator_motor.wav](https://freesound.org/s/33873/) by pempi, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); cut up, cleaned of hum and made to go round |
| The same motor's on another machine, and its hum on the slow winding | [Lift #4 (engine)](https://freesound.org/s/742725/) by himura.kazuto, CC0 |
| The gearless machine and its brakes | [KONE MonoSpace EcoDisc hoisting machine](https://freesound.org/s/498688/) by sleppane, CC0 |

## How it runs

The machinery and relays take 1,000 steps a second and the doors 10,000, in SI units. The page shows Imperial ones.

### Where the numbers come from

- **Makers' data:** the pump's delivery (IMO's table for its 3D-250), the plunger's areas (TK Elevator's tables), the tank's size (Canton's dry units, by Nidec), and the valve's adjusters, its solenoids' order and what each run should measure (Maxton's manual for the UC4).
- **The ropes' weight and strength:** makers' tables for 8 x 19 elevator rope.
- **The door closers:** how they go together, and their size, are from G.A.L.'s [parts list for its arm closers](https://www.gal.com/wp-content/uploads/2019/05/ARM-CLOSERS.pdf).
- **The microprocessor controllers:** GAL's manuals for its GALaxy hydraulic and traction controllers, for what is on the tape, what the computer looks at and does in what order, and how the tool is used.
- **The MRL's machine, its ropes and brakes:** the table for a machine of 2,500 lb at 200 fpm in Delco Elevator's catalog of Haider machines, with Yaskawa's data for a motor of about the size.
- **Rules of thumb from the code** (California's Title 8, which goes by ASME A17.1): the runbys, the most a hydraulic car may go over its rated speed downward, the relief's setting, the governor's speeds, the buffers' stroke and the size of the sheave.
- **The pie plate and the screw drive:** photographs and videos of real ones, for how each goes together and its proportions.
- **The 2-speed AC elevator's relays:** Mitsubishi's numbers, what each is for, their order and the safety circuit, from the text named above. Its motor's power, volts and amperes are from the plate of one of the 1960s, and its machine is drawn after that one.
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
| `js/twospeed.js`, `js/notchselector.js` | the two-speed AC motor and its machine, and that elevator's selector |
| `js/twospeedrelays.js`, `js/twospeedlift.js` | its controller's circuit, and all of it run together |
| `js/twospeedroom.js`, `js/twospeeddesk.js` | what of its drawing and of the panel is its own |
| `js/tape.js` | the steel tape, its magnets and the head that reads them |
| `js/computer.js` | what both computers share, and the safety processor |
| `js/hydrocomputer.js`, `js/tractioncomputer.js` | each one's own program |
| `js/drive.js` | the SCR drive, and the traction machinery fed by it |
| `js/inverter.js`, `js/gearless.js` | the MRL's AC drive, and its machine, ropes and brakes |
| `js/computerlift.js` | each elevator with a computer: all of it run together |
| `js/programmer.js` | what the programmer's tools show, and what their buttons do |
| `js/noises.js`, `js/sounds.js` | what there is to hear of any of them, and what each noise is made of |
| `js/recordings.js`, `bin/tape.py` | the real sounds on one tape, and what cut them |
| `js/hoistway.js`, `js/relayrack.js` | the drawing they share: hoistway, car frame, switches and relays |
| `js/building.js`, `js/machineroom.js` | the hydraulic one's drawing |
| `js/tractionbuilding.js`, `js/tractionroom.js` | the traction one's drawing |
| `js/mrlbuilding.js`, `js/mrlroom.js` | the MRL's drawing |
| `js/fixtures.js` | the drawing of the buttons, lanterns and indicators |
| `js/pieces.js`, `js/stripdrawing.js`, `js/piedrawing.js`, `js/screwdrawing.js` | the drawing of each selector |
| `js/displays.js`, `js/computercabinet.js`, `js/tapedrawing.js` | the drawing of the displays, the computer's boards and the drive, and the tape |
| `js/version.js` | which build it is |
| `js/desk.js` | the panel's readings and controls that all have |
| `js/hydraulicdesk.js`, `js/tractiondesk.js` | those of each |
| `js/computerdesk.js`, `js/toolview.js` | what is added with a computer, and the tools on the page |
| `js/app.js` | the page |
| `doors/js` | the doors: see that project |
| `core/js` | what draws it all, the people, the sound player and the page's workings: see that project |

Open `tests/index.html` to run the tests. With `python core/bin/serve.py` the page is at http://localhost:8138.
