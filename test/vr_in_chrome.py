"""VR without a headset: the real Chrome, the real graphics card, and a headset made of nothing (headset.cpp) that both of them take for a real one. It looks around, moves both hands, presses the buttons, is taken off
and put on again, and counts how many of the pictures it asks for come in time. What both eyes get has to fit together: far things in the same direction, near ones apart by as much as they are close.

Before anything asks for a VR session, our own driver has to have answered this browser. So a headset that really hangs on this computer is left alone.
Needs Windows, the C++ compiler of Microsoft's Build Tools with a Windows SDK, Chrome, `pip install playwright pillow numpy`, and the page running with a key. The headers come from Khronos, once. One run is one map load.
python test/vr_in_chrome.py [look] [menu] [smash] [rescue] [--port 8107] [--size 2064x2208] [--hz 90] [--other] [--keep]"""
import argparse, ctypes as C, json, math, mmap, os, re, struct, subprocess, sys, time, urllib.request
from pathlib import Path
import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright
from whole_in_chrome import FLAGS, HELPERS, Check, awake, power

HERE = Path(__file__).resolve().parent
AT = HERE.parent / "data" / "headset"
SEATS = ["behind it", "in it", "on the ground", "as a giant"]
ANGLES = [math.tan(math.radians(a)) for a in (54, 40, 44, 53)]  # how far each eye sees: outward, inward, up, down, like in a Quest 3
APART = .063  # meters from eye to eye
X_A, Y_B, STICK = 1, 2, 4  # bits of the buttons
f, u = C.c_float, C.c_uint32


def driver():
    """Builds the headset when there is none yet, or when its source is newer."""
    dll, src = AT / "headset.dll", HERE / "headset.cpp"
    if dll.exists() and dll.stat().st_mtime > src.stat().st_mtime:
        return
    inc = AT / "include" / "openxr"
    inc.mkdir(parents=True, exist_ok=True)
    for name in ("openxr.h", "openxr_platform.h", "openxr_platform_defines.h", "openxr_loader_negotiation.h"):
        if not (inc / name).exists():
            (inc / name).write_bytes(urllib.request.urlopen(f"https://raw.githubusercontent.com/KhronosGroup/OpenXR-SDK/main/include/openxr/{name}", timeout=30).read())
    number = lambda p: [int(n) for n in re.findall(r"\d+", p.name)]
    tools = sorted((p for root in ("C:/Program Files", "C:/Program Files (x86)") for p in Path(root, "Microsoft Visual Studio").glob("*/*/VC/Tools/MSVC/*") if (p / "bin/Hostx64/x64/cl.exe").exists()), key=number)
    kits = sorted((p.parent.parent for p in Path("C:/Program Files (x86)/Windows Kits/10/Include").glob("*/um/windows.h")), key=number)
    if not tools or not kits:
        sys.exit("no C++ compiler here: it takes Microsoft's Build Tools for Visual Studio, with a Windows SDK")
    vc, kit = tools[-1], kits[-1]
    lib = kit.parent.parent / "Lib" / kit.name
    env = {**os.environ, "INCLUDE": ";".join(map(str, [vc / "include", *(kit / d for d in ("ucrt", "um", "shared", "winrt"))])), "LIB": ";".join(map(str, [vc / "lib/x64", lib / "ucrt/x64", lib / "um/x64"]))}
    r = subprocess.run([str(vc / "bin/Hostx64/x64/cl.exe"), "/nologo", "/std:c++20", "/O2", "/EHsc", "/LD", str(src), "/I", str(AT / "include"), f"/Fo{AT}\\", f"/Fe{dll}", "/link", "d3d11.lib", "dxgi.lib"], cwd=AT, env=env, capture_output=True, text=True, creationflags=0x08000000)
    if r.returncode:
        sys.exit(r.stdout + r.stderr)
    (AT / "headset.json").write_text(json.dumps({"file_format_version": "1.0.0", "runtime": {"name": "Made of nothing", "library_path": ".\\headset.dll", "api_version": "1.0"}}))


