from __future__ import annotations
import os
import numpy as np
from sklearn.model_selection import GridSearchCV, GroupKFold
from sklearn.compose import ColumnTransformer, TransformedTargetRegressor
from sklearn.preprocessing import OneHotEncoder
from sklearn.pipeline import Pipeline
from sklearn.linear_model import Ridge, Lasso, ElasticNet, LinearRegression
from sklearn.ensemble import RandomForestRegressor, GradientBoostingRegressor, HistGradientBoostingRegressor

def _make_ohe():
    try:
        return OneHotEncoder(handle_unknown="ignore", sparse_output=False)
    except TypeError:
        return OneHotEncoder(handle_unknown="ignore", sparse=False)

def make_preprocessor(cat_cols, num_cols):
    return ColumnTransformer(
        transformers=[
            ("cat", _make_ohe(), cat_cols),
            ("num", "passthrough", num_cols),
        ]
    )

def _models_and_grids():
    out = []
    out.append((LinearRegression(), {}))
    out.append((Ridge(), {"regressor__alpha": [0.1, 1.0, 10.0]}))
    out.append((Lasso(max_iter=10000), {"regressor__alpha": [0.001, 0.01, 0.1, 1.0]}))
    out.append((ElasticNet(max_iter=10000), {
        "regressor__alpha": [0.001, 0.01, 0.1, 1.0],
        "regressor__l1_ratio": [0.2, 0.5, 0.8]
    }))
    out.append((RandomForestRegressor(random_state=42, n_estimators=300), {
        "regressor__max_depth": [None, 12, 24]
    }))
    out.append((GradientBoostingRegressor(random_state=42), {
        "regressor__n_estimators": [300, 600],
        "regressor__learning_rate": [0.05, 0.1],
        "regressor__max_depth": [2, 3]
    }))
    out.append((HistGradientBoostingRegressor(random_state=42), {
        "regressor__learning_rate": [0.05, 0.1],
        "regressor__max_depth": [None, 12, 24]
    }))
    return out

def _prefix_grid(prefix: str, grid: dict) -> dict:
    return {f"{prefix}{k}": v for k, v in grid.items()}

def search_best(X, y, groups, preprocessor, *, n_jobs=None, verbose=2, error_score="raise"):
    """
    Pipeline: prep -> TransformedTargetRegressor(regressor=...)
    Logs progress for each model, avoids CPU oversubscription on Windows.
    """
    best_estimator = None
    best_score = float("inf")
    gkf = GroupKFold(n_splits=5)

    # safer default parallelism
    if n_jobs is None:
        cores = os.cpu_count() or 4
        n_jobs = max(1, min(4, cores // 2))  # keep it modest to avoid freeze

    for base_model, grid in _models_and_grids():
        name = base_model.__class__.__name__
        n_cfg = 1 if not grid else int(np.prod([len(v) for v in grid.values()]))
        print(f"[grid] {name}: {n_cfg} configs, n_jobs={n_jobs}", flush=True)

        pipe = Pipeline(steps=[
            ("prep", preprocessor),
            ("model", TransformedTargetRegressor(
                regressor=base_model,
                func=np.log1p,
                inverse_func=np.expm1
            ))
        ])
        full_grid = _prefix_grid("model__", grid) if grid else [{}]

        gs = GridSearchCV(
            estimator=pipe,
            param_grid=full_grid,
            scoring="neg_root_mean_squared_error",
            cv=gkf.split(X, y, groups=groups),
            n_jobs=n_jobs,
            verbose=verbose,            # << show per-fit progress
            error_score=error_score,    # << raise if a fit silently crashes
        )
        gs.fit(X, y)
        score = -gs.best_score_
        print(f"[grid] {name} best RMSE: {score:,.0f}", flush=True)

        if score < best_score:
            best_score = score
            best_estimator = gs.best_estimator_

    return best_estimator, best_score
