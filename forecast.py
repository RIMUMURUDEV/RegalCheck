import numpy as np
from sklearn.linear_model import Ridge
from sklearn.ensemble import RandomForestRegressor
import math, statistics
from datetime import date
from data import DAY, opened


def features(d):
    phase = d.toordinal() * math.tau / 365.25
    return [int(d.weekday() == j) for j in range(6)] + [
        math.sin(phase),
        math.cos(phase),
        d.toordinal() / 365.25,
    ]


def predict(train, dates, *, alpha=0.25, trees=24):
    vals = [r["sold"] for r in train]
    X = [features(r["d"]) for r in train]
    target = [features(d) for d in dates]
    mean = statistics.mean(vals[-28:])
    week = {r["d"].weekday(): r["sold"] for r in train}
    result = {
        "Moving Average": [mean] * len(dates),
        "Seasonal Naive": [week.get(d.weekday(), mean) for d in dates],
    }
    if len(train) >= 14:
        for name, model in [
            ("Ridge", Ridge(alpha=alpha)),
            (
                "Random Forest",
                RandomForestRegressor(
                    n_estimators=trees, min_samples_leaf=3, random_state=42
                ),
            ),
        ]:
            result[name] = model.fit(X, vals).predict(target)
    return {k: [max(0, round(float(x))) for x in v] for k, v in result.items()}


def score(tests, names):
    """Fehler der jeweiligen Wochenprognose auf tatsächlich vergleichbaren Tagen."""
    scores = []
    for k in names:
        if not tests:
            continue
        errors = np.array([r[k] - r["actual"] for r in tests], dtype=float)
        volume = sum(r["actual"] for r in tests)
        scores.append(
            dict(
                name=k,
                mae=float(abs(errors).mean()),
                rmse=float(np.sqrt((errors**2).mean())),
                bias=float(errors.mean()),
                wape=float(100 * abs(errors).sum() / volume) if volume else None,
                width=float(np.quantile(abs(errors), 0.9)),
                std=float(errors.std()),
            )
        )
    scores.sort(key=lambda x: x["mae"])
    return scores


def forecast(rows, start, choice="", calendar=None, *, alpha=0.25, trees=24):
    rows = [
        dict(r, d=date.fromisoformat(r["day"]))
        for r in rows
        if r["day"] < start.isoformat()
    ]
    good = [r for r in rows if r["active"] and r["rest"] + r["waste"] > 0]
    clean = [r for r in good if not r["promo"]]
    if not clean:
        return None
    # Acht Auswahlwochen. Die letzten zwei Wochen haben keinen Einfluss auf die Modellwahl.
    tests, holdout = [], []
    boundary = start - 14 * DAY
    for i in range(10, 2, -1):
        cut = start - i * 7 * DAY
        past = [r for r in clean if r["d"] < cut]
        test = [r for r in clean if cut <= r["d"] < cut + 7 * DAY]
        if len(past) < 14 or not test:
            continue
        forecasts = predict(past, [r["d"] for r in test], alpha=alpha, trees=trees)
        for j, r in enumerate(test):
            tests.append(
                dict(
                    day=r["day"],
                    actual=r["sold"],
                    fold=cut.isoformat(),
                    **{k: v[j] for k, v in forecasts.items()},
                )
            )
    dates = [start + i * DAY for i in range(7)]
    future = predict(clean, dates, alpha=alpha, trees=trees)
    scores = score(tests, future)
    best = scores[0]["name"] if scores else "Moving Average"
    selected = choice if choice in future else best
    # Für die Kontrollwochen wird nur der vorab festgelegte Gewinner ausgewertet.
    control_rows = [r for r in clean if r["d"] >= boundary]
    if scores and control_rows:
        frozen = predict(
            [r for r in clean if r["d"] < boundary],
            [r["d"] for r in control_rows],
            alpha=alpha,
            trees=trees,
        )
        holdout = [
            {"actual": row["sold"], best: value}
            for row, value in zip(control_rows, frozen[best])
        ]
    validation = score(holdout, [best])
    quality = next((x for x in scores if x["name"] == selected), {})
    elastic = -1.4
    estimated = False
    if (
        len(good) >= 50
        and len(good) - len(clean) >= 10
        and len(set(r["price"] for r in good)) >= 3
        and all(r["sold"] > 0 for r in good)
    ):
        coef = (
            Ridge(alpha=0.05)
            .fit(
                [features(r["d"]) + [math.log(r["price"])] for r in good],
                np.log([r["sold"] for r in good]),
            )
            .coef_[-1]
        )
        if -4 <= coef < -0.05:
            elastic = float(coef)
            estimated = True
    days = []
    for d, v in zip(dates, future[selected]):
        active = bool(calendar.get(d.isoformat(), opened(d))) if calendar else opened(d)
        width = math.ceil(quality["width"]) if quality else None
        days.append(
            dict(
                day=d.isoformat(),
                demand=v if active else 0,
                active=active,
                low=max(0, v - width)
                if active and width is not None
                else 0
                if not active
                else None,
                high=v + width
                if active and width is not None
                else 0
                if not active
                else None,
            )
        )
    return dict(
        days=days,
        tests=tests,
        control=dict(
            start=boundary.isoformat(),
            end=(start - DAY).isoformat(),
            n=len(holdout),
            metrics=validation[0] if validation else None,
        ),
        scores=scores,
        best=best,
        selected=selected,
        n=len(clean),
        folds=len({r["fold"] for r in tests}),
        elastic=elastic,
        estimated=estimated,
        std=quality.get("std", statistics.pstdev(r["sold"] for r in clean)),
        price=clean[-1]["price"],
    )
