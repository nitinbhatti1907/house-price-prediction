from __future__ import annotations
import json
from pathlib import Path
import pandas as pd

def build_catalog(df: pd.DataFrame) -> dict:
    provinces = sorted(df["Province"].dropna().unique().tolist())
    cities_by_prov = {}
    for p in provinces:
        cities = sorted(df.loc[df["Province"] == p, "City"].dropna().unique().tolist())
        cities_by_prov[p] = cities

    # Use clipped ranges to avoid extreme UI bounds
    beds_min = int(df["Number_Beds"].quantile(0.01))
    beds_max = int(df["Number_Beds"].quantile(0.99))
    baths_min = int(df["Number_Baths"].quantile(0.01))
    baths_max = int(df["Number_Baths"].quantile(0.99))

    return {
        "model_version": None,   # filled by train.py
        "data_timestamp": None,  # filled by train.py
        "provinces": provinces,
        "cities_by_province": cities_by_prov,
        "ranges": {
            "Number_Beds": {"min": beds_min, "max": beds_max},
            "Number_Baths": {"min": baths_min, "max": baths_max},
        }
    }

def save_catalog(catalog: dict, path: Path):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(catalog, indent=2), encoding="utf-8")
