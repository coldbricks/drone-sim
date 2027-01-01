// The clock by which one sees things fall. The physics sends where everything went in bites, now early, now late; what one sees has to run evenly all the same, or it stutters, however many
// pictures there are. So there is always a little in store, and the clock looks ahead: it knows what it is waiting for and how long that takes, and slows down softly before the store is empty.
export const STEP = 1 / 120;
const SPARE = 2.8 * STEP; // so much should still be there when the next report comes
const SOFT = 0.3, SPAN = 0.4; // in how many seconds the store is filled up again, and over how many one looks how fast the physics is

/** How many steps the physics is asked for with every picture, so that its time goes by just as fast as the one that is wanted. Whatever is left of a step counts for the next picture.
 *  When it all takes too long time runs slower instead of piling up: more than a few steps are never owed. */
export class Pace {
  #owed = 0; // steps, with their fractions
  #had = 0; // how many went out with the last picture
  #usual = 0; // how many a picture needs, most of the time
  #idle = 2; // milliseconds the page waits for the card in every picture
  #more = 0; // so many more may go out with a picture

  /** dt: how much time goes by down there with this picture, wall: how long the picture took, both in seconds. busy: so many questions have no answer yet. hand: a headset is on. idle: so many milliseconds the page had to wait for the card, in a headset. */
  want({ dt, wall = dt, busy = 0, hand = false, idle = 2 }) {
    this.#idle += (idle - this.#idle) / 8;
    // When the pictures take that long because the page has so much to do, the card has time left for more: a town would fall in slow motion just when most of it falls. When it is the card that is late, every step more makes them later
    this.#more = this.#usual > 3.2 ? Math.max(0, Math.min(this.#usual > 3.8 ? 2 : 1, this.#more + (this.#idle < 1 ? 0.05 : this.#idle > 2 ? -0.08 : 0))) : 0;
    const need = dt / STEP, most = hand ? 2 + Math.floor(this.#more + 1e-6) : wall > 2.02 * STEP ? 3 : 2;
    this.#usual = this.#usual ? this.#usual + (Math.min(need, 1.35 * this.#usual) - this.#usual) / 20 : need; // one that was late says nothing yet
    this.#owed = Math.min(most + 0.999, this.#owed + need); // up to what one picture gets, and a fraction that must not get lost
    // In a headset one late picture must not make the next one late: after two steps at once there is only one. Unless there is more time between its pictures anyway, at 72 of them a second it takes two almost every time
    const twice = this.#had > 1 && !(this.#usual > 1.56 && busy < 2);
    this.#had = 0;
    return Math.min(hand && twice ? 1 : most, Math.floor(this.#owed + 1e-6));
  }

  /** So many of them were really asked for. */
  took(n) { this.#owed = Math.max(0, this.#owed - n); this.#had = n; }

  /** How many went out with this picture. */
  get had() { return this.#had; }
}

export class Steady {
  clock = 0; // what one sees, in seconds of the physics
  newest = 0; // what is known
  rate = 1; // how fast the clock runs, as a part of the speed that is wanted
  #now = 0;
  #want = 0; // how much time should have gone by in the physics
  #seen = []; // the last answers: { at: when, want: how much was asked for by then, time }
  #way = []; // what the physics was asked and has not answered yet: { n: how many steps, at: when }
  #last = 0; // when the last answer came
  #cost = 0.004; // how long it takes for one step, everything included
  #bite = STEP;
  #filling = true; // nothing moves until there is something in store

  /** The physics was asked for n more steps. */
  ask(n) { this.#way.push({ n, at: this.#now }); }

  /** The physics is through up to this time. ago: how many seconds before the last tick that was, or after it (less than 0). */
  report(time, ago = 0) {
    const at = this.#now - ago, q = this.#way.shift(), took = q ? (at - Math.max(q.at, this.#last)) / q.n : 0;
    this.#last = Math.max(this.#last, at);
    if (took > 0) this.#cost += (took - this.#cost) * 0.3;
    if (time <= this.newest) return;
    if (time - this.clock > 0.3) { this.jump(time - SPARE); this.newest = time; return; } // some were never shown: another round began
    this.#bite = Math.max(time - this.newest, this.#bite * 0.96);
    this.newest = time;
    this.#seen.push({ at, want: this.#want, time });
  }

  /** wall: how much real time went by, speed: how fast it should run (less than 1: slow motion). moving: is anything still to come? Gives how much further the clock went. */
  tick(wall, speed = 1, moving = true) {
    this.#now += wall;
    this.#want += wall * speed;
    const was = this.clock, left = this.newest - was, q = this.#way[0], go = (d) => { this.clock = Math.min(this.newest, was + d); return this.clock - was; };
    if (!moving) { const d = go(wall * Math.max(speed, 0.3)); if (this.clock === this.newest) this.rest(); return d; }
    if (this.#filling) { if (left < 1.8 * STEP + 0.9 * this.#bite) return 0; this.#filling = false; this.rate = Math.min(this.rate, 1); }
    const seen = this.#seen;
    while (seen.length > 3 && this.#now - seen[1].at > SPAN) seen.shift();
    const first = seen[0], last = seen.at(-1), asked = seen.length > 2 ? last.want - first.want : 0, real = Math.min(1, asked > 3 * STEP ? (last.time - first.time) / asked : 1, 1.15 * STEP / (this.#cost * speed)), gone = q ? Math.max(0, this.#now - Math.max(q.at, this.#last)) : 0; // how much of what is wanted the physics gets done, and how long it has been at work on the next answer
    let at = 0, have = left, then = q ? Infinity : left - real * speed * (wall + this.#cost), most = Infinity; // the least that will be in store when one of the answers on their way comes, and how fast the clock may run so that it lasts
    for (const { n } of this.#way) {
      if (at) at += n * this.#cost; else { const due = n * this.#cost - gone; at = Math.max(due, due < 0 ? 0.8 * gone : 0.25 * gone, 0.001); } // one that is late may take a while longer
      then = Math.min(then, have - real * speed * at);
      most = Math.min(most, (have - 0.3 * STEP) / (at * speed));
      have += n * STEP;
    }
    let to = real + Math.max(-0.3, Math.min(0.08 + Math.max(0, then - 0.08), (then - SPARE) / SOFT)); // a full store may run off a little faster
    const dry = then < 0.9 * SPARE && most < to;
    if (dry) to = Math.max(0.35 * real, most);
    this.rate += (to - this.rate) * (1 - Math.exp(-wall / (to > this.rate ? 0.14 : dry ? 0.022 : 0.035)));
    return go(wall * speed * this.rate);
  }

  /** Everything lies still: the next time it begins anew. */
  rest() { this.#filling = true; this.#bite = STEP; this.rate = 1; this.#way.length = this.#seen.length = 0; }

  /** Another round: the physics began at zero, or somewhere else. */
  jump(time = 0) { this.clock = this.newest = time; this.rest(); }
}
