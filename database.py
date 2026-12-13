"""Eine SQLite-Verbindung je Anfrage. Fehlerhafte Importe nie teilweise übernehmen."""

from flask import g
from data import connect


def connection():
    if "db" not in g:
        g.db = connect()
    return g.db


def finish(response):
    if "db" in g and response.status_code < 400:
        g.db.commit()
    return response


def close(error):
    db = g.pop("db", None)
    if db is not None:
        db.close()  # SQLite verwirft nicht bestätigte Änderungen.
