// What controllers and pilots say to each other when the traffic is made up: a controller in the words of FAA Order JO 7110.65 (the paragraph stands next to each), a pilot the way pilots read it back. Every one takes c, how the plane is called, and what
// is needed for the rest. Knows nothing of the screen.
import { runway } from './approach.js';

const feet = (n) => Math.round(n).toLocaleString('en-US'), miles = (n) => `${n} ${n === 1 ? 'MILE' : 'MILES'}`, way = (l) => ({ L: 'LEFT', R: 'RIGHT' })[l];
/** ALBANY TOWER, or only TOWER where nobody has a voice for that name or the list has none. */
const on = (name, what) => (name ? `{${name} ${what}|${what}}` : what);
const kind = (a) => (a.ils ? 'ILS' : 'RNAV'), wind = (w) => (!w ? '' : w.calm ? 'WIND CALM, ' : `WIND ${w.from} AT ${w.at}${w.gust ? ` GUSTS ${w.gust}` : ''}, `);

/** The controller. a: { name, tower: how both are called, runway: '19', freq }, x: what this one is about. */
export const ATC = {
  // 5-6-2, 4-5-7, 2-7-2
  hello: (c, a, x) => `${c}, ${on(a.name, 'APPROACH')}, FLY HEADING ${x.heading}, VECTOR ${x.visual ? 'FOR VISUAL APPROACH' : `TO ${kind(a)}`} RUNWAY ${runway(a.runway)}${x.visual ? '' : ' FINAL APPROACH COURSE'}. DESCEND AND MAINTAIN ${feet(x.high)}, ALTIMETER ${a.altimeter}.`,
  lower: (c, a, x) => `${c}, DESCEND AND MAINTAIN ${feet(x.high)}.`,
  higher: (c, a, x) => `${c}, CLIMB AND MAINTAIN ${feet(x.high)}.`,
  turn: (c, a, x) => `${c}, TURN ${way(x.by)} HEADING ${x.heading}${x.high ? `, DESCEND AND MAINTAIN ${feet(x.high)}` : ''}.`,
  slow: (c, a, x) => `${c}, REDUCE SPEED TO ${x.speed}.`, // 5-7-2
  clear: (c, a, x) => `${c}, ${miles(x.miles)} FROM THE AIRPORT, TURN ${way(x.by)} HEADING ${x.heading}, MAINTAIN ${feet(x.high)} UNTIL ESTABLISHED ON THE ${a.ils ? 'LOCALIZER' : 'FINAL APPROACH COURSE'}, CLEARED ${kind(a)} RUNWAY ${runway(a.runway)} APPROACH${x.speed ? `. MAINTAIN ${x.speed} UNTIL FIVE MILE FINAL` : ''}.`, // 5-7-1: with the clearance every speed from before is over, unless it is said again. 5-9-4: from a fix on the final, and where none is known, from the airport
  look: (c, a, x) => `${c}, THE AIRPORT IS AT ${x.clock} O'CLOCK, ${miles(x.miles)}. REPORT IT IN SIGHT.`, // 7-4-3
  visual: (c, a) => `${c}, CLEARED VISUAL APPROACH RUNWAY ${runway(a.runway)}.`,
  follow: (c, a, x) => `${c}, FOLLOW THE ${x.type}, ${miles(x.miles)} AHEAD, CLEARED VISUAL APPROACH RUNWAY ${runway(a.runway)}${x.wake ? '. CAUTION WAKE TURBULENCE' : ''}.`, // 7-4-3, 2-1-20
  tower: (c, a) => `${c}, CONTACT ${on(a.tower, 'TOWER')}, ${a.freq.tower}.`, // 2-1-17
  // the tower: 3-10-5, 3-8-1, 3-9-4, 3-9-10, 3-10-9
  land: (c, a, x) => `${c}, ${on(a.tower, 'TOWER')}, ${x.after ? `NUMBER ${x.number}, FOLLOW THE ${x.after} ON A ${x.miles} MILE FINAL, ` : ''}RUNWAY ${runway(a.runway)}, ${wind(x.wind)}CLEARED TO LAND.`,
  option: (c, a, x) => `${c}, ${x.after ? `NUMBER ${x.number}, FOLLOW THE ${x.after} ON A ${x.miles} MILE FINAL, ${x.wake ? 'CAUTION WAKE TURBULENCE, ' : ''}` : ''}RUNWAY ${runway(a.runway)}, CLEARED FOR THE OPTION.`,
  number: (c, a, x) => `${c}, ${x.after ? `NUMBER ${x.number}, FOLLOW THE ${x.after} ON A ${x.miles} MILE FINAL, ${x.wake ? 'CAUTION WAKE TURBULENCE, ' : ''}` : ''}RUNWAY ${runway(a.runway)}, CLEARED TO LAND.`,
  enter: (c, a, x) => `${c}, ${on(a.tower, 'TOWER')}, ENTER ${way(x.by)} DOWNWIND RUNWAY ${runway(a.runway)}, ALTIMETER ${a.altimeter}.`, // 3-10-1
  closed: (c, a, x) => `${c}, ${way(x.by)} CLOSED TRAFFIC APPROVED, RUNWAY ${runway(a.leave)}, CLEARED FOR TAKEOFF.`, // 3-10-11
  free: (c) => `${c}, FREQUENCY CHANGE APPROVED.`,
  stop: (c, a, x) => `${c}, MAINTAIN ${feet(x.high)}.`,
  extend: (c) => `${c}, EXTEND DOWNWIND, I'LL CALL YOUR BASE.`,
  base: (c) => `${c}, TURN BASE.`,
  wait: (c, a, x) => `${c}, RUNWAY ${runway(a.leave)}, LINE UP AND WAIT${x.traffic ? `. TRAFFIC, ${x.traffic} MILE FINAL` : ''}.`,
  go: (c, a, x) => `${c}, FLY RUNWAY HEADING, ${wind(x.wind)}RUNWAY ${runway(a.leave)}, CLEARED FOR TAKEOFF.`,
  hold: (c, a, x) => `${c}, HOLD SHORT OF RUNWAY ${runway(a.leave)}${x.traffic ? `. TRAFFIC, ${x.traffic} MILE FINAL` : ''}.`,
  wake: (c) => `${c}, HOLD FOR WAKE TURBULENCE.`,
  exit: (c, a, x) => `${c}, TURN ${way(x.by)} NEXT TAXIWAY, CONTACT GROUND${a.freq.ground ? `, ${/^121\.\d$/.test(a.freq.ground) ? `POINT ${a.freq.ground.slice(4)}` : a.freq.ground}` : ''}.`,
  around: (c, a, x) => `${c}, GO AROUND${x.drone ? `, DRONE ON THE ${x.drone}` : ''}. ${x.loop ? `ENTER ${way(x.loop)} DOWNWIND RUNWAY ${runway(a.runway)}.` : `${x.heading ? `TURN ${way(x.by)} HEADING ${x.heading}` : 'FLY RUNWAY HEADING'}, CLIMB AND MAINTAIN ${feet(x.high)}.`}`, // 3-8-1, a small one goes back into the pattern (3-10-1), and away from whoever has just taken off: 5-8-5
  uas: (c, a, x) => `${c}, UAS ACTIVITY, ${x.clock} O'CLOCK, ${x.miles < 1 ? 'LESS THAN A MILE' : miles(x.miles)}, QUAD COPTER, ${feet(x.high)}.`, // 2-1-22: that is you
  // departure control: 5-3-7, 5-8-2
  departure: (c) => `${c}, CONTACT DEPARTURE.`,
  met: (c, a, x) => `${c}, ${on(a.name, 'DEPARTURE')}, RADAR CONTACT.${x.high ? ` CLIMB AND MAINTAIN ${feet(x.high)}.` : ''}`,
  center: (c, a) => `${c}, CONTACT ${on(a.center, 'CENTER')}${a.freq.center ? `, ${a.freq.center}` : ''}.`,
  back: (c, a, x) => `${c}, TURN ${way(x.by)} HEADING ${x.heading}, VECTOR TO FINAL APPROACH COURSE.`,
};

