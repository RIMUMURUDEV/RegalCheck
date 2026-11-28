const $ = (id) => document.getElementById(id),
  E = (x) =>
    String(x ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const num = (n, k = 0) =>
  n == null
    ? "–"
    : n.toLocaleString("de-DE", {
        maximumFractionDigits: k,
        minimumFractionDigits: k,
      });
const eur = (n) => num(n, 2) + " €",
  pct = (n) => (n == null ? "–" : num(n, 1) + " %"),
  dt = (d) => d.slice(8) + "." + d.slice(5, 7) + ".",
  plus = (d, n) =>
    new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);
const pages = [
  "Dashboard",
  "Filialübersicht",
  "Produktanalyse",
  "Filialvergleich",
  "Bestellplanung",
  "Modellvergleich",
  "ABC-XYZ-Analyse",
  "Datenqualität",
  "Datenimport",
  "Berichte",
  "Einstellungen",
];
const icons = [
  "layout-dashboard",
  "store",
  "package",
  "map",
  "truck",
  "chart-no-axes-combined",
  "grid-3x3",
  "shield-check",
  "file-up",
  "files",
  "settings-2",
];
const icon = (x) => `<i data-lucide="${x}"></i>`,
  draw = () => lucide.createIcons();
let q = JSON.parse(localStorage.regal || "null") || {
    source: "Demo",
    shop: "Würzburg",
    item: "Vollmilch",
  },
  cat,
  o,
  F,
  page = 0,
  seq = 0,
  report = [],
  geo,
  saved = [],
  caseData;
const card = (label, x, sub, i) =>
  `<div class="tile"><div class="klabel">${label}${icon(i)}</div><div class="value">${x}</div><small>${sub}</small></div>`;
const table = (heads, rows) =>
  `<div class="scroll"><table><thead><tr>${heads.map((h) => "<th>" + h + "</th>").join("")}</tr></thead><tbody>${rows.map((r) => "<tr>" + r.map((x) => "<td>" + x + "</td>").join("") + "</tr>").join("")}</tbody></table></div>`;
const options = (a, v) =>
  a
    .map((x) => `<option ${x === v ? "selected" : ""}>${E(x)}</option>`)
    .join("");
const field = (name, label, value, type = "number", attrs = "") =>
  `<label>${label}<input id="${name}" type="${type}" value="${E(value)}" ${attrs}></label>`;
const btn = (text, action, style = "") =>
  `<button class="${style}" onclick="${action}">${text}</button>`;
const unique = (a) => [...new Set(a)],
  total = (a, k) => a.reduce((s, x) => s + x[k], 0);
