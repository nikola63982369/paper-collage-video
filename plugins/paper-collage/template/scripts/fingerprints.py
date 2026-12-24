"""The lists of files made with code: drawn.json and sounds.json

npm run storyboard compares them with the files. That is how the credits notice that a photo or a song by someone else has taken the place of one
"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path


def fingerprint(file: Path) -> str:
    return hashlib.sha256(file.read_bytes()).hexdigest()[:16]


def listed(where: Path) -> dict[str, str]:
    return json.loads(where.read_text(encoding="utf-8")) if where.exists() else {}


def remember(where: Path, *files: Path) -> None:
    known = {**listed(where), **{file.stem: fingerprint(file) for file in files}}
    # Not write_text, which changes the line endings on Windows. The setting against that came with Python 3.10
    where.write_bytes((json.dumps(dict(sorted(known.items())), indent=1) + "\n").encode("utf-8"))
