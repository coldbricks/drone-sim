"""Makes web/skins and src/skins.json: the photographed surfaces of what can be smashed, sharp from close up.

  python tools/skins.py [folder]     fetches what is missing into the folder (about 290 MB for all), then packs it. What is made already stays.
  python tools/skins.py --small [name ...]   makes web/surfaces out of them: half as sharp and much smaller. They come with the program, for whoever does not have web/skins.

Everything is public domain (CC0), from polyhaven.com and ambientcg.com, or worked out by own_skins.py. Each surface becomes three pictures: _c its color, _n which way it leans
(red, green) and how rough it is (blue), _h how high it is (red) and how much light gets into its corners (green).
Needs Pillow and numpy.
"""
import concurrent.futures as cf, io, json, sys, urllib.request, zipfile
from pathlib import Path
import numpy as np
from PIL import Image
from own_skins import OWN, make

HERE = Path(__file__).resolve().parent.parent
OUT = HERE / "web" / "skins"
SIZE = 2048
# our name: where it is from ("own": own_skins.py), how many meters wide and high the picture is, how deep its relief is in meters
SKINS = {
    "brick": ("red_brick", 1.4, 1.4, 0.011), "oldbrick": ("brick_wall_001", 2.6, 2.6, 0.013), "palebrick": ("brick_wall_02", 2.0, 2.0, 0.012),
    "concrete": ("concrete_wall_008", 2.7, 2.7, 0.004), "formed": ("concrete_layers_02", 2.0, 2.0, 0.008), "broken": ("gravel_embedded_concrete", 1.5, 1.5, 0.012),
    "rubble": ("concrete_debris", 2.0, 2.0, 0.05), "lumber": ("plywood", 0.9, 0.9, 0.002), "planks": ("raw_plank_wall", 1.87, 1.87, 0.006),
    "darkplanks": ("weathered_planks", 2.0, 2.0, 0.009), "osb": ("Chipboard004", 1.0, 1.0, 0.002), "siding": ("WoodSiding009", 2.8, 1.4, 0.022),
    "shingles": ("own", 2.0, 2.0, 0.0095), "bitumen": ("bitumen", 9.0, 9.0, 0.003), "plaster": ("beige_wall_001", 3.0, 3.0, 0.002),
    "ceiling": ("beige_wall_002", 3.0, 0.75, 0.002), "stones": ("stone_brick_wall_001", 2.5, 2.5, 0.045), "sandstone": ("sandstone_blocks_05", 3.0, 3.0, 0.035),
    "rock": ("rock_08", 1.5, 1.5, 0.03), "metal": ("blue_metal_plate", 2.5, 2.5, 0.002), "rust": ("rust_coarse_01", 2.2, 2.2, 0.002),
    "ribs": ("corrugated_iron_02", 2.7, 2.7, 0.022), "floor": ("wood_floor", 1.7, 1.7, 0.001), "tiles": ("floor_tiles_06", 3.0, 3.0, 0.002), "carpet": ("dirty_carpet", 0.6, 0.6, 0.004),
    "grass": ("Grass004", 1.4, 1.4, 0.02), "wool": ("own", 0.6, 0.6, 0.02),
}
AGENT = {"User-Agent": "Mozilla/5.0"}
get = lambda url: urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=90).read()


def fetch(source, folder):
    """The pictures of one surface, from ambientCG (names with a capital letter) or Poly Haven."""
    if folder.is_dir() and any(folder.glob("*.jpg")):
        return
    if source == "own":
        return
    folder.mkdir(parents=True, exist_ok=True)
    if source[0].isupper():
        with zipfile.ZipFile(io.BytesIO(get(f"https://ambientcg.com/get?file={source}_2K-JPG.zip"))) as z:
            for n in z.namelist():
                if n.lower().endswith(".jpg") and "/" not in n and ".." not in n:
                    (folder / n).write_bytes(z.read(n))
        return
    files = json.loads(get("https://api.polyhaven.com/files/" + source))
    for k in ("Diffuse", "nor_gl", "arm", "Displacement"):
        (folder / f"{k}.jpg").write_bytes(get(files[k]["2k"]["jpg"]["url"]))