// how one says goodbye: every voice has a way of its own
const BYE = '{SEE YA|SO LONG|HAVE A GOOD ONE|TAKE CARE|GOOD DAY}';
/** The pilot. pick(list): one of them, and the same one for what is said and what is written. With a voice that somebody made for it: the one it can say in one breath. Behind a comma everybody takes one, so that is where they are put together. */
export const PILOT = {
  hello: (c, a, x, pick) => pick([`${on(a.name, 'APPROACH')}, ${c}, ${feet(x.now)}, INFORMATION ${a.letter}.`, `${on(a.name, 'APPROACH')}, ${c} WITH YOU, ${feet(x.now)}, INFORMATION ${a.letter}.`]),
  helloBack: (c, a, x) => `HEADING ${x.heading}, DOWN TO ${feet(x.high)}, ${c}.`,
  lower: (c, a, x, pick) => pick([`DOWN TO ${feet(x.high)}, ${c}.`, `${feet(x.high)}, ${c}.`, `LEAVING ${feet(x.now)} FOR ${feet(x.high)}, ${c}.`]),
  higher: (c, a, x, pick) => pick([`UP TO ${feet(x.high)}, ${c}.`, `CLIMB TO ${feet(x.high)}, ${c}.`]),
  turn: (c, a, x) => `${way(x.by)} HEADING ${x.heading}${x.high ? `, DOWN TO ${feet(x.high)}` : ''}, ${c}.`,
  slow: (c, a, x) => `SLOWING TO ${x.speed}, ${c}.`,
  clear: (c, a, x, pick) => pick([`HEADING ${x.heading}, ${feet(x.high)} UNTIL ESTABLISHED, CLEARED ${kind(a)} RUNWAY ${runway(a.runway)}, ${c}.`, `${way(x.by)} HEADING ${x.heading}, ${feet(x.high)} UNTIL ESTABLISHED, CLEARED ${kind(a)}, RUNWAY ${runway(a.runway)}, ${c}.`]),
  look: (c, a, x, pick) => pick([`FIELD IN SIGHT, ${c}.`, `WE HAVE THE FIELD, ${c}.`, `${c}, AIRPORT IN SIGHT.`]),
  visual: (c, a, x, pick) => pick([`CLEARED VISUAL RUNWAY ${runway(a.runway)}, ${c}.`, `CLEARED VISUAL, RUNWAY ${runway(a.runway)}, ${c}.`]),
  follow: (c, a, x, pick) => pick([`TRAFFIC IN SIGHT, CLEARED VISUAL RUNWAY ${runway(a.runway)}, ${c}.`, `TRAFFIC IN SIGHT, CLEARED VISUAL, RUNWAY ${runway(a.runway)}, ${c}.`]),
  tower: (c, a, x, pick) => pick([`OVER TO TOWER, ${c}.`, `TOWER, ${c}, ${x.night ? 'GOOD NIGHT' : 'GOOD DAY'}.`, `GOING TO TOWER, ${c}, ${BYE}.`, `OVER TO TOWER, ${c}, ${BYE}.`]),
  landHello: (c, a, x, pick) => (x.visual ? pick([`${on(a.tower, 'TOWER')}, ${c}, VISUAL RUNWAY ${runway(a.runway)}.`, `${on(a.tower, 'TOWER')}, ${c}, VISUAL, RUNWAY ${runway(a.runway)}.`]) : `${on(a.tower, 'TOWER')}, ${c}, RUNWAY ${runway(a.runway)}.`),
  land: (c, a, x, pick) => pick([`CLEARED TO LAND RUNWAY ${runway(a.runway)}, ${c}.`, `RUNWAY ${runway(a.runway)}, CLEARED TO LAND, ${c}.`]),
  option: (c, a, x, pick) => pick([`CLEARED FOR THE OPTION RUNWAY ${runway(a.runway)}, ${c}.`, `RUNWAY ${runway(a.runway)}, CLEARED FOR THE OPTION, ${c}.`]),
  number: (c, a, x, pick) => pick([`CLEARED TO LAND RUNWAY ${runway(a.runway)}, ${c}.`, `RUNWAY ${runway(a.runway)}, CLEARED TO LAND, ${c}.`]),
  enterHello: (c, a, x) => `${on(a.tower, 'TOWER')}, ${c}, ${miles(x.miles)} ${x.from}, INBOUND, INFORMATION ${a.letter}.`,
  enter: (c, a, x, pick) => pick([`${way(x.by)} DOWNWIND RUNWAY ${runway(a.runway)}, ${c}.`, `${way(x.by)} DOWNWIND, RUNWAY ${runway(a.runway)}, ${c}.`]),
  closed: (c, a, x, pick) => pick([`${way(x.by)} CLOSED TRAFFIC, CLEARED FOR TAKEOFF RUNWAY ${runway(a.leave)}, ${c}.`, `${way(x.by)} CLOSED TRAFFIC, RUNWAY ${runway(a.leave)}, CLEARED FOR TAKEOFF, ${c}.`]),
  readyClosed: (c, a, x, pick) => pick([`${on(a.tower, 'TOWER')}, ${c}, READY RUNWAY ${runway(a.leave)}, STAYING IN THE PATTERN.`, `${on(a.tower, 'TOWER')}, ${c}, RUNWAY ${runway(a.leave)}, READY, STAYING IN THE PATTERN.`]),
  free: (c, a, x, pick) => pick([`GOOD DAY, ${c}.`, `THANKS, ${c}.`]),
  stop: (c, a, x) => `STOPPING AT ${feet(x.high)}, ${c}.`,
  extend: (c) => `EXTENDING, ${c}.`,
  base: (c) => `TURNING BASE, ${c}.`,
  ready: (c, a, x, pick) => pick([`${on(a.tower, 'TOWER')}, ${c}, READY RUNWAY ${runway(a.leave)}.`, `${on(a.tower, 'TOWER')}, ${c}, RUNWAY ${runway(a.leave)}, READY.`]),
  wait: (c, a, x, pick) => pick([`LINE UP AND WAIT RUNWAY ${runway(a.leave)}, ${c}.`, `RUNWAY ${runway(a.leave)}, LINE UP AND WAIT, ${c}.`]),
  go: (c, a, x, pick) => pick([`RUNWAY HEADING, CLEARED FOR TAKEOFF RUNWAY ${runway(a.leave)}, ${c}.`, `RUNWAY HEADING, RUNWAY ${runway(a.leave)}, CLEARED FOR TAKEOFF, ${c}.`]),
  hold: (c, a, x, pick) => pick([`HOLD SHORT RUNWAY ${runway(a.leave)}, ${c}.`, `HOLD SHORT, RUNWAY ${runway(a.leave)}, ${c}.`]),
  wake: (c) => `HOLDING, ${c}.`,
  exit: (c, a, x, pick) => pick([`${way(x.by)} TURN, GOING TO GROUND, ${c}.`, `OVER TO GROUND, ${c}.`, `${way(x.by)} TURN, OVER TO GROUND, ${c}.`, `${way(x.by)} TURN, OVER TO GROUND, ${c}, ${BYE}.`]),
  around: (c) => `GOING AROUND, ${c}.`,
  uas: (c, a, x, pick) => pick([`LOOKING, ${c}.`, `WE HAVE IT IN SIGHT, ${c}.`, `UH, ROGER, ${c}.`]),
  departure: (c, a, x, pick) => pick([`OVER TO DEPARTURE, ${c}.`, `DEPARTURE, ${c}, ${BYE}.`, `OVER TO DEPARTURE, ${c}, ${BYE}.`]),
  metHello: (c, a, x, pick) => pick([`${on(a.name, 'DEPARTURE')}, ${c}, ${feet(x.now)} CLIMBING ${feet(x.to)}.`, `${on(a.name, 'DEPARTURE')}, ${c}, ${feet(x.now)}, CLIMBING ${feet(x.to)}.`, `${on(a.name, 'DEPARTURE')}, ${c} WITH YOU, ${feet(x.now)}, CLIMBING ${feet(x.to)}.`]),
  met: (c, a, x, pick) => (x.high ? `UP TO ${feet(x.high)}, ${c}.` : `ROGER, ${c}.`),
  center: (c, a, x, pick) => pick([`OVER TO CENTER, ${c}. ${x.night ? 'GOOD NIGHT' : 'GOOD DAY'}.`, `GOING TO CENTER, ${c}, ${BYE}.`, `OVER TO CENTER, ${c}, ${x.night ? 'GOOD NIGHT' : BYE}.`]),
  back: (c, a, x) => `${way(x.by)} HEADING ${x.heading}, ${c}.`,
  pattern: (c, a, x, pick) => pick([`${on(a.tower, 'TOWER')}, ${c}, ${way(x.by)} DOWNWIND RUNWAY ${runway(a.runway)}, TOUCH AND GO.`, `${on(a.tower, 'TOWER')}, ${c}, ${way(x.by)} DOWNWIND, RUNWAY ${runway(a.runway)}, TOUCH AND GO.`]),
};

