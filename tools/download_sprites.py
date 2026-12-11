#!/usr/bin/env python3
"""Download official Danganronpa sprite thumbnails from the Danganronpa Wiki.

The wiki is used as the source because the project needs actual character art.
Only a small set of expression sprites are pulled for each of the 30 contestants.
"""
from __future__ import annotations

import json
import re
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

EXCLUDE = [
    "swimsuit", "argument", "emblem", "logo", "icon", "sidebar", "magazine",
    "illustration", "head", "portrait", "card", "blood", "splash", "name",
    "plate", "gift", "mini", "underwear", "present", "consent", "bullet",
    "junk", "monokuma", "execution", "hangman", "climax", "rebuttal",
]


def api(params: dict) -> dict:
    params = dict(params)
    params["format"] = "json"
    url = API + "?" + urllib.parse.urlencode(params)
    last_error: Exception | None = None
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "TheExperiment/1.0 (fan project)"})
            with urllib.request.urlopen(req, timeout=45) as response:
                return json.load(response)
        except Exception as error:  # noqa: BLE001
            last_error = error
            time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"API request failed: {last_error}")


def gallery_images(name: str) -> list[str]:
    data = api({
        "action": "query",
        "titles": f"{name}/Sprite Gallery",
        "prop": "images",
        "imlimit": "500",
    })
    images: list[str] = []
    for page in data.get("query", {}).get("pages", {}).values():
        images.extend(item["title"] for item in page.get("images", []))
    return images


def family_for(title: str) -> str:
    base = re.sub(r"\s*\(\d+\)\.png$", "", title)
    base = re.sub(r"\s*\(PSP\)$", "", base)
    base = re.sub(r"\s*\(Mobile\)$", "", base)
    base = re.sub(r"\s*\(Vita\)$", "", base)
    return base


def number_for(title: str) -> int:
    match = re.search(r"\((\d+)\)\.png$", title)
    return int(match.group(1)) if match else 0


def choose_titles(name: str, images: list[str]) -> list[str]:
    candidates = []
    for raw in images:
        title = raw.removeprefix("File:")
        low = title.lower()
        if "sprite" not in low:
            continue
        if any(bad in low for bad in EXCLUDE):
            continue
        # Keep only files that actually refer to this character.
        if name.lower() not in low and not (name == "Toko Fukawa" and "toko" in low):
            continue
        score = 0
        if low.startswith("drs - ") and "(uniform)" in low:
            score += 20
        elif "(uniform)" in low:
            score += 12
        if "fullbody" in low:
            score += 12
        elif "halfbody" in low:
            score += 7
        if "danganronpa v3" in low:
            score += 5
        if "danganronpa 1" in low or "danganronpa 2" in low:
            score += 4
        if "beta" in low:
            score -= 7
        if "another episode" in low or "drae" in low:
            score -= 4
        if "unused" in low:
            score -= 12
        if "kiyondo" in low:
            score -= 50
        candidates.append((score, title))

    by_family: dict[str, list[tuple[int, str]]] = {}
    for score, title in candidates:
        by_family.setdefault(family_for(title), []).append((score, title))

    ranked = []
    for family, items in by_family.items():
        items.sort(key=lambda pair: number_for(pair[1]))
        ranked.append((items[0][0] + min(len(items), 6), len(items), family, items))
    ranked.sort(reverse=True)

    chosen: list[str] = []
    for _score, _count, _family, items in ranked:
        if len(items) < 4:
            continue
        seen_numbers = set()
        for _s, title in items:
            number = number_for(title)
            if number in seen_numbers:
                continue
            seen_numbers.add(number)
            chosen.append(title)
            if len(chosen) == 4:
                return chosen
    # Fallback: use whatever is available, preferring variation.
    for _score, title in sorted(candidates, reverse=True):
        if title not in chosen:
            chosen.append(title)
        if len(chosen) == 4:
            break
    return chosen


def image_url(title: str) -> str:
    data = api({
        "action": "query",
        "titles": title,
        "prop": "imageinfo",
        "iiprop": "url",
        "iiurlwidth": "560",
    })
    for page in data.get("query", {}).get("pages", {}).values():
        for info in page.get("imageinfo", []):
            return info.get("thumburl") or info.get("url", "")
    return ""


def image_urls(titles: list[str]) -> dict[str, str]:
    """Resolve up to 50 titles in one request to avoid wiki rate limits."""
    result: dict[str, str] = {}
    for start in range(0, len(titles), 10):
        batch = titles[start:start + 10]
        try:
            data = api({
                "action": "query",
                "titles": "|".join(batch),
                "prop": "imageinfo",
                "iiprop": "url",
                "iiurlwidth": "560",
            })
            for page in data.get("query", {}).get("pages", {}).values():
                for info in page.get("imageinfo", []):
                    result[page.get("title", "")] = info.get("thumburl") or info.get("url", "")
        except Exception as error:  # noqa: BLE001
            print(f"  batch imageinfo failed: {error}")
        for title in batch:
            if title in result:
                continue
            try:
                url = image_url(title)
                if url:
                    result[title] = url
            except Exception:  # noqa: BLE001
                pass
            time.sleep(0.3)
        time.sleep(0.4)
    return result


def download(url: str, destination: Path) -> None:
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
    print(f"  saved {destination.name} ({len(body)//1024} KB)")


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    manifest: dict[str, list[str]] = {}
    for index, (name, slug) in enumerate(CHARACTERS, 1):
        print(f"[{index:02d}/30] {name}")
        try:
            titles = choose_titles(name, gallery_images(name))
        except Exception as error:  # noqa: BLE001
            print(f"  gallery failed: {error}")
            titles = []
        folder = OUT / slug
        folder.mkdir(parents=True, exist_ok=True)
        for old in folder.glob("*"):
            old.unlink()
        paths = []
        urls = image_urls(titles)
        for n, title in enumerate(titles, 1):
            try:
                url = urls.get(title, "")
                if not url:
                    print(f"  no image url for {title}")
                    continue
                before = {p.name for p in folder.iterdir()}
                download(url, folder / f"{n:02d}.webp")
                after = {p.name for p in folder.iterdir()} - before
                if after:
                    paths.append(f"assets/sprites/{slug}/{sorted(after)[0]}")
                print(f"  {title}")
            except Exception as error:  # noqa: BLE001
                print(f"  failed {title}: {error}")
            time.sleep(0.15)
        manifest[slug] = paths
        time.sleep(0.2)
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"\nWrote manifest for {len(manifest)} characters to {OUT / 'manifest.json'}")
    missing = {slug: paths for slug, paths in manifest.items() if len(paths) < 4}
    if missing:
        print("Characters with fewer than 4 images:", missing)
    else:
        print("All 30 characters have four sprite variations.")


if __name__ == "__main__":
    main()
