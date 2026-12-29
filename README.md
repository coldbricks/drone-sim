# Drone Sim

Fly a drone through Google's 3D world, anywhere on Earth, in areas you make yourself. It flies like a DJI Mini 4 Pro and takes an
Xbox controller, a keyboard or the DJI RC 2. It runs only on this computer.

## Start

Double-click **Drone Sim** in this folder, or open <http://127.0.0.1:8107/> while it is running.

On a new computer, once: `npm ci --ignore-scripts`, `node build.js`, then `pythonw server.py --open`. It needs Node, Python 3.10 or newer and a
Google key for the Map Tiles API in `..\siteshot\key.txt` (or in the file that `DRONE_SIM_KEY` names). The key is never part of this repository.
The Albany map comes from `..\osm_power\out`; without it only that one button has nothing to show.

## Fly

| | Xbox | Keyboard, mouse |
|---|---|---|
| Up, down, turn | Left stick | W S A D |
| Move | Right stick | Arrows |
| Camera down, up | LT, RT | Q, E, wheel, drag |
| Camera level, straight down | Click right stick | C |
| Zoom | D-pad up, down | + − |
| Cine, normal, sport | LB, RB | 1 2 3 |
| View: camera, behind, pilot | X | V |
| Come home | Y | H |
| Land here | Click left stick | L |
| Back to the start | View button | R |
| Start at 3,500 feet | Hold the View button | 4 |
| Wreck | A or B | X |
| Camera settings | Hold the right stick in | I |
| Slew | Hold the left stick in | Y |
| Rings on or off |  | O |
| Ring here, undo ring, with the rings on | A, D-pad left | G, Backspace |
| Next light: as photographed, morning, evening, night | D-pad right | N |
| Earlier, later in the day |  | , . |
| Areas | Menu button, then D-pad and A | Tab |
| Close, or cancel coming home | B | Esc |
| MPH, knots or metric |  | U |
| Full screen |  | F |

Chrome shows a controller to a page only after a button on it was pressed. CINE and NORMAL stop for obstacles, SPORT does not, like the real one.

Over 4,000 feet above the ground the drone shakes and loses parts, and 100 feet higher it comes apart. At the real climbing speed that is four
minutes up, or half a minute from START AT 3500. It also comes apart in a hard crash. AREAS, COMES APART OVER 4,000 FT switches both off.

**Slew**, like in a flight simulator: the drone hangs still, and the sticks put it anywhere, through walls, too, the faster the higher it is (LB, RB: slower, faster).
Type an altitude in feet over the ground and press Enter, up to 30,000, or use the D-pad: 100 feet a step up and down, 1,000 left and right. B, or Y on the keyboard,
and it flies again. Where you put it that way it stays in one piece, however high that is.

**Camera settings**: the view, how far behind the drone it hangs or how much it zooms, how fast it turns, and which way up is. The D-pad picks a line and changes it
while you keep flying. It is all still there the next time.

## Wreck

Smash the real buildings, or build something and smash that. In the United States the buildings on the map break: put the cross on one and throw. Elsewhere
the same works wherever OpenStreetMap knows the houses. Where there are none, a house to smash is there as soon as you go in.

The controller works like the drone's own here, too, with the shutter button to throw. Whoever likes it more like in a game (left stick moves, right stick looks, RT
throws) finds the switch in CONTROLS.

| | Xbox | Keyboard, mouse |
|---|---|---|
| Up, down, turn | Left stick | E, Q, and the arrows |
| Move | Right stick | W A S D |
| Camera down, up | LT, RT | Arrows, or drag with the right button; the mouse is the cross |
| Camera level, straight down | Click right stick | C |
| Zoom | D-pad up, down | + − |
| Throw it at the cross, or cut the ball on the cable loose | RB | Click, space |
| Slow motion | Hold LB | T |
| What to throw: a steel ball of 2, 12, 36 or 100 tons, a bomb, a meteor, an earthquake | D-pad left, right | M |
| Build something: once to see it where it would stand, again to put it there | A | B, or click |
| What to build, while it is see-through | D-pad left, right | Wheel, [ ] |
| Everything back up | X | Backspace |
| Faster | Click left stick | 3, 2 |
| View: camera, behind, pilot | Y | V |
| Camera settings, slew | Hold right stick in, hold left stick in | I, Y |
| Out, or never mind | B | X, Esc |
| Sound, clear everything |  | J, Z |