/** The helicopter of the news (news.js) and the controller: [the crew, the controller]. */
export const NEWS = {
  hello: [['APPROACH, SKY ONE, WITH YOU AT NINER HUNDRED FEET, LOOKING FOR THE SMOKE.', "SKY ONE, RADAR CONTACT. YOU CAN'T MISS IT."], ["APPROACH, SKY ONE, WE'D LIKE TO GET A LITTLE CLOSER TO THAT FIRE.", 'SKY ONE, APPROVED. STAY OUT OF THE FIRE.'], ['APPROACH, SKY ONE, WHO IS BLOWING UP THE TOWN?', "SKY ONE, THAT'S COLDBRICKS ONE. DON'T ENCOURAGE IT."]],
  over: [["SKY ONE, WE'RE OVER THE SCENE.", 'SKY ONE, MAINTAIN VISUAL SEPARATION FROM EVERYTHING.'], ['SKY ONE, ARE YOU SEEING THIS?', 'SKY ONE, UNFORTUNATELY.']],
  another: [['SKY ONE, THERE GOES ANOTHER ONE.', 'SKY ONE, I SAW IT LEAVE MY MAP.'], ['SKY ONE, WE ARE LIVE. COULD YOU ASK THE DRONE TO DO THAT AGAIN?', "SKY ONE, IT DOESN'T NEED TO BE ASKED."], ['SKY ONE, OUR WINDOWS ARE RATTLING UP HERE.', 'SKY ONE, MINE ARE, TOO.'], ["SKY ONE, THAT'S GOING TO LEAD THE NEWS TONIGHT.", 'SKY ONE, SPELL IT RIGHT. COLDBRICKS.'], ['SKY ONE, WE HAVE A PIECE OF ROOF AT OUR ALTITUDE.', 'SKY ONE, TRAFFIC, ONE ROOF, NO FACTOR.'], ['SKY ONE, THE SMOKE IS COMING OUR WAY.', 'SKY ONE, THEN GO THE OTHER WAY.']],
  cars: [['SKY ONE, THE WHOLE PARKING LOT JUST WENT UP.', 'SKY ONE, PARKING IS NOW FREE.']],
  bridge: [['SKY ONE, THE BRIDGE IS OUT.', 'SKY ONE, THE D-O-T IS GOING TO LOVE THAT.']],
  road: [['SKY ONE, TRAFFIC IS STOPPED IN BOTH DIRECTIONS.', 'SKY ONE, SO IS THE ROAD.']],
  church: [['SKY ONE, THAT CHURCH DID NOT DESERVE THAT.', 'SKY ONE, NONE OF THEM DID.']],
  close: [["SKY ONE, WE'LL BACK UP A LITTLE.", 'SKY ONE, GOOD IDEA.'], ['SKY ONE, THAT DRONE IS RIGHT NEXT TO US.', 'COLDBRICKS ONE, TRAFFIC, A HELICOPTER WITH A CAMERA. SMILE.']],
  bye: [['SKY ONE, WE HAVE ENOUGH FOR THE EVENING NEWS. GOING HOME.', 'SKY ONE, ROGER. SQUAWK V-F-R. WATCH FOR THE DRONE.'], ["SKY ONE, WE'RE LOW ON FUEL AND ADJECTIVES. GOING HOME.", 'SKY ONE, FREQUENCY CHANGE APPROVED. GOOD SHOW.']],
  hit: [['SKY ONE, SOMETHING JUST HIT US. SETTING IT DOWN IN A FIELD.', 'SKY ONE, ROGER. ANY FIELD YOU LIKE.']],
  down: [["SKY ONE, WE'RE DOWN. EVERYBODY IS FINE. THE CAMERA IS STILL ROLLING.", 'SKY ONE, ROGER. SO IS THE DRONE.']],
};

