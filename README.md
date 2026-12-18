# RegalCheck 2.0

**Absatzanalyse und Bestellplanung im Lebensmittelhandel**

Python 3.12 · SQLite · scikit-learn · Flask · JavaScript

Zwei Filialen verkaufen jeweils 24 statt der üblichen 48 Packungen. Soll der Einkauf beide Bestellungen halbieren? Filiale A hat ab Mittag keinen Bestand mehr. Filiale B hat abends noch 36 Packungen im System. In A könnte eine Kürzung den Engpass verschärfen. In B lohnt sich zuerst ein Blick auf Regalbestand, Preis und Aktionen.

RegalCheck untersucht diese Frage in einer [Fallstudie mit Stundendaten](fallstudie/Regalcheck.pdf). Die Webanwendung erweitert die Analyse auf **20 Filialen, 20 Artikel und 730 Tage**. Alle Beispieldaten sind synthetisch.

[Projektpräsentation (PDF)](docs/RegalCheck-Vortrag.pdf) · [Architektur und Datenmodell](docs/Technik.md) · [Prüfprotokoll](docs/Tests.md) · [Installation](#start-unter-windows)

![Dashboard mit Absatzverlauf und Prognose für Vollmilch in Würzburg](docs/Ansicht0.png)

## Vom Datenimport zum Lieferplan

| Schritt | Umsetzung |
|---|---|
| Daten prüfen | Python liest CSV und Excel ein. Bei doppelten Tagen, Lücken oder fehlerhaften Bestandsbilanzen wird der gesamte Import zurückgerollt. |
| Engpässe erkennen | SQLite aggregiert Absatz, Umsatz, Abschriften und Ausverkaufstage. Die ABC-XYZ-Matrix ordnet Artikel nach Umsatzanteil und Absatzschwankung ein. |
| Nachfrage schätzen | Vier Modelle werden in bis zu acht wöchentlichen Rücktests verglichen. Für jede Testwoche stehen nur frühere Verkäufe zum Training bereit. |
| Lieferungen planen | Eine begrenzte Suche vergleicht Lieferpläne für sieben Tage unter Berücksichtigung von Haltbarkeit, Packgrößen, Budget und Lagerkapazität. |

## Welche Prognose hätte die Filiale gewählt?

Für Vollmilch in Würzburg lagen vom 9. Oktober bis 3. Dezember 2026 insgesamt 39 vergleichbare Verkaufstage vor. Der mittlere absolute Fehler (MAE) misst die Abweichung der Tagesprognose vom Absatz.

| Verfahren | MAE in Packungen |
|---|---:|
| **Ridge-Regression** | **8,769** |
| Saisonale Vergleichsprognose | 8,795 |
| Random Forest | 9,436 |
| Gleitender Mittelwert | 14,667 |

Ridge lag über alle 39 Tage zusammen nur eine Packung vor der saisonalen Vergleichsprognose. Für die Kontrolle vom 4. bis 17. Dezember blieb das gewählte Modell unverändert. An zehn auswertbaren Tagen wich es im Mittel um **8,50 Packungen** ab. Ausverkaufstage fehlen in beiden Zeiträumen. Das kann besonders hohe Nachfrage verdecken.

## Was kostet ein längerer Lieferabstand?

Bei Erdbeeren mit zwei Tagen Haltbarkeit stieg die simulierte Fehlmenge von 3 auf 24 Packungen, als der Mindestabstand von einem auf drei Tage wuchs. Der Ertrag nach Abschriften und Lieferkosten sank um 27,29 €. Bei drei Tagen Haltbarkeit blieben nur 2,95 € Unterschied.

[Versuchsaufbau, Ergebnisse und Grenzen](docs/Versuche.md) · [Berechnung wiederholen](experiments.py)

| Modellvergleich | Filialvergleich |
|---|---|
| [![Ist-Werte und vier Prognosen](docs/Ansicht5.png)](docs/Ansicht5.png) | [![Filialkarte von Bayern](docs/Ansicht3.png)](docs/Ansicht3.png) |

## Start unter Windows

1. [Projekt als ZIP herunterladen](https://github.com/RIMUMURUDEV/RegalCheck/archive/refs/heads/main.zip) und vollständig in einen beschreibbaren Ordner entpacken. Python 3.12 mit dem Befehl python bereitstellen.
2. Start.cmd doppelt anklicken. Beim ersten Start werden die Pakete aus requirements.txt in .venv installiert. Dafür ist Internetzugang erforderlich. Der Aufbau der lokalen Datenbank kann einige Sekunden dauern.
3. Im Browser http://127.0.0.1:5087 öffnen, falls kein Fenster erscheint. Das Konsolenfenster während der Nutzung geöffnet lassen. Zum Beenden im Serverfenster Strg+C drücken.

Die Anwendung läuft auf dem eigenen Rechner. Sie sendet keine Bestellungen. Die lokale SQLite-Datei regal.sqlite enthält die Daten und Szenarien unverschlüsselt. Zur Sicherung die Anwendung beenden und diese Datei kopieren. Browserfilter und Farbschema bleiben im lokalen Browserspeicher. Keine vertraulichen Unternehmensdaten ohne Freigabe verwenden.

Die Demo umfasst bei einer Neuinstallation den 18.12.2024 bis 17.12.2026. Bestehende Datenbanken werden beim Update beibehalten. Die Referenzwerte lassen sich mit `python experiments.py` in der Projektumgebung unabhängig von der Datenbank prüfen.

Für die vereinfachte Demonstration ohne Python steht [Version 1.0](offline/RegalCheck.html) bereit. Sie nutzt einen anderen Generator und feste Daten. Zahlen beider Versionen sind daher nicht direkt vergleichbar.

## Erster Durchlauf

1. Im Dashboard Vollmilch in Würzburg wählen. Von und Bis bestimmen den Auswertungszeitraum. Prognose ab bestimmt unabhängig davon die erste Woche der Vorhersage. Eine Änderung von Bis setzt den Prognosestart auf den Folgetag.
2. Im Modellvergleich Fehler und Testtage prüfen. Automatisch wählt das Verfahren mit dem kleinsten MAE. Ohne Rücktest dient der gleitende Mittelwert als Ersatz.
3. In der Bestellplanung Erdbeeren suchen. Den Lieferabstand auf drei Tage setzen und Plan optimieren wählen. Eigene Mengen in der Tagesliste mit Manuell berechnen prüfen.
4. Szenario speichern. Unter Einstellungen lassen sich Pläne erneut öffnen. Die Vergleichstabelle zeigt gespeicherte Ergebnisse mit gleichem Datensatz, Artikel, Markt und Starttag. Beim erneuten Öffnen wird mit dem aktuellen Datenbestand gerechnet.
5. Über Datenimport die [Beispieldatei](Beispiel.csv) unter eigenem Namen importieren. Die Anzeige wechselt zur Datenqualität.
6. Über Export die aktive Tabelle als CSV, Excel oder PDF herunterladen. Drucken nutzt die Browseransicht. Die Berichte enthalten zusätzlich die Stundenanalyse und die Präsentation.

## Datenimport

CSV in UTF-8 oder Windows-1252 mit Semikolon, Komma oder Tabulator. Bei XLSX wird das aktive Tabellenblatt gelesen. Nur Werte verwenden. Die 13 Spalten aus der Vorlage dürfen umsortiert werden. Je Filiale und Artikel wird genau eine Zeile pro Kalendertag benötigt. Schließtage mit Offen = 0 und Absatz = 0 eintragen. Das Datum darf ein Excel-Datum, JJJJ-MM-TT oder TT.MM.JJJJ sein.

Anfang, Lieferung, Absatz, Abschrift und Ende sind ganze Stückzahlen. Preis bezeichnet den tatsächlichen Stückpreis, Einkauf die Stückkosten in Euro mit höchstens zwei Nachkommastellen. Haltbarkeit zählt in Tagen ab Lieferung. Aktion und Offen sind binär. Eine Lieferung wird vor Verkaufsbeginn verbucht, Abschriften danach. Ende entspricht dem Anfang des Folgetags.

Ein bekannter Datensatzname ergänzt weitere Artikel, Filialen oder direkt anschließende Tage. Die Transaktion wird bei einem Fehler vollständig zurückgerollt. Zum Vergleich korrigierter Historien einen neuen Namen verwenden. Analyseexporte haben je nach Ansicht andere Spalten als die Importvorlage.

## Unterlagen

- [Technik, ER-Diagramm und Verfahren](docs/Technik.md)
- [Prüfprotokoll](docs/Tests.md)
- [Modellwahl, Preiswirkung und Lieferabstand](docs/Versuche.md)
- [Präsentation als PDF](docs/RegalCheck-Vortrag.pdf) und [interaktive Fassung](static/vortrag.html)
- [Stundenanalyse](fallstudie/Regalcheck.pdf)
- [Filialvergleich](docs/Ansicht3.png), [Planung](docs/Ansicht4.png), [Rücktest](docs/Ansicht5.png), [ABC/XYZ](docs/Ansicht6.png)

## Herkunft und Grenzen

Die Demo verwendet fiktive Geschäftsdaten. Die 20 Standorte sind näherungsweise Stadtpositionen. Die geografische Grenze stammt aus [deutschlandGeoJSON](https://github.com/isellsoap/deutschlandGeoJSON/tree/main/2_bundeslaender), Datenquelle GIS-DATA. Symbole stammen aus [Lucide](docs/Lucide-LICENSE.txt). Es gibt keine Verbindung zu Warenwirtschaft, Kassensystem oder externen Kartendiensten. Für echte Bestellentscheidungen sind eine fachliche Prüfung der Annahmen und eine Validierung mit realen Daten erforderlich.

Ein bereits im Hintergrund gestarteter lokaler Server auf dem Standardport kann nach Abschluss aller Importe mit Stop.cmd beendet werden.
