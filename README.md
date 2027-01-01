<div align="center">

<img src="web/icon.png" width="96" alt="">

# DRONE SIM

**Fly a drone through Google's real 3D world. Then break it.**

[![tests](https://github.com/coldbricks/drone-sim/actions/workflows/test.yml/badge.svg)](https://github.com/coldbricks/drone-sim/actions/workflows/test.yml)
![WebGPU physics](https://img.shields.io/badge/physics-WebGPU-6cc6e8)
![three.js](https://img.shields.io/badge/three.js-r188-1f2937)
[![MIT license](https://img.shields.io/badge/license-MIT-5fd6a0)](LICENSE)

[Start](#start) · [Without a key](#no-key-fly-anyway) · [Drones](#eight-drones) · [Animal rescue](#animal-rescue) · [Wreck](#wreck) · [Real sky](#the-real-sky) · [Landing](#land-on-the-needles) · [Rush hour](#rush-hour) · [New Year's Eve](#new-years-eve) · [VR](#in-vr) · [Controls](#controls) · [How it works](#how-it-works) · [Credits](#whose-work-is-in-here)

<img src="docs/flight.avif" width="100%" alt="A drone with four jets races through the red towers of the Golden Gate Bridge at 420 MPH, a rocket drone flies under the Eiffel Tower, a jet crosses Monument Valley at 1,500 MPH, a Mavic 3 Pro falls into the Grand Canyon with its engines off and catches itself, a steel ball and a meteor hit real houses, and a lost husky is found at night with a heat camera">

<sub>Filmed in the sim, picture by picture. 420 MPH through the Golden Gate, 220 under the Eiffel Tower, 1,500 across Monument Valley, engines off over the Grand Canyon, a 100 ton ball, a meteor, and BELLA, who was lost.</sub>

</div>

Any place on Earth that Google has in 3D, with the sun where it really is at that time of day. Eight drones, from one that flies like a DJI Mini 4 Pro to a jet that
bursts windows. Real buildings that come apart stud by stud. The real planes overhead, the real roads with as many cars as really drive there, and a controller who has seen it all. And five lost
animals to find in the dark with a heat camera.

It runs in Chrome or Edge, from a small server on your own computer, and in a VR headset if you have one. Nothing to sign up for: without a Google key you fly over a map of public data, all over the United States. With your own key it is Google's world.

## Start

```
git clone https://github.com/coldbricks/drone-sim
cd drone-sim
npm start
```

It needs [Node](https://nodejs.org) 22 or newer, [Python](https://www.python.org/downloads/) 3.10 or newer, Chrome or Edge, and a graphics card that can handle a current game. Built and
flown on Windows 11, the tests run on Linux, too.

The first time it asks how you want to fly: **FLY WITHOUT A KEY**, and you are over Chicago half a minute later. Or in Google's 3D world, with your own key, and it says how to get one: a project in the [Google Cloud console](https://console.cloud.google.com/projectcreate) with billing,
the [Map Tiles API](https://console.cloud.google.com/apis/library/tile.googleapis.com) switched on, and an [API key](https://console.cloud.google.com/apis/credentials) limited to it.
The key stays on your computer.

**What it costs:** nothing, for normal use. Google counts one request per opened page, good for three hours of flying. The first 1,000 a month are free, and this program
counts along and stops at 900. If your billing address is in the European Economic Area, Google has left [part of this data](https://developers.google.com/maps/documentation/tile/3d-tiles) out
since July 2025, and the world can stay empty.

**Sharper rubble:** what breaks wears photographed brick, wood, concrete and so on. A small set is in here. `python tools/skins.py` gets the same surfaces twice as sharp, once,
about 290 MB, all public domain (it needs `pip install pillow numpy`).

## No key? Fly anyway

<img src="docs/seattle.jpg" width="100%" alt="Seattle at night from 450 feet: every office tower with its own pattern of lit windows, the red lights of three TV masts on the hill, Lake Union behind">

<sub>Seattle, without Google. Every house stands where a real one stands, as high as it really is. Who is still at the office is made up.</sub>

Everything in this picture is public: aerial photos of the U.S. Geological Survey, New York State and the Department of Agriculture, the height of the ground, the outline and height of every building that OpenStreetMap or FEMA knows, the FAA's towers.
The sim makes a map of it while you fly. A city you have never been to stands there after 20 to 30 seconds, the next time after six. No key, no account, no limit, and nothing that stops at the end of the month. Up close it is plainer than Google's world: the walls are made up, bridges are flat,
and what a building looks like in real life nobody has told it. But all of it breaks.

<img src="docs/suburb.jpg" width="100%" alt="A suburban street on a summer day. One house is a burning heap of studs, siding and pink insulation, its neighbors, trees, mailboxes and trash cans still stand">

<sub>A street near Albany, nine seconds after one bomb. Map data © OpenStreetMap contributors, aerial photos NYS ITS GIS, USDA NAIP and USGS, buildings FEMA.</sub>

<img src="docs/blackout.avif" width="100%" alt="A neighborhood at night. The street lamps and windows of one block flicker and go dark, the skyline behind it stays lit">

**The lights go out.** At night people are at home. Not everybody, and fewer after midnight. Blow up a transformer, and the block flickers and goes dark, windows and street lamps, while the skyline behind it stays lit. A house that was hit hard has no power anymore, either.

It works in the lower 48, Hawaii, Puerto Rico and Alaska. In Alaska the public heights have mistakes, though: near Anchorage a few rocks stand in the bay that are not there. Switch between both worlds any time under **AREAS**, **THE MAP**.

## Eight drones

<img src="docs/fleet.jpg" width="100%" alt="The eight drones in the evening sky">

| | Top speed | |
|---|---|---|
| **MINI 4 PRO** | 36 MPH | Flies like the real one, and stops for obstacles like it |
| **MAVIC 3 PRO** | 47 MPH | The real one, scanned, with its three cameras: 24, 70 and 166 mm |
| **THERMAL** | 47 MPH | Sees heat in six color palettes, and has a lamp |
| **RACER** | 150 MPH | Throws itself into every turn |
| **BULLET** | 220 MPH | A rocket with propellers |
| **QUADJET** | 400+ MPH | A COLDBRICKS 5 PRO with four small jets. Keeps pulling past 400, touches 500 in a dive, and climbs 6,000 feet a minute |
| **MACH 2** | 1,500 MPH | Breaks the sound barrier, and windows |
| **TANK** | 90 MPH | Goes in one side of a house and out the other |

**Engines off.** Hold both sticks down and in, like on a DJI, or press Delete, and any of them falls. The quadcopters tumble, BULLET comes down like a dart, MACH 2 glides.
Switch them on again on the way down, and it catches itself, if there is room left for that.

Or fly your own: drop a `.glb` file on the page. It can be one single skin, the program finds the propellers, motors and arms by their shape. So they turn, and in a
crash it comes apart into its own pieces.

Over 4,000 feet the drone starts to shake, and a little higher it falls apart. There is a button that starts you at 3,500.

## Animal rescue

<img src="docs/rescue.jpg" width="100%" alt="The same moment through both cameras: deer and a husky as heat on the left, the husky and a fox in the light of the lamp on the right">

Somebody is lost on a dark field, and you have the heat camera and 30 minutes of battery. BELLA the husky, OLLIE the golden retriever, MAPLE the calf, PEPPER the cat and
DUKE the old horse are out there in five real places, some of them in falling snow.

Everything warm shows up. Deer, foxes, rabbits and raccoons do, too, so look closely before you press the shutter: the wrong one costs a minute. Fly too close and they
run. Six minutes is GOLD.

The temperatures are worked out, not painted on: asphalt keeps the day's sun, grass cools under a clear sky, a coat of fur keeps the warmth in, and a nose does not.

## Wreck

<img src="docs/house.avif" width="100%" alt="A real house grows out of laser points: first the points, then the wooden frame, boards, siding and roof, and then a 36 ton steel ball goes through it">

<sub>One real house. Laser points from a public scan, colored by a public aerial photo, then the frame, boards, siding and roof the sim builds from them. Then 36 tons of steel.</sub>

Put the cross on a building and throw something: a steel ball of 2 to 100 tons, a flare, a bomb, a meteor that comes at you out of the sky, an earthquake. Or call in a C-130 that comes over low and drops nine
bombs in a row, along whatever line hits the most houses. Or build one of 24 things and smash that, from a row of trees or a castle to a skyscraper with 15,000 blocks.

**Everything explodes.** Every ball goes off once it is through the wall. A building that lost enough of its walls goes up, floor by floor, tanks and gas lines and all. A tree bursts and sets off the ones next to it, so
one throw can clear a wood, and cars on the road do not do any better. Worst off are the ones on a parking lot: one tank sets off the next, until the whole lot burns and hoods and wheels lie in the yards around it. And there are oil
tanks: the roof sails off, the shell stands there and burns for minutes, black smoke rises hundreds of feet and leans with the wind, and the ones close by go up one after the other. Every bomb digs a crater, a
real one: rubble rolls into it, traffic stops at its rim, and you can land a drone at the bottom. A road or a runway holds more back: there the hole is smaller, and slabs of asphalt stand up around it. Bomb a lake, and a white column of water stands there instead. What falls into a river sinks, except for wood and tires. Too much? **EXPLOSIVE** (F6) turns it off, and then only bombs explode.

**What you wreck stays wrecked,** all over town. Fly across the river, smash something there, too, and come back: the first one still lies there as you left it, craters included, and it is solid again as soon as you get close. That
goes for ten miles in every direction. A strong graphics card keeps well over a hundred houses in ruins and 160 craters, a small one about ten and 40. **START OVER** (F10) puts all of it back.

**No duds.** Every weapon does its damage from any height, as fast as you can pull the trigger. The test for that: a thousand throws at buildings in and around Albany, in Seattle, Honolulu and Chattanooga, from 200 to 3,500 feet up, one
every 0.4 seconds. That made 3,375 explosions. Not one of them got lost, and there was no building that was hit and had nothing missing.

**Shoot down a plane.** Point the cross at one and it gets a frame: the weapon goes to where the plane will be, and a **MISSILE** chases it. The plane comes apart where it was hit. Nose, wings and tail each fly on by their own shape and weight, burning,
with a trail of smoke, and do to a house what something that heavy does. Everybody gets out: count the parachutes. The same missile works on buildings. START OVER puts the planes back into the sky.

**Six more weapons.** The list opens with Shift + M, or a click on the name in the bar.

| | |
|---|---|
| **CLUSTER** | One bomb that opens on its way down into 26. A whole row of houses |
| **LASER** | Cuts for five seconds. Drag the cross through a tower, and what is above the cut comes down |
| **ROD** | A tungsten pole out of orbit, two miles a second. Through every floor of a skyscraper, from the roof into the cellar |
| **THE BIG ONE** | Twenty-one thousand pounds. The whole block, and a mushroom cloud |
| **BLACK HOLE** | Seven seconds. It bends the light the way Einstein has it, with a glowing disk around it, and takes the houses |
| **TORNADO** | Two hundred miles an hour, for half a minute. It follows the cross, and trees circle in it |

**Dust like in the films.** A building is nine tenths air, and all of it has to get out from under what comes down: for a
tower that is some twenty thousand cubic meters a second. That is what drives the dust out of the windows below and along
the streets, here as in real demolitions. The clouds are gray, full of creases, and dark on the side away from the sun.

**The smoke stays.** Bomb five places and there is a cloud over every one of them, drifting with the wind, for more than half a minute.

**Skyscrapers, too.** One meteor tears a gash over a dozen floors. The second one is too much: what is left there buckles, everything above tips toward the hole, comes down floor by floor and takes the rest along, in a cloud of
its own dust. That is the 589-foot Corning Tower in Albany, with 13,000 pieces. When half a downtown falls at once and the graphics card runs out of room, the buildings that would have to wait come down by a simpler rule, worked out in a few hundredths
of a second, instead of standing there as if nothing had happened.

**Steel bends.** A stop sign folds over at its foot and stays bent, a lamp post kinks where the ball hit it, and a steel mast lies down in one piece. Concrete cracks first and then hangs on its reinforcing bars, until those give, too: slabs dangle from the
floor above, and stubs of rusty steel stick out of what is left.

**The FAA's towers.** The FAA keeps a list of everything that stands in the way of airplanes: every radio mast, cell tower and smokestack, how high it is, how it is painted and which lights it carries. The sim puts them up. The slim ones, which Google's picture leaves out, and
the stout ones in place of the lump Google shows. At night their red lights blink all along the horizon, thirty times a minute, for fifteen miles. A slim mast stands on a point, and nothing but wires keeps it up. Cut one, and it sways. Bomb an anchor, a hundred yards away from it, and 370 feet of steel lean over,
slowly, and come down. Put a bomb at the foot of a 250-foot smokestack, and down it comes. The tallest ones want a meteor. And watch out for those wires yourself: from the air nobody sees them until it is too late.

**Gas stations** are where they really are. The EPA knows every place with fuel tanks in the ground, the maps know the roof next to it, and the sim builds what is under it: columns, islands, pumps, now and then a parked car. A small ball takes down one end of the roof.
Tear off a pump, though, and it burns first, then it goes, and so does the next one, all along the row. At night the lights under the roof shine on whoever fills up there. Only the color of the bands goes by the name. There are no signs of real brands.

<img src="docs/gas-station.avif" width="100%" alt="A gas station at night, bright under its white roof. A steel ball tears a pump off, it explodes, then the next one, until the whole roof flies apart over a row of fireballs. Then the same from above">

<sub>One ball of 12 tons. Filmed by the sim's own replay over the open map, without Google. Map data © OpenStreetMap contributors, aerial photos NYS ITS GIS, USDA NAIP and USGS, buildings FEMA, fuel tanks EPA.</sub>

**Bombs fall from any height**, through the same air as everything else: from 3,800 feet that takes 11 seconds, and four in a row end up in the same crater. Every one of them digs it deeper. Drop as many as you like: each one goes off when it gets there, also ninety in nine
seconds. And no two in a row sound alike, because what you hear are 22 real explosions, recorded on film for the movies long ago.

**The news shows up.** Blow up enough, and half a minute later **SKY ONE** is on its way, a helicopter with a camera. It circles the smoke, climbs over towers, and wants nothing to do with your drone. It talks to the controller about what you just did, and the controller has opinions. When nothing happens anymore, it goes home. Hit it, and it glides down into a
field with a trail of smoke. Everybody is fine.

**Weapons are safe until you say so.** Hold **A** for a moment, on the Xbox controller and in the headset, or press **X** on the keyboard, and they are hot. Once more, and nothing goes off while you film. What is falling goes on falling.

Google only has the outside of a building, and its terms do not allow taking that apart. So what breaks is our own building, put up behind Google's picture the moment you
aim at it, from public sources:

- **Outline** from OpenStreetMap, and from FEMA where nobody has drawn the building yet. FEMA's often lie up to 30 feet beside the house, on its shadow, so there the laser points draw a new one, with walls at right angles, also under trees. Garages and houses that are on no list are found the same way. When one map service is down, another one is asked
- **Height, shape of the roof, chimney, and how the yard lies** from laser scans by the U.S. Geological Survey
- **Color of every bit of the roof, solar panels included, lawn and driveway** from aerial photos by New York State and the Department of Agriculture
- **What nobody can see from outside** is what is usual for a building like that: studs, trusses, boards, insulation, drywall, shingles, and a furnished home: sofa, bed, kitchen, bathtub, TV, a
  bookcase with real books. Sofas lose their cushions one by one and show their foam, dressers their drawers, fridges their doors
- **The trees** from the same laser points: where each one stands, how high it is, how wide, which kind. From close by Google's look like melted wax, so around the house real ones grow in their
  place, up to 96 of them, with scanned leaves in the color the tree has in Google's picture. Branches tear off, trunks snap, and a felled maple lies down on the roof. In the United States that
  works in any wood, miles from the next house: how high the ground is under the leaves comes from the USGS
- **Parked cars.** Where the lots are and how their lanes run comes from OpenStreetMap. Google's cars have melted into the asphalt, so when you aim at a lot, cars that are made of parts stand in their stalls instead, each in about the
  color it had, with the lines between them
- **Bridges.** Where they run and which one crosses above which comes from OpenStreetMap. Aim at one, and the sim looks at Google's picture for how high the deck lies, how wide it is and where its piers stand. Then it puts up its
  own, with beams, piers, barriers and lanes in the same colors, some 110 feet at a time. When it goes, everybody on it goes along, and the rest stops at the edge. On an interchange the ramps above and below stay, until it is
  their turn
- **Oil tanks and silos.** Round ones, from the same maps, with a shell of steel plates, rafters, a roof that is only stitched to the rim, and stairs that wind up outside. With EXPLOSIVE off a ball punches a hole, and the oil shoots
  out in a black arc until it stands as low as the hole. A flare in the puddle does the rest
- **What stands along the streets.** Fire hydrants, bus stops, benches, mailboxes, street lamps: where they are comes from OpenStreetMap. Traffic lights and stop signs stand where the sim's own drivers obey them, and show what they
  go by. What nobody has drawn on a map but every American street has is made up by rule: power poles on one side with their wires, lamps, mailboxes, trash cans on Thursdays. All of it breaks. A hydrant leaves a fountain, a pole takes its wires
  down, and without its transformer the block goes dark: the lamps, and the traffic lights, too. Bomb a road, and with some luck you hit the water main
- **The street around it.** Up close Google's houses look like photos that melted. So while you aim at one, the ones next to it get ready, up to 24 of them, and nothing changes yet. When the blow rolls
  through the street, one after the other becomes ours in its dust: sharp walls, roofs and windows, in the color the walls have in Google's picture. The garage is where the aerial photo shows the end of the driveway, the front door looks to the street, and where the ground is lower there
  are steps. On a slope the cellar sits half in the ground, like it does out there. Behind the windows is nothing but darkness, until something hits the house: then all of it is there

<img src="docs/home.avif" width="100%" alt="A furnished living room without walls, and what is left of it after a steel ball">

<sub>What stands in the houses, without most of the walls. Below: the same after 36 tons of steel. The fridge has lost its doors.</sub>

<img src="docs/trees.avif" width="100%" alt="A house beside a few trees in fall colors, and the same after a steel ball went through the oak and the house: the oak is gone, one of its branches lies in front of the door, and the chimney has a pile of bricks under it">

<sub>12 tons of steel went through the oak, then through the house, and took the lower half of the chimney along.</sub>

**Watch it again.** Hold X, or press P, and the sim cuts a film of it: behind the ball until it hits, the hit once more and slowly from the street, then the most ridiculous thing that flew off, and all of it from
above. A toilet bowl counts more than a chair leg, and the page says what it was, how far it went and how fast: *THE MATTRESS: 133 FT AT 48 MPH*. Take another angle, any speed, or just move a stick and fly the camera
yourself. One press on V gives the camera to SKY ONE: the news helicopter with its long lens, a hand that is a bit too slow, and a BREAKING NEWS strip that counts the damage in dollars while it happens. SAVE CLIP makes a video of it: 1080p, 60 pictures a second, with sound, never longer than 30 seconds, because that is what Google allows for clips of its world.

**Fire.** A flare through the window, and the sofa burns. The sofa sets fire to whatever stands next to it, that to the ceiling, and the wind of the weather report pushes. The more of it burns, the less air is left: then it is not flames anymore that
come out of the windows, but black smoke. Every piece that burned is gone, so what it carried comes down. A real house takes half an hour for that, this one a few minutes.

**The air under the drone.** To stay up, a drone pushes down as much air as it weighs, and the smoke is a real fluid, so it feels that. Hover over a smoldering house and the smoke rolls away along the ground. Come low over a crater and the
dust gets up: a breath of it under the MINI 4 PRO, a brown-out under the TANK.

**Hot air and blasts.** A house that burns all over sends the air up at 28 miles an hour. Fly into that, and the drone is lifted like a leaf, shakes, and drops where it ends. Over a burning tank farm even full stick down does not get you down. Stay in the flames for more than a few seconds, and the propellers
melt. And keep your distance when you drop something: a 2,000-pound bomb 80 feet away throws the MINI 4 PRO aside at 19 miles an hour, the TANK at 3, and within 65 feet nothing made of plastic stays in one piece.

**Glass.** A bomb breaks the windows all around, also in buildings that nobody hit: the blow travels at the speed of sound, then it rains shards, floor by floor. $650 each.

**The bill, and dares.** Everything has a price, what it takes to have it back new, and the sum runs along. **DARES** (F4, or in the headset's menu) is for those who need a reason. There are fourteen: bring a house down with a single ball, break every window and leave
the walls standing, flatten one house and do not scratch the ones next to it, make a toilet fly 100 feet, close a highway, take out a whole gas station with one throw, hit five mailboxes, take the power from a street. Three of them only count with EXPLOSIVE off.

What was built before 1935 is of cut stone or old brick inside, too, and what stands around a courtyard keeps its courtyard. A church gets its nave, aisles, transept and bell towers from the laser points, down to the pitch of the spire, and inside there are
columns, beams under the roof and pews. And a few buildings nobody can guess from an outline have a plan of their own: The Egg in Albany breaks as
the bowl of concrete it is, on its stem, with both theaters and some 1,400 seats in it.

The first visit to a square kilometer takes some 20 seconds of loading in the background. Outside the United States it works wherever OpenStreetMap knows the houses, with
usual roofs and Google's trees. Those a ball just flies through.

## The real sky

Whoever flies around there right now flies around here, too. Volunteers' antennas hear where every plane is, how high and how fast, and the sim draws it right there: the right kind of plane, as long as the real one, with its
lights on, its gear down before it lands, and a white trail behind it when it is up in the cold. Press **SKY**, or `/`. A click on a name turns the camera to that plane and keeps it there. They are only there to look at: nothing you
throw ever hits them (SKY ONE is the exception, but that one is ours).

- **Labels like on radar.** Callsign, hundreds of feet, up or down, tens of knots, type: `SWA1234` over `058↓27 B738`. Or the same in plain words, or none
- **Airspace.** What the FAA draws as lines on a chart stands here as glass walls: Class B in blue, Class C in magenta, Class D and E dashed, with a line every 500 feet and a bright seam on the ground. While you wreck something they go away
- **Drone grid.** How high a drone may go without asking anybody, square by square, as the FAA publishes it
- **A controller watches.** Climb into a Class C without asking and you hear about it, in the words of the book (FAA Order JO 7110.65): *possible pilot deviation*. The phone number belongs to nobody. When a real plane comes close, you hear where to look, and when it comes too
  close, you get a traffic alert. The 737 towers of the FAA's list have the name they have on the radio, and their frequency
- **With whose voice?** Your computer's, or yours. On <http://127.0.0.1:8107/voice.html> you read some 120 short lines, that takes some five minutes. It cuts them, takes the noise out, and lets them sound like an AM radio. From then on the controller is you. The recordings stay on your computer.
  For more than that there is [a store of whole sentences](#change-it)
- **Radar.** Press **RADAR**, or `\`: a scope like the ones under a tower. The antenna turns once in 4.8 seconds, and every target moves on when it was just looked at. Five dots behind each show where it was, a line where it will be in a
  minute. 3 to 40 miles, with the FAA's VFR sectional or IFR low altitude chart under it if you like. A click on a target turns the camera to the plane. You are `CBRICK1`
- **Storms.** The scope shows what NOAA's radars see right now, in the six levels a controller knows, dotted where it is moderate, mustard where it is extreme. With the light on **NOW** you get the same weather: where it rains or snows at this moment it rains or snows here, too,
  as hard as the radar says, under the clouds and in the wind of the closest airport's report

**Or a made-up sky.** Pick **SIMULATED** in **SKY**, or run out of questions (see below), and the closest airport with a tower gets traffic of its own, on the runway that faces the real wind. Airliners come from four corners, small ones enter the pattern, others
wait at the hold short line. And somebody works them by the book, FAA Order JO 7110.65: three miles between two on the final, up to eight behind a heavy, two when one takes off in front of the next, on the final before the approach gate and under the glide path. No plane
does anything the controller has not said, and you hear and read every word: *Southwest 38, 6 miles from the runway, turn left heading 220, maintain 2,500 until established on the localizer, cleared ILS runway 19 approach.*

- **Get in the way,** and they are told: *UAS activity, 12 o'clock, less than a mile, quadcopter.* Stay on the final, and they go around: *drone on the final*
- **[Land on the needles](#land-on-the-needles),** and you are one of them. The airport turns around for you, and the one behind you hears *number 2, follow the drone on a 2 mile final*
- **They have windows.** *Did a house just fall down over there?*
- **Too much talk?** **F8**, or ATC RADIO in the headset's menu: you hear everybody, only what is said to you, or nobody. The words stay on the screen

In the last check it worked 153 hours at 64 real airports, from Atlanta to Aspen: 1,854 landings, three of them only after going around, and once two planes passed each other with 889 feet between them instead of 1,000.

Airspace and grid are there for the United States, planes for the whole world. All of it can be late or wrong. It is for fun, never for a real flight. And nobody learns where you fly: the planes are only asked for around a spot rounded to about
seven miles, the FAA for a square of half a degree.

**Where the planes come from.** [adsb.lol](https://adsb.lol) is open data, and answers 500 times a day for free. So the sim asks every 6 seconds, less often when few are left, and lets the planes fly on in between. That lasts for a good hour and a half. If you feed them from an antenna of your own, they give you
a key for more: put it into `data/adsb.key`. **SKY** can switch to [adsb.fi](https://adsb.fi), new every 3 seconds, for personal use only, by [its terms](https://github.com/adsbfi/opendata). And if there is a receiver in your house, write the address of its `aircraft.json` (readsb, tar1090, dump1090)
into `data/planes.url`: then nobody else is asked at all, and you fly with what your own antenna hears.

## Land on the needles

<img src="docs/clouds.jpg" width="100%" alt="Left: a sea of clouds at sunset, seen from above. Right: 150 feet over the ground, the approach lights of a runway come out of the gray">

Press `;`, and you are a few miles from the closest real airport, above a closed layer of clouds, and a controller clears you for the approach. Two magenta diamonds show where the way down is: fly toward them. Then everything turns white.
At 200 feet the clouds end. If you did it right, the lights of the runway are straight ahead. If you see nothing by then, climb away and try again: that is what the voice that says *minimums* is for.

- **A real path.** Three degrees, over the threshold at 50 feet, and to the sides as narrow as a real localizer. Runways and heights come from the FAA, the wind from the weather report, and you get the runway that faces it. **SKY** has all the others.
  Where the FAA has an ILS you are cleared for that, everywhere else for the RNAV approach
- **Headings are magnetic**, like in every cockpit, worked out from NOAA's World Magnetic Model
- **AUTOLAND** flies it for you, in any drone. Touch a stick, and it is yours
- **Clouds one can fly into.** You dip into the crests before the rest swallows you. Look down with the sun behind you: the rings of color around your own shadow are called a glory, and pilots see them all the time
- **How good was it?** Afterwards you get that in dots, the way airlines measure it

## Rush hour

<img src="docs/road.jpg" width="100%" alt="A house lies across all three lanes of an interstate. Behind it the traffic backs up. A message sign says HOUSE ON ROADWAY, EXPECT DELAYS, and a diagram of speed over space and time shows the jam in red">

<sub>I-87 near Albany, where really 105,000 vehicles a day go by. The road and its traffic are as in the sim. The green around it is only for this picture: Google's world may not be printed.</sub>

There is traffic. The roads are the real ones from OpenStreetMap, with their lanes, turn lanes, lights, stop signs and roundabouts, and how many cars there are is what was counted there: the Federal Highway Administration has a number for
almost every road that matters. At 3 AM the interstate is empty. At 5 PM it is not.

Nobody runs on rails. In every car sits somebody who keeps a distance, wants to get on, looks for a better lane, lets somebody in, and gets impatient. So jams come out of nothing and run backward through the traffic, the way they do out there.

- **All of it breaks.** Throw something at a car, and it stops being traffic: 13 pieces, or 38 and a load of boxes when it is a truck, with the speed it had. Doors, wheels and glass fly, sheet metal gets dents. What lies on the road stops everybody behind it. Not everybody makes it. And if your drone
  is in the way of a car, the car wins
- **Somebody comes.** Blow something up, and a patrol car is on its way, then a fire engine and an ambulance, and the worse it gets, the more of them. They take the quickest way through the real streets, lights flashing, sirens howling. Traffic lights turn green for them, everybody
  else pulls over, and they park at the curb and keep their lights on. At night the whole street flickers red and blue. When it has been quiet for a while they go home
- **And everybody else who works out there:** city buses, taxis, mail vans, road service, tow trucks, and in the morning the garbage trucks. Yes, the bags fly, too
- **TRAFFIC**, or the key left of 1, is the page of whoever watches the road: speed over space and time, so one sees the shockwaves; flow, density, and how good that is from A to F, as in the Highway Capacity Manual; how long the queue is; and a message sign. Drop a house on
  the interstate, and it says *HOUSE ON ROADWAY, EXPECT DELAYS*
- By the clock, or always the worst hour of the day. Counts are there for the United States; elsewhere the kind of road has to do. People drive on the left where they do

## New Year's Eve

Press **F3** (in the headset **Y**, then FIREWORKS), and 720 drones rise from the ground in front of you, line up as a screen in the sky, and count down from ten. At zero they write the year, a heart, a drone made of drones, and behind them the fireworks go up for
a minute and a quarter. On December 31 it starts by itself, so that zero is midnight on your clock.

<img src="docs/new-year.avif" width="100%" alt="Night over Albany: hundreds of small lights in the sky count three, two, one, then five golden shells burst at once, the city lights up, and the lights write 2027">

<sub>Filmed over the open map, without Google. Map data © OpenStreetMap contributors, aerial photos NYS ITS GIS, USDA NAIP and USGS, buildings FEMA.</sub>

The shells are as big as real ones: a six-inch shell climbs for four seconds and opens 430 feet wide, a twelve-inch one 740. There are peonies, golden willows that hang in the air for six seconds, rings, hearts, crossettes that burst a second time, and mines out of the ground. You see each one before you hear it, because sound takes its time. Every burst lights the smoke of the last one and the streets below. And yes, you can fly into the swarm. Once.

## Newton's page

Press **NEWTON**, or `'`, and the sim shows its work. In the air: thrust, weight and drag as arrows, to scale and live; what it costs to stay up at every speed, with the speed that keeps you up longest and the one that takes you farthest; how
fast the blade tips are, how hard the rotors blow, the turn radius, the density altitude out of the real weather report, and how long and how hard you fall if the engines quit right now. Sink straight down too fast, and it warns of the
vortex ring, the reason why real drones sink so slowly. Fly the MACH 2, and it says how hot its nose gets.

While you wreck something: how much energy that was, in pounds of TNT; how many g the ball took; how many joints broke; what flew fastest and farthest; and a seismograph that draws how the ground shakes under you, with the magnitude. Small
ones are below zero, that is how the scale works. The formulas are in [`src/newton.js`](src/newton.js) and, for hot air and blasts, in [`src/gusts.js`](src/gusts.js), with where they come from.

## In VR

Put on a headset that hangs on this computer (a Quest over Virtual Desktop or Link, or anything SteamVR knows), open the page in Chrome or Edge, press **VR**, and allow it. The graphics card of the
computer draws both eyes, nothing gets installed on the headset. **X** takes you from one seat to the next:

- **Behind it.** The drone flies an arm's length ahead of you.
- **In it.** Nothing between you and the ground.
- **On the ground.** You stand in the street like a real pilot. What the drone sees is on the screen in your hands. A sign over it says how far away it is, and when you
  look elsewhere, the screen tells you on which side it is.
- **As a giant.** 40 times your size, over the rooftops.

The radar hangs to the left of your seat if you want it (**Y**, SKY), Newton's page to the right (**Y**, VIEW). Landing through the clouds is on the SKY page, too, and nothing in here is better in a headset.

| | Left hand | Right hand |
|---|---|---|
| Stick | Up, down, turn | Move |
| Trigger | Slow motion. On the ground: camera down | Throw, or shutter, where you point. On the ground: camera up |
| Grip, held | Slow and exact. In WRECK: everything back up | Faster than its fastest gear. On the ground, or as a giant: go there |
| Lower button | **X**: next seat | **A**: build. Held: weapons hot, or safe. In a rescue: lamp |
| Upper button | **Y**: menu with drones, places, light, watching it again, all of it | **B**: something else to throw, to build, to fly |
| Click the stick | Land | Sit straight again |
| Both sticks down and in | Engines off, and on again | |

Look at your hands and labels say what the buttons do right now. TAGS ON YOUR HANDS in the menu takes them away. The horizon stays level whatever the drone does, nothing shakes, and in turns it gets dark at the sides (the menu can switch that off).

**SOUND** in the menu has a knob for everything that makes noise: engines, controller, pilots, radio noise, surroundings, crashes, sirens, alerts. Point at one and drag it. **START OVER** is there, too.

**VIEW** in the menu is for your eyes: how far ahead the drone flies and how high you sit, how large the world is (real size down to a model on the table), how strong the 3D is, how much haze there is, how bright, how
colorful and how sharp it all looks, and whether you want the screen in your hands and the labels.

**PLACE** keeps the spot where the drone is with one press, by the name a controller would give it (*4.2 NM NW OF ALB*). And it flies to an address: there is a keyboard to point at.

You throw where your right hand points, at moving cars, too. What it cost is written in front of you, too.

**Where it stands:** flown on a Quest 3 over Virtual Desktop, on an RTX 5090 laptop. Measured with a headset made of nothing that asks for as much (`test/headset.cpp`, 3072 × 3264 for each eye): 90 pictures a
second, also while a meteor comes down on something of ours, and over an interstate with 1,400 cars around (2064 × 2208 for each eye). In a street full of houses one in ten comes late for two or three seconds after a hit. Something heavy on its way makes the picture a little coarser
until it is over.

**NO HEADSET, although it is on?** Start Chrome after the headset is connected. And with Virtual Desktop press **VR** twice (the next time once): its driver does not work inside the sandbox where Chrome keeps such
drivers (seen with Chrome 159 and Virtual Desktop 1.34), so that opens a second window without one, only for Drone Sim, with an empty profile of its own (`pythonw server.py --vr` does the same).
Without the sandbox nothing in that window is held back from the rest of the computer. It shows only this page and Google's tiles; use it for nothing else.

## Controls

<img src="docs/controller.svg" width="100%" alt="What every button of the controller does">

**F2** puts a head-up display in front of you: only a cross, or all of it, with the horizon, speed, height, heading, and a small circle that shows where you are really going.

Laid out like DJI's own: left stick up, down and turn, right stick move, and the triggers tilt the camera. Built and flown with an **Xbox Elite Wireless Controller Series 2**,
over Bluetooth and by cable. Any controller that Chrome knows as a standard gamepad should do. Press a button once, or Chrome does not tell the page about it.
The screen stays on while you fly, even if you touch nothing but the controller.

No controller? The keyboard and mouse do everything, and **K** shows all keys.

<details>
<summary><b>All buttons and keys</b></summary>

<br>

**Flying**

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
| Another drone | Hold Y | 5 |
| Engines off, and on again | Hold both sticks down and in | Delete |
| Heat colors, then the normal camera. On the MAVIC 3 PRO the next lens | D-pad left | 6, 9 |
| Lamp, snow | | 8, 7 |
| Rings on or off | | O |
| Ring here, undo ring, with the rings on | A, D-pad left | G, Backspace |
| Next light: as photographed, morning, evening, night | D-pad right | N |
| Fireworks, and 720 drones that write in the sky | | F3 |
| Earlier, later in the day | | , . |
| Camera settings | Hold right stick in | I |
| Slew: put the drone anywhere, type an altitude | Hold left stick in | Y |
| Land here | Click left stick | L |
| Back to the start | View button | R |
| Start at 3,500 feet | Hold View button | 4 |
| Sky, radar, Newton's page | | / \\ ' |
| The page of whoever watches the road | | The key left of 1 |
| Head-up display: a cross, all of it, off | | F2 |
| ATC radio: everybody, only what is for you, off | | F8 |
| Save the spot where the drone is | | F9 |
| Land on the needles, again from the start | | ; |
| Areas | Menu button, then D-pad and A | Tab |
| Animal rescue | Hold Menu button | 0 |
| Wreck: weapons hot | Hold A | X |
| Close, or cancel coming home | B | Esc |
| MPH, knots or metric | | U |
| Full screen | | F |

**Animal rescue**

| | Xbox | Keyboard |
|---|---|---|
| Shutter: is that the one? | RB or A | Space |
| Heat camera, or the normal one with the lamp | X | 9 |
| Other heat colors | D-pad left | 6 |
| Lamp | D-pad right | 8 |
| Faster, and back | LB | 3, 2 |
| The list, and the end of the search | B | 0 |

**Wreck**

| | Xbox | Keyboard, mouse |
|---|---|---|
| Up, down, turn | Left stick | E, Q, and the arrows |
| Move | Right stick | W A S D |
| Camera down, up | LT, RT | Arrows, or drag with the right button; the mouse is the cross |
| Camera level, straight down | Click right stick | C |
| Zoom | D-pad up, down | + − |
| Throw it at the cross, or cut the ball on the cable loose | RB | Click, space |
| Slow motion | Hold LB | T |
| What to throw | D-pad left, right | M |
| All weapons, as a list | | Shift + M |
| Build something: once to see it, again to put it there | A | B, or click |
| What to build, while it is see-through | D-pad left, right | Wheel, [ ] |
| Everything explodes, or only bombs | | F6 |
| Everything back up | X | Backspace |
| Start over: no ruins, no craters | | F10 |
| Weapons hot, or safe | Hold A | X |
| Watch it again | Hold X | P |
| Faster | Click left stick | 3, 2 |
| View: camera, behind, pilot | Y | V |
| Another drone | Hold Y | 5 |
| Camera settings, slew | Hold right stick in, hold left stick in | I, Y |
| Out, or never mind | B | Esc |
| Sound, how loud is what, clear everything | | J, F7, Z |
| Dares | | F4 |

**While you watch it again**

| | Xbox | Keyboard, mouse |
|---|---|---|
| Pause, and on | A | Space |
| Fly the camera yourself | Sticks and triggers | W A S D, E, Q, arrows, or drag |
| Another angle | Y | V |
| Slower, faster | D-pad down, up | Wheel, T |
| The throw before, the next one | D-pad left, right | [ ] |
| From the beginning | X | Backspace |
| Save it as a video | RB | Enter |
| Close | B | P, Esc |

Whoever likes it more like in a game (left stick moves, right stick looks, RT throws) finds the switch in CONTROLS.

CINE and NORMAL stop for obstacles, SPORT does not, like the real one.

</details>

<details>
<summary><b>Make your own areas</b></summary>

<br>

1. AREAS, type an address, a place, `lat, lon` or paste a Google Maps link, GO.
2. SAVE THIS AREA. From then on every change is kept. Found something on the way? SAVE THE SPOT WHERE THE DRONE IS makes a place of its own out of it, without touching this one.
3. RING HERE puts a ring where the drone is. Two or more rings are a race against your best time.
4. START HERE makes this spot and this view the start.
5. ADD 3D MODEL puts a `.glb` file on the ground. It is solid, so you can hit it.
6. LIGHT sets the time of day, for every area by itself.

They are kept in `data/areas.json`. Google has real 3D (buildings, trees, bridges) for cities and many suburbs. In the country it has the shape of the land with a photo on it.

</details>

<details>
<summary><b>With a DJI RC 2</b></summary>

<br>

There is a driver for the RC 2 in here, but **it has never been tried on a real one**, only against a recording of one (`test/rc2_recording.log`). It talks over USB, and Windows
has no driver for that part of the controller. Once, with the RC 2 plugged in and switched on:

1. Device Manager, the RC 2's **BULK Interface** (hardware ID starts with `USB\VID_2CA3`), Update driver, Browse my computer, Let me pick.
2. *Universal Serial Bus devices*, **WinUsb Device**. It is part of Windows, nothing is downloaded.
3. Chrome also needs a `DeviceInterfaceGUIDs` value in that device's registry key (`Device Parameters`). WinUsb Device does not write one.

Then AREAS, CONNECT. To undo it: Uninstall device in Device Manager. Only the stick question is ever sent. The six sticks and dials come back, the buttons do not.

</details>

## How it works

No game engine. A page in [three.js](https://threejs.org), a small Python server that keeps the key and the public data, and own code for the rest.

- **The world.** Google's tiles are streamed, unpacked in the background, and drawn with one call. Finer tiles fade in over coarser ones, and nothing goes before what
  replaces it is complete. A thousand made-up flights in the tests look for a gap.
- **The light.** Google's pictures have the sun of the day they were taken baked in. The sim looks at a place from straight above, works out from the shadows where that sun stood,
  takes its light out, and puts in the light of the time you choose, with sky, haze and real shadows. Nothing it reads off those pictures is ever written down: close the page, and it is forgotten.
- **The physics.** Up to 32,000 blocks on the graphics card, in WebGPU, beside the picture. Joints give a little and then tear, glass shatters, wood splinters. It follows
  [Augmented Vertex Block Descent](https://graphics.cs.utah.edu/research/projects/avbd/). Two balls of 36 tons that meet head-on stop each other, and nothing of what they brought gets lost. A blast is pressure on every
  square meter, so a sheet of drywall is gone long before a pillar moves, and then the air slows it down again, while a brick hardly notices. Three things are not real: the drone hits like something thousands of times
  heavier, it carries balls of any weight, and the buildings are weaker than real ones, or they would not fall.
- **The wires.** A guy wire is a spring that only pulls. Each is as strong as a real one for a mast of that height, tightened to a tenth of what it holds or less, and three quarters of a percent longer when it snaps. The mast itself only stands on its foot. Nothing in there says how it falls.
- **The clouds.** For every pixel the graphics card walks along the line of sight through hills of cloud, with long steps outside of them and short ones inside, and asks at each how much sun still gets there. Half a millisecond per picture.
  What lies under them is not drawn at all
- **The dust and fire.** Air in a box of a million cells. It flows, swirls and rises where it is hot, and the sun shines into it. Embers, burning pieces and the
  wave of the blast come on top, and what burnt leaves a mark on the ground.
- **Watching it again.** Every step of the physics is written on a tape, only what moved, some 100 megabytes for a whole house. A replay runs that tape through the same code that drew it live, so dust, fire, holes and
  noise come out of it again, while the physics itself waits. The cameras feel their way through Google's world for spots on the street that nothing hides. A clip is drawn picture by picture, however long each takes, and
  packed by the browser's own video encoder.
- **The pace.** The physics and the planning of the houses have their own threads. What you see is a blink behind what is worked out, so it moves evenly even when one step of it
  takes longer.
- **Two eyes.** In VR both are drawn first, with the head exactly where it is, and only then the world moves on. And the page waits for the graphics card itself. Otherwise Chrome does,
  by asking over and over, and NVIDIA's driver takes a nap of up to 15 milliseconds at every question. That cost half of all pictures.
- **The houses.** Framed like real ones, wall by wall. The roof is found in the laser points: ridges, slopes, dormers, chimneys.
- **The trees.** Grown, not modeled: a branch goes where there is light no other branch has taken yet, and is as thick as what it carries needs (after A. Runions, B. Lane and P. Prusinkiewicz,
  *Modeling Trees with a Space Colonization Algorithm*, 2007). To the physics each one is a trunk in pieces that can snap, with a dozen parts of the crown on branches of their own, and every leaf follows its part.
  Google's tree is cut out down to the ground, and the lawn goes on under ours in the colors around it.
- **The animals.** Grown from a few round shapes, with 18 layers of fur, bones that move, and eyes that shine in the lamp.

On the laptop it was built on (RTX 5090, 3840 × 2160 at 240 Hz) it draws 120 to 240 pictures a second while you fly, evenly spaced, and 55 or more while something breaks. In the
last check hardly any picture took longer than 30 milliseconds, not even with a meteor in three houses, 80 trees around them and 21,000 pieces on the move. The longest took 56, as the skyscraper came down. With the card held at a third of its power (55 watts)
it still drew 50 and more, and only a whole house or a skyscraper came down slower than in real life. Other computers have not been measured yet. Slower ones get coarser tiles and
smaller shadow maps.

<a name="change-it"></a>
<details>
<summary><b>Change it</b></summary>

<br>

| | |
|---|---|
| Build | `npm run build` (`node build.js --dev` keeps it readable) |
| Test | `npm test` and `python -m unittest discover -s test -p "test_*.py"`. The physics needs a graphics card: `python test/smash_in_chrome.py`, with Playwright |
| Does anything stutter? | `python test/whole_in_chrome.py` flies every drone, builds and breaks everything in a real browser, and reports every picture that stands still. One opened page at Google per run |
| VR without a headset | `python test/vr_in_chrome.py`, on Windows, with Microsoft's C++ compiler. It builds a headset that is not there, puts it on, and tries everything |
| Without starting a browser | `python server.py`, then open <http://127.0.0.1:8107/> |
| Your own sounds | The explosions are real ones (`python tools/film_booms.py <folder>` cuts them out of the archive's files). Nothing else is a recording: a beam rings like a bar of its length, a shard like a thin plate, and the plane with the bombs is heard where it was a moment ago, once straight and once off the ground. `python tools/noises.py` works all of it out and puts it into `web/noises`. If you have better ones, put them into `web/sounds`, and they are played instead: `blast.mp3`, `blast-1.mp3` to `blast-22.mp3` (the first eleven for large ones), `collapse.mp3`, `beam.mp3`, `debris.mp3`, `window.mp3`, `fire.mp3`, `meteor.mp3`, `splash.mp3`, `flyby.mp3` (right overhead after 5.7 seconds), and for the animals `bella.mp3`, `ollie.mp3`, `maple.mp3`, `pepper.mp3`, `duke.mp3` |
| A store of sentences | For a controller who never sounds like cut together: some hundred whole sentences of one voice, read by somebody or by a speech service you may use for that. `python tools/voice_times.py times.json text.txt=voice.wav` finds every word in them, `node tools/voice_store.mjs times.json` makes the store. New sentences are put together from the longest pieces that are there, cut where one takes a breath. `--stories` adds what is said when something happens. The pilots of a made-up sky get theirs the same way, each in a folder of its own: `--out data/voice_bank/pilot-1`, and so on. Everyone flies the callsigns they can say. All of it stays in `data`. Only use a voice that is yours, or whose owner said yes |
| Your own furniture | `node tools/goods.mjs sofa.glb sofa` cuts a model along the boxes the physics knows it by (`THINGS` in `src/house.js`) and puts it into `web/goods` |
| Another port, data folder or key file | `DRONE_SIM_PORT`, `DRONE_SIM_DATA`, `DRONE_SIM_KEY`. Or one line in `data/key.path` that says where your key lies |

| In `src` | |
|---|---|
| Flying | `drone.js` flight model, `fleet.js` the eight drones, `frames.js` and `scans.js` what they look like, `touch.js` ground, sensors and bumps, `input.js` sticks and keys, `rc2.js` DJI controller, `awake.js` keeps the screen on, `body.js` the drone and its parts, `design.js` finds the parts of your own |
| World | `world.js` Google's tiles, `around.js` which ones are needed, `swaps.js` how they change, `onedraw.js` draws them in one go, `pace.js` an even pace |
| VR | `vr.js` both eyes and both hands, `seat.js` where one sits, `cabin.js` screen, menu and labels, `board.js` what is written on, `wishes.js` how one likes to see it, `slices.js` work on the side, only when there is time for it, `readback.js` numbers from the graphics card without waiting for it |
| Light | `air.js` sun and sky, `clock.js` which sun when, `sunfit.js` reads the sun off the pictures, `light.js` shadows, `finish.js` the last steps of a picture, `snow.js` |
| Heat | `heat.js` temperatures and palettes |
| The sky | `storms.py` gets NOAA's radar pictures, `storms.js` knows what their colors mean, `skies.js` holds it together, `traffic.js` where the planes are between two reports, `planes.js` draws them, `skyhigh.js` what happens when one is hit, `skyfall.js` and `downed.js` how its parts fall, `chutes.js` the parachutes, `rocket.js` how a missile flies, `puffs.js` the smoke behind it, `beams.js` laser and light trail, `twister.js` the tornado, `sparing.js` leaves out of the picture what has nothing in it, `tags.js` and `letters.js` what is written next to them, `sky.js` whose air it is and who complains, `walls.js` the glass, `radio.js` the voice, `voice.js` and `phrases.js` yours, `bank.js` new sentences out of old ones, `glass.js` the head-up display, `skylist.js` the window. `made.js` makes a sky up, `tracon.js` is the controller who works it, `wings.js` how the planes fly, `roster.js` who they are, `clearances.js` what is said, `news.js` flies the helicopter of the news. The server asks for all of it in `sky.py`. `tools/planes.mjs` makes the planes |
| Traffic | `roads.py` asks for the maps and counts, `roads.js` makes lanes and lights of them, `drivers.js` who drives and how, `calls.js` who comes when something blows up, `ways.js` how they get there, `sirens.js` what one hears of it, `commute.js` and `roads-worker.js` their thread, `cars.js` draws them, `roadway.js` holds it together, `operator.js` the page of whoever watches, `lots.js` who is parked where, `crash.js` where a car becomes a heap of parts |
| Rescue | `rescue.js` the rules, `search.js` the game, `animals.js` the animals |
| Wreck | `plans.js` what can be built, `real.js` how a real building is built, `church.js` a church, `spans.js` a bridge, `tanks.js` oil tanks and silos, `landmarks.js` those with a plan of their own, `kit.js` what it is all built with, `glue.js` where it holds together, `smash.wgsl.js` the physics, `smash.js` feeds it, `settle.js` lets a building find its rest, `desk.js` who waits for which answer, `wreck.js` what one sees of it, `blocks.js`, `goods.js` furniture and cars, `pits.js` craters, `skins.js`, `smoke.js`, `wash.js` what the propellers do to the air, `fire.js`, `dust.js`, `ears.js` what one hears, `wreck-worker.js` and `cook-worker.js` the threads beside the picture, `steady.js` even movement |
| Fire, bill, dares | `blaze.js` how fire goes from piece to piece, `bill.js` what everything costs, `dares.js` |
| Watching it again | `tape.js` what happened, `shots.js` the director: which camera when, and how fast, `stars.js` finds the most ridiculous thing that flew, `replay.js` shows it, `newscast.js` puts it on the news, `clip.js` and `mp4.js` make a video of it |
| Real buildings | `town.js` what stands around, `scan.js` and `scan-worker.js` read laser scans and photos, `footprint.js` draws outlines from the laser points, `roof.js` finds the roof, `real.js` plans the building, `house.js` frames it, `yard.js` the ground around it, `gap.js` the holes in Google's picture |
| The street | `street.js` the houses around the one that breaks, `front.js` what one sees of them from outside, `hues.js` the color of their walls, `doors.js` driveways, garages, front doors and steps |
| Along the street | `curb.py` what stands where, `curb.js` holds it together, `props.js` what each thing is made of, `posts.js` signs and traffic lights, `stands.js` draws them, `glow.js` the light of lamps and headlights, `gush.js` and `spray.js` water and sparks. `tools/street.mjs` makes the models |
| The map without Google | Straight there: <http://127.0.0.1:8107/?open>. `openmap.py` gets public photos and heights, `sealevel.py` knows how high the sea is, `open.js` and `open-worker.js` make a map of them, `plot.js` the ground, `shells.js` and `facade.js` the buildings, `light.js` who is at home, `lane.js` keeps slow map services from holding up everything else |
| New Year's Eve | `fireworks.js`: where every star of every shell is at any moment, in one formula, the swarm and what it writes, and the order of the show |
| Gas stations | `fuel.py` asks the EPA and finds the roof over the pumps, `fuel.js` builds it |
| Towers | `towers.py` asks the FAA, `aerials.js` puts them where they belong, `masts.js` what they are built of, their wires and lights, `lattice.js` draws them |
| Trees | `canopy.js` finds them in the laser scan, `grove.js` plants them and clears Google's away, `grow.js` grows them. `tools/leaves.py` makes the picture of the leaves |

Top speeds of the MINI 4 PRO and the MAVIC 3 PRO are DJI's, and so are tilt, camera range and sensor ranges of the MINI 4 PRO. How hard they accelerate and turn is set by feel, DJI does not publish it.

</details>

## Whose work is in here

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

## License

[MIT](LICENSE) for everything of ours. The MAVIC 3 PRO in `web/drones`, the planes in `web/planes` and [some of the things](web/curb/CREDITS.txt) along the streets stay under CC BY 4.0, and the logo of Google Maps is Google's. Google's world is not ours and not in here: you see it through your own key, under
[Google's terms](https://cloud.google.com/maps-platform/terms). Clip at the top: for promotional purposes only, map data as credited in the picture.

Not affiliated with DJI, Google, Meta, Microsoft, the FAA or any airline. Mini 4 Pro, Mavic 3 Pro and RC 2 are DJI's, Quest is Meta's, Xbox is Microsoft's. And please do not fly a real drone like this.
