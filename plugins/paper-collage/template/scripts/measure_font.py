"""วัดความกว้างตัวอักษรของฟอนต์คำใหญ่ ลง src/config/display_widths.json (ทำใหม่ทุกครั้งที่เปลี่ยนฟอนต์คำใหญ่)

  pip install fonttools brotli
  python scripts/measure_font.py public/fonts/ฟอนต์.woff2 [อีกไฟล์.woff2 ถ้าไทยกับอังกฤษแยกกัน]

ฟอนต์แบบปรับน้ำหนักและความแคบได้ จะวัดที่ค่าเดียวกับ fonts.display ใน src/config/theme.ts (หนา 900 แคบ 62.5%)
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
        stream.reconfigure(encoding="utf-8", errors="replace")  # Windows รุ่นเก่าพิมพ์ไทยไม่ได้แล้วโปรแกรมล้ม
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    found: dict[str, float] = {}
    for file in sys.argv[1:]:
        found = {**widths(file), **found}  # ตัวที่ซ้ำใช้ของไฟล์แรก
    OUT.write_text(json.dumps(dict(sorted(found.items())), ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
    thai = sum("ก" <= c <= "๛" for c in found)
    print(f"วัดแล้ว {len(found)} ตัวอักษร เป็นไทย {thai}" + ("" if thai else "  ฟอนต์นี้ไม่มีภาษาไทย"))
