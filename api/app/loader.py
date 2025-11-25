from __future__ import annotations
from pathlib import Path
import json
import joblib

_ARTIFACTS = None  # simple in-process cache

def load_artifacts():
    global _ARTIFACTS
    if _ARTIFACTS is not None:
        return _ARTIFACTS

    root = Path(__file__).resolve().parents[2]
    reg = root / "artifacts" / "model_registry"
    latest_path = reg / "latest.json"
    if not latest_path.exists():
        raise RuntimeError("Missing artifacts/model_registry/latest.json — train the model first.")

    latest = json.loads(latest_path.read_text(encoding="utf-8"))
    version = latest.get("version")
    if not version:
        raise RuntimeError("latest.json missing 'version'.")

    ver_dir = reg / version
    model_path = ver_dir / "model.pkl"
    catalog_path = ver_dir / "catalog.json"
    if not (model_path.exists() and catalog_path.exists()):
        raise RuntimeError(f"Artifacts missing in {ver_dir}")

    model = joblib.load(model_path)
    catalog = json.loads(catalog_path.read_text(encoding="utf-8"))

    # ▼▼ ADD THIS BLOCK HERE ▼▼
    acc_path = ver_dir / "accuracy.json"
    accuracy = None
    if acc_path.exists():
        accuracy = json.loads(acc_path.read_text(encoding="utf-8"))

    unc_path = ver_dir / "uncertainty.json"
    uncertainty = None
    if unc_path.exists():
        uncertainty = json.loads(unc_path.read_text(encoding="utf-8"))
    # ▲▲ ADD THIS BLOCK HERE ▲▲

    _ARTIFACTS = {
        "version": version,
        "model": model,
        "catalog": catalog,
        "accuracy": accuracy,        # new
        "uncertainty": uncertainty,  # new
    }
    return _ARTIFACTS