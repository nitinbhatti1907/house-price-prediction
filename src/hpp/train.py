from __future__ import annotations
from pathlib import Path
from datetime import datetime
import json
import os
import joblib
import pandas as pd

from .ingest import load_raw
from .clean import clean
from .features import feature_columns, categorical_columns, numeric_columns
from .model_search import make_preprocessor, search_best
from .catalog import build_catalog, save_catalog
# if you added these earlier, keep them; else ignore
try:
    from .uncertainty import conformal_q
except Exception:
    conformal_q = None
try:
    from .metrics import oof_city_accuracy
except Exception:
    oof_city_accuracy = None

def main():
    root = Path(__file__).resolve().parents[2]
    raw_csv = root / "data" / "raw" / "HouseListings-Top45Cities-10292023-kaggle.csv"

    print(f"[train] loading: {raw_csv}")
    df = load_raw(raw_csv)
    df = clean(df)

    # ---- FAST mode for quick runs (set HPP_FAST=1) ----
    FAST = os.getenv("HPP_FAST", "0") == "1"
    if FAST and len(df) > 8000:
        df = df.sample(8000, random_state=42).reset_index(drop=True)
        print(f"[train] FAST mode: using sample of {len(df)} rows")

    X = df[feature_columns()].copy()
    y = df["Price"].copy()
    groups = df["City"].copy()

    preprocessor = make_preprocessor(categorical_columns(), numeric_columns())

    print("[train] grid search (GroupKFold by City)…")
    # keep parallelism modest; show progress
    best_model, cv_rmse = search_best(
        X, y, groups, preprocessor,
        n_jobs=None,         # will auto-pick a safe value
        verbose=2,
        error_score="raise"
    )
    print(f"[train] best CV RMSE ($): {cv_rmse:,.0f}")

    # Save artifacts
    version = datetime.now().strftime("%Y-%m-%d_%H%M")
    reg_dir = root / "artifacts" / "model_registry" / version
    reg_dir.mkdir(parents=True, exist_ok=True)

    model_path = reg_dir / "model.pkl"
    joblib.dump(best_model, model_path)
    print(f"[train] saved model → {model_path}")

    catalog = build_catalog(df)
    catalog["model_version"] = version
    catalog["data_timestamp"] = datetime.now().strftime("%Y-%m-%d")
    catalog_path = reg_dir / "catalog.json"
    save_catalog(catalog, catalog_path)
    print(f"[train] saved catalog → {catalog_path}")

    # Optional: conformal interval
    if conformal_q is not None:
        try:
            coverage = 0.90
            q = conformal_q(best_model, X, y, groups, coverage=coverage)
            (reg_dir / "uncertainty.json").write_text(
                json.dumps({"method":"conformal_absolute_residual","coverage":coverage,"q":q,"units":"dollars"}, indent=2),
                encoding="utf-8"
            )
            print(f"[train] saved uncertainty → {(reg_dir / 'uncertainty.json')}")
        except Exception as e:
            print(f"[train] uncertainty skipped: {e}")

    # Optional: city expected accuracy
    if oof_city_accuracy is not None:
        try:
            acc = oof_city_accuracy(best_model, X, y, groups)
            (reg_dir / "accuracy.json").write_text(json.dumps(acc, indent=2), encoding="utf-8")
            print(f"[train] saved accuracy → {(reg_dir / 'accuracy.json')}")
        except Exception as e:
            print(f"[train] accuracy skipped: {e}")

    latest_path = root / "artifacts" / "model_registry" / "latest.json"
    latest_path.write_text(json.dumps({"version": version}, indent=2), encoding="utf-8")
    print(f"[train] updated latest.json → {latest_path}")

if __name__ == "__main__":
    main()