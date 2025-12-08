---
title: House Price Prediction
emoji: 🏠
colorFrom: indigo
colorTo: blue
sdk: docker
app_port: 8000
pinned: false
license: mit
short_description: FastAPI + scikit-learn house price predictor.
---

# House Price Prediction

An end-to-end ML app that predicts Canadian **house prices** from **Province, City, Beds, Baths**.

🔗 Live Demo: https://nb1907-house-price-prediction.hf.space/
Try to predict the price of the house with accuracy metrix by providing the value of province and city along with the number of beds and baths.

**Stack**
- **Training**: scikit-learn + `GridSearchCV` + **GroupKFold(by City)**
- **Uncertainty & Accuracy** *(optional)*: Conformal **90% prediction range** and **city-level expected accuracy %** (from OOF MAPE)
- **API**: FastAPI — `GET /catalog`, `POST /predict` (also serves the frontend)
- **Frontend**: Static HTML + Tailwind (CDN) + vanilla JS — auto-populates Province → City from `/catalog` and shows results from `/predict`

---

## Repo Layout

```
House-Price-Prediction/
├─ api/
│  └─ app/
│     ├─ main.py            # FastAPI app (also serves frontend)
│     ├─ loader.py          # Loads model, catalog, accuracy, uncertainty
│     └─ inference.py       # Single-request prediction logic
├─ artifacts/
│  └─ model_registry/
│     ├─ latest.json        # {"version": "<timestamp>"}
│     └─ <YYYY-MM-DD_HHMM>/
│        ├─ model.pkl
│        ├─ catalog.json
│        ├─ accuracy.json   # city-level expected accuracy (optional)
│        └─ uncertainty.json# conformal interval (optional)
├─ data/
│  └─ raw/
│     └─ HouseListings-Top45Cities-10292023-kaggle.csv
├─ frontend/
│  ├─ index.html
│  ├─ main.css
│  └─ main.js
├─ src/
│  └─ hpp/
│     ├─ ingest.py          # robust CSV loader (handles encodings)
│     ├─ clean.py           # basic cleaning & filtering
│     ├─ features.py        # column selection (cats & nums)
│     ├─ catalog.py         # builds provinces, cities_by_province, ranges
│     ├─ model_search.py    # preprocessor + model grids + GridSearch
│     ├─ metrics.py         # OOF city accuracy (100 - MAPE)   (optional)
│     ├─ uncertainty.py     # conformal absolute residual q     (optional)
│     └─ train.py           # training entrypoint
├─ requirements.txt
└─ README.md
```

---

## Dataset

Place the CSV here:

```
data/raw/HouseListings-Top45Cities-10292023-kaggle.csv
```

**Minimum required columns** (case/spacing normalized):
- `Province` (string)
- `City` (string)
- `Price` (numeric)
- `Number_Beds` (int)
- `Number_Baths` (int)

> The loader coerces numerics and drops rows with missing core fields.  
> Extra columns are ignored unless wired into `features.py`.

---

## Quickstart

### Prerequisites
- Python **3.10+** (3.11 recommended)
- Windows, macOS, or Linux

### Create env & install dependencies

**Windows (PowerShell)**
```powershell
cd "D:\Algoma U\SEPT\Machine Learning\Project\House-Price-Prediction"
py -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
```

