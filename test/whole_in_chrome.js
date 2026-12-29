(() => { // what whole_in_chrome.py uses in the page: it flies, builds, throws, and writes down every picture
  const { drone } = sim, V = drone.pos.constructor, z = { throttle: 0, yaw: 0, pitch: 0, roll: 0, gimbal: 0, zoom: 0 }, hands = { ...z }, fleet = () => [...document.querySelectorAll('#fleetList .fly')];
  let log = [], on = false, first = null;
  sim.input.read = () => ({ ...hands });
  const draw = sim.finish.draw.bind(sim.finish);
  // the last one: how fast time is meant to run
  sim.finish.draw = (...a) => { if (on) { const w = sim.wreck; if (first === null && w.down > 3) first = log.length; log.push([performance.now(), w.clock, w.down, w.slow ? 0.14 : w.pace * (1 - 0.86 * w.hold)]); } draw(...a); };
  const still = () => { drone.landed = false; drone.crashed = null; drone.vel.set(0, 0, 0); drone.acc.set(0, 0, 0); drone.yawRate = 0; };
  const point = (to) => { const d = to.clone().sub(drone.pos); drone.yaw = Math.atan2(d.x, -d.z); drone.gimbal = Math.atan2(d.y, Math.hypot(d.x, d.z)) * 180 / Math.PI; };
  window.T = {
    aim: new V(),
    hands: (o) => Object.assign(hands, z, o),
    drones: () => fleet().map((b) => b.querySelector('b').textContent),
    take: (who) => { const b = typeof who === 'number' ? fleet()[who] : fleet().find((x) => x.querySelector('b').textContent.startsWith(who)); b.click(); return b.querySelector('b').textContent; },
    up: (h) => { still(); drone.pos.y = (sim.env.ground ?? sim.area.ground ?? 0) + h; if (!drone.engines) sim.actions.engines(); },
    over: (h) => { still(); const y = sim.world.floorAt(drone.pos.x, drone.pos.z); drone.pos.y = (y ?? sim.env.ground ?? 0) + h; },
    sport: () => sim.actions.S(),
    speed: () => Math.hypot(drone.vel.x, drone.vel.z) / 0.44704,
    top: () => drone.kind.modes.S.h / 0.44704,
    kinds: () => sim.KINDS.filter((k) => k !== 'cable'),
    arms: () => sim.ARMS.map((a) => a.name ?? `${a.tons} t`),
    area: async (id) => { await sim.areas.load(); await sim.go(sim.areas.list.find((a) => a.id === id)); },
    place: async (lat, lon, h, heading, gimbal) => { await sim.areas.load(); await sim.go({ ...sim.areas.list.find((a) => a.id === 'empire-state-plaza'), id: undefined, name: 'Test', rings: [], start: { lat, lon, h, heading, gimbal } }); },
    /** Has it built in front of the drone, on open ground. Says what went wrong, or nothing. */
    build: async (kind, part = 0.36) => {
      const w = sim.wreck, s = sim.area.start, o = sim.world.toWorld(s.lat, s.lon, s.h), y = sim.world.floorAt(o.x, o.z) ?? sim.env.ground, a = drone.yaw = s.heading * Math.PI / 180;
      still(); drone.pos.set(o.x, y + 62, o.z); drone.gimbal = -40;
      for (let i = 0; i < 400 && w.building; i++) await new Promise(requestAnimationFrame); // the switch builds one by itself
      w.clear(); w.kind = kind;
      const to = new V(o.x + 78 * Math.sin(a), y, o.z - 78 * Math.cos(a)), eye = drone.pos.clone(), no = await w.build({ eye, dir: to.sub(eye).normalize() }, drone);
      if (no) return no;
      const b = w.built.at(-1);
      if (!b) return 'nothing was built';
      const at = new V(b.at[0], b.at[1], b.at[2]).applyMatrix4(w.group.matrixWorld), far = Math.max(28, 1.3 * b.tall + 1.6 * b.size), k = b.turn + 0.5;
      drone.pos.set(at.x + far * Math.sin(k), at.y + Math.max(7, 0.45 * b.tall), at.z + far * Math.cos(k)); T.aim = at.setY(at.y + part * b.tall); point(T.aim);
      return '';
    },
    throw: (arm) => { const w = sim.wreck, eye = drone.pos.clone(); w.arm = sim.ARMS[arm]; w.throw({ eye, dir: T.aim.clone().sub(eye).normalize() }, drone); },
    throwAt: (arm) => T.throw(arm),
    cable: () => { still(); drone.pos.y += 45; const w = sim.wreck; w.kind = 'cable'; return w.build({ eye: drone.pos.clone(), dir: new V(0, -1, 0) }, drone); },
    /** A real house, seen freely: from which side, how far away and how high. */
    face: (id, dist, up, aimUp, side) => {
      const w = sim.wreck, W = sim.world, h = w.town.homes.get(id), R = h.b.ring, mid = (k) => (Math.min(...R.map((p) => p[k])) + Math.max(...R.map((p) => p[k]))) / 2, o = W.toWorld(mid(1), mid(0), sim.area.start.h), a = side * Math.PI / 180;
      let low = W.floorAt(o.x, o.z) ?? o.y;
      for (let q = 0; q < 360; q += 20) for (const r of [6, 9, 12]) { const y = W.floorAt(o.x + r * Math.sin(q * Math.PI / 180), o.z - r * Math.cos(q * Math.PI / 180)); if (y !== null && y < low) low = y; }
      still(); drone.pos.set(o.x + dist * Math.sin(a), low + up, o.z - dist * Math.cos(a)); T.aim = new V(o.x, low + aimUp, o.z); point(T.aim);
    },
    hit: () => sim.wreck.down > 3,
    start: () => { log = []; first = null; on = true; },
    /** What was written down, in numbers. low and high: how fast time ran in the slowest and the fastest tenth of a second after the first thing fell. */
    stop: () => {
      on = false;
      const gaps = log.slice(1).map((r, i) => r[0] - log[i][0]), sorted = [...gaps].sort((a, b) => a - b), long = (log.at(-1)[0] - log[0][0]) / 1000, tenths = [];
      if (first !== null) for (let i = Math.max(1, first), from = log[i - 1], due = 0; i < log.length; i++) { // due: how much time should have passed. When the drone itself breaks on a wall it is slow for a moment, on purpose
        due += (log[i][0] - log[i - 1][0]) * log[i][3];
        if (log[i][0] - from[0] >= 100) { tenths.push((log[i][1] - from[1]) * 1000 / due); from = log[i]; due = 0; }
      }
      return { rate: gaps.length / long, p99: sorted[Math.floor(0.99 * sorted.length)], worst: sorted.at(-1), low: tenths.length ? Math.min(...tenths) : 1, high: tenths.length ? Math.max(...tenths) : 1, smash: tenths.length > 0, down: sim.wreck.down, tenths: tenths.map((t) => +t.toFixed(2)), when: Math.round(log[gaps.indexOf(sorted.at(-1))][0] - log[first ?? 0][0]) };
    },
  };
})();
