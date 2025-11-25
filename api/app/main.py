from __future__ import annotations
from pathlib import Path
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from .loader import load_artifacts
from .inference import predict_price

app = FastAPI(title="House Price Prediction API", version="1.0.0")

# ---------- Frontend: serve index.html + assets on same origin ----------
ROOT = Path(__file__).resolve().parents[2]
FRONTEND_DIR = ROOT / "frontend"

@app.get("/", include_in_schema=False)
def serve_index():
    index_path = FRONTEND_DIR / "index.html"
    if not index_path.exists():
        raise HTTPException(status_code=404, detail="frontend/index.html not found")
    return FileResponse(index_path)

@app.get("/main.css", include_in_schema=False)
def serve_css():
    path = FRONTEND_DIR / "main.css"
    if not path.exists():
        raise HTTPException(status_code=404, detail="frontend/main.css not found")
    return FileResponse(path, media_type="text/css")

@app.get("/main.js", include_in_schema=False)
def serve_js():
    path = FRONTEND_DIR / "main.js"
    if not path.exists():
        raise HTTPException(status_code=404, detail="frontend/main.js not found")
    return FileResponse(path, media_type="application/javascript")

# ---------- API models ----------
class PredictIn(BaseModel):
    province: str = Field(..., max_length=32)
    city: str = Field(..., max_length=64)
    beds: int = Field(..., ge=1, le=20)
    baths: int = Field(..., ge=1, le=20)

# ---------- API endpoints ----------
@app.get("/catalog")
def get_catalog():
    artifacts = load_artifacts()
    return artifacts["catalog"]

@app.post("/predict")
def post_predict(body: PredictIn):
    artifacts = load_artifacts()
    catalog = artifacts["catalog"]

    # Province-city cross-check
    cities = catalog.get("cities_by_province", {}).get(body.province, [])
    if body.city not in cities:
        raise HTTPException(status_code=400, detail="City not supported by this model for the selected province.")

    # Range checks
    ranges = catalog.get("ranges", {})
    beds_r = ranges.get("Number_Beds", {})
    baths_r = ranges.get("Number_Baths", {})
    if beds_r and not (beds_r["min"] <= body.beds <= beds_r["max"]):
        raise HTTPException(status_code=400, detail=f"Beds must be between {beds_r['min']} and {beds_r['max']}.")
    if baths_r and not (baths_r["min"] <= body.baths <= baths_r["max"]):
        raise HTTPException(status_code=400, detail=f"Baths must be between {baths_r['min']} and {baths_r['max']}.")

    # Updated: pull optional interval + expected accuracy %
    price, version, low, high, coverage, acc_pct = predict_price(
        artifacts, body.province, body.city, body.beds, body.baths
    )

    resp = {"price_pred": price, "model_version": version}
    if (low is not None) and (high is not None):
        resp["interval"] = {"low": low, "high": high, "coverage": coverage}
    if acc_pct is not None:
        resp["expected_accuracy_pct"] = acc_pct

    return resp
