<div align="center">

<img src="web/icon.png" width="96" alt="">

# DRONE SIM

**Fly a drone through Google's real 3D world. Then break it.**

[![tests](https://github.com/coldbricks/drone-sim/actions/workflows/test.yml/badge.svg)](https://github.com/coldbricks/drone-sim/actions/workflows/test.yml)
![WebGPU physics](https://img.shields.io/badge/physics-WebGPU-6cc6e8)
![three.js](https://img.shields.io/badge/three.js-r188-1f2937)
[![MIT license](https://img.shields.io/badge/license-MIT-5fd6a0)](LICENSE)

[Start](#start) · [Everything breaks](#everything-breaks) · [Weapons](#seventeen-weapons) · [Drones](#eight-drones) · [More to do](#more-to-do) · [VR](#in-vr) · [How it works](#how-it-works) · [The whole manual](docs/MANUAL.md)

<img src="docs/flight.avif" width="100%" alt="A drone with four jets races through the red towers of the Golden Gate Bridge at 420 MPH, a rocket drone flies under the Eiffel Tower, a jet crosses Monument Valley at 1,500 MPH, a Mavic 3 Pro falls into the Grand Canyon with its engines off and catches itself, a steel ball and a meteor hit real houses, and a lost husky is found at night with a heat camera">

<sub>Filmed in the sim, picture by picture. 420 MPH through the Golden Gate, 220 under the Eiffel Tower, 1,500 across Monument Valley, engines off over the Grand Canyon, a 100 ton ball, a meteor, and BELLA, who was lost.</sub>

</div>

Any place on Earth that Google has in 3D, with the sun where it really is at that time of day. Real buildings that come apart stud by stud. The real planes overhead, the real roads with as many cars as
really drive there, and a controller who has seen it all.

It runs in Chrome or Edge, from a small server on your own computer, and in a VR headset if you have one. **Nothing to sign up for:** without a Google key you fly over a map of public data, all over the United States.

## Start

```
git clone https://github.com/coldbricks/drone-sim
cd drone-sim
npm start
```

Press **FLY WITHOUT A KEY**, and half a minute later you hover over Albany, New York, in front of the tower in the picture below. **X** makes the weapons hot, **Shift + M** lists them, and a click fires.

It needs [Node](https://nodejs.org) 22 or newer, [Python](https://www.python.org/downloads/) 3.10 or newer, Chrome or Edge, and a graphics card that can handle a current game. Built and flown on Windows 11, the tests run on Linux, too.
An Xbox controller is the nicest way to fly (this one grew up with an Elite Series 2), keyboard and mouse do everything as well. **K** shows all keys.

**Google's world** takes a key of your own. [Here is how to get one](docs/MANUAL.md#the-first-start). Normal use is free, and the sim counts along and stops before it would cost anything.

## Everything breaks

<img src="docs/tower.avif" width="100%" alt="A small drone cuts through a 589-foot office tower with a red beam. What is above the cut comes down, and the whole tower sinks into a gray cloud of its own dust">

<sub>One drone, one beam, 589 feet of tower in 13,000 pieces. Filmed in the sim, over the map without Google. Map data © OpenStreetMap contributors, aerial photos NYS ITS GIS, USDA NAIP and USGS, buildings FEMA.</sub>

Google only has the outside of a building. So the sim builds its own behind it the moment you aim: the outline from public maps, the height and the roof from laser scans of the U.S. Geological Survey, the colors from aerial photos, and inside
what is usual for a building like that, from the studs and the pink insulation to the bathtub. In Google's world every piece of its outside wears the picture of the real wall, also while it falls.

<img src="docs/house.avif" width="100%" alt="A real house grows out of laser points: first the points, then the wooden frame, boards, siding and roof, and then a 36 ton steel ball goes through it">

<sub>One real house. Laser points from a public scan, colored by a public aerial photo, then the frame, boards, siding and roof the sim builds from them. Then 36 tons of steel.</sub>

- **Nothing is animated.** Joints tear, glass shatters, steel bends, concrete hangs on its reinforcing bars, and when too much is gone, the rest comes down by itself
- **The smoke is a real fluid.** It rises where it is hot, the sun shines into it, the wind takes it along, and your own propellers stir it up
- **Not only houses:** trees, cars, bridges, gas stations, oil tanks, radio towers, power lines, fire hydrants. Hit a transformer, and the block goes dark
- **What you wreck stays wrecked,** for ten miles in every direction. F10 puts all of it back
- **The bill runs along,** in dollars. The news helicopter shows up, then the fire engines
- **Watch it again:** P cuts a film of your last hit, follows the most ridiculous thing that flew off, and saves it as a video

## Seventeen weapons

| | |
|:---:|:---:|
| <img src="docs/rod.avif" width="100%" alt="A glowing streak out of the sky goes through an office tower. Every window bursts at once, the tower splits from top to bottom and the ground under it goes up"><br>**ROD**<br>A tungsten pole out of orbit, two miles a second | <img src="docs/bunker.avif" width="100%" alt="A bomb falls through the roof of an office tower. Dust shoots out of the windows one story after the other, then it goes off in the cellar and the tower disappears in black smoke"><br>**BUNKER BUSTER**<br>Through the roof and every floor, and goes off in the cellar |
| <img src="docs/meteor.avif" width="100%" alt="A burning meteor comes down on a neighborhood. Its light falls on the houses, a dome of dust rises and burning rocks shoot out of it"><br>**METEOR**<br>Lights up the neighborhood, and then there is less of it | <img src="docs/strike.avif" width="100%" alt="Nine bombs go off along a street, one after the other, and a wall of black smoke rises over the houses"><br>**AIRSTRIKE**<br>A C-130 walks nine bombs down the street |
| <img src="docs/hole.avif" width="100%" alt="A black hole with a glowing disk hangs over a street and bends the houses around it"><br>**BLACK HOLE**<br>Bends the light the way Einstein has it, and takes the houses | <img src="docs/tornado.avif" width="100%" alt="A tornado walks along a street and takes the houses apart"><br>**TORNADO**<br>Two hundred miles an hour, and it follows your cross |
| <img src="docs/big.avif" width="100%" alt="A huge bomb goes off in the middle of a town. The smoke rises, rolls in and becomes a mushroom cloud"><br>**THE BIG ONE**<br>Twenty-one thousand pounds, and a mushroom cloud | <img src="docs/missile.avif" width="100%" alt="A missile chases a small plane along a wooded cliff and hits it. It comes down in burning pieces"><br>**MISSILE**<br>Chases planes, too. Everybody gets out: count the parachutes |

<sub>Filmed in the sim, over the map without Google, the mushroom cloud at double speed. Map data © OpenStreetMap contributors, aerial photos NYS ITS GIS, USDA NAIP and USGS, buildings FEMA.</sub>

And the laser, steel balls of 2 to 100 tons, a cluster bomb that runs along a whole row of houses, a plain bomb, a flare, an earthquake. Every one of them does its damage from any height, as fast as you can pull the trigger. The test for that:
a thousand throws, 3,375 explosions, and not one dud.

## Eight drones

<img src="docs/fleet.jpg" width="100%" alt="The eight drones in the evening sky">

| | | |
|---|---|---|
| **MINI 4 PRO** | 36 MPH | Flies like the real one, and stops for obstacles like it |
| **MAVIC 3 PRO** | 47 MPH | The real one, scanned, with its three cameras |
| **THERMAL** | 47 MPH | Sees heat |
| **RACER** | 150 MPH | Throws itself into every turn |
| **BULLET** | 220 MPH | A rocket with propellers |
| **QUADJET** | 400+ MPH | Four small jets |
| **MACH 2** | 1,500 MPH | Breaks the sound barrier, and windows |
| **TANK** | 90 MPH | Goes in one side of a house and out the other |

Or your own: drop a `.glb` file on the page, and it finds the propellers by itself.

## More to do

| | |
|:---|:---|
| <img src="docs/rescue.jpg" width="100%" alt="Deer and a husky in the heat camera, and the same moment in the light of the lamp"><br>**[Animal rescue](docs/MANUAL.md#animal-rescue).** BELLA the husky is out there on a dark field, and you have a heat camera and 30 minutes of battery | <img src="docs/clouds.jpg" width="100%" alt="A sea of clouds at sunset, and the lights of a runway that come out of the gray"><br>**[Land on the needles](docs/MANUAL.md#land-on-the-needles).** A closed layer of clouds, a real runway somewhere under it, and a controller who clears you for the approach |
| <img src="docs/road.jpg" width="100%" alt="A house lies across an interstate, and traffic backs up behind it"><br>**[Rush hour](docs/MANUAL.md#rush-hour).** Real roads with as many cars as were counted there. Drop a house on the interstate, and watch the jam run backward | <img src="docs/new-year.avif" width="100%" alt="Hundreds of small lights in the sky count down, then fireworks burst over the city"><br>**[New Year's Eve](docs/MANUAL.md#new-years-eve).** F3: 720 drones count down in the sky, and the fireworks light the streets below |
| <img src="docs/gas-station.avif" width="100%" alt="A gas station at night. One pump after the other goes up"><br>**[Gas stations](docs/MANUAL.md#wreck)** are where they really are. One pump sets off the next | <img src="docs/blackout.avif" width="100%" alt="The windows and street lamps of one block flicker and go dark"><br>**[The map without Google](docs/MANUAL.md#no-key-fly-anyway).** At night people are at home, until you hit the transformer |

**[The real sky](docs/MANUAL.md#the-real-sky):** the planes that fly there right now, airspace as glass walls, NOAA's storms, a radar scope like the ones under a tower, and a controller who works by the book, FAA Order JO 7110.65.
**[Newton's page](docs/MANUAL.md#newtons-page)** shows the math while you fly and while you wreck, down to the magnitude of the earthquake you just made.

## In VR

Put on a headset that hangs on this computer, press **VR**, and fly with the drone an arm's length ahead, sit in it, stand in the street like a real pilot with the screen in your hands, or be a giant, 40 times your size, over the rooftops.
Flown on a Quest 3 over Virtual Desktop. [How to set it up](docs/MANUAL.md#in-vr).

## How it works

No game engine. A page in [three.js](https://threejs.org), a small Python server that keeps the key and the public data, and own code for the rest.

- **The physics** runs on the graphics card, in WebGPU, beside the picture: up to 65,000 pieces on a strong card, 120 steps a second, after [Augmented Vertex Block Descent](https://graphics.cs.utah.edu/research/projects/avbd/)
- **The houses** are framed like real ones, wall by wall. The roof is found in the laser points: ridges, slopes, dormers, chimneys
- **The light.** Google's pictures have the sun of their day baked in. The sim works out where it stood, takes its light out, and puts in the light of the hour you choose
- **The smoke** is air in a box of a million cells that flows, swirls and rises where it is hot
- **The pace.** Everything heavy has a thread of its own. On the laptop it was built on (RTX 5090, 4K) it draws 120 to 240 pictures a second in flight

[The long version, and what is in which file](docs/MANUAL.md#how-it-works)

## Whose work is in here

<details>
<summary><b>Maps, models, sounds, surfaces, papers</b></summary>

<br>

**World:** Google Photorealistic 3D Tiles, shown live and never stored. The Google Maps logo in `web/google-maps.svg` is Google's trademark, and is only there to say whose map it is. **Libraries:** [three.js](https://threejs.org) and [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) (MIT),
[3d-tiles-renderer](https://github.com/NASA-AMMOS/3DTilesRendererJS) by NASA-AMMOS (Apache 2.0, `around.js` follows its rules), Draco by Google and
[laz-perf](https://github.com/hobuinc/laz-perf) by Hobu (Apache 2.0). **Physics:** own code after C. Giles, E. Diaz and C. Yuksel, *Augmented Vertex Block Descent* (SIGGRAPH 2025).
**Sky:** after S. Hillaire, *A Scalable and Production Ready Sky and Atmosphere Rendering Technique* (2020). **Smoke:** after J. Stam, R. Fedkiw and A. Selle. **Sun:** NOAA's formulas.

**Real buildings:** outlines © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (ODbL) and [USA Structures](https://gis-fema.hub.arcgis.com/pages/usa-structures) by Oak Ridge National Laboratory and FEMA ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), moved to where the laser sees the walls), laser scans by the U.S. Geological Survey (3DEP), aerial
photos by the New York State ITS Geospatial Services and the Department of Agriculture (NAIP). **Gas stations:** the U.S. Environmental Protection Agency's [UST Finder](https://www.epa.gov/ust/ust-finder). **The map without Google:** aerial photos from The National Map (U.S. Geological Survey), heights from [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (3DEP, SRTM and GMTED2010 courtesy of the U.S. Geological Survey, ETOPO1 by NOAA). **Place search:** OpenStreetMap's Nominatim. **Sea level:** NOAA GEOID18, GEOID12B in Alaska and Hawaii. **Storms:** NOAA's MRMS, all weather radars of the country put together.
**The real sky:** who flies where from [adsb.lol](https://adsb.lol) (open data, ODbL) or [adsb.fi](https://adsb.fi), airspace, runways, charts, the drone grid, radio masts and smokestacks (Digital Obstacle File), and what towers are called on the radio (NASR, December 24, 2026) from the FAA, weather reports from the National Weather Service, the magnetic field from NOAA's [World Magnetic Model](https://www.ncei.noaa.gov/products/world-magnetic-model) 2025. The planes themselves were made and given away (CC BY 4.0) by
mgg8, helijah, car66254, CityJet Training, Teemu_D, Artyotrix, Henry Chi, hakai315 and hikami3150: [who made which](web/planes/CREDITS.txt).
**Explosions:** [Red Library: Explosions](https://archive.org/details/Red_Library_Explosions), from the optical sound effects of the University of Southern California's film school, saved by Craig Smith (CC0).
**Surfaces, leaves and bark:** photographs from [Poly Haven](https://polyhaven.com) and [ambientCG](https://ambientcg.com) (CC0; the leaves are LeafSet010, 016, 019 and 024, the bark is Bark001). The shingles and the pink insulation are worked out by `tools/own_skins.py`. **The RC 2's language and the recording:**
[dji-rc2-linux-joystick](https://github.com/rusty407/dji-rc2-linux-joystick) by rusty407 (MIT). **MAVIC 3 PRO:** made from the scan
[DJI Mavic 3 Pro](https://sketchfab.com/3d-models/dji-mavic-3-pro-e043f4394e6b4428ad9e69988e5f51ad) by [johnnokomis](https://sketchfab.com/johnnokomis)
([CC BY 4.0](http://creativecommons.org/licenses/by/4.0/)), thinned out, cut into parts, with new motors, propellers and lenses. **QUADJET:** our own COLDBRICKS 5 PRO. **Traffic:** roads © OpenStreetMap contributors (ODbL), counts from the Federal Highway Administration's HPMS, ground from the U.S. Geological Survey (3DEP). **Furniture, cars and trucks:** our own, made with [Tripo](https://www.tripo3d.ai). **Along the streets:** hydrant, lamps, benches, bus shelter, mailbox and the like are made from
[Street Objects Pack 1 [Revamped]](https://sketchfab.com/3d-models/street-objects-pack-1-revamped-1248aea0eab44c03984fea591c8eccf4) by Paul Cheeseburger ([CC BY 4.0](http://creativecommons.org/licenses/by/4.0/)), thinned out, cut into pieces, with other signs and no logos of real companies. Poles, signs and traffic lights are our own. **Police car, fire engine, ambulance, city bus, garbage truck, tow truck, road service, taxi and mail van:** made from [Generic civil service vehicles pack](https://sketchfab.com/3d-models/generic-civil-service-vehicles-pack-8ff2a13f30914932a70c7950cfa58465) by Comrade1280 ([CC BY 4.0](http://creativecommons.org/licenses/by/4.0/)), taken apart, in their real sizes, cut into pieces. **The bomb:** [Low Poly WWII Style 500lb Bomb](https://sketchfab.com/3d-models/low-poly-wwii-style-500lb-bomb-c6f4e1adb6f940ae83d0386e79d5ca1c) by Pippa ([CC BY 4.0](http://creativecommons.org/licenses/by/4.0/)). **Controllers in VR:** models from [webxr-input-profiles](https://github.com/immersive-web/webxr-input-profiles) (MIT). **FAA style lettering:** Flightdeck Oceanic, made from Terminus (OFL 1.1).
License texts that have to travel along are in [`licenses`](licenses).

</details>

## License

[MIT](LICENSE) for everything of ours. The MAVIC 3 PRO in `web/drones`, the planes in `web/planes` and [some of the things](web/curb/CREDITS.txt) along the streets stay under CC BY 4.0, and the logo of Google Maps is Google's. Google's world is not ours and not in here: you see it through your own key, under
[Google's terms](https://cloud.google.com/maps-platform/terms). Clip at the top: for promotional purposes only, map data as credited in the picture.

Not affiliated with DJI, Google, Meta, Microsoft, the FAA or any airline. Mini 4 Pro, Mavic 3 Pro and RC 2 are DJI's, Quest is Meta's, Xbox is Microsoft's. And please do not fly a real drone like this.
