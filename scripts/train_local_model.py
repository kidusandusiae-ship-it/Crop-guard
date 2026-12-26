"""Optional: fine-tune MobileNetV3-Small on real-world field photos and export to ONNX.

Why this exists:
The shipped PlantVillage model hits ~99.77% on clean lab backgrounds, but real rural
field photos have dirt, shadows, hands, and mixed weeds. Fine-tuning with field datasets
(such as PlantDoc or your own farmers' photos) improves real-world accuracy substantially.

Usage (requires PyTorch + torchvision in a training environment / Colab / GPU machine):
    pip install torch torchvision onnx onnxruntime
    python scripts/train_local_model.py --data_dir ./data/crops --epochs 12

Expected folder layout:
    data/crops/
      train/
        Potato___Early_blight/
        Potato___Late_blight/
        ...
      val/
        Potato___Early_blight/
        ...
"""

from __future__ import annotations

import argparse
import json
import pathlib


def main() -> int:
    parser = argparse.ArgumentParser(description="Fine-tune CropGuard MobileNetV3-Small and export to ONNX.")
    parser.add_argument("--data_dir", type=pathlib.Path, required=True, help="Path with train/ and val/ folders.")
    parser.add_argument("--out_dir", type=pathlib.Path, default=pathlib.Path("frontend/models/plantvillage-mobilenetv3"))
    parser.add_argument("--epochs", type=int, default=12)
    parser.add_argument("--batch_size", type=int, default=32)
    parser.add_argument("--lr", type=float, default=3e-4)
    args = parser.parse_args()

    try:
        import torch
        import torch.nn as nn
        from torch.utils.data import DataLoader
        from torchvision import datasets, models, transforms
    except ImportError as exc:
        print(f"Missing training dependencies ({exc}). Install torch and torchvision (e.g. on Colab or a GPU PC).")
        return 1

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"Training on device: {device}")

    # Heavy field-robust augmentations so the model generalizes past plain lab backgrounds
    train_tfms = transforms.Compose([
        transforms.RandomResizedCrop(224, scale=(0.6, 1.0)),
        transforms.RandomHorizontalFlip(),
        transforms.RandomVerticalFlip(p=0.2),
        transforms.RandomRotation(25),
        transforms.ColorJitter(brightness=0.3, contrast=0.3, saturation=0.25, hue=0.05),
        transforms.RandomApply([transforms.GaussianBlur(kernel_size=3)], p=0.2),
        transforms.ToTensor(),
        transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
    ])
    val_tfms = transforms.Compose([
        transforms.Resize(256),
        transforms.CenterCrop(224),
        transforms.ToTensor(),
        transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
    ])

    train_ds = datasets.ImageFolder(args.data_dir / "train", transform=train_tfms)
    val_ds = datasets.ImageFolder(args.data_dir / "val", transform=val_tfms)
    assert train_ds.classes == val_ds.classes, "train/ and val/ class folders must match!"

    train_loader = DataLoader(train_ds, batch_size=args.batch_size, shuffle=True, num_workers=2)
    val_loader = DataLoader(val_ds, batch_size=args.batch_size, shuffle=False, num_workers=2)

    model = models.mobilenet_v3_small(weights=models.MobileNet_V3_Small_Weights.DEFAULT)
    model.classifier[3] = nn.Linear(model.classifier[3].in_features, len(train_ds.classes))
    model.to(device)

    optimizer = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=1e-4)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=args.epochs)
    criterion = nn.CrossEntropyLoss(label_smoothing=0.05)

    best_acc = 0.0
    best_state = None
    for epoch in range(1, args.epochs + 1):
        model.train()
        running_loss = 0.0
        for x, y in train_loader:
            x, y = x.to(device), y.to(device)
            optimizer.zero_grad()
            loss = criterion(model(x), y)
            loss.backward()
            optimizer.step()
            running_loss += loss.item() * x.size(0)
        scheduler.step()

        model.eval()
        correct = total = 0
        with torch.no_grad():
            for x, y in val_loader:
                x, y = x.to(device), y.to(device)
                preds = model(x).argmax(dim=1)
                correct += int((preds == y).sum().item())
                total += y.size(0)
        acc = correct / max(total, 1)
        print(f"Epoch {epoch:02d}/{args.epochs} | loss={running_loss / len(train_ds):.4f} | val_acc={acc:.4f}")
        if acc >= best_acc:
            best_acc = acc
            best_state = {k: v.cpu() for k, v in model.state_dict().items()}

    if best_state is not None:
        model.load_state_dict(best_state)
    model.cpu().eval()

    args.out_dir.mkdir(parents=True, exist_ok=True)
    (args.out_dir / "class_names.json").write_text(json.dumps(train_ds.classes, indent=2), encoding="utf-8")
    dummy = torch.randn(1, 3, 224, 224)
    onnx_path = args.out_dir / "model_single.onnx"
    torch.onnx.export(
        model,
        dummy,
        str(onnx_path),
        export_params=True,
        opset_version=17,
        do_constant_folding=True,
        input_names=["input"],
        output_names=["output"],
        dynamic_axes={"input": {0: "batch_size"}, "output": {0: "batch_size"}},
    )
    print(f"Exported {onnx_path} (best val_acc={best_acc:.4f})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
