"""Turns photos or generated pictures into cut-out pieces: with a torn paper edge, or bare when the clip has the anime look

1. Put the pictures in raw_fg/ and give them English names
     a new name, such as coffee.jpg   makes a new piece, public/assets/coffee.webp
     a name from public/assets        replaces that piece at the same size (the old one is kept in raw_fg/_old/)
     starts with bg_                  full-screen background: cropped to fit, background not removed
     starts with photo_               a whole photo, used with frame: 'print', background not removed
     already transparent (PNG)        used as it is, not cut again
2. pip install -r scripts/requirements.txt
3. python scripts/remove_bg.py             removes the background with the model birefnet-general (downloads about 1 GB the first time)
   python scripts/remove_bg.py --white     for pictures on plain white, without the model (numpy pillow opencv-python-headless are enough)
"""
from __future__ import annotations

import json
import shutil
import sys
import warnings
import zlib
from pathlib import Path
from typing import Callable

import numpy as np
from PIL import Image, ImageOps

from paper_edge import BORDER, fit_into, on_new_canvas, torn_sticker, wipe_band

ROOT = Path(__file__).resolve().parents[1]
PICTURES = {".png", ".jpg", ".jpeg", ".webp"}
UNREADABLE = {".heic", ".heif", ".avif", ".tif", ".tiff", ".bmp", ".gif", ".psd"}
CLIPS = {".mp4", ".mov", ".m4v", ".webm", ".mkv", ".avi"}
FRAME = (1188, 2112)  # backgrounds are 10% larger than the screen, to leave room for the camera
BACKDROPS = ("bg_", "wrapper_backdrop")
WHOLE = (*BACKDROPS, "photo_", "newsphoto", "before_sketch")  # names whose background stays


def open_upright(source: Path) -> Image.Image:
    picture = ImageOps.exif_transpose(Image.open(source))
    if picture.mode.startswith("I"):  # a grey scan with 16 bits. Pillow would turn it all white, so it's brought down to 8 bits here
        picture = Image.fromarray((np.asarray(picture, dtype=np.float32) / 257).round().clip(0, 255).astype(np.uint8))
    return picture


def is_clip(source: Path) -> bool:
    """Something that moves. scripts/clips.mjs takes care of it"""
    if source.suffix.lower() != ".gif":
        return source.suffix.lower() in CLIPS
    try:
        with Image.open(source) as gif:
            return getattr(gif, "n_frames", 1) > 1
    except OSError:  # damaged
        return False