/** What a pilot has to say about what somebody does down there, and what the controller makes of that: [the pilot, the controller]. */
export const GOSSIP = {
  bridge: [["WASN'T THERE A BRIDGE DOWN THERE?", 'NOT ANYMORE. EXPECT A DETOUR.'], ['THE BRIDGE IS IN THE RIVER.', "THAT'S NOT WHERE I LEFT IT."]],
  oil: [['IS THE PORT SUPPOSED TO BE ON FIRE?', 'NEGATIVE.'], ['THAT SMOKE IS HIGHER THAN WE ARE.', 'FLY AROUND IT.']],
  church: [['DID SOMEBODY JUST TAKE OUT A CHURCH?', 'SUNDAY IS CANCELED.']],
  cars: [['ALL THE CARS AT THE MALL ARE ON FIRE.', "THAT'S ONE WAY TO FIND A PARKING SPOT."]],
  wood: [['SOMEBODY IS CUTTING TREES WITH DYNAMITE DOWN THERE.', 'SAVES TIME.']],
  house: [['DID A HOUSE JUST FALL DOWN OVER THERE?', 'AFFIRMATIVE. THAT WAS COLDBRICKS ONE.'], ['THERE WAS A HOUSE THERE A MINUTE AGO.', 'THERE WAS. CONTINUE.'], ['UH, DID YOU SEE THAT?', 'I DID NOT, AND NEITHER DID YOU.'], ['WE ARE MISSING A HOUSE DOWN THERE.', 'SO IS THE OWNER.']],
  fire: [["THERE'S A PRETTY GOOD FIRE DOWN THERE.", 'ROGER. WE KNOW WHO DID IT.'], ['WE HAVE SMOKE, LOOKS LIKE A HOUSE.', 'IT WAS A HOUSE. THANKS.']],
  road: [['IS THAT A HOUSE ON THE INTERSTATE?', 'AFFIRMATIVE. EXPECT DELAYS.'], ['LOOKS LIKE A PARKING LOT DOWN THERE.', "THAT'S THE INTERSTATE."]],
  big: [['IS THERE A MILITARY EXERCISE TODAY?', 'THERE IS NOW.'], ['WE HEARD THAT ONE THROUGH THE HEADSETS.', 'SO DID I.'], ['IS THERE A REASON FOR THE CRATER?', "THAT'S A DRONE."], ['TELL THE DRONE NICE SHOT.', "I'LL PASS IT ALONG."], ['SOMETHING JUST CAME OUT OF THE SKY.', "THAT WASN'T ONE OF MINE."], ['WE FELT THAT ONE UP HERE.', 'WE FELT IT DOWN HERE.']],
  crash: [['YOUR DRONE JUST HIT THE GROUND.', "THAT'S THE BEST NEWS ALL DAY."], ['WE JUST LOST SIGHT OF THAT DRONE.', 'SO DID EVERYBODY.']],
  fast: [['SOMETHING JUST PASSED US LIKE WE WERE STANDING STILL.', "THAT'S A DRONE. DON'T ASK."]],
  high: [['WE HAVE A DRONE UP HERE WITH US.', "IT WON'T BE THERE LONG."]],
  around: [['WHAT WAS THE REASON FOR THE GO-AROUND?', 'A DRONE. YES, REALLY.']],
  rescue: [['WHAT IS THAT DRONE LOOKING FOR?', 'A DOG.']],
  landed: [['THAT DRONE LANDED BETTER THAN WE DID.', 'I SAW.']],
};
