"""ใส่ขอบกระดาษฉีกสีขาวกับเงาให้ภาพพื้นโปร่ง แบบเดียวกับทุกชิ้นในคลิป

อบขอบไว้ในไฟล์ภาพครั้งเดียว ตอนเรนเดอร์จึงไม่ต้องคำนวณฟิลเตอร์ใหม่ทุกเฟรม
"""
from __future__ import annotations

import cv2
import numpy as np
from PIL import Image, ImageOps

PAPER = np.array([250, 246, 238], dtype=np.float32)
SHADE = np.array([30, 20, 14], dtype=np.float32)
BORDER = 8  # ความกว้างขอบ (px) เมื่อภาพแสดงที่ขนาดจริงบนจอ 1080
MARGIN = 72  # ที่ว่างรอบชิ้นงานสำหรับขอบและเงา
WIPE_SIZE, WIPE_SOLID = (1240, 2900), (240, 2650)  # ต้องตรงกับ WIPE_BAND ใน src/utils/motion.tsx
PINE = (31, 59, 44, 255)


def noise(h: int, w: int, wave: float, seed: int) -> np.ndarray:
    """คลื่นสุ่มนุ่ม ๆ ช่วงประมาณ -1 ถึง 1"""
    grid = np.random.default_rng(seed).standard_normal((int(h / wave) + 4, int(w / wave) + 4)).astype(np.float32)
    big = cv2.resize(grid, None, fx=wave, fy=wave, interpolation=cv2.INTER_CUBIC)
    at = int(wave)
    return big[at : at + h, at : at + w] / 1.6


def _distance(mask: np.ndarray) -> np.ndarray:
    return cv2.distanceTransform(mask.astype(np.uint8), cv2.DIST_L2, 5)


def torn_sticker(rgba: np.ndarray, border: float = BORDER, close: float = 12, seed: int = 1) -> np.ndarray:
    """คืนภาพ RGBA ขนาดเดิมที่มีขอบขาวฉีกและเงาตกทางขวาล่าง (ต้องเผื่อที่ว่างรอบวัตถุไว้ราว 70px)"""
    source = rgba.astype(np.float32)
    colour, alpha = source[..., :3], source[..., 3] / 255
    h, w = alpha.shape
    outside = _distance(alpha <= 0.5)

    # ปิดซอกเล็ก ๆ ก่อนขยายขอบ เหมือนมือฉีกกระดาษที่ไม่ตามรายละเอียดทุกหยัก
    grown = outside < border + close
    body = _distance(grown) > close
    edge = np.where(body, -_distance(body), _distance(~body))
    rough = sum(noise(h, w, wave, seed + i) * k for i, (wave, k) in enumerate(((70, 0.34), (22, 0.22), (7, 0.12), (2.6, 0.06))))
    paper_alpha = np.clip(0.5 - (edge + rough * border), 0, 1)

    fibre = 1 - 0.035 * np.abs(noise(h, w, 3, seed + 5) + noise(h, w, 1.5, seed + 6)) / 2
    contact = np.exp(-np.maximum(outside, 0) / 1.8) * (1 - alpha)  # เงาบางตรงรอยต่อภาพกับกระดาษ
    paper = PAPER * (fibre * (1 - 0.20 * contact))[..., None]
    out_rgb = paper * (1 - alpha[..., None]) + colour * alpha[..., None]
    out_a = np.maximum(paper_alpha, alpha)

    def shadow(dx: float, dy: float, blur: float, strength: float) -> np.ndarray:
        moved = cv2.warpAffine(out_a, np.float32([[1, 0, dx], [0, 1, dy]]), (w, h))
        return cv2.GaussianBlur(moved, (0, 0), blur) * strength

    shade = 1 - (1 - shadow(3, 5, 3, 0.30)) * (1 - shadow(9, 17, 13, 0.30))
    total = out_a + shade * (1 - out_a)
    mixed = (out_rgb * out_a[..., None] + SHADE * (shade * (1 - out_a))[..., None]) / np.maximum(total, 1e-4)[..., None]
    return np.dstack([mixed, total * 255]).round().clip(0, 255).astype(np.uint8)


