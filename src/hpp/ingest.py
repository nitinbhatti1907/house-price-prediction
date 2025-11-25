from __future__ import annotations
from pathlib import Path
import pandas as pd

# Common encodings to try on Windows/CSV exports
_ENCODING_CANDIDATES = ["utf-8", "utf-8-sig", "cp1252", "latin1"]

def _read_csv_robust(csv_path: Path) -> pd.DataFrame:
    """
    Try several encodings until one works. Prefer the C engine; if all fail,
    fall back to the python engine once with the last encoding.
    """
    last_err = None
    for enc in _ENCODING_CANDIDATES:
        try:
            return pd.read_csv(csv_path, encoding=enc)
        except UnicodeDecodeError as e:
            last_err = e
            continue
    # Final fallback: python engine (more tolerant with odd bytes/quotes)
    try:
        return pd.read_csv(csv_path, encoding=_ENCODING_CANDIDATES[-1], engine="python")
    except Exception as e:
        raise UnicodeDecodeError(
            f"Failed to decode {csv_path} with encodings { _ENCODING_CANDIDATES } "
            f"(last error: {last_err})"
        )

def load_raw(csv_path: str | Path) -> pd.DataFrame:
    """
    Load the raw CSV and return a DataFrame.
    Ensures required columns are present and numerics are parsed.
    """
    csv_path = Path(csv_path)
    if not csv_path.exists():
        raise FileNotFoundError(f"Raw dataset not found: {csv_path}")

    df = _read_csv_robust(csv_path)

    # Normalize header spaces/case just in case
    df.columns = [c.strip() for c in df.columns]

    must_have = ["Province", "City", "Price", "Number_Beds", "Number_Baths"]
    missing = [c for c in must_have if c not in df.columns]
    if missing:
        raise ValueError(f"Dataset missing required columns: {missing}. "
                         f"Found columns: {list(df.columns)}")

    # Coerce numerics
    df["Price"] = pd.to_numeric(df["Price"], errors="coerce")
    df["Number_Beds"] = pd.to_numeric(df["Number_Beds"], errors="coerce")
    df["Number_Baths"] = pd.to_numeric(df["Number_Baths"], errors="coerce")

    # Drop rows with missing core fields after coercion
    df = df.dropna(subset=["Price", "Number_Beds", "Number_Baths"])

    # Cast to ints where appropriate
    df["Number_Beds"] = df["Number_Beds"].astype(int)
    df["Number_Baths"] = df["Number_Baths"].astype(int)

    return df.reset_index(drop=True)
