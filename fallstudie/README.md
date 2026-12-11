# Regalcheck
**Wann ist ein Absatzrückgang ein schlechter Grund, weniger zu bestellen?**

Die Analyse verwendet synthetische Verkaufsdaten aus drei fiktiven Märkten. Der PDF-Bericht zeigt den Ausgangsfall. Ergebnisse einer neuen Analyse stehen in ergebnis.csv.

## Start
Python ab 3.10, nur Standardbibliothek. In diesem Ordner ausführen (unter Windows bei Bedarf python durch py ersetzen).

```sh
python analyse.py
python -m unittest -v
```

## Daten und Methode
Ein Artikel, drei fiktive Märkte, sechs Samstage von 08 bis 20 Uhr. Jede Zeile enthält Markt, Datum, Startstunde, Anfangsbestand, verkaufte Stück und Endbestand. Es gibt keine Lieferungen, Retouren oder Abschriften während des Tages. Nur deshalb entspricht der niedrigste Bestand dem Schlussbestand. Die Prüfung in analyse.py bricht bei unvollständigen Stunden, Duplikaten, negativen Mengen, Bilanzfehlern und Bestandssprüngen ab.

analyse.sql fasst je Markt und Tag zusammen (GROUP BY). Nur frühere Samstage mit positivem Schlussbestand bilden die Vergleichsgruppe je Markt. LEFT JOIN erhält auch Märkte ohne Vergleichswerte. Ein Rückgang von mindestens 25 % löst ab drei Vergleichstagen einen Prüfhinweis aus. Beide Schwellen sind frei gewählt. Bei fehlender Ware hat die Verfügbarkeitsprüfung Vorrang. leer_ab bezeichnet die erste volle Stunde nach einem gemessenen Nullbestand. Der letzte Verkauf kann früher erfolgt sein.

Die Basis beträgt (46 + 52 + 48 + 44 + 50) / 5 = 48. Markt A und B verkaufen jeweils 24 Stück. Markt C verkauft 48. Ein positiver Systembestand beweist keine Verfügbarkeit im Regal. Saison, Aktionen und Kundenfrequenz fehlen. Der Ausschluss ausverkaufter Tage kann den Vergleich verzerren. Eine belastbare Nachfrageprognose erfordert weitere Daten.

## Experiment
Ändere in beispiel.py in der Zeile für Markt A den Startbestand von 24 auf 36. Lass die Verkaufsfolge unverändert. Starte zuerst python beispiel.py (überschreibt stunden.csv), dann python analyse.py. Welcher Hinweis ändert sich, und warum? Prüfe ergebnis.csv. Stelle anschließend 24 wieder her und führe beide Befehle erneut aus. Die Tests erwarten den Originalfall.
