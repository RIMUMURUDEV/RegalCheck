from contextlib import closing
import csv, io, json, math, random, sqlite3, zipfile
from datetime import date, datetime, timedelta
from pathlib import Path
from openpyxl import load_workbook
from dateutil.easter import easter

ROOT = Path(__file__).parent
DB = ROOT / "regal.sqlite"
CAT = json.loads((ROOT / "catalog.json").read_text("utf8"))
DAY = timedelta(days=1)
FIELDS = "Filiale Artikel Datum Anfang Lieferung Absatz Abschrift Ende Preis Einkauf Haltbarkeit Aktion Offen".split()


def connect():
    db = sqlite3.connect(DB, timeout=30)
    db.row_factory = sqlite3.Row
    return db


def opened(d):
    return (
        d.weekday() != 6
        and (d.month, d.day)
        not in {(1, 1), (1, 6), (5, 1), (10, 3), (11, 1), (12, 25), (12, 26)}
        and (d - easter(d.year)).days not in {-2, 1, 39, 50, 60}
    )


DEMO_END = date(2026, 12, 18)  # Exklusive Grenze der Referenzreihe


def demo(end=DEMO_END):
    rng = random.Random(127)
    start = end - 730 * DAY
    dates = [start + i * DAY for i in range(730)]
    calendar = [int(opened(d)) for d in dates]
    for s, shop in enumerate(CAT["stores"]):
        for j, (name, unit, price, cost, base, life) in enumerate(CAT["products"]):
            batches = []
            for i, d in enumerate(dates):
                begin = sum(q for t, q in batches)
                mean = (
                    base
                    * (1 + 0.2 * math.sin(4 * s + j))
                    * (
                        1
                        + (0.5 if j == 2 else 0.12)
                        * math.sin((d.timetuple().tm_yday - 60) * math.tau / 365)
                    )
                    * (1 + 0.08 * i / 730)
                    * [1.02, 0.92, 0.89, 0.98, 1.18, 1.37, 0][d.weekday()]
                    * calendar[i]
                )
                promo = int(mean > 0 and rng.random() < 0.1)
                price_now = round(
                    price * (rng.choice([0.8, 0.85, 0.9]) if promo else 1), 2
                )
                demand = round(
                    mean
                    * rng.uniform(0.8, 1.2)
                    * (price_now / price) ** (-0.75 - j % 6 * 0.2)
                )
                delivery = max(
                    0, round(mean * (0.7 if rng.random() < 0.08 else 1.28)) - begin
                )
                if delivery:
                    batches.append([i + life, delivery])
                sold = min(begin + delivery, demand)
                left = sold
                for b in batches:
                    take = min(left, b[1])
                    left -= take
                    b[1] -= take
                waste = sum(q for t, q in batches if t <= i + 1)
                batches = [b for b in batches if b[1] and b[0] > i + 1]
                yield (
                    "Demo",
                    shop,
                    name,
                    d.isoformat(),
                    begin,
                    delivery,
                    sold,
                    waste,
                    begin + delivery - sold - waste,
                    price_now,
                    cost,
                    life,
                    promo,
                    calendar[i],
                )


