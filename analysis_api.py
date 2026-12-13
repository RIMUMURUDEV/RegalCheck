"""Zeitfenster für historische Kennzahlen und Bestellplanung."""

from flask import Blueprint, request, jsonify
from datetime import date
from database import connection
from data import DAY, summary
from forecast import forecast as estimate
from planning import plan

api = Blueprint("analysis", __name__, url_prefix="/api")


@api.post("/overview")
def overview():
    db = connection()
    q = request.get_json()
    source, s, p = q["source"], q["shop"], q["item"]
    a, b = q["start"], q["end"]
    if date.fromisoformat(a) > date.fromisoformat(b):
        raise ValueError("Zeitraum prüfen")
    args = (source, s, p)
    rows = [
        dict(x)
        for x in db.execute(
            "SELECT * FROM daily WHERE source=? AND shop=? AND item=? AND day BETWEEN ? AND ? ORDER BY day",
            (*args, a, b),
        )
    ]
    if not rows:
        raise ValueError("Keine Daten im Zeitraum")
    prev = db.execute(
        "SELECT SUM(sold),COUNT(*) FROM daily WHERE source=? AND shop=? AND item=? AND day BETWEEN ? AND ?",
        (
            *args,
            (
                date.fromisoformat(a)
                - (date.fromisoformat(b) - date.fromisoformat(a))
                - DAY
            ).isoformat(),
            (date.fromisoformat(a) - DAY).isoformat(),
        ),
    ).fetchone()
    length = (date.fromisoformat(b) - date.fromisoformat(a)).days + 1
    return jsonify(
        rows=rows,
        prev=prev[0] if prev[1] == length == len(rows) else None,
        items=summary(db, *args, a, b, "item"),
        stores=summary(db, *args, a, b, "shop"),
    )


@api.post("/forecast")
def forecast():
    db = connection()
    q = request.get_json()
    args = (q["source"], q["shop"], q["item"])
    start = date.fromisoformat(q["asof"])
    rows = [
        dict(x)
        for x in db.execute(
            "SELECT * FROM daily WHERE source=? AND shop=? AND item=? AND day<? ORDER BY day",
            (*args, q["asof"]),
        )
    ]
    if not rows:
        raise ValueError("Keine Historie vor Prognosestart")
    calendar = {
        r[0]: r[1]
        for r in db.execute(
            "SELECT day,active FROM daily WHERE source=? AND shop=? AND item=? AND day>=? AND day<?",
            (*args, q["asof"], (start + 7 * DAY).isoformat()),
        )
    }
    if "calendar" in q:
        calendar.update(q["calendar"])
    f = estimate(rows, start, q.get("model"), calendar)
    if not f:
        raise ValueError("Keine regulären Tage mit verfügbarem Bestand")
    last = dict(rows[-1])
    gap = (start - date.fromisoformat(last["day"])).days - 1
    if gap > 0:
        last["rest"] = 0
    base = plan(f, last, {})
    return jsonify(
        f=f,
        last=last,
        base=base,
        result=plan(f, last, q["params"]) if q.get("params") else base,
    )
