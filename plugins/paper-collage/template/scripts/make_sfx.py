"""Makes all the music and sounds of the clip with numpy (nothing recorded by anyone else, free to use)

Usage: python scripts/make_sfx.py            -> writes to public/sfx/
Needs only numpy. Every run gives the same files, byte for byte (the seed is fixed)

For other music, edit the melody in music_bed(), or put your own 48kHz WAV file in public/sfx/ and change AUDIO.musicSrc
in src/data/storyboard.ts. If the music isn't at 96 BPM, change beatFrames in src/config/theme.ts too
"""
from __future__ import annotations

import sys
import wave
from pathlib import Path

import numpy as np

from fingerprints import fingerprint, listed, remember

SR = 48_000
FPS = 24
SFX = Path(__file__).resolve().parents[1] / "public" / "sfx"
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else SFX
MADE = Path(__file__).with_name("sounds.json")  # fingerprints of the files made with code, so the credits can tell them from music that belongs to someone


def seconds(n: float) -> int:
    return int(round(n * SR))


def limit(audio: np.ndarray, ceiling: float) -> np.ndarray:
    """Holds down only the peaks above the ceiling, by lowering the level gently just before them. The mix can then be louder without clipping"""
    need = np.minimum(1, ceiling / np.maximum(np.abs(audio).max(axis=1), 1e-9))
    size = seconds(0.05) | 1
    pad = np.pad(need, size // 2, constant_values=1)
    lowest = np.lib.stride_tricks.sliding_window_view(pad, size).min(axis=1)
    soft = np.convolve(np.pad(lowest, size // 2, mode="edge"), np.full(size, 1 / size), mode="valid")
    return audio * soft[:, None]


def save(name: str, audio: np.ndarray, peak: float) -> None:
    """Sets the peak to the given level, then writes a 16-bit stereo WAV"""
    if audio.ndim == 1:
        audio = np.stack([audio, audio], axis=1)
    audio = audio / np.abs(audio).max() * peak
    data = np.clip(np.round(audio * 32767), -32768, 32767).astype("<i2")
    file = OUT / f"{name}.wav"
    if OUT == SFX and file.exists() and fingerprint(file) != listed(MADE).get(name):
        print(f"{name + '.wav':24s} left alone, because this script didn't make the file that is there now. To get the kit's own sound back, delete it and run this again")
        return
    with wave.open(str(file), "wb") as f:
        f.setnchannels(2)
        f.setsampwidth(2)
        f.setframerate(SR)
        f.writeframes(data.tobytes())
    if OUT == SFX:
        remember(MADE, file)
    print(f"{name + '.wav':24s} {len(data) / SR:5.2f}s")


def swept_noise(length: float, centre, width: float, seed: int) -> np.ndarray:
    """Wind: noise filtered down to the band around centre(t), which moves over time"""
    n, size, hop = seconds(length), 1024, 256
    noise = np.random.default_rng(seed).standard_normal(n + 2 * size)
    window = np.hanning(size + 1)[:-1]
    freqs = np.maximum(np.fft.rfftfreq(size, 1 / SR), 20.0)
    out, norm = np.zeros_like(noise), np.zeros_like(noise)
    for start in range(0, len(noise) - size, hop):
        t = np.clip((start + size / 2 - size) / n, 0, 1)
        band = np.exp(-0.5 * (np.log2(freqs / centre(t)) / width) ** 2)
        frame = np.fft.irfft(np.fft.rfft(noise[start : start + size] * window) * band, size)
        out[start : start + size] += frame * window
        norm[start : start + size] += window**2
    return (out / np.maximum(norm, 1e-3))[size : size + n]


def curve(length: float, points: list[tuple[float, float]]) -> np.ndarray:
    """A volume curve through points (time in seconds, level), with soft bends"""
    t = np.arange(seconds(length)) / SR
    xs, ys = zip(*points)
    k = np.clip(np.searchsorted(xs, t, side="right") - 1, 0, len(xs) - 2)
    x0, x1 = np.take(xs, k), np.take(xs, k + 1)
    p = np.clip((t - x0) / np.maximum(x1 - x0, 1e-6), 0, 1)
    p = p * p * (3 - 2 * p)
    return np.take(ys, k) * (1 - p) + np.take(ys, k + 1) * p


def stereo(audio: np.ndarray, pan) -> np.ndarray:
    """pan: -1 left to 1 right, either a number or a curve over time"""
    angle = (np.asarray(pan) + 1) * np.pi / 4
    return np.stack([audio * np.cos(angle), audio * np.sin(angle)], axis=1) * np.sqrt(2)


# ------------------------------------------------------------------ Sound effects
def whoosh_fast() -> None:
    length, mid = 0.52, 6.5 / FPS
    air = swept_noise(length, lambda t: 420 * 2 ** (2.9 * np.exp(-(((t * length - mid) / 0.13) ** 2))), 0.62, 11)
    low = swept_noise(length, lambda t: 210, 0.5, 12)
    env = curve(length, [(0, 0), (mid * 0.55, 0.16), (mid, 1), (mid + 0.10, 0.30), (length, 0)])
    t = np.arange(len(air)) / SR
    save("whoosh_fast", stereo((air + 0.7 * low) * env, 0.55 * np.tanh((t - mid) * 9)), 0.82)


def riser_whoosh() -> None:
    length, mid = 0.86, 9 / FPS
    t = np.arange(seconds(length)) / SR
    rise = swept_noise(length, lambda x: 260 * 2 ** (3.6 * min(1.0, x * length / mid)), 0.5, 21)
    env = curve(length, [(0, 0), (mid * 0.6, 0.20), (mid, 1), (mid + 0.09, 0.22), (length, 0)])
    pitch = 170 * 2 ** (1.6 * np.minimum(1, t / mid))
    tone = np.sin(2 * np.pi * np.cumsum(pitch) / SR) * curve(length, [(0, 0), (mid, 0.32), (mid + 0.05, 0), (length, 0)])
    after = np.maximum(t - mid, 0)
    boom = np.sin(2 * np.pi * (46 * after + 34 * 0.07 * (1 - np.exp(-after / 0.07)))) * np.exp(-after / 0.13) * (t >= mid)
    save("riser_whoosh", stereo(rise * env + tone + 0.62 * boom, 0.0), 0.86)


def paper_rustle() -> None:
    length, mid = 0.70, 7 / FPS
    n = seconds(length)
    rng = np.random.default_rng(31)
    grains = np.zeros(n)
    for _ in range(150):  # many crumpled sheets of paper rubbing together
        at = int(np.clip(rng.normal(mid, 0.12), 0, length - 0.03) * SR)
        size = int(rng.uniform(0.002, 0.018) * SR)
        burst = rng.standard_normal(size) * np.exp(-np.arange(size) / (size * 0.28)) * rng.uniform(0.2, 1)
        grains[at : at + size] += burst[: n - at]
    spectrum = np.fft.rfft(grains)
    f = np.fft.rfftfreq(n, 1 / SR)
    crackle = np.fft.irfft(spectrum * (f / 1700) ** 2 / (1 + (f / 1700) ** 2) / (1 + (f / 9500) ** 4), n)
    air = swept_noise(length, lambda t: 2300, 0.7, 32)
    env = curve(length, [(0, 0), (mid * 0.5, 0.3), (mid, 1), (mid + 0.16, 0.34), (length, 0)])
    mix = crackle / np.abs(crackle).max() * 0.8 + air / np.abs(air).max() * 0.75
    save("paper_rustle", stereo(mix * env, 0.35 * np.sin(np.arange(n) / SR * 9)), 0.78)


def paper_pop() -> None:
    t = np.arange(seconds(0.17)) / SR
    phase = 2 * np.pi * (170 * t + 300 * 0.022 * (1 - np.exp(-t / 0.022)))
    body = np.sin(phase) * np.exp(-t / 0.032)
    snap = swept_noise(0.17, lambda x: 2600, 0.6, 41) * np.exp(-t / 0.007)
    save("paper_pop", (body + 0.75 * snap / np.abs(snap).max()) * np.minimum(1, t / 0.0012), 0.80)


def thud_soft() -> None:
    t = np.arange(seconds(0.30)) / SR
    phase = 2 * np.pi * (58 * t + 95 * 0.030 * (1 - np.exp(-t / 0.030)))
    body = np.sin(phase) * np.exp(-t / 0.062)
    slap = swept_noise(0.30, lambda x: 950, 0.8, 51) * np.exp(-t / 0.030)
    save("thud_soft", (body + 2.0 * slap / np.abs(slap).max()) * np.minimum(1, t / 0.0015), 0.86)


def click_tick() -> None:
    t = np.arange(seconds(0.075)) / SR
    wood = sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t / d) for f, a, d in ((1480, 1, 0.010), (2950, 0.6, 0.006), (4700, 0.35, 0.003)))
    save("click_tick", wood * np.minimum(1, t / 0.0005), 0.70)


def impact_boom() -> None:
    """A big hit: a drum that falls in pitch, a slap for phone speakers, which can't play the drum, and a rumble that dies away"""
    length = 1.1
    t = np.arange(seconds(length)) / SR
    phase = 2 * np.pi * (40 * t + 165 * 0.045 * (1 - np.exp(-t / 0.045)))
    body = np.sin(phase) * np.exp(-t / 0.17)
    slap = swept_noise(length, lambda x: 1900 * 2 ** (-3.2 * min(1.0, x * length / 0.3)), 0.9, 91)
    rumble = swept_noise(length, lambda x: 150, 0.8, 92)
    mix = 0.95 * np.tanh(1.7 * body) + 1.0 * slap / np.abs(slap).max() * np.exp(-t / 0.055) + 0.30 * rumble / np.abs(rumble).max() * np.exp(-t / 0.30)
    save("impact_boom", mix * np.minimum(1, t / 0.001) * np.minimum(1, (length - t) / 0.15), 0.90)


def plate_slide() -> None:
    """A thin plate that slides open and stops: a short breath of air that rises, then a small glassy tick"""
    length, stop = 0.36, 0.13
    t = np.arange(seconds(length)) / SR
    air = swept_noise(length, lambda x: 1500 * 2 ** (1.7 * min(1.0, x * length / stop)), 0.5, 93)
    env = curve(length, [(0, 0.25), (0.05, 0.8), (stop, 1), (stop + 0.05, 0.12), (length, 0)])
    after = np.maximum(t - stop, 0)
    tick = sum(a * np.sin(2 * np.pi * f * after) * np.exp(-after / d) for f, a, d in ((2637, 1, 0.045), (5274, 0.4, 0.02), (7040, 0.2, 0.012))) * (t >= stop)
    save("plate_slide", stereo(0.7 * air / np.abs(air).max() * env + 0.55 * tick, 0.3 * np.tanh((t - stop) * 14)), 0.66)


def chime_soft() -> None:
    """Two small bells, one just after the other, with a soft start"""
    t = np.arange(seconds(1.5)) / SR
    out = np.zeros((len(t), 2))
    for at, f, level, pan in ((0.0, 1318.5, 1.0, -0.35), (0.075, 1975.5, 0.72, 0.35)):
        k = np.maximum(t - at, 0)
        bell = sum(a * np.sin(2 * np.pi * f * r * k) * np.exp(-k / d) for r, a, d in ((1, 1, 0.42), (2.0, 0.28, 0.26), (3.01, 0.13, 0.12), (5.4, 0.06, 0.05)))
        out += stereo(bell * level * (t >= at) * np.minimum(1, k / 0.004), pan)
    save("chime_soft", out * np.minimum(1, (1.5 - t) / 0.2)[:, None], 0.62)


def pen_stroke() -> None:
    """A felt pen drawn across paper: dry noise that squeaks a little as the pen speeds up and slows down"""
    length = 0.44
    t = np.arange(seconds(length)) / SR
    speed = curve(length, [(0, 0.35), (0.05, 0.8), (0.20, 1), (0.33, 0.55), (length, 0)])
    dry = swept_noise(length, lambda x: 2100 + 1500 * np.sin(np.pi * x), 0.55, 95)
    grit = 0.72 + 0.28 * swept_noise(length, lambda x: 60, 0.7, 96) / 0.3  # the paper isn't smooth
    squeak = np.sin(2 * np.pi * np.cumsum(1250 + 420 * speed) / SR) * curve(length, [(0, 0), (0.10, 0.10), (0.24, 0.05), (0.36, 0), (length, 0)])
    line = (dry / np.abs(dry).max() * np.clip(grit, 0.2, 1.5) + squeak) * speed * np.minimum(1, t / 0.004)
    save("pen_stroke", stereo(line, -0.25 + 0.5 * t / length), 0.60)


def vintage_film_loop() -> None:
    """The sound of an old film projector, 4 seconds long, made to loop: everything is computed in a circle, so there is no seam"""
    n = seconds(4.0)
    rng = np.random.default_rng(61)
    f = np.fft.rfftfreq(n, 1 / SR)
    noise = np.fft.rfft(rng.standard_normal((2, n)), axis=1)
    hiss = np.fft.irfft(noise * 1 / (1 + (f / 5200) ** 2) * (f / 260) ** 2 / (1 + (f / 260) ** 2), n, axis=1)
    hiss /= hiss.std()
    ticks = np.zeros(n)
    k = np.arange(seconds(0.02)) / SR
    for i in range(48):  # the sprocket pulls the film 12 times a second
        shot = np.sin(2 * np.pi * rng.uniform(900, 1250) * k) * np.exp(-k / 0.004) * rng.uniform(0.6, 1)
        ticks[(np.arange(len(k)) + int(i * n / 48 + rng.integers(0, 90))) % n] += shot
    dust = np.zeros(n)
    for _ in range(26):
        at = rng.integers(0, n)
        dust[(at + np.arange(40)) % n] += rng.standard_normal(40) * np.exp(-np.arange(40) / 9) * rng.uniform(0.4, 1)
    save("vintage_film_loop", (hiss * 0.10 + ticks * 0.42 + dust * 0.5).T, 0.72)


# ------------------------------------------------------------------ Background music at 96 BPM (1 beat = 15 frames)
BEAT = 60 / 96
NOTE = {n: 440 * 2 ** ((i - 9) / 12) for i, n in enumerate("C C# D D# E F F# G G# A A# B".split())}


def hz(name: str) -> float:
    return NOTE[name[:-1]] * 2.0 ** (int(name[-1]) - 4)


class Mix:
    """Layers sounds on a timeline. loop=True: a tail that runs past the end wraps around to the start, so the music repeats without a seam"""

    def __init__(self, length: float, loop: bool = False) -> None:
        self.dry = np.zeros((seconds(length), 2))
        self.wet = np.zeros((seconds(length), 2))
        self.loop = loop

    def add(self, sound: np.ndarray, at: float, level: float, pan: float = 0.0, send: float = 0.2) -> None:
        start = seconds(at)
        part = stereo(sound, pan) * level
        where = start + np.arange(len(part))
        if self.loop:
            where %= len(self.dry)
        else:
            part, where = part[: max(0, len(self.dry) - start)], where[: max(0, len(self.dry) - start)]
        self.dry[where] += part
        self.wet[where] += part * send

    def render(self) -> np.ndarray:
        """A small room, so the instruments sound as if they were in the same place"""
        rng = np.random.default_rng(71)
        n = seconds(0.9)
        t = np.arange(n) / SR
        tail = rng.standard_normal((n, 2)) * np.exp(-t / 0.20)[:, None] * (t > 0.008)[:, None]
        size = len(self.wet) + (0 if self.loop else n)
        spectrum = np.fft.rfft(self.wet, size, axis=0) * np.fft.rfft(tail, size, axis=0)
        f = np.fft.rfftfreq(size, 1 / SR)[:, None]
        room = np.fft.irfft(spectrum / (1 + (f / 4200) ** 2) * (f / 300) ** 2 / (1 + (f / 300) ** 2), size, axis=0)
        return self.dry + room[: len(self.dry)] / np.sqrt((tail**2).sum() / 2)


def save_music(name: str, mix: Mix) -> None:
    """Softly compresses the peaks so the level stays even on a phone speaker, then rounds off the highs like an old record"""
    audio = mix.render()
    audio = np.tanh(audio / np.abs(audio).max() * 2.6)
    f = np.fft.rfftfreq(len(audio), 1 / SR)[:, None]
    audio = np.fft.irfft(np.fft.rfft(audio, axis=0) / (1 + (f / 10_500) ** 4), len(audio), axis=0)
    audio /= np.abs(audio).max()
    n = len(audio)
    save(name, limit(np.concatenate([audio] * 3), 0.6)[n : 2 * n] if mix.loop else limit(audio, 0.6), 0.84)


def ranat(f: float, length: float = 0.55) -> np.ndarray:
    """Ranat (Thai xylophone): a sharp knock from the mallet, a short note, and the widely spaced overtones of a wooden bar"""
    t = np.arange(seconds(length)) / SR
    tone = sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t / d) for r, a, d in ((1, 1, 0.16), (3.93, 0.34, 0.045), (9.2, 0.12, 0.014)) if f * r < 20_000)
    knock = np.random.default_rng(int(f)).standard_normal(len(t)) * np.exp(-t / 0.0025) * 0.12
    return (tone + knock) * np.minimum(1, t / 0.0008)


