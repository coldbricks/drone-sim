"""The whole thing on the real graphics card, with real maps: every drone flies, falls and catches itself, every building is smashed, every weapon is thrown, real houses go down, and all the time it is
measured how evenly things move: how many pictures there are, how long the longest one stood, and whether time in the smashing runs as fast as real time in every tenth of a second.
Needs Chrome, Playwright, and the page running with a key. One run is one map load.  python test/whole_in_chrome.py [fly build arms homes play ...] [--port 8107] [--size 3840x2160]"""
import argparse, ctypes, json, subprocess, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

FLAGS = ["--mute-audio", "--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist", "--force_high_performance_gpu"]
HELPERS = (Path(__file__).resolve().parent / "whole_in_chrome.js").read_text(encoding="utf-8")
PARTS = ("fly", "build", "arms", "homes", "replay", "play")
TOUGH = {"overpass": (3, .84), "ferris": (3, .5), "mast": (3, .1), "skyscraper": (5, .5), "wall": (1, .36), "crates": (1, .36), "dominoes": (1, .36), "jenga": (1, .36), "bowling": (1, .3), "gas": (1, .6)}  # what is thrown at them, and how high



def awake():
    """Windows turns the screen off when nobody touches the mouse for a while, and a laptop then leaves its graphics card a third of the power. Not while something is measured."""
    if sys.platform == "win32":
        ctypes.windll.kernel32.SetThreadExecutionState(ctypes.c_uint(0x80000003))  # screen and computer stay on until this program ends


