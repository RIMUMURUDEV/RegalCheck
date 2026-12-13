"""Erzeuge die Tabellen für die Referenzwoche ohne Zugriff auf regal.sqlite."""

from itertools import islice
from data import demo, DEMO_END
from forecast import forecast
from planning import plan

FIELDS = "source shop item day opening delivery sold waste rest price cost life promo active".split()


def references():
    rows = list(islice(demo(DEMO_END), 3 * 730))
    return [[dict(zip(FIELDS, r)) for r in rows[i : i + 730]] for i in (0, 1460)]


def compare():
    milk, berries = references()
    result = forecast(milk, DEMO_END)
    fruit = forecast(berries, DEMO_END)
    print("Auswahltage", len(result["tests"]), "Kontrolle", result["control"])
    print("Planbedarf", sum(d["demand"] for d in result["days"]))
    for s in result["scores"]:
        print(s["name"], round(s["mae"], 3))
    for alpha, trees in [(0.01, 10), (0.25, 24), (1, 50), (10, 100)]:
        # Jedes Verfahren nutzt nur seinen eigenen Parameter.
        scores = {
            s["name"]: round(s["mae"], 3)
            for s in forecast(milk, DEMO_END, alpha=alpha, trees=trees)["scores"]
        }
        print(alpha, scores["Ridge"], trees, scores["Random Forest"])

    def show(label, f=result, last=milk[-1], params=None, **kwargs):
        p = plan(f, last, params or {}, **kwargs)
        print(
            label,
            *(p[k] for k in ["delivery", "sold", "waste", "missing", "margin"]),
            [r["delivery"] for r in p["days"]],
        )

    for width in [10, 50, 100, 200]:
        show(f"Breite {width}", beam_width=width)
    for weight in [0, 0.08, 0.2]:
        show(f"Gewicht {weight}", shortage_weight=weight)
    for z in [0, 1, 1.65, 2.33]:
        show(f"z {z}", params={"z": z})
    for elasticity in [-0.8, -1.4, -2]:
        show(
            f"Elastizität {elasticity}",
            dict(result, elastic=elasticity),
            params={"change": -10},
        )
    for gap in [1, 3]:
        for life in [2, 3]:
            show(
                f"Erdbeeren Abstand {gap} Haltbarkeit {life}",
                fruit,
                dict(berries[-1], life=life),
                {"gap": gap, "stock": 0},
            )


if __name__ == "__main__":
    compare()
