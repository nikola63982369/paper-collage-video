"""Music and sounds of the clip about the hungry cat, made with numpy like the rest of the kit's sounds

Usage: python scripts/make_sounds.py          -> writes music_noodles, night_air, splash_soup and purr to public/sfx/

The music follows the story: slow at dusk, lively at the cart, almost nothing while the egg falls, then calm again
"""
from __future__ import annotations

import numpy as np

from make_sfx import BEAT, OUT, SR, Mix, bass, ching, curve, drum, hz, khim, ranat, save, save_music, seconds, shaker, stereo, swept_noise


def music_noodles() -> None:
    """A melody on a five-note scale (D E G A B). Counted in beats of 15 frames: the cuts are at 7, 13 and 19, and the egg lands at 15"""
    mix = Mix(17.2)
    kick, tom, snap = drum(52, 128, 0.10, 0.05, 1), drum(118, 210, 0.085, 0.10, 2), drum(240, 420, 0.03, 0.55, 3)
    open_, closed = ching(True), ching(False)

    def tune(start: float, notes: list[tuple[float, str]], level: float, low: float = 0.0) -> None:
        for beat, name in notes:
            mix.add(ranat(hz(name), 0.7), (start + beat) * BEAT, level, -0.22, 0.4)
            if low:
                mix.add(ranat(hz(name) / 2, 0.7), (start + beat) * BEAT + 0.007, low, -0.3, 0.4)

    def chord(beat: float, names: str, level: float, length: float = 2.0) -> None:
        for i, name in enumerate(names.split()):
            mix.add(khim(hz(name), length), beat * BEAT + i * 0.03, level, 0.12 * i - 0.2, 0.5)

    # The wall at dusk: long chords, a few notes
    for beat, root, names in ((0, "E2", "E3 B3 E4 G4"), (4, "C3", "G3 C4 E4 G4")):
        chord(beat, names, 0.17)
        mix.add(bass(hz(root), 1.6), beat * BEAT, 0.42, 0, 0.12)
    tune(0, [(0, "B4"), (1.5, "D5"), (2, "E5"), (3, "G4"), (4, "A4"), (5.5, "B4"), (6, "D5")], 0.24)

    # The cart: the drums and the small cymbals come in
    riff = [(0, "G5"), (0.5, "A5"), (0.75, "G5"), (1.5, "E5"), (2, "D5"), (2.5, "E5"), (2.75, "G5"), (3.5, "D5"), (4, "E5"), (4.5, "G5"), (4.75, "A5"), (5, "B5"), (5.5, "D6")]
    tune(7, riff, 0.31, 0.19)
    for k, (root, names) in enumerate((("G2", "D4 G4 B4"), ("E2", "B3 E4 G4"), ("D3", "D4 A4 D5"))):
        beat = 7 + k * 2
        for s, level in ((0, 0.50), (0.75, 0.34), (1.5, 0.36)):
            mix.add(bass(hz(root)), (beat + s) * BEAT, level, 0, 0.05)
        for i, name in enumerate(names.split()):
            mix.add(khim(hz(name)), (beat + 1) * BEAT + i * 0.018, 0.15, 0.42, 0.35)
        for s, sound, level in ((0, kick, 0.72), (1, snap, 0.26), (1.25, kick, 0.36), (1.75, tom, 0.24)):
            mix.add(sound, (beat + s) * BEAT, level, 0.08, 0.12)
    for half in range(12):
        mix.add(shaker(half % 2 == 1), (7 + half / 2) * BEAT, 0.42, 0.5, 0.05)
    for beat in range(6):
        mix.add(closed if beat % 2 else open_, (7 + beat) * BEAT, 0.05 if beat % 2 else 0.042, 0.3, 0.4)

    # The egg falls: one note, quicker and quicker, and then half a beat of silence before the hit
    at = 13.0
    for i in range(9):
        mix.add(ranat(hz("D6") / 2, 0.25), at * BEAT, 0.10 + 0.012 * i, -0.1, 0.5)
        at += 0.25 * 0.88**i
    chord(15, "G2 D3 G3 B3 D4", 0.16, 2.4)
    tune(17, [(0, "G4"), (0.5, "B4"), (1, "D5"), (1.5, "A4")], 0.2)

    # The same wall: the first tune again, now it comes home
    for beat, root, names in ((19, "C3", "E3 G3 C4 E4"), (21.5, "D3", "F#3 A3 D4 A4")):
        chord(beat, names, 0.17)
        mix.add(bass(hz(root), 1.4), beat * BEAT, 0.42, 0, 0.12)
    tune(19, [(0, "B4"), (1, "D5"), (1.5, "E5"), (2.5, "G5"), (3.5, "E5"), (4, "D5")], 0.25)
    chord(24, "G2 D3 G3 B3 D4 G4", 0.2, 2.6)
    mix.add(ranat(hz("G4"), 0.9), 24 * BEAT, 0.28, -0.2, 0.5)
    mix.add(ranat(hz("B4"), 0.9), 24 * BEAT + 0.05, 0.24, -0.1, 0.5)
    mix.add(open_, 24 * BEAT, 0.07, 0.3, 0.6)

    save_music("music_noodles", mix)


