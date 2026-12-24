"""Music for the clip about four restaurants. Every bar starts on a cut, and the music stops for one beat at the scene "หิวยัง?" (Hungry yet?)

Usage: python scripts/make_music.py          -> writes public/sfx/music_food.wav
"""
from __future__ import annotations

import numpy as np

from make_sfx import BEAT, FPS, OUT, Mix, bass, ching, drum, hz, khim, ranat, save_music, seconds, shaker


def music_food() -> None:
    """A new melody on a five-note scale (G A B D E). The bars start on the cuts of the video"""
    mix = Mix(19.6)
    kick, tom, snap = drum(52, 128, 0.10, 0.05, 1), drum(118, 210, 0.085, 0.10, 2), drum(240, 420, 0.03, 0.55, 3)
    open_, closed = ching(True), ching(False)

    # Bars start at frames 0, 60, 120, 180, (a one-beat stop at 240), 255, 315, 375
    bars = [0, 60, 120, 180, 255, 315, 375]
    chords = [("G2", "D4 G4 B4"), ("E2", "B3 E4 G4"), ("C3", "E4 G4 C5"), ("D3", "D4 A4 D5"), ("G2", "D4 G4 B4"), ("E2", "E4 G4 B4"), ("D3", "D4 A4 D5")]
    # Ranat (Thai xylophone) melody: (position in the bar in sixteenth notes 0-15, note)
    riff = [
        [(0, "D5"), (2, "E5"), (3, "G5"), (6, "E5"), (8, "D5"), (10, "B4"), (11, "D5"), (14, "A4")],
        [(0, "B4"), (2, "D5"), (3, "E5"), (6, "G5"), (8, "E5"), (10, "D5"), (12, "B4"), (14, "D5")],
        [(0, "E5"), (2, "G5"), (3, "A5"), (6, "G5"), (8, "E5"), (10, "G5"), (11, "E5"), (14, "D5")],
        [(0, "A4"), (2, "B4"), (3, "D5"), (6, "E5"), (8, "D5"), (9, "E5"), (10, "G5"), (11, "A5"), (12, "B5"), (14, "D6")],
        [(0, "G5"), (2, "E5"), (3, "D5"), (6, "E5"), (8, "G5"), (10, "A5"), (11, "G5"), (14, "E5")],
        [(0, "E5"), (3, "D5"), (4, "B4"), (6, "D5"), (8, "E5"), (10, "G5"), (12, "E5"), (14, "D5")],
        [(0, "D5"), (2, "E5"), (4, "G5"), (6, "A5")],
    ]
    step = BEAT / 4
    for b, (frame, (root, chord), notes) in enumerate(zip(bars, chords, riff)):
        t0, last = frame / FPS, b == len(bars) - 1
        for s, name in notes:
            push = 0.012 if s % 4 == 3 else 0.0
            mix.add(ranat(hz(name)), t0 + s * step + push, 0.34 if s % 8 == 0 else 0.27, -0.22, 0.25)
            mix.add(ranat(hz(name) / 2), t0 + s * step + push + 0.007, 0.20, -0.30, 0.25)
        for s in ((0, 6) if last else (0, 6, 8, 14)):
            mix.add(bass(hz(root) * (1.5 if s == 14 else 1)), t0 + s * step, 0.50 if s % 8 == 0 else 0.36, 0, 0.05)
        for i, name in enumerate(chord.split()):
            for s in ((4,) if last else (4, 12)):
                mix.add(khim(hz(name)), t0 + s * step + i * 0.018, 0.15, 0.42, 0.35)
        if b == 0:
            hits = [(0, kick, 0.55), (8, kick, 0.5), (12, snap, 0.16)]
        elif last:
            hits = [(0, kick, 0.75), (4, snap, 0.26), (6, kick, 0.5)]
        else:
            hits = [(0, kick, 0.75), (4, snap, 0.26), (7, tom, 0.22), (8, kick, 0.62), (10, kick, 0.34), (12, snap, 0.28), (15, tom, 0.26)]
        for s, sound, level in hits:
            mix.add(sound, t0 + s * step, level, 0.08, 0.12)
        for s in range(0, 8 if last else 16, 2):
            mix.add(shaker(s % 4 == 2), t0 + s * step, 0.42, 0.5, 0.05)
        for beat in range(2 if last else 4):  # ching - chap, the open and closed strokes of the small Thai cymbals
            mix.add(closed if beat % 2 else open_, t0 + beat * BEAT, 0.050 if beat % 2 else 0.042, 0.3, 0.4)

    # Flash beat: the music stops dead and leaves a single drum hit
    stop = 240 / FPS
    fade = np.ones(len(mix.dry))
    a, z = seconds(stop - 0.02), seconds(255 / FPS - 0.01)
    fade[a:z] = 0.0
    fade[a - 240 : a] = np.linspace(1, 0, 240)
    mix.dry *= fade[:, None]
    mix.wet *= fade[:, None]
    mix.add(drum(46, 150, 0.20, 0.10, 5), stop, 1.0, 0, 0.35)

    # The final chord lands on frame 405 (beat 3 of the last bar), then rings out
    end = 405 / FPS
    for i, name in enumerate("G3 D4 G4 B4 D5 G5".split()):
        mix.add(khim(hz(name), 2.2), end + i * 0.016, 0.20, 0.1 * i - 0.2, 0.45)
    for i, name in enumerate(("G5", "G4", "B5")):
        mix.add(ranat(hz(name), 0.8), end + i * 0.006, 0.30, -0.2, 0.4)
    mix.add(bass(hz("G2"), 1.5), end, 0.62, 0, 0.1)
    mix.add(kick, end, 0.8, 0, 0.2)
    mix.add(open_, end, 0.09, 0.3, 0.5)

    save_music("music_food", mix)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    music_food()
