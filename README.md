# Hydro Lift

A physics simulation of a two-stop hydraulic elevator, in three dimensions, in a web page: an in-ground jack, a dry belt-driven power unit with its control valve, a relay controller, and working doors at both landings.

Open `hydro-lift.html` in a browser. It is the whole thing in one file: nothing to install, no web server and no network, and it can be copied anywhere by itself. It needs WebGL 2, which current browsers have.

`index.html` is the same page in separate files, for working on. It opens from disk too. `python bin/build.py` puts them together again after a change.

The doors are those of [elevatordoors-web](https://github.com/chris-milton/elevatordoors-web), which is a submodule here, in `doors`. Clone with it:

```
git clone --recurse-submodules https://github.com/chris-milton/hydrolift.git
```

## Running it

| | |
|---|---|
| Car calls to floors 1 and 2 | `1`, `2` |
| Hall calls, up from 1 and down from 2 | `3`, `4` |
| Door open and close buttons | hold `O`, `C` |
| Stop switch in the car | `S` |
| Run on inspection or hoistway access | hold `↑`, `↓` |
| Lower the car by hand at the valve | hold `M` |
| Clear the faults, and leave the rest as it is | `Backspace` |
| Turn the view, slide it, zoom | drag, right-drag, scroll |
| The whole elevator | `0`, or double-click |
| Car, door operator, car top, landing, pit | `5` to `9` |
| Jack, switches, power unit, valve, controller | `J`, `N`, `W`, `Y`, `G` |
| Keep the view with the car | `F` |
| Part labels | `A` |
| Shadows, off for a slower graphics card | `D` |

`F1` lists the rest.

## What it simulates

- **The power unit:** a 30 hp motor started in star and run in delta, V-belts that slip when they are loose, and a screw pump under the tank whose delivery falls with pressure and thin oil.
- **The valve,** after Maxton's UC4: a bypass piston and a down piston, each moved by pilot oil through its adjusters and four solenoids, with a check valve and a relief. All eleven adjusters turn, and the last run is measured the way one would to set them.
- **The oil:** a stiff spring in the pipe and the cylinder, thick when cold and thin when warm. It is warmed by its own throttling, and every gallon is accounted for.
- **The jack:** one 5 1/2 in. plunger, its packing's friction, its stop ring, and the buffers in the pit.
- **The controller:** 39 relays and three contactors, each with a coil fed through the others' contacts, and its own time to pull in and to drop out. Any of them can be blocked out or held in by hand.
- **The doors:** the car's door and both hoistway doors, with their operator, clutch and interlocks. Center-opening, single-slide or two-speed, with a GAL or an Otis interlock.
- **Operation:** automatic, independent service, inspection from the car's top, hoistway access at both landings, and fire service phases I and II with a main and an alternate floor.
- **Safety and faults:** stop switches, terminal limits, a low oil timer, leveling with the doors open, battery lowering, manual lowering and a rupture valve. A burst pipe, leaking packing, a leaking cylinder, a leaking valve seat, dirt in the check valve, loose belts, open solenoid coils, grit and gummed-up locks in the doors. **Clear faults** puts all of it right with the car where it is; **Reset** starts everything over.

The hydraulics and relays take 1,000 steps a second and the doors 10,000, in SI units. The page shows Imperial ones.

### Where the numbers come from

- **Makers' data:** the pump's delivery (IMO's table for its 3D-250), the plunger's areas (TK Elevator's tables), the tank's size (Canton's dry units, by Nidec), and the valve's adjusters, its solenoids' order and what each run should measure (Maxton's manual for the UC4).
- **Rules of thumb from the code** (California's Title 8, which goes by ASME A17.1): the runbys, the most a car may go over its rated speed downward, and the relief's setting.
- **This simulation's own:** the valve's inside, the relay circuit and how it does fire service, the motor, the car, the rupture valve, every leak and all the rest, chosen to behave like the real thing.

It is no guide to adjusting a real elevator.

## The code

| | |
|---|---|
| `js/hydraulics.js` | the motor, pump, valve, oil, jack and car |
| `js/relays.js` | the controller's relays and circuit |
| `js/lift.js` | the elevator: all of it run together, with its switches and doors |
| `js/building.js` | the drawing: hoistway, pit, car frame, jack and switches |
| `js/machineroom.js` | the drawing: power unit, valve and controller |
| `js/viewer.js` | where it is seen from |
| `js/app.js` | the page |
| `doors/js` | the doors, and what draws them: see that project |

Open `tests/index.html` to run the tests. With `python bin/serve.py` the page is at http://localhost:8138.
