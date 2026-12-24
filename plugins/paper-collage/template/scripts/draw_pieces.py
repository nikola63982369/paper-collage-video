"""Draws every ready-made paper piece in the library with code. Nothing here belongs to anyone else, so clips can use it without a credit

Usage:
  python scripts/draw_pieces.py                 draws all of them into public/assets/
  python scripts/draw_pieces.py balloon sun     draws only the pieces you name
  python scripts/draw_pieces.py --list          lists every piece

For another color or a new piece, edit or add a function marked @piece, then run it by name. A new piece also has to be added to src/data/drawn.ts
"""
from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path
from typing import Callable

import cv2
import numpy as np
from PIL import Image, ImageDraw

from paper_edge import noise, torn_sticker, wipe_band

ASSETS = Path(__file__).resolve().parents[1] / "public" / "assets"
DRAWN = Path(__file__).with_name("drawn.json")  # fingerprints of the files this script has drawn
FRAME = (1188, 2112)  # backgrounds are 10% larger than the screen, to leave room for the camera
FINE = 3  # drawn larger than needed, then shrunk, so the edges come out smooth
PIECES: dict[str, Callable[[], None]] = {}

RED, DEEP_RED, CORAL = "#D93829", "#A92318", "#E9785E"
GOLD, AMBER, CREAM, PARCHMENT = "#F4C430", "#EDA93A", "#FAF6EE", "#F2E8D5"
TEAL, SLATE, NAVY, SKY = "#2E7F86", "#5C7A99", "#263A5E", "#8FBFCB"
PINE, LEAF, LIME = "#1F3B2C", "#4E8A4F", "#8DB255"
INK, WOOD, PINK, LILAC = "#1A1A1D", "#A9713F", "#E58FA0", "#8E7CB0"


def piece(draw: Callable[[], None]) -> Callable[[], None]:
    PIECES[draw.__name__] = draw
    return draw


def rgb(colour: str) -> np.ndarray:
    return np.array([int(colour[i : i + 2], 16) for i in (1, 3, 5)], np.float32)


def grid(h: int, w: int) -> tuple[np.ndarray, np.ndarray]:
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    return x, y


# ---------------------------------------------------------------- Paper texture
def fibre(h: int, w: int, seed: int, strength: float = 0.03) -> np.ndarray:
    """Paper fibers: multipliers around 1"""
    return (1 + strength * (0.6 * noise(h, w, 3, seed) + 0.6 * noise(h, w, 1.5, seed + 1) + 0.5 * noise(h, w, 9, seed + 2)))[..., None]


def creases(h: int, w: int, seed: int, folds: int = 7, strength: float = 0.05) -> np.ndarray:
    """Folds and creases of a large sheet: one side of each is lighter, the other darker"""
    rng = np.random.default_rng(seed)
    x, y = grid(h, w)
    out = 1 - 0.5 * strength * np.abs(noise(h, w, 190, seed)) - 0.35 * strength * np.abs(noise(h, w, 60, seed + 1))
    for _ in range(folds):
        angle = rng.uniform(0, np.pi)
        cx, cy = rng.uniform(0, w), rng.uniform(0, h)
        across = (x - cx) * np.cos(angle) + (y - cy) * np.sin(angle) + 9 * noise(h, w, 210, int(rng.integers(1e6)))
        fade = np.clip(1 - np.abs((x - cx) * -np.sin(angle) + (y - cy) * np.cos(angle)) / rng.uniform(300, 1300), 0, 1)
        out += fade * strength * (0.9 * np.exp(-((across - 3) ** 2) / 14) - 1.2 * np.exp(-((across + 3) ** 2) / 22) - 0.5 * np.exp(-((across + 16) ** 2) / 500))
    return out[..., None]


def strokes(h: int, w: int, seed: int, angle: float = 10, strength: float = 0.045) -> np.ndarray:
    """Gouache brush strokes, all in one direction"""
    big = noise(h + 400, w + 400, 5, seed)
    big = cv2.GaussianBlur(big, (0, 0), sigmaX=26, sigmaY=0.8) * 5
    turn = cv2.getRotationMatrix2D(((w + 400) / 2, (h + 400) / 2), angle, 1)
    return (1 + strength * cv2.warpAffine(big, turn, (w + 400, h + 400))[200 : 200 + h, 200 : 200 + w])[..., None]


def halftone(shape: tuple[int, int], amount: np.ndarray, cell: float = 11) -> np.ndarray:
    """Halftone dots at 45 degrees. They grow with amount (0–1)"""
    x, y = grid(*shape)
    u, v = (x + y) / cell / 1.414, (x - y) / cell / 1.414
    far = np.hypot(u - np.round(u), v - np.round(v))
    return np.clip((amount * 0.72 - far) * cell + 0.5, 0, 1)


# ---------------------------------------------------------------- Shapes and stacked sheets
def smooth_path(points: list[tuple[float, float]], closed: bool = False, steps: int = 14) -> list[tuple[float, float]]:
    """A curve through all the points (Catmull-Rom)"""
    p = np.array(points, float)
    p = np.vstack([p[-1], p, p[0], p[1]]) if closed else np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    t = np.linspace(0, 1, steps, endpoint=False)[:, None]
    out = [0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t**2 + (3 * b - a - 3 * c + d) * t**3) for a, b, c, d in zip(p, p[1:], p[2:], p[3:])]
    path = np.vstack(out) if closed else np.vstack([*out, p[-2][None]])
    return [tuple(q) for q in path]