def cut_white(picture: Image.Image) -> Image.Image:
    """Removes plain white that reaches the edge of the picture. White inside the object (a plate, a cup) stays"""
    import cv2

    rgb = np.asarray(picture.convert("RGB"), dtype=np.float32)
    m = max(2, min(rgb.shape[:2]) // 50)
    rim = np.concatenate([rgb[:m].reshape(-1, 3), rgb[-m:].reshape(-1, 3), rgb[:, :m].reshape(-1, 3), rgb[:, -m:].reshape(-1, 3)])
    ground = np.median(rim, axis=0)
    if ground.min() < 228 or (np.abs(rim - ground).max(axis=1) < 20).mean() < 0.9:
        raise ValueError("The background isn't plain white. Use a picture on white without a shadow, or leave out --white to use the background-removal model")

    distance = np.abs(cv2.GaussianBlur(rgb, (0, 0), 0.8) - ground).max(axis=2)
    _, labels = cv2.connectedComponents((distance < 14).astype(np.uint8), connectivity=4)
    outside = np.unique(np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]]))
    empty = np.isin(labels, outside[outside > 0])
    # Soft edge: within 2 pixels of the background, the closer a color is to white, the more transparent it gets
    near = cv2.dilate(empty.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
    alpha = np.where(near, np.clip((np.abs(rgb - ground).max(axis=2) - 6) / 60, 0, 1), 1.0)
    alpha[empty] = 0
    return Image.fromarray(np.dstack([rgb, alpha * 255]).round().astype(np.uint8))


def already_cut(picture: Image.Image) -> Image.Image | None:
    """A picture that is already cut out: at least 5% of it is transparent (a screenshot with rounded corners has only a little, so it doesn't count)"""
    clear = picture.convert("RGBA")
    return clear if (np.asarray(clear)[..., 3] == 0).mean() >= 0.05 else None


def write_whole(target: Path, write: Callable[[Path], object]) -> None:
    """Writes the file under another name first, and gives it its name once it's complete. If the disk is full, the old file is still there"""
    part = target.with_name(f"{target.name}.part")
    try:
        write(part)
        part.replace(target)
    finally:
        part.unlink(missing_ok=True)


def process(
    source: Path,
    assets: Path,
    backup: Path,
    needs_cutting: dict[str, bool],
    cut: Callable[[Image.Image], Image.Image],
    paper: bool = True,
) -> Path:
    """Converts one picture and writes it to assets. Returns the path of the new file. paper = give it a torn paper edge"""
    name = source.stem
    target = assets / f"{name}.webp"
    picture = open_upright(source)
    old = Image.open(target) if target.exists() else None

    if needs_cutting.get(name, not name.startswith(WHOLE)):
        picture.thumbnail((4096, 4096), Image.LANCZOS)  # ordinary phone photos stay as they are. Cutting out one with 108 million pixels would take more than 6 GB of memory
        cutout = already_cut(picture) or cut(picture.convert("RGB"))
        if name == "wipe":
            placed = wipe_band(cutout)
        else:
            placed = fit_into(cutout, old, BORDER if paper else 0) if old and old.mode == "RGBA" else on_new_canvas(cutout)
        result = Image.fromarray(torn_sticker(np.asarray(placed), seed=zlib.crc32(name.encode()) % 10_000)) if paper else placed
    elif name.startswith("photo_") and not old:
        result = ImageOps.contain(picture.convert("RGB"), (1400, 1400), Image.LANCZOS)
    else:
        result = ImageOps.fit(picture.convert("RGB"), old.size if old else FRAME, Image.LANCZOS)

    if old:
        old.close()
        backup.mkdir(parents=True, exist_ok=True)
        if not (backup / target.name).exists():
            write_whole(backup / target.name, lambda part: shutil.copy2(target, part))
    write_whole(target, lambda part: result.save(part, "WEBP", quality=90, method=5))
    return target


def manifest_kinds(path: Path) -> dict[str, bool]:
    """Picture name -> does its background have to go?"""
    data = json.loads(path.read_text(encoding="utf-8"))
    kinds: dict[str, bool] = {}
    for scene in data["scenes"]:
        for entry in (scene["bg_plate"], scene["midground"], scene["fg_subject"], scene.get("wipe"), *scene["props"]):
            if entry:
                kinds[Path(entry["file"]).stem] = entry["removeBackground"]
    for entry in data["wrapper"]:
        kinds[Path(entry["file"]).stem] = entry["removeBackground"]
    return kinds


def manifest_look(path: Path) -> str:
    """The look of the clip (npm run storyboard writes it down when it isn't paper)"""
    return json.loads(path.read_text(encoding="utf-8")).get("look", "paper")


def rembg_cutter() -> Callable[[Image.Image], Image.Image]:
    """Loads the model only when it reaches the first picture that really needs it"""
    session = None

    def cut(picture: Image.Image) -> Image.Image:
        nonlocal session
        try:
            from rembg import new_session, remove
        except ImportError:
            raise SystemExit("The background-removal model isn't installed. Run pip install -r scripts/requirements.txt, or use --white with pictures on white") from None

        session = session or new_session("birefnet-general")
        return remove(picture, session=session, post_process_mask=True)

    return cut


def main() -> int:
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8", errors="replace")  # on older Windows, printing a Thai file name would stop the program
    warnings.simplefilter("ignore", Image.DecompressionBombWarning)  # an ordinary phone photo can have 108 million pixels. Pillow would call it a possible attack
    if [a for a in sys.argv[1:] if a != "--white"]:
        print(__doc__)
        return 1
    raw, assets, listing = ROOT / "raw_fg", ROOT / "public" / "assets", ROOT / "assets_manifest.json"
    raw.mkdir(exist_ok=True)
    pictures = sorted(p for p in raw.iterdir() if p.suffix.lower() in PICTURES)
    clips = sorted(p.name for p in raw.iterdir() if is_clip(p))
    unreadable = sorted(p.name for p in raw.iterdir() if p.suffix.lower() in UNREADABLE and p.name not in clips)
    for name in unreadable:
        print(f"{name}: skipped, this kind of file can't be opened. Convert it to JPG or PNG first")
    if clips:
        print(f"{', '.join(clips)}: to use a clip as a layer, run npm run clips")
    if not pictures:
        print("There are no pictures in raw_fg/ yet. Put .png, .jpg or .webp files there and run this again")
        return 1
    # coffee.jpg and coffee.png would both become coffee.webp, and the second would silently replace the first (Windows and macOS don't tell Coffee from coffee either)
    same: dict[str, list[Path]] = {}
    for picture in pictures:
        same.setdefault(picture.stem.casefold(), []).append(picture)
    twins = [group for group in same.values() if len(group) > 1]
    for group in twins:
        print(f"{' and '.join(p.name for p in group)}: skipped, because they would all become {group[0].stem}.webp. Move the ones you don't want out of raw_fg/, or give each a name of its own")
    pictures = [p for p in pictures if len(same[p.stem.casefold()]) == 1]
    kinds = manifest_kinds(listing) if listing.exists() else {}
    paper = not listing.exists() or manifest_look(listing) == "paper"
    cut = cut_white if "--white" in sys.argv else rembg_cutter()
    drawn = json.loads((ROOT / "scripts" / "drawn.json").read_text(encoding="utf-8"))  # library pieces drawn with code
    failed, fresh = len(unreadable) + sum(len(group) for group in twins), False
    for picture in pictures:
        needs_source = picture.stem in drawn or not (assets / f"{picture.stem}.webp").exists()
        try:
            target = process(picture, assets, raw / "_old", kinds, cut, paper)
        except (Image.DecompressionBombError, MemoryError) as error:
            failed += 1
            why = "There isn't enough memory for it" if isinstance(error, MemoryError) else f"It has more than {2 * Image.MAX_IMAGE_PIXELS // 1_000_000} million pixels, too many to open"
            print(f"{picture.name}: skipped. {why}. Make it smaller (4,000 pixels on the long side is plenty) and run this again")
            continue
        except Exception as error:  # whatever is wrong with one picture, the rest still get done
            failed += 1
            print(f"{picture.name}: skipped. {str(error) or type(error).__name__}")
            continue
        print(f"{picture.name} -> {target.relative_to(ROOT)}")
        if needs_source:  # says it right after each piece. If the model uses so much memory that the program gets killed, you still know what to add for the finished ones
            fresh, name = True, picture.stem.replace("\\", "\\\\").replace("'", "\\'")
            kind = "bg" if name.startswith(BACKDROPS) else "photo" if name.startswith(WHOLE) else "fg"
            print(f"  '{name}': {{ kind: '{kind}', prompt: 'describe the picture in English', from: ['{name}'] }},", flush=True)
    if fresh:
        print("\nAdd the indented lines to src/data/pieces.ts, then add the owner of each picture to src/data/credits.ts")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
