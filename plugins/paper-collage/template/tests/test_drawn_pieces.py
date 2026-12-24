"""The library of pieces drawn with code: the lists agree everywhere, every file exists, and drawing a piece again gives the same picture

Usage: python -m unittest discover -s tests -p "test_*.py"
"""
import hashlib
import json
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import draw_pieces  # noqa: E402

ASSETS = ROOT / "public" / "assets"
MADE_BY_WRAPPER_ART = {"wrapper_backdrop", "before_sketch"}


def still_ours(names):
    """Leaves out the names that this project gives to pictures of its own, by listing them again in pieces.ts"""
    own = set(re.findall(r"^  '?(\w+)'?: \{", (ROOT / "src" / "data" / "pieces.ts").read_text(encoding="utf-8"), re.M))
    return [name for name in names if name not in own]


class DrawnPieces(unittest.TestCase):
    def test_every_piece_has_a_file_and_a_description(self):
        text = (ROOT / "src" / "data" / "drawn.ts").read_text(encoding="utf-8")
        listed = set(re.findall(r"^  (\w+): \{ kind:", text, re.M))
        drawn = set(draw_pieces.PIECES) - {"grain"}
        self.assertEqual(listed, drawn | MADE_BY_WRAPPER_ART)
        self.assertEqual([n for n in sorted(listed) if not (ASSETS / f"{n}.webp").exists()], [])

    def test_fingerprints_match_the_library(self):
        known = json.loads((ROOT / "scripts" / "drawn.json").read_text(encoding="utf-8"))
        self.assertEqual(set(known), (set(draw_pieces.PIECES) - {"grain"}) | MADE_BY_WRAPPER_ART)
        for name in still_ours(known):
            self.assertEqual(hashlib.sha256((ASSETS / f"{name}.webp").read_bytes()).hexdigest()[:16], known[name], name)

    def test_new_art_for_the_frame_is_written_down(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            shutil.copytree(ROOT / "scripts", root / "scripts")
            (root / "public" / "assets").mkdir(parents=True)
            for name in ("bg_night", "city_night", "cloud_night", "lights"):
                shutil.copy2(ASSETS / f"{name}.webp", root / "public" / "assets")
            Image.new("RGB", (270, 480), "white").save(root / "frame.png")
            subprocess.run([sys.executable, str(root / "scripts" / "make_wrapper_art.py"), str(root / "frame.png")], check=True, capture_output=True)
            known = json.loads((root / "scripts" / "drawn.json").read_text(encoding="utf-8"))
            self.assertIn("star", known, "the other pieces stay on the list")
            for name in MADE_BY_WRAPPER_ART:
                self.assertEqual(known.get(name), hashlib.sha256((root / "public" / "assets" / f"{name}.webp").read_bytes()).hexdigest()[:16], name)

    def test_solid_part_of_every_strip_matches_the_picture(self):
        text = (ROOT / "src" / "data" / "drawn.ts").read_text(encoding="utf-8")
        strips = {name: ends for name, *ends in re.findall(r"^  (\w+): \{ kind: '\w+', solid: \[([\d.]+), ([\d.]+)\]", text, re.M)}
        self.assertGreater(len(strips), 5)
        for name in still_ours(strips):
            start, end = strips[name]
            with Image.open(ASSETS / f"{name}.webp") as picture:
                alpha = np.asarray(picture.convert("RGBA"))[..., 3]
            rows = np.flatnonzero((alpha > 235).mean(axis=1) > 0.93) / len(alpha)
            self.assertAlmostEqual(rows[0], float(start), delta=0.01, msg=name)
            self.assertAlmostEqual(rows[-1], float(end), delta=0.01, msg=name)

    def test_drawing_again_gives_the_same_picture(self):
        with tempfile.TemporaryDirectory() as tmp:
            keep, draw_pieces.ASSETS = draw_pieces.ASSETS, Path(tmp)
            try:
                for name in still_ours(("star", "bubble", "bg_red")):
                    draw_pieces.PIECES[name]()
                    with Image.open(Path(tmp) / f"{name}.webp") as new, Image.open(ASSETS / f"{name}.webp") as old:
                        self.assertEqual((new.size, new.mode), (old.size, old.mode), name)
                        difference = np.abs(np.asarray(new, np.int16) - np.asarray(old, np.int16)).mean()
                    self.assertLess(difference, 2, name)
            finally:
                draw_pieces.ASSETS = keep

    def test_clock_can_show_the_time_the_clip_talks_about(self):
        with tempfile.TemporaryDirectory() as tmp:
            keep, draw_pieces.ASSETS, draw_pieces.CLOCK = (draw_pieces.ASSETS, draw_pieces.CLOCK), Path(tmp), (8, 0)
            try:
                draw_pieces.PIECES["clock"]()
                with Image.open(Path(tmp) / "clock.webp") as new:
                    colour = np.asarray(new.convert("RGB"), np.int16)
            finally:
                draw_pieces.ASSETS, draw_pieces.CLOCK = keep
        y, x = (v.mean() for v in np.nonzero(np.abs(colour - (244, 196, 48)).sum(-1) < 60))  # the golden pin in the middle of the dial
        dark = lambda hour, r: colour[round(y - r * np.cos(np.pi * hour / 6)), round(x + r * np.sin(np.pi * hour / 6))].mean() < 110
        self.assertTrue(dark(8, 90), "the short hand points to 8")
        self.assertTrue(dark(12, 140), "the long hand points to 12")
        self.assertFalse(dark(2, 140), "there is no hand at 2")


if __name__ == "__main__":
    unittest.main()