def init():
    with closing(connect()) as db, db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS daily(source TEXT,shop TEXT,item TEXT,day TEXT,opening INT,delivery INT,sold INT,waste INT,rest INT,price REAL,cost REAL,life INT,promo INT,active INT,PRIMARY KEY(source,shop,item,day)) WITHOUT ROWID;
        CREATE INDEX IF NOT EXISTS products ON daily(source,item,day);
        CREATE TABLE IF NOT EXISTS scenarios(id INTEGER PRIMARY KEY, title TEXT, payload TEXT);
        CREATE TABLE IF NOT EXISTS imports(id INTEGER PRIMARY KEY, source TEXT, count INT, created TEXT DEFAULT CURRENT_TIMESTAMP);
        """)
        if not db.execute("SELECT 1 FROM daily WHERE source='Demo' LIMIT 1").fetchone():
            db.executemany(
                "INSERT INTO daily VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)", demo()
            )


def readfile(file):
    raw = file.read()
    if file.filename.lower().endswith(".xlsx"):
        if (
            sum(x.file_size for x in zipfile.ZipFile(io.BytesIO(raw)).infolist())
            > 100_000_000
        ):
            raise ValueError("Excel-Datei zu groß")
        sheet = load_workbook(io.BytesIO(raw), read_only=True).active
        rows = iter(sheet.values)
    else:
        try:
            txt = raw.decode("utf-8-sig")
        except UnicodeDecodeError:
            txt = raw.decode("cp1252")
        first = txt.splitlines()[0] if txt else ""
        rows = csv.reader(io.StringIO(txt), delimiter=max(";,\t", key=first.count))
    head = [str(x).strip() for x in next(rows, [])]
    if sorted(head) != sorted(FIELDS):
        raise ValueError("Spalten gemäß Vorlage erforderlich")
    indices = [head.index(k) for k in FIELDS]
    result = []
    for i, row in enumerate(rows, 2):
        if not any(row):
            continue
        try:
            if len(row) != len(head) or i > 300001:
                raise ValueError()
            s, p, d, *v = [row[k] for k in indices]
            if any(
                not isinstance(x, str)
                or not x.strip()
                or len(x) > 80
                or x.strip()[0] in "=+-@"
                for x in (s, p)
            ):
                raise ValueError()
            if isinstance(d, datetime):
                d = d.date()
            if isinstance(d, str):
                d = datetime.strptime(
                    d.strip(), "%d.%m.%Y" if "." in d else "%Y-%m-%d"
                ).date()
            if not isinstance(d, date) or not 1900 <= d.year <= 2199:
                raise ValueError()
            a, l, b, w, r, price, cost, h, promo, op = [
                float(str(x).replace(",", ".")) for x in v
            ]
            if not all(
                x.is_integer() and 0 <= x <= 10000000
                for x in (a, l, b, w, r, h, promo, op)
            ) or not (
                0 < price <= 1e6
                and 0 <= cost <= 1e6
                and round(price, 2) == price
                and round(cost, 2) == cost
                and 1 <= h <= 3650
                and promo <= 1
                and op <= 1
            ):
                raise ValueError()
            if a + l != b + w + r or (not op and b):
                raise ValueError()
            result.append(
                (
                    s.strip(),
                    p.strip(),
                    d.isoformat(),
                    a,
                    l,
                    b,
                    w,
                    r,
                    price,
                    cost,
                    h,
                    promo,
                    op,
                )
            )
        except (ValueError, TypeError):
            raise ValueError(
                f"Zeile {i} prüfen (Datum, Mengen, Preis, Öffnung oder Bilanz)"
            )
    if not result:
        raise ValueError("Keine Daten")
    return sorted(result)


def ingest(db, source, rows):
    source = source.strip()
    if (
        not source
        or source.lower() == "demo"
        or len(source) > 60
        or source[0] in "=+-@"
    ):
        raise ValueError("Eigenen Datensatz benennen")
    db.execute("BEGIN IMMEDIATE")
    previous = {}
    for s, p, d, a, l, b, w, r, *_ in rows:
        key = (s, p)
        if key not in previous:
            previous[key] = db.execute(
                "SELECT day,rest FROM daily WHERE source=? AND shop=? AND item=? ORDER BY day DESC LIMIT 1",
                (source, s, p),
            ).fetchone()
        last = previous[key]
        if last and (
            (date.fromisoformat(last[0]) + DAY).isoformat() != d or last[1] != a
        ):
            raise ValueError(
                f"{s} / {p} / {d} – Duplikat, Lücke oder Bestandssprung. Erwartet nach {last[0]} mit {last[1]} Stück."
            )
        previous[key] = (d, r)
    db.executemany(
        "INSERT INTO daily VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        ((source, *r) for r in rows),
    )
    db.execute("INSERT INTO imports(source,count) VALUES(?,?)", (source, len(rows)))


def summary(db, source, shop, item, start, end, by):
    key, other, value = (
        ("item", "shop", shop) if by == "item" else ("shop", "item", item)
    )
    groups = {}
    for x in db.execute(
        f"""SELECT {key} name, SUM(sold) sold,SUM(sold*price) revenue,SUM(waste) waste,
        SUM((price-cost)*sold-cost*waste) margin, SUM(active) days,
        SUM(active AND rest+waste=0) outs, AVG((opening+delivery+rest)*0.5) inventory,
        AVG(CASE WHEN active THEN sold END) mean, AVG(CASE WHEN active THEN sold*sold END) square
        FROM daily WHERE source=? AND {other}=? AND day BETWEEN ? AND ? GROUP BY {key} ORDER BY revenue DESC""",
        (source, value, start, end),
    ):
        groups[x["name"]] = dict(x)
    total = sum(x["revenue"] for x in groups.values())
    cumul = 0
    for x in groups.values():
        m = x["mean"] or 0
        cv = math.sqrt(max(0, (x["square"] or 0) - m * m)) / m if m else None
        abc = (
            "A"
            if total and cumul < 0.8 * total
            else "B"
            if cumul < 0.95 * total
            else "C"
        )
        xyz = "–" if cv is None else "X" if cv <= 0.25 else "Y" if cv <= 0.5 else "Z"
        x.update(
            cls=abc + xyz,
            cv=cv,
            turn=x["sold"] / x["inventory"] if x["inventory"] else None,
            availability=100 * (1 - x["outs"] / x["days"]) if x["days"] else None,
        )
        cumul += x["revenue"]
    return list(groups.values())
