#!/usr/bin/env python3
"""Packs every plugin into plugins/dist/<id>.zip. The same sources always give the same bytes."""

import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / "plugins"
FILES = ("plugin.json", "main.js", "ja.json", "en.json")

(ROOT / "dist").mkdir(exist_ok=True)
for manifest in sorted(ROOT.glob("*/plugin.json")):
    target = ROOT / "dist" / f"{manifest.parent.name}.zip"
    with zipfile.ZipFile(target, "w") as archive:
        for name in FILES:
            archive.writestr(zipfile.ZipInfo(name), (manifest.parent / name).read_bytes(), zipfile.ZIP_DEFLATED)
    print(target.relative_to(ROOT.parent))
