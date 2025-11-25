from __future__ import annotations

def feature_columns() -> list[str]:
    """
    Minimal feature set matching UI inputs.
    Any city-level enrichment (Population/Income) must be added
    as a fitted transformer inside the sklearn Pipeline (not here),
    so the API still only needs Province/City/Beds/Baths.
    """
    return ["Province", "City", "Number_Beds", "Number_Baths"]

def categorical_columns() -> list[str]:
    return ["Province", "City"]

def numeric_columns() -> list[str]:
    return ["Number_Beds", "Number_Baths"]
