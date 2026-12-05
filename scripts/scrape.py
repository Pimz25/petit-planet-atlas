#!/usr/bin/env python3
"""Scrape the Petit Planet wiki clothing table into public/data/clothing.json.

Usage:
    python3 scripts/scrape.py              # fetch the live page
    python3 scripts/scrape.py --html FILE  # parse a saved copy (offline)

Makes exactly one request to the wiki. Prints a diff against the previous
clothing.json so changes on the wiki are easy to review.
"""
from __future__ import annotations

import argparse
import html
import json
import re
import sys
import time
import urllib.request
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path

SOURCE_URL = "https://petitplanetwiki.net/clothing/"
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "data" / "clothing.json"
USER_AGENT = "PetitPlanetWardrobe/1.0 (fan-made static site; weekly refresh)"

KNOWN_SLOTS = {
    "One-Pieces", "Tops", "Bottoms", "Costumes", "Socks", "Footwear", "Headwear",
    "Accessories", "Face Accessory", "Back Accessory", "Hand Accessory", "Hairstyle",
    "Eyes", "Eye Style", "Brows", "Eye Color", "Hair Color", "Skin Tone",
}
KNOWN_STYLES = {
    "Youthful", "Romantic", "Playful", "Sporty", "Cool", "Classic",
    "Professional", "Fancy", "Artistic",
}
KNOWN_QUALITY = {"Purple", "Gray", "Green", "Gold"}
PLACEHOLDERS = {"pending in-game", "no price yet", "-", "–", "—", ""}
COLOR_ALIASES = {"Grey": "Gray"}
SWATCH_SLOTS = {"Hair Color", "Eye Color", "Skin Tone"}
IMAGE_CACHE = ROOT / "scripts" / "image-cache.json"
ITEMS_DIR = ROOT / "public" / "items"
THUMB_MAX = 256  # px, longest side of the self-hosted copy


