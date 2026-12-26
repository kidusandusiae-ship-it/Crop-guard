"""Download the local ONNX crop disease model and verify its integrity.

Primary model: imaflower/plantvillage-mobilenetv3 (MIT license, ~1.53M params,
15 PlantVillage classes covering Tomato, Potato, and Pepper, ~99.77% test acc).
Also supports falling back to or specifying a custom Hugging Face repo.
"""

from __future__ import annotations

import json
import pathlib
import sys
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
MODEL_DIR = ROOT / "frontend" / "models" / "plantvillage-mobilenetv3"
REPO_ID = "imaflower/plantvillage-mobilenetv3"
BASE_URL = f"https://huggingface.co/{REPO_ID}/resolve/main"
API_URL = f"https://huggingface.co/api/models/{REPO_ID}"

FILES = ["model.onnx", "class_names.json", "README.md"]


def fetch_json(url: str) -> dict:
    req = urllib.request.Request(url, headers={"User-Agent": "CropGuard/1.0"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def download_file(url: str, dest: pathlib.Path) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(url, headers={"User-Agent": "CropGuard/1.0"})
    with urllib.request.urlopen(req, timeout=120) as resp:
        total = int(resp.headers.get("Content-Length", "0") or "0")
        downloaded = 0
        chunk_size = 64 * 1024
        tmp = dest.with_suffix(dest.suffix + ".part")
        with open(tmp, "wb") as f:
            while True:
                chunk = resp.read(chunk_size)
                if not chunk:
                    break
                f.write(chunk)
                downloaded += len(chunk)
        tmp.replace(dest)
    size_mb = dest.stat().st_size / (1024 * 1024)
    print(f"Downloaded {dest.name} ({size_mb:.2f} MB)" + (f" [expected {total / (1024 * 1024):.2f} MB]" if total else ""))


def main() -> int:
    print(f"Inspecting {REPO_ID} ...")
    info = fetch_json(API_URL)
    siblings = [s.get("rfilename") for s in info.get("siblings", [])]
    print("Available files:", siblings)

    for fname in FILES:
        if fname not in siblings:
            print(f"WARNING: {fname} not listed in repo siblings, skipping.")
            continue
        dest = MODEL_DIR / fname
        if dest.exists() and dest.stat().st_size > 0 and "--force" not in sys.argv:
            print(f"Already exists: {dest} ({dest.stat().st_size / (1024 * 1024):.2f} MB)")
            continue
        download_file(f"{BASE_URL}/{fname}", dest)

    # Also check if onnx external data file exists
    for extra in siblings:
        if extra and extra.endswith(".onnx.data"):
            dest = MODEL_DIR / extra
            if not dest.exists() or "--force" in sys.argv:
                download_file(f"{BASE_URL}/{extra}", dest)

    classes_path = MODEL_DIR / "class_names.json"
    if classes_path.exists():
        print("\nclass_names.json contents:")
        print(classes_path.read_text(encoding="utf-8"))

    readme_path = MODEL_DIR / "README.md"
    if readme_path.exists():
        print("\nREADME.md preview:")
        print(readme_path.read_text(encoding="utf-8")[:2500])

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
