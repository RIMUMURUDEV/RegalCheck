# RegalCheck · Absatz und Warenverfügbarkeit im Lebensmittelhandel

RegalCheck.html im Browser öffnen. Keine Installation, kein Konto, keine externen Dienste. Für einen PDF-Bericht im Browser „Drucken“ und „Als PDF speichern“ wählen. CSV exportiert je nach Ansicht die komplette Artikelhistorie der Filiale, die sieben Plantage oder den Filialvergleich. Alle Zahlen sind fiktiv.

## Demonstration auf Deutsch

1. **Würzburg, Vollmilch.** Im Überblick liegen 1.948 verkaufte Packungen und sieben Ausverkaufstage vor. Der Tagesendbestand zeigt nicht, ob die letzte Packung morgens oder kurz vor Ladenschluss verkauft wurde. In der stündlichen Fallstudie in ../fallstudie/Regalcheck.pdf lässt sich das genauer untersuchen.
2. **Erdbeeren auswählen.** In der Bestellplanung die Ausgangslage ansehen. Die gelieferte Ware ist nur zwei Tage haltbar. Eine einzige Lieferung kann nicht die ganze Woche abdecken.
3. **Lieferung zwei Tage verschieben, Preis um 10 % senken und Vorschlag übernehmen.** Die Lieferung kommt am Sonntag, 20.12.2026. Nur der Montag bleibt als Verkaufstag für die Lieferung. Der Rohertrag nach Abschriften fällt im Beispiel um 44,60 Euro. Mit „Zurücksetzen“ zum Ausgangspunkt zurückkehren.
4. **Filialvergleich.** Eine andere Filiale über den farbigen Kreis oder die Tabelle öffnen. Warum wäre es riskant, die Bestellmenge allein nach den letzten Verkäufen zu reduzieren?

## Technik und Grenzen

- model.js erzeugt 20 × 20 × 730 = 292.000 mögliche Tagesdatensätze bei Bedarf. Der Zeitraum bleibt fest. Sonntage und ausgewählte Feiertage sind Schließtage. Keine Live-Daten. Der Trainingszeitraum umfasst keine Verbraucherprofile.
- train löst die Normalgleichungen einer Ridge-Regression mit Diagonalzuschlag 0,25 außer für den Achsenabschnitt. Neun Koeffizienten beschreiben Grundniveau, fünf Wochentagsabweichungen, Sinus und Kosinus des Jahresverlaufs sowie den Trend. review trennt die letzten acht Wochen zeitlich ab. MAE = Summe der absoluten Fehler geteilt durch die Anzahl vergleichbarer Tage. Kein Nachweis der Prognosegüte für echte Märkte.
- simulate rechnet tagweise in Stück. Anfangsbestand + Lieferung = Absatz + Abschriften + Endbestand. Die angenommene Preiswirkung ist kein aus den Daten nachgewiesener Zusammenhang. Der Vorschlag deckt nur Tage innerhalb der Haltbarkeit ab. Es gibt keine automatische Bestellung.
- ui.js und page.html enthalten Bedienung und Darstellung. Die Filialkarte ist schematisch. Einstellungen bleiben nur in der Sitzung. Die Python/SQLite-Fallstudie ist ein eigenständiges Beispiel mit einem anderen Datensatz.
- Aus dem Projektordner: python build.py erzeugt die HTML-Datei neu. node test.js prüft 3.600 Szenarien. Im Nachbarordner ../fallstudie: python -m unittest und python analyse.py. Keine Paketinstallation nötig.

## Vorbereitung auf Rückfragen

**Warum fehlen Ausverkaufstage im Training?** Die Verkäufe sind durch den Bestand begrenzt. Wer solche Tage ausschließt, kann aber gerade besonders hohe Nachfrage übersehen.

**Wie würde ich die Qualität verbessern?** Eine simple Prognose für den gleichen Wochentag als Vergleich heranziehen und auf mehreren Zeitabschnitten prüfen. Lieferzeitpunkte, Aktionen und Abschriften getrennt erfassen.

**Wie wirkt sich die Haltbarkeit auf die Bestellmenge aus?** Der Vorschlag berücksichtigt nur die ungedeckte Nachfrage bis zum Verfallsdatum innerhalb der Planwoche. Ein zusätzlicher Haltbarkeitstag erhöht die Menge nur dann, wenn an diesem Tag noch Bedarf besteht.
