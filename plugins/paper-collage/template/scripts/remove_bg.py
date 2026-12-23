"""เปลี่ยนภาพถ่ายหรือภาพที่เจนมาให้เป็นชิ้นกระดาษตัดแปะ

1. วางภาพใน raw_fg/ ตั้งชื่อเป็นภาษาอังกฤษ
     ชื่อใหม่ เช่น coffee.jpg         ได้ชิ้นใหม่ public/assets/coffee.webp
     ชื่อเดิมใน public/assets        วางแทนของเดิมในขนาดเดิม (ของเดิมสำรองไว้ที่ raw_fg/_old/)
     ขึ้นต้น bg_                     ฉากหลังเต็มจอ ครอปให้พอดี ไม่ลบพื้นหลัง
     ขึ้นต้น photo_                  รูปถ่ายทั้งใบ ใช้กับ frame: 'print' ไม่ลบพื้นหลัง
     ภาพที่พื้นใสอยู่แล้ว (PNG)          ใช้ได้เลย ไม่ตัดซ้ำ
2. pip install -r scripts/requirements.txt
3. python scripts/remove_bg.py             ลบพื้นหลังด้วยโมเดล birefnet-general (ครั้งแรกโหลดโมเดลราว 1 GB)
   python scripts/remove_bg.py --white     ภาพพื้นขาวล้วน ไม่ต้องใช้โมเดล (ลง numpy pillow opencv-python-headless ก็พอ)
"""
from __future__ import annotations

import json
import shutil
import sys
import zlib
from pathlib import Path
from typing import Callable

import numpy as np
from PIL import Image, ImageOps

from paper_edge import fit_into, on_new_canvas, torn_sticker, wipe_band

ROOT = Path(__file__).resolve().parents[1]
PICTURES = {".png", ".jpg", ".jpeg", ".webp"}
UNREADABLE = {".heic", ".heif", ".avif", ".tif", ".tiff", ".bmp", ".gif", ".psd"}
FRAME = (1188, 2112)  # ฉากหลังใหญ่กว่าจอ 10% เผื่อกล้องเคลื่อน
WHOLE = ("bg_", "photo_")  # ชื่อที่ไม่ต้องลบพื้นหลัง