def khim(f: float, length: float = 1.4) -> np.ndarray:
    """Khim (Thai hammered dulcimer): metal strings struck with sticks, bright, with a long tail"""
    t = np.arange(seconds(length)) / SR
    out = np.zeros_like(t)
    for detune in (-0.0011, 0.0009):
        for k in range(1, 9):
            fk = f * (1 + detune) * k * np.sqrt(1 + 0.00035 * k * k)
            if fk < 18_000:
                out += np.sin(2 * np.pi * fk * t + k) * np.exp(-t * (1.6 + 0.9 * k)) / k**1.25
    return out * 0.5 * np.minimum(1, t / 0.001)


def bass(f: float, length: float = 0.55) -> np.ndarray:
    t = np.arange(seconds(length)) / SR
    tone = sum(np.sin(2 * np.pi * f * k * t) * np.exp(-t * (3.2 + 2.6 * k)) / k**1.1 for k in range(1, 7))
    return tone * np.minimum(1, t / 0.003) * np.minimum(1, (length - t) / 0.03)


def ching(is_open: bool) -> np.ndarray:
    """Ching (small Thai cymbals): the ringing open stroke (ching) and the short closed one (chap)"""
    t = np.arange(seconds(1.1 if is_open else 0.12)) / SR
    decay = 0.36 if is_open else 0.022
    return sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t / (decay * d)) for f, a, d in ((3180, 1, 1), (3202, 0.8, 0.9), (6120, 0.5, 0.5), (8950, 0.3, 0.3)))


