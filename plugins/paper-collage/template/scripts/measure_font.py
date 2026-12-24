"""Measures the letter widths of the big word's font for src/config/display_widths.json (run it again whenever you change that font)

  pip install fonttools brotli
  python scripts/measure_font.py public/fonts/font.woff2 [another.woff2 if Thai and English are in separate files]

If the weight and width of the font can be adjusted, it is measured at the values of fonts.display in src/config/theme.ts (weight 900, width 62.5%)
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "src" / "config" / "display_widths.json"
WANT = {"wght": 900, "wdth": 62.5}


def widths(file: str) -> dict[str, float]:
    from fontTools.ttLib import TTFont
    from fontTools.varLib import instancer

    font = TTFont(file)
    if "fvar" in font:
        limits = {a.axisTag: min(max(WANT.get(a.axisTag, a.defaultValue), a.minValue), a.maxValue) for a in font["fvar"].axes}
        font = instancer.instantiateVariableFont(font, limits)
    em, metrics = font["head"].unitsPerEm, font["hmtx"]
    return {chr(code): round(metrics[name][0] / em, 3) for code, name in font.getBestCmap().items() if code >= 32}


if __name__ == "__main__":
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8", errors="replace")  # on older Windows, printing Thai would stop the program
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    found: dict[str, float] = {}
    for file in sys.argv[1:]:
        found = {**widths(file), **found}  # if a character is in both files, the first file counts
    OUT.write_text(json.dumps(dict(sorted(found.items())), ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
    thai = sum("ก" <= c <= "๛" for c in found)
    print(f"Measured {len(found)} characters, {thai} of them Thai" + ("" if thai else ". This font has no Thai"))
