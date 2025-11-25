from __future__ import annotations
import pandas as pd

def _clamp_pct(x: float, lo=40, hi=98) -> int:
    return int(max(lo, min(hi, round(x))))

def predict_price(artifacts, province: str, city: str, beds: int, baths: int):
    model = artifacts["model"]
    version = artifacts["version"]

    row = pd.DataFrame([{
        "Province": province,
        "City": city,
        "Number_Beds": int(beds),
        "Number_Baths": int(baths),
    }])

    yhat = float(model.predict(row)[0])

    # Optional interval (if you added uncertainty.json earlier)
    low = high = coverage = None
    unc = artifacts.get("uncertainty")
    if unc and "q" in unc:
        q = float(unc["q"])
        coverage = float(unc.get("coverage", 0.90))
        low = max(0.0, yhat - q)
        high = yhat + q

    # Expected accuracy % from OOF city MAPE
    expected_accuracy_pct = None
    acc = artifacts.get("accuracy")
    if acc and isinstance(acc, dict):
        frac = None
        by_pc = (acc.get("by_province_city") or {}).get(province, {})
        if city in by_pc:
            frac = by_pc[city]
        elif acc.get("global_accuracy") is not None:
            frac = acc["global_accuracy"]
        if frac is not None:
            expected_accuracy_pct = _clamp_pct(100.0 * float(frac))

    return yhat, version, low, high, coverage, expected_accuracy_pct