def cut_white(picture: Image.Image) -> Image.Image:
    """ลบพื้นขาวล้วนที่ต่อถึงขอบภาพ สีขาวที่อยู่ในตัววัตถุ (จาน แก้ว) ยังอยู่"""
    import cv2

    rgb = np.asarray(picture.convert("RGB"), dtype=np.float32)
    m = max(2, min(rgb.shape[:2]) // 50)
    rim = np.concatenate([rgb[:m].reshape(-1, 3), rgb[-m:].reshape(-1, 3), rgb[:, :m].reshape(-1, 3), rgb[:, -m:].reshape(-1, 3)])
    ground = np.median(rim, axis=0)
    if ground.min() < 228 or (np.abs(rim - ground).max(axis=1) < 20).mean() < 0.9:
        raise ValueError("พื้นหลังไม่ขาวล้วน ใช้ภาพพื้นขาวไม่มีเงา หรือรันแบบไม่ใส่ --white เพื่อใช้โมเดลลบพื้นหลัง")

    distance = np.abs(cv2.GaussianBlur(rgb, (0, 0), 0.8) - ground).max(axis=2)
    _, labels = cv2.connectedComponents((distance < 14).astype(np.uint8), connectivity=4)
    outside = np.unique(np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]]))
    empty = np.isin(labels, outside[outside > 0])
    # ขอบนุ่ม: ใกล้พื้นหลังไม่เกิน 2 พิกเซล ยิ่งสีใกล้พื้นขาวยิ่งโปร่ง
    near = cv2.dilate(empty.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
    alpha = np.where(near, np.clip((np.abs(rgb - ground).max(axis=2) - 6) / 60, 0, 1), 1.0)
    alpha[empty] = 0
    return Image.fromarray(np.dstack([rgb, alpha * 255]).round().astype(np.uint8))


def already_cut(picture: Image.Image) -> Image.Image | None:
    """ภาพที่ตัดพื้นหลังมาแล้ว: พื้นใสอย่างน้อย 5% ของภาพ (ภาพหน้าจอมุมมนใสแค่นิดเดียว จึงไม่นับ)"""
    clear = picture.convert("RGBA")
    return clear if (np.asarray(clear)[..., 3] == 0).mean() >= 0.05 else None


def process(
    source: Path,
    assets: Path,
    backup: Path,
    needs_cutting: dict[str, bool],
    cut: Callable[[Image.Image], Image.Image],
) -> Path:
    """แปลงภาพหนึ่งไฟล์แล้วเขียนลง assets คืนที่อยู่ไฟล์ใหม่"""
    name = source.stem
    target = assets / f"{name}.webp"
    picture = ImageOps.exif_transpose(Image.open(source))
    old = Image.open(target) if target.exists() else None

    if needs_cutting.get(name, not name.startswith(WHOLE)):
        cutout = already_cut(picture) or cut(picture.convert("RGB"))
        if name == "wipe":
            placed = wipe_band(cutout)
        else:
            placed = fit_into(cutout, old) if old and old.mode == "RGBA" else on_new_canvas(cutout)
        result = Image.fromarray(torn_sticker(np.asarray(placed), seed=zlib.crc32(name.encode()) % 10_000))
    elif name.startswith("photo_") and not old:
        result = ImageOps.contain(picture.convert("RGB"), (1400, 1400), Image.LANCZOS)
    else:
        result = ImageOps.fit(picture.convert("RGB"), old.size if old else FRAME, Image.LANCZOS)

    if old:
        old.close()
        backup.mkdir(parents=True, exist_ok=True)
        if not (backup / target.name).exists():
            shutil.copy2(target, backup / target.name)
    result.save(target, quality=90, method=5)
    return target


def manifest_kinds(path: Path) -> dict[str, bool]:
    """ชื่อภาพ -> ต้องลบพื้นหลังไหม"""
    data = json.loads(path.read_text(encoding="utf-8"))
    kinds: dict[str, bool] = {}
    for scene in data["scenes"]:
        for entry in (scene["bg_plate"], scene["midground"], scene["fg_subject"], scene.get("wipe"), *scene["props"]):
            if entry:
                kinds[Path(entry["file"]).stem] = entry["removeBackground"]
    for entry in data["wrapper"]:
        kinds[Path(entry["file"]).stem] = entry["removeBackground"]
    return kinds


def rembg_cutter() -> Callable[[Image.Image], Image.Image]:
    """โหลดโมเดลเมื่อถึงภาพแรกที่ต้องลบพื้นหลังจริง ๆ"""
    session = None

    def cut(picture: Image.Image) -> Image.Image:
        nonlocal session
        try:
            from rembg import new_session, remove
        except ImportError:
            raise SystemExit("ยังไม่มีตัวลบพื้นหลัง รัน pip install -r scripts/requirements.txt หรือใช้ --white กับภาพพื้นขาว") from None

        session = session or new_session("birefnet-general")
        return remove(picture, session=session, post_process_mask=True)

    return cut


def main() -> int:
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8", errors="replace")  # Windows รุ่นเก่าพิมพ์ไทยไม่ได้แล้วโปรแกรมล้ม
    if [a for a in sys.argv[1:] if a != "--white"]:
        print(__doc__)
        return 1
    raw, assets, listing = ROOT / "raw_fg", ROOT / "public" / "assets", ROOT / "assets_manifest.json"
    raw.mkdir(exist_ok=True)
    pictures = sorted(p for p in raw.iterdir() if p.suffix.lower() in PICTURES)
    unreadable = sorted(p.name for p in raw.iterdir() if p.suffix.lower() in UNREADABLE)
    for name in unreadable:
        print(f"{name}: ข้าม เปิดไฟล์ชนิดนี้ไม่ได้ แปลงเป็น JPG หรือ PNG ก่อน")
    if not pictures:
        print("ยังไม่มีภาพใน raw_fg/ วางไฟล์ .png .jpg หรือ .webp แล้วรันใหม่")
        return 1
    kinds = manifest_kinds(listing) if listing.exists() else {}
    cut = cut_white if "--white" in sys.argv else rembg_cutter()
    drawn = json.loads((ROOT / "scripts" / "drawn.json").read_text(encoding="utf-8"))  # ชิ้นในคลังที่วาดด้วยโค้ด
    failed, fresh = len(unreadable), False
    for picture in pictures:
        needs_source = picture.stem in drawn or not (assets / f"{picture.stem}.webp").exists()
        try:
            target = process(picture, assets, raw / "_old", kinds, cut)
        except (ValueError, OSError) as error:
            failed += 1
            print(f"{picture.name}: ข้าม {error}")
            continue
        print(f"{picture.name} -> {target.relative_to(ROOT)}")
        if needs_source:  # บอกทันทีทีละชิ้น ถ้าโมเดลใช้แรมจนโปรแกรมถูกปิดกลางทาง ชิ้นที่เสร็จแล้วยังรู้ว่าต้องเพิ่มอะไร
            fresh, name = True, picture.stem
            kind = "bg" if name.startswith("bg_") else "photo" if name.startswith("photo_") else "fg"
            print(f"  '{name}': {{ kind: '{kind}', prompt: 'บรรยายภาพเป็นภาษาอังกฤษ', from: ['{name}'] }},", flush=True)
    if fresh:
        print("\nเพิ่มบรรทัดที่เยื้องไว้ใน src/data/pieces.ts แล้วใส่เจ้าของภาพใน src/data/credits.ts")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
