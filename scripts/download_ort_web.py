"""Download onnxruntime-web runtime assets locally for 100% offline browser inference.

Saves files to frontend/vendor/ort/ so the PWA never needs an external CDN.
"""

from __future__ import annotations

import pathlib
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "frontend" / "vendor" / "ort"
ORT_VERSION = "1.21.0"
CDN_BASE = f"https://cdn.jsdelivr.net/npm/onnxruntime-web@{ORT_VERSION}/dist"

ASSETS = [
    "ort.wasm.min.js",
    "ort.wasm.min.mjs",
    "ort-wasm-simd-threaded.wasm",
    "ort-wasm-simd-threaded.mjs",
]


def download(url: str, dest: pathlib.Path) -> bool:
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "CropGuard/1.0"})
        with urllib.request.urlopen(req, timeout=60) as resp:
            data = resp.read()
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(data)
        print(f"Downloaded {dest.name} ({len(data) / (1024 * 1024):.2f} MB)")
        return True
    except Exception as exc:
        print(f"Skipped {dest.name}: {exc}")
        return False


def main() -> int:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    ok_any = False
    for name in ASSETS:
        dest = OUT_DIR / name
        if dest.exists() and dest.stat().st_size > 0:
            print(f"Already exists: {dest.name} ({dest.stat().st_size / (1024 * 1024):.2f} MB)")
            ok_any = True
            continue
        if download(f"{CDN_BASE}/{name}", dest):
            ok_any = True

    if not ok_any:
        print("ERROR: Could not download any onnxruntime-web assets.")
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
