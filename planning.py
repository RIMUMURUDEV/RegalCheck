"""Sieben Tage FIFO-Simulation. Geldbeträge intern in Cent, Mengen in Stück."""

import math
from typing import NamedTuple


class State(NamedTuple):
    profit: int
    spent: int
    last_arrival: int
    batches: list
    days: list


def dispatch(batches, day, demand):
    """Erst verkaufen, dann die am Abend ablaufende Restware abschreiben."""
    remaining = []
    missing = demand
    waste = 0
    for expiry, count in batches:
        used = min(count, missing)
        missing -= used
        count -= used
        if expiry <= day + 1:
            waste += count
        elif count:
            remaining.append((expiry, count))
    return remaining, missing, waste


def plan(f, last, params, *, beam_width=100, shortage_weight=0.08):
    """Bewerte zulässige Packmengen. Der Sicherheitsabschlag beeinflusst nur die Rangfolge."""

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
    # Je Tag nur die besten Alternativen behalten, damit die Suche begrenzt bleibt.
    states = [State(0, 0, -10, [(age, stock)] if stock else [], [])]

    def rank(state):
        gain, paid, _, _, hist = state
        penalty = sum(
            min(safety, max(0, safety - r["rest"])) for r in hist if r["demand"]
        )
        return gain - penalty * max(1, unit - cost) * shortage_weight, -paid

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
                arrivals = [(i + life, q)] if q else []
                remain, missing, waste = dispatch(batches + arrivals, i, need)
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
                candidate = State(
                    profit + margin,
                    due,
                    arrival,
                    remain,
                    history + [row],
                )
                if key not in options or rank(candidate) > rank(options[key]):
                    options[key] = candidate
        if not options:
            raise ValueError(
                "Lieferplan verletzt Budget, Mindestmenge, Packgröße oder Kapazität"
            )

        states = sorted(options.values(), key=rank, reverse=True)[:beam_width]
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
