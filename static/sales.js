import {
  E,
  num,
  eur,
  pct,
  dt,
  plus,
  card,
  table,
  btn,
  total,
  graph,
} from "./ui.js";
function ranking(state, stores = false, short = false) {
  let list = stores ? state.overview.stores : state.overview.items;
  let heads = [
    stores ? "Filiale" : "Artikel",
    "Absatz",
    "Umsatz €",
    "Rohertrag €",
    "Abschriften",
    "Ausverkaufstage",
    "Verfügbarkeit %",
    "Umschlag",
    "Klasse",
  ];
  let rows = list.map((r) => [
    r.name,
    r.sold,
    r.revenue,
    r.margin,
    r.waste,
    r.outs,
    r.availability,
    r.turn,
    r.cls,
  ]);
  if (!short) state.report = [heads, ...rows];
  return table(
    short ? heads.slice(0, 7) : heads,
    rows
      .slice(0, short ? 5 : rows.length)
      .map(([name, s, r, m, w, out, a, t, c], i) =>
        [
          btn(E(name), (stores ? "store:" : "item:") + i, "link"),
          num(s),
          eur(r),
          eur(m),
          num(w),
          `<span class="pill ${out >= 5 ? "warn" : ""}">${out}</span>`,
          pct(a),
          num(t, 2),
          `<b>${c}</b>`,
        ].slice(0, short ? 7 : 9),
      ),
  );
}
function weekStrip(days) {
  const peak = Math.max(1, ...days.map((day) => day.demand));
  return `<div class="week">${days.map((day) => `<div title="${day.day}"><b>${day.demand}</b><i style="height:${Math.round((42 * day.demand) / peak)}px"></i>${new Date(day.day).toLocaleDateString("de-DE", { weekday: "short", timeZone: "UTC" })}</div>`).join("")}</div>`;
}
export function overview(state) {
  let r = state.overview.items.find((x) => x.name === state.query.item),
    d = state.overview.rows;
  let trend = state.overview.prev
    ? pct(100 * (r.sold / state.overview.prev - 1)) + " zur Vorperiode"
    : "Kein Vorvergleich";
  state.report = [
    [
      "Datum",
      "Anfang",
      "Lieferung",
      "Absatz",
      "Abschrift",
      "Ende",
      "Preis",
      "Einkauf",
      "Haltbarkeit",
      "Aktion",
      "Offen",
    ],
    ...d.map((x) => [
      x.day,
      x.opening,
      x.delivery,
      x.sold,
      x.waste,
      x.rest,
      x.price,
      x.cost,
      x.life,
      x.promo,
      x.active,
    ]),
  ];
  let tiles = `<div class="grid">${card("Absatz", num(r.sold), trend, "shopping-basket")}${card("Umsatz", eur(r.revenue), "inkl. Aktionspreise", "wallet")}${card("Verfügbarkeit", pct(r.availability), r.outs + " Ausverkaufstage", "package-check")}${card(
    "Abschriften",
    num(r.waste) + " Stk.",
    eur(
      total(
        d.map((x) => ({ v: x.waste * x.cost })),
        "v",
      ),
    ) + " Einkaufswert",
    "package-minus",
  )}</div>`;
  if (state.page === 1)
    return `<section><h2>Sortiment in ${E(state.query.shop)}</h2>
<p>Nach Umsatz sortiert · Verfügbarkeit am Tagesende vor Abschriften</p>${ranking(state)}</section>`;
  if (state.page === 2)
    return (
      tiles +
      `<section><h2>${E(state.query.item)} · Bestand und Absatz</h2>${graph(d, ["sold", "rest", "waste"], ["Verkauft", "Endbestand", "Abschriften"])}</section>
<section><h2>Tagesbilanz · Umschlag ${num(r.turn, 2)} · Rohertrag ${eur(r.margin)}</h2>${table(state.report[0], state.report.slice(1).reverse())}</section>`
    );
  const f = state.forecast?.f,
    join = f && plus(d.at(-1).day, 1) === state.query.asof;
  let data = join
    ? [...d.slice(0, -1), { ...d.at(-1), demand: d.at(-1).sold }, ...f.days]
    : d;
  return (
    tiles +
    `<div class="split">
<section>
<div class="row"><h2>Verkauf & Bedarf</h2><span class="pill">Stück pro Tag</span></div><p>Farbige Streifen markieren Tage ohne Restbestand vor Abschriften.</p>${graph(data, join ? ["sold", "demand"] : ["sold"], join ? ["Absatz", "Prognose"] : ["Absatz"])}</section>
<section class="hero"><div><small>BEDARF · ${dt(state.query.asof)} – ${dt(plus(state.query.asof, 6))}</small><div class="value">${f ? num(total(f.days, "demand")) + " Stk." : "–"}</div><h2>${E(state.query.item)} · ${E(state.query.shop)}</h2>
<p>${f ? f.selected + " · " + f.n + " Trainingstage" : "Zu wenig vergleichbare Daten"}</p>
</div>${f ? weekStrip(f.days) : ""}${btn("Bestellung planen →", "page:4")}</section></div>
<section>
<div class="row"><h2>Umsatzstärkste Artikel</h2>${btn("Alle Artikel →", "page:1", "link")}</div>${ranking(state, false, true)}</section>`
  );
}
export function comparison(state) {
  const coords = [
    [9.94, 49.79],
    [11.08, 49.45],
    [11.42, 48.76],
    [11.58, 48.14],
    [12.1, 49.02],
    [10.9, 48.37],
    [10.89, 49.89],
    [11.58, 49.94],
    [10.99, 49.48],
    [13.46, 48.57],
    [12.15, 48.54],
    [11, 49.6],
    [10.96, 50.26],
    [11.92, 50.32],
    [10.57, 49.3],
    [9.94, 49.75],
    [11.16, 49.45],
    [11.46, 48.15],
    [11.42, 48.81],
    [12.1, 48.98],
  ];
  const xy = ([x, y]) => [(x - 8.8) * 110, (50.65 - y) * 162];
  let map = `<svg viewBox="0 0 570 560" class="map"><polygon points="${state.boundary.coordinates[0].map(xy).join(" ")}" fill="var(--soft)" stroke="var(--green)"/>`;
  let occupied = [];
  state.overview.stores.forEach((r, i) => {
    let j = state.catalog.stores.indexOf(r.name);
    if (j < 0) return;
    let [x, y] = xy(coords[j]),
      a = x,
      b = y;
    while (occupied.some(([u, v]) => Math.hypot(u - x, v - y) < 30)) y += 30;
    occupied.push([x, y]);
    map += `<g data-action="store:${i}" role="button" tabindex="0"><title>${E(r.name)} · ${r.outs} Ausverkaufstage</title><path d="M${a} ${b}L${x} ${y}" stroke="var(--sub)"/><circle cx="${x}" cy="${y}" r="14" fill="${r.outs >= 5 ? "#b65020" : "#097869"}"/><text x="${x}" y="${y + 4}" text-anchor="middle" style="fill:white">${i + 1}</text></g>`;
  });
  return `<div class="split">
<section><h2>Bayern · ${E(state.query.item)}</h2>
<p>Orange ab fünf Ausverkaufstagen. Nahe Marker sind versetzt. Nur bekannte Standorte erscheinen auf der Karte.</p>${map}</svg><small>Grenze · GIS-DATA / deutschlandGeoJSON</small></section>
<section><h2>Ausverkaufstage</h2>${table(
    ["Standort", "Tage"],
    state.overview.stores.map((r, i) => [
      btn(i + 1 + ". " + E(r.name), "store:" + i, "link"),
      r.outs,
    ]),
  )}</section></div>
<section><h2>Filialen im Vergleich</h2>${ranking(state, true)}</section>`;
}
export function matrix(state) {
  return `<section><h2>Umsatz und Absatzschwankung</h2>
<p>A bis 80 %, B bis 95 %, C Rest nach kumuliertem Umsatz vor dem Artikel. X bis 25 %, Y bis 50 %, Z darüber nach Variationskoeffizient an Öffnungstagen. Ohne Absatz entfällt die XYZ-Klasse.</p>
<div class="matrix">${["AX", "AY", "AZ", "BX", "BY", "BZ", "CX", "CY", "CZ"]
    .map(
      (c, j) => `<div><h2>${c}</h2>
<p>${["Eng disponieren", "Saison prüfen", "Täglich prüfen", "Regelmäßig bestellen", "Puffer prüfen", "Aktionen prüfen", "Sammelbestellung", "Kleine Lose", "Auf Bedarf"][j]}</p>${state.overview.items.map((r, i) => (r.cls === c ? btn(E(r.name), "item:" + i, "link") : "")).join("")}</div>`,
    )
    .join("")}</div></section>
<section>${ranking(state)}</section>`;
}