There are 23 things to smash, from a house, a control tower and a castle to a Ferris wheel that rolls away and a skyscraper made of 15,000 blocks, and a ball on a
cable that hangs under the drone. The pumps of the gas station blow up. If the ground is not level where you look, it goes to the closest level spot. You
can also fly right into it. After such a crash A (or R) puts you back a few seconds before it.

It runs on the graphics card, through WebGPU, so it needs Chrome or Edge. Brick, concrete, wood, steel, glass and stone each break in their own way: joints give
a little and then tear, glass shatters, and what is hit hard enough goes to pieces. Up to 32,000 blocks at a time. What stands still costs nothing.

The physics is real, only three things are not: the drone hits like something thousands of times heavier, it carries balls of any weight, and the buildings are
weaker than real ones, or they would not fall. What you build or break is as before when you change the area or close the page.

### Real buildings

Google only has the outside of a building, and its terms do not allow taking that apart. So what breaks is a building of our own, put up behind Google's picture the
moment you aim at one, from public sources: the outline (OpenStreetMap, FEMA), how high it is, the shape of the roof and the chimney (laser scans by the U.S.
Geological Survey), and the color of every bit of the roof, solar panels included (aerial photos by New York State, elsewhere the Department of Agriculture's).
Everything one cannot see from outside is what is usual for a building of that kind: houses are framed stud by stud with siding, wood chip boards, insulation and
drywall, trusses and shingles, and furniture inside; larger ones have columns, floors of concrete, facades and stairs. Then Google's picture is left out where
ours broke. Of a low house all of it goes, of a tall one only the holes.
The yard around it is ours, too: the laser knows how the ground lies there, and the aerial photo where the lawn is and where the driveway.

The first time you come to a new square kilometer, the scan (about 50 MB) and the photo load in the background, some 20 seconds. Until then a house gets a usual roof.
What came out of them is kept in `data\buildings`, and so is the photo. The questions always go out for the whole square, never for the spot you look at.

The walls look the way they are usual, because no public source knows their colors. Trees do not break, but a ball goes through the leaves.

## Your own drones

AREAS, DRONE, LOAD YOUR OWN .GLB takes a file, from Tripo or Blender for example. Dropping it on the page works, too. It can be one single skin: the
program finds the propellers, motors and arms by their shape. So the propellers turn, and in a crash it comes apart into its own pieces. TURN, BIGGER and
SMALLER set how it flies. A file without propellers goes into the area as a model instead.

The file stays in `data\models`, and which drone flies in `data\drones.json`.

## Your own areas

1. AREAS, type an address, a place, `lat, lon` or paste a Google Maps link, GO. You start 100 feet over it.
2. SAVE THIS AREA. From then on every change is kept.
3. RING HERE puts a ring where the drone is, facing the way it faces. Two or more rings are a race against your best time.
4. START HERE makes this spot and this view the start.
5. ADD 3D MODEL puts a `.glb` file on the ground in the middle of the picture. It is solid, so you can hit it. Dropping the file on the page works, too.
6. MY ALBANY MAP turns on the map from `..\osm_power` (power lines, towers, airport lights, airplanes), best at NIGHT.
7. LIGHT sets the time of day, for every area by itself.

They are kept in `data\areas.json`. Deleted ones stay in there under `deleted`.

## Light

Google's pictures were taken on a sunny early afternoon, with sun, shade and blue haze baked in. The first time you open an area, the program looks at
it from straight above and works out from the shadows where the sun stood. From then on it knows for every spot how much light it had, takes that
out and puts in the light of the time you choose:

- **AS PHOTOGRAPHED** keeps Google's sun and shadows, without the haze and with real colors.
- **The slider** is the time of day, on the day of the pictures. Sun, sky and shadows are where they really are at that time and place.
- **NOW** is the real sun right now. In winter that is a low sun over summer trees, because the pictures are from summer.
- **NIGHT** is moonlight.

Shadows fall from the real shapes of buildings and trees. Clouds, wet streets and lit windows are not in there.

## Where it looks good

Google has real 3D (buildings, trees, bridges) for cities and many suburbs. In the country it has the shape of the land with a photo on it:
the Great Sacandaga Lake is flat trees and flat roofs. Google decides that, no setting changes it.

## What it costs

Nothing. Google bills one *root tileset request* per opened page, good for three hours. The first 1,000 a month are free. `server.py` counts
them in `data\usage.json` and stops at 900. The count is this program's own: `..\siteshot` uses the same key and is not in it.

## RC 2

The controller talks over USB with a data cable, but Windows has no driver for that part of it. Once, with the RC 2 plugged in and switched on:

1. Device Manager, the RC 2's **BULK Interface** (hardware ID starts with `USB\VID_2CA3`), Update driver, Browse my computer, Let me pick.
2. *Universal Serial Bus devices*, **WinUsb Device**. It is part of Windows, nothing is downloaded.
3. Chrome also needs a `DeviceInterfaceGUIDs` value in that device's registry key (`Device Parameters`). WinUsb Device does not write one.

Then AREAS, CONNECT. To undo it: Uninstall device in Device Manager.

Only the stick question is ever sent, the same 14 bytes the Linux joystick driver uses. The six sticks and dials come back, the buttons do not.
**It has never been tried on a real RC 2 here**, only against a recording of one (`test\rc2_recording.log`).

## Change it

| | |
|---|---|
| Build | `node build.js` (`--dev` keeps it readable) |
| Test | `node --test "test/*.test.js"` and `python -m unittest discover test`. The physics needs a graphics card: `python test/smash_in_chrome.py`, with Playwright |
| Surfaces | `python tools/skins.py`, once: 200 MB of photographed brick, concrete, wood and so on into `web\skins`. Without them everything has plain colors |
| Colors | `..\coldbricks_style\skins\drone_sim.css`, then `python apply.py drone_sim` over there |

`src\drone.js` flight model, `touch.js` ground, sensors and bumps, `world.js` Google's tiles, `onedraw.js` draws them in one go, `input.js` sticks, `look.js` camera settings,
`rc2.js` DJI controller, `course.js` rings, `body.js` the drone and its parts, `things.js` Albany map, models, sky dome, `areas.js` the window, `main.js` the rest.

Wreck: `plans.js` what can be built, `kit.js` what it is built with, `glue.js` where blocks hold together, `smash.wgsl.js` the physics on the graphics card, `smash.js` feeds
it, `settle.js` lets a building find its rest, `wreck-worker.js` runs it beside the picture, `wreck.js` what one sees of it, `blocks.js` draws the blocks, `skins.js` and
`finish.js` their surfaces, `smoke.js` and `dust.js` dust, fire and splinters, `terrain.js` how high the ground is, `ears.js` what one hears.

Real buildings: `town.js` what stands around the drone, `scan.js` and `scan-worker.js` read laser scans and photos, `roof.js` finds the roof in them, `real.js` plans the
building, `house.js` frames it, `yard.js` the ground around it, `gap.js` the holes in Google's picture.

Own drones: `design.js` finds the parts, `hangar.js` the list in AREAS.

Light: `air.js` sun and sky, `clock.js` which sun when, `sunfit.js` reads sun, haze and colors off the pictures, `normals.js` which way surfaces face,
`light.js` shadows and the light on the tiles.

Speeds, tilt, camera range and sensor ranges are DJI's. How hard it accelerates and turns is set by feel, DJI does not publish it.

## Whose work is in here

3D world: Google Photorealistic 3D Tiles, shown live and never stored. [three.js](https://threejs.org) and three-mesh-bvh (MIT),
[3d-tiles-renderer](https://github.com/NASA-AMMOS/3DTilesRendererJS) by NASA-AMMOS (Apache 2.0), Draco by Google (Apache 2.0). Physics: own code, after
C. Giles, E. Diaz and C. Yuksel, [Augmented Vertex Block Descent](https://graphics.cs.utah.edu/research/projects/avbd/) (SIGGRAPH 2025). The RC 2's
language and the recording: [dji-rc2-linux-joystick](https://github.com/rusty407/dji-rc2-linux-joystick) by rusty407 (MIT).
Sky: after S. Hillaire, *A Scalable and Production Ready Sky and Atmosphere Rendering Technique* (2020). Sun: NOAA's formulas.
Surfaces: photographs from [Poly Haven](https://polyhaven.com) and [ambientCG](https://ambientcg.com) (CC0). Real buildings: outlines © [OpenStreetMap](https://www.openstreetmap.org/copyright)
contributors (ODbL) and FEMA's USA Structures, laser scans by the U.S. Geological Survey (3DEP), aerial photos by the New York State ITS Geospatial Services and
the Department of Agriculture (NAIP). The scans are read with [laz-perf](https://github.com/hobuinc/laz-perf) by Hobu (Apache 2.0).
Place search: OpenStreetMap's Nominatim. Sea level: NOAA GEOID18. FAA style lettering: Flightdeck Oceanic, made from Terminus (OFL 1.1).
The license texts that have to travel along are in `licenses`.