def _solid_box(image: Image.Image) -> tuple[int, int, int, int]:
    """กรอบของส่วนทึบ ไม่นับเงา"""
    box = Image.fromarray(((np.asarray(image)[..., 3] > 200) * 255).astype(np.uint8)).getbbox()
    if box is None:
        raise ValueError("ภาพนี้โปร่งใสทั้งภาพ ลบพื้นหลังแล้วไม่เหลือวัตถุ")
    return box


def _scaled(image: Image.Image, size: tuple[int, int]) -> Image.Image:
    """ย่อขยายแบบคูณ alpha ก่อน กันขอบขาวติดมา"""
    return image.convert("RGBa").resize(size, Image.LANCZOS).convert("RGBA")


def fit_into(cut: Image.Image, old: Image.Image, border: float = BORDER) -> Image.Image:
    """วางวัตถุใหม่ลงในกรอบของชิ้นเดิม: ขนาดผืนภาพเท่าเดิม กึ่งกลางเดิม ฐานเดิม ตำแหน่งในฉากจึงไม่ต้องแก้"""
    subject = cut.convert("RGBA").crop(_solid_box(cut.convert("RGBA")))
    x0, y0, x1, y1 = _solid_box(old.convert("RGBA"))
    room_w, room_h = x1 - x0 - 2 * border, y1 - y0 - 2 * border
    k = min(room_w / subject.width, room_h / subject.height)
    subject = _scaled(subject, (max(1, round(subject.width * k)), max(1, round(subject.height * k))))
    canvas = Image.new("RGBA", old.size)
    canvas.alpha_composite(subject, (round((x0 + x1 - subject.width) / 2), round(y1 - border - subject.height)))
    return canvas


def on_new_canvas(cut: Image.Image, longest: int = 900) -> Image.Image:
    """ชิ้นใหม่ที่ยังไม่มีในคลิป: ย่อให้พอดีแล้วเผื่อที่ว่างรอบ ๆ ไว้ใส่ขอบกับเงา"""
    subject = cut.convert("RGBA").crop(_solid_box(cut.convert("RGBA")))
    k = min(1.0, longest / max(subject.size))
    subject = _scaled(subject, (max(1, round(subject.width * k)), max(1, round(subject.height * k))))
    canvas = Image.new("RGBA", (subject.width + 2 * MARGIN, subject.height + 2 * MARGIN))
    canvas.alpha_composite(subject, (MARGIN, MARGIN))
    return canvas


def wipe_band(plants: Image.Image, seed: int = 1) -> Image.Image:
    """แถบดอกไม้ปาดฉาก: กระดาษเขียวทึบรองหลังให้บังจอเต็ม 100% แล้วปูดอกไม้ซ้ำทับจนเต็มแถบ"""
    (w, h), (top, bottom) = WIPE_SIZE, WIPE_SOLID
    subject = plants.convert("RGBA").crop(_solid_box(plants.convert("RGBA")))
    subject = _scaled(subject, (round(w * 1.06), round(subject.height * w * 1.06 / subject.width)))
    subject = subject.crop((0, 0, subject.width, min(subject.height, bottom - top)))

    y = np.mgrid[0:h, 0:w][0]
    upper = top - 45 + 28 * np.clip(noise(1, w, 40, seed), -1, 1)
    lower = bottom + 45 + 28 * np.clip(noise(1, w, 40, seed + 1), -1, 1)
    base = np.zeros((h, w, 4), dtype=np.uint8)
    base[(y > upper) & (y < lower)] = PINE
    band = Image.fromarray(base)

    step, at, flip = max(1, round(subject.height * 0.72)), top - 110, False
    while at + subject.height < h - 60:
        band.alpha_composite(ImageOps.mirror(subject) if flip else subject, (0, at), (round(w * 0.03), 0))
        at, flip = at + step, not flip
    return band
