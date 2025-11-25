from __future__ import annotations
import pandas as pd

def _trim_by_province(df: pd.DataFrame, low_q=0.005, high_q=0.995) -> pd.DataFrame:
    def _one(group: pd.DataFrame) -> pd.DataFrame:
        lo = group["Price"].quantile(low_q)
        hi = group["Price"].quantile(high_q)
        return group[(group["Price"] >= lo) & (group["Price"] <= hi)]
    if "Province" not in df.columns:
        return df
    return df.groupby("Province", group_keys=False).apply(_one)

def clean(df: pd.DataFrame) -> pd.DataFrame:
    """
    Deterministic cleaning aligned to our plan:
    - Drop (beds > 10) or (baths > 10)
    - Drop (beds == 0 and baths == 0)
    - Drop obviously bad addresses like '#NAME?' (if Address column present)
    - De-duplicate exact repeats on key columns
    - Province-aware light trimming of Price (0.5–99.5 pct)
    """
    before = len(df)

    df = df[(df["Number_Beds"] <= 10) & (df["Number_Baths"] <= 10)]
    df = df[~((df["Number_Beds"] == 0) & (df["Number_Baths"] == 0))]

    if "Address" in df.columns:
        df = df[df["Address"].astype(str).str.strip().ne("#NAME?")]

    dedupe_cols = [c for c in ["Province","City","Address","Price","Number_Beds","Number_Baths"] if c in df.columns]
    if dedupe_cols:
        df = df.drop_duplicates(subset=dedupe_cols)

    df = _trim_by_province(df, 0.005, 0.995)

    df = df.reset_index(drop=True)
    after = len(df)
    print(f"[clean] rows: {before} -> {after}")
    return df
