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


def pack_candidates(demands, opening, safety, pack, minimum, limit):
    """Prüfe volle Kartons knapp oberhalb und unterhalb jedes Bedarfs bis zum Verfall."""
    from itertools import accumulate

    targets = {minimum, limit}
    for total in accumulate(demands):
        targets.update((total - opening, total - opening + safety))
    amounts = {0}
    for target in targets:
        amounts.update((target // pack * pack, math.ceil(target / pack) * pack))
    return amounts


def plan(forecast, last, params, *, beam_width=100, shortage_weight=0.08):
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
    remaining_life = integer("remaining", math.ceil(life / 2), 1, life)
    lead = integer("lead", 0, 0, 6)
    gap = integer("gap", 1, 1, 7)
    pack = integer("pack", 6, 1)
    minimum = integer("minimum", 6)
    capacity = integer("capacity", max(stock, 500), 1)
    if stock > capacity:
        raise ValueError("Anfangsbestand über Kapazität")
    fee = round(number("fee", 4) * 100)
    budget = round(number("budget", 1500) * 100)
    unit = round(forecast["price"] * (100 + number("change", 0, -25, 25)))
    if not unit:
        raise ValueError("Preis unter einem Cent")
    cost = round(last["cost"] * 100)
    safety = math.ceil(
        number("z", 1.65, 0, 4) * forecast["std"] * math.sqrt(max(1, lead))
    )
    demand = [
        round(d["demand"] * (unit / 100 / forecast["price"]) ** forecast["elastic"])
        for d in forecast["days"]
    ]
    allowed = params.get("allowed", [True] * 7)
    manual = params.get("manual")
    if len(allowed) != 7 or manual is not None and len(manual) != 7:
        raise ValueError("Sieben Tage erforderlich")
    # Je Tag nur die besten Alternativen behalten, damit die Suche begrenzt bleibt.
    states = [State(0, 0, -10, [(remaining_life, stock)] if stock else [], [])]

    def rank(state):
        gain, paid, _, _, history = state
        penalty = sum(
            min(safety, max(0, safety - r["rest"])) for r in history if r["demand"]
        )
        return gain - penalty * max(1, unit - cost) * shortage_weight, -paid

    for day_index, need in enumerate(demand):
        options = {}
        for profit, spent, previous_delivery, batches, history in states:
            opening = sum(quantity for t, quantity in batches)
            limit = capacity - opening
            if cost:
                limit = min(limit, (budget - spent - fee) // cost)
            possible = (
                day_index >= lead
                and day_index - previous_delivery >= gap
                and allowed[day_index]
                and spent + fee <= budget
            )
            amounts = {0}
            if possible and manual is None:
                amounts = pack_candidates(
                    demand[day_index : day_index + life],
                    opening,
                    safety,
                    pack,
                    minimum,
                    limit,
                )
            if manual is not None:
                quantity = manual[day_index]
                if (
                    not isinstance(quantity, int)
                    or quantity < 0
                    or (quantity and not possible)
                ):
                    raise ValueError("Liefertermin prüfen")
                amounts = {quantity}
            for quantity in sorted(amounts):
                if quantity and (
                    quantity < minimum or quantity % pack or quantity > limit
                ):
                    continue
                due = spent + (fee if quantity else 0) + cost * quantity
                if due > budget:
                    continue
                arrivals = [(day_index + life, quantity)] if quantity else []
                remain, missing, waste = dispatch(batches + arrivals, day_index, need)
                sold = need - missing
                rest = opening + quantity - sold - waste
                margin = sold * (unit - cost) - waste * cost - (fee if quantity else 0)
                row = dict(
                    day=forecast["days"][day_index]["day"],
                    opening=opening,
                    delivery=quantity,
                    demand=need,
                    sold=sold,
                    missing=missing,
                    waste=waste,
                    rest=rest,
                    margin=margin / 100,
                )
                arrival = day_index if quantity else previous_delivery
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
