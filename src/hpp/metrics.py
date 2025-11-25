from __future__ import annotations
import numpy as np
import pandas as pd
from sklearn.base import clone
from sklearn.model_selection import GroupKFold

def oof_city_accuracy(best_model, X: pd.DataFrame, y: pd.Series, groups: pd.Series) -> dict:
    """
    Compute out-of-fold (OOF) city-level MAPE and convert to accuracy.
    Returns:
      {
        "method": "oof_groupkfold_city_mape",
        "global_accuracy": 0.87,           # float in [0,1]
        "by_province_city": { "ON": { "Toronto": 0.89, ... }, "BC": {...} }
      }
    """
    gkf = GroupKFold(n_splits=5)
    preds = np.full(shape=(len(y),), fill_value=np.nan, dtype=float)

    for tr, va in gkf.split(X, y, groups=groups):
        m = clone(best_model)
        m.fit(X.iloc[tr], y.iloc[tr])
        preds[va] = m.predict(X.iloc[va])

    mask = np.isfinite(preds) & (np.asarray(y) > 0)
    if mask.sum() == 0:
        return {"method": "oof_groupkfold_city_mape", "global_accuracy": None, "by_province_city": {}}

    ape = np.abs(np.asarray(y)[mask] - preds[mask]) / np.asarray(y)[mask]
    df_acc = pd.DataFrame({
        "Province": X.loc[mask, "Province"].to_numpy(),
        "City": X.loc[mask, "City"].to_numpy(),
        "APE": ape,
    })

    grp = df_acc.groupby(["Province", "City"])["APE"].mean()
    by_pc: dict[str, dict[str, float]] = {}
    for (prov, city), mape in grp.items():
        acc = float(max(0.0, min(1.0, 1.0 - float(mape))))
        by_pc.setdefault(prov, {})[city] = acc

    global_mape = float(df_acc["APE"].mean())
    global_acc = float(max(0.0, min(1.0, 1.0 - global_mape)))
    return {"method": "oof_groupkfold_city_mape", "global_accuracy": global_acc, "by_province_city": by_pc}