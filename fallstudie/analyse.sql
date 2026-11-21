-- Jede Zeile beschreibt einen Samstag in einem Markt, 08 bis 20 Uhr.
-- Die stündliche Bestandsbilanz wird vor dem Import in Python geprüft.
WITH tage AS (
  SELECT markt, datum, SUM(verkauft) AS absatz,
         MIN(CASE WHEN anfang = 0 THEN stunde WHEN ende = 0 THEN stunde + 1 END) AS leer_ab,
         SUM(CASE WHEN anfang = 0 THEN 1 ELSE 0 END) AS leere_stunden,
         MIN(ende) AS rest
  FROM stunden
  GROUP BY markt, datum
),
vergleich AS (
  SELECT markt, COUNT(*) AS n, AVG(absatz) AS basis
  FROM tage
  WHERE datum < :stichtag AND rest > 0
  GROUP BY markt
)
SELECT t.markt, t.absatz, t.rest, t.leer_ab, t.leere_stunden,
       COALESCE(v.n,0) AS n, ROUND(v.basis,1) AS basis,
       ROUND(100.0 * (t.absatz - v.basis) / NULLIF(v.basis,0),1) AS prozent,
       CASE
         WHEN t.leere_stunden > 0 THEN 'Verfügbarkeit prüfen'
         WHEN t.rest = 0 THEN 'Zeitpunkt des Ausverkaufs offen'
         WHEN COALESCE(v.n,0) < 3 OR v.basis = 0 THEN 'Vergleich unzureichend'
         WHEN t.absatz <= 0.75 * v.basis THEN 'Absatzrückgang prüfen'
         ELSE 'Beobachten'
       END AS hinweis
FROM tage AS t LEFT JOIN vergleich AS v ON v.markt=t.markt
WHERE t.datum = :stichtag
ORDER BY t.markt;

