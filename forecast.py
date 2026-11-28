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


def predict(train, dates):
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
            ("Ridge", Ridge(alpha=0.25)),
            (
                "Random Forest",
                RandomForestRegressor(
                    n_estimators=24, min_samples_leaf=3, random_state=42
                ),
            ),
        ]:
            result[name] = model.fit(X, vals).predict(target)
    return {k: [max(0, round(float(x))) for x in v] for k, v in result.items()}


def forecast(rows, start, choice="", calendar=None):
    rows = [
        dict(r, d=date.fromisoformat(r["day"]))
        for r in rows
        if r["day"] < start.isoformat()
    ]
    good = [r for r in rows if r["active"] and r["rest"] + r["waste"] > 0]
    clean = [r for r in good if not r["promo"]]
    if not clean:
        return None
    tests = []
    for i in range(8, 0, -1):
        cut = start - i * 7 * DAY
        past = [r for r in clean if r["d"] < cut]
        test = [r for r in clean if cut <= r["d"] < cut + 7 * DAY]
        if len(past) < 14 or not test:
            continue
        forecasts = predict(past, [r["d"] for r in test])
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
    future = predict(clean, dates)
    scores = []
    for k in future:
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
    best = scores[0]["name"] if scores else "Moving Average"
    selected = choice if choice in future else best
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
                if active and width != None
                else 0
                if not active
                else None,
                high=v + width
                if active and width != None
                else 0
                if not active
                else None,
            )
        )
    return dict(
        days=days,
        tests=tests,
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


def plan(f, last, params):
    def number(k, default, lo=0, hi=10000000):
        x = float(params.get(k, default))
        if not lo <= x <= hi:
            raise ValueError("Ungültiger Wert für " + k)
        return x

    def integer(*args):
        x = number(*args)
        if not x.is_integer():
            raise ValueError("Ganze Stück oder Tage erforderlich")
        return int(x)

    life = last["life"]
    stock = integer("stock", last["rest"])
    age = integer("remaining", math.ceil(life / 2), 1, life)
    lead = integer("lead", 0, 0, 6)
    gap = integer("gap", 1, 1, 7)
    pack = integer("pack", 6, 1)
    minimum = integer("minimum", 6)
    cap = integer("capacity", max(stock, 500), 1)
    if stock > cap:
        raise ValueError("Anfangsbestand über Kapazität")
    fee = round(number("fee", 4) * 100)
    budget = round(number("budget", 1500) * 100)
    unit = round(f["price"] * (100 + number("change", 0, -25, 25)))
    if not unit:
        raise ValueError("Preis unter einem Cent")
    cost = round(last["cost"] * 100)
    safety = math.ceil(number("z", 1.65, 0, 4) * f["std"] * math.sqrt(max(1, lead)))
    demand = [
        round(d["demand"] * (unit / 100 / f["price"]) ** f["elastic"])
        for d in f["days"]
    ]
    allowed = params.get("allowed", [True] * 7)
    manual = params.get("manual")
    if len(allowed) != 7 or manual is not None and len(manual) != 7:
        raise ValueError("Sieben Tage erforderlich")
    # Beam search over feasible arrivals, retaining multiple stock and cash states.
    states = [(0, 0, -10, [(age, stock)] if stock else [], [])]
    for i, need in enumerate(demand):
        options = {}
        for profit, spent, prev, batches, history in states:
            opening = sum(q for t, q in batches)
            limit = cap - opening
            if cost:
                limit = min(limit, (budget - spent - fee) // cost)
            possible = (
                i >= lead and i - prev >= gap and allowed[i] and spent + fee <= budget
            )
            amounts = {0}
            if possible:
                for j in range(i, min(7, i + life)):
                    target = sum(demand[i : j + 1]) - opening
                    for n in (target, target + safety, minimum, limit):
                        amounts.update([n // pack * pack, math.ceil(n / pack) * pack])
            if manual is not None:
                q = manual[i]
                if not isinstance(q, int) or q < 0 or (q and not possible):
                    raise ValueError("Liefertermin prüfen")
                amounts = {q}
            for q in sorted(amounts):
                if q and (q < minimum or q % pack or q > limit):
                    continue
                due = spent + (fee if q else 0) + cost * q
                if due > budget:
                    continue
                remain = []
                missing = need
                waste = 0
                for expiry, count in batches + ([(i + life, q)] if q else []):
                    used = min(count, missing)
                    missing -= used
                    count -= used
                    if expiry <= i + 1:
                        waste += count
                    elif count:
                        remain.append((expiry, count))
                sold = need - missing
                rest = opening + q - sold - waste
                margin = sold * (unit - cost) - waste * cost - (fee if q else 0)
                row = dict(
                    day=f["days"][i]["day"],
                    opening=opening,
                    delivery=q,
                    demand=need,
                    sold=sold,
                    missing=missing,
                    waste=waste,
                    rest=rest,
                    margin=margin / 100,
                )
                arrival = i if q else prev
                key = (tuple(remain), arrival, due)
                if key not in options or options[key][0] < profit + margin:
                    options[key] = (
                        profit + margin,
                        due,
                        arrival,
                        remain,
                        history + [row],
                    )
        if not options:
            raise ValueError(
                "Lieferplan verletzt Budget, Mindestmenge, Packgröße oder Kapazität"
            )

        def rank(state):
            gain, paid, _, _, hist = state
            penalty = sum(
                min(safety, max(0, safety - r["rest"])) for r in hist if r["demand"]
            )
            return gain - penalty * max(1, unit - cost) * 0.08, -paid

        states = sorted(options.values(), key=rank, reverse=True)[:100]
    profit, spent, _, _, days = states[0]
    return dict(
        days=days,
        margin=profit / 100,
        spent=spent / 100,
        unit=unit / 100,
        safety=safety,
        reorder=sum(demand[:lead]) + safety,
        revenue=sum(x["sold"] for x in days) * unit / 100,
        **{
            k: sum(r[k] for r in days) for k in ["missing", "waste", "sold", "delivery"]
        },
    )

