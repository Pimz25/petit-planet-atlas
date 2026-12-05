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
SWATCH_CACHE = ROOT / "scripts" / "swatch-cache.json"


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


def dominant_color(data: bytes, slot: str) -> str | None:
    """Pick the representative colour of a hair/eye/skin swatch image."""
    try:
        from PIL import Image  # optional dependency
    except ImportError:
        return None
    import colorsys
    import io
    from collections import Counter

    im = Image.open(io.BytesIO(data)).convert("RGBA")
    im.thumbnail((96, 96))
    counts: Counter = Counter()
    pixels = im.get_flattened_data() if hasattr(im, "get_flattened_data") else im.getdata()
    for r, g, b, a in pixels:
        if a < 200:
            continue
        h, l, sat = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
        if slot != "Skin Tone":
            # hair/eye cards have a dark frame and a grey checker background:
            # keep only clearly coloured pixels
            if sat < 0.22 or l < 0.12 or l > 0.92:
                continue
        counts[(r // 12 * 12, g // 12 * 12, b // 12 * 12)] += 1
    if not counts:
        return None
    (r, g, b), _ = counts.most_common(1)[0]
    return f"#{min(r + 6, 255):02x}{min(g + 6, 255):02x}{min(b + 6, 255):02x}"


def add_swatches(items: list[dict]) -> None:
    cache = json.loads(SWATCH_CACHE.read_text()) if SWATCH_CACHE.exists() else {}
    fetched = 0
    for it in items:
        if it["slot"] not in SWATCH_SLOTS or not it["image"]:
            continue
        url = it["image"]
        if url not in cache:
            req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            try:
                with urllib.request.urlopen(req, timeout=30) as resp:
                    colour = dominant_color(resp.read(), it["slot"])
            except OSError as e:
                print(f"warn: swatch fetch failed for {it['name']}: {e}", file=sys.stderr)
                continue
            fetched += 1
            if colour is None:
                continue
            cache[url] = colour
            time.sleep(1)  # be gentle with the wiki's image host
        it["swatch"] = cache[url]
    if fetched:
        SWATCH_CACHE.write_text(json.dumps(cache, indent=1, sort_keys=True) + "\n")
        print(f"swatches: fetched {fetched} new images")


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
    ap.add_argument("--no-swatches", action="store_true", help="skip hair/eye/skin colour sampling")
    args = ap.parse_args()

    if args.html:
        page = Path(args.html).read_text(encoding="utf-8")
    else:
        req = urllib.request.Request(SOURCE_URL, headers={"User-Agent": USER_AGENT})
        with urllib.request.urlopen(req, timeout=60) as resp:
            page = resp.read().decode("utf-8")

    items = parse(page)
    if not args.no_swatches:
        add_swatches(items)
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
