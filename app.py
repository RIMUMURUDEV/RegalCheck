import os, webbrowser, sqlite3
from flask import Flask, request, jsonify, send_file
from werkzeug.serving import make_server
from data import ROOT, init
from analysis_api import api as analysis
from storage_api import api as storage
import database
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


app.register_blueprint(storage)
app.register_blueprint(analysis)
app.after_request(database.finish)
app.teardown_appcontext(database.close)


@app.errorhandler(ValueError)
@app.errorhandler(TypeError)
@app.errorhandler(KeyError)
@app.errorhandler(OverflowError)
@app.errorhandler(sqlite3.IntegrityError)
def invalid(error):
    return jsonify(error=str(error)), 400


@app.post("/api/case")
def case():
    return jsonify(analyse())


@app.post("/api/export")
def download():
    return export(request.get_json())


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
