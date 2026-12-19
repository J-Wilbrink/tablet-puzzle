#!/usr/bin/env python3
"""Add new pictures to the puzzle library.

Put new pictures in images/<category>/ (for example images/dieren/), then run:

    python3 tools/add_images.py

For every picture that isn't in images/library.json yet, this script:
  - makes a puzzle-sized JPEG (longest side at most 2400 px, never enlarged),
  - makes a small preview in images/<category>/thumbs/ (longest side 400 px),
  - removes the original upload,
  - adds the picture to images/library.json.

Pictures downloaded from Pixabay keep their original name, which holds the
maker's name and the Pixabay number; the script fills in the source and licence
from that. For other pictures it writes "ONBEKEND" (unknown) and warns you:
fill in the source and licence in library.json by hand.

The title is a rough guess from the file name; change it in library.json to a
short Dutch title if you like.

Needs Python 3 and Pillow (pip install Pillow).
"""
import json
import re
import sys
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
LIBRARY = ROOT / "images" / "library.json"
MAX_SIDE = 2400
THUMB_SIDE = 400
QUALITY = 80
EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
# Pixabay names look like "maker-subject-12345678_1920". A browser may add
# " (1)" when the same file is downloaded twice; that is ignored.
PIXABAY = re.compile(r"^(?P<name>.+)-(?P<id>\d{5,})_\d+(?: \(\d+\))?$")


def slug(text):
    text = text.lower()
    text = re.sub(r"[^a-z0-9]+", "-", text)
    return text.strip("-")


def flatten(im):
    """JPEG has no see-through parts: put transparent pictures on white."""
    im = ImageOps.exif_transpose(im)
    if im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info):
        im = im.convert("RGBA")
        white = Image.new("RGBA", im.size, (255, 255, 255, 255))
        im = Image.alpha_composite(white, im)
    return im.convert("RGB")


def save_jpeg(im, path, side):
    im = im.copy()
    im.thumbnail((side, side), Image.LANCZOS)  # only ever shrinks
    path.parent.mkdir(parents=True, exist_ok=True)
    im.save(path, "JPEG", quality=QUALITY, optimize=True, progressive=True)
    return im.size


def main():
    library = json.loads(LIBRARY.read_text(encoding="utf-8"))
    known_files = {img["file"] for img in library["images"]}
    known_ids = {img["id"] for img in library["images"]}
    added = 0
    warnings = []

    for cat in library["categories"]:
        folder = ROOT / "images" / cat["id"]
        if not folder.is_dir():
            continue
        for src in sorted(folder.iterdir()):
            if not src.is_file() or src.suffix.lower() not in EXTENSIONS:
                continue
            rel = src.relative_to(ROOT).as_posix()
            if rel in known_files:
                continue

            stem = src.stem
            m = PIXABAY.match(stem)
            if m:
                image_id = slug(m.group("name") + "-" + m.group("id"))
                source = "Pixabay #%s (%s)" % (m.group("id"), src.name)
                license_ = "Pixabay Content License"
                title = m.group("name").replace("-", " ").replace("_", " ")
            else:
                image_id = slug(stem)
                source = "ONBEKEND"
                license_ = "ONBEKEND"
                title = stem.replace("-", " ").replace("_", " ")
                warnings.append(rel)

            base = image_id
            n = 2
            while image_id in known_ids:
                image_id = "%s-%d" % (base, n)
                n += 1

            out = folder / (image_id + ".jpg")
            thumb = folder / "thumbs" / (image_id + ".jpg")
            with Image.open(src) as im:
                im = flatten(im)
                width, height = save_jpeg(im, out, MAX_SIDE)
                save_jpeg(im, thumb, THUMB_SIDE)
            if src.resolve() != out.resolve():
                src.unlink()

            library["images"].append({
                "id": image_id,
                "title": title[:1].upper() + title[1:],
                "category": cat["id"],
                "file": out.relative_to(ROOT).as_posix(),
                "thumb": thumb.relative_to(ROOT).as_posix(),
                "width": width,
                "height": height,
                "source": source,
                "license": license_,
            })
            known_ids.add(image_id)
            added += 1
            print("Toegevoegd: %s (%dx%d)" % (out.relative_to(ROOT), width, height))

    LIBRARY.write_text(json.dumps(library, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("\n%d nieuwe foto('s) toegevoegd." % added)
    if warnings:
        print("\nLET OP: vul de bron en licentie in library.json in voor:")
        for w in warnings:
            print("  - " + w)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
