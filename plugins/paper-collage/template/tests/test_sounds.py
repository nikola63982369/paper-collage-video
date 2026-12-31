"""The sounds made with code: making one again also updates the list that the credits go by

Usage: python -m unittest discover -s tests -p "test_*.py"
"""
import contextlib
import hashlib
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import make_sfx  # noqa: E402


def fingerprint(file: Path) -> str:
    return hashlib.sha256(file.read_bytes()).hexdigest()[:16]


class Sounds(unittest.TestCase):
    def test_a_sound_that_is_made_again_is_written_down(self):
        with tempfile.TemporaryDirectory() as tmp, contextlib.redirect_stdout(io.StringIO()):
            sfx, made = Path(tmp), Path(tmp) / "sounds.json"
            made.write_text('{"click_tick": "old", "thud_soft": "keep"}', encoding="utf-8")
            with mock.patch.multiple(make_sfx, SFX=sfx, OUT=sfx, MADE=made):
                make_sfx.click_tick()
            self.assertEqual(json.loads(made.read_text(encoding="utf-8")), {"click_tick": fingerprint(sfx / "click_tick.wav"), "thud_soft": "keep"})

    def test_someone_elses_file_under_a_kit_name_is_not_overwritten(self):
        with tempfile.TemporaryDirectory() as tmp:
            sfx, made = Path(tmp), Path(tmp) / "sounds.json"
            song = sfx / "click_tick.wav"
            for known in ("{}", '{"click_tick": "0123456789abcdef"}'):
                made.write_text(known, encoding="utf-8")
                song.write_bytes(b"a song by someone else")
                with mock.patch.multiple(make_sfx, SFX=sfx, OUT=sfx, MADE=made), contextlib.redirect_stdout(io.StringIO()) as said:
                    make_sfx.click_tick()
                self.assertEqual(song.read_bytes(), b"a song by someone else")
                self.assertRegex(said.getvalue(), r"click_tick\.wav\b.*left alone.*[Dd]elete")
                self.assertEqual(made.read_text(encoding="utf-8"), known)
            # The kit's own file is replaced as usual
            made.write_text(json.dumps({"click_tick": fingerprint(song)}), encoding="utf-8")
            with mock.patch.multiple(make_sfx, SFX=sfx, OUT=sfx, MADE=made), contextlib.redirect_stdout(io.StringIO()):
                make_sfx.click_tick()
            self.assertNotEqual(song.read_bytes(), b"a song by someone else")

    def test_no_instrument_is_cut_off_while_it_still_rings(self):
        """A sound that stops at full swing ends in a click, which you hear when nothing plays over it"""
        notes = {"ranat": make_sfx.ranat(392), "khim": make_sfx.khim(294), "bass": make_sfx.bass(98), "shaker": make_sfx.shaker(True), "ching": make_sfx.ching(True), "short ching": make_sfx.ching(False)}
        drums = {f"drum that fades over {decay} s": make_sfx.drum(46, 150, decay, 0.1, 5) for decay in (0.03, 0.085, 0.1, 0.2, 0.4)}
        for name, sound in {**notes, **drums}.items():
            left = abs(sound[-make_sfx.seconds(0.002) :]).max() / abs(sound).max()
            self.assertLess(left, 0.04, f"{name} ends at {left:.0%} of its loudest point")

    def test_files_written_to_another_folder_leave_the_list_alone(self):
        with tempfile.TemporaryDirectory() as tmp, contextlib.redirect_stdout(io.StringIO()):
            made = Path(tmp) / "sounds.json"
            with mock.patch.multiple(make_sfx, OUT=Path(tmp), MADE=made):
                make_sfx.click_tick()
            self.assertTrue((Path(tmp) / "click_tick.wav").exists())
            self.assertFalse(made.exists())


if __name__ == "__main__":
    unittest.main()