def pack(name, folder):
    source, w, h, relief = SKINS[name]
    if source == "own":
        color, lean, rough, high, shut = make(name, SIZE, w)
        return keep(name, color, lean, rough, high, shut)
    find = lambda *ends: next(p for e in ends for p in folder.glob("*.jpg") if p.stem.endswith(e))
    read = lambda p, mode: np.asarray(Image.open(p).convert(mode).resize((SIZE, SIZE), Image.LANCZOS), np.float32) / 255
    color, lean, high = read(find("Diffuse", "_Color"), "RGB"), read(find("nor_gl", "NormalGL"), "RGB"), Image.open(find("Displacement"))
    high = np.asarray(high.convert("F") if high.mode in ("I", "I;16", "F") else high.convert("L"), np.float32)
    lo, hi = np.percentile(high, [0.5, 99.5])
    high = np.clip((high - lo) / max(hi - lo, 1e-6), 0, 1)
    high = np.asarray(Image.fromarray(high, "F").resize((SIZE, SIZE), Image.LANCZOS)).clip(0, 1)
    if (folder / "arm.jpg").exists():
        arm = read(folder / "arm.jpg", "RGB")
        shut, rough = arm[..., 0], arm[..., 1]
    else:
        shut = read(find("AmbientOcclusion"), "L") if any(p.stem.endswith("AmbientOcclusion") for p in folder.glob("*.jpg")) else np.ones((SIZE, SIZE), np.float32)
        rough = read(find("Roughness"), "L")
    return keep(name, color, lean, rough, high, shut)


def keep(name, color, lean, rough, high, shut):
    _, w, h, relief = SKINS[name]
    save = lambda end, a, q, sub: Image.fromarray((a.clip(0, 1) * 255 + 0.5).astype(np.uint8)).save(OUT / f"{name}{end}.jpg", quality=q, subsampling=sub)
    save("_c", color, 90, 2)
    save("_n", np.dstack([lean[..., 0], lean[..., 1], rough]), 90, 0)
    save("_h", np.dstack([high, shut, np.zeros_like(high)]), 90, 0)
    linear = np.where(color <= 0.04045, color / 12.92, ((color + 0.055) / 1.055) ** 2.4)
    return {"name": name, "w": w, "h": h, "relief": relief, "mean": [round(float(x), 4) for x in linear.reshape(-1, 3).mean(0)], "rough": round(float(rough.mean()), 3)}


def small(file):
    out = HERE / "web" / "surfaces" / f"{file.stem}.avif"
    Image.open(file).convert("RGB").resize((SIZE // 2, SIZE // 2), Image.LANCZOS).save(out, quality=52 if file.stem.endswith("_c") else 42, subsampling="4:2:0" if file.stem.endswith("_c") else "4:4:4", speed=3)
    return out.stat().st_size


if __name__ == "__main__":
    if "--small" in sys.argv:
        (HERE / "web" / "surfaces").mkdir(exist_ok=True)
        some = [n for n in sys.argv[1:] if n in SKINS] or SKINS  # only these, or all
        with cf.ThreadPoolExecutor(8) as p:
            sizes = list(p.map(small, [OUT / f"{n}{end}.jpg" for n in some for end in ("_c", "_n", "_h")]))
        sys.exit(print(len(sizes), "pictures,", round(sum(sizes) / 1e6, 1), "MB in", HERE / "web" / "surfaces"))
    raw = Path(sys.argv[1]) if len(sys.argv) > 1 else HERE / "data" / "skins_raw"
    OUT.mkdir(parents=True, exist_ok=True)
    file = HERE / "src" / "skins.json"
    was = {d["name"]: d for d in json.loads(file.read_text(encoding="utf-8"))} if file.exists() else {}
    made = {n: was[n] for n, (_, w, h, relief) in SKINS.items() if n in was and (was[n]["w"], was[n]["h"], was[n]["relief"]) == (w, h, relief) and all((OUT / f"{n}{end}.jpg").exists() for end in ("_c", "_n", "_h"))}
    new = [n for n in SKINS if n not in made]
    with cf.ThreadPoolExecutor(8) as p:
        list(p.map(lambda n: fetch(SKINS[n][0], raw / SKINS[n][0]), new))
        made |= dict(zip(new, p.map(lambda n: pack(n, raw / SKINS[n][0]), new)))
    done = [made[n] for n in SKINS]
    file.write_text("[\n" + ",\n".join(" " + json.dumps(d) for d in done) + "\n]\n", encoding="utf-8", newline="\n")
    print(len(done), "surfaces,", round(sum(f.stat().st_size for f in OUT.glob("*.jpg")) / 1e6), "MB in", OUT)
