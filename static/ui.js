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
  `<button class="${style}" data-action="${action}">${text}</button>`;
const unique = (a) => [...new Set(a)],
  total = (a, k) => a.reduce((s, x) => s + x[k], 0);
function statusText(t) {
  $("status").textContent = t;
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
  if (keys[0] === "sold") {
    const width = 588 / Math.max(1, rows.length - 1);
    rows.forEach((row, i) => {
      if (row.active && row.rest + row.waste === 0)
        svg += `<rect x="${X(i) - width * 0.38}" y="22" width="${width * 0.76}" height="185" fill="var(--orange)" opacity=".13"><title>${row.day} · Ausverkauft</title></rect>`;
    });
  }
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
  return `<div class="actions">${labels.map((l, i) => `<small style="color:${colors[i]}">● ${l}</small>`).join("")}</div><div class="scroll"><svg role="img" aria-label="${labels.join(", ")}" class="chart" viewBox="0 0 ${w} ${h}">${svg}</svg></div>`;
}
export {
  $,
  E,
  num,
  eur,
  pct,
  dt,
  plus,
  pages,
  icons,
  icon,
  draw,
  card,
  table,
  options,
  field,
  btn,
  unique,
  total,
  statusText,
  graph,
};
