import {
  E,
  num,
  eur,
  pct,
  plus,
  card,
  table,
  options,
  field,
  btn,
  graph,
} from "./ui.js";
export function models(state) {
  const f = state.forecast.f,
    h = ["Modell", "MAE", "RMSE", "WAPE %", "Bias", "90 % |Fehler|"];
  state.report = [
    h,
    ...f.scores.map((x) => [x.name, x.mae, x.rmse, x.wape, x.bias, x.width]),
  ];
  const control = f.control;
  const metrics = control.metrics;
  const summary = metrics
    ? `<section class="validation"><h2>Kontrolle · ${metrics.name}</h2>
  <p>${control.start} bis ${control.end} · ${control.n} Tage außerhalb der Auswahl. Das Modell blieb während dieser Zeit unverändert.</p>
  <strong>${num(metrics.mae, 2)} Stück mittlerer absoluter Fehler</strong> · Bias ${num(metrics.bias, 2)} · WAPE ${pct(metrics.wape)}</section>`
    : "<section>Für eine getrennte Kontrolle fehlen Vergleichstage.</section>";
  if (metrics)
    state.report.push([
      "Kontrolle · " + metrics.name,
      metrics.mae,
      metrics.rmse,
      metrics.wape,
      metrics.bias,
      metrics.width,
    ]);
  const names = f.scores.map((x) => x.name);
  return `<section>
<div class="row"><h2>Modellauswahl</h2><select id="modelSelect" aria-label="Planmodell">${options(["Automatisch", ...names], state.query.model)}</select></div><p>${f.folds} Auswahlwochen · ${f.tests.length} auswertbare Tage · ${f.n} Trainingstage für die Planung. Automatische Auswahl nach kleinstem MAE. Positive Abweichung bedeutet Überschätzung.</p>${
    f.tests.length
      ? graph(f.tests, ["actual", ...names], ["Ist", ...names]) +
        table(
          h,
          state.report
            .slice(1, 1 + names.length)
            .map(([m, ...v]) => [
              m === f.best ? "★ " + m : m,
              ...v.map((x) => num(x, 2)),
            ]),
        )
      : "Für einen Rücktest fehlen Vergleichstage. Mittelwert als Ersatz."
  }</section>
${summary}<section><h2>Sieben Tage · ${f.selected}</h2>
<p>Spanne aus dem 90. Perzentil der absoluten Fehler in den Auswahlwochen. Keine garantierte Deckung. Tage mit Aktion oder Ausverkauf sind vom Absatztraining ausgeschlossen.</p>${table(
    ["Datum", "Bedarf", "Untergrenze", "Obergrenze"],
    f.days.map((d) => [d.day, d.demand, d.low ?? "–", d.high ?? "–"]),
  )}</section>`;
}
export function planner(state) {
  const { f, last, base: b, result: r } = state.forecast,
    p = state.query.params || {};
  const inputs = [
    ["stock", "Anfangsbestand", last.rest],
    ["remaining", "Restlaufzeit (Tage)", Math.ceil(last.life / 2)],
    ["change", "Preisänderung (%)", 0],
    ["lead", "Vorlauf (Tage)", 0],
    ["gap", "Lieferabstand (Tage)", 1],
    ["pack", "Packgröße", 6],
    ["minimum", "Mindestmenge", 6],
    ["capacity", "Kapazität (Stk.)", Math.max(last.rest, 500)],
    ["fee", "Lieferkosten (€)", 4],
    ["budget", "Budget (€)", 1500],
    ["z", "Sicherheitsfaktor", 1.65],
  ];
  state.report = [
    [
      "Datum",
      "Anfang",
      "Lieferung",
      "Bedarf",
      "Absatz",
      "Fehlmenge",
      "Abschriften",
      "Rest",
      "Ertrag €",
    ],
    ...r.days.map((d) => [
      d.day,
      d.opening,
      d.delivery,
      d.demand,
      d.sold,
      d.missing,
      d.waste,
      d.rest,
      d.margin,
    ]),
  ];
  const delta = r.margin - b.margin;
  return `<section>
<div class="row"><h2>Lieferbedingungen</h2>${btn("Zurücksetzen", "resetPlan", "link")}</div><p>${E(state.query.item)} · Regulär ${eur(f.price)} · Einkauf ${eur(last.cost)} · Haltbarkeit ${last.life} Tage · Elastizität ${num(f.elastic, 2)} (${f.estimated ? "geschätzt, keine Kausalaussage" : "Annahme"}) · ${plus(last.day, 1) === state.query.asof ? "Bestand vom " + last.day : "Daten bis " + last.day + " · Startbestand bei Lücke auf null gesetzt. Bitte prüfen."}</p>
<form id="plan"><div class="form">${inputs.map(([k, l, v]) => field(k, l, p[k] ?? v, "number", 'required step="any"')).join("")}</div>${table(
    ["Datum", "Verkauf", "Anlieferung erlaubt", "Manuelle Menge"],
    f.days.map((d, i) => [
      d.day,
      `<input type="checkbox" id="open${i}" ${d.active ? "checked" : ""}>`,
      `<input type="checkbox" id="allow${i}" ${p.allowed?.[i] === false ? "" : "checked"}>`,
      `<input type="number" min="0" id="manual${i}" value="${r.days[i].delivery}" style="width:95px">`,
    ]),
  )}<p>Vorlauf 0–6 Tage, Abstand 1–7 Tage, Preisänderung ±25 %. Der Vorschlag sucht nach hohem Ertrag mit einem Abschlag für geringe Sicherheitsbestände.</p>
<div class="actions"><button class="primary" type="submit">Plan optimieren</button><button type="submit" value="manual">Manuell berechnen</button></div></form></section>
 <div id="result" class="grid">${card("Ertrag", eur(r.margin), eur(delta) + " zur Basis", "wallet")}${card("Bestellwert", eur(r.spent), "inkl. Lieferung", "truck")}${card("Sicherheitsbestand", r.safety, "Meldebestand " + r.reorder, "shield")}${card("Fehlmenge", r.missing, r.missing ? "⚠ Bestand prüfen" : "Bedarf gedeckt", "package")}</div>
 <section>
<div class="row"><h2>${p.manual ? "Manueller Plan" : "Bestellvorschlag"} · ${eur(r.unit)} je Stück</h2>${btn("Szenario speichern", "savePlan", "primary")}</div>${table(
    state.report[0],
    state.report.slice(1).map((a) => [...a.slice(0, -1), eur(a.at(-1))]),
  )}<p>Ertrag nach Einkauf verkaufter und abgeschriebener Ware sowie Lieferkosten. Restware behält ihren Wert. Begrenzte Suche ohne Optimalitätsgarantie.</p>
</section>
 <section><h2>Szenarien im Vergleich</h2>
<p>Basis mit Standardwerten und aktuellem Verkaufskalender. Gespeicherte Werte sind Momentaufnahmen.</p>${table(
    [
      "Plan",
      "Lieferung",
      "Umsatz",
      "Absatz",
      "Fehlmenge",
      "Abschrift",
      "Ertrag",
    ],
    [
      ["Basis", b],
      ["Aktuell", r],
      ...state.plans.map((x, i) => [
        btn(E(x.title), "restore:" + i, "link"),
        x.data.r,
      ]),
    ].map(([n, v]) => [
      n,
      v.delivery,
      eur(v.revenue),
      v.sold,
      v.missing,
      v.waste,
      eur(v.margin),
    ]),
  )}</section>`;
}