class TableParser(HTMLParser):
    """Collects every <tr data-filter-row> as a dict of attrs + cell texts + img."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.rows: list[dict] = []
        self._row: dict | None = None
        self._cell: list[str] | None = None

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "tr" and "data-filter-row" in a:
            self._row = {"attrs": a, "cells": [], "img": None}
        elif self._row is not None:
            if tag == "td":
                self._cell = []
            elif tag == "img" and self._cell is not None and self._row["img"] is None:
                self._row["img"] = a.get("src")

    def handle_endtag(self, tag):
        if self._row is None:
            return
        if tag == "td" and self._cell is not None:
            self._row["cells"].append(" ".join("".join(self._cell).split()))
            self._cell = None
        elif tag == "tr":
            self.rows.append(self._row)
            self._row = None

    def handle_data(self, data):
        if self._cell is not None:
            self._cell.append(data)


def clean(value: str | None) -> str | None:
    if value is None:
        return None
    value = html.unescape(value).strip()
    return None if value.lower() in PLACEHOLDERS else value


def split_list(value: str | None) -> list[str]:
    value = clean(value)
    if not value:
        return []
    return [v.strip() for v in value.split(";") if clean(v)]


def dedupe(values) -> list[str]:
    out: list[str] = []
    for v in values:
        if v not in out:
            out.append(v)
    return out


def swatch_color(im, slot: str) -> str | None:
    """Representative colour of a hair/eye/skin swatch card."""
    import colorsys
    from collections import Counter

    small = im.copy()
    small.thumbnail((96, 96))
    counts: Counter = Counter()
    for r, g, b, a in pixels_of(small):
        if a < 200:
            continue
        _, l, sat = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
        # hair/eye cards have a dark frame and a grey checker background:
        # keep only clearly coloured pixels
        if slot != "Skin Tone" and (sat < 0.22 or l < 0.12 or l > 0.92):
            continue
        counts[(r // 12 * 12, g // 12 * 12, b // 12 * 12)] += 1
    if not counts:
        return None
    (r, g, b), _ = counts.most_common(1)[0]
    return hex_of(min(r + 6, 255), min(g + 6, 255), min(b + 6, 255))


def pixels_of(im):
    return im.get_flattened_data() if hasattr(im, "get_flattened_data") else im.getdata()


def hex_of(r: int, g: int, b: int) -> str:
    return f"#{r:02x}{g:02x}{b:02x}"


def palette_of(im) -> list[str]:
    """Up to 3 main colours of an item icon, biggest area first.

    Median-cut clustering (so gradients and shading count as one colour);
    near-black outline pixels are ignored unless the item really is dark.
    """
    import colorsys
    from PIL import Image

    small = im.copy()
    small.thumbnail((96, 96))
    opaque = [(r, g, b) for r, g, b, a in pixels_of(small) if a >= 200]
    if not opaque:
        return []
    outline = [p for p in opaque if colorsys.rgb_to_hls(*(v / 255 for v in p))[1] < 0.13]
    body = opaque if len(outline) > 0.4 * len(opaque) else [p for p in opaque if p not in set(outline)] or opaque
    strip = Image.new("RGB", (len(body), 1))
    strip.putdata(body)
    q = strip.quantize(colors=8, method=Image.Quantize.MEDIANCUT)
    pal = q.getpalette() or []
    counts = sorted(((n, i) for n, i in q.getcolors() or []), reverse=True)
    total = len(body)
    clusters: list[list] = []  # [r, g, b, n]
    for n, i in counts:
        rgb = pal[i * 3:i * 3 + 3]
        for c in clusters:
            if sum((x - y) ** 2 for x, y in zip(rgb, c[:3])) < 2600:
                c[3] += n
                break
        else:
            clusters.append([*rgb, n])
    clusters.sort(key=lambda c: -c[3])
    return [hex_of(*c[:3]) for c in clusters if c[3] >= 0.07 * total][:3]


def strip_disc(im):
    """Some icons sit on an opaque round backdrop: make it transparent.

    Detected when the middle of all four edges is opaque and the same colour
    (an item drawn to the edge never is); the backdrop is flood-filled from
    there, and its soft rim (same colour, partly transparent) is cleared too.
    """
    from PIL import ImageDraw

    W, H = im.size
    pts = [(1, H // 2), (W - 2, H // 2), (W // 2, 1), (W // 2, H - 2)]
    px = [im.getpixel(p) for p in pts]
    if any(p[3] < 250 for p in px):
        return im
    ref = px[0]
    if any(sum(abs(a - b) for a, b in zip(p[:3], ref[:3])) > 12 for p in px):
        return im
    im = im.copy()
    for p in pts:
        if im.getpixel(p)[3]:
            ImageDraw.floodfill(im, p, (0, 0, 0, 0), thresh=22)
    data = [
        (0, 0, 0, 0) if a < 255 and sum(abs(c - r) for c, r in zip((cr, cg, cb), ref[:3])) < 40 else (cr, cg, cb, a)
        for cr, cg, cb, a in im.getdata()
    ]
    im.putdata(data)
    return im


def process_image(data: bytes, item: dict) -> dict:
    """Crop to the visible pixels, save a small self-hosted copy, measure it."""
    import io
    from PIL import Image

    im = strip_disc(Image.open(io.BytesIO(data)).convert("RGBA"))
    W, H = im.size
    bbox = im.getchannel("A").point(lambda a: 255 if a > 24 else 0).getbbox() or (0, 0, W, H)
    crop = im.crop(bbox)
    crop.thumbnail((THUMB_MAX, THUMB_MAX), Image.LANCZOS)
    ITEMS_DIR.mkdir(parents=True, exist_ok=True)
    name = f"{item['id']}.webp"
    crop.save(ITEMS_DIR / name, "WEBP", quality=80, method=4)
    entry = {
        "file": f"items/{name}",
        "aspect": round(crop.width / crop.height, 3),
        "palette": palette_of(crop),
    }
    if item["slot"] in SWATCH_SLOTS:
        entry["swatch"] = swatch_color(im, item["slot"])
    return entry


def add_images(items: list[dict], seed_dir: Path | None = None) -> None:
    """Attach self-hosted thumbnails, aspect ratio, palette and swatch to items.

    Results are cached by image URL in scripts/image-cache.json, so only new
    or changed images are downloaded on the weekly run.
    """
    try:
        import PIL  # noqa: F401
    except ImportError:
        print("warn: Pillow not installed; skipping images (pip install pillow)", file=sys.stderr)
        return
    cache = json.loads(IMAGE_CACHE.read_text()) if IMAGE_CACHE.exists() else {}
    fetched = 0
    for it in items:
        url = it["image"]
        if not url:
            continue
        entry = cache.get(url)
        if not entry or not (ROOT / "public" / entry["file"]).exists():
            seed = seed_dir / f"{it['id']}.webp" if seed_dir else None
            try:
                if seed and seed.exists():
                    data = seed.read_bytes()
                else:
                    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
                    with urllib.request.urlopen(req, timeout=30) as resp:
                        data = resp.read()
                    fetched += 1
                    time.sleep(0.3)  # be gentle with the wiki's image host
                entry = process_image(data, it)
            except Exception as e:  # noqa: BLE001 - one bad image must not stop the run
                print(f"warn: image failed for {it['name']}: {e}", file=sys.stderr)
                continue
            cache[url] = entry
        it["thumb"] = entry["file"]
        it["aspect"] = entry["aspect"]
        it["palette"] = entry["palette"]
        if entry.get("swatch"):
            it["swatch"] = entry["swatch"]
    # drop thumbnails for items that left the wiki
    keep = {Path(cache[i["image"]]["file"]).name for i in items if i["image"] in cache}
    for f in ITEMS_DIR.glob("*.webp"):
        if f.name not in keep:
            f.unlink()
    live = {i["image"] for i in items}
    cache = {k: v for k, v in cache.items() if k in live}
    IMAGE_CACHE.write_text(json.dumps(cache, indent=1, sort_keys=True) + "\n")
    print(f"images: {fetched} downloaded, {len(keep)} thumbnails")


def slugify(name: str) -> str:
    s = name.lower().replace("&", "and")
    s = re.sub(r"['.’]", "", s)
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s


def parse(page: str) -> list[dict]:
    p = TableParser()
    p.feed(page)
    items, seen = [], {}
    for r in p.rows:
        cells = r["cells"]
        if len(cells) < 7:
            print(f"warn: skipping short row {cells}", file=sys.stderr)
            continue
        name, slot, style, set_, colors, source, price = cells[:7]
        img = r["img"]
        if img:
            item_id = Path(img.split("?")[0]).stem
        else:
            item_id = slugify(name)
        # keep ids unique (same name may appear in two slots)
        if item_id in seen:
            seen[item_id] += 1
            item_id = f"{item_id}-{slugify(slot)}"
        else:
            seen[item_id] = 1
        attrs = r["attrs"]
        items.append({
            "id": item_id,
            "name": html.unescape(name).strip(),
            "slot": slot.strip(),
            "styles": split_list(attrs.get("data-style") or style),
            "set": clean(set_),
            "colors": dedupe(COLOR_ALIASES.get(c, c) for c in split_list(attrs.get("data-colors") or colors)),
            "source": clean(source),
            "price": clean(price),
            "quality": clean(attrs.get("data-quality")),
            "image": img,
        })
    return items


def validate(items: list[dict]) -> list[str]:
    problems = []
    for it in items:
        if it["slot"] not in KNOWN_SLOTS:
            problems.append(f"unknown slot {it['slot']!r} ({it['name']})")
        for s in it["styles"]:
            if s not in KNOWN_STYLES:
                problems.append(f"unknown style {s!r} ({it['name']})")
        if it["quality"] and it["quality"] not in KNOWN_QUALITY:
            problems.append(f"unknown quality {it['quality']!r} ({it['name']})")
    ids = [it["id"] for it in items]
    if len(ids) != len(set(ids)):
        problems.append("duplicate ids")
    return problems


def diff(old: list[dict], new: list[dict]) -> None:
    o = {i["id"]: i for i in old}
    n = {i["id"]: i for i in new}
    added = sorted(set(n) - set(o))
    removed = sorted(set(o) - set(n))
    changed = sorted(k for k in set(o) & set(n) if o[k] != n[k])
    print(f"diff: +{len(added)} added, -{len(removed)} removed, ~{len(changed)} changed")
    for k in added[:30]:
        print(f"  + {n[k]['name']} ({n[k]['slot']})")
    for k in removed[:30]:
        print(f"  - {o[k]['name']} ({o[k]['slot']})")
    for k in changed[:30]:
        fields = [f for f in n[k] if o[k].get(f) != n[k].get(f)]
        print(f"  ~ {n[k]['name']}: {', '.join(fields)}")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--html", help="parse a saved HTML file instead of fetching")
    ap.add_argument("--no-images", action="store_true", help="skip image download/processing")
    ap.add_argument("--seed-dir", help="folder of already-downloaded {id}.webp files (dev only)")
    args = ap.parse_args()

    if args.html:
        page = Path(args.html).read_text(encoding="utf-8")
    else:
        req = urllib.request.Request(SOURCE_URL, headers={"User-Agent": USER_AGENT})
        with urllib.request.urlopen(req, timeout=60) as resp:
            page = resp.read().decode("utf-8")

    items = parse(page)
    if not args.no_images:
        add_images(items, Path(args.seed_dir) if args.seed_dir else None)
    problems = validate(items)
    for pr in problems:
        print("warn:", pr, file=sys.stderr)
    if len(items) < 100:
        print(f"error: only {len(items)} items parsed; page layout may have changed", file=sys.stderr)
        return 1

    old_items = []
    if OUT.exists():
        old_items = json.loads(OUT.read_text(encoding="utf-8")).get("items", [])
    diff(old_items, items)

    if old_items == items:
        print("no changes; clothing.json left untouched")
        return 0

    OUT.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "source": SOURCE_URL,
        "scrapedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "count": len(items),
        "items": items,
    }
    OUT.write_text(json.dumps(payload, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"wrote {len(items)} items to {OUT.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
