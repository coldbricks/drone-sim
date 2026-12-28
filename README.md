# Drone Sim

Fly a drone through Google's 3D world, anywhere on Earth, in areas you make yourself. It flies like a DJI Mini 4 Pro and takes an
Xbox controller, a keyboard or the DJI RC 2. It runs only on this computer.

## Start

Double-click **Drone Sim** in this folder, or open <http://127.0.0.1:8107/> while it is running.

On a new computer, once: `npm ci --ignore-scripts`, `node build.js`, then `pythonw server.py --open`. It needs Node, Python 3.10 or newer and a
Google key for the Map Tiles API in `..\siteshot\key.txt` (or in the file that `DRONE_SIM_KEY` names). The key is never part of this repository.
The Albany map comes from `..\osm_power\out`; without it only that one button has nothing to show.

## Fly

| | Xbox | Keyboard |
|---|---|---|
| Up, down, turn | Left stick | W S A D |
| Move | Right stick | Arrows |
| Camera down, up | LT, RT | Q, E, wheel |
| Camera level, straight down | Click right stick | C |
| Zoom, except in WRECK | D-pad up, down | + − |
| Cine, normal, sport | LB, RB | 1 2 3 |
| View: camera, behind, pilot | X | V |
| Come home | Y | H |
| Land here | Click left stick | L |
| Back to the start | View button | R |
| Start at 3,500 feet | Hold the View button | 4 |
| Wreck, rings, or just flying | B | X, O |
| Ring here, undo ring, with the rings on | A, D-pad left | G, Backspace |
| Next light: as photographed, morning, evening, night | D-pad right, except in WRECK | N |
| Earlier, later in the day | | , . |
| Areas | Menu button, then D-pad and A | Tab |
| Close, or cancel coming home | B | Esc |
| MPH, knots or metric | | U |
| Full screen | | F |

Chrome shows a controller to a page only after a button on it was pressed. CINE and NORMAL stop for obstacles, SPORT does not, like the real one.

Over 4,000 feet above the ground the drone shakes and loses parts, and 100 feet higher it comes apart. At the real climbing speed that is four
minutes up, or half a minute from START AT 3500. It also comes apart in a hard crash. AREAS, COMES APART OVER 4,000 FT switches both off.

## Wreck

Build something and smash it, anywhere in the world.

| | Xbox | Keyboard |
|---|---|---|
| What to build | D-pad left | P |
| Build it where you look | D-pad up | B |
| Throw the steel ball, or cut it loose | A | Space |
| Everything back up | D-pad down | Backspace |
| Slow motion | D-pad right | T |
| How heavy the ball is: 2, 12, 36 or 100 tons | | M |
| Sound on, off | | J |
| Clear everything | | Z |

There are a tower, a high-rise, a wall, crates, dominoes, a house, and a ball on a cable that hangs under the drone. If the ground is not level where you
look, it builds on the closest level spot in front of it. The ball goes where the cross is. You can also fly right into it. After such a crash the
View button (or R) puts you back a few seconds before it.

Up to 2,600 blocks and pieces at a time. The physics is real, only two things are not: the drone hits like something thousands of times heavier, and it
carries balls of any weight. Google's own buildings do not break, because Google only has their outside. The blocks bounce off them. What you
build is gone when you change the area or close the page.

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
| Test | `node --test "test/*.test.js"` and `python -m unittest discover test` |
| Colors | `..\coldbricks_style\skins\drone_sim.css`, then `python apply.py drone_sim` over there |

`src\drone.js` flight model, `touch.js` ground, sensors and bumps, `world.js` Google's tiles, `onedraw.js` draws them in one go, `input.js` sticks,
`rc2.js` DJI controller, `course.js` rings, `body.js` the drone and its parts, `things.js` Albany map, models, sky dome, `areas.js` the window, `main.js` the rest.

Wreck: `plans.js` what can be built, `rubble.js` the physics, without a screen, `wreck-worker.js` runs it beside the picture, `wreck.js` what one sees of it,
`ears.js` what one hears.

Light: `air.js` sun and sky, `clock.js` which sun when, `sunfit.js` reads sun, haze and colors off the pictures, `normals.js` which way surfaces face,
`light.js` shadows and the light on the tiles.

Speeds, tilt, camera range and sensor ranges are DJI's. How hard it accelerates and turns is set by feel, DJI does not publish it.

## Whose work is in here

3D world: Google Photorealistic 3D Tiles, shown live and never stored. [three.js](https://threejs.org) and three-mesh-bvh (MIT),
[3d-tiles-renderer](https://github.com/NASA-AMMOS/3DTilesRendererJS) by NASA-AMMOS (Apache 2.0), Draco by Google (Apache 2.0). Physics: [Rapier](https://rapier.rs) by Dimforge (Apache 2.0). The RC 2's
language and the recording: [dji-rc2-linux-joystick](https://github.com/rusty407/dji-rc2-linux-joystick) by rusty407 (MIT).
Sky: after S. Hillaire, *A Scalable and Production Ready Sky and Atmosphere Rendering Technique* (2020). Sun: NOAA's formulas.
Place search: OpenStreetMap's Nominatim. Sea level: NOAA GEOID18. FAA style lettering: Flightdeck Oceanic, made from Terminus (OFL 1.1).
The license texts that have to travel along are in `licenses`.
