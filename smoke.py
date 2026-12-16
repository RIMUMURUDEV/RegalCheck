import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
import tempfile
import threading
from werkzeug.serving import make_server
import data
from app import app
from contextlib import ExitStack
import logging

logging.getLogger("werkzeug").setLevel(logging.ERROR)
stack = ExitStack()
folder = stack.enter_context(tempfile.TemporaryDirectory())
data.DB = Path(folder) / "qa.sqlite"
data.init()
server = make_server("127.0.0.1", 0, app, threaded=True)
threading.Thread(target=server.serve_forever, daemon=True).start()

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="msedge", headless=True)
    p = browser.new_page(viewport={"width": 1440, "height": 1000})
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("console", lambda msg: print(msg.text[:100]) if msg.type == "error" else None)
    p.set_default_timeout(10000)
    p.goto("http://127.0.0.1:" + str(server.server_port))
    p.wait_for_selector("nav button")

    def ready():
        p.wait_for_function(
            "document.getElementById('status').textContent!=='Auswertung läuft …'"
        )
        assert not p.locator("#status").inner_text(), p.locator("#status").inner_text()

    for i in range(11):
        p.locator("nav button").nth(i).click()
        ready()
        print(i, p.locator("h1").inner_text(), len(p.locator("#view").inner_text()))
        if i in (0, 3, 4, 5, 6):
            image = p.screenshot(full_page=True)
            if "--screenshots" in sys.argv:
                Path(f"docs/Ansicht{i}.png").write_bytes(image)
                if i in (0, 5, 6):
                    Path(f"static/ansicht{i}.png").write_bytes(image)
        if i == 5:
            assert "8,50 Stück" in p.locator(".validation").inner_text()
            p.select_option("#modelSelect", "Random Forest")
            ready()
            assert "Sieben Tage · Random Forest" in p.locator("#view").inner_text()
            p.select_option("#modelSelect", "Automatisch")
            ready()
        if i == 4:
            p.fill("#change", "-10")
            p.fill("#lead", "2")
            p.get_by_text("Plan optimieren").click()
            ready()
            p.get_by_text("Manuell berechnen").click()
            ready()
        if i == 0:
            for fmt in ["PDF", "XLSX", "CSV"]:
                p.click("#download")
                with p.expect_download() as dl:
                    p.get_by_text(fmt, exact=True).click()
                print(fmt, dl.value.path().stat().st_size)
    p.locator("nav button").nth(4).click()
    ready()
    p.fill("#item", "Erdbeeren")
    p.press("#item", "Tab")
    ready()
    for gap, margin in [(1, "175,82"), (3, "148,53")]:
        p.fill("#stock", "0")
        p.fill("#gap", str(gap))
        p.get_by_text("Plan optimieren").click()
        ready()
        assert margin in p.locator("#result").inner_text(), p.locator(
            "#result"
        ).inner_text()
    p.locator("nav button").nth(8).click()
    ready()
    p.set_input_files("#file", "Beispiel.csv")
    p.get_by_text("Importieren", exact=True).click()
    p.wait_for_function(
        "document.getElementById('status').textContent.includes('120 Zeilen')"
    )
    p.locator("nav button").nth(4).click()
    ready()
    p.once("dialog", lambda d: d.accept("Testplan"))
    p.get_by_text("Szenario speichern").click()
    p.get_by_text("Testplan").wait_for()
    p.reload()
    p.wait_for_selector("nav button")
    assert p.input_value("#source") == "Eigene Daten"
    p.locator("nav button").nth(10).click()
    p.get_by_text("Testplan").click()
    p.wait_for_selector("#plan")
    p.click("#theme")
    assert p.locator("body.dark").count() == 1
    print("Import, Speicherung, Wiederherstellung und Farbschema OK")
    p.set_viewport_size({"width": 390, "height": 844})
    p.locator("nav button").first.click()
    ready()
    print("Mobile", p.evaluate("document.body.scrollWidth"))
    assert p.evaluate("document.body.scrollWidth") <= 390
    assert not errors, errors
    browser.close()
server.shutdown()
server.server_close()
stack.close()
