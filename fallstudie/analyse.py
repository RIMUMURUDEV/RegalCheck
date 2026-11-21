"""Regalcheck · Python 3.10+ · keine externen Pakete."""
import csv
import sqlite3
from collections import defaultdict
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent
TAG = "2026-12-12"

def lesen(path):
    tage = defaultdict(dict)
    with path.open(encoding="utf-8") as file:
        for i, row in enumerate(csv.DictReader(file), 2):
            markt, datum = row["markt"], row["datum"]
            h, a, v, e = (int(row[k]) for k in ("stunde","anfang","verkauft","ende"))
            tag = tage[markt, datum]
            if not markt or date.fromisoformat(datum).weekday() != 5:
                raise ValueError(f"Markt oder Wochentag ungültig, Zeile {i}")
            if h in tag or min(a,v,e) < 0 or a-v != e:
                raise ValueError(f"Duplikat oder Bilanzfehler, Zeile {i}")
            tag[h] = (a,v,e)
    for key, tag in tage.items():
        if set(tag) != set(range(8,20)):
            raise ValueError(f"Stunden fehlen oder außerhalb 08–20 Uhr: {key}")
        for h in range(9,20):
            if tag[h][0] != tag[h-1][2]:
                raise ValueError(f"Bestandssprung: {key}, {h} Uhr")
    return tage

def analyse(path=ROOT/"stunden.csv", tag=TAG):
    tage = lesen(path)
    if not tage or any((m,tag) not in tage for m,_ in tage):
        raise ValueError("Stichtag fehlt für mindestens einen Markt")
    db = sqlite3.connect(":memory:")
    db.row_factory = sqlite3.Row
    try:
        db.execute("CREATE TABLE stunden(markt TEXT, datum TEXT, stunde INT, anfang INT, verkauft INT, ende INT)")
        db.executemany("INSERT INTO stunden VALUES(?,?,?,?,?,?)",
                       ((m,d,h,*werte) for (m,d),t in tage.items() for h,werte in t.items()))
        sql = (ROOT/"analyse.sql").read_text(encoding="utf-8")
        return [dict(r) for r in db.execute(sql, {"stichtag":tag})]
    finally:
        db.close()

if __name__ == "__main__":
    result = analyse()
    with (ROOT/"ergebnis.csv").open("w",encoding="utf-8",newline="") as out:
        writer = csv.DictWriter(out, list(result[0]))
        writer.writeheader()
        writer.writerows(result)
    for r in result:
        print(r["markt"], r["absatz"], r["prozent"], r["hinweis"])
