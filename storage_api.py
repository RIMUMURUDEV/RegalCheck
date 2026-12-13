"""Lokaler Katalog, Importtransaktionen und gespeicherte Pläne."""

import json
from flask import Blueprint, jsonify, request
from data import CAT, readfile, ingest
from database import connection

api = Blueprint("storage", __name__, url_prefix="/api")


@api.post("/import")
def import_file():
    db = connection()
    try:
        rows = readfile(request.files["file"])
    except Exception as e:
        raise ValueError(
            str(e) if isinstance(e, ValueError) else "Dateiformat prüfen"
        ) from e
    source = request.form["source"].strip()
    ingest(db, source, rows)
    return jsonify(count=len(rows), source=source)


@api.post("/save")
def save():
    db = connection()
    q = request.get_json()
    db.execute(
        "INSERT INTO scenarios(title,payload) VALUES(?,?)",
        (q["title"][:80], json.dumps(q["data"])),
    )
    return jsonify(ok=True)


@api.post("/saved")
def saved():
    db = connection()
    return jsonify(
        [
            dict(id=r[0], title=r[1], data=json.loads(r[2]))
            for r in db.execute("SELECT * FROM scenarios ORDER BY id DESC")
        ]
    )


@api.post("/catalog")
def catalog():
    db = connection()
    q = request.get_json()
    return jsonify(
        sources=[r[0] for r in db.execute("SELECT DISTINCT source FROM daily")],
        pairs=[
            dict(x)
            for x in db.execute(
                "SELECT shop,item,min(day) first,max(day) last,count(*) n FROM daily WHERE source=? GROUP BY shop,item",
                (q["source"],),
            )
        ],
        logs=[
            dict(x)
            for x in db.execute("SELECT * FROM imports ORDER BY id DESC LIMIT 10")
        ],
        stores=CAT["stores"],
    )