class Hand(C.Structure):
    _pack_ = 4
    _fields_ = [("aim", f * 7), ("grip", f * 7), ("trigger", f), ("squeeze", f), ("x", f), ("y", f), ("buttons", u), ("there", u)]


class State(C.Structure):  # the same as in headset.cpp
    _pack_ = 4
    _fields_ = [("want", u), ("width", u), ("height", u), ("hz", f), ("angles", f * 4), ("ipd", f), ("head", f * 7), ("hand", Hand * 2), ("shot", u), ("shared", u), ("intel", u), ("instances", u), ("sessions", u), ("state", u),
                ("frames", u), ("empty", u), ("shotDone", u), ("format", u), ("texW", u), ("texH", u), ("haptics", u), ("strength", f), ("profile", C.c_char * 128), ("app", C.c_char * 128), ("note", C.c_char * 256), ("n", u),
                ("gap", f * 8192), ("work", f * 8192)]


def turned(yaw, pitch):
    a, b = -math.radians(yaw) / 2, math.radians(pitch) / 2
    return [math.cos(a) * math.sin(b), math.sin(a) * math.cos(b), -math.sin(a) * math.sin(b), math.cos(a) * math.cos(b)]


class Headset:
    def __init__(self, wide, high, hz, other):
        self.path = AT / "state.bin"
        self.path.write_bytes(bytes(C.sizeof(State)))
        self.file = open(self.path, "r+b")
        self.map = mmap.mmap(self.file.fileno(), C.sizeof(State))
        s = self.s = State.from_buffer(self.map)
        s.width, s.height, s.hz, s.intel, s.ipd, s.angles[:] = wide, high, hz, other, APART, ANGLES
        self.look()
        self.hands()

    def env(self):
        return {**os.environ, "XR_RUNTIME_JSON": str(AT / "headset.json"), "HEADSET": str(self.path)}

    def look(self, yaw=0, pitch=0):
        self.s.head[:] = [0, 1.6, 0, *turned(yaw, pitch)]

    def hand(self, side, at, yaw=0, pitch=0, there=1):
        h = self.s.hand[side == "right"]
        h.aim[:], h.grip[:], h.there = [*at, *turned(yaw, pitch)], [*at, *turned(yaw, pitch + 35)], there

    def hands(self, there=1):
        self.hand("left", (-.2, 1.15, -.35), 8, -5, there)
        self.hand("right", (.2, 1.15, -.35), -8, -5, there)

    def press(self, side, what, sec=.13):
        """what: bits of the buttons, or 'trigger', 'squeeze'."""
        h = self.s.hand[side == "right"]
        for on in (1, 0):
            if isinstance(what, str):
                setattr(h, what, on)
            else:
                h.buttons = h.buttons | what if on else h.buttons & ~what
            time.sleep(sec)

    def eyes(self):
        """The last picture for both eyes, just as it came."""
        s = self.s
        s.shot += 1
        t = time.time()
        while s.shotDone != s.shot:
            if time.time() - t > 4:
                raise RuntimeError("no picture comes")
            time.sleep(.02)
        out = []
        for i in (0, 1):
            d = Path(f"{self.path}.eye{i}").read_bytes()
            w, h, _ = struct.unpack("3I", d[:12])
            out.append(np.frombuffer(d, np.uint8, offset=12).reshape(h, w, 4)[:, :, :3].astype(float))
        return out

    def keep(self, name):
        both = np.hstack(self.eyes()).astype(np.uint8)
        im = Image.fromarray(both)
        im.resize((2064, 2064 * im.height // im.width), Image.LANCZOS).save(AT / f"{name}.jpg", quality=88)


def far(eyes, x0, x1, y0, y1):
    """How far away something is, from nothing but both pictures: by how much the right eye sees it further left. x0 to y1: where, in tangents from straight ahead. Gives how well both fit together, and the distance."""
    out, inn, up, down = ANGLES
    gray = [e.mean(2) for e in eyes]
    h, w = gray[0].shape
    step = (out + inn) / w

    def patch(eye, off):
        tx, ty = np.meshgrid(np.arange(x0, x1, step) - off, np.arange(y1, y0, -step))
        x, y = (tx + (inn if eye else out)) / (out + inn) * w - .5, (up - ty) / (up + down) * h - .5
        i, j = np.floor(x).astype(int), np.floor(y).astype(int)
        a, b, g = x - i, y - j, gray[eye]
        p = (g[j, i] * (1 - a) + g[j, i + 1] * a) * (1 - b) + (g[j + 1, i] * (1 - a) + g[j + 1, i + 1] * a) * b
        return p - p.mean()
    left, best = patch(0, 0), (-1, 0)
    for k in range(-8, int(.16 / step)):
        right = patch(1, k * step)
        best = max(best, (float((left * right).sum() / math.sqrt((left ** 2).sum() * (right ** 2).sum() + 1e-9)), k))
    return best[0], math.inf if abs(best[1]) < 1 else APART / (best[1] * step)


class Quest(Check):
    def __init__(self, page, rig, keep):
        super().__init__(page)
        self.rig, self.keep = rig, keep

    def ok(self, name, good, more=""):
        self.bad += not good
        print(f"{'ok ' if good else 'BAD'} {name:<42}{more}", flush=True)

    def pace(self, name, sec=1.6, least=.92, keep=None):
        """How many of the pictures the headset asked for came in time. least: which part of them has to. At 120 and more a few late ones are the price for a sharp picture."""
        s = self.rig.s
        a, t = s.n, time.time()
        time.sleep(sec)
        n, sec, gaps, work = s.n - a, time.time() - t, sorted(s.gap[a:s.n]), sorted(s.work[a:s.n])
        late = sum(g > 1500 / s.hz for g in gaps) / max(1, n)
        self.ok(name, n > (least - .25 * (s.hz > 100)) * s.hz * sec, f"{n / sec:4.0f} pictures/s, {late:4.0%} late, half of them ready within {work[n // 2]:.1f} ms, 95 of 100 within {work[int(.95 * n)]:.1f}, drawn at {self.js('()=>Math.round(100*sim.finish.size.x/sim.vr().vr.eyes[0].box[2])')} %")
        if self.keep and keep:
            self.rig.keep(keep)

    def go(self, what):
        self.js("(a)=>{sim.go({best:null,models:[],layers:[],...a,rings:[]})}", what)
        time.sleep(.5)
        assert self.wait("!sim.busy && document.getElementById('curtain').hidden", 60), "the place does not load"


def look(c):
    """Four seats, both eyes, the menu, the sticks."""
    rig, s = c.rig, c.rig.s
    first = json.loads((HERE.parent / "first_areas.json").read_text(encoding="utf-8"))
    c.go(next(a for a in (first["areas"] if isinstance(first, dict) else first) if a["id"] == "empire-state-plaza"))
    c.js("()=>{sim.setPlay('free',true);T.take(0);T.up(60);sim.vr().seat.sit(0)}")
    rig.hands(0)
    time.sleep(1.5)
    e = rig.eyes()
    (m1, d1), (m2, d2), real = far(e, -.35, .35, 0, .1), far(e, .004, .054, -.292, -.246), c.js("()=>sim.vr().seat.at.distanceTo(sim.drone.pos)")
    c.ok("both eyes agree on what is far away", m1 > .9 and d1 == math.inf, f"match {m1:.2f}")
    c.ok("the drone is as close as it looks", m2 > .9 and abs(d2 - real) < .16, f"{d2:.2f} m to its tail, {real:.2f} m to its middle")
    rig.hands()
    time.sleep(8)  # Chrome shows a sign of its own at first, and as long as it does that, everything is a little different
    c.ok("the screen of the computer stays on", c.js("()=>sim.awake.on"))
    c.pace("behind it", keep="behind")
    for i in (1, 2, 3):
        rig.press("left", X_A)
        time.sleep(1)
        c.ok(f"X: {SEATS[i]}", c.js("()=>sim.vr().seat.view") == i)
        if i == 2:
            rig.look(0, -34)
            rig.hand("left", (-.17, .95, -.36), 12, 20)
            rig.hand("right", (.17, .95, -.36), -12, 20)
            time.sleep(.5)
            c.ok("the live picture is in the hands", c.js("()=>Boolean(sim.vr().cabin.live)"))
            tilt = c.js("()=>sim.drone.gimbal")
            rig.press("left", "trigger", .4)
            c.ok("left trigger tilts the camera down", c.js("()=>sim.drone.gimbal") < tilt - 5)
        c.pace(SEATS[i], 1.2, keep=SEATS[i].split()[-1])
        rig.look()
        rig.hands()
    rig.press("left", X_A)
    rig.press("left", Y_B)
    c.ok("Y: the menu opens", c.js("()=>sim.vr().cabin.page") == "main")
    time.sleep(.2)
    c.ok("and the way out is on it", "LEAVE VR" in c.js("()=>sim.vr().cabin.names"))
    rig.hand("right", (.17, .95, -.3), -14, 36)
    time.sleep(.3)
    name = c.js("()=>sim.vr().cabin.chosen?.name ?? ''")
    c.ok("the hand finds a button on it", bool(name), name)
    c.pace("the menu", 1, keep="menu")
    rig.press("right", Y_B)
    c.ok("B: closed again", c.js("()=>sim.vr().cabin.page") is None)
    rig.hands()
    s.hand[1].y, s.hand[0].x = 1, .5
    time.sleep(1.2)
    v, w = c.js("()=>[sim.drone.vel.length(),sim.drone.yawRate]")
    c.ok("the sticks fly it", v > 4 and w > .2, f"{v:.1f} m/s, turning {w:.1f}")
    c.pace("in a turn", 1.2, .85)
    c.js("()=>{for (const [k,f] of [['drone_radar','radar'],['drone_newton','newton']]) if (localStorage.getItem(k)!=='on') sim.actions[f]()}")
    time.sleep(.5)
    c.pace("with radar and Newton", 1.6, .9, keep="boards")
    s.hand[1].y = s.hand[0].x = 0
    s.want = 1
    time.sleep(.8)
    n = s.frames
    time.sleep(.3)
    c.ok("taken off: it rests, and so does the sound", s.frames == n and c.js("()=>sim.ears.ctx?.state") != "running")
    s.want = 0
    c.ok("and on again", c.wait("sim.ears.ctx?.state !== 'suspended'", 4) and s.frames > n)


def menu(c):
    """Everything one points at: the crosshair, the switches, the keyboard. And what a pointing hand must not do to the sky."""
    rig, at = c.rig, (.17, .95, -.3)
    page, say, value = "()=>sim.vr().cabin.page", "()=>document.getElementById('say').textContent", "(n)=>sim.vr().cabin.chosen?.name===n?String(sim.vr().cabin.chosen.value??''):null"

    def point(name):
        p = c.js("(n)=>sim.vr().cabin.find(n)?.toArray()", name)
        assert p, f"{name} is not on the page"
        x, y, z = (a - b for a, b in zip(p, at))
        rig.hand("right", at, math.degrees(math.atan2(x, -z)), math.degrees(math.atan2(y, math.hypot(x, z))))
        time.sleep(.12)

    def press(name):
        point(name)
        rig.press("right", "trigger", .07)

    c.js("()=>{sim.setPlay('wreck',true);T.up(300);sim.vr().seat.sit(0)}")
    first = rig.s.n
    rig.look(0, 38)
    for k, (yaw, pitch) in enumerate([(90, 0), (-80, 20), (170, 35), (0, -52)]):  # the sky is even: whatever is thin and runs across it does not belong there
        rig.hand("right", at, yaw, pitch)
        time.sleep(.35)
        e = rig.eyes()[0]
        h, w, _ = e.shape
        sky = e[:h // 2, w // 5:-w // 5]
        thin = np.abs(sky[:, 4:-4] - (sky[:, :-8] + sky[:, 8:]) / 2).max(2) > 14
        c.ok(f"no ring in the sky, hand {k + 1} of 4", thin.any(1).mean() < .2, f"{thin.any(1).mean():.0%} of the lines have something thin in them")
    rig.look()
    if c.js(page) is None:
        rig.press("left", Y_B)
    c.ok("a crosshair is on the menu", (point("DRONE") or True) and c.js("()=>sim.vr().cabin.aimed") and c.js("()=>sim.vr().cabin.chosen?.name") == "DRONE")
    c.keep and rig.keep("crosshair")
    rig.hand("right", at, 80, 0)
    time.sleep(.15)
    c.ok("and only there", not c.js("()=>sim.vr().cabin.aimed"))
    for name, words in (("ATC RADIO", {"EVERYBODY", "ONLY WHAT IS FOR YOU", "OFF"}), ("TAGS ON YOUR HANDS", {"WHEN YOU LOOK", "OFF"})):
        point(name)
        was, seen = c.js(value, name), []
        for _ in words:
            rig.press("right", "trigger", .07)
            time.sleep(.1)
            seen.append(c.js(value, name))
        c.ok(f"{name}: one press after the other", set(seen) == words and seen[-1] == was, " > ".join(seen))
    c.ok("the radio does what the switch says", c.js("()=>sim.radio.hears===sim.skies.set.listen"))
    press("DARES")
    point("THE THRONE")
    c.ok("a dare says what it wants when one points at it", c.wait("sim.vr().cabin.names.includes('Make a toilet fly 100 feet.')", 1))
    c.keep and rig.keep("dares")
    rig.press("right", Y_B)
    press("VIEW")
    air = "()=>sim.light.uniforms.airLoss.value.y*1e6"
    one = c.js(air)
    press("HAZE")
    time.sleep(.1)
    two = c.js(air)
    for _ in range(4):
        rig.press("right", "trigger", .07)
    time.sleep(.1)
    c.ok("haze: more, and around to where it was", two > 1.5 * one and abs(c.js(air) - one) < .01, f"{one:.1f}, {two:.1f}")
    press("SHARPNESS")
    time.sleep(.6)
    c.ok("sharpness: always the finest", c.js("()=>sim.vr().vr.sharp") == 6)
    for _ in range(3):
        rig.press("right", "trigger", .07)
    c.ok("and by itself again", c.js("()=>sim.vr().vr.fixed") is None)
    c.keep and rig.keep("view")
    rig.press("right", Y_B)
    press("PLACE")
    had = c.js("()=>sim.areas.list.length")
    press("SAVE THIS SPOT")
    time.sleep(.8)
    kept = c.js("()=>{const a=sim.areas.list.at(-1);return [a.id,a.name,a.start.lat]}")
    c.ok("this spot is a place now", c.js("()=>sim.areas.list.length") == had + 1, kept[1])
    c.keep and rig.keep("places")
    c.js("async(id)=>{await fetch('api/areas/'+id,{method:'DELETE',headers:{'X-Drone-Sim':'1'}});await sim.areas.load()}", kept[0])
    c.ok("and gone again", c.js("()=>sim.areas.list.length") == had)
    gaps = rig.s.gap[first:rig.s.n]
    c.ok("it never stands still in there", max(gaps) < 250, f"at most {max(gaps):.0f} ms from one picture to the next, {sum(g > 40 for g in gaps)} of {len(gaps)} over 40")
    press("GO TO AN ADDRESS")
    for k in "42.65,-73.75X":
        press(k)
    press("DELETE")
    c.ok("typed by pointing", "42.65,-73.75_" in c.js("()=>sim.vr().cabin.names"))
    c.keep and rig.keep("type")
    press("GO")
    c.ok("and it flies there", c.wait("Math.abs(sim.area.start?.lat-42.65)<.01 && !sim.busy", 60), c.js("()=>sim.area.name"))
    rig.hands()
    before = c.js("()=>sim.drone.kind.modes.S.h")
    c.js("()=>{sim.setPlay('free',true);T.up(300)}")
    rig.s.hand[1].y, rig.s.hand[1].squeeze = 1, 1
    time.sleep(6)
    fast = c.js("()=>sim.drone.vel.length()")
    c.ok("right grip: faster than its fastest gear", fast > 1.25 * before, f"{fast:.0f} instead of {before:.0f} m/s")
    rig.s.hand[1].squeeze, rig.s.hand[0].squeeze = 0, 1
    time.sleep(.4)
    c.ok("left grip: slow and exact", c.js("()=>sim.drone.mode") == "C")
    rig.s.hand[1].y = rig.s.hand[0].squeeze = 0
    time.sleep(.3)
    c.ok("and as it was, once both are let go", c.js("()=>sim.drone.mode!=='C'&&!sim.drone.hurry"))


def smash(c):
    """A house, a meteor, and everything back up, with nothing but the two controllers."""
    rig = c.rig
    c.field()
    c.js("()=>T.up(9)")
    time.sleep(3)
    armed = "()=>document.getElementById('mass').textContent"
    for _ in range(12):
        if c.js(armed) == "METEOR":
            break
        rig.press("right", Y_B)
    c.ok("B: something else to throw", c.js(armed) == "METEOR")
    yaw, pitch = c.js("()=>{const {seat}=sim.vr(),m=sim.wreck.middle(sim.wreck.built[0]).sub(seat.at).applyQuaternion(seat.around.clone().invert());return [Math.atan2(m.x,-m.z)*180/Math.PI,Math.atan2(m.y,Math.hypot(m.x,m.z))*180/Math.PI]}")
    rig.hand("right", (.15, 1.1, -.3), yaw, pitch)
    time.sleep(.3)
    rig.press("right", "trigger")
    c.pace("trigger: here it comes", 1.4, .8)
    c.pace("it hits what the hand points at", 3, .7, "meteor")
    c.ok("and that comes down", c.js("()=>sim.wreck.down") > 1500, f"{c.js('()=>sim.wreck.down')} pieces")
    c.js("()=>sim.actions.replay()")
    c.ok("it can be watched again", c.wait("sim.replay.on", 5))
    c.pace("the replay", 3, .7, "replay")
    rig.press("right", X_A)
    c.ok("A: pause", not c.js("()=>sim.replay.playing"))
    rig.press("left", X_A)
    c.ok("X: from another seat", c.js("()=>sim.replay.on&&sim.vr().seat.view") == 1)
    rig.press("right", Y_B)
    c.ok("B: it ends", not c.js("()=>sim.replay.on"))
    rig.press("left", "squeeze")
    c.ok("left grip: it stands again", c.wait("sim.wreck.down<20", 4))
    rig.hands()


def rescue(c):
    """At night, with the heat camera."""
    c.js("()=>{sim.search0().fly(sim.search0().due)}")
    c.ok("ANIMAL RESCUE", c.wait("sim.search0().run && !sim.busy && document.getElementById('curtain').hidden", 60))
    time.sleep(5)
    c.pace("the heat camera", 2, .85, "heat")


def main():
    a = argparse.ArgumentParser()
    a.add_argument("parts", nargs="*", help="look, menu, smash, rescue: only these")
    a.add_argument("--port", type=int, default=8107)
    a.add_argument("--size", default="2064x2208", help="of the picture for one eye")
    a.add_argument("--hz", type=int, default=90)
    a.add_argument("--other", action="store_true", help="only this: the headset hangs on the graphics chip in the processor, not on the card the page is drawn with")
    a.add_argument("--keep", action="store_true", help="keep some pictures in data/headset")
    o = a.parse_args()
    driver()
    awake()
    rig, site = Headset(*map(int, o.size.split("x")), o.hz, o.other), f"http://127.0.0.1:{o.port}"
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True, env=rig.env(), args=[*FLAGS, "--no-sandbox", "--force-webxr-runtime=openxr"])
        page, errors = browser.new_context(viewport={"width": 1280, "height": 720}).new_page(), []
        page.on("pageerror", lambda e: errors.append(str(e)[:300]))
        page.goto(site, wait_until="load")
        cdp = page.context.new_cdp_session(page)
        cdp.send("Browser.grantPermissions", {"permissions": ["vr", "wakeLockScreen"], "origin": site, "browserContextId": cdp.send("Target.getTargetInfo")["targetInfo"]["browserContextId"]})
        c, up = Quest(page, rig, o.keep), "window.sim && !sim.busy && document.getElementById('curtain').hidden"
        if not c.wait(up, 90):
            sys.exit("the page does not start: " + page.evaluate("()=>document.getElementById('how').textContent"))
        for _ in range(30):
            there = page.evaluate("()=>navigator.xr.isSessionSupported('immersive-vr').catch(()=>false)")
            if rig.s.instances:
                break
            time.sleep(.3)
        else:
            sys.exit("our own driver did not answer, so nothing is started: there may be a real headset")
        print("on", page.evaluate("()=>sim.gpu"), power(), rig.s.app.decode(), flush=True)
        say = "()=>document.getElementById('say').textContent"
        c.ok("a headset is there", there)
        page.evaluate(HELPERS + ";delete sim.input.read")
        page.click("#vrOn")
        if o.other:
            time.sleep(4)
            c.ok("the page moves over to the other card", c.wait(up, 60) and page.evaluate("()=>sessionStorage.getItem('drone_vr')") == "on", page.evaluate("()=>sim.gpu"))
            c.ok("and says so", "PRESS VR ONCE MORE" in page.evaluate(say), page.evaluate(say))
            page.click("#vrOn")
        c.ok("VR: it starts", c.wait("sim.vr().vr.on", 20), page.evaluate(say))
        for part in () if o.other else [p for p in (look, menu, smash, rescue) if not o.parts or p.__name__ in o.parts]:
            try:
                part(c)
            except Exception as e:
                c.bad += 1
                print(f"BAD {part.__name__}: {str(e)[:300]}", flush=True)
        t = time.time()
        while rig.s.frames < 6 and time.time() - t < 30:  # a small chip takes its time before the first one
            time.sleep(.1)
        c.ok("pictures arrive", rig.s.frames > 5, f"{rig.s.frames}, {rig.s.texW} x {rig.s.texH}{f', after {time.time() - t:.0f} s' if o.other else ''}")
        rig.s.want = 2
        c.ok("quit in the headset: the page is as before", c.wait("!sim.vr().vr.on && !sim.finish.size && sim.input.source!=='HEADSET' && !document.body.classList.contains('worn')", 6), page.evaluate(say))
        rig.s.want = 0
        if not o.other:
            page.click("#vrOn")
            c.ok("and once more", c.wait("sim.vr().vr.on", 10))
        browser.close()
    c.bad += len(errors)
    print(*(f"error in the page: {e}" for e in dict.fromkeys(errors)), sep="\n") if errors else None
    print(f"{'all good' if not c.bad else f'{c.bad} bad'}, {time.time() - c.t0:.0f} s")
    sys.exit(bool(c.bad))


if __name__ == "__main__":
    main()
