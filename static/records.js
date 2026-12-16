import { $, E, plus, pages, table, field, btn } from "./ui.js";
export function quality(state) {
  const a = state.overview.rows,
    issues = [];
  for (let [i, r] of a.entries()) {
    if (r.opening + r.delivery !== r.sold + r.waste + r.rest)
      issues.push([r.day, "Bilanzfehler"]);
    if (i && (a[i - 1].rest !== r.opening || plus(a[i - 1].day, 1) !== r.day))
      issues.push([r.day, "Bestandssprung oder Lücke"]);
    if (r.price < r.cost) issues.push([r.day, "Preis unter Einkauf"]);
    if (r.active && !r.sold) issues.push([r.day, "Kein Absatz am Öffnungstag"]);
    if (r.active && !r.rest && !r.waste)
      issues.push([r.day, "Ausverkauf · Zeitpunkt unbekannt"]);
  }
  state.report = [["Datum", "Prüfhinweis"], ...issues];
  return `<section><h2>${a.length} Tagesbilanzen · ${issues.length} Hinweise</h2>
<p>Beim Import werden negative Werte, Duplikate, Lücken und fehlerhafte Bestandsbewegungen zurückgewiesen. Ausverkauf und Nullabsatz sind Prüfsignale.</p>${table(state.report[0], issues)}</section>
<section><h2>Importprotokoll</h2>${table(
    ["Datensatz", "Zeilen", "Zeit (UTC)"],
    state.catalog.logs.map((x) => [E(x.source), x.count, x.created]),
  )}</section>`;
}
export function importView(state) {
  return `<section><h2>Verkaufsdaten einlesen</h2>
<p>CSV mit Komma, Semikolon oder Tabulator oder aktives Tabellenblatt einer XLSX-Datei. Maximal 25 MB und 300.000 Zeilen. Spaltennamen wie im Beispiel. Tagesdaten je Filiale und Artikel lückenlos einschließlich Schließtagen. Datum im Format TT.MM.JJJJ oder JJJJ-MM-TT.</p>
<form id="upload"><div class="form">${field("dataset", "Datensatz", "Eigene Daten", "text", 'required maxlength="60"')}${field("file", "Datei", "", "file", 'accept=".csv,.xlsx" required')}</div>
<div class="actions"><button class="primary">Importieren</button><a class="btn" href="/template">Beispiel-CSV herunterladen</a></div></form></section>
<section><h2>Regeln für Folgeimporte</h2>
<p>Gleicher Name ergänzt neue Tage oder Artikel. Vorhandene Tage bleiben unverändert. Bei einem Fehler wird der gesamte Import verworfen. Demo bleibt getrennt.</p>
<p>Anfang + Lieferung = Absatz + Abschrift + Ende. Aktion und Offen als 0 oder 1. Preis und Einkauf in Euro, Haltbarkeit in Kalendertagen. Die Spalte Ende enthält den Bestand nach Abschriften.</p>
</section>`;
}
export function reports(state) {
  state.report = [
    ["Markt", "Absatz", "Rest", "Leer ab", "Leere Stunden", "Basis", "Hinweis"],
    ...state.caseData.map((r) => [
      r.markt,
      r.absatz,
      r.rest,
      r.leer_ab ?? "–",
      r.leere_stunden,
      r.basis,
      r.hinweis,
    ]),
  ];
  return `<section><h2>Auswertung exportieren</h2>
<p>Auf jeder Analyseseite enthält „Export“ die jeweilige Datentabelle. Die Druckansicht enthält auch die sichtbaren Diagramme.</p>
<div class="actions">${[0, 1, 3, 4, 5, 6, 7].map((i) => btn(pages[i], "page:" + i)).join("")}</div></section>
<section><h2>Fallstudie · Halber Absatz, halbe Bestellung?</h2>
<p>Separater Beispieldatensatz vom 12.12.2026 · stündliche Bestände aus Python und SQLite</p>${table(state.report[0], state.report.slice(1))}<p>Markt A hatte ab 12 Uhr keinen Bestand. Markt B meldete noch 36 Packungen. Gleiche Verkaufszahlen führen zu unterschiedlichen Prüfaufträgen.</p>
<div class="actions"><a class="btn" href="/fallstudie" target="_blank">PDF lesen</a><a class="btn primary" href="/static/vortrag.html" target="_blank">Präsentation starten</a></div></section>`;
}
export function settings(state) {
  return `<section><h2>Lokaler Arbeitsplatz</h2>
<p>Filter und Farbschema bleiben in diesem Browser gespeichert. Importe und Szenarien liegen in regal.sqlite. Neue Demodaten umfassen den 18.12.2024 bis 17.12.2026. Vorhandene Daten bleiben erhalten.</p>
<div class="actions">${btn("Farbschema wechseln", "theme")}${btn("Demo öffnen", "demo")}</div></section>
<section><h2>Gespeicherte Pläne</h2>${table(
    ["Szenario", "Datensatz", "Filiale", "Artikel", "Start"],
    state.plans.map(({ title, data: { q: a } }, i) => [
      btn(E(title), "restore:" + i, "link"),
      E(a.source),
      E(a.shop),
      E(a.item),
      a.asof,
    ]),
  )}</section>`;
}
