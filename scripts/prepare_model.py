"""Merge model.onnx + model.onnx.data into one self-contained ONNX file
and verify exact input/output tensor shapes with onnxruntime.
"""

from __future__ import annotations

import json
import pathlib
import numpy as np
import onnx
import onnxruntime as ort

ROOT = pathlib.Path(__file__).resolve().parent.parent
MODEL_DIR = ROOT / "frontend" / "models" / "plantvillage-mobilenetv3"
SRC_ONNX = MODEL_DIR / "model.onnx"
DST_ONNX = MODEL_DIR / "model_single.onnx"
CLASSES_PATH = MODEL_DIR / "class_names.json"


def main() -> int:
    if not SRC_ONNX.exists():
        raise FileNotFoundError(f"Missing {SRC_ONNX}. Run scripts/download_model.py first.")

    print(f"Loading {SRC_ONNX} (with external data if present)...")
    model = onnx.load(str(SRC_ONNX), load_external_data=True)
    # Save as a single self-contained file for reliable browser/SW caching & offline use
    onnx.save_model(model, str(DST_ONNX), save_as_external_data=False)
    print(f"Saved self-contained model: {DST_ONNX} ({DST_ONNX.stat().st_size / (1024 * 1024):.2f} MB)")

    # Verify with onnxruntime
    sess = ort.InferenceSession(str(DST_ONNX), providers=["CPUExecutionProvider"])
    inp = sess.get_inputs()[0]
    out = sess.get_outputs()[0]
    print(f"Input:  name={inp.name!r}, shape={inp.shape}, type={inp.type}")
    print(f"Output: name={out.name!r}, shape={out.shape}, type={out.type}")

    dummy = np.zeros((1, 3, 224, 224), dtype=np.float32)
    logits = sess.run([out.name], {inp.name: dummy})[0]
    classes = json.loads(CLASSES_PATH.read_text(encoding="utf-8"))
    print(f"Logits shape: {logits.shape}, classes count: {len(classes)}")
    assert logits.shape[-1] == len(classes), "Logit count mismatch with class_names.json!"

    # Check if quantized int8 model makes sense to export too
    try:
        from onnxruntime.quantization import quantize_dynamic, QuantType
        quant_path = MODEL_DIR / "model_int8.onnx"
        quantize_dynamic(str(DST_ONNX), str(quant_path), weight_type=QuantType.QUInt8)
        q_mb = quant_path.stat().st_size / (1024 * 1024)
        print(f"Saved quantized int8 model: {quant_path} ({q_mb:.2f} MB)")
        # Quick sanity run comparing fp32 vs int8 on deterministic random image
        rng = np.random.default_rng(42)
        test_x = rng.normal(size=(1, 3, 224, 224)).astype(np.float32)
        fp32_out = sess.run([out.name], {inp.name: test_x})[0][0]
        q_sess = ort.InferenceSession(str(quant_path), providers=["CPUExecutionProvider"])
        q_out = q_sess.run([out.name], {inp.name: test_x})[0][0]
        cos_sim = float(np.dot(fp32_out, q_out) / (np.linalg.norm(fp32_out) * np.linalg.norm(q_out) + 1e-8))
        print(f"FP32 vs INT8 logit cosine similarity: {cos_sim:.4f}")
    except Exception as exc:
        print(f"Optional INT8 quantization skipped: {exc}")

    # Save concise browser manifest for the model
    meta = {
        "model_id": "imaflower/plantvillage-mobilenetv3",
        "architecture": "MobileNetV3-Small (1.53M params)",
        "file": "model_single.onnx",
        "quantized_file": "model_int8.onnx" if (MODEL_DIR / "model_int8.onnx").exists() else None,
        "input_name": inp.name,
        "output_name": out.name,
        "resize_shorter": 256,
        "crop_size": 224,
        "mean": [0.485, 0.456, 0.406],
        "std": [0.229, 0.224, 0.225],
        "num_classes": len(classes),
        "test_accuracy": 0.9977,
        "size_mb": round(DST_ONNX.stat().st_size / (1024 * 1024), 2),
        "int8_size_mb": round((MODEL_DIR / "model_int8.onnx").stat().st_size / (1024 * 1024), 2)
        if (MODEL_DIR / "model_int8.onnx").exists()
        else None,
    }
    (MODEL_DIR / "model_meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print("Wrote model_meta.json")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