function statusText(t) {
  $("status").textContent = t;
}
async function api(path, body = q) {
  const r = await fetch("/api/" + path, {
    method: "POST",
    headers: {
      "X-Regal": "local",
      ...(body instanceof FormData
        ? {}
        : { "Content-Type": "application/json" }),
    },
    body: body instanceof FormData ? body : JSON.stringify(body),
  });
  if (!r.ok)
    throw Error(
      (await r.json().catch(() => ({}))).error || "Anfrage prüfen (max. 25 MB)",
    );
  return path === "export" ? r.blob() : r.json();
}
window.onunhandledrejection = (e) => statusText(e.reason.message);
function theme() {
  document.body.classList.toggle("dark", localStorage.dark === "1");
  $("theme").innerHTML = icon(localStorage.dark === "1" ? "sun" : "moon");
  draw();
}
$("theme").onclick = () => {
  localStorage.dark = localStorage.dark === "1" ? "0" : "1";
  theme();
};
function filters(reset = false) {
  const shops = unique(cat.pairs.map((r) => r.shop));
  if (!shops.includes(q.shop)) q.shop = shops[0];
  const items = cat.pairs.filter((x) => x.shop === q.shop).map((x) => x.item);
  if (!items.includes(q.item)) {
    q.item = items[0];
    reset = true;
  }
  const pair = cat.pairs.find((x) => x.shop === q.shop && x.item === q.item);
  if (reset || !q.end || q.end < pair.first || q.start > pair.last) {
    q.end = pair.last;
    q.start = plus(pair.last, -Math.min(27, pair.n - 1));
    q.asof = plus(pair.last, 1);
  }
  const select = (key, label, a) =>
    `<label>${label}<select id="${key}">${options(a, q[key])}</select></label>`;
  $("filters").innerHTML =
    select("source", "Datensatz", cat.sources) +
    select("shop", "Filiale", shops) +
    field(
      "item",
      "Artikel suchen",
      q.item,
      "text",
      'list="products" autocomplete="off" onfocus="this.select()"',
    ) +
    `<datalist id="products">${options(items)}</datalist>` +
    field("start", "Von", q.start, "date") +
    field("end", "Bis", q.end, "date") +
    field("asof", "Prognose ab", q.asof, "date");
  $("filters").onchange = async (e) => {
    const k = e.target.id,
      v = e.target.value;
    if (k === "item" && !items.includes(v)) {
      e.target.value=q.item;
      statusText("Artikel aus der Liste wählen");
      return;
    }
    if (!v) return;
    q[k] = v;
    if (k === "source") {
      q = { source: v };
      await boot();
      return;
    }
    if (k === "end") q.asof = plus(v, 1);
    if ((k==="end" || k==="start") && q.start>q.end){
      statusText("Das Startdatum liegt nach dem Enddatum.");
      $("download").disabled=true;
      return;
    }
    delete q.params;
    delete q.calendar;
    if (k === "shop" || k === "item") filters();
    go(page);
  };
  localStorage.regal = JSON.stringify(q);
}
function graph(rows, keys, labels) {
  const w = 650,
    h = 240,
    colors = [
      "var(--green)",
      "var(--orange)",
      "var(--blue)",
      "#ab68c7",
      "#719220",
    ];
  const max = Math.max(1, ...rows.flatMap((r) => keys.map((k) => r[k] || 0))),
    top = Math.ceil(max / 4) * 4;
  const X = (i) => 42 + (i * 588) / Math.max(1, rows.length - 1),
    Y = (v) => 207 - (v / top) * 182;
  let svg = "";
  for (let i = 0; i < 5; i++)
    svg += `<path d="M42 ${Y((i * top) / 4)}H630" stroke="var(--line)"/><text x="34" y="${Y((i * top) / 4) + 4}" text-anchor="end">${num((i * top) / 4)}</text>`;
  rows.forEach((r, i) => {
    if (i % Math.ceil(rows.length / 6) === 0)
      svg += `<text x="${X(i)}" y="232" text-anchor="middle">${dt(r.day)}</text>`;
  });
  keys.forEach((k, j) => {
    let a = rows
      .map((r, i) => [X(i), Y(r[k]), r])
      .filter((t) => t[2][k] != null);
    if (!a.length) return;
    const pts = a.map(([x, y]) => x + "," + y).join(" ");
    if (!j)
      svg += `<polygon points="${a[0][0]},207 ${pts} ${a.at(-1)[0]},207" fill="var(--green)" opacity=".09"/>`;
    svg += `<polyline points="${pts}" stroke="${colors[j]}" stroke-width="2.5" ${j ? 'stroke-dasharray="6 3"' : ""} fill="none"/>`;
    svg += a
      .map(
        ([x, y, r]) =>
          `<circle cx="${x}" cy="${y}" r="${a.length > 80 ? 1.7 : 3.3}" fill="${colors[j]}"><title>${r.day} · ${labels[j]} · ${r[k]} Stk.</title></circle>`,
      )
      .join("");
  });
  return `<div class="actions">${labels.map((l, i) => `<small style="color:${colors[i]}">● ${l}</small>`).join("")}</div><div class="scroll"><svg class="chart" viewBox="0 0 ${w} ${h}">${svg}</svg></div>`;
}
function choose(i, stores = false) {
  if (stores) q.shop = o.stores[i].name;
  else q.item = o.items[i].name;
  delete q.params;
  delete q.calendar;
  go(0);
}
function ranking(stores = false, short = false) {
  let list = stores ? o.stores : o.items;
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
  if (!short) report = [heads, ...rows];
  return table(
    short ? heads.slice(0, 7) : heads,
    rows
      .slice(0, short ? 5 : rows.length)
      .map(([name, s, r, m, w, out, a, t, c], i) =>
        [
          btn(E(name), "choose(" + i + "," + stores + ")", "link"),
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
function overview() {
  let r = o.items.find((x) => x.name === q.item),
    d = o.rows;
  let trend = o.prev
    ? pct(100 * (r.sold / o.prev - 1)) + " zur Vorperiode"
    : "Kein Vorvergleich";
  report = [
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
  if (page === 1)
    return `<section><h2>Sortiment in ${E(q.shop)}</h2><p>Nach Umsatz sortiert · Verfügbarkeit am Tagesende vor Abschriften</p>${ranking()}</section>`;
  if (page === 2)
    return (
      tiles +
      `<section><h2>${E(q.item)} · Bestand und Absatz</h2>${graph(d, ["sold", "rest", "waste"], ["Verkauft", "Endbestand", "Abschriften"])}</section><section><h2>Tagesbilanz · Umschlag ${num(r.turn, 2)} · Rohertrag ${eur(r.margin)}</h2>${table(report[0], report.slice(1).reverse())}</section>`
    );
  const f = F?.f,
    join = f && plus(d.at(-1).day, 1) === q.asof;
  let data = join
    ? [...d.slice(0, -1), { ...d.at(-1), demand: d.at(-1).sold }, ...f.days]
    : d;
  return (
    tiles +
    `<div class="split"><section><div class="row"><h2>Absatzverlauf</h2><span class="pill">Stück pro Tag</span></div>${graph(data, join ? ["sold", "demand"] : ["sold"], join ? ["Absatz", "Prognose"] : ["Absatz"])}</section><section class="hero"><div><small>BEDARF · ${dt(q.asof)} – ${dt(plus(q.asof, 6))}</small><div class="value">${f ? num(total(f.days, "demand")) + " Stk." : "–"}</div><h2>${E(q.item)} · ${E(q.shop)}</h2><p>${f ? f.selected + " · " + f.n + " Trainingstage" : "Zu wenig vergleichbare Daten"}</p></div>${btn("Bestellung planen →", "go(4)")}</section></div><section><div class="row"><h2>Umsatzstärkste Artikel</h2>${btn("Alle Artikel →", "go(1)", "link")}</div>${ranking(false, true)}</section>`
  );
}
function comparison() {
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
  let map = `<svg viewBox="0 0 570 560" class="map"><polygon points="${geo.coordinates[0].map(xy).join(" ")}" fill="var(--soft)" stroke="var(--green)"/>`;
  let occupied = [];
  o.stores.forEach((r, i) => {
    let j = cat.stores.indexOf(r.name);
    if (j < 0) return;
    let [x, y] = xy(coords[j]),
      a = x,
      b = y;
    while (occupied.some(([u, v]) => Math.hypot(u - x, v - y) < 30)) y += 30;
    occupied.push([x, y]);
    map += `<g onclick="choose(${i},true)" tabindex="0" onkeydown="if(event.key==='Enter')choose(${i},true)"><title>${E(r.name)} · ${r.outs} Ausverkaufstage</title><path d="M${a} ${b}L${x} ${y}" stroke="var(--sub)"/><circle cx="${x}" cy="${y}" r="14" fill="${r.outs >= 5 ? "#b65020" : "#097869"}"/><text x="${x}" y="${y + 4}" text-anchor="middle" style="fill:white">${i + 1}</text></g>`;
  });
  return `<div class="split"><section><h2>Bayern · ${E(q.item)}</h2><p>Orange ab fünf Ausverkaufstagen. Nahe Marker sind versetzt. Nur bekannte Standorte erscheinen auf der Karte.</p>${map}</svg><small>Grenze · GIS-DATA / deutschlandGeoJSON</small></section><section><h2>Ausverkaufstage</h2>${table(
    ["Standort", "Tage"],
    o.stores.map((r, i) => [
      btn(i + 1 + ". " + E(r.name), "choose(" + i + ",true)", "link"),
      r.outs,
    ]),
  )}</section></div><section><h2>Filialen im Vergleich</h2>${ranking(true)}</section>`;
}
function matrix() {
  return `<section><h2>Umsatz und Absatzschwankung</h2><p>A bis 80 %, B bis 95 %, C Rest nach kumuliertem Umsatz vor dem Artikel. X bis 25 %, Y bis 50 %, Z darüber nach Variationskoeffizient an Öffnungstagen. Ohne Absatz entfällt die XYZ-Klasse.</p><div class="matrix">${["AX", "AY", "AZ", "BX", "BY", "BZ", "CX", "CY", "CZ"].map((c, j) => `<div><h2>${c}</h2><p>${["Eng disponieren", "Saison prüfen", "Täglich prüfen", "Regelmäßig bestellen", "Puffer prüfen", "Aktionen prüfen", "Sammelbestellung", "Kleine Lose", "Auf Bedarf"][j]}</p>${o.items.map((r, i) => (r.cls === c ? btn(E(r.name), "choose(" + i + ")", "link") : "")).join("")}</div>`).join("")}</div></section><section>${ranking()}</section>`;
}
function models() {
  const f = F.f,
    h = ["Modell", "MAE", "RMSE", "WAPE %", "Bias", "90 % |Fehler|"];
  report = [
    h,
    ...f.scores.map((x) => [x.name, x.mae, x.rmse, x.wape, x.bias, x.width]),
  ];
  const names = f.scores.map((x) => x.name);
  return `<section><div class="row"><h2>Rollender Rücktest</h2><select onchange="q.model=this.value;delete q.params;go(5)">${options(["Automatisch", ...names], q.model)}</select></div><p>${f.folds} Testwochen · ${f.tests.length} auswertbare Tage · ${f.n} Trainingstage für die Planung. Automatische Auswahl nach kleinstem MAE. Positive Abweichung bedeutet Überschätzung.</p>${
    f.tests.length
      ? graph(f.tests, ["actual", ...names], ["Ist", ...names]) +
        table(
          h,
          report
            .slice(1)
            .map(([m, ...v]) => [
              m === f.best ? "★ " + m : m,
              ...v.map((x) => num(x, 2)),
            ]),
        )
      : "Für einen Rücktest fehlen Vergleichstage. Mittelwert als Ersatz."
  }</section><section><h2>Sieben Tage · ${f.selected}</h2><p>Spanne aus dem 90. Perzentil der absoluten Testfehler. Keine garantierte Deckung. Tage mit Aktion oder Ausverkauf sind vom Absatztraining ausgeschlossen.</p>${table(
    ["Datum", "Bedarf", "Untergrenze", "Obergrenze"],
    f.days.map((d) => [d.day, d.demand, d.low ?? "–", d.high ?? "–"]),
  )}</section>`;
}
function planner() {
  const { f, last, base: b, result: r } = F,
    p = q.params || {};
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
  report = [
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
  return `<section><div class="row"><h2>Lieferbedingungen</h2>${btn("Zurücksetzen", "delete q.params;delete q.calendar;go(4)", "link")}</div><p>${E(q.item)} · Regulär ${eur(f.price)} · Einkauf ${eur(last.cost)} · Haltbarkeit ${last.life} Tage · Elastizität ${num(f.elastic, 2)} (${f.estimated ? "geschätzt, keine Kausalaussage" : "Annahme"}) · ${plus(last.day,1)===q.asof?'Bestand vom '+last.day:'Daten bis '+last.day+' · Startbestand bei Lücke auf null gesetzt. Bitte prüfen.'}</p><form id="plan"><div class="form">${inputs.map(([k, l, v]) => field(k, l, p[k] ?? v, "number", 'required step="any"')).join("")}</div>${table(
    ["Datum", "Verkauf", "Anlieferung erlaubt", "Manuelle Menge"],
    f.days.map((d, i) => [
      d.day,
      `<input type="checkbox" id="open${i}" ${d.active ? "checked" : ""}>`,
      `<input type="checkbox" id="allow${i}" ${p.allowed?.[i] === false ? "" : "checked"}>`,
      `<input type="number" min="0" id="manual${i}" value="${r.days[i].delivery}" style="width:95px">`,
    ]),
  )}<p>Vorlauf 0–6 Tage, Abstand 1–7 Tage, Preisänderung ±25 %. Der Vorschlag sucht nach hohem Ertrag mit einem Abschlag für geringe Sicherheitsbestände.</p><div class="actions"><button class="primary" type="submit">Plan optimieren</button><button type="submit" value="manual">Manuell berechnen</button></div></form></section>
 <div id="result" class="grid">${card("Ertrag", eur(r.margin), eur(delta) + " zur Basis", "wallet")}${card("Bestellwert", eur(r.spent), "inkl. Lieferung", "truck")}${card("Sicherheitsbestand", r.safety, "Meldebestand " + r.reorder, "shield")}${card("Fehlmenge", r.missing, r.missing ? "⚠ Bestand prüfen" : "Bedarf gedeckt", "package")}</div>
 <section><div class="row"><h2>${p.manual ? "Manueller Plan" : "Bestellvorschlag"} · ${eur(r.unit)} je Stück</h2>${btn("Szenario speichern", "savePlan()", "primary")}</div>${table(
   report[0],
   report.slice(1).map((a) => [...a.slice(0, -1), eur(a.at(-1))]),
 )}<p>Ertrag nach Einkauf verkaufter und abgeschriebener Ware sowie Lieferkosten. Restware behält ihren Wert. Begrenzte Suche ohne Optimalitätsgarantie.</p></section>
 <section><h2>Szenarien im Vergleich</h2><p>Basis mit Standardwerten und aktuellem Verkaufskalender. Gespeicherte Werte sind Momentaufnahmen.</p>${table(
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
     ...saved.map((x, i) => [
       btn(E(x.title), "restore(" + i + ")", "link"),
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
function runPlan(e) {
  e.preventDefault();
  let params = {},
    calendar = {};
  for (let el of $("plan").querySelectorAll(".form input"))
    params[el.id] = +el.value;
  params.allowed = F.f.days.map((d, i) => {
    calendar[d.day] = $("open" + i).checked;
    return $("allow" + i).checked;
  });
  if (e.submitter.value === "manual")
    params.manual = F.f.days.map((_, i) => +$("manual" + i).value);
  go(4, { ...q, params, calendar }, true);
}
async function savePlan() {
  const title = prompt(
    "Szenarioname",
    q.shop + " · " + q.item + " · " + q.asof,
  );
  if (!title) return;
  await api("save", { title, data: { q, r: F.result } });
  go(4, q, true);
}
async function restore(i) {
  q = saved[i].data.q;
  page = 4;
  await boot();
}
function quality() {
  const a = o.rows,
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
  report = [["Datum", "Prüfhinweis"], ...issues];
  return `<section><h2>${a.length} Tagesbilanzen · ${issues.length} Hinweise</h2><p>Beim Import werden negative Werte, Duplikate, Lücken und fehlerhafte Bestandsbewegungen zurückgewiesen. Ausverkauf und Nullabsatz sind Prüfsignale.</p>${table(report[0], issues)}</section><section><h2>Importprotokoll</h2>${table(
    ["Datensatz", "Zeilen", "Zeit (UTC)"],
    cat.logs.map((x) => [E(x.source), x.count, x.created]),
  )}</section>`;
}
function importView() {
  return `<section><h2>Verkaufsdaten einlesen</h2><p>CSV mit Komma, Semikolon oder Tabulator oder erste Tabelle einer XLSX-Datei. Maximal 25 MB und 300.000 Zeilen. Spaltennamen wie im Beispiel. Tagesdaten je Filiale und Artikel lückenlos einschließlich Schließtagen. Datum im Format TT.MM.JJJJ oder JJJJ-MM-TT.</p><form id="upload"><div class="form">${field("dataset", "Datensatz", "Eigene Daten", "text", 'required maxlength="60"')}${field("file", "Datei", "", "file", 'accept=".csv,.xlsx" required')}</div><div class="actions"><button class="primary">Importieren</button><a class="btn" href="/template">Beispiel-CSV herunterladen</a></div></form></section><section><h2>Regeln für Folgeimporte</h2><p>Gleicher Name ergänzt neue Tage oder Artikel. Vorhandene Tage bleiben unverändert. Bei einem Fehler wird der gesamte Import verworfen. Demo bleibt getrennt.</p><p>Anfang + Lieferung = Absatz + Abschrift + Ende. Aktion und Offen als 0 oder 1. Preis und Einkauf in Euro, Haltbarkeit in Kalendertagen. Die Spalte Ende enthält den Bestand nach Abschriften.</p></section>`;
}
async function upload(e) {
  e.preventDefault();
  let body = new FormData();
  body.append("file", $("file").files[0]);
  body.append("source", $("dataset").value);
  statusText("Prüfe Daten …");
  const res = await api("import", body);
  q = { source: res.source };
  page = 7;
  await boot();
  statusText(res.count + " Zeilen übernommen");
}
function reports() {
  report = [
    ["Markt", "Absatz", "Rest", "Leer ab", "Leere Stunden", "Basis", "Hinweis"],
    ...caseData.map((r) => [
      r.markt,
      r.absatz,
      r.rest,
      r.leer_ab ?? "–",
      r.leere_stunden,
      r.basis,
      r.hinweis,
    ]),
  ];
  return `<section><h2>Auswertung exportieren</h2><p>Auf jeder Analyseseite enthält „Export“ die jeweilige Datentabelle. Die Druckansicht enthält auch die sichtbaren Diagramme.</p><div class="actions">${[0, 1, 3, 4, 5, 6, 7].map((i) => btn(pages[i], "go(" + i + ")")).join("")}</div></section><section><h2>Fallstudie · Halber Absatz, halbe Bestellung?</h2><p>Separater Beispieldatensatz vom 12.12.2026 · stündliche Bestände aus Python und SQLite</p>${table(report[0], report.slice(1))}<p>Markt A hatte ab 12 Uhr keinen Bestand. Markt B meldete noch 36 Packungen. Gleiche Verkaufszahlen führen zu unterschiedlichen Prüfaufträgen.</p><div class="actions"><a class="btn" href="/fallstudie" target="_blank">PDF lesen</a><a class="btn primary" href="/static/vortrag.html" target="_blank">Präsentation starten</a></div></section>`;
}
function settings() {
  return `<section><h2>Lokaler Arbeitsplatz</h2><p>Filter und Farbschema bleiben in diesem Browser gespeichert. Importe und Szenarien liegen in regal.sqlite. Die Demo wird beim ersten Start für die 730 vorhergehenden Tage erzeugt und bleibt reproduzierbar in der Datenbank.</p><div class="actions">${btn("Farbschema wechseln", "$('theme').click()")}${btn("Demo öffnen", "q={source:'Demo',shop:'Würzburg',item:'Vollmilch'};page=0;boot()")}</div></section><section><h2>Gespeicherte Pläne</h2>${table(
    ["Szenario", "Datensatz", "Filiale", "Artikel", "Start"],
    saved.map(({ title, data: { q: a } }, i) => [
      btn(E(title), "restore(" + i + ")", "link"),
      E(a.source),
      E(a.shop),
      E(a.item),
      a.asof,
    ]),
  )}</section>`;
}
function dialog() {
  $("dialogBody").innerHTML =
    `<h2>${pages[page]}</h2><p>${report.length - 1} Datenzeilen · ${page === 9 ? "Fallstudie" : E(q.shop) + " / " + E(q.item)}</p><div class="actions">${["csv", "xlsx", "pdf"].map((x) => btn(x.toUpperCase(), "downloadFile('" + x + "')")).join("")}${btn("Drucken", "modal.close();window.print()")}</div>`;
  $("modal").showModal();
}
async function downloadFile(fmt) {
  const context =
    page === 9
      ? "Fallstudie · 12.12.2026"
      : unique([
          q.source,
          page === 3 ? "Alle Filialen" : q.shop,
          [1, 6].includes(page) ? "Sortiment" : q.item,
          [4, 5].includes(page)
            ? "Prognose ab " + q.asof
            : q.start + " bis " + q.end,
        ]).join(" · ");
  let blob = await api("export", {
    title: pages[page],
    context,
    rows: report,
    fmt,
  });
  let a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "RegalCheck_" + pages[page] + "." + fmt;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  $("modal").close();
}
$("download").onclick = dialog;
async function go(n, next = q, scroll = false) {
  const id = ++seq;
  if (n === 4 && next.params?.manual && next.params.manual.length !== 7)
    delete next.params;
  statusText("Auswertung läuft …");
  $("download").disabled = true;
  const fquery = { ...next };
  if (n !== 4) delete fquery.params;
  try {
    let [overviewData, forecastData, plans] = await Promise.all([
      [0, 1, 2, 3, 6, 7].includes(n) ? api("overview", next) : null,
      [0, 4, 5].includes(n)
        ? api("forecast", fquery).catch((e) => {
            if (n !== 0) throw e;
            return null;
          })
        : null,
      [4, 10].includes(n) ? api("saved") : null,
    ]);
    if (id !== seq) return;
    q = next;
    page = n;
    o = overviewData;
    F = forecastData;
    if (plans)
      saved = plans.filter(
        (x) =>
          n === 10 ||
          ["source", "shop", "item", "asof"].every((k) => x.data.q[k] === q[k]),
      );
    filters();
    $("filters").style.display = [8, 9, 10].includes(n) ? "none" : "grid";
    document.querySelector("h1").textContent = pages[n];
    $("crumb").textContent =
      q.source === "Demo"
        ? "Demodaten · Synthetische Verkäufe"
        : "Lokale Daten · " + q.source;
    document.querySelector("nav").innerHTML = pages
      .map(
        (x, i) =>
          (({ 0: "Übersicht", 4: "Planung & Analyse", 7: "Daten & Berichte" })[
            i
          ]
            ? "<small>" +
              { 0: "Übersicht", 4: "Planung & Analyse", 7: "Daten & Berichte" }[
                i
              ] +
              "</small>"
            : "") +
          btn(icon(icons[i]) + x, "go(" + i + ")", n === i ? "active" : ""),
      )
      .join("");
    report = [];
    $("view").innerHTML = [
      overview,
      overview,
      overview,
      comparison,
      planner,
      models,
      matrix,
      quality,
      importView,
      reports,
      settings,
    ][n]();
    if (n === 4) {
      $("plan").onsubmit = runPlan;
      $("plan").oninput = () => {
        $("download").disabled = true;
        document.querySelector('[onclick="savePlan()"]').disabled = true;
        statusText("Eingaben geändert. Bitte neu berechnen.");
      };
    }
    if (n === 8) $("upload").onsubmit = upload;
    $("download").disabled = !report.length;
    statusText("");
    draw();
    if (scroll) $("result")?.scrollIntoView();
    else window.scrollTo(0, 0);
  } catch (e) {
    if (id === seq) {
      statusText(e.message);
      if (!scroll) {
        $("view").innerHTML = btn(
          "Zurück zum Dashboard",
          "delete q.params;delete q.calendar;filters(true);go(0)",
        );
        document.querySelector("h1").textContent = pages[n];
        page = n;
        filters();
        $("filters").style.display = "grid";
      }
    }
  }
}
async function boot() {
  cat = await api("catalog");
  if (!cat.pairs.length) {
    q = { source: "Demo" };
    cat = await api("catalog");
  }
  filters();
  await go(page);
}
async function start() {
  theme();
  [geo, caseData] = await Promise.all([
    fetch("/static/bayern.json").then((r) => r.json()),
    api("case"),
  ]);
  await boot();
}
start();
