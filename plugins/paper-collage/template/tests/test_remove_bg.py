"""Tests for the torn paper edge and for replacing an old piece with a new picture (the background-removal model isn't needed)

Usage: python -m unittest discover -s tests -p "test_*.py"
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from paper_edge import fit_into, torn_sticker, wipe_band  # noqa: E402
from remove_bg import ROOT, cut_white, manifest_kinds, process  # noqa: E402


def disc(size=400, radius=100, colour=(40, 120, 200)):
    y, x = np.mgrid[0:size, 0:size]
    alpha = (np.hypot(x - size / 2, y - size / 2) <= radius) * 255
    return np.dstack([np.full((size, size), c) for c in colour] + [alpha]).astype(np.uint8)


def pixels(path):
    with Image.open(path) as picture:
        return np.asarray(picture)


def box_of(alpha):
    ys, xs = np.where(alpha > 200)
    return xs.min(), ys.min(), xs.max(), ys.max()


class TornSticker(unittest.TestCase):
    def setUp(self):
        self.out = torn_sticker(disc(), seed=3)

    def test_white_border_is_6_to_10_px_and_uneven(self):
        t = np.linspace(0, 2 * np.pi, 720, endpoint=False)
        widths = []
        for a in t:
            r = np.arange(95, 150)
            ray = self.out[(200 + r * np.sin(a)).round().astype(int), (200 + r * np.cos(a)).round().astype(int), 3]
            widths.append(r[ray > 200].max() - 100)
        widths = np.array(widths)
        self.assertTrue(6 <= widths.mean() <= 10, widths.mean())
        self.assertGreater(widths.std(), 0.6)
        self.assertGreater(widths.min(), 1)

    def test_picture_inside_is_unchanged(self):
        inside = self.out[160:240, 160:240]
        self.assertLessEqual(np.abs(inside[..., :3].astype(int) - [40, 120, 200]).max(), 2)
        self.assertEqual(inside[..., 3].min(), 255)

    def test_shadow_falls_to_the_lower_right(self):
        soft = np.where(self.out[..., 3] < 200, self.out[..., 3], 0).astype(int)
        self.assertGreater(soft[200:, 200:].sum(), 1.5 * soft[:200, :200].sum())

    def test_same_seed_same_piece(self):
        self.assertTrue(np.array_equal(self.out, torn_sticker(disc(), seed=3)))


class FitInto(unittest.TestCase):
    def test_new_piece_keeps_the_canvas_and_sits_on_the_same_base(self):
        old = np.zeros((400, 600, 4), np.uint8)
        old[60:340, 100:500] = 255
        placed = fit_into(Image.fromarray(disc()), Image.fromarray(old), border=8)
        self.assertEqual(placed.size, (600, 400))
        x0, y0, x1, y1 = box_of(np.asarray(placed)[..., 3])
        self.assertAlmostEqual((x0 + x1) / 2, 299.5, delta=2)
        self.assertAlmostEqual(y1, 340 - 8, delta=3)
        self.assertGreaterEqual(y0, 60 + 8 - 3)


class WipeBand(unittest.TestCase):
    def test_band_covers_the_frame_even_when_the_flowers_have_gaps(self):
        alpha = np.asarray(wipe_band(Image.fromarray(disc())))[..., 3]
        self.assertEqual(alpha.shape, (2900, 1240))
        self.assertEqual(alpha[240:2650].min(), 255)
        self.assertEqual(alpha[0].max(), 0)


class ManifestKinds(unittest.TestCase):
    def test_every_picture_follows_the_manifest(self):
        path = ROOT / "assets_manifest.json"
        kinds, listed = manifest_kinds(path), []
        json.loads(path.read_text(encoding="utf-8"), object_hook=lambda d: listed.append(d) if "removeBackground" in d else d)
        self.assertGreater(len(listed), 0)
        for entry in listed:
            name = Path(entry["file"]).stem
            self.assertIs(kinds.get(name), entry["removeBackground"], name)
            if name.startswith("bg_") or name in ("before_sketch", "wrapper_backdrop"):
                self.assertIs(kinds[name], False, name)


def on_white(size=400, noise=0.0, ground=(254, 253, 252)):
    """A white plate with a red rim on white, like an ordinary product photo"""
    y, x = np.mgrid[0:size, 0:size]
    r = np.hypot(x - size / 2, y - size / 2)
    picture = np.full((size, size, 3), ground, np.float32)
    picture[r <= 120] = (200, 30, 30)
    picture[r <= 90] = (255, 255, 255)
    picture += np.random.default_rng(1).normal(0, noise, picture.shape)
    return Image.fromarray(picture.clip(0, 255).astype(np.uint8))


class CutWhite(unittest.TestCase):
    def test_white_ground_goes_and_white_inside_the_thing_stays(self):
        for noise in (0, 3):
            alpha = np.asarray(cut_white(on_white(noise=noise)))[..., 3]
            self.assertEqual(alpha[:60].max(), 0, noise)
            self.assertEqual(alpha[200, 200], 255, "the white of the plate has to stay")
            self.assertEqual(alpha[200, 95], 255)
            x0, y0, x1, y1 = box_of(alpha)
            for got, want in ((x0, 80), (y0, 80), (x1, 320), (y1, 320)):
                self.assertAlmostEqual(got, want, delta=2)

    def test_edge_is_soft_not_jagged(self):
        smooth = on_white(1600).resize((400, 400), Image.LANCZOS)
        alpha = np.asarray(cut_white(smooth))[..., 3]
        around = 2 * np.pi * 30  # circumference of the plate after shrinking
        self.assertGreater(((alpha > 20) & (alpha < 235)).sum(), around / 5)

    def test_ground_that_is_not_plain_white_is_refused_with_a_way_out(self):
        for picture in (on_white(ground=(150, 170, 200)), Image.fromarray(np.tile(np.linspace(120, 255, 300), (300, 1)).astype(np.uint8)).convert("RGB")):
            with self.assertRaisesRegex(ValueError, "isn't plain white.*--white"):
                cut_white(picture)


class Process(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        root = Path(self.tmp.name)
        self.raw, self.assets, self.old = root / "raw_fg", root / "assets", root / "raw_fg" / "_old"
        self.raw.mkdir()
        self.assets.mkdir()
        self.kinds = {"bg_sky": False, "dish": True}

    def tearDown(self):
        self.tmp.cleanup()

    def run_one(self, name, picture):
        picture.save(self.raw / f"{name}.png")
        return process(self.raw / f"{name}.png", self.assets, self.old, self.kinds, lambda im: Image.fromarray(disc()))

    def test_cutout_replaces_the_old_piece_and_keeps_a_copy(self):
        Image.fromarray(torn_sticker(disc(500, 150))).save(self.assets / "dish.webp")
        before = (self.assets / "dish.webp").read_bytes()
        out = self.run_one("dish", Image.new("RGB", (900, 900), "white"))
        self.assertEqual(pixels(out).shape, (500, 500, 4))
        self.assertNotEqual(out.read_bytes(), before)
        self.assertEqual((self.old / "dish.webp").read_bytes(), before)
        self.run_one("dish", Image.new("RGB", (900, 900), "white"))
        self.assertEqual((self.old / "dish.webp").read_bytes(), before, "the original must not be overwritten in the second run")

    def test_background_is_cropped_to_the_frame_without_cutting(self):
        out = self.run_one("bg_sky", Image.new("RGB", (1000, 1000), (10, 200, 90)))
        self.assertEqual(pixels(out).shape, (2112, 1188, 3))

    def test_unknown_name_makes_a_new_piece_with_room_for_the_shadow(self):
        alpha = pixels(self.run_one("new_thing", Image.new("RGB", (400, 400), "white")))[..., 3]
        self.assertEqual(max(alpha[0].max(), alpha[-1].max(), alpha[:, 0].max(), alpha[:, -1].max()), 0)

    def test_photo_for_a_print_frame_is_kept_whole(self):
        out = self.run_one("photo_shop", Image.new("RGB", (3000, 2000), (10, 200, 90)))
        self.assertEqual(pixels(out).shape, (933, 1400, 3))

    def test_picture_that_is_already_cut_out_is_used_as_it_is(self):
        (self.raw / "logo.png").write_bytes(b"")
        Image.fromarray(disc(colour=(200, 40, 40))).save(self.raw / "logo.png")

        def refuse(picture):
            raise AssertionError("already transparent, so it must not be cut again")

        out = pixels(process(self.raw / "logo.png", self.assets, self.old, self.kinds, refuse))
        self.assertEqual(out[..., 3][0].max(), 0)
        middle = out[out.shape[0] // 2, out.shape[1] // 2]
        self.assertLessEqual(np.abs(middle[:3].astype(int) - [200, 40, 40]).max(), 8)

    def test_screenshot_with_rounded_corners_still_gets_cut(self):
        size = 400
        shot = np.full((size, size, 4), 255, np.uint8)
        y, x = np.mgrid[0:size, 0:size]
        shot[..., 3][(x < 30) & (y < 30) & (np.hypot(30 - x, 30 - y) > 30)] = 0
        Image.fromarray(shot).save(self.raw / "shot.png")
        cut = []
        process(self.raw / "shot.png", self.assets, self.old, self.kinds, lambda im: cut.append(im.mode) or Image.fromarray(disc()))
        self.assertEqual(cut, ["RGB"])


class Command(unittest.TestCase):
    """Runs the whole command in a pretend project, the way people use it"""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        shutil.copytree(ROOT / "scripts", self.root / "scripts", ignore=shutil.ignore_patterns("__pycache__"))
        (self.root / "public" / "assets").mkdir(parents=True)
        (self.root / "raw_fg").mkdir()

    def tearDown(self):
        self.tmp.cleanup()

    def run_script(self, name, *args, **env):
        return subprocess.run([sys.executable, str(self.root / "scripts" / name), *args], capture_output=True,
                              env={**os.environ, "PYTHONDONTWRITEBYTECODE": "1", **env})

    def test_every_picture_gets_an_answer_and_a_line_that_can_be_pasted(self):
        on_white().save(self.root / "raw_fg" / "my coffee.jpg", quality=95)
        (self.root / "raw_fg" / "IMG_1.HEIC").write_bytes(b"x")
        (self.root / "raw_fg" / ".gitkeep").write_bytes(b"")
        done = self.run_script("remove_bg.py", "--white")
        text = done.stdout.decode("utf-8")
        self.assertEqual(done.returncode, 1, "one file was not done, so it must not claim complete success")
        self.assertRegex(text, r"IMG_1\.HEIC: skipped.*JPG")
        self.assertIn("'my coffee': { kind: 'fg'", text)
        self.assertNotIn("gitkeep", text)

    def test_photo_that_takes_the_place_of_a_library_piece_still_asks_for_its_source(self):
        shutil.copy(ROOT / "public" / "assets" / "cup.webp", self.root / "public" / "assets" / "cup.webp")
        on_white().save(self.root / "raw_fg" / "cup.jpg", quality=95)
        done = self.run_script("remove_bg.py", "--white")
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertIn("'cup': { kind: 'fg'", done.stdout.decode("utf-8"))

    def test_only_heic_pictures_still_explains_what_to_do(self):
        (self.root / "raw_fg" / "IMG_1.HEIC").write_bytes(b"x")
        done = self.run_script("remove_bg.py", "--white")
        self.assertRegex(done.stdout.decode("utf-8"), r"IMG_1\.HEIC: skipped.*JPG")

    def test_thai_names_do_not_crash_an_old_windows_terminal(self):
        on_white().save(self.root / "raw_fg" / "จาน.jpg", quality=95)
        old = {"PYTHONIOENCODING": "", "PYTHONUTF8": "0", "PYTHONCOERCECLOCALE": "0", "LC_ALL": "C", "LANG": "C"}
        for script, args in (("remove_bg.py", ["--white"]), ("draw_pieces.py", ["star"]), ("draw_pieces.py", ["ไม่มี"]), ("draw_pieces.py", ["--list"]),
                             ("measure_font.py", [])):
            done = self.run_script(script, *args, **{**old, "PYTHONIOENCODING": "cp1252"})
            self.assertNotIn(b"UnicodeEncodeError", done.stderr, script)
            self.assertNotIn(b"Traceback", done.stderr, script)


if __name__ == "__main__":
    unittest.main()
