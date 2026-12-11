#!/usr/bin/env python3
"""Fetch four sprite variations per contestant using known wiki naming patterns.

This avoids hammering the wiki's gallery API. The wiki's imageinfo API is used to
resolve local thumbnail URLs, then the images are downloaded into public/assets.
"""
from __future__ import annotations

import json
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "assets" / "sprites"
API = "https://danganronpa.fandom.com/api.php"

CHARACTERS = [
    ("Makoto Naegi", "makoto-naegi"),
    ("Kyoko Kirigiri", "kyoko-kirigiri"),
    ("Aoi Asahina", "aoi-asahina"),
    ("Byakuya Togami", "byakuya-togami"),
    ("Celestia Ludenberg", "celestia-ludenberg"),
    ("Chihiro Fujisaki", "chihiro-fujisaki"),
    ("Mondo Owada", "mondo-owada"),
    ("Kiyotaka Ishimaru", "kiyotaka-ishimaru"),
    ("Sakura Ogami", "sakura-ogami"),
    ("Toko Fukawa", "toko-fukawa"),
    ("Hajime Hinata", "hajime-hinata"),
    ("Chiaki Nanami", "chiaki-nanami"),
    ("Nagito Komaeda", "nagito-komaeda"),
    ("Gundham Tanaka", "gundham-tanaka"),
    ("Ibuki Mioda", "ibuki-mioda"),
    ("Mikan Tsumiki", "mikan-tsumiki"),
    ("Fuyuhiko Kuzuryu", "fuyuhiko-kuzuryu"),
    ("Peko Pekoyama", "peko-pekoyama"),
    ("Sonia Nevermind", "sonia-nevermind"),
    ("Kazuichi Soda", "kazuichi-soda"),
    ("Kaede Akamatsu", "kaede-akamatsu"),
    ("Shuichi Saihara", "shuichi-saihara"),
    ("Maki Harukawa", "maki-harukawa"),
    ("Kokichi Oma", "kokichi-oma"),
    ("Kaito Momota", "kaito-momota"),
    ("Himiko Yumeno", "himiko-yumeno"),
    ("Tenko Chabashira", "tenko-chabashira"),
    ("Angie Yonaga", "angie-yonaga"),
    ("Rantaro Amami", "rantaro-amami"),
    ("Miu Iruma", "miu-iruma"),
]


def request(params: dict) -> dict:
    params = dict(params)
    params["format"] = "json"
    url = API + "?" + urllib.parse.urlencode(params)
    last_error = None
    for attempt in range(5):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "TheExperiment/1.0 (fan project)"})
            with urllib.request.urlopen(req, timeout=45) as response:
                data = json.load(response)
            if data.get("error"):
                raise RuntimeError(str(data["error"]))
            return data
        except Exception as error:  # noqa: BLE001
            last_error = error
            time.sleep(2.5 * (attempt + 1))
    raise RuntimeError(str(last_error))


def candidates(name: str) -> list[str]:
    if name == "Toko Fukawa":
        return [f"File:DRAE Touko Toko Fukawa Halfbody Sprite {n:02d}.png" for n in range(1, 7)]
    out = []
    for prefix in (
        f"File:DRS - {name} Sprite (Uniform)",
        f"File:{name} Fullbody Sprite",
        f"File:Danganronpa 1 {name} Fullbody Sprite (Mobile)",
        f"File:Danganronpa 2 {name} Fullbody Sprite",
        f"File:{name} Halfbody Sprite",
    ):
        for n in range(1, 7):
            out.append(f"{prefix} ({n:02d}).png" if n < 10 and "Uniform" in prefix else f"{prefix} ({n}).png")
    return out


def image_urls(titles: list[str]) -> dict[str, str]:
    data = request({
        "action": "query",
        "titles": "|".join(titles),
        "prop": "imageinfo",
        "iiprop": "url",
        "iiurlwidth": "560",
    })
    result = {}
    for page in data.get("query", {}).get("pages", {}).values():
        for info in page.get("imageinfo", []):
            result[page.get("title", "")] = info.get("thumburl") or info.get("url", "")
    return result


def download(url: str, destination: Path) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": "TheExperiment/1.0 (fan project)"})
    with urllib.request.urlopen(req, timeout=60) as response:
        body = response.read()
    if body[:4] == b"RIFF" and body[8:12] == b"WEBP":
        destination = destination.with_suffix(".webp")
    elif body[:8] == b"\x89PNG\r\n\x1a\n":
        destination = destination.with_suffix(".png")
    else:
        destination = destination.with_suffix(".jpg")
    destination.write_bytes(body)
    return destination.name


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    manifest: dict[str, list[str]] = {}
    for index, (name, slug) in enumerate(CHARACTERS, 1):
        print(f"[{index:02d}/30] {name}", flush=True)
        folder = OUT / slug
        folder.mkdir(parents=True, exist_ok=True)
        for old in folder.glob("*"):
            old.unlink()
        try:
            urls = image_urls(candidates(name))
        except Exception as error:  # noqa: BLE001
            print(f"  lookup failed: {error}")
            urls = {}
        available = [(title, url) for title, url in urls.items() if url]
        # Prefer four DRS uniform sprites, then four fullbody sprites, then anything.
        available.sort(key=lambda pair: (
            0 if "DRS -" in pair[0] and "(Uniform)" in pair[0] else
            1 if "Fullbody" in pair[0] else
            2 if "Halfbody" in pair[0] else 3,
            pair[0],
        ))
        chosen = available[:4]
        paths = []
        for n, (title, url) in enumerate(chosen, 1):
            try:
                filename = download(url, folder / f"{n:02d}.webp")
                paths.append(f"assets/sprites/{slug}/{filename}")
                print(f"  {title}", flush=True)
            except Exception as error:  # noqa: BLE001
                print(f"  download failed: {error}", flush=True)
            time.sleep(0.2)
        manifest[slug] = paths
        time.sleep(1.1)
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"\nWrote manifest for {len(manifest)} characters", flush=True)
    missing = {slug: len(paths) for slug, paths in manifest.items() if len(paths) < 4}
    if missing:
        print("Missing:", missing)
    else:
        print("All 30 characters have four sprite variations.")


if __name__ == "__main__":
    main()
