import sqlite3, os, webbrowser, json
from contextlib import closing
from flask import Flask, request, jsonify, send_file
from werkzeug.serving import make_server
from data import ROOT, connect, init, date, DAY, summary, readfile, ingest, CAT
from forecast import forecast, plan
from fallstudie.analyse import analyse
from reports import export

app = Flask(__name__)
app.config.update(
    MAX_CONTENT_LENGTH=25 * 1024 * 1024, TRUSTED_HOSTS=["127.0.0.1", "localhost"]
)


@app.before_request
def local():
    if request.method == "POST" and request.headers.get("X-Regal") != "local":
        return "Lokal starten", 403


@app.get("/regal-health")
def health():
    return "RegalCheck-2"


@app.get("/")
def home():
    return app.send_static_file("index.html")


@app.get("/fallstudie")
def pdf():
    return send_file(ROOT / "fallstudie" / "Regalcheck.pdf")


@app.get("/template")
def template():
    return send_file(ROOT / "Beispiel.csv", as_attachment=True)


@app.post("/api/<action>")
def api(action):
    with closing(connect()) as db, db:
        try:
            if action == "import":
                try:
                    rows = readfile(request.files["file"])
                except Exception as e:
                    raise ValueError(
                        str(e) if isinstance(e, ValueError) else "Dateiformat prüfen"
                    ) from e
                source = request.form["source"].strip()
                ingest(db, source, rows)
                return jsonify(count=len(rows), source=source)
            q = request.get_json()
            if action == "save":
                db.execute(
                    "INSERT INTO scenarios(title,payload) VALUES(?,?)",
                    (q["title"][:80], json.dumps(q["data"])),
                )
                return jsonify(ok=True)
            if action == "saved":
                return jsonify(
                    [
                        dict(id=r[0], title=r[1], data=json.loads(r[2]))
                        for r in db.execute("SELECT * FROM scenarios ORDER BY id DESC")
                    ]
                )
            if action == "case":
                return jsonify(analyse())
            if action == "export":
                return export(q)
            if action == "catalog":
                return jsonify(
                    sources=[
                        r[0] for r in db.execute("SELECT DISTINCT source FROM daily")
                    ],
                    pairs=[
                        dict(x)
                        for x in db.execute(
                            "SELECT shop,item,min(day) first,max(day) last,count(*) n FROM daily WHERE source=? GROUP BY shop,item",
                            (q["source"],),
                        )
                    ],
                    logs=[
                        dict(x)
                        for x in db.execute(
                            "SELECT * FROM imports ORDER BY id DESC LIMIT 10"
                        )
                    ],
                    stores=CAT["stores"],
                )
            source, s, p = q["source"], q["shop"], q["item"]
            a, b = q["start"], q["end"]
            if date.fromisoformat(a) > date.fromisoformat(b):
                raise ValueError("Zeitraum prüfen")
            args = (source, s, p)
            if action == "overview":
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
            f = forecast(rows, start, q.get("model"), calendar)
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
        except (ValueError, TypeError, KeyError, OverflowError, sqlite3.Error) as e:
            db.rollback()
            return jsonify(error=str(e)), 400


if __name__ == "__main__":
    print("RegalCheck startet …", flush=True)
    import urllib.request

    port = int(os.getenv("REGAL_PORT", "5087"))
    if not os.getenv("REGAL_TEST"):
        try:
            with urllib.request.urlopen(
                f"http://127.0.0.1:{port}/regal-health", timeout=1
            ) as response:
                if response.read(32) == b"RegalCheck-2":
                    webbrowser.open(f"http://127.0.0.1:{port}")
                    raise SystemExit(0)
        except OSError:
            pass
    init()
    server = make_server("127.0.0.1", port, app, threaded=True)
    url = f"http://127.0.0.1:{server.server_port}"
    print(url, flush=True)
    if not os.getenv("REGAL_TEST"):
        webbrowser.open(url)
    server.serve_forever()
