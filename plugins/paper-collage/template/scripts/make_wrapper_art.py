"""Makes the 2 pictures of the BEFORE / AFTER frame (mode AI_WORKSPACE)

  before_sketch.webp     a pencil sketch of the first scene, made from a real rendered frame
  wrapper_backdrop.webp  the blurred background, made ahead of time so it isn't blurred again on every frame

Usage (run it again whenever the first scene changes. It needs numpy and pillow):
  npx remotion still PaperCollageVideo out/frame.png --frame=44
  python scripts/make_wrapper_art.py out/frame.png
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from fingerprints import remember

SCRIPTS = Path(__file__).resolve().parent
ASSETS = SCRIPTS.parent / "public" / "assets"


def pencil_sketch(still: Path) -> Image.Image:
    frame = Image.open(still).convert("L").resize((1080, 1920), Image.LANCZOS)
    grey = np.asarray(frame.filter(ImageFilter.MedianFilter(7)).filter(ImageFilter.GaussianBlur(1.6)), dtype=np.float32)
    rng = np.random.default_rng(7)

    # Pencil lines: the difference between two levels of blur (heavy only on real edges)
    small = np.asarray(Image.fromarray(grey.astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.4)), dtype=np.float32)
    large = np.asarray(Image.fromarray(grey.astype(np.uint8)).filter(ImageFilter.GaussianBlur(5.0)), dtype=np.float32)
    lines = np.clip((large - small - 2.2) / 15.0, 0, 1)

    # Diagonal shading, only in the dark parts
    y, x = np.mgrid[0:1920, 0:1080]
    stroke = 0.5 + 0.5 * np.sin((x * 0.82 + y * 0.57) / 3.1 + rng.normal(0, 0.35, (1920, 1080)))
    tone = np.asarray(frame.filter(ImageFilter.GaussianBlur(9)), dtype=np.float32) / 255
    shade = np.clip(0.62 - tone, 0, 1) * 0.62 * stroke

    tooth = rng.normal(0, 1, (960, 540))
    tooth = np.asarray(Image.fromarray(tooth.astype(np.float32)).resize((1080, 1920), Image.BICUBIC))
    ink = np.clip(lines * 0.92 + shade, 0, 1) * np.clip(0.86 + tooth * 0.16, 0.4, 1.1)
    paper = np.array([250, 247, 239], dtype=np.float32) + tooth[..., None] * 1.6
    graphite = np.array([58, 58, 64], dtype=np.float32)
    out = Image.fromarray(np.clip(paper * (1 - ink[..., None]) + graphite * ink[..., None], 0, 255).astype(np.uint8))

    # The director's notes: a grid of thirds, and an arrow for the direction of movement
    draw = ImageDraw.Draw(out, "RGBA")
    blue = (70, 120, 176, 90)
    for k in (1, 2):
        draw.line([(1080 * k / 3, 0), (1080 * k / 3 + 4, 1920)], fill=blue, width=4)
        draw.line([(0, 1920 * k / 3), (1080, 1920 * k / 3 + 5)], fill=blue, width=4)
    red = (201, 56, 41, 235)

    def arrow(points: list[tuple[float, float]], width: int = 13) -> None:
        draw.line(points, fill=red, width=width, joint="curve")
        (x0, y0), (x1, y1) = points[-2], points[-1]
        a = np.arctan2(y1 - y0, x1 - x0)
        for turn in (2.55, -2.55):
            draw.line([(x1, y1), (x1 + 62 * np.cos(a + turn), y1 + 62 * np.sin(a + turn))], fill=red, width=width)

    arrow([(500 + t * 6.2, 1610 - 46 * np.sin(t / 60 * np.pi)) for t in range(0, 61, 4)])
    arrow([(610 + t * 5.0, 170 - t * 1.1) for t in range(0, 61, 6)])
    return out


def backdrop() -> Image.Image:
    """A night sky, a city and strings of lights, blurred and dimmed so the text in the frame stays readable"""
    canvas = Image.open(ASSETS / "bg_night.webp").convert("RGB").resize((1080, 1920), Image.LANCZOS).convert("RGBA")
    for name, width, x, y in (
        ("city_night", 1900, -380, 1080),
        ("cloud_night", 900, -180, 420),
        ("lights", 1500, -200, -60),
        ("lights", 1300, -40, 1180),
    ):
        piece = Image.open(ASSETS / f"{name}.webp").convert("RGBA")
        piece = piece.resize((width, round(piece.height * width / piece.width)), Image.LANCZOS)
        canvas.paste(piece, (x, y), piece)
    soft = canvas.convert("RGB").filter(ImageFilter.GaussianBlur(26))
    a = np.asarray(soft, dtype=np.float32)
    y = np.linspace(0, 1, 1920)[:, None, None]
    a = a * (0.62 - 0.12 * np.abs(y - 0.5)) + np.array([10, 12, 20], dtype=np.float32) * 0.5
    a += np.random.default_rng(3).normal(0, 1.4, a.shape)  # keeps the gradient from showing as bands
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


if __name__ == "__main__":
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8", errors="replace")  # on older Windows, printing Thai would stop the program
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    pencil_sketch(Path(sys.argv[1])).resize((660, 1173), Image.LANCZOS).save(ASSETS / "before_sketch.webp", quality=86)
    backdrop().save(ASSETS / "wrapper_backdrop.webp", quality=88)
    remember(SCRIPTS / "drawn.json", ASSETS / "before_sketch.webp", ASSETS / "wrapper_backdrop.webp")
    print("before_sketch.webp, wrapper_backdrop.webp")
