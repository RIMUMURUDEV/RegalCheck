# Was ändert den Bestellvorschlag?

Die Versuche verwenden zwei Artikel aus der Filiale Würzburg. Der Generator in [data.py](../data.py) erzeugt 730 Tage ab dem 18.12.2024 mit Startwert 127. Für die Planwoche vom 18. bis 24.12.2026 liegt kein tatsächlicher Absatz vor. Alle Angaben zum Ertrag dieser Woche stammen aus der Simulation.

Nach dem ersten Start lässt sich der Versuch im Projektordner wiederholen.

~~~powershell
.venv/Scripts/python experiments.py
~~~

Das Skript erzeugt die Zeitreihen im Speicher. Es liest weder die lokale Datenbank noch eigene Importe. Die Ausgabe enthält je Lieferplan Bestellmenge, Absatz, Abschriften, Fehlmenge, Ertrag und die sieben Liefermengen in Tagesfolge.

## Erdbeeren brauchen kurze Lieferabstände

Bei zwei Tagen Haltbarkeit verfällt die Ware der ersten Lieferung am Abend des zweiten Tages. Ob eine Lücke entsteht, hängt auch von den Öffnungstagen ab. In dieser Woche bleibt der Laden sonntags geschlossen. Anlieferungen sind an allen Tagen möglich.

| Mindestabstand | Haltbarkeit | Bestellt | Verkauft | Abschrift | Fehlmenge | Ertrag |
|---|---|---:|---:|---:|---:|---:|
| 1 Tag | 2 Tage | 138 | 138 | 0 | 3 | 175,82 € |
| 3 Tage | 2 Tage | 126 | 117 | 1 | 24 | 148,53 € |
| 1 Tag | 3 Tage | 150 | 141 | 0 | 0 | 179,99 € |
| 3 Tage | 3 Tage | 144 | 136 | 0 | 5 | 177,04 € |

Bei zwei Tagen Haltbarkeit bringt der kürzere Abstand im Modell 27,29 € mehr Ertrag. Bei drei Tagen Haltbarkeit schrumpft der Unterschied auf 2,95 €. Ein Tag Mindestabstand erlaubt tägliche Lieferungen. Im ersten Fall genügen vier Liefertermine.

Für alle vier Varianten gelten null Stück Anfangsbestand, sechs Stück je Packung, vier Euro je Anlieferung und derselbe prognostizierte Bedarf von 141 Stück. Eine längere Haltbarkeit wird hier ohne Mehrkosten angenommen.

## Wie stabil ist die Modellwahl für Vollmilch?

Für jede der acht Wochen vom 09.10. bis 03.12.2026 werden nur frühere Beobachtungen zum Training verwendet. Die Tabelle zeigt den mittleren absoluten Fehler in Packungen auf denselben 39 vergleichbaren Tagen. Die beiden Spaltenpaare sind unabhängige Versuchsreihen.

| Ridge α | MAE | Bäume im Random Forest | MAE |
|---:|---:|---:|---:|
| 0,01 | 8,821 | 10 | 9,564 |
| 0,25 | 8,769 | 24 | 9,436 |
| 1 | 8,769 | 50 | 9,308 |
| 10 | 9,051 | 100 | 9,462 |

Bei Ridge führen 0,25 und 1 zum gleichen mittleren Fehler. 50 Bäume verbessern den Fehler gegenüber 24 um rund 0,13 Packungen, liegen aber weiterhin über Ridge. Ein Artikel reicht für eine Umstellung des gesamten Sortiments nicht aus. Deshalb bleiben die bisherigen Vorgaben 0,25 und 24 als Referenz bestehen.

Der saisonale Vergleich hat mit 8,795 einen fast identischen MAE wie Ridge. Über alle 39 Tage beträgt der Unterschied der absoluten Fehler in Summe nur eine Packung. Für die anschließende Kontrolle wurde Ridge mit den Daten vor dem 04.12. trainiert und für beide Kontrollwochen unverändert gelassen. Auf zehn auswertbaren Tagen beträgt der MAE 8,50 Stück. Dieser kurze Zeitraum erlaubt keine allgemeine Rangfolge.

## Wie stark wirken die Annahmen der Planung?

Für Vollmilch beträgt der Wochenbedarf zum regulären Preis 510 Packungen. Bei der folgenden Variation bleibt jeweils der Rest der Konfiguration unverändert.

| Parameter | Getestete Werte | Beobachtung |
|---|---|---|
| Verbleibende Pläne pro Tag | 10, 50, 100, 200 | Jeweils 216,40 € Ertrag. Bei 10 kommt die zweite Lieferung einen Tag früher. Ab 50 bleibt der Lieferplan gleich. |
| Abschlag bei Unterschreitung des Puffers | 0 %, 8 %, 20 % | Ohne Abschlag bestellt die Suche 510 Stück. Bei 8 und 20 % sind es 528. |
| Sicherheitsfaktor | 0, 1, 1,65, 2,33 | Die Bestellung steigt von 510 über 522 und 528 auf 534 Stück. Der Ertrag bleibt bei 216,40 €. |

Dass der Ertrag gleich bleibt, folgt aus der Bewertung des Restbestands zum Einkaufspreis. Kapitalbindung und mögliche Abschriften nach dem 24.12. fehlen. Die Grenze von 100 Plänen begrenzt die Rechenarbeit. Die 8 % gewichten den Puffer in der Rangfolge. Beide Werte sind anpassbare Annahmen ohne Nachweis eines Optimums. Der Faktor 1,65 entspricht ungefähr dem einseitigen 95-%-Quantil der Standardnormalverteilung. Die Anwendung prüft keine Normalverteilung und garantiert keinen Servicegrad.

### Rabatt von 10 %

| Angenommene Elastizität | Absatz | Ertrag |
|---:|---:|---:|
| −0,8 | 555 | 164,05 € |
| −1,4 | 591 | 175,21 € |
| −2,0 | 631 | 187,61 € |

Das Skript setzt die Elastizität für diesen Vergleich ausdrücklich fest. Der Ersatzwert −1,4 liegt zwischen den beiden anderen Annahmen. Selbst bei −2,0 gleicht das zusätzliche Volumen den geringeren Stückertrag im Beispiel nicht aus. Für eine reale Preisentscheidung müssten Preisänderungen und begleitende Werbung getrennt untersucht werden.