def night_air() -> None:
    """Three crickets and a little wind, 6 seconds, made to loop: everything is computed in a circle, so there is no seam"""
    n = seconds(6.0)
    rng = np.random.default_rng(71)
    f = np.fft.rfftfreq(n, 1 / SR)
    wind = np.fft.irfft(np.fft.rfft(rng.standard_normal((2, n)), axis=1) * np.exp(-0.5 * (np.log2(np.maximum(f, 1) / 420) / 0.9) ** 2), n, axis=1).T
    out = wind / wind.std() * 0.035
    pulse = np.arange(seconds(0.016)) / SR
    for pitch, chirps, level, pan, late in ((4350, 13, 0.20, -0.6, 0.0), (4720, 11, 0.13, 0.65, 0.21), (3980, 7, 0.09, 0.1, 0.33)):
        tone = np.sin(2 * np.pi * pitch * pulse) * np.sin(np.pi * pulse / 0.016) ** 2
        for i in range(chirps):
            start = (i + late) * 6.0 / chirps + rng.uniform(0, 0.03)
            for k in range(4):  # a cricket chirps in short bursts of pulses
                at = (np.arange(len(pulse)) + seconds(start + k * 0.026)) % n
                out[at] += stereo(tone * level * (0.7 + 0.1 * k), pan)
    save("night_air", out, 0.5)


def splash_soup() -> None:
    """An egg falls into soup: a deep plop, the splash, and a few drops that come down later"""
    length = 0.95
    t = np.arange(seconds(length)) / SR

    def plop(at: float, low: float, high: float, slow: float, decay: float) -> np.ndarray:
        k = np.maximum(t - at, 0)
        pitch = low + (high - low) * (1 - np.exp(-k / slow))
        return np.sin(2 * np.pi * np.cumsum(pitch) / SR) * np.exp(-k / decay) * np.minimum(1, k / 0.002) * (t >= at)

    water = swept_noise(length, lambda x: 3200 * 2 ** (-1.6 * x), 0.8, 81)
    out = stereo(1.0 * plop(0, 210, 620, 0.05, 0.085) + 0.6 * water / np.abs(water).max() * curve(length, [(0, 0.9), (0.03, 1), (0.16, 0.35), (0.5, 0.08), (length, 0)]), 0)
    for at, low, high, level, pan in ((0.24, 900, 1700, 0.30, -0.6), (0.33, 1200, 2300, 0.20, 0.5), (0.41, 800, 1500, 0.24, 0.2), (0.55, 1400, 2500, 0.13, -0.3), (0.68, 1000, 1900, 0.10, 0.6)):
        out += stereo(plop(at, low, high, 0.012, 0.028) * level, pan)
    save("splash_soup", out, 0.82)


def purr() -> None:
    """A happy cat: about 26 soft beats a second, a little lower while it breathes in"""
    length = 3.4
    t = np.arange(seconds(length)) / SR
    breath = (np.sin(2 * np.pi * t / 1.7) > 0).astype(float)
    breath = np.convolve(breath, np.hanning(seconds(0.12)) / np.hanning(seconds(0.12)).sum(), mode="same")
    beats = 0.5 + 0.5 * np.sin(2 * np.pi * np.cumsum(25 + 3 * breath) / SR)
    fur = swept_noise(length, lambda x: 330, 0.75, 85) + 0.35 * swept_noise(length, lambda x: 1100, 0.6, 86)
    level = curve(length, [(0, 0), (0.35, 1), (2.7, 0.9), (length, 0)]) * (0.62 + 0.38 * breath)
    save("purr", stereo(fur * beats**3 * level, -0.15), 0.6)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    music_noodles()
    night_air()
    splash_soup()
    purr()
