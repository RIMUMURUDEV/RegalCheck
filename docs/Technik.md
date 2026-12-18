# Datenfluss und Architektur

Die fachliche Frage lautet, ob ein Absatzrückgang durch fehlende Ware erklärt werden kann und welcher Lieferplan unter den gewählten Bedingungen sinnvoll erscheint.

~~~mermaid
flowchart LR
 A[CSV und XLSX] --> B[Python Prüfung]
 C[Demo mit Chargen] --> D[(SQLite)]
 B --> D
 D --> E[SQL Aggregation]
 D --> F[Prognose und Simulation]
 G[Stundenbeispiel] --> H[SQLite im Speicher]
 E --> I[Flask API]
 F --> I
 H --> I
 I --> J[Browser]
 J --> K[CSV Excel PDF]
~~~

## Logisches ER-Diagramm

~~~mermaid
erDiagram
 DATENSATZ ||--o{ DAILY : umfasst
 DATENSATZ ||--o{ IMPORTS : protokolliert
 DATENSATZ ||--o{ SCENARIOS : referenziert
 DATENSATZ {
   text source PK
 }
 DAILY {
   text source PK
   text shop PK
   text item PK
   text day PK
   int opening
   int delivery
   int sold
   int waste
   int rest
   real price
   real cost
   int life
   int promo
   int active
 }
 IMPORTS {
   int id PK
   text source
   int count
   text created
 }
 SCENARIOS {
   int id PK
   text title
   text payload
 }
~~~

DATENSATZ ist eine logische Gruppierung. Physisch existieren daily, imports und scenarios. Die Zuordnung erfolgt über source, bei Szenarien über das JSON-Feld q.source. Es gibt keine separaten Fremdschlüssel. Der zusammengesetzte Primärschlüssel in daily verhindert Dubletten. Der zweite Index unterstützt den Artikelvergleich. Eine Importtransaktion beginnt vor dem Lesen der letzten Bestände und endet nach dem Eintrag im Protokoll.

Die Stundenanalyse in fallstudie arbeitet unabhängig mit drei Märkten. Die API ruft dieselbe Python-Funktion wie der Kommandozeilenlauf auf. Der Bericht ist eine feste Momentaufnahme. Die Daten haben eine andere zeitliche Auflösung als daily.

## Kennzahlen

- Umsatz ist die Summe aus Tagespreis mal Absatz. Rohertrag zieht die Kosten verkaufter und abgeschriebener Stücke ab. Im Plan kommen die Lieferkosten hinzu. Fixkosten und Steuern bleiben unberücksichtigt.
- Verfügbarkeit ist der Anteil der Öffnungstage mit positivem Endbestand vor Abschriften. Die Kennzahl misst keine tatsächlich verfügbaren Regalstunden.
- Umschlag teilt Absatz durch den mittleren Bestand. Als Tagesbestand dient das Mittel aus Bestand nach Anlieferung und Endbestand.
- ABC sortiert nach Umsatz. Der kumulierte Anteil vor dem jeweiligen Artikel bestimmt A unter 80 %, B unter 95 % und C für den Rest. XYZ nutzt die Standardabweichung des Absatzes geteilt durch den Mittelwert an Öffnungstagen. Grenzen sind 0,25 und 0,50. Bei null Absatz entfällt XYZ. Die Vergleichstabelle berechnet dieselbe Logik über die Filialen.
- Tage mit unterschiedlichen Beobachtungszeiträumen sind nur eingeschränkt vergleichbar. Die Vorperiodenänderung wird nur bei vollständigen, gleich langen Zeiträumen mit positivem Vorabsatz gezeigt.

## Prognoseverfahren

forecast.py verwendet alle Tage vor dem Prognosestart. Von und Bis filtern nur die historische Auswertung. Schließtage, Aktionen und Tage ohne verfügbaren Rest vor Abschriften entfallen im regulären Training und Rücktest. Hohe Nachfrage kann deshalb unterschätzt werden.

Moving Average mittelt die letzten 28 brauchbaren Beobachtungen. Seasonal Naive verwendet die letzte vergleichbare Beobachtung des gleichen Wochentags, ersatzweise den Mittelwert. Ridge mit Alpha 0,25 und Random Forest mit 24 Bäumen verwenden Wochentag, Jahreszyklus und Zeittrend. Ab 14 Beobachtungen werden die Regressionsmodelle trainiert.

Die Modellauswahl umfasst maximal acht Wochen bis 14 Tage vor dem Prognosestart. Zu Beginn jeder Woche wird neu trainiert. Mindestens 14 frühere Beobachtungen sowie ein auswertbarer Testtag sind erforderlich. MAE mittelt absolute Fehler, RMSE ist die Wurzel des mittleren quadrierten Fehlers. WAPE teilt die Summe absoluter Fehler durch die tatsächliche Stückzahl. Bias mittelt Prognose minus Absatz. Das 90. Perzentil der absoluten Fehler liefert eine empirische Spanne.

Für die letzten 14 Tage wird der Gewinner einmal mit den Daten vor diesem Fenster trainiert. Die Verkäufe im Kontrollfenster gehen weder in die Auswahl noch in dieses Training ein. Die Kontrollzeile bezieht sich auch bei manueller Auswahl auf den automatischen Gewinner. Ohne ausreichende Auswahl- oder Kontrolltage entfällt die Kennzahl. Erst für die operative Siebentageprognose stehen wieder alle geeigneten Tage vor dem Prognosestart zur Verfügung. Ein Test an realen Standorten steht aus.

[Vergleich der Modellparameter und Planungsannahmen](Versuche.md)

Die Preisschätzung verwendet logarithmierte Preise und Verkäufe sowie die Kalendermerkmale. Mindestanforderungen sind 50 verfügbare Öffnungstage mit positivem Absatz, zehn Aktionstage und drei Preisstufen. Bei ungeeigneten Daten oder Koeffizienten außerhalb von −4 bis −0,05 gilt die Annahme −1,4. Preisänderungen werden als Potenz des Preisverhältnisses simuliert. Aktionen können mit anderen Einflussgrößen zusammenfallen.

## Lieferplanung

Der letzte bekannte Endbestand wird für den Folgetag übernommen. Bei einer Lücke startet der Plan mit null und einem Hinweis. Die Restlaufzeit des Anfangsbestands ist ein einstellbarer Schätzwert. Neue Chargen erhalten die volle Haltbarkeit. Ältere Ware wird zuerst verkauft. Restmengen verfallen abends am letzten gültigen Tag. Die Demo berücksichtigt Sonntage und ausgewählte Feiertage. Verkauf und Anlieferung können für jeden Plantag separat festgelegt werden.

Sicherheitsbestand = aufgerundetes Produkt aus Sicherheitsfaktor, Fehlerstreuung und Wurzel der Vorlauftage mit mindestens einem Tag. Ohne Test dient die Absatzstreuung als Ersatz. Meldebestand = Bedarf bis zur ersten möglichen Lieferung nach Vorlauf plus Sicherheitsbestand. Der Meldebestand ist ein Richtwert und berücksichtigt keine zusätzlich gesperrten Termine.

Die Suche prüft Mengen in Packschritten nahe kumulierten Bedarfen, Mindestmenge und Kapazitätsgrenze. Je Tag verbleiben höchstens 100 Zustände. Budget und Lagergrenze gelten für den ausgewählten Artikel. Fehlender Sicherheitsbestand kostet in der Rangfolge je Stück und Verkaufstag 8 % der Stückmarge mit mindestens einem Cent als Berechnungsbasis. Die angezeigte Marge enthält diesen heuristischen Abschlag nicht. Restbestände behalten ihren Einkaufswert. Es gibt keine Garantie für ein globales Optimum.

## Module

| Datei | Aufgabe |
|---|---|
| app.py | Lokaler HTTP-Dienst und Registrierung der Endpunkte |
| database.py | SQLite-Verbindung und Transaktionsgrenzen pro Anfrage |
| analysis_api.py | Historische Zeitfenster und Prognoseanfragen |
| storage_api.py | Importe, Katalog und Szenarien |
| data.py | Schema, Demo, Import, SQL-Auswertungen |
| forecast.py | Modellwahl, Kontrolle und Wochenprognose |
| planning.py | Chargen, Packgrößen und Suche nach Lieferplänen |
| experiments.py | Reproduzierbare Parametervergleiche |
| reports.py | Tabellenexport |
| static/app.js | Navigation, Zustand und Ereignisse |
| static/ui.js | Diagramme, Tabellen und Formatierung |
| static/sales.js, orders.js, records.js | Verkaufsanalyse, Planung und Datenverwaltung |
| fallstudie/analyse.sql | Beginn und Dauer eines Leerstands |
| test_regal.py und smoke.py | Automatische Fach- und Browserprüfungen |
