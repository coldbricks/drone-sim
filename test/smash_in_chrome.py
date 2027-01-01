"""The physics on the real graphics card: every building has to stand by itself, lose something when a ball hits it, and stand again afterwards.
Needs Chrome and Playwright.  python test/smash_in_chrome.py [house castle ...] [--plain: without subgroups] [--many: twice as much room, as on a strong card]"""
import functools, http.server, subprocess, sys, tempfile, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
from whole_in_chrome import awake, power

HERE = Path(__file__).resolve().parent
FLAGS = ["--enable-gpu", "--ignore-gpu-blocklist", "--force_high_performance_gpu"]


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def main(only, plain, many=False):
    awake()
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
        subprocess.run(["node", "-e", f"import('esbuild').then(b=>b.build({{entryPoints:['test/smash_in_chrome.js'],bundle:true,format:'esm',target:'chrome120',outfile:{(Path(tmp) / 'page.js').as_posix()!r}}}))"], cwd=HERE.parent, check=True)
        (Path(tmp) / "index.html").write_text("<!doctype html><title>smash</title><script type=module src=page.js></script>", encoding="utf-8")
        server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=tmp))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        browser = p.chromium.launch(channel="chrome", headless=True, args=FLAGS)
        page, errors, bad = browser.new_page(), [], 0
        page.on("pageerror", lambda e: errors.append(str(e)))
        if many:
            page.add_init_script("globalThis.MANY = true")
        page.goto(f"http://127.0.0.1:{server.server_port}/")
        page.wait_for_function("()=>window.check")
        print("on", page.evaluate("(plain)=>start(plain)", plain), power())
        lost = page.evaluate("()=>alone()")
        bad += bool(lost)
        print("BAD" if lost else "ok ", "balls where nothing stands", *lost, sep="  ")
        print("     two of 36 tons", *page.evaluate("()=>met"), sep="  ")
        only, masts = [k for k in only if not k.startswith("mast.")], only
        for kind in only or ([] if masts else page.evaluate("()=>kinds")):
            r = page.evaluate("(k)=>check(k)", kind)
            wrong = [w for w, ok in {"does not come to rest": r["fast"] < .1, "breaks by itself": r["broke"] <= .002 * r["blocks"], "moves by itself": r["moved"] < .15 + .002 * r["tall"] + .15 * (kind == "woods"),  # what is tall gives a little under its own weight, and branches hang down
                                     "nothing breaks": r["down"] > 0 or r["cracks"] > .1 * r["blocks"],  # what is full of steel bars cracks and sags, and hangs on
                                     "numbers went bad": r["sound"], f"{r['skipped']} sit out": not r["skipped"], "something was shot away": r["most"] < 130, "does not go back up": r["back"] < .02, f"{r['burst']} joints burst around a ball that was there": r["burst"] <= .02 * r["blocks"] + 8, "does not stand in a street": r["street"] <= .004 * r["blocks"] and r["calm"] < .1 and r["walked"] < .15 + .002 * r["tall"]}.items() if not ok]
            bad += bool(wrong)
            print(f"{'ok ' if not wrong else 'BAD'} {kind:<11}{r['blocks']:>6} blocks, still after {r['still']:>3} steps, moved {r['moved'] * 100:.1f} cm, {r['down']:>5} down and {r['cracks']:>5} joints cracked or torn after a ball, {r['ms']:.1f} ms a step", *wrong, sep="  ")
        def back(kind, at=(0, 0)):
            """Set aside in the middle of it, and brought back. Gives what happened, and what is wrong with that."""
            r = page.evaluate("([k,at])=>aside(k,at)", [kind, at])
            return r, [w for w, ok in {"does not come back where it was": r["same"] < (2e-3 if at[0] else 1e-4), "same place in the memory": r["moved"] != 0, "nothing broke": r["broke"] > 0 or not r["of"], "jumps": r["jump"] < (8 if r["tipped"] else 3), "breaks when it is back": r["more"] <= 3 + .01 * r["broke"] + 1.5 * r["goes"] + 10 * min(r["tipped"], 6),  # some of it may have been falling anyway
                                     "numbers went bad": r["sound"], "forgets what is down": abs(r["down"] - r["downs"]) <= 3 + .02 * r["down"] + .25 * r["alone"]}.items() if not ok]
        for kind in only or ([] if masts else page.evaluate("()=>kinds")):
            r, wrong = back(kind)
            if wrong:  # no heap falls like the one before, and some stop just before another stone would have come loose: what is really wrong shows in two of three
                more = [back(kind)[1] for _ in range(2)]
                print(f"    {kind}: {', '.join(wrong)}. Twice more: {[', '.join(m) or 'fine' for m in more]}")
                wrong = [w for w in {*wrong, *more[0], *more[1]} if sum(w in m for m in (wrong, *more)) > 1]
            bad += bool(wrong)
            print(f"{'ok ' if not wrong else 'BAD'} {kind:<11} set aside at {r['still']:.2f} m/s and back: {r['broke']:>5} broke, {r['held']:>6} of {r['of']} joints hold, {r['same'] * 1000:.3f} mm off, {r['jump']:.2f} m/s more than from falling, {r['tipped']} fell, {r['more']} more broke (alone {r['goes']}), {r['down']} down and then {r['downs']}", *wrong, sep="  ")
        for kind in only or (() if masts else ("house", "tower", "castle")):  # miles from the middle of the frame, where the graphics card's numbers would be a millimeter coarse
            r, wrong = back(kind, (12000, -9000))
            if wrong:  # two of three, as above
                more = [back(kind, (12000, -9000))[1] for _ in range(2)]
                wrong = [w for w in {*wrong, *more[0], *more[1]} if sum(w in m for m in (wrong, *more)) > 1]
            bad += bool(wrong)
            print(f"{'ok ' if not wrong else 'BAD'} {kind:<11} nine miles away: {r['broke']:>5} broke, {r['held']:>6} of {r['of']} joints hold, {r['same'] * 1000:.3f} mm off, {r['jump']:.2f} m/s", *wrong, sep="  ")
        page.evaluate("()=>{ S.clear(); S.ground(new Float32Array(1024 * 1024), -128, -128, .25); }")
        for kind in [k for k in masts if k.startswith("mast.")] if masts else ("mast.guyed.48.g", "mast.guyed.90.b", "mast.guyed.210.b"):
            r = page.evaluate("([k,up])=>wired(k,up)", [kind, 2])
            bad += bool(r["wrong"])
            print(f"{'ok ' if not r['wrong'] else 'BAD'} {kind:<17} {r['n']:>4} pieces on {r['wires']:>2} wires: stands, and without one side its top lies at {r['fell']}", *r["wrong"], sep="  ")
        for kind, low in ([(k, 3) for k in only] if masts else [("house", 3), ("tower", 3), ("barn", 2.6)]):
            r = page.evaluate("([k,low])=>later(k,low)", [kind, low])
            wrong = [w for w, ok in {"never comes to rest": r["took"] <= 10, "does not fall": r["falls"][0] > .8 and r["starts"] < .13, "numbers went bad": r["sound"]}.items() if not ok]
            bad += bool(wrong)
            print(f"{'ok ' if not wrong else 'BAD'} {kind:<11} once the worst is over: {r['before']:>5} pieces of the heap move, {r['took']:.1f} s later {r['after']:>3}. Without its posts it starts to fall {r['starts'] * 1000:.0f} ms later than right after the blow", *wrong, sep="  ")
        browser.close()
        server.shutdown()
    print(*errors, sep="\n") if errors else None
    return 1 if bad or errors else 0


if __name__ == "__main__":
    sys.exit(main([a for a in sys.argv[1:] if not a.startswith("-")], "--plain" in sys.argv, "--many" in sys.argv))
