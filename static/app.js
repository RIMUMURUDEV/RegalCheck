import {
  $,
  E,
  plus,
  pages,
  icons,
  icon,
  draw,
  options,
  field,
  btn,
  unique,
  statusText,
} from "./ui.js";
import { overview, matrix, comparison } from "./sales.js";
import { planner, models } from "./orders.js";
import { quality, importView, reports, settings } from "./records.js";
const demoQuery = () => ({
  source: "Demo",
  shop: "Würzburg",
  item: "Vollmilch",
});
const state = {
  query: JSON.parse(localStorage.regal || "null") || demoQuery(),
  page: 0,
  report: [],
  plans: [],
};
let seq = 0;
async function api(path, body = state.query) {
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
  const shops = unique(state.catalog.pairs.map((r) => r.shop));
  if (!shops.includes(state.query.shop)) state.query.shop = shops[0];
  const items = state.catalog.pairs
    .filter((x) => x.shop === state.query.shop)
    .map((x) => x.item);
  if (!items.includes(state.query.item)) {
    state.query.item = items[0];
    reset = true;
  }
  const pair = state.catalog.pairs.find(
    (x) => x.shop === state.query.shop && x.item === state.query.item,
  );
  if (
    reset ||
    !state.query.end ||
    state.query.end < pair.first ||
    state.query.start > pair.last
  ) {
    state.query.end = pair.last;
    state.query.start = plus(pair.last, -Math.min(27, pair.n - 1));
    state.query.asof = plus(pair.last, 1);
  }
  const select = (key, label, a) =>
    `<label>${label}<select id="${key}">${options(a, state.query[key])}</select></label>`;
  $("filters").innerHTML =
    select("source", "Datensatz", state.catalog.sources) +
    select("shop", "Filiale", shops) +
    field(
      "item",
      "Artikel suchen",
      state.query.item,
      "text",
      'list="products" autocomplete="off" ',
    ) +
    `<datalist id="products">${options(items)}</datalist>` +
    field("start", "Von", state.query.start, "date") +
    field("end", "Bis", state.query.end, "date") +
    field("asof", "Prognose ab", state.query.asof, "date");
  $("filters").onchange = async (e) => {
    const k = e.target.id,
      v = e.target.value;
    if (k === "item" && !items.includes(v)) {
      e.target.value = state.query.item;
      statusText("Artikel aus der Liste wählen");
      return;
    }
    if (!v) {
      e.target.value = state.query[k];
      return;
    }
    state.query[k] = v;
    if (k === "source") {
      state.query = { source: v };
      await boot();
      return;
    }
    if (k === "end") state.query.asof = plus(v, 1);
    if ((k === "end" || k === "start") && state.query.start > state.query.end) {
      statusText("Das Startdatum liegt nach dem Enddatum.");
      $("download").disabled = true;
      return;
    }
    resetScenario();
    if (k === "shop" || k === "item") filters();
    go(state.page);
  };
  localStorage.regal = JSON.stringify(state.query);
}
function choose(i, stores = false) {
  if (stores) state.query.shop = state.overview.stores[i].name;
  else state.query.item = state.overview.items[i].name;
  resetScenario();
  go(0);
}
function runPlan(e) {
  e.preventDefault();
  let params = {},
    calendar = {};
  for (let el of $("plan").querySelectorAll(".form input"))
    params[el.id] = +el.value;
  params.allowed = state.forecast.f.days.map((d, i) => {
    calendar[d.day] = $("open" + i).checked;
    return $("allow" + i).checked;
  });
  if (e.submitter.value === "manual")
    params.manual = state.forecast.f.days.map((_, i) => +$("manual" + i).value);
  go(4, { ...state.query, params, calendar }, true);
}
async function savePlan() {
  const title = prompt(
    "Szenarioname",
    state.query.shop + " · " + state.query.item + " · " + state.query.asof,
  );
  if (!title) return;
  await api("save", {
    title,
    data: { q: state.query, r: state.forecast.result },
  });
  go(4, state.query, true);
}
async function restore(i) {
  state.query = state.plans[i].data.q;
  state.page = 4;
  await boot();
}
async function upload(e) {
  e.preventDefault();
  let body = new FormData();
  body.append("file", $("file").files[0]);
  body.append("source", $("dataset").value);
  statusText("Prüfe Daten …");
  const res = await api("import", body);
  state.query = { source: res.source };
  state.page = 7;
  await boot();
  statusText(res.count + " Zeilen übernommen");
}
function dialog() {
  $("dialogBody").innerHTML = `<h2>${pages[state.page]}</h2>
<p>${state.report.length - 1} Datenzeilen · ${state.page === 9 ? "Fallstudie" : E(state.query.shop) + " / " + E(state.query.item)}</p>
<div class="actions">${["csv", "xlsx", "pdf"].map((x) => btn(x.toUpperCase(), "file:" + x)).join("")}${btn("Drucken", "print")}</div>`;
  $("modal").showModal();
}
async function downloadFile(fmt) {
  const context =
    state.page === 9
      ? "Fallstudie · 12.12.2026"
      : unique([
          state.query.source,
          state.page === 3 ? "Alle Filialen" : state.query.shop,
          [1, 6].includes(state.page) ? "Sortiment" : state.query.item,
          [4, 5].includes(state.page)
            ? "Prognose ab " + state.query.asof
            : state.query.start + " bis " + state.query.end,
        ]).join(" · ");
  let blob = await api("export", {
    title: pages[state.page],
    context,
    rows: state.report,
    fmt,
  });
  let a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "RegalCheck_" + pages[state.page] + "." + fmt;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  $("modal").close();
}
$("download").onclick = dialog;
async function go(pageIndex, next = state.query, scroll = false) {
  const id = ++seq;
  if (pageIndex === 4 && next.params?.manual && next.params.manual.length !== 7)
    delete next.params;
  statusText("Auswertung läuft …");
  $("download").disabled = true;
  const fquery = { ...next };
  if (pageIndex !== 4) delete fquery.params;
  try {
    let [overviewData, forecastData, plans] = await Promise.all([
      [0, 1, 2, 3, 6, 7].includes(pageIndex) ? api("overview", next) : null,
      [0, 4, 5].includes(pageIndex)
        ? api("forecast", fquery).catch((e) => {
            if (pageIndex !== 0) throw e;
            return null;
          })
        : null,
      [4, 10].includes(pageIndex) ? api("saved") : null,
    ]);
    if (id !== seq) return;
    state.query = next;
    state.page = pageIndex;
    state.overview = overviewData;
    state.forecast = forecastData;
    if (plans)
      state.plans = plans.filter(
        (x) =>
          pageIndex === 10 ||
          ["source", "shop", "item", "asof"].every(
            (k) => x.data.q[k] === state.query[k],
          ),
      );
    filters();
    $("filters").style.display = [8, 9, 10].includes(pageIndex)
      ? "none"
      : "grid";
    document.querySelector("h1").textContent =
      pageIndex === 0
        ? state.query.shop + " / " + state.query.item
        : pages[pageIndex];
    $("crumb").textContent =
      state.query.source === "Demo"
        ? "Demodaten · Synthetische Verkäufe"
        : "Lokale Daten · " + state.query.source;
    const groups = {
      0: "Übersicht",
      4: "Planung & Analyse",
      7: "Daten & Berichte",
    };
    document.querySelector("nav").innerHTML = pages
      .map((title, index) => {
        const heading = groups[index]
          ? "<small>" + groups[index] + "</small>"
          : "";
        return (
          heading +
          btn(
            icon(icons[index]) + title,
            "page:" + index,
            pageIndex === index ? "active" : "",
          )
        );
      })
      .join("");
    state.report = [];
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
    ][pageIndex](state);
    if (pageIndex === 4) {
      $("plan").onsubmit = runPlan;
      $("plan").oninput = () => {
        $("download").disabled = true;
        document.querySelector('[data-action="savePlan"]').disabled = true;
        statusText("Eingaben geändert. Bitte neu berechnen.");
      };
    }
    if (pageIndex === 8) $("upload").onsubmit = upload;
    $("download").disabled = !state.report.length;
    statusText("");
    draw();
    if (scroll) $("result")?.scrollIntoView();
    else window.scrollTo(0, 0);
  } catch (e) {
    if (id === seq) {
      statusText(e.message);
      if (!scroll) {
        $("view").innerHTML = btn("Zurück zum Dashboard", "resetFilters");
        document.querySelector("h1").textContent =
          pageIndex === 0
            ? state.query.shop + " / " + state.query.item
            : pages[pageIndex];
        state.page = pageIndex;
        filters();
        $("filters").style.display = "grid";
      }
    }
  }
}
async function boot() {
  state.catalog = await api("catalog");
  if (!state.catalog.pairs.length) {
    state.query = { source: "Demo" };
    state.catalog = await api("catalog");
  }
  filters();
  await go(state.page);
}
async function start() {
  theme();
  [state.boundary, state.caseData] = await Promise.all([
    fetch("/static/bayern.json").then((r) => r.json()),
    api("case"),
  ]);
  await boot();
}
function resetScenario() {
  delete state.query.params;
  delete state.query.calendar;
}
const actions = {
  page: (index) => go(Number(index)),
  store: (index) => choose(Number(index), true),
  item: (index) => choose(Number(index)),
  restore: (index) => restore(Number(index)),
  savePlan,
  resetPlan: () => {
    resetScenario();
    go(4);
  },
  resetFilters: () => {
    resetScenario();
    filters(true);
    go(0);
  },
  demo: () => {
    state.query = demoQuery();
    state.page = 0;
    boot();
  },
  theme: () => $("theme").click(),
  file: downloadFile,
  print: () => {
    $("modal").close();
    window.print();
  },
  close: () => $("modal").close(),
};
document.addEventListener("click", (event) => {
  const target = event.target.closest("[data-action]");
  if (!target) return;
  const [action, value] = target.dataset.action.split(":");
  actions[action](value);
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && event.target.matches("g[data-action]"))
    event.target.dispatchEvent(new MouseEvent("click", { bubbles: true }));
});
document.addEventListener("focusin", (event) => {
  if (event.target.id === "item") event.target.select();
});
$("view").addEventListener("change", (event) => {
  if (event.target.id === "modelSelect") {
    state.query.model = event.target.value;
    delete state.query.params;
    go(5);
  }
});
start();
