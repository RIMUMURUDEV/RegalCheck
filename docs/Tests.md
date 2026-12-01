# Prüfprotokoll vom 18.12.2026

Windows mit Python 3.12, Microsoft Edge und Node.js 20. Die angegebenen Werte beziehen sich auf die Demo mit Prognosestart 18.12.2026. Beim Neuaufbau an einem anderen Datum ändern sich die Verkaufsreihen.

| Prüfung | Beobachtung |
|---|---|
| SQLite quick_check | ok |
| Vollständige Demo | 292.000 Tageszeilen, keine Bilanzfehler oder Bestandssprünge |
| Python 2.0 | 9 Tests bestanden, darunter 36 Planvarianten |
| Stundenanalyse | 5 Tests bestanden, darunter leer ab 08 Uhr |
| Alte HTML-Demo | 3.600 Szenarien bestanden |
| Browser | Alle 11 Ansichten geladen, 390 Pixel Seitenbreite bei 390 Pixel Fensterbreite |
| Export | CSV, PDF und XLSX heruntergeladen, Zahlenwert und Formelschutz im XLSX-Test geprüft |
| Import | 120 CSV-Zeilen im Browser, XLSX über Testclient, Ablehnung fehlerhafter Bestände |
| Szenarien | Manuelle Berechnung, Speicherung, Neuladen und Öffnen geprüft |

## Kontrollrechnung

Vollmilch in Würzburg vom 20.11. bis 17.12.2026 ergab 1.946 Verkäufe und 2.475,76 Euro Umsatz. Der Rücktest umfasste 39 vergleichbare Beobachtungen. Der MAE in Stück betrug für Ridge 8,64, für Seasonal Naive 9,03, für Random Forest 9,08 und für Moving Average 13,72. Für den 18. bis 24.12.2026 wurden 510 Stück prognostiziert. Dies ist ein Einzelbeispiel.

## Wiederholung im Projektordner

~~~powershell
.venv/Scripts/python -m unittest -v
.venv/Scripts/python -m unittest discover fallstudie -v
node offline/test.js
.venv/Scripts/python -m pip install playwright
.venv/Scripts/python smoke.py
~~~

Der Browsertest setzt installiertes Microsoft Edge voraus und erstellt eine temporäre Datenbank. Die produktive Arbeitsdatei bleibt unverändert. Für die Nutzung ohne Tests werden Node und Playwright nicht benötigt.

Nicht geprüft wurden echte Kassendaten, Mehrbenutzerbetrieb, langfristige Last, alle Excel-Varianten und die Genauigkeit auf unbekannten realen Zeiträumen. Die Anwendung ist für den lokalen Einzelplatz ausgelegt.