class Shape:
    """The outline of one sheet of paper. Calls can be chained: Shape(w, h).disc(…).cut().disc(…)"""

    def __init__(self, w: int, h: int) -> None:
        self.size, self.ink = (w, h), 255
        self.image = Image.new("L", (w * FINE, h * FINE))
        self.pen = ImageDraw.Draw(self.image)

    def cut(self) -> "Shape":
        self.ink = 0
        return self

    def add(self) -> "Shape":
        self.ink = 255
        return self

    def poly(self, *points: tuple[float, float]) -> "Shape":
        self.pen.polygon([(x * FINE, y * FINE) for x, y in points], fill=self.ink)
        return self

    def blob(self, *points: tuple[float, float]) -> "Shape":
        return self.poly(*smooth_path(list(points), closed=True))

    def box(self, x: float, y: float, w: float, h: float, r: float = 0) -> "Shape":
        self.pen.rounded_rectangle([x * FINE, y * FINE, (x + w) * FINE, (y + h) * FINE], r * FINE, fill=self.ink)
        return self

    def disc(self, x: float, y: float, r: float, ry: float | None = None) -> "Shape":
        ry = r if ry is None else ry
        self.pen.ellipse([(x - r) * FINE, (y - ry) * FINE, (x + r) * FINE, (y + ry) * FINE], fill=self.ink)
        return self

    def line(self, *points: tuple[float, float], width: float = 6, curved: bool = False) -> "Shape":
        path = smooth_path(list(points)) if curved else list(points)
        self.pen.line([(x * FINE, y * FINE) for x, y in path], fill=self.ink, width=round(width * FINE), joint="curve")
        for x, y in (path[0], path[-1]):
            self.disc(x, y, width / 2)
        return self

    def turned(self, angle: float, about: tuple[float, float] | None = None) -> "Shape":
        cx, cy = about or (self.size[0] / 2, self.size[1] / 2)
        self.image = self.image.rotate(angle, Image.BICUBIC, center=(cx * FINE, cy * FINE))
        self.pen = ImageDraw.Draw(self.image)
        return self

    @property
    def mask(self) -> np.ndarray:
        """Opacity 0–1, the size of the canvas"""
        full = np.zeros(self.size[::-1], np.float32)
        box = self.image.getbbox()
        if box:  # shrink only the box that has something in it, so a piece made of hundreds of small sheets stays quick
            x0, y0 = max(0, box[0] // FINE - 2), max(0, box[1] // FINE - 2)
            x1, y1 = min(self.size[0], box[2] // FINE + 3), min(self.size[1], box[3] // FINE + 3)
            part = self.image.crop((x0 * FINE, y0 * FINE, x1 * FINE, y1 * FINE)).resize((x1 - x0, y1 - y0), Image.LANCZOS)
            full[y0:y1, x0:x1] = np.asarray(part, np.float32) / 255
        return full


class Sheet:
    """Cut paper in several layers. Each sheet casts a soft shadow on the one below. The light comes from the upper left"""

    def __init__(self, w: int, h: int, seed: int = 1) -> None:
        self.w, self.h, self.seed = w, h, seed
        self.colour, self.alpha = np.zeros((h, w, 3), np.float32), np.zeros((h, w), np.float32)

    def shape(self) -> Shape:
        return Shape(self.w, self.h)

    def put(self, shape: Shape | np.ndarray, colour: str, lift: float = 5, shade: float = 0.10, dots: float = 0.0, grain: float = 0.035) -> "Sheet":
        """Adds a sheet: lift = how high it floats (longer shadow), shade = darker toward the lower right, dots = halftone in the shadow"""
        mask = shape.mask if isinstance(shape, Shape) else shape
        self.seed += 7
        rows, columns = np.where(mask.max(axis=1) > 0.5)[0], np.where(mask.max(axis=0) > 0.5)[0]
        if len(rows) == 0:
            return self
        room = int(lift * 4) + 3  # room for the shadow
        y0, y1 = max(0, rows[0] - room), min(self.h, rows[-1] + room + 1)
        x0, x1 = max(0, columns[0] - room), min(self.w, columns[-1] + room + 1)
        mask, base = mask[y0:y1, x0:x1], self.colour[y0:y1, x0:x1]
        h, w = mask.shape
        if lift > 0:
            moved = cv2.warpAffine(mask, np.float32([[1, 0, lift * 0.5], [0, 1, lift]]), (w, h))
            base = base * (1 - 0.36 * cv2.GaussianBlur(moved, (0, 0), lift * 0.75))[..., None]
        x, y = grid(h, w)
        slope = np.clip(((x + x0 - columns[0]) / max(1, np.ptp(columns)) + (y + y0 - rows[0]) / max(1, np.ptp(rows))) / 2, 0, 1)
        ink = rgb(colour) * (1 + 0.04 - shade * slope)[..., None] * fibre(h, w, self.seed, grain)
        if dots:
            spot = halftone((h, w), np.clip(slope * 1.5 - 0.45, 0, 1) * dots)[..., None]
            ink = ink * (1 - 0.20 * spot)
        self.colour[y0:y1, x0:x1] = base * (1 - mask[..., None]) + ink * mask[..., None]
        self.alpha[y0:y1, x0:x1] = np.maximum(self.alpha[y0:y1, x0:x1], mask)
        return self

    def save(self, border: float = 9, close: float = 10) -> None:
        """Adds the white torn edge and the shadow, then saves under the name of the function that called it"""
        rgba = np.dstack([self.colour, self.alpha * 255]).clip(0, 255).astype(np.uint8)
        room = 72
        rgba = cv2.copyMakeBorder(rgba, room, room, room, room, cv2.BORDER_CONSTANT, value=(0, 0, 0, 0))
        store(sys._getframe(1).f_code.co_name, torn_sticker(rgba, border=border, close=close, seed=self.seed))


def store(name: str, pixels: np.ndarray) -> None:
    """Crops the empty space around the piece, then saves it as .webp"""
    pixels = pixels.round().clip(0, 255).astype(np.uint8)
    if pixels.shape[2] == 4:
        ys, xs = np.where(pixels[..., 3] > 2)
        pixels = pixels[max(0, ys.min() - 2) : ys.max() + 3, max(0, xs.min() - 2) : xs.max() + 3]
    target = ASSETS / f"{name}.webp"
    Image.fromarray(pixels).save(target, quality=86, method=5, alpha_quality=92)
    print(f"{name:14s} {pixels.shape[1]}×{pixels.shape[0]}  {target.stat().st_size // 1024} KB")


# ---------------------------------------------------------------- Full-screen backgrounds
def gradient(stops: list[tuple[float, str]]) -> np.ndarray:
    w, h = FRAME
    y = np.linspace(0, 1, h)
    column = np.stack([np.interp(y, [at for at, _ in stops], [rgb(c)[k] for _, c in stops]) for k in range(3)], 1)
    return column[:, None, :].repeat(w, 1).astype(np.float32)


def painted_sky(name: str, stops: list[tuple[float, str]], cloud: str, shade: str, seed: int, amount: float = 0.85) -> None:
    """A gouache sky with thin, flat bands of cloud"""
    w, h = FRAME
    wide = sum(cv2.resize(noise(h // 2, w // 4, wave, seed + i), (w, h), interpolation=cv2.INTER_CUBIC) * k for i, (wave, k) in enumerate(((120, 1), (48, 0.6), (19, 0.35), (8, 0.2))))
    y = np.linspace(0, 1, h)[:, None]
    band = np.clip(wide * 0.75 - 0.18 - 0.35 * np.abs(y - 0.42), 0, 1) ** 0.8
    light = np.clip(0.5 + 0.5 * (wide - np.roll(wide, -26, axis=0)) * 1.6, 0, 1)[..., None]
    paint = rgb(shade) * (1 - light) + rgb(cloud) * light
    sky = gradient(stops) * strokes(h, w, seed + 20)
    k = (np.clip(band * 1.7, 0, 1) * amount)[..., None]
    store(name, (sky * (1 - k) + paint * k) * strokes(h, w, seed + 30, 6, 0.02) * creases(h, w, seed + 40) * fibre(h, w, seed + 50))


@piece
def bg_morning() -> None:
    painted_sky("bg_morning", [(0, "#6E9FB8"), (0.42, "#A9C6CC"), (0.72, "#E3DFC8"), (1, "#F0DDB8")], "#FBF3E2", "#BACCD1", 11)


@piece
def bg_day() -> None:
    painted_sky("bg_day", [(0, "#66A6C2"), (0.5, "#A6CFD6"), (0.82, "#E4E8D6"), (1, "#F2E8D5")], "#FCF6E8", "#AFC9D3", 23)


@piece
def bg_sunset() -> None:
    painted_sky("bg_sunset", [(0, "#C9533B"), (0.32, "#E58A4C"), (0.66, "#F3C077"), (1, "#F6E0B0")], "#FBE3BC", "#D77F55", 37, 0.75)


@piece
def bg_night() -> None:
    w, h = FRAME
    sky = gradient([(0, "#141A3A"), (0.35, "#2A2558"), (0.62, "#5B3570"), (0.82, "#B4566A"), (1, "#E88B55")]) * strokes(h, w, 41, 10, 0.07)
    rng = np.random.default_rng(8)
    stars = Shape(w, h)
    for _ in range(95):
        stars.disc(rng.uniform(0, w), rng.uniform(0, 1100), float(rng.choice([1.5, 2, 2.5, 4])))
    glow = (stars.mask * np.clip(1.1 - np.linspace(0, 1, h)[:, None] * 1.9, 0, 1))[..., None]
    store("bg_night", (sky * (1 - glow) + rgb("#F8E9C4") * glow) * creases(h, w, 47) * fibre(h, w, 48))


@piece
def bg_rays() -> None:
    w, h = FRAME
    x, y = grid(h, w)
    cx, cy = w / 2, h * 0.47
    turn, far = np.arctan2(y - cy, x - cx), np.hypot(x - cx, y - cy)
    rng, count = np.random.default_rng(4), 14
    ray, shadow = np.zeros((h, w), np.float32), np.zeros((h, w), np.float32)
    for i in range(count):
        wide = np.pi / count * rng.uniform(0.9, 1.08)
        off = np.angle(np.exp(1j * (turn - 2 * np.pi * i / count - rng.uniform(-0.03, 0.03))))
        inside = (wide / 2 - np.abs(off)) * far + noise(h, w, 40, 60 + i) * 2.2
        ray = np.maximum(ray, np.clip(inside / 1.4 + 0.5, 0, 1))
        shadow = np.maximum(shadow, np.exp(np.minimum(inside, 0) / 7) * (inside < 0) * (off > 0))
    ray *= np.clip((far - 60) / 60, 0, 1)
    base = rgb(PARCHMENT) * (1 - 0.10 * shadow[..., None])
    page = base * (1 - ray[..., None]) + rgb("#EBCF9C") * ray[..., None]
    page *= (1 - 0.18 * np.clip((far / (h * 0.62)) ** 2, 0, 1))[..., None]
    store("bg_rays", page * creases(h, w, 71) * fibre(h, w, 72, 0.035) * strokes(h, w, 73, 80, 0.014))


@piece
def bg_red() -> None:
    w, h = FRAME
    x, y = grid(h, w)
    far = np.hypot(x - w / 2, y - h * 0.45) / (h * 0.6)
    dots = halftone((h, w), np.clip(far - 0.18, 0, 1) * 0.9, 26)[..., None]
    store("bg_red", (rgb("#DE3E2D") * (1 - dots) + rgb(DEEP_RED) * dots) * creases(h, w, 81) * fibre(h, w, 82, 0.035) * strokes(h, w, 83, 82, 0.02))


@piece
def bg_kraft() -> None:
    w, h = FRAME
    x, y = grid(h, w)
    lamp = 1.07 - 0.26 * np.clip(np.hypot((x - w * 0.4) / w, (y - h * 0.36) / h) * 1.25, 0, 1) ** 1.7
    speck = np.clip(noise(h, w, 2.2, 91) - 1.05, 0, 1) * 0.35
    store("bg_kraft", rgb("#C8A574") * lamp[..., None] * (1 - speck[..., None]) * creases(h, w, 92, 16, 0.10) * fibre(h, w, 93, 0.05))


# ---------------------------------------------------------------- Mountains, sea and city (middle layer)
def ridge(sheet: Sheet, points: list[tuple[float, float]], colour: str, seed: int, rim: float = 9, **look: float) -> None:
    """Hills torn from paper: the fluffy white line along the ridge is the inside of the paper"""
    path = np.array(smooth_path(points))
    top = np.interp(np.arange(sheet.w), path[:, 0], path[:, 1])[None, :] + noise(1, sheet.w, 26, seed)[0] * 3 + noise(1, sheet.w, 7, seed + 1)[0] * 1.6
    _, y = grid(sheet.h, sheet.w)
    fuzz = rim * (1 + 0.5 * noise(1, sheet.w, 34, seed + 2)[0]) + noise(1, sheet.w, 5, seed + 3)[0] * 1.5
    sheet.put(np.clip(y - top + 0.5, 0, 1), "#F6F0E2", lift=9, shade=0)
    sheet.put(np.clip(y - top - fuzz + 0.5, 0, 1), colour, lift=0, **look)


def pine_tree(sheet: Sheet, x: float, y: float, size: float, colour: str = PINE) -> None:
    sheet.put(sheet.shape().box(x - size * 0.05, y - size * 0.18, size * 0.1, size * 0.22), "#6B4A2E", lift=1)
    for k, wide in ((0.10, 0.31), (0.36, 0.25), (0.62, 0.18)):
        sheet.put(sheet.shape().poly((x - size * wide, y - size * k), (x + size * wide, y - size * k), (x, y - size * (k + 0.42))), colour, lift=3)


@piece
def hills_blue() -> None:
    s = Sheet(1500, 600, 101)
    ridge(s, [(0, 250), (190, 120), (380, 210), (610, 40), (830, 190), (1080, 90), (1290, 200), (1500, 110)], "#A9C2CC", 1, shade=0.05)
    ridge(s, [(0, 330), (240, 250), (470, 330), (720, 210), (960, 320), (1230, 230), (1500, 330)], "#7FA3B3", 2, dots=0.5)
    ridge(s, [(0, 440), (300, 370), (640, 440), (930, 360), (1220, 440), (1500, 380)], "#5B8299", 3, dots=0.6)
    s.save(border=0)


@piece
def hills_green() -> None:
    s = Sheet(1500, 620, 111)
    ridge(s, [(0, 210), (260, 90), (560, 190), (840, 60), (1150, 180), (1500, 80)], "#A7BE7C", 11, shade=0.06)
    ridge(s, [(0, 330), (330, 220), (690, 330), (1040, 210), (1500, 320)], "#7DA25B", 12, dots=0.5)
    for x, y, size in ((150, 300, 130), (235, 286, 96), (1010, 238, 140), (1102, 236, 104), (1180, 250, 122)):
        pine_tree(s, x, y, size)
    ridge(s, [(0, 420), (420, 350), (820, 440), (1200, 350), (1500, 430)], LEAF, 13, dots=0.6)
    s.save(border=0)


@piece
def sea() -> None:
    s = Sheet(1500, 560, 121)
    for row, (y, colour) in enumerate(((60, "#7FB7BF"), (170, "#559CA8"), (290, TEAL), (410, "#1F5F6B"))):
        shift = 75 * (row % 2)
        crest = [(x + shift - 150, y + (34 if i % 2 else 0)) for i, x in enumerate(range(0, 1900, 75))]
        ridge(s, crest, colour, 20 + row, rim=8, dots=0.5, shade=0.06)
    s.save(border=0)


def skyline(s: Sheet, seed: int, tones: list[str], windows: tuple[str, float], base: int, tall: tuple[int, int]) -> None:
    rng, x = np.random.default_rng(seed), -30
    while x < s.w:
        w, h = int(rng.integers(74, 168)), int(rng.integers(*tall))
        top, tone = base - h, tones[int(rng.integers(len(tones)))]
        block = s.shape().box(x, top, w, s.h - top)
        roof = int(rng.integers(4))
        if roof == 0:
            block.poly((x, top + 1), (x + w, top + 1), (x + w / 2, top - w * 0.42))
        elif roof == 1:
            block.box(x + w * 0.2, top - 34, w * 0.6, 40).line((x + w / 2, top - 34), (x + w / 2, top - 92), width=5)
        elif roof == 2:
            block.disc(x + w / 2, top + 2, w / 2, w * 0.36)
        s.put(block, tone, lift=7, dots=0.5)
        lit = s.shape()
        for wx in np.arange(x + 15, x + w - 22, 27):
            for wy in np.arange(top + 22, base + 60, 36):
                if rng.random() < windows[1]:
                    lit.box(wx, wy, 13, 19, 1.5)
        s.put(lit, windows[0], lift=0, shade=0)
        x += w - int(rng.integers(0, 16))


@piece
def city_day() -> None:
    s = Sheet(1500, 640, 131)
    skyline(s, 5, ["#B9C6CB", "#A8B9C2", "#C7CFCB"], ("#E9ECE6", 0.8), 420, (190, 380))
    skyline(s, 9, ["#E3B98C", "#D8806A", "#8FAF9C", "#6F93A6", "#EBD3A0"], ("#FBF4E4", 0.82), 540, (120, 290))
    s.save(border=8, close=5)


@piece
def city_night() -> None:
    s = Sheet(1500, 640, 141)
    skyline(s, 5, ["#3C3566", "#352F5C", "#453B70"], ("#E9B45C", 0.35), 420, (190, 380))
    skyline(s, 9, ["#1F2144", "#27264E", "#1A1C3A", "#30294F"], ("#FFD27A", 0.6), 540, (120, 290))
    s.save(border=7, close=5)


# ---------------------------------------------------------------- Sky and light
def cloud(w: int, h: int, puffs: list[tuple[float, float, float]], light: str, dark: str, seed: int) -> Sheet:
    """A paper cloud in two layers, dark below and light above, with a flat base"""
    s = Sheet(w, h, seed)
    floor = max(y + r * 0.55 for _, y, r in puffs)
    back, front = s.shape(), s.shape()
    for x, y, r in puffs:
        back.disc(x, y, r)
        front.disc(x - r * 0.10, y - r * 0.16, r * 0.80)
    left, right = puffs[0], puffs[-1]
    spine = [(left[0], left[1]), *((x, y) for x, y, _ in puffs[1:-1]), (right[0], right[1])]
    back.poly(*spine, (right[0], floor), (left[0], floor)).cut().box(0, floor, w, h)
    front.poly(*((x - 6, y - 10) for x, y in spine), (right[0] - 6, floor - 24), (left[0] - 6, floor - 24)).cut().box(0, floor - 24, w, h)
    s.put(back, dark, lift=0, shade=0.05)
    return s.put(front, light, lift=7, shade=0.05)


PUFFS = [(110, 190, 78), (215, 130, 104), (345, 110, 100), (455, 170, 88), (560, 205, 58)]


@piece
def cloud_a() -> None:
    cloud(660, 290, PUFFS, "#FFFBF1", "#C9D8DC", 151).save()


@piece
def cloud_b() -> None:
    cloud(900, 230, [(90, 160, 52), (190, 120, 74), (320, 96, 84), (460, 118, 70), (590, 88, 78), (720, 124, 66), (815, 160, 44)], "#FFFBF1", "#CFDCDD", 152).save()


@piece
def cloud_c() -> None:
    cloud(400, 190, [(70, 120, 46), (150, 84, 62), (240, 92, 58), (320, 126, 40)], "#FFFBF1", "#CBD9DD", 153).save()


@piece
def cloud_night() -> None:
    cloud(660, 290, PUFFS, "#8C82B4", "#5F5791", 154).save()


@piece
def sun() -> None:
    n = 860
    s = Sheet(n, n, 161)
    x, y = grid(n, n)
    far = np.hypot(x - n / 2, y - n / 2)
    mask = np.clip((410 + noise(n, n, 120, 3) * 2 - far) / 1.2 + 0.5, 0, 1)
    s.put(mask, "#E8503A", lift=0, shade=0)
    low = np.clip((y / n - 0.3) * 1.1, 0, 1)[..., None]
    dots = halftone((n, n), np.clip(far / 410 - 0.45, 0, 1) * 1.05, 13)[..., None]
    s.colour = (s.colour * (1 - low) + rgb("#F4A93A") * low) * (1 - 0.30 * dots) + rgb(DEEP_RED) * 0.30 * dots
    s.save(border=11, close=5)


@piece
def moon() -> None:
    n = 420
    s = Sheet(n, n, 171)
    s.put(s.shape().disc(n / 2, n / 2, 200), "#F7E6BC", lift=0)
    for x, y, r in ((150, 140, 34), (265, 210, 46), (170, 280, 26), (300, 110, 18), (120, 220, 14)):
        s.put(s.shape().disc(x, y, r), "#E6CF9B", lift=0, shade=0.04)
    s.save(close=4)


@piece
def lights() -> None:
    """Three strings of lights from edge to edge"""
    w, h = 1240, 400
    s = Sheet(w, h, 181)
    glow = np.zeros((h, w), np.float32)
    x, y = grid(h, w)
    for (x0, y0, x1, y1, sag), count, seed in (((-30, 40, 660, 20, 150), 8, 1), ((580, 24, w + 30, 70, 170), 8, 2), ((-30, 150, w + 30, 130, 120), 12, 3)):
        t = np.linspace(0, 1, 200)
        wire = list(zip(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + sag * 4 * t * (1 - t)))
        s.put(s.shape().line(*wire, width=3.4), "#17131F", lift=0)
        rng = np.random.default_rng(seed)
        for i in range(count):
            cx, cy = wire[int((i + 0.5) / count * 199)]
            colour = ["#FFD680", "#FFC95C", "#FFE3A0", "#FF9E5E"][int(rng.integers(4))]
            s.put(s.shape().box(cx - 7, cy - 2, 14, 15), "#1D1826", lift=0)
            s.put(s.shape().disc(cx, cy + 26, 17), "#FFF6DE", lift=0, shade=0)
            s.put(s.shape().disc(cx, cy + 26, 14), colour, lift=0, shade=0)
            glow = np.maximum(glow, np.exp(-((np.hypot(x - cx, y - cy - 26) / 46) ** 2)) * 0.42)
    a = s.alpha + glow * (1 - s.alpha)
    colour = (s.colour * s.alpha[..., None] + rgb("#FFD27A") * (glow * (1 - s.alpha))[..., None]) / np.maximum(a, 1e-3)[..., None]
    store("lights", np.dstack([colour, a * 255]))


@piece
def birds() -> None:
    s = Sheet(520, 300, 185)
    for x, y, k in ((130, 190, 1.0), (300, 90, 0.8), (420, 210, 0.6)):
        wing = [(x - 110 * k, y - 34 * k), (x - 56 * k, y - 52 * k), (x, y), (x + 56 * k, y - 52 * k), (x + 110 * k, y - 34 * k), (x + 52 * k, y - 22 * k), (x, y + 26 * k), (x - 52 * k, y - 22 * k)]
        s.put(s.shape().poly(*wing), INK, lift=0)
    s.save(border=7, close=3)


def steam_wisp(name: str, seed: int, h: int, sway: float, wide: float) -> None:
    w = 260
    x, y = grid(h, w)
    t, phase = y / h, np.random.default_rng(seed).uniform(0, 6.28)
    middle = w / 2 + np.sin(t * 7.2 + phase) * sway * (0.35 + 0.65 * t)
    half = wide * np.sin(np.clip(t, 0, 1) * np.pi) ** 0.8 * (0.65 + 0.35 * np.sin(t * 9 + phase))
    mask = np.clip((half - np.abs(x - middle)) / 1.3 + 0.5, 0, 1)
    rgba = np.dstack([rgb("#FBF5E6") * fibre(h, w, seed), mask * 242]).clip(0, 255).astype(np.uint8)
    store(name, torn_sticker(cv2.copyMakeBorder(rgba, 60, 60, 60, 60, cv2.BORDER_CONSTANT, value=(251, 245, 230, 0)), border=0, seed=seed))


@piece
def steam_a() -> None:
    steam_wisp("steam_a", 9, 430, 38, 28)


@piece
def steam_b() -> None:
    steam_wisp("steam_b", 14, 360, 30, 22)


# ---------------------------------------------------------------- Table and ground
def cloth(name: str, light: str, dark: str, seed: int) -> None:
    """A checked tablecloth with a slightly wavy top edge. The ground for scenes with food or things on a table"""
    w, h, cell = 1500, 620, 74
    s = Sheet(w, h, seed)
    x, y = grid(h, w)
    lean = x + 0.06 * y + noise(h, w, 170, seed) * 5
    across, down = (np.floor(lean / cell) % 2), (np.floor((y + noise(h, w, 170, seed + 1) * 5) / cell) % 2)
    ink = np.where((across + down)[..., None] == 2, rgb(dark), np.where((across + down)[..., None] == 1, (rgb(dark) + rgb(light)) / 2, rgb(light)))
    weave = 1 + 0.03 * np.sin(x * 2.1) * np.sin(y * 2.1)
    folds = 1 + 0.07 * noise(h, w, 120, seed + 2) * np.clip(y / 260, 0, 1)
    top = 26 + 9 * noise(1, w, 90, seed + 3)[0] + 2.5 * noise(1, w, 12, seed + 4)[0]
    s.put(np.clip(y - top + 0.5, 0, 1), light, lift=0)
    s.colour = ink * (weave * folds)[..., None] * fibre(h, w, seed + 5) * (s.alpha[..., None] > 0)
    hem = np.clip(1 - np.abs(y - top - 15) / 2.2, 0, 1)[..., None]
    s.colour = s.colour * (1 - 0.5 * hem) + rgb(CREAM) * 0.5 * hem
    rgba = np.dstack([s.colour, s.alpha * 255]).clip(0, 255).astype(np.uint8)
    store(name, torn_sticker(cv2.copyMakeBorder(rgba, 72, 0, 0, 0, cv2.BORDER_CONSTANT, value=(0, 0, 0, 0)), border=5, close=4, seed=seed))


@piece
def cloth_red() -> None:
    cloth("cloth_red", "#F6EBDA", "#CF4334", 201)


@piece
def cloth_blue() -> None:
    cloth("cloth_blue", "#EFF1EA", "#4F7FA6", 202)


@piece
def ground() -> None:
    """A paper street: a line of grass, the sidewalk and the road"""
    s = Sheet(1500, 460, 205)
    ridge(s, [(0, 60), (380, 44), (760, 66), (1120, 46), (1500, 60)], LEAF, 31, dots=0.4)
    ridge(s, [(0, 128), (500, 120), (1000, 130), (1500, 122)], "#D8C39B", 32, dots=0.3)
    ridge(s, [(0, 196), (700, 190), (1500, 196)], "#5E626B", 33, dots=0.4)
    dash = s.shape()
    for at in range(40, 1500, 210):
        dash.poly((at, 316), (at + 118, 314), (at + 118, 330), (at, 332))
    s.put(dash, CREAM, lift=0)
    s.save(border=0)


# ---------------------------------------------------------------- Blank paper for text
@piece
def badge() -> None:
    n = 340
    s = Sheet(n, n, 211)
    turn = np.linspace(0, 2 * np.pi, 361)[:-1]
    r = 158 + 8 * np.cos(turn * 18)
    s.put(s.shape().poly(*zip(n / 2 + r * np.cos(turn), n / 2 + r * np.sin(turn))), GOLD, lift=0, dots=0.6)
    s.put(s.shape().disc(n / 2, n / 2, 130).cut().disc(n / 2, n / 2, 125), "#4A3212", lift=0, shade=0)
    s.save(border=7, close=4)


@piece
def tag() -> None:
    """A blank price tag. Put the text at x 58% y 49.5%"""
    w, h = 720, 250
    s = Sheet(w, h, 221)
    s.put(s.shape().poly((78, 16), (w - 16, 16), (w - 16, h - 16), (78, h - 16), (16, h - 72), (16, 72)), "#F0E2C2", lift=0, shade=0.07, grain=0.06)
    stain = np.clip(noise(h, w, 80, 5) - 0.5, 0, 1)[..., None] * 0.10
    s.colour *= 1 - stain
    rule = [(86, 30), (w - 30, 30), (w - 30, h - 30), (86, h - 30), (30, h - 78), (30, 78), (86, 30)]
    s.put(s.shape().line(*rule, width=2.6), "#8C7449", lift=0, shade=0)
    s.put(s.shape().disc(66, h / 2, 23).cut().disc(66, h / 2, 12), "#B98A3E", lift=2, shade=0.3)
    hole = s.shape().disc(66, h / 2, 12).mask
    s.alpha *= 1 - hole
    s.save(border=7, close=0)


@piece
def note() -> None:
    """A note held by a strip of tape. A short text fits in the middle"""
    w, h = 560, 560
    s = Sheet(w, h, 231)
    s.put(s.shape().poly((30, 52), (530, 44), (536, 524), (24, 530)), "#FBE9A9", lift=0, shade=0.12, grain=0.05)
    for at in range(150, 500, 62):
        s.put(s.shape().line((60, at), (500, at - 3), width=2.2), "#D9BE6B", lift=0, shade=0)
    s.put(s.shape().poly((196, 18), (362, 10), (366, 74), (200, 82)), "#E9D3A6", lift=3, grain=0.07)
    s.save(border=5, close=3)


@piece
def newsprint() -> None:
    """A blank newspaper page, folded across the middle"""
    w, h = 1040, 1400
    x, y = grid(h, w)
    page = rgb("#EADFC4") * (creases(h, w, 241, 6, 0.05) * fibre(h, w, 242, 0.05))
    edge = np.minimum.reduce([x, w - x, y, h - y])
    page *= (1 - 0.14 * np.exp(-edge / 70))[..., None]
    fold = y - h * 0.505 + 3 * noise(1, w, 200, 7)[0]
    page *= (1 + 0.06 * np.exp(-((fold - 5) ** 2) / 26) - 0.16 * np.exp(-((fold + 3) ** 2) / 30) - 0.05 * np.exp(-np.maximum(fold, 0) / 60) * (fold > 0))[..., None]
    rgba = np.dstack([page, np.full((h, w), 255)]).clip(0, 255).astype(np.uint8)
    store("newsprint", torn_sticker(cv2.copyMakeBorder(rgba, 72, 72, 72, 72, cv2.BORDER_CONSTANT, value=(234, 223, 196, 0)), border=4, close=2, seed=243))


@piece
def bubble() -> None:
    """An empty speech bubble. Put the text at x 50% y 42%"""
    s = Sheet(760, 520, 251)
    s.put(s.shape().box(20, 20, 720, 360, 120).poly((170, 360), (330, 360), (190, 496)), CREAM, lift=0, shade=0.05)
    s.save(border=10, close=6)


# ---------------------------------------------------------------- Leaves and flowers
def leaf_blade(length: float, wide: float, lobes: int = 0) -> list[tuple[float, float]]:
    """One leaf, pointing up, with its base at (0, 0)"""
    t = np.linspace(0, 1, 60)
    half = wide * np.sin(np.pi * t**0.72) ** 0.9
    if lobes:
        half = half * (0.62 + 0.38 * np.abs(np.sin(np.pi * lobes * t)) ** 0.5)
    left = [(-a, -b * length) for a, b in zip(half, t)]
    return left + [(a, -b * length) for a, b in zip(half[::-1], t[::-1])]


def turned(points: list[tuple[float, float]], angle: float, x: float, y: float) -> list[tuple[float, float]]:
    a = np.radians(angle)
    return [(x + px * np.cos(a) - py * np.sin(a), y + px * np.sin(a) + py * np.cos(a)) for px, py in points]


def put_leaf(s: Sheet, x: float, y: float, length: float, wide: float, angle: float, colour: str, vein: str, lobes: int = 0) -> None:
    s.put(s.shape().poly(*turned(leaf_blade(length, wide, lobes), angle, x, y)), colour, lift=6, shade=0.22, dots=0.7)
    ribs = s.shape().line(*turned([(0, 0), (0, -length * 0.94)], angle, x, y), width=4)
    for t in np.linspace(0.16, 0.78, 6):
        reach = wide * np.sin(np.pi * t**0.72) * 0.8
        for side in (-1, 1):
            ribs.line(*turned([(0, -t * length), (side * reach, -(t + 0.12) * length)], angle, x, y), width=2)
    s.put(ribs, vein, lift=0, shade=0)


def put_flower(s: Sheet, x: float, y: float, r: float, petals: int, outer: str, inner: str, heart: str, turn: float = 0) -> None:
    for ring, (size, colour) in enumerate(((1.0, outer), (0.66, inner))):
        for i in range(petals):
            angle = turn + 360 * (i + 0.5 * ring) / petals
            s.put(s.shape().poly(*turned(leaf_blade(r * size, r * size * 0.36), angle, x, y)), colour, lift=4, shade=0.16, dots=0.5)
    s.put(s.shape().disc(x, y, r * 0.20), heart, lift=4, shade=0.2)
    dots = s.shape()
    for i in range(9):
        a = 2 * np.pi * i / 9
        dots.disc(x + r * 0.125 * np.cos(a), y + r * 0.125 * np.sin(a), r * 0.022)
    s.put(dots, "#7A4A16", lift=0, shade=0)


@piece
def flower_red() -> None:
    s = Sheet(620, 620, 261)
    for angle, length in ((-128, 280), (128, 280), (178, 250)):
        put_leaf(s, 310, 310, length, 66, angle, LEAF, "#B9D29A")
    put_flower(s, 310, 300, 268, 7, RED, CORAL, GOLD, 8)
    s.save()


@piece
def flower_blue() -> None:
    s = Sheet(560, 560, 262)
    for angle in (-140, 140):
        put_leaf(s, 280, 280, 250, 58, angle, "#3F7A5A", "#B9D29A")
    put_flower(s, 280, 270, 240, 8, SLATE, SKY, GOLD, 0)
    s.save()


@piece
def leaf_big() -> None:
    s = Sheet(560, 820, 263)
    s.put(s.shape().line((280, 800), (284, 560), width=13), "#3C6B3E", lift=0)
    put_leaf(s, 280, 660, 620, 236, 0, LEAF, "#C7DBA4", lobes=7)
    s.save(close=6)


@piece
def fern() -> None:
    """A fern with pairs of leaflets that get smaller toward the tip"""
    s = Sheet(620, 900, 264)
    stem = smooth_path([(300, 880), (318, 640), (300, 380), (330, 70)])
    s.put(s.shape().line(*stem, width=9), "#3C6B3E", lift=3)
    for i, t in enumerate(np.linspace(0.10, 0.96, 13)):
        x, y = stem[int(t * (len(stem) - 1))]
        size = 250 * np.sin(np.pi * (0.24 + 0.72 * t)) ** 0.8
        for side in (-1, 1):
            colour = [LEAF, "#3F7A5A", "#5C9A56"][(i + (side > 0)) % 3]
            s.put(s.shape().poly(*turned(leaf_blade(size, size * 0.16), side * (66 - 22 * t), x, y)), colour, lift=4, shade=0.18, dots=0.5)
    s.save(border=8, close=7)


@piece
def wipe() -> None:
    """The strip of flowers for the wipe. It covers the whole screen"""
    s = Sheet(1240, 1010, 271)
    rng = np.random.default_rng(12)
    spots = [(x + rng.uniform(-40, 40), y + rng.uniform(-40, 40)) for y in range(120, 1010, 210) for x in range(60, 1300, 250)]
    for x, y in spots:
        put_leaf(s, x, y + 130, float(rng.uniform(260, 380)), float(rng.uniform(56, 96)), float(rng.uniform(-70, 70)), str(rng.choice([PINE, "#2F5D43", LEAF, "#3F7A5A"])), "#A9C98C", int(rng.choice([0, 0, 6])))
    kinds = [(RED, CORAL), (SLATE, SKY), ("#E9A23B", "#F6D27A"), (PINK, "#F6D5D8"), (LILAC, "#CFC3E4")]
    for i, (x, y) in enumerate(spots):
        outer, inner = kinds[i % len(kinds)]
        put_flower(s, x + 60 * (-1) ** i, y, float(rng.uniform(92, 142)), int(rng.integers(6, 9)), outer, inner, GOLD if outer != "#E9A23B" else "#7A4A16", float(rng.uniform(0, 60)))
    plants = Image.fromarray(np.dstack([s.colour, s.alpha * 255]).clip(0, 255).astype(np.uint8))
    band = torn_sticker(np.asarray(wipe_band(plants, 3)), seed=5)
    target = ASSETS / "wipe.webp"  # has to be exactly 1240×2900, so it isn't cropped
    Image.fromarray(band).save(target, quality=80, method=5, alpha_quality=90)
    print(f"{'wipe':14s} {band.shape[1]}×{band.shape[0]}  {target.stat().st_size // 1024} KB")


# ---------------------------------------------------------------- Subjects and props
@piece
def balloon() -> None:
    """A striped hot-air balloon"""
    s = Sheet(760, 1080, 301)
    profile = np.array(smooth_path([(0, 24), (210, 80), (326, 230), (330, 380), (250, 560), (130, 730), (84, 800)]))

    def gore(k: float) -> Shape:
        """Half the width of the fabric times k, so the stripes curve around the ball"""
        half = np.clip(profile[:, 0], 0, None) * k
        return s.shape().poly(*zip(380 - half, profile[:, 1]), *zip((380 + half)[::-1], profile[::-1, 1]))

    for k, colour in ((1.0, RED), (0.84, CREAM), (0.62, RED), (0.38, CREAM), (0.14, RED)):
        s.put(gore(k), colour, lift=0 if k == 1 else 4, shade=0.18, dots=0.7)
    band = np.minimum(gore(1.0).mask, s.shape().poly((0, 430), (760, 430), (760, 520), (0, 520)).mask)
    s.put(band, GOLD, lift=3, shade=0.2, dots=0.7)
    zig = s.shape()
    for at in range(40, 760, 60):
        zig.poly((at, 442), (at + 30, 508), (at + 60, 442))
    s.put(np.minimum(band, zig.mask), TEAL, lift=0, shade=0.2)
    ropes = s.shape()
    for x0, x1 in ((300, 322), (354, 360), (406, 400), (460, 438)):
        ropes.line((x0, 800), (x1, 908), width=4.5)
    s.put(ropes, "#5B4228", lift=0)
    s.put(s.shape().poly((292, 792), (468, 792), (456, 822), (304, 822)), DEEP_RED, lift=3)
    s.put(s.shape().poly((308, 900), (452, 900), (438, 1040), (322, 1040)), WOOD, lift=4, shade=0.25, dots=0.6)
    weave = s.shape()
    for y in (930, 960, 990, 1020):
        weave.line((314, y), (446, y), width=3)
    for x in range(336, 446, 26):
        weave.line((x, 910), (x, 1036), width=2.4)
    s.put(weave, "#7E5129", lift=0, shade=0)
    s.put(s.shape().box(298, 890, 164, 24, 10), "#7E5129", lift=3)
    s.save()


@piece
def camera() -> None:
    """An old film camera"""
    s = Sheet(900, 680, 311)
    s.put(s.shape().box(60, 150, 780, 470, 54), TEAL, lift=0, dots=0.5)
    s.put(s.shape().box(60, 150, 780, 130, 54).box(60, 220, 780, 60), CREAM, lift=5, shade=0.07)
    s.put(s.shape().poly((300, 160), (350, 60), (550, 60), (600, 160)), CREAM, lift=0, shade=0.09)
    s.put(s.shape().box(378, 86, 144, 66, 12), INK, lift=3)
    s.put(s.shape().box(392, 98, 116, 42, 8), SKY, lift=0, shade=0.35)
    s.put(s.shape().box(130, 104, 116, 54, 14), RED, lift=3)
    s.put(s.shape().box(660, 112, 104, 46, 12), "#6B6F78", lift=3, dots=0.5)
    s.put(s.shape().box(656, 182, 132, 74, 12), INK, lift=3)
    s.put(s.shape().box(668, 193, 108, 52, 8), "#F7E3A2", lift=0, shade=0.25)
    for r, colour in ((214, INK), (188, "#6B6F78"), (170, INK), (124, NAVY), (92, "#3E5F93"), (52, NAVY)):
        s.put(s.shape().disc(450, 402, r), colour, lift=6 if r == 214 else 3, shade=0.2, dots=0.4)
    s.put(s.shape().disc(406, 352, 30, 22).disc(498, 452, 13), "#DCEBF0", lift=0, shade=0)
    s.put(s.shape().disc(136, 330, 20), GOLD, lift=3)
    s.save()


@piece
def notebook() -> None:
    """An open notebook"""
    s = Sheet(980, 700, 321)
    s.put(s.shape().box(20, 40, 940, 630, 26), DEEP_RED, lift=0, dots=0.5)
    for x0, x1 in ((46, 484), (496, 934)):
        s.put(s.shape().box(x0, 58, x1 - x0, 590, 12), "#F1E6CD", lift=4, shade=0.05)
        s.put(s.shape().box(x0 + (4 if x0 < 400 else 0), 52, x1 - x0 - 4, 586, 12), CREAM, lift=3, shade=0.09)
    rules = s.shape()
    for y in range(132, 620, 62):
        rules.line((84, y), (446, y), width=2.4).line((534, y), (896, y), width=2.4)
    s.put(rules, "#A9C2CC", lift=0, shade=0)
    s.put(s.shape().line((120, 60), (120, 632), width=2.4), "#E3A69B", lift=0, shade=0)
    rings = s.shape()
    for y in range(92, 640, 52):
        rings.box(466, y, 48, 15, 7)
    s.put(rings, "#6B6F78", lift=4, shade=0.3)
    s.save()


@piece
def pencil() -> None:
    """A pencil that points left. Turn it with rotateDeg"""
    s = Sheet(900, 150, 331)
    s.put(s.shape().poly((20, 75), (150, 24), (150, 126)), "#EBCB9B", lift=0, shade=0.15)
    s.put(s.shape().poly((20, 75), (66, 57), (66, 93)), INK, lift=0)
    s.put(s.shape().box(146, 24, 590, 102), GOLD, lift=0, shade=0.1)
    s.put(s.shape().box(146, 58, 590, 34), "#E3A72E", lift=2, shade=0.05)
    s.put(s.shape().box(730, 20, 62, 110, 6), "#B9BEC6", lift=3, shade=0.25, dots=0.5)
    s.put(s.shape().box(786, 24, 92, 102, 26), PINK, lift=0, shade=0.2)
    s.save(border=8)


@piece
def scissors() -> None:
    """Open scissors, pointing up"""
    s = Sheet(760, 1000, 341)
    pivot = (380, 560)
    for angle, blade, ring in ((20, "#AEB6BF", DEEP_RED), (-20, "#CFD6DB", RED)):
        side = 1 if angle > 0 else -1
        half = s.shape().poly((348, 600), (352, 300), (380 + side * 14, 60), (412, 320), (412, 600))
        s.put(half.turned(-angle, pivot), blade, lift=6, shade=0.22, dots=0.5)
        s.put(s.shape().line((380, 90), (380 - side * 6, 540), width=5).turned(-angle, pivot), "#8C949E", lift=0, shade=0)
        grip = s.shape().line(*turned([(0, 20), (0, 130)], angle, *pivot), width=66)
        cx, cy = turned([(0, 265)], angle, *pivot)[0]
        grip.disc(cx, cy, 118, 142).cut().disc(cx, cy, 66, 90)
        s.put(grip, ring, lift=6, shade=0.18, dots=0.6)
    s.put(s.shape().disc(*pivot, 27), GOLD, lift=4, shade=0.3)
    s.put(s.shape().line((364, 570), (396, 550), width=6), "#7A4A16", lift=0)
    s.save()


@piece
def clapper() -> None:
    """A clapperboard. Text fits on the blank board at x 50% y 66%"""
    s = Sheet(960, 860, 351)

    def striped(top: float) -> np.ndarray:
        bars = s.shape()
        for at in range(-60, 1000, 172):
            bars.poly((at, top + 100), (at + 86, top + 100), (at + 146, top), (at + 60, top))
        return np.minimum(bars.mask, s.shape().box(60, top, 840, 100, 14).mask)

    s.put(s.shape().box(60, 280, 840, 540, 24), "#2C3038", lift=0, dots=0.4)
    s.put(s.shape().box(60, 280, 840, 100, 14), INK, lift=2)
    s.put(striped(280), CREAM, lift=0, shade=0.05)
    turn = cv2.getRotationMatrix2D((92, 250), 11, 1)
    arm = cv2.warpAffine(s.shape().box(60, 166, 840, 100, 14).mask, turn, (s.w, s.h))
    s.put(arm, INK, lift=6)
    s.put(np.minimum(arm, cv2.warpAffine(striped(166), turn, (s.w, s.h))), CREAM, lift=0, shade=0.05)
    s.put(s.shape().disc(104, 264, 30), GOLD, lift=4, shade=0.3)
    rules = s.shape().line((96, 700), (864, 700), width=3.5)
    for x in (352, 608):
        rules.line((x, 700), (x, 796), width=3.5)
    s.put(rules, "#8C949E", lift=0, shade=0)
    s.save()


@piece
def phone() -> None:
    """A phone with a blank screen. Put the text at x 50% y 50%"""
    s = Sheet(520, 940, 361)
    s.put(s.shape().box(20, 20, 480, 900, 66), INK, lift=0)
    s.put(s.shape().box(42, 46, 436, 848, 46), "#F6E2B6", lift=0, shade=0.08)
    s.put(s.shape().box(198, 60, 124, 26, 13), INK, lift=0)
    s.put(s.shape().box(180, 866, 160, 8, 4), "#8C7449", lift=0)
    s.save()


@piece
def megaphone() -> None:
    s = Sheet(900, 700, 371)
    s.put(s.shape().poly((250, 236), (700, 60), (700, 560), (250, 404)), RED, lift=0, shade=0.2, dots=0.7)
    s.put(s.shape().disc(706, 310, 74, 256), CREAM, lift=5, shade=0.12)
    s.put(s.shape().disc(714, 310, 50, 212), "#6E1F18", lift=0, shade=-0.2)
    s.put(s.shape().disc(716, 310, 22, 70), GOLD, lift=3)
    s.put(s.shape().box(96, 226, 170, 188, 40), CREAM, lift=5, dots=0.4)
    s.put(s.shape().poly((210, 410), (300, 410), (338, 610), (242, 628)), NAVY, lift=4, dots=0.5)
    s.put(s.shape().box(250, 216, 34, 208, 12), GOLD, lift=4)
    s.save()


@piece
def cup() -> None:
    """A coffee cup on a saucer"""
    s = Sheet(820, 620, 381)
    s.put(s.shape().disc(400, 508, 372, 78), "#DCE4E0", lift=0, dots=0.4)
    s.put(s.shape().disc(400, 494, 300, 54), CREAM, lift=3)
    s.put(s.shape().disc(640, 270, 112).cut().disc(634, 270, 64), "#E5573F", lift=4, dots=0.5)
    s.put(s.shape().poly((160, 160), (640, 160), (600, 380), (520, 480), (280, 480), (200, 380)), RED, lift=5, dots=0.7)
    s.put(s.shape().disc(400, 160, 240, 62), "#E5573F", lift=4)
    s.put(s.shape().disc(400, 164, 210, 46), "#5A3319", lift=0, shade=-0.15)
    s.put(s.shape().disc(360, 156, 96, 17), "#8A5630", lift=0)
    s.put(s.shape().line((210, 262), (236, 392), width=13), "#F3907C", lift=0)
    s.save()


@piece
def paper_plane() -> None:
    s = Sheet(760, 480, 391)
    s.put(s.shape().poly((30, 250), (730, 30), (330, 330)), CREAM, lift=0, shade=0.08)
    s.put(s.shape().poly((330, 330), (730, 30), (500, 440)), "#E3E6DF", lift=4, shade=0.12)
    s.put(s.shape().poly((330, 330), (730, 30), (386, 356), (350, 452)), "#B9C6CB", lift=3, shade=0.15, dots=0.5)
    s.save(close=5)


@piece
def heart() -> None:
    s = Sheet(520, 480, 401)
    t = np.linspace(0, 2 * np.pi, 200)
    x, y = 16 * np.sin(t) ** 3, 13 * np.cos(t) - 5 * np.cos(2 * t) - 2 * np.cos(3 * t) - np.cos(4 * t)
    s.put(s.shape().poly(*zip(260 + x * 13.6, 214 - y * 13.6)), RED, lift=0, dots=0.8)
    s.put(s.shape().line((124, 172), (130, 126), (168, 98), width=16, curved=True), "#F3907C", lift=0)
    s.save()


@piece
def star() -> None:
    s = Sheet(480, 480, 411)
    spikes = [(240 + r * np.sin(a), 246 - r * np.cos(a)) for a, r in zip(np.linspace(0, 2 * np.pi, 11)[:-1], [214, 98] * 5)]
    s.put(s.shape().poly(*spikes), GOLD, lift=0, shade=0.14, dots=0.8)
    s.save(close=5)


# ---------------------------------------------------------------- Food and coffee
COFFEE, GROUNDS, CREMA, STEEL = "#4A2A17", "#6B4226", "#B9824F", "#9FB0B8"
DARK_TEAL, GLASS = "#245F66", "#D9E9EA"


@piece
def bowl() -> None:
    """A noodle bowl with a blue pattern, noodles, egg and greens"""
    s = Sheet(920, 640, 421)
    s.put(s.shape().line((560, 150), (850, 24), width=20), "#8A5228", lift=4, dots=0.4)
    s.put(s.shape().line((600, 176), (884, 70), width=20), WOOD, lift=5, dots=0.4)
    s.put(s.shape().disc(450, 210, 400, 92), CREAM, lift=5, shade=0.12)
    s.put(s.shape().disc(450, 212, 356, 70), "#B8652B", lift=0, shade=-0.12)
    for i in range(11):
        x = 190 + i * 36
        s.put(s.shape().line((x - 40, 236), (x, 190 + (i % 3) * 8), (x + 60, 214), (x + 104, 190 + (i % 2) * 22), width=15, curved=True), ("#F7E6BE", "#EBCF94", "#FAF0D2")[i % 3], lift=2)
    s.put(s.shape().disc(300, 206, 82, 44), CREAM, lift=4)
    s.put(s.shape().disc(304, 204, 42, 24), AMBER, lift=2, shade=0.2)
    for x, y, turn in ((520, 188, 20), (580, 214, -14), (470, 226, 6)):
        s.put(s.shape().blob((x - 54, y), (x, y - 22), (x + 54, y), (x, y + 20)).turned(turn, (x, y)), LEAF if turn > 0 else LIME, lift=4, dots=0.5)
    s.put(s.shape().disc(660, 206, 34, 18), RED, lift=3, dots=0.5)
    s.put(s.shape().poly((50, 226), *[(450 - 400 * np.cos(a), 218 + 84 * np.sin(a)) for a in np.linspace(0.06, np.pi - 0.06, 40)], (850, 226), (770, 430), (640, 540), (260, 540), (130, 430)), CREAM, lift=5, shade=0.14, dots=0.6)
    s.put(s.shape().line(*[(450 - 388 * np.cos(a), 246 + 84 * np.sin(a)) for a in np.linspace(0.1, np.pi - 0.1, 30)], width=12), "#4F86B8", lift=0)
    for i in range(6):
        x = 226 + i * 90
        s.put(s.shape().disc(x, 420 - 0.0011 * (x - 450) ** 2, 30).cut().disc(x, 420 - 0.0011 * (x - 450) ** 2, 17), "#4F86B8", lift=0)
    s.put(s.shape().box(300, 530, 300, 54, 14), "#E3DAC4", lift=4, dots=0.5)
    s.save()


@piece
def noodle_lift() -> None:
    """Chopsticks lifting noodles"""
    s = Sheet(760, 1000, 461)
    for i in range(13):
        x, low = 150 + i * 23, 900 - 26 * abs(i - 6) + (i * 37) % 50
        sway = 20 if i % 2 else -20
        s.put(s.shape().line((x + 6, 250), (x + sway, 430), (x - sway, 620), (x + sway * 0.6, low), width=19, curved=True), ("#F7E6BE", "#EBCF94", "#FAF0D2")[i % 3], lift=3)
    s.put(s.shape().line((60, 300), (735, 120), width=26), WOOD, lift=6, dots=0.5)
    s.put(s.shape().line((70, 220), (735, 50), width=26), "#8A5228", lift=6, dots=0.5)
    s.save(close=3)


def put_dripper(s: Sheet, cx: float, top: float, k: float, coffee: bool = False) -> None:
    """A cone dripper with its paper filter, 500×k wide at the top and 470×k tall"""

    def p(x: float, y: float) -> tuple[float, float]:
        return cx + x * k, top + y * k

    s.put(s.shape().line(p(170, 110), p(330, 96), p(340, 220), p(120, 262), width=36 * k, curved=True), DARK_TEAL, lift=5, dots=0.5)
    s.put(s.shape().poly(p(-236, 60), p(-258, -42), p(-90, -14), p(60, -46), p(262, -78), p(236, 60)), "#E9DDC4", lift=0, shade=0.06)
    s.put(s.shape().disc(*p(0, 60), 250 * k, 56 * k), TEAL, lift=4)
    s.put(s.shape().disc(*p(0, 58), 224 * k, 42 * k), COFFEE if coffee else CREAM, lift=0, shade=-0.1 if coffee else 0.12)
    if coffee:
        s.put(s.shape().disc(*p(-30, 54), 120 * k, 17 * k), CREMA, lift=0)
    rim = [p(250 * np.cos(a), 60 + 56 * np.sin(a)) for a in np.linspace(np.pi, 0, 40)]
    s.put(s.shape().poly(p(-250, 64), *rim, p(74, 400), p(-74, 400)), TEAL, lift=5, dots=0.8, shade=0.16)
    for x0, x1 in ((-168, -48), (-84, -22), (4, 4), (92, 30), (174, 54)):
        s.put(s.shape().line(p(x0, 150), p(x1, 380), width=9 * k), "#56A6AA", lift=0)
    s.put(s.shape().box(*p(-190, 392), 380 * k, 40 * k, 18 * k), DARK_TEAL, lift=5, dots=0.4)
    s.put(s.shape().box(*p(-70, 430), 140 * k, 40 * k, 10 * k), TEAL, lift=3)


@piece
def dripper() -> None:
    """A dripper with its paper filter, from the side"""
    s = Sheet(820, 640, 501)
    put_dripper(s, 370, 110, 1.05)
    s.save()


@piece
def drip_set() -> None:
    """A dripper on a glass server, with coffee already dripping"""
    s = Sheet(860, 960, 511)
    s.put(s.shape().line((590, 610), (730, 620), (720, 790), (620, 820), width=30, curved=True), "#C9DDE0", lift=4, dots=0.3)
    s.put(s.shape().poly((280, 500), (520, 500), (550, 570), (635, 700), (635, 880), (600, 920), (200, 920), (165, 880), (165, 700), (250, 570)), GLASS, lift=5, shade=0.10)
    s.put(s.shape().poly((194, 720), (606, 720), (612, 872), (586, 900), (214, 900), (188, 872)), COFFEE, lift=0, dots=0.5)
    s.put(s.shape().disc(400, 719, 206, 17), CREMA, lift=0)
    s.put(s.shape().line((214, 726), (214, 850), width=14), "#F4FAF9", lift=0)
    put_dripper(s, 400, 104, 0.92, coffee=True)
    s.save()


@piece
def kettle() -> None:
    """A gooseneck kettle, spout to the left"""
    s = Sheet(980, 760, 521)
    s.put(s.shape().line((720, 250), (900, 230), (920, 420), (770, 560), width=46, curved=True), INK, lift=5)
    s.put(s.shape().line((420, 590), (300, 590), (250, 470), (230, 330), (170, 240), (70, 236), width=40, curved=True), "#E5573F", lift=5, dots=0.4)
    s.put(s.shape().poly((430, 230), (730, 230), (800, 640), (770, 680), (390, 680), (360, 640)), RED, lift=6, dots=0.8, shade=0.16)
    s.put(s.shape().box(408, 204, 344, 44, 18), DEEP_RED, lift=4)
    s.put(s.shape().poly((450, 206), (490, 150), (670, 150), (710, 206)), "#E5573F", lift=3, dots=0.4)
    s.put(s.shape().disc(580, 128, 34), INK, lift=4)
    s.put(s.shape().line((452, 300), (416, 590), width=16), "#F3907C", lift=0)
    s.save()


@piece
def water() -> None:
    """The stream of water from the kettle"""
    s = Sheet(200, 360, 531)
    s.put(s.shape().line((70, 40), (108, 96), (120, 180), (122, 320), width=34, curved=True), "#7CC3DA", lift=0, shade=0.05)
    s.put(s.shape().line((74, 58), (104, 104), (114, 184), (115, 308), width=10, curved=True), "#E6F6FA", lift=0)
    s.save(border=6, close=4)


@piece
def scale() -> None:
    """A digital scale with a cup of ground coffee. Text fits on the blank display at x 49% y 80%"""
    s = Sheet(980, 720, 541)
    rng = np.random.default_rng(7)
    s.put(s.shape().blob((220, 262), (328, 144), (490, 66), (652, 144), (760, 262), (490, 270)), GROUNDS, lift=3, dots=0.6, grain=0.12)
    for _ in range(70):
        x = rng.uniform(-0.75, 0.75)
        y = rng.uniform(0.06, 0.92) * (1 - abs(x) ** 1.4) * 196
        s.put(s.shape().disc(490 + x * 270, 262 - y, rng.uniform(4, 9)), str(rng.choice([COFFEE, "#8A5A35", "#3A2011"])), lift=0)
    s.put(s.shape().poly((180, 250), (800, 250), (740, 420), (660, 470), (320, 470), (240, 420)), CREAM, lift=5, dots=0.5, shade=0.14)
    s.put(s.shape().line((196, 282), (784, 282), width=14), TEAL, lift=0)
    s.put(s.shape().box(90, 470, 800, 46, 20), "#C9CFCB", lift=5)
    s.put(s.shape().box(60, 512, 860, 160, 34), "#33383F", lift=6, dots=0.5)
    s.put(s.shape().box(300, 540, 380, 104, 16), "#CFE6C4", lift=0, shade=0.04)
    s.put(s.shape().disc(200, 592, 30), GOLD, lift=3)
    s.put(s.shape().disc(780, 592, 30), RED, lift=3)
    s.save()


@piece
def bloom() -> None:
    """Looking down into the dripper: the coffee bed swells and bubbles"""
    s = Sheet(900, 900, 551)
    rng = np.random.default_rng(5)

    def patch(x: float, y: float, r: float, bump: float) -> Shape:
        turns = np.linspace(0, 2 * np.pi, 19)[:-1]
        return s.shape().blob(*[(x + (r + bump * (i % 2)) * np.cos(a), y + (r + bump * (i % 2)) * np.sin(a)) for i, a in enumerate(turns)])

    s.put(s.shape().line((690, 610), (850, 790), width=92), DARK_TEAL, lift=5, dots=0.5)
    s.put(s.shape().disc(430, 430, 390), TEAL, lift=6, dots=0.6)
    s.put(s.shape().disc(430, 430, 352), CREAM, lift=0, shade=0.12)
    for a in np.linspace(0, 2 * np.pi, 25)[:-1]:
        s.put(s.shape().line((430 + 285 * np.cos(a), 430 + 285 * np.sin(a)), (430 + 340 * np.cos(a), 430 + 340 * np.sin(a)), width=5), "#DCCFB4", lift=0)
    s.put(patch(430, 430, 280, 12), COFFEE, lift=3, grain=0.1)
    s.put(patch(424, 420, 206, 18), GROUNDS, lift=8, dots=0.7, grain=0.1)
    s.put(patch(414, 408, 120, 14), "#8A5A35", lift=8, dots=0.6, grain=0.1)
    for _ in range(46):
        t, d = rng.uniform(0, 6.28), 262 * np.sqrt(rng.uniform(0, 1))
        x, y, r = 430 + d * np.cos(t), 426 + d * np.sin(t), rng.uniform(8, 25)
        s.put(s.shape().disc(x, y, r), CREMA, lift=2)
        s.put(s.shape().disc(x - r * 0.3, y - r * 0.3, r * 0.34), "#F2DDB8", lift=0)
    s.save()


@piece
def bean() -> None:
    """Roasted coffee beans"""
    s = Sheet(420, 320, 561)
    s.put(s.shape().disc(210, 160, 176, 122), GROUNDS, lift=0, dots=0.9, shade=0.2)
    s.put(s.shape().line((44, 176), (130, 130), (210, 168), (290, 196), (376, 146), width=17, curved=True), "#2E190D", lift=0)
    s.put(s.shape().line((110, 92), (170, 66), width=13), "#A87650", lift=0)
    s.save()


# ---------------------------------------------------------------- Shops, time and places
@piece
def shop() -> None:
    """A shopfront with an awning. The name fits on the blank sign at x 49% y 10%"""
    s = Sheet(1000, 1040, 571)
    s.put(s.shape().box(90, 250, 820, 720, 10), "#EBD9B4", lift=0, dots=0.5)
    s.put(s.shape().box(130, 40, 740, 170, 26), NAVY, lift=5, dots=0.4)
    s.put(s.shape().box(156, 64, 688, 122, 16), CREAM, lift=0, shade=0.05)
    s.put(s.shape().box(150, 470, 400, 300, 12), DARK_TEAL, lift=4, dots=0.4)
    s.put(s.shape().box(174, 494, 352, 252, 6), "#F6E2B6", lift=0, shade=0.10)
    s.put(s.shape().box(174, 640, 352, 106), WOOD, lift=0, dots=0.4)
    for x, colour in ((196, RED), (274, CREAM), (352, LEAF)):
        s.put(s.shape().box(x, 574, 58, 76, 12), colour, lift=3, dots=0.5)
        s.put(s.shape().box(x + 6, 556, 46, 22, 6), GOLD, lift=2)
    s.put(s.shape().line((470, 494), (470, 526), width=6), INK, lift=0)
    s.put(s.shape().poly((452, 522), (488, 522), (512, 562), (428, 562)), GOLD, lift=3, dots=0.4)
    s.put(s.shape().box(600, 460, 250, 510, 10), RED, lift=4, dots=0.6)
    s.put(s.shape().box(630, 492, 190, 260, 8), "#F6E2B6", lift=0, shade=0.10)
    s.put(s.shape().box(664, 580, 122, 64, 8).turned(3, (725, 612)), CREAM, lift=3)
    s.put(s.shape().disc(632, 800, 15), GOLD, lift=3)
    s.put(s.shape().box(150, 790, 400, 150, 8), "#D9BE8C", lift=2, dots=0.5)
    s.put(s.shape().box(60, 960, 880, 44, 10), "#8C8578", lift=5, dots=0.5)
    for i in range(8):  # awning in two colors, with a scalloped edge
        x = 50 + i * 112.5
        s.put(s.shape().poly((90 + i * 102.5, 236), (90 + (i + 1) * 102.5, 236), (x + 112.5, 400), (x, 400)).disc(x + 56.25, 400, 56.25, 44), CREAM if i % 2 else RED, lift=4, dots=0.4)
    s.put(s.shape().box(84, 222, 832, 26, 10), DEEP_RED, lift=3)
    s.save()


@piece
def noodle_boat() -> None:
    """A noodle boat with a canvas roof, a pot of soup and stacks of bowls"""
    s = Sheet(1100, 760, 431)
    s.put(s.shape().box(300, 170, 22, 350).box(800, 170, 22, 350), WOOD, lift=0)
    s.put(s.shape().blob((210, 180), (560, 60), (910, 180), (880, 214), (560, 150), (240, 214)), RED, lift=4, dots=0.7)
    for x in range(250, 880, 105):
        s.put(s.shape().poly((x, 178), (x + 105, 178), (x + 105, 214), (x + 52, 246), (x, 214)), CREAM if (x // 105) % 2 else RED, lift=3)
    s.put(s.shape().box(400, 380, 190, 150, 22), STEEL, lift=5, dots=0.7)
    s.put(s.shape().disc(495, 382, 104, 24), "#C9D3D6", lift=4)
    s.put(s.shape().disc(495, 380, 80, 15), "#5A3319", lift=0)
    for i in range(4):
        y = 500 - i * 32
        s.put(s.shape().poly((640, y - 30), (780, y - 30), (756, y + 14), (664, y + 14)), CREAM if i % 2 else "#4F86B8", lift=3, dots=0.4)
    s.put(s.shape().blob((30, 400), (150, 478), (330, 512), (560, 520), (790, 512), (960, 474), (1072, 380), (1050, 480), (960, 610), (800, 684), (560, 704), (320, 688), (150, 612), (60, 500)), "#8A5228", lift=7, dots=0.8)
    s.put(s.shape().line((52, 424), (170, 502), (340, 540), (560, 550), (780, 540), (940, 502), (1056, 408), width=24, curved=True), GOLD, lift=3)
    s.put(s.shape().line((150, 580), (330, 626), (560, 638), (790, 626), (960, 574), width=7, curved=True), "#5E3517", lift=0)
    s.save()


CLOCK = (10, 10)  # hour and minute shown on the clock. It has to match the time the clip mentions. Change it, then run python scripts/draw_pieces.py clock


@piece
def clock() -> None:
    """A wall clock. Its hands show the time in CLOCK"""
    hour, minute = CLOCK
    s = Sheet(700, 700, 441)

    def at(turn: float, r: float) -> tuple[float, float]:
        return 350 + r * np.sin(2 * np.pi * turn), 350 - r * np.cos(2 * np.pi * turn)

    s.put(s.shape().disc(350, 350, 316), RED, lift=0, dots=0.8)
    s.put(s.shape().disc(350, 350, 258), CREAM, lift=5, shade=0.05)
    for k in range(12):
        near, wide = (196, 16) if k % 3 == 0 else (214, 9)
        s.put(s.shape().line(at(k / 12, near), at(k / 12, 234), width=wide), INK, lift=0)
    s.put(s.shape().line((350, 350), at((hour + minute / 60) / 12, 128), width=26), INK, lift=4)
    s.put(s.shape().line((350, 350), at(minute / 60, 184), width=16), INK, lift=4)
    s.put(s.shape().disc(350, 350, 26), GOLD, lift=3)
    s.save()


@piece
def calendar() -> None:
    """A blank tear-off calendar. The day fits at x 48% y 62%"""
    s = Sheet(720, 760, 451)
    s.put(s.shape().box(50, 90, 620, 630, 18), "#D9CDB2", lift=0)
    s.put(s.shape().box(40, 76, 620, 620, 18), CREAM, lift=5, shade=0.05)
    s.put(s.shape().box(40, 76, 620, 170, 18), RED, lift=4, dots=0.7)
    for x in (190, 350, 510):
        s.put(s.shape().disc(x, 120, 20), DEEP_RED, lift=0)
        s.put(s.shape().line((x, 40), (x, 120), width=20), STEEL, lift=3)
    s.save()


@piece
def map_pin() -> None:
    s = Sheet(560, 760, 471)
    s.put(s.shape().disc(280, 260, 220).poly((84, 360), (476, 360), (280, 724)), RED, lift=0, dots=0.8)
    s.put(s.shape().disc(280, 260, 104), CREAM, lift=5)
    s.save()


# ---------------------------------------------------------------- Pictures made from other pieces (draw those pieces first)
def scenery(w: int, h: int) -> Image.Image:
    """Hills and a balloon: a neutral picture to put in a frame"""
    view = Image.open(ASSETS / "bg_day.webp").convert("RGBA").resize((w, round(w * 2112 / 1188)), Image.LANCZOS).crop((0, 0, w, h))
    for name, wide, x, y in (("cloud_a", 0.42, 0.04, 0.10), ("hills_blue", 1.5, -0.30, 0.46), ("hills_green", 1.5, -0.12, 0.66), ("balloon", 0.24, 0.58, 0.10)):
        part = Image.open(ASSETS / f"{name}.webp").convert("RGBA")
        part = part.resize((round(w * wide), round(part.height * w * wide / part.width)), Image.LANCZOS)
        view.paste(part, (round(w * x), round(h * y)), part)
    return view.convert("RGB")


@piece
def stamp() -> None:
    """A perforated stamp with the hills and the balloon"""
    w, h = 420, 500
    s = Sheet(w, h, 421)
    outline = s.shape().box(16, 16, w - 32, h - 32).cut()
    for x in np.linspace(16, w - 16, 15):
        outline.disc(x, 16, 8).disc(x, h - 16, 8)
    for y in np.linspace(16, h - 16, 18):
        outline.disc(16, y, 8).disc(w - 16, y, 8)
    s.put(outline, "#F7F0DF", lift=0, shade=0.04)
    grey = np.asarray(scenery(w - 104, h - 104).convert("L"), np.float32)[..., None] / 255
    s.colour[52 : h - 52, 52 : w - 52] = (rgb("#8E2A1D") * (1 - grey) + rgb("#F7EBD3") * grey) * fibre(h - 104, w - 104, 422)
    s.save(border=2, close=0)


@piece
def newsphoto() -> None:
    """A black-and-white halftone picture, as in a newspaper"""
    w, h = 800, 470
    grey = np.asarray(scenery(w, h).convert("L"), np.float32) / 255
    grey = np.clip((grey - 0.34) / 0.56, 0, 1)
    dots = halftone((h, w), 1 - grey, 6)[..., None]
    store("newsphoto", rgb("#EFE6CF") * (1 - dots) + rgb("#2A2624") * dots)


@piece
def grain() -> None:
    """The 3 paper textures that lie over the whole clip. They tile without a seam"""
    n = 540
    f = np.hypot(np.fft.fftfreq(n)[:, None], np.fft.rfftfreq(n)[None, :])
    for i in range(3):
        spectrum = np.fft.rfft2(np.random.default_rng(900 + i).standard_normal((n, n)))
        layers = [np.fft.irfft2(spectrum * np.exp(-((f * wave) ** 2)), (n, n)) for wave in (1.2, 5, 18)]
        paper = sum(k * layer / layer.std() for k, layer in zip((0.62, 0.50, 0.35), layers))
        picture = Image.fromarray((213.5 + 21.5 * paper / paper.std()).clip(0, 255).astype(np.uint8))
        picture.save(ASSETS / f"grain_{i}.png", optimize=True)
    print("grain          540×540 × 3")


def remember(names: list[str]) -> None:
    """Notes the fingerprints of the files drawn with code. If a photo takes the place of one later, npm run storyboard notices and asks where it comes from"""
    known = json.loads(DRAWN.read_text(encoding="utf-8")) if DRAWN.exists() else {}
    files = {name: ASSETS / f"{name}.webp" for name in names}
    known |= {name: hashlib.sha256(file.read_bytes()).hexdigest()[:16] for name, file in files.items() if file.exists()}
    DRAWN.write_text(json.dumps(dict(sorted(known.items())), indent=1) + "\n", encoding="utf-8", newline="\n")


def main() -> int:
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8", errors="replace")  # on older Windows, printing a Thai file name would stop the program
    names = sys.argv[1:]
    if names == ["--list"]:
        print("\n".join(PIECES))
        return 0
    unknown = [n for n in names if n not in PIECES]
    if unknown:
        print(f"There is no piece named {', '.join(unknown)}. See all the names with --list")
        return 1
    ASSETS.mkdir(parents=True, exist_ok=True)
    for name in names or PIECES:
        PIECES[name]()
    remember(names or list(PIECES))
    return 0


if __name__ == "__main__":
    sys.exit(main())