def drum(low: float, high: float, decay: float, slap: float, seed: int) -> np.ndarray:
    t = np.arange(seconds(max(0.35, 3.5 * decay))) / SR  # long enough to die away. Cut off while it still rings, a drum ends in a click
    body = np.sin(2 * np.pi * (low * t + (high - low) * 0.025 * (1 - np.exp(-t / 0.025)))) * np.exp(-t / decay)
    return body + np.random.default_rng(seed).standard_normal(len(t)) * np.exp(-t / 0.004) * slap


def shaker(accent: bool) -> np.ndarray:
    t = np.arange(seconds(0.09)) / SR
    x = np.random.default_rng(81 + accent).standard_normal(len(t))
    x = np.diff(np.diff(x, prepend=0), prepend=0)
    return x * np.exp(-(((t - 0.018) / 0.014) ** 2)) * (0.30 if accent else 0.18)


def music_bed() -> None:
    """Background music, 8 bars (20 seconds). A new melody on a five-note scale that loops without a seam, for clips of any length"""
    mix = Mix(8 * 4 * BEAT, loop=True)
    kick, tom, snap = drum(52, 128, 0.10, 0.05, 1), drum(118, 210, 0.085, 0.10, 2), drum(240, 420, 0.03, 0.55, 3)
    open_, closed = ching(True), ching(False)
    chords = [("G2", "D4 G4 B4"), ("E2", "B3 E4 G4"), ("C3", "E4 G4 C5"), ("D3", "D4 A4 D5")] * 2
    # Ranat melody: (position in the bar in sixteenth notes 0-15, note)
    riff = [
        [(0, "B4"), (3, "D5"), (4, "E5"), (6, "D5"), (8, "G5"), (10, "E5"), (12, "D5"), (14, "B4")],
        [(0, "E5"), (2, "G5"), (3, "E5"), (6, "D5"), (8, "B4"), (11, "D5"), (12, "E5")],
        [(0, "G5"), (2, "E5"), (4, "G5"), (6, "A5"), (8, "G5"), (10, "E5"), (11, "D5"), (14, "E5")],
        [(0, "D5"), (2, "E5"), (4, "D5"), (6, "A4"), (8, "B4"), (10, "D5"), (12, "A4")],
        [(0, "D5"), (2, "G5"), (3, "A5"), (6, "B5"), (8, "A5"), (10, "G5"), (12, "E5"), (14, "D5")],
        [(0, "E5"), (3, "G5"), (4, "A5"), (6, "G5"), (8, "E5"), (10, "D5"), (12, "B4"), (14, "D5")],
        [(0, "E5"), (2, "D5"), (4, "E5"), (6, "G5"), (8, "A5"), (10, "G5"), (11, "E5"), (14, "G5")],
        [(0, "A5"), (2, "G5"), (3, "E5"), (6, "D5"), (8, "E5"), (10, "D5"), (12, "B4"), (14, "A4")],
    ]
    step = BEAT / 4
    for b, ((root, chord), notes) in enumerate(zip(chords, riff)):
        t0 = b * 4 * BEAT
        for s, name in notes:
            push = 0.012 if s % 4 == 3 else 0.0
            mix.add(ranat(hz(name)), t0 + s * step + push, 0.34 if s % 8 == 0 else 0.27, -0.22, 0.25)
            mix.add(ranat(hz(name) / 2), t0 + s * step + push + 0.007, 0.20, -0.30, 0.25)
        for s in (0, 6, 8, 14):
            mix.add(bass(hz(root) * (1.5 if s == 14 else 1)), t0 + s * step, 0.50 if s % 8 == 0 else 0.36, 0, 0.05)
        for i, name in enumerate(chord.split()):
            for s in (4, 12):
                mix.add(khim(hz(name)), t0 + s * step + i * 0.018, 0.15, 0.42, 0.35)
        for s, sound, level in ((0, kick, 0.75), (4, snap, 0.26), (7, tom, 0.22), (8, kick, 0.62), (10, kick, 0.34), (12, snap, 0.28), (15, tom, 0.26)):
            mix.add(sound, t0 + s * step, level, 0.08, 0.12)
        for s in range(0, 16, 2):
            mix.add(shaker(s % 4 == 2), t0 + s * step, 0.42, 0.5, 0.05)
        for beat in range(4):  # ching - chap
            mix.add(closed if beat % 2 else open_, t0 + beat * BEAT, 0.050 if beat % 2 else 0.042, 0.3, 0.4)
    save_music("music_bed", mix)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for make in (whoosh_fast, riser_whoosh, paper_rustle, paper_pop, thud_soft, click_tick, impact_boom, plate_slide, chime_soft, pen_stroke, vintage_film_loop, music_bed):
        make()