def power():
    """How much the graphics card may draw. A slow number says nothing when that is less than it could."""
    try:
        r = subprocess.run(["nvidia-smi", "--query-gpu=enforced.power.limit,power.max_limit", "--format=csv,noheader,nounits"], capture_output=True, text=True, timeout=5, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        now, most = (float(x) for x in r.stdout.splitlines()[0].split(","))
        return f"{now:.0f} of {most:.0f} W"
    except (OSError, ValueError, IndexError, subprocess.SubprocessError):
        return ""


class Check:
    def __init__(self, page):
        self.page, self.bad, self.t0, self.more = page, 0, time.time(), False

    def js(self, code, *a):
        return self.page.evaluate(code, *a)

    def wait(self, what, limit=30):
        try:
            self.page.wait_for_function(f"()=>Boolean({what})", timeout=limit * 1000)
            return True
        except Exception:
            return False

    def row(self, name, r, wrong=()):
        """One line of the table. r: what T.stop() measured. cuts: in a replay the camera jumps, and there a picture may take a little longer, nobody can see that."""
        wrong = [w for w in wrong if w]
        if r:
            wrong += [w for w, no in {"few pictures": r["rate"] < 50, "stood still": r["worst"] > (110 if r.get("cuts") else 70), "time ran slowly": r["low"] < .7, "time ran fast": r["high"] > 1.35}.items() if no]
        self.bad += bool(wrong)
        num = f"{r['rate']:>4.0f} pictures/s, 99 of 100 within {r['p99']:>5.1f} ms, longest {r['worst']:>5.1f} ms" if r else ""
        speed = f", time {r['low']:.2f} to {r['high']:.2f}, {r['down']:>5} down" if r and r["smash"] else ""
        print(f"{'ok ' if not wrong else 'BAD'} {name:<30}{num}{speed}", *wrong, sep="  ", flush=True)
        if self.more and r and r["smash"]:
            print("      ", *r["tenths"], "| longest at", r["when"], flush=True)

    def area(self, id, light=None):
        self.js("(id)=>T.area(id)", id)
        self.wait("!sim.busy && document.getElementById('curtain').hidden", 60)
        if light is not None:
            self.js("(m)=>sim.setLight(m,{quiet:true})", light)
        time.sleep(1.5)

    def take(self, who):
        """Another drone, by its place in the list or its name. Some have to be loaded first."""
        name = self.js("(who)=>T.take(who)", who)
        self.page.wait_for_function("(n)=>sim.drone.kind.name===n", arg=name, timeout=20000)
        time.sleep(.3)

    # ------------------------------------------------ flying
    def fly(self):
        self.area("empire-state-plaza")
        for i, name in enumerate(self.js("()=>T.drones()")):
            self.take(i)
            self.js("()=>{T.up(320);T.sport();T.hands({pitch:1})}")
            time.sleep(1.2)
            self.js("()=>T.start()")
            time.sleep(1.8)
            r, mph = self.js("()=>T.stop()"), self.js("()=>[T.speed(),T.top()]")
            self.js("()=>{T.hands({});T.up(320);sim.drone.vel.set(0,0,0)}")
            time.sleep(.6)
            self.js("()=>{sim.actions.engines();T.start()}")
            time.sleep(1.9)
            fell = self.js("()=>sim.drone.vel.y")
            self.js("()=>sim.actions.engines()")
            time.sleep(2.2)
            s, up = self.js("()=>T.stop()"), self.js("()=>[sim.drone.vel.y,Boolean(sim.drone.crashed),sim.drone.engines]")
            self.row(f"{name} {mph[0]:.0f} mph", r, ["too slow" if mph[0] < .9 * mph[1] else ""])
            self.row(f"{name} engines off, on", s, ["did not fall" if fell > -10 else "", "did not catch itself" if up[1] or not up[2] or up[0] < -3 else ""])

    # ------------------------------------------------ building and smashing
    def smash(self, name, kind, arm, sec=2.6, first=4, part=.36, done="T.hit()"):
        no = self.js("([k,part])=>T.build(k,part)", [kind, part])
        if no:
            return self.row(name, None, [no])
        time.sleep(.9)
        self.js("(arm)=>{T.start();T.throw(arm)}", arm)
        hit = self.wait(done, first)
        time.sleep(sec if hit else 0)
        self.row(name, self.js("()=>T.stop()"), ["" if hit else "nothing burns" if "burning" in done else "nothing fell"])
        self.js("()=>sim.wreck.clear()")
        time.sleep(.5)

    def build(self):
        self.field()
        for kind in self.js("()=>T.kinds()"):
            arm, part = TOUGH.get(kind, (2, .36))
            self.smash(kind, kind, arm, first=6, part=part)

    def arms(self):
        self.field()
        for i, name in enumerate(self.js("()=>T.arms()")):
            kind = "tower" if i and name != "FLARE" else "house"  # a tower does not mind two tons, and stones do not burn
            self.smash(f"{name} into a {kind}", kind, i, 3.5, 6, done="sim.wreck.burning > 0" if name == "FLARE" else "T.hit()")
        no = self.js("()=>T.cable()")
        time.sleep(1)
        self.js("()=>{T.start();T.hands({pitch:1})}")
        time.sleep(2)
        self.row("ball on the cable", self.js("()=>T.stop()"), [no])
        self.js("()=>{T.hands({});sim.wreck.clear();sim.wreck.drop()}")

    def field(self):
        self.js("()=>T.place(42.7482,-73.8020,160,10,-35)")  # an airport: nothing is as flat and as empty
        self.wait("!sim.busy && document.getElementById('curtain').hidden", 60)
        self.js("()=>{T.take(0);sim.setLight(13*60,{quiet:true});T.over(62);sim.setPlay('wreck',true)}")
        self.wait("sim.wreck.built.length && !sim.wreck.building", 25)
        time.sleep(1)

    # ------------------------------------------------ real houses
    def homes(self):
        self.js("()=>T.place(39.5480,-104.9650,1800,30,-25)")
        self.wait("!sim.busy && document.getElementById('curtain').hidden", 60)
        self.js("()=>{T.take(0);sim.setLight(17*60+25,{quiet:true});sim.setPlay('wreck',true);T.over(38)}")
        self.wait("[...sim.wreck.town.homes.values()].filter(h=>h.b.scan).length>20", 60)
        time.sleep(3)
        arms = self.js("()=>T.arms()")
        for name, arm, far, high, sec in (("real house, 36 t", 2, 40, 14, 2.6), ("real house, BOMB", "BOMB", 60, 22, 3.5), ("real houses, METEOR", "METEOR", 118, 52, 4.5), ("real houses, AIRSTRIKE", "AIRSTRIKE", 90, 50, 6), ("real houses, EARTHQUAKE", "EARTHQUAKE", 60, 30, 3)):
            arm = arms.index(arm) if isinstance(arm, str) else arm
            self.js("([d,u])=>T.face('f15034018',d,u,3,200)", [far, high])
            time.sleep(3.5)
            self.js("(arm)=>{T.start();T.throwAt(arm)}", arm)
            hit = self.wait("T.hit()", 8)
            time.sleep(sec if hit else 0)
            self.row(name, self.js("()=>T.stop()"), ["nothing fell" if not hit else ""])
            self.js("()=>sim.wreck.clear()")
            time.sleep(2.5)
        for name in ("TANK", "QUADJET"):
            self.take(name)  # it comes along a way without trees
            self.js("()=>{T.face('f15034018',60,14,3,230);sim.drone.pos.y=T.aim.y+.5;sim.drone.gimbal=-4;T.sport()}")
            time.sleep(2.5)
            self.js("()=>{T.start();T.hands({pitch:1})}")
            hit = self.wait("T.hit()", 8)
            time.sleep(2 if hit else 0)
            self.row(f"{name} through a real house", self.js("()=>T.stop()"), ["nothing fell" if not hit else ""])
            self.js("()=>{T.hands({});sim.wreck.clear()}")
            time.sleep(2)

    # ------------------------------------------------ watching it again
    STATE = """()=>{const w=sim.wreck,p=w.newer,b=w.blocks.look.image.data,o=w.older;let h=0;for(let i=0;i<p.length;i++)h=(h*31+Math.round(p[i]*1000)+Math.round(o[i]*1000))|0;for(let i=0;i<b.length;i++)h=(h*31+Math.round(b[i]*100))|0;
        return{h,down:w.down,all:w.all,clock:w.clock,built:w.built.map(b=>[b.kind,b.first,b.n,b.seen,b.lost].join()).join('|'),marks:w.marks.length,holes:w.gap.used,moving:w.moving}}"""

    def replay(self):
        """What happened, once more, cut by the director. Afterwards everything has to be as it was."""
        self.js("()=>T.place(39.5480,-104.9650,1800,30,-25)")
        self.wait("!sim.busy && document.getElementById('curtain').hidden", 60)
        self.js("()=>{T.take(0);sim.setLight(17*60+25,{quiet:true});sim.setPlay('wreck',true);T.over(38)}")
        self.wait("[...sim.wreck.town.homes.values()].filter(h=>h.b.scan).length>20", 60)
        time.sleep(2)
        arms = self.js("()=>T.arms()")
        for name, arm, far, high, side in (("36 t", 2, 40, 14, 200), ("METEOR", arms.index("METEOR"), 90, 60, 60)):
            self.js("()=>sim.wreck.clear()")
            self.js("([d,u,s])=>T.face('f15034018',d,u,3,s)", [far, high, side])
            time.sleep(2.5)
            self.js("(arm)=>T.throwAt(arm)", arm)
            hit = self.wait("T.hit()", 9)
            time.sleep(4)
            t0 = time.time()
            self.js(f"()=>{{const w=sim.wreck,watch=w.watch;w.watch=async()=>{{const ok=await watch.call(w);delete w.watch;T.was=({self.STATE})();return ok}};sim.actions.replay()}}")  # how it was when the film began: it waits for what is being put up, and until then the world goes on
            up, opened = self.wait("sim.replay.on", 9), time.time() - t0
            was = self.js("()=>T.was") if up else {"down": 0}
            film = self.js("()=>({long:sim.replay.long,shots:sim.replay.film.parts?.map(p=>p.what),star:sim.replay.facts.star?.name,megabytes:Math.round(sim.replay.tape.bytes/1e6)})") if up else {}
            self.js("()=>T.start()")
            most, t0 = 0, time.time()
            while up and time.time() - t0 < film["long"] + 6 and not self.js("()=>sim.replay.over"):
                most = max(most, self.js("()=>sim.wreck.down"))
                time.sleep(.25)
            took, r = time.time() - t0, self.js("()=>T.stop()")
            now = self.js(f"()=>{{sim.actions.replay();return ({self.STATE})()}}")
            other = {k: (was[k], now[k]) for k in was if was[k] != now[k]}
            wrong = ["nothing fell" if not hit else "", "it does not open" if not up else "", f"it is not as it was: {other}" if other else "", "it shows nothing" if up and most < .5 * was["down"] else "", "it does not end" if up and took > film["long"] + 3 else ""]
            print(f"    {film}, there after {opened:.2f} s")
            self.row(f"replay of {name}", {**r, "smash": False, "low": 1, "high": 1, "cuts": True}, wrong)
        self.js("()=>sim.wreck.clear()")

    # ------------------------------------------------ the rest: a crash, the search, all windows
    def play(self):
        self.area("empire-state-plaza")
        self.js("()=>{T.take(0);sim.setPlay('free',true);T.up(60);T.sport();T.start();T.hands({pitch:1})}")
        self.js("()=>{sim.drone.kind.tough||(sim.drone.mode='S')}")
        time.sleep(1)
        self.js("()=>{T.hands({});sim.actions.engines()}")
        ok = self.wait("sim.drone.crashed", 12)
        time.sleep(1.5)
        self.row("engines off, down to the ground", self.js("()=>T.stop()"), ["no crash" if not ok else ""])
        self.js("()=>sim.actions.reset()")
        time.sleep(1)
        self.row("start again after a crash", None, ["still broken" if self.js("()=>Boolean(sim.drone.crashed)") else ""])
        for w in ("fleet", "areas", "keys", "camera"):
            self.js("(w)=>{T.start();sim.actions[w]()}", w)
            time.sleep(1.1)
            open_, r = self.js("()=>[...document.querySelectorAll('.window')].some(x=>!x.hidden)"), self.js("()=>T.stop()")
            self.row(f"window {w}", r, ["does not open" if not open_ else ""])
            self.js("()=>sim.actions.back()")
        self.js("()=>{T.take('THERMAL');sim.actions.rescue()}")
        time.sleep(.6)
        self.js("()=>document.querySelector('#lost .go, #lost button[data-mission], #lostList button')?.click()")
        ok = self.wait("sim.rescue?.run || sim.search0?.()?.run", 60)
        time.sleep(4)
        self.js("()=>{T.start();T.hands({pitch:.6,yaw:.3})}")
        time.sleep(3)
        self.row("ANIMAL RESCUE", self.js("()=>T.stop()"), ["does not start" if not ok else ""])
        self.js("()=>{T.hands({});sim.actions.quit()}")


def main():
    a = argparse.ArgumentParser()
    a.add_argument("parts", nargs="*", default=PARTS)
    a.add_argument("--port", type=int, default=8107)
    a.add_argument("--size", default="3840x2160")
    a.add_argument("--more", action="store_true", help="how fast time ran in every tenth of a second")
    o = a.parse_args()
    w, h = (int(x) for x in o.size.split("x"))
    awake()
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True, args=FLAGS)
        page, errors = browser.new_context(viewport={"width": round(w / 1.5), "height": round(h / 1.5)}, device_scale_factor=1.5).new_page(), []
        page.on("pageerror", lambda e: errors.append(str(e)[:300]))
        page.goto(f"http://127.0.0.1:{o.port}/", wait_until="load")
        c = Check(page)
        c.more = o.more
        if not c.wait("window.sim && !sim.busy && document.getElementById('curtain').hidden", 90):
            sys.exit("the page does not start: " + page.evaluate("()=>document.getElementById('how').textContent"))
        page.evaluate(HELPERS)
        print("on", page.evaluate("()=>sim.gpu"), power(), o.size, flush=True)
        for part in o.parts:
            try:
                getattr(c, part)()
            except Exception as e:
                c.bad += 1
                print(f"BAD {part}: {str(e)[:300]}", flush=True)
        browser.close()
    c.bad += len(errors)
    print(*(f"error in the page: {e}" for e in dict.fromkeys(errors)), sep="\n") if errors else None
    print(f"{'all good' if not c.bad else f'{c.bad} bad'}, {time.time() - c.t0:.0f} s")
    sys.exit(bool(c.bad))


if __name__ == "__main__":
    main()
