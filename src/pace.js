// How often a picture is drawn. A steady pace looks smoother than a fast one that stumbles: so it is every refresh of the screen, or every second, third or fourth one,
// whatever the graphics card keeps up with all the time, with the physics on it, too.
const LOOK = 48; // so many pictures are looked at before anything changes
const share = (list, k) => { const a = [...list].sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(k * a.length))] ?? 0; };

/** The time the graphics card needs for a picture, in milliseconds. It answers a few pictures later, and nothing waits for it. */
export class Timer {
  ms = 0;
  last = null; // of the picture that was answered last
  #asked = [];
  #free = [];
  #now = null;

  constructor(gl) { this.gl = gl; this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); }

  /** A picture that broke off left it running: then it goes on with this one. A second one at a time the card refuses, and then it would never answer again. */
  begin() {
    if (!this.ext || this.#now || this.#asked.length > 6) return;
    this.#now = this.#free.pop() ?? this.gl.createQuery();
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, this.#now);
  }

  /** Right before the picture goes to the screen: that may have to wait for the screen, and the wait would count. */
  end() {
    const { gl, ext } = this;
    this.last = null;
    if (!ext) return;
    if (this.#now) { gl.endQuery(ext.TIME_ELAPSED_EXT); this.#asked.push(this.#now); this.#now = null; }
    const q = this.#asked[0];
    if (!q || !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) return;
    this.#asked.shift();
    this.#free.push(q);
    if (gl.getParameter(ext.GPU_DISJOINT_EXT)) return;
    const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
    this.ms += (ms - this.ms) * 0.1;
    this.last = ms;
  }
}

export class Pace {
  every = 1; // every how many refreshes there is a picture
  refresh = 0; // milliseconds between two refreshes of the screen, 0 until that is known
  #last = null; // when the browser last asked
  #drawn = null; // when there was the last picture
  #gaps = [];
  #late = 0;
  #seen = 0;
  #cost = [];
  #calm = 0; // since when there would be time for more
  #wait = 2000;
  #eased = -1e9; // when it last became faster
  #bad = 0; // how many times in a row too many pictures were late

  /** slowest: so many pictures a second there have to be at least. */
  constructor(slowest = 55) { this.slowest = slowest; }

  get most() { return this.refresh ? Math.max(1, Math.floor(1000 / this.slowest / this.refresh + 0.05)) : 1; }
  get hz() { return this.refresh ? 1000 / (this.refresh * this.every) : 0; }

  /** The browser asks for every refresh, t: when, in milliseconds. Is it time for a picture? */
  due(t) {
    if (this.#last !== null && t > this.#last) {
      this.#gaps.push(t - this.#last);
      if (this.#gaps.length >= (this.refresh ? 90 : 24)) { const r = share(this.#gaps, 0.2); this.#gaps = []; if (r > 2 && r < 60 && Math.abs(r - this.refresh) > 0.04 * this.refresh) { this.refresh = r; this.every = Math.min(this.every, this.most); } } // the window may be on another screen now
    }
    this.#last = t;
    if (this.#drawn === null || !this.refresh) { this.#drawn = t; return true; }
    const gone = t - this.#drawn;
    if (gone < (this.every - 0.5) * this.refresh) return false;
    if (gone < 400) { this.#seen++; if (gone > (this.every + 0.6) * this.refresh) this.#late++; }
    this.#drawn = t;
    return true;
  }

  /** What a picture took on the graphics card, in milliseconds (null: not known). busy: the physics does not keep up. load: how much of the card the physics needs, 0 to 1. It slows down when
   *  pictures really come late, and not for one hiccup while something loads. It goes faster again when what the card needs would fit. When something was thrown it does not wait for that: it
   *  slows down before things begin to fall. */
  spent(card, t, busy = false, load = 0) {
    if (card !== null) this.#cost.push(card);
    if (load && this.refresh && this.#cost.length > 5) {
      const need = Math.min(this.most, Math.ceil(1.25 * share(this.#cost.slice(-12), 0.6) / (this.refresh * Math.max(0.25, 0.95 - load)) - 0.1)); // with dust in the air a picture will take longer
      if (need > this.every) { this.every = need; this.#seen = this.#late = this.#calm = this.#bad = 0; this.#cost = this.#cost.slice(-LOOK); return; }
    }
    if (this.#seen < LOOK || !this.refresh) return;
    const late = this.#late / this.#seen, { every, refresh } = this, room = !this.#cost.length || (load ? 1.25 : 1) * share(this.#cost, 0.7) < 0.86 * (every - 1) * refresh * (1 - load);
    this.#seen = this.#late = 0;
    this.#cost = this.#cost.slice(-LOOK);
    this.#bad = late > 0.16 ? this.#bad + 1 : 0;
    if ((this.#bad > 1 || busy) && every < this.most) {
      this.every++;
      this.#bad = 0;
      if (t - this.#eased < 9000) this.#wait = Math.min(60000, this.#wait * 2); // it was too early to go back
      this.#calm = 0;
    } else if (!busy && every > 1 && late < 0.13 && room) {
      if (!this.#calm) this.#calm = t; else if (t - this.#calm > this.#wait) { this.every--; this.#calm = 0; this.#eased = t; }
    } else this.#calm = 0;
  }

  /** Something else is shown from now on: what was measured before does not count. */
  anew() { this.#seen = this.#late = this.#calm = this.#bad = 0; this.#cost = []; this.#wait = 2000; this.#eased = -1e9; this.every = 1; }
}
