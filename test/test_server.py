"""The server, tried from outside: a copy of its own on another port, with a made-up key and an empty data folder.  python -m unittest discover test"""
import http.client, json, os, re, shutil, subprocess, sys, tempfile, time, unittest, urllib.error, urllib.parse, urllib.request
from pathlib import Path

import roads

HERE, PORT, KEY = Path(__file__).resolve().parent.parent, 8197, "made-up-key-for-the-test"
OURS = {"X-Drone-Sim": "1"}
SPOT = {"lat": 42.65, "lon": -73.76, "h": 90, "heading": 32}


def ask(method, path, body=None, headers=OURS, host=f"127.0.0.1:{PORT}"):
    c = http.client.HTTPConnection("127.0.0.1", PORT, timeout=8)
    c.putrequest(method, path, skip_host=True)
    data = body if isinstance(body, bytes) else json.dumps(body).encode() if body is not None else b""
    for k, v in {"Host": host, "Content-Length": len(data), **headers}.items():
        c.putheader(k, str(v))
    c.endheaders(data)
    r = c.getresponse()
    raw = r.read()
    c.close()
    try:
        return r.status, json.loads(raw)
    except ValueError:
        return r.status, raw


class Server(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.data, key = Path(cls.tmp.name) / "data", Path(cls.tmp.name) / "key.txt"
        key.write_text(KEY, encoding="utf-16")  # like the real one, saved by Notepad
        cls.server = subprocess.Popen([sys.executable, str(HERE / "server.py")], env={**os.environ, "DRONE_SIM_PORT": str(PORT), "DRONE_SIM_DATA": str(cls.data), "DRONE_SIM_KEY": str(key)})
        for _ in range(60):
            try:
                ask("GET", "/api/ping")
                return
            except OSError:
                time.sleep(.1)

    @classmethod
    def tearDownClass(cls):
        cls.server.kill()
        cls.server.wait()
        cls.tmp.cleanup()

    def test_store_of_sentences(self):
        """A voice as one long file: the list of words, and pieces of the sound."""
        self.assertIsNone(ask("GET", "/api/voice")[1]["bank"])
        for path in ("/api/voice?bank=1", "/api/voice?from=0&to=4"):
            self.assertIn(ask("GET", path)[0], (400, 404), path)
        store = self.data / "voice_bank"
        store.mkdir(parents=True)
        (store / "index.json").write_text('{"rate": 12000, "said": []}', encoding="utf-8")
        (store / "voice.raw").write_bytes(bytes(range(40)))
        self.assertIsInstance(ask("GET", "/api/voice")[1]["bank"], int)
        self.assertEqual(ask("GET", "/api/voice?bank=1"), (200, {"rate": 12000, "said": []}))
        self.assertEqual(ask("GET", "/api/voice?from=3&to=6"), (200, bytes(range(6, 12))))
        for bad in ("from=-1&to=4", "from=6&to=3", "from=0&to=99999999", "from=x&to=3", "from=0"):
            self.assertEqual(ask("GET", f"/api/voice?{bad}")[0], 400, bad)
        self.assertEqual(ask("GET", "/api/voice?bank=1", headers={})[0], 403)

    def test_voices_of_pilots(self):
        """More voices: one folder each, by a name that is a name and not a way to somewhere else."""
        self.assertEqual(ask("GET", "/api/voice")[1]["crew"], {})
        for name, n in (("pilot-1", 1), ("pilot-12", 2), ("sky", 4), ("somebody", 3)):
            store = self.data / "voice_bank" / name
            store.mkdir(parents=True)
            (store / "index.json").write_text('{"rate": 12000, "said": [%d]}' % n, encoding="utf-8")
            (store / "voice.raw").write_bytes(bytes([n]) * 40)
        (self.data / "voice_bank" / "pilot-3").mkdir()  # nothing in it
        crew = ask("GET", "/api/voice")[1]["crew"]
        self.assertEqual(list(crew), ["pilot-1", "pilot-12", "sky"])
        self.assertTrue(all(isinstance(t, int) for t in crew.values()))
        self.assertEqual(ask("GET", "/api/voice?bank=1&who=pilot-12"), (200, {"rate": 12000, "said": [2]}))
        self.assertEqual(ask("GET", "/api/voice?from=1&to=3&who=pilot-1"), (200, bytes([1]) * 4))
        for bad in ("somebody", "..", "pilot-1/..", "pilot-1%2f..", "pilot-123", "PILOT-1", "pilot-3"):
            for what in ("bank=1", "from=0&to=4"):
                self.assertIn(ask("GET", f"/api/voice?{what}&who={bad}")[0], (400, 404), bad)
        shutil.rmtree(self.data / "voice_bank")  # the next one begins without any

    def test_the_key_only_goes_to_our_own_page(self):
        self.assertEqual(ask("POST", "/api/session", headers={})[0], 403)  # another website cannot send this header without being asked first
        self.assertEqual(ask("POST", "/api/session", host="evil.example")[0], 403)
        self.assertEqual(ask("OPTIONS", "/api/session", headers={"Origin": "https://evil.example", "Access-Control-Request-Headers": "x-drone-sim"})[0], 501)  # and this is the asking
        self.assertEqual(ask("GET", "/api/session")[0], 404)
        status, r = ask("POST", "/api/session")
        self.assertEqual((status, r["key"]), (200, KEY))
        self.assertIsInstance(r["sounds"], list)  # the real sounds somebody put into web/sounds, or none

    def test_without_a_key_it_asks_for_one_and_keeps_it(self):
        with tempfile.TemporaryDirectory() as tmp:
            sys.path.insert(0, str(HERE))
            import server
            was, server.DATA, named = server.DATA, Path(tmp) / "data", os.environ.pop("DRONE_SIM_KEY", None)
            try:
                with self.assertRaises(server.Refused) as no:
                    server.session()
                self.assertEqual((no.exception.status, no.exception.need), (503, "key"))
                for bad in ("", "short", "with spaces in it, and long enough to be one", None):
                    with self.assertRaises(server.Refused):
                        server.put_key({"key": bad})
                server.put_key({"key": " " + "x" * 39 + "\n"})
                self.assertEqual(server.session()["key"], "x" * 39)
                (server.DATA / "key.txt").unlink()  # or it lies somewhere else, and one line says where
                (Path(tmp) / "mine.txt").write_text("y" * 39)
                (server.DATA / "key.path").write_text(f"{Path(tmp) / 'mine.txt'}\n")
                self.assertEqual(server.session()["key"], "y" * 39)
                os.environ["DRONE_SIM_KEY"] = str(Path(tmp) / "typo.txt")  # a file that is not there must not be in the way of a pasted key
                self.assertEqual(server.session()["key"], "y" * 39)
                (server.DATA / "key.path").unlink()
                with self.assertRaisesRegex(server.Refused, "names a file that is not there"):
                    server.session()
                server.put_key({"key": "z" * 39})
                self.assertEqual(server.session()["key"], "z" * 39)
                (Path(tmp) / "typo.txt").write_text("w" * 39)
                self.assertEqual(server.session()["key"], "w" * 39, "once it is there it counts")
            finally:
                os.environ.pop("DRONE_SIM_KEY", None)
                server.DATA = was
                if named:
                    os.environ["DRONE_SIM_KEY"] = named

    def test_another_website_gets_nowhere_however_it_writes_the_path(self):
        self.data.mkdir(exist_ok=True)
        use, month, plain = self.data / "usage.json", time.strftime("%Y-%m"), {"Content-Type": "text/plain"}
        use.write_text(json.dumps({month: 5}))
        def raw(method, path, headers, body=b"{}"):
            c = http.client.HTTPConnection("127.0.0.1", PORT, timeout=5)
            try:
                c.request(method, path, body, headers)
                return c.getresponse().status
            finally:
                c.close()
        for path in ("/api/session", "/%61pi/session", "/%61%70%69/session", "/a%70i/key", "/%61pi/areas", "/%61pi/models?name=x.glb"):
            self.assertEqual(raw("POST", path, plain), 403, path)
        self.assertEqual(raw("POST", "/", plain), 403)
        self.assertEqual(raw("GET", "/%61pi/areas", {}), 403)
        for origin in ("https://example.com", "null", f"http://127.0.0.1:{PORT + 1}"):
            self.assertEqual(raw("POST", "/api/session", {"X-Drone-Sim": "1", "Origin": origin}), 403, origin)
        self.assertEqual(json.loads(use.read_text())[month], 5)
        self.assertEqual(raw("POST", "/api/session", {"X-Drone-Sim": "1", "Origin": f"http://127.0.0.1:{PORT}"}), 200)
        for size in ("-1", "9999999999", "many"):
            self.assertIn(raw("POST", "/api/areas", {"X-Drone-Sim": "1", "Content-Length": size}, None), (400, 413), size)
        use.write_text("{}")

    def test_it_stops_before_google_would_send_a_bill(self):
        self.data.mkdir(exist_ok=True)
        use, month = self.data / "usage.json", time.strftime("%Y-%m")
        use.write_text(json.dumps({month: 899, "2020-01": 5000}))
        self.assertEqual(ask("POST", "/api/session")[1]["used"], 900)
        status, r = ask("POST", "/api/session")
        self.assertEqual(status, 429)
        self.assertNotIn("key", r)
        self.assertEqual(json.loads(use.read_text())[month], 900)
        use.write_text("{}")

    def test_the_window_for_vr(self):
        self.assertEqual(ask("POST", "/api/vr", headers={})[0], 403)  # no other website can open it. Never ask with our own header here: that opens a real one
        sys.path.insert(0, str(HERE))
        import server
        if sys.platform != "win32":
            return
        opened, was = [], server.subprocess.Popen
        server.subprocess.Popen = lambda args, **k: opened.append(args)
        try:
            server.show(vr=True)
            server.show()
            server.show(vr=True, plain=True)
        finally:
            server.subprocess.Popen = was
        if len(opened) == 3:  # else there is neither Chrome nor Edge on this computer
            vr, plain, free = opened
            self.assertIn("--app=http://127.0.0.1:8107/?vr", [re.sub(r":\d+/", ":8107/", a) for a in vr])
            self.assertIn("--app=http://127.0.0.1:8107/?vr&open", [re.sub(r":\d+/", ":8107/", a) for a in free])  # whoever flies without Google does so in there, too
            self.assertIn("--no-sandbox", vr)
            rule = next(a for a in vr if a.startswith("--host-resolver-rules="))
            self.assertTrue(rule.startswith("--host-resolver-rules=MAP * ~NOTFOUND"), "it finds no other computer")
            self.assertEqual(re.findall(r"EXCLUDE ([^,]+)", rule), ["127.0.0.1", "localhost", "tile.googleapis.com"])
            self.assertTrue(any(a.startswith("--user-data-dir=") and a.endswith("chrome-vr") for a in vr), "a profile of its own")
            self.assertTrue(any(a.startswith("--app=http://127.0.0.1:") for a in vr), "and only our page")
            self.assertNotIn("--no-sandbox", plain)

    def test_nothing_outside_the_page_can_be_read(self):
        for path in ("/../package.json", "/%2e%2e/package.json", "/..%2fpackage.json", "/..%5cpackage.json", "/scope/../../drone_sim/package.json", "/scope/%2e%2e/%2e%2e/drone_sim/package.json",
                     "/models/..%2f..%2fkey.txt", "/models/../areas.json", "/C:/Windows/win.ini", "//C:/Windows/System32/drivers/etc/hosts", "/data/usage.json", "/server.py", "/%00", "/web/index.html"):
            self.assertIn(ask("GET", path)[0], (400, 404), path)
        status, page = ask("GET", "/")
        self.assertEqual(status, 200)
        self.assertNotIn(KEY.encode(), page)

    def test_a_path_never_leads_to_another_computer(self):
        import server
        went, was = [], server.Path.resolve
        server.Path.resolve = lambda self, *a, **k: went.append(str(self)) or was(self, *a, **k)
        try:
            for path in ("/\\\\192.0.2.1\\share\\a.png", "//192.0.2.1/share/a.png", "/models/\\\\192.0.2.1\\share\\a.glb", "/skins/\\\\192.0.2.1\\share\\a.jpg", "/C:/a.png", "/app.js:other"):
                self.assertIsNone(server.page_file(path), path)
            self.assertEqual(went, [], "it did not even look")
            self.assertIsNotNone(server.page_file("/index.html"))
        finally:
            server.Path.resolve = was
        self.assertEqual(ask("GET", "/%5c%5c192.0.2.1%5cshare%5ca.png")[0], 404)

    def test_our_pictures_are_not_for_other_websites(self):
        for site, mode, dest, status in (("cross-site", "no-cors", "image", 403), ("same-site", "no-cors", "script", 403), ("cross-site", "navigate", "iframe", 403), ("cross-site", "navigate", "document", 200), ("none", "navigate", "document", 200), ("same-origin", "no-cors", "image", 200)):
            self.assertEqual(ask("GET", "/index.html", headers={"Sec-Fetch-Site": site, "Sec-Fetch-Mode": mode, "Sec-Fetch-Dest": dest})[0], status, (site, mode, dest))

    def test_surfaces_are_the_sharp_ones_or_the_small_ones(self):
        with tempfile.TemporaryDirectory() as tmp:
            sys.path.insert(0, str(HERE))
            import server
            was, server.ROOTS, web = server.ROOTS, {"/": Path(tmp)}, Path(tmp).resolve()
            try:
                for name in ("surfaces/brick_c.avif", "surfaces/rock_c.avif", "skins/rock_c.jpg"):
                    (web / name).parent.mkdir(exist_ok=True)
                    (web / name).write_bytes(b"x")
                self.assertEqual(server.page_file("/skins/brick_c.jpg"), web / "surfaces" / "brick_c.avif")
                self.assertEqual(server.page_file("/skins/rock_c.jpg"), web / "skins" / "rock_c.jpg")
                self.assertIsNone(server.page_file("/skins/nothing.jpg"))
                self.assertIsNone(server.page_file("/skins/../../brick_c.txt"))
            finally:
                server.ROOTS = was
        self.assertEqual(ask("GET", "/skins/brick_c.jpg")[0], 200)

    def test_an_area_keeps_its_light(self):
        seen = {"azimuth": 211, "height": 52, "veil": [.0081, .0164, .0414], "white": [.98, 1.02, .87], "expose": 1.39}
        for given, kept in (("photo", "photo"), ("now", "now"), ("night", "night"), (490, 490), (1440, 1440), (0, 0), ("noon", "photo"), (-5, "photo"), (True, "photo"), (None, "photo"), ([1], "photo")):
            status, a = ask("POST", "/api/areas", {"name": "Light", "start": SPOT, "light": given, "photo": seen})
            self.assertEqual((status, a["light"]), (200, kept), given)
            self.assertNotIn("photo", a, "nothing that was read off Google's pictures is kept")
        for x in ask("GET", "/api/areas")[1]["areas"]:
            if x["name"] == "Light":
                ask("DELETE", "/api/areas/" + x["id"])

    def test_areas_are_kept_changed_and_deleted(self):
        first = ask("GET", "/api/areas")[1]["areas"]
        self.assertTrue(first)
        status, a = ask("POST", "/api/areas", {"name": "  My   Yard ", "start": SPOT, "rings": [SPOT] * 3, "models": [], "layers": ["scope", "evil"], "night": 1, "best": 12.5, "junk": "x"})
        self.assertEqual((status, a["id"], a["name"], a["layers"], a["light"], len(a["rings"])), (200, "my-yard", "My Yard", ["scope"], "night", 3))
        self.assertNotIn("junk", a)
        self.assertEqual(ask("POST", "/api/areas", {**a, "id": None})[1]["id"], "my-yard-2")  # the same name twice does not overwrite
        self.assertEqual(ask("POST", "/api/areas", {**a, "name": "Garden"})[1]["id"], "my-yard")  # a new name for the same area does
        self.assertEqual(len(ask("GET", "/api/areas")[1]["areas"]), len(first) + 2)
        self.assertEqual(ask("DELETE", "/api/areas/my-yard")[0], 200)
        self.assertEqual(ask("DELETE", "/api/areas/my-yard")[0], 404)
        self.assertEqual(json.loads((self.data / "areas.json").read_text(encoding="utf-8"))["deleted"][0]["name"], "Garden")
        ask("DELETE", "/api/areas/my-yard-2")

    def test_nonsense_is_refused_and_changes_nothing(self):
        before = ask("GET", "/api/areas")[1]
        for bad in (b"{", b"[]", b"null", {"name": "", "start": SPOT}, {"name": "x"}, {"name": "x", "start": {"lat": 95, "lon": 0, "h": 0}}, {"name": "x", "start": {**SPOT, "h": "high"}}, {"name": "x", "start": SPOT, "rings": [1]},
                    {"name": "x", "start": SPOT, "rings": 7}, {"name": "x", "start": SPOT, "models": [{**SPOT, "file": "../../key.glb"}]}):
            self.assertEqual(ask("POST", "/api/areas", bad)[0], 400, bad)
        self.assertEqual(ask("GET", "/api/areas")[1], before)

    def test_own_models(self):
        glb = b"glTF" + bytes(60)
        self.assertEqual(ask("POST", "/api/models?name=house.glb", b"MZ" + bytes(60))[0], 400)
        self.assertEqual(ask("POST", "/api/models?name=house.exe", glb)[0], 400)
        self.assertEqual(ask("POST", "/api/models?name=..%2F..%2Fmy%20house%3C1%3E.glb", glb)[1]["file"], "my house_1_.glb")
        self.assertEqual(ask("POST", "/api/models?name=my%20house%3C1%3E.glb", glb)[1]["file"], "my house_1_.glb")  # the same file again
        self.assertEqual(ask("POST", "/api/models?name=my%20house%3C1%3E.glb", glb + b"new")[1]["file"], "my house_1_ (2).glb")  # another one with the same name
        self.assertEqual(ask("GET", "/models/my%20house_1_.glb"), (200, glb))
        self.assertEqual([p.name for p in Path(self.tmp.name).rglob("*.glb") if p.parent.name != "models"], [])

    def test_own_drones(self):
        self.assertEqual(ask("GET", "/api/drones")[1], {"now": None, "drones": []})
        eye = {"lo": [-.1, 0, .1], "hi": [.1, .1, .3], "at": [0, .05, .15]}
        status, r = ask("POST", "/api/drones", {"now": "mine.glb", "drones": [{"file": "mine.glb", "size": .55, "turn": 90, "eye": eye, "junk": 1}, {"file": "other.glb", "size": 99, "turn": "x", "eye": {"lo": [1]}}]})
        self.assertEqual((status, r), (200, {"now": "mine.glb", "kind": "mini", "drones": [{"file": "mine.glb", "size": .55, "turn": 90, "eye": eye}, {"file": "other.glb", "size": .5, "turn": 0}]}))
        self.assertEqual(ask("GET", "/api/drones")[1], r)
        for bad in ({"drones": [{"file": "../../key.txt"}]}, {"drones": [{"file": "a/b.glb"}]}, {"drones": [{}]}):
            self.assertEqual(ask("POST", "/api/drones", bad)[0], 400, bad)
        self.assertEqual(ask("GET", "/api/drones")[1], r)
        self.assertEqual(ask("POST", "/api/drones", {"now": "gone.glb", "drones": []})[1], {"now": None, "kind": "mini", "drones": []})
        mine = {"file": "mine.glb", "size": .5, "turn": 0, "like": "racer"}
        self.assertEqual(ask("POST", "/api/drones", {"kind": "mach", "drones": [mine]})[1], {"now": None, "kind": "mach", "drones": [mine]})
        self.assertEqual(ask("POST", "/api/drones", {"kind": "<b>", "drones": [{**mine, "like": "../x"}]})[1], {"now": None, "kind": "mini", "drones": [{"file": "mine.glb", "size": .5, "turn": 0}]})

    def test_only_the_bridges_of_a_square(self):
        ways = [{"id": 1, "kind": "motorway", "pts": [[-73.75, 42.65], [-73.75, 42.651]], "bridge": 1}, {"id": 2, "kind": "primary", "pts": [[-73.75, 42.65], [-73.75, 42.651]]}, {"id": 3, "kind": "primary", "pts": [[-73.75, 42.65], [-73.75, 42.651]], "bridge": 1, "tunnel": 1}]
        (self.data / "roads").mkdir(parents=True, exist_ok=True)
        (self.data / "roads" / "2132_-3688.json").write_text(json.dumps({"version": roads.VERSION, "at": round(time.time()), "counted": True, "ways": ways, "signs": []}), encoding="utf-8")
        self.assertEqual(ask("GET", "/api/spans?row=2132&col=-3688"), (200, ways[:1]))
        self.assertEqual(ask("GET", "/api/spans?row=nowhere&col=0")[0], 400)

    def test_a_service_that_hangs_up_is_told_and_nobody_waits_forever(self):
        import server
        page, was = server.Page.__new__(server.Page), server.Page.route
        page.headers, page.close_connection = {"Host": f"127.0.0.1:{server.PORT}", "X-Drone-Sim": "1"}, False
        try:
            for wrong, status in ((http.client.RemoteDisconnected("Remote end closed connection without response"), 502), (ConnectionResetError(10054, "reset"), 502), (http.client.IncompleteRead(b"half"), 502),
                                  (urllib.error.URLError("no net"), 502), (TimeoutError(), 504), (ValueError("no number"), 400), (server.Refused(404, "Not here"), 404)):
                def route(self, body):
                    raise wrong
                server.Page.route = route
                code, body = page.reply()
                self.assertEqual(code, status, wrong)
                self.assertTrue(body["error"])
        finally:
            server.Page.route = was

    def test_a_short_link_only_leads_to_google(self):
        import server
        go = server.OnlyGoogle()
        ask = urllib.request.Request("https://maps.app.goo.gl/x")
        self.assertEqual(go.redirect_request(ask, None, 302, "", {}, "https://www.google.com/maps/@42,-73").full_url, "https://www.google.com/maps/@42,-73")
        for url in ("http://192.168.1.1/", "http://169.254.169.254/latest", "https://example.com/google.com", "https://google.com.example.com/", "http://127.0.0.1:8107/api/key"):
            with self.assertRaises(server.Refused, msg=url):
                go.redirect_request(ask, None, 302, "", {}, url)

    def test_places_without_the_internet(self):
        find = lambda q: ask("GET", "/api/find?q=" + urllib.parse.quote(q, safe=""))
        self.assertEqual(find("42.6487, -73.7613")[1]["lat"], 42.6487)
        self.assertEqual(find("https://www.google.com/maps/place/Twin+Bridges/@42.79,-73.76,500m/data=!3m1!4b1!8m2!3d42.7916!4d-73.7616")[1], {"lat": 42.7916, "lon": -73.7616, "name": "Twin Bridges"})
        self.assertEqual(find("https://earth.google.com/web/@42.65,-73.76,50a,300d")[1]["lon"], -73.76)
        self.assertEqual(find("https://evil.example/@42.65,-73.76")[0], 400)
        self.assertEqual(find("95.0, 10.0")[0], 400)


if __name__ == "__main__":
    unittest.main()