**macOS / Linux**
```bash
cd /path/to/House-Price-Prediction
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

---

## Training (3 Modes)

Choose the mode that fits your speed vs. quality needs:

- **FULL (default)** — full grid search with GroupKFold(5) on all rows (**best quality**).
- **FAST** — samples the data + lighter model grid (**quick iteration**).
- **QUICK_REFIT** — skips grid search; refits a strong baseline directly (**fastest**).

> **PowerShell tip:** set env vars with `$env:` (not `set`).  
> In CMD you’d use `set VAR=1`, but that won’t propagate in PowerShell.

### FULL (best quality)
```powershell
# PowerShell
Remove-Item Env:HPP_FAST -ErrorAction SilentlyContinue
Remove-Item Env:HPP_QUICKREFIT -ErrorAction SilentlyContinue
python -m src.hpp.train
```

### FAST (smaller sample + lighter grids)
```powershell
$env:HPP_FAST = "1"
python -m src.hpp.train
Remove-Item Env:HPP_FAST
```

### QUICK_REFIT (no grid; fastest)
```powershell
$env:HPP_QUICKREFIT = "1"
python -m src.hpp.train
Remove-Item Env:HPP_QUICKREFIT
```

**Training outputs**
- `artifacts/model_registry/<timestamp>/model.pkl`
- `artifacts/model_registry/<timestamp>/catalog.json`
- *(optional)* `accuracy.json` — city-level **expected accuracy %**
- *(optional)* `uncertainty.json` — **likely range** (e.g., 90% coverage)
- `artifacts/model_registry/latest.json` — points to the newest version

---

## Run the API (and Frontend)

```powershell
uvicorn api.app.main:app --reload
```

Open: **http://127.0.0.1:8000/**

- The API serves:
  - `frontend/index.html`
  - `frontend/main.css`
  - `frontend/main.js`

The page calls:
- `GET /catalog` → provinces, `cities_by_province`, and allowed ranges
- `POST /predict` → returns `price_pred`, `model_version`, and, if available:
  - `expected_accuracy_pct` (city expected accuracy, %)
  - `interval` `{ low, high, coverage }` (likely range, e.g., 90%)

---

## API Reference

### `GET /catalog`
Returns metadata used by the UI.

**Example**
```json
{
  "provinces": ["Ontario", "Alberta"],
  "cities_by_province": {
    "Ontario": ["Toronto", "Ottawa", "Sault Ste. Marie"],
    "Alberta": ["Calgary", "Edmonton"]
  },
  "ranges": {
    "Number_Beds":  { "min": 1, "max": 8 },
    "Number_Baths": { "min": 1, "max": 8 }
  },
  "model_version": "2025-10-26_0940",
  "data_timestamp": "2025-10-26"
}
```

### `POST /predict`

**Request**
```json
{ "province": "Ontario", "city": "Sault Ste. Marie", "beds": 3, "baths": 1 }
```

**Response**
```json
{
  "price_pred": 253711.0,
  "model_version": "2025-10-26_0940",
  "expected_accuracy_pct": 87,             // present if accuracy.json available
  "interval": {                             // present if uncertainty.json available
    "low": 220000.0,
    "high": 288000.0,
    "coverage": 0.90
  }
}
```

> If the `(province, city)` pair isn’t supported by the current model’s catalog, the API returns `400` with a clear message.

---

## Frontend

- Built with **Tailwind CDN** → **no build step** required.
- Two-panel UI:
  - **Left:** inputs (Province/City, Beds, Baths)
  - **Right:** Predicted price, **Expected accuracy %** (city), optional **Likely range (90%)**, and selection pills
- Calls the API on the **same origin** (FastAPI serves the static files).

---

## How Accuracy % and Likely Range Work

- **Expected accuracy %**  
  Computed during training as: **100 − MAPE(OOF)** per **City** using **GroupKFold(by City)**.  
  At inference, the API looks up the selected city’s accuracy; if missing, it falls back to a **global** accuracy.  
  Display is clamped to **[40, 98]** to avoid absurd values for very sparse cities.

- **Likely range (e.g., 90%)** *(optional)*  
  We compute a conformal quantile **q** on out-of-fold residuals and display **[ŷ − q, ŷ + q]** with its coverage.  
  Interpretation: *for many similar cases, the true price falls inside this band about 90% of the time (marginally).*

---

## Retraining & Updating

Each retrain:
1. Saves a new timestamped artifact folder.
2. Updates `artifacts/model_registry/latest.json`.
3. **Restart** the API so it reloads the new version.

The frontend always reflects whatever the API currently serves.

---

## Troubleshooting

- **CSV decode error (`UnicodeDecodeError`)**  
  `ingest.py` tries encodings `['utf-8', 'utf-8-sig', 'cp1252', 'latin1']` and falls back to the Python engine.  
  Verify your CSV path/name and required columns.

- **404 at “/”**  
  Ensure `api/app/main.py` has the root route and `frontend/index.html` exists.

- **Training looks “stuck”**  
  It’s usually busy fitting tree models across folds. Use **FAST** or **QUICK_REFIT** while iterating:
  ```powershell
  $env:HPP_FAST = "1"; python -m src.hpp.train
  # or
  $env:HPP_QUICKREFIT = "1"; python -m src.hpp.train
  ```

- **PowerShell env vars don’t “work”**  
  Use `$env:VAR = "value"`. The `set VAR=1` syntax is for **CMD** and won’t consistently reach Python in PowerShell.

- **“City not supported”** on `/predict`  
  That (Province, City) pair isn’t in the current `catalog.json`.  
  Retrain with a dataset containing that city or select one from the dropdown (it only lists supported cities).

---

## Handy One-Liners (Windows PowerShell)

- **FAST train + run**
```powershell
$env:HPP_FAST = "1"; python -m src.hpp.train; Remove-Item Env:HPP_FAST; uvicorn api.app.main:app --reload
```

- **QUICK_REFIT train + run**
```powershell
$env:HPP_QUICKREFIT = "1"; python -m src.hpp.train; Remove-Item Env:HPP_QUICKREFIT; uvicorn api.app.main:app --reload
```

---
