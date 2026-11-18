"""Reproduzierbare, frei erfundene Verkaufszahlen für ein einziges Produkt."""
import csv
from datetime import date, timedelta
from pathlib import Path

def erzeugen(path):
    with path.open("w",newline="",encoding="utf-8") as f:
        out = csv.writer(f)
        out.writerow(["markt","datum","stunde","anfang","verkauft","ende"])
        for m in "ABC":
            for w,total in enumerate([46,52,48,44,50,48]):
                d = date(2026,11,7) + timedelta(weeks=w)
                stock = 60
                sales = [(i+1)*total//12-i*total//12 for i in range(12)]
                if w == 5 and m == "A":
                    stock, sales = 24, [4,6,8,6]+[0]*8
                if w == 5 and m == "B":
                    sales = [2]*12
                for h,v in enumerate(sales,8):
                    out.writerow([m,d,h,stock,v,stock-v])
                    stock -= v

if __name__ == "__main__":
    erzeugen(Path(__file__).with_name("stunden.csv"))
