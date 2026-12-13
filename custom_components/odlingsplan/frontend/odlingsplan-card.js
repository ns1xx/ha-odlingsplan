/* Odlingsplan: card and sidebar panel for Home Assistant. No build step needed. */

const VERSION = "0.4.2";

const STATUS = {
  planned: "Planerad",
  sown: "Sådd",
  planted: "Utplanterad",
  harvested: "Skördad",
};
const PURCHASE = {
  to_buy: "Ska köpas",
  bought: "Köpt",
  not_needed: "Behövs inte",
};
const TABS = {
  plants: "Plantor",
  map: "Karta",
  seeds: "Fröbank",
  water: "Vattna",
  buy: "Inköp",
  history: "Historik",
  settings: "Inställningar",
};
const SOWING = { pre: "Försådd", direct: "Direktsådd" };
const RATINGS = { "": "–", 1: "★☆☆☆☆", 2: "★★☆☆☆", 3: "★★★☆☆", 4: "★★★★☆", 5: "★★★★★" };
const stars = (n) => (n ? "★".repeat(n) + "☆".repeat(5 - n) : "");
const EVENTS = {
  sown: "Sådd",
  emerged: "Uppkomst",
  transplanted: "Omplantering",
  planted: "Utplantering",
  weeded: "Ogräsrensning",
  fertilized: "Gödsling",
  harvested: "Skörd",
  other: "Annat",
};
const cmpText = (a, b) => String(a || "").localeCompare(String(b || ""), "sv", { sensitivity: "base" });
// Empty values go last whatever the direction.
const cmpNum = (a, b, desc = false) =>
  a == null && b == null ? 0 : a == null ? 1 : b == null ? -1 : desc ? b - a : a - b;
const SEED_SORTS = {
  category: { label: "Kategori", cmp: (a, b) => cmpText(a.category || "~", b.category || "~") },
  name: { label: "Gröda A–Ö", cmp: (a, b) => cmpText(a.name, b.name) },
  variety: { label: "Sort A–Ö", cmp: (a, b) => cmpText(a.variety || "~", b.variety || "~") },
  method: { label: "Försådd/direktsådd", cmp: (a, b) => cmpText(a.sowing_method || "~", b.sowing_method || "~") },
  germination: {
    label: "Groningstid",
    cmp: (a, b) => cmpNum(a.germination_days_min ?? a.germination_days_max, b.germination_days_min ?? b.germination_days_max),
  },
  maturity: { label: "Utvecklingstid", cmp: (a, b) => cmpNum(a.days_to_maturity, b.days_to_maturity) },
  rating: { label: "Senaste betyg", cmp: (a, b, c) => cmpNum(c.lastRating(a), c.lastRating(b), true) },
  grown: { label: "Senast odlad", cmp: (a, b, c) => cmpNum(c.lastGrown(a) || null, c.lastGrown(b) || null, true) },
  shop: { label: "Butik", cmp: (a, b) => cmpText(a.shop || "~", b.shop || "~") },
  created: { label: "Senast tillagd", cmp: (a, b) => cmpText(b.created, a.created) },
};
// First couple of sentences of a note, and the rest (shown on "Visa mer").
const splitPreview = (text, sentences = 2, maxChars = 160) => {
  const parts = String(text || "").trim().split(/(?<=[.!?])\s+|\n+/).filter(Boolean);
  let preview = "";
  let i = 0;
  while (i < parts.length && i < sentences && (preview.length === 0 || preview.length + parts[i].length <= maxChars)) {
    preview += (preview ? " " : "") + parts[i];
    i++;
  }
  if (preview.length > maxChars + 60) {
    const cut = preview.lastIndexOf(" ", maxChars);
    return [preview.slice(0, cut > 0 ? cut : maxChars), (preview.slice(cut > 0 ? cut + 1 : maxChars) + " " + parts.slice(i).join(" ")).trim()];
  }
  return [preview, parts.slice(i).join(" ")];
};
const HIST_SORTS = {
  year_desc: { label: "År, nyast först", cmp: (a, b) => b.year - a.year },
  year_asc: { label: "År, äldst först", cmp: (a, b) => a.year - b.year },
  name: { label: "Gröda A–Ö", cmp: (a, b) => cmpText(a.name, b.name) || b.year - a.year },
  variety: { label: "Sort A–Ö", cmp: (a, b) => cmpText(a.variety || "~", b.variety || "~") || b.year - a.year },
  category: { label: "Kategori", cmp: (a, b) => cmpText(a.category || "~", b.category || "~") || b.year - a.year },
  location: { label: "Plats", cmp: (a, b) => cmpText(a.location || "~", b.location || "~") || b.year - a.year },
  rating: { label: "Betyg, bäst först", cmp: (a, b) => cmpNum(a.rating, b.rating, true) },
  harvest: { label: "Skörd, störst först", cmp: (a, b) => cmpNum(a.harvest, b.harvest, true) },
  storage: { label: "Lagring, bäst först", cmp: (a, b) => cmpNum(a.storageRating, b.storageRating, true) },
};
const QTY_UNITS = ["st", "plantor", "m²", "m", "rader", "frön"];
const HARVEST_UNITS = ["kg", "g", "st", "liter", "knippen"];
const thisYear = () => new Date().getFullYear();
const num = (v) => (v === null || v === undefined || v === "" ? "" : String(v).replace(".", ","));
const qtyText = (p) => (p.quantity != null ? `${num(p.quantity)} ${p.quantity_unit || ""}`.trim() : "");
const harvestText = (p) => (p.harvest_amount != null ? `${num(p.harvest_amount)} ${p.harvest_unit || ""}`.trim() : "");
const colorFor = (name) => {
  let h = 0;
  for (const c of String(name)) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `hsl(${h}, 70%, 50%)`;
};

const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const todayIso = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

const daysUntil = (iso) => {
  if (!iso) return null;
  const a = new Date(todayIso() + "T00:00:00");
  const b = new Date(iso + "T00:00:00");
  return Math.round((b - a) / 86400000);
};

const fmtDate = (iso) => {
  if (!iso) return "";
  const d = new Date(iso.length <= 10 ? iso + "T00:00:00" : iso);
  return d.toLocaleDateString("sv-SE", { day: "numeric", month: "short", year: "numeric" });
};

const daysBetween = (a, b) => Math.round((new Date(b + "T00:00:00") - new Date(a + "T00:00:00")) / 86400000);
const fmtShort = (iso) =>
  iso ? new Date(iso + "T00:00:00").toLocaleDateString("sv-SE", { day: "numeric", month: "short" }) : "";

const waterText = (p) => {
  const n = daysUntil(p.next_watering);
  if (n === null) return "";
  if (n < 0) return `Vattna! (${-n} d sen)`;
  if (n === 0) return "Vattna idag";
  if (n === 1) return "Vattna imorgon";
  return `Vattna om ${n} d`;
};

const STYLE = `
  :host { display: block; }
  .wrap { padding: 16px; }
  :host([panel]) .wrap { max-width: 1100px; margin: 0 auto; }
  .toolbar { display: flex; align-items: center; gap: 8px; height: 56px; padding: 0 12px;
    background: var(--app-header-background-color, var(--primary-color)); color: var(--app-header-text-color, #fff);
    font-size: 20px; }
  .toolbar button { color: inherit; }
  h1 { font-size: 20px; margin: 0 0 12px; font-weight: 400; }
  .tabs { display: flex; gap: 4px; border-bottom: 1px solid var(--divider-color); margin-bottom: 12px; overflow-x: auto; }
  .tab { background: none; border: none; padding: 10px 14px; cursor: pointer; color: var(--secondary-text-color);
    border-bottom: 2px solid transparent; font: inherit; white-space: nowrap; }
  .tab.active { color: var(--primary-color); border-bottom-color: var(--primary-color); }
  .badge { background: var(--error-color, #db4437); color: #fff; border-radius: 10px; padding: 0 6px; font-size: 12px; margin-left: 4px; }
  .filters { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
  .filters input, .filters select { flex: 1 1 140px; }
  input, select, textarea { font: inherit; padding: 8px; border-radius: 6px; border: 1px solid var(--divider-color);
    background: var(--card-background-color, #fff); color: var(--primary-text-color); box-sizing: border-box; min-width: 0; }
  textarea { width: 100%; resize: vertical; }
  .btn { font: inherit; cursor: pointer; border-radius: 18px; padding: 6px 14px; border: 1px solid var(--primary-color);
    background: none; color: var(--primary-color); white-space: nowrap; }
  .btn.primary { background: var(--primary-color); color: var(--text-primary-color, #fff); }
  .btn.danger { border-color: var(--error-color); color: var(--error-color); }
  button.icon { background: none; border: none; cursor: pointer; font-size: 20px; padding: 4px 6px; line-height: 1; border-radius: 50%; }
  button.icon:hover { background: var(--secondary-background-color); }
  .group { margin: 16px 0 6px; font-weight: 500; color: var(--secondary-text-color); text-transform: uppercase; font-size: 12px; letter-spacing: .05em; }
  .plant { display: flex; align-items: center; gap: 12px; padding: 10px; border-radius: 10px; background: var(--secondary-background-color); margin-bottom: 8px; }
  .thumb { width: 56px; height: 56px; border-radius: 8px; object-fit: cover; flex: none; background: var(--divider-color);
    display: flex; align-items: center; justify-content: center; font-size: 26px; }
  .info { flex: 1; min-width: 0; }
  .name { font-weight: 500; }
  .variety { color: var(--secondary-text-color); font-weight: 400; }
  .chips { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px; }
  .chip { font-size: 12px; padding: 2px 8px; border-radius: 10px; background: var(--card-background-color, #fff); border: 1px solid var(--divider-color); }
  .chip.warn { border-color: var(--error-color); color: var(--error-color); }
  .chip.ok { border-color: var(--success-color, #43a047); color: var(--success-color, #43a047); }
  .actions { display: flex; flex: none; }
  .empty { color: var(--secondary-text-color); padding: 24px 0; text-align: center; }
  .row { display: flex; gap: 8px; align-items: center; justify-content: space-between; margin-bottom: 12px; flex-wrap: wrap; }
  .modal { position: fixed; inset: 0; background: rgba(0,0,0,.5); display: flex; align-items: center; justify-content: center; z-index: 10; }
  .dialog { background: var(--card-background-color, #fff); color: var(--primary-text-color); border-radius: 12px; width: min(640px, 100vw);
    max-height: 100vh; overflow: auto; padding: 20px; box-sizing: border-box; }
  .dialog h2 { margin: 0 0 16px; font-weight: 400; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 12px; }
  .grid label { display: flex; flex-direction: column; font-size: 13px; color: var(--secondary-text-color); gap: 4px; }
  .grid .full { grid-column: 1 / -1; }
  .grid h3 { grid-column: 1 / -1; margin: 8px 0 0; font-size: 14px; font-weight: 500; color: var(--primary-text-color); }
  @media (max-width: 520px) { .grid { grid-template-columns: 1fr; } .dialog { border-radius: 0; min-height: 100vh; } }
  .footer { display: flex; gap: 8px; justify-content: flex-end; margin-top: 16px; flex-wrap: wrap; }
  .footer .spacer { flex: 1; }
  .gallery { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 8px; }
  .photo { position: relative; }
  .photo img { width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: 8px; cursor: zoom-in; display: block; }
  .photo .date { font-size: 12px; color: var(--secondary-text-color); }
  .photo button { position: absolute; top: 4px; right: 4px; background: rgba(0,0,0,.55); color: #fff; }
  .big img, .big video { width: 100%; border-radius: 8px; }
  .shop-item { display: flex; align-items: center; gap: 10px; padding: 8px 4px; border-bottom: 1px solid var(--divider-color); }
  .shop-item input { width: 20px; height: 20px; }
  .done { text-decoration: line-through; color: var(--secondary-text-color); }
  .error { color: var(--error-color); margin: 8px 0; }
  .banner { background: var(--warning-color, #ffa600); color: #000; padding: 10px 12px; border-radius: 8px; margin-bottom: 12px;
    display: flex; align-items: center; gap: 8px; justify-content: space-between; }
  .hist-item { padding: 10px 12px; border-radius: 10px; background: var(--secondary-background-color); margin-bottom: 8px; }
  .hist-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
  .hist-head .variety { margin-left: 4px; }
  .hist-head .chip { margin-left: 6px; vertical-align: middle; }
  .hist-right { display: flex; align-items: center; gap: 4px; flex: none; }
  .stars { color: var(--warning-color, #f4b400); letter-spacing: 1px; white-space: nowrap; }
  .hist-meta { font-size: 13px; margin-top: 4px; }
  .hist-notes { margin-top: 6px; white-space: pre-line; line-height: 1.45; }
  .hist-rest { margin-top: 4px; }
  button.link { background: none; border: none; padding: 2px 0; color: var(--primary-color); cursor: pointer; font: inherit; font-size: 13px; }
  .yearbar { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
  .yearbar select { flex: none; }
  table { width: 100%; border-collapse: collapse; font-size: 14px; table-layout: fixed; }
  table.hist th:last-child { width: 44px; }
  .btn[disabled] { opacity: .4; cursor: default; }
  th, td { text-align: left; padding: 6px 8px; border-bottom: 1px solid var(--divider-color); vertical-align: top; }
  th { color: var(--secondary-text-color); font-weight: 500; }
  .map-wrap { position: relative; user-select: none; border-radius: 8px; overflow: hidden; background: var(--secondary-background-color); }
  .map-wrap img { width: 100%; display: block; }
  .map-wrap svg { position: absolute; inset: 0; width: 100%; height: 100%; }
  .map-wrap polygon { stroke-width: 2; vector-effect: non-scaling-stroke; cursor: pointer; }
  .map-wrap.drawing, .map-wrap.drawing polygon { cursor: crosshair; }
  .map-label { position: absolute; transform: translate(-50%, -50%); background: rgba(0,0,0,.6); color: #fff;
    font-size: 12px; padding: 3px 6px; border-radius: 6px; pointer-events: none; max-width: 40%; text-align: center; line-height: 1.3; }
  .map-label b { display: block; font-size: 13px; }
  .map-empty { padding: 40px 16px; text-align: center; color: var(--secondary-text-color); }
  .area-panel { margin-top: 12px; padding: 12px; border-radius: 10px; background: var(--secondary-background-color); }
  .inline { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin: 8px 0; }
  .settings label { display: block; margin-bottom: 12px; color: var(--secondary-text-color); font-size: 13px; }
`;

class OdlingsplanCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._config = {};
    this._data = null;
    this._tab = "plants";
    this._filter = { q: "", category: "", status: "", location: "" };
    this._modal = null; // {type:"edit"|"photos"|"view", ...}
    this._signed = {};
    this._busy = false;
    this._year = thisYear();
    this._histFilter = { q: "", sort: "year_desc", year: "", category: "", location: "", rating: "" };
    this._seedFilter = { q: "", sort: "category", category: "", method: "" };
    this._mapId = null;
    this._area = null; // selected area id on the map
    this._draw = null; // {points: [], location: "", step: "points"|"name"}
  }

  static getStubConfig() {
    return { title: "Odlingsplan" };
  }

  setConfig(config) {
    this._config = config || {};
    if (this._config.tab && TABS[this._config.tab]) this._tab = this._config.tab;
    this._render();
  }

  getCardSize() {
    return 6;
  }

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    if (first) this._subscribe();
  }

  get hass() {
    return this._hass;
  }

  connectedCallback() {
    if (this._hass && !this._unsub) this._subscribe();
  }

  disconnectedCallback() {
    if (this._unsub) {
      this._unsub.then((u) => u()).catch(() => {});
      this._unsub = null;
    }
  }

  _subscribe() {
    if (this._unsub || !this._hass) return;
    this._unsub = this._hass.connection.subscribeMessage(
      (data) => {
        this._data = data;
        this._render();
        if (this._modal && !["edit", "seed"].includes(this._modal.type)) this._renderModal();
      },
      { type: "odlingsplan/subscribe" }
    );
    this._unsub.catch((err) => {
      this._error = "Kunde inte läsa Odlingsplan. Är integrationen installerad? " + (err.message || "");
      this._unsub = null;
      this._render();
    });
  }

  async _ws(msg) {
    try {
      return await this._hass.callWS(msg);
    } catch (err) {
      let text = err.message || err.code || String(err);
      if (err.code === "unknown_command") {
        text = "Home Assistant kör en äldre version av Odlingsplan. Starta om Home Assistant och ladda om sidan.";
      }
      this._flash = { error: true, text };
      this._render();
      alertLike(this, text);
      throw err;
    }
  }

  _showSaved(key) {
    this._saved = key;
    this._render();
    clearTimeout(this._savedTimer);
    this._savedTimer = setTimeout(() => {
      this._saved = null;
      this._render();
    }, 2500);
  }

  _plant(id) {
    return this._data?.plants.find((p) => p.id === id);
  }

  async _signedUrl(path) {
    const key = path;
    const cached = this._signed[key];
    if (cached && cached.expires > Date.now()) return cached.url;
    const res = await this._hass.callWS({
      type: "auth/sign_path",
      path: `/api/odlingsplan/media/${path.split("/").map(encodeURIComponent).join("/")}`,
      expires: 3600,
    });
    this._signed[key] = { url: res.path, expires: Date.now() + 3500 * 1000 };
    return res.path;
  }

  async _fillImages(root) {
    for (const img of root.querySelectorAll("img[data-src], video[data-src]")) {
      try {
        img.src = await this._signedUrl(img.dataset.src);
        img.removeAttribute("data-src");
      } catch (e) {
        /* ignore */
      }
    }
  }

  // ------------------------------------------------------------ rendering

  _render() {
    if (!this.shadowRoot.querySelector("#main")) {
      const isPanel = this.hasAttribute("panel");
      this.shadowRoot.innerHTML = `<style>${STYLE}</style>
        ${isPanel ? `<div class="toolbar"><button class="icon" id="menu" title="Meny">☰</button><span>Odlingsplan</span></div>` : ""}
        ${isPanel ? `<div class="wrap"><div id="main"></div></div>` : `<ha-card><div class="wrap"><div id="main"></div></div></ha-card>`}
        <div id="modal"></div>`;
      this.shadowRoot.addEventListener("click", (e) => this._onClick(e).catch(() => {}));
      this.shadowRoot.addEventListener("change", (e) => this._onChange(e).catch(() => {}));
      this.shadowRoot.addEventListener("input", (e) => this._onInput(e));
    }
    const menu = this.shadowRoot.querySelector("#menu");
    if (menu) menu.style.display = this._narrow ? "" : "none";
    const main = this.shadowRoot.querySelector("#main");
    if (this._error) {
      main.innerHTML = `<div class="error">${esc(this._error)}</div>`;
      return;
    }
    if (!this._data) {
      main.innerHTML = `<div class="empty">Laddar…</div>`;
      return;
    }
    const due = this._data.plants.filter((p) => p.next_watering && daysUntil(p.next_watering) <= 0).length;
    const toBuy = this._data.plants.filter((p) => p.purchase_status === "to_buy").length;
    const badges = { water: due, buy: toBuy };
    const title = this._config.title && !this.hasAttribute("panel") ? `<h1>${esc(this._config.title)}</h1>` : "";
    const stale =
      this._data.version !== VERSION
        ? `<div class="banner">Sidan har version ${VERSION} av Odlingsplan men Home Assistant kör ${esc(this._data.version || "en äldre version")}. Starta om Home Assistant (Inställningar → System → Starta om) och ladda sedan om sidan, annars sparas inte allt.</div>`
        : "";
    const flash = this._flash
      ? `<div class="banner">${esc(this._flash.text)} <button class="icon" data-action="flash-close" title="Stäng">✕</button></div>`
      : "";
    main.innerHTML = `${title}${stale}${flash}
      <div class="tabs">${Object.entries(TABS)
        .map(
          ([k, v]) =>
            `<button class="tab ${this._tab === k ? "active" : ""}" data-action="tab" data-tab="${k}">${v}${
              badges[k] ? `<span class="badge">${badges[k]}</span>` : ""
            }</button>`
        )
        .join("")}</div>
      ${["plants", "map"].includes(this._tab) ? this._yearBar() : ""}
      <div id="content">${this._renderTab()}</div>`;
    this._fillImages(main);
    const q = main.querySelector("#q") || main.querySelector("#seed-q") || main.querySelector("#hist-q");
    if (q && this._focusSearch) {
      q.focus();
      q.setSelectionRange(q.value.length, q.value.length);
      this._focusSearch = false;
    }
  }

  _years() {
    const years = new Set([thisYear(), thisYear() + 1, ...this._data.plants.map((p) => p.year).filter(Boolean)]);
    return [...years].sort((a, b) => b - a);
  }

  _yearBar() {
    return `<div class="yearbar">Säsong
      <select data-action="year">${this._years()
        .map((y) => `<option value="${y}" ${y === this._year ? "selected" : ""}>${y}</option>`)
        .join("")}</select></div>`;
  }

  _renderTab() {
    switch (this._tab) {
      case "water":
        return this._renderWater();
      case "buy":
        return this._renderBuy();
      case "settings":
        return this._renderSettings();
      case "history":
        return this._renderHistory();
      case "map":
        return this._renderMap();
      case "seeds":
        return this._renderSeeds();
      default:
        return this._renderPlants();
    }
  }

  _options(list, selected, empty) {
    return (
      (empty !== undefined ? `<option value="">${esc(empty)}</option>` : "") +
      list.map((v) => `<option value="${esc(v)}" ${v === selected ? "selected" : ""}>${esc(v)}</option>`).join("")
    );
  }

  _renderPlants() {
    const f = this._filter;
    const s = this._data.settings;
    const used = (key) => [...new Set(this._data.plants.map((p) => p[key]).filter(Boolean))].sort();
    const yearPlants = this._data.plants.filter((p) => p.year === this._year);
    const plants = yearPlants.filter((p) => {
      if (f.category && p.category !== f.category) return false;
      if (f.status && p.status !== f.status) return false;
      if (f.location && p.location !== f.location) return false;
      if (f.q) {
        const hay = [p.name, p.variety, p.notes, p.category, p.location, p.shop].join(" ").toLowerCase();
        if (!hay.includes(f.q.toLowerCase())) return false;
      }
      return true;
    });
    let html = `
      <div class="row"><span>${yearPlants.length} plantor ${this._year}</span>
        <button class="btn primary" data-action="new">+ Lägg till</button></div>
      <div class="filters">
        <input id="q" type="search" placeholder="Sök…" value="${esc(f.q)}">
        <select data-filter="category">${this._options(used("category"), f.category, "Alla kategorier")}</select>
        <select data-filter="location">${this._options(used("location"), f.location, "Alla platser")}</select>
        <select data-filter="status">${Object.entries(STATUS)
          .map(([k, v]) => `<option value="${k}" ${f.status === k ? "selected" : ""}>${v}</option>`)
          .join("")}<option value="" ${f.status ? "" : "selected"}>Alla statusar</option></select>
      </div>`;
    if (!plants.length) {
      return html + `<div class="empty">${yearPlants.length ? "Inga plantor matchar filtret." : `Inga plantor för ${this._year} än. Tryck på Lägg till för att börja.`}</div>`;
    }
    let group = null;
    for (const p of plants) {
      const g = p.category || "Utan kategori";
      if (g !== group) {
        html += `<div class="group">${esc(g)}</div>`;
        group = g;
      }
      html += this._plantRow(p);
    }
    return html;
  }

  _plantRow(p, opts = {}) {
    const last = p.photos?.length ? p.photos[p.photos.length - 1] : null;
    const wt = waterText(p);
    const n = daysUntil(p.next_watering);
    const chips = [
      `<span class="chip">${STATUS[p.status] || p.status}</span>`,
      p.location ? `<span class="chip">📍 ${esc(p.location)}${p.row ? ", rad " + esc(p.row) : ""}</span>` : "",
      !p.location && p.sow_location ? `<span class="chip">🏠 Sådd ${esc(p.sow_location)}</span>` : "",
      p.sowing_method ? `<span class="chip">${SOWING[p.sowing_method]}</span>` : "",
      p.expected_emergence_from ? `<span class="chip">🌱 Uppkomst ${fmtShort(p.expected_emergence_from)}${p.expected_emergence_to !== p.expected_emergence_from ? "–" + fmtShort(p.expected_emergence_to) : ""}</span>` : "",
      p.expected_harvest && p.status !== "harvested" ? `<span class="chip">🧺 Skörd ~${fmtShort(p.expected_harvest)}</span>` : "",
      p.result_rating ? `<span class="chip">${stars(p.result_rating)}</span>` : "",
      p.self_pollinating === true ? `<span class="chip">Självpollinerande</span>` : "",
      p.self_pollinating === false ? `<span class="chip">🐝 Behöver pollinering</span>` : "",
      p.purchase_status === "to_buy" ? `<span class="chip warn">🛒 Ska köpas${p.shop ? " · " + esc(p.shop) : ""}</span>` : "",
      p.purchase_status === "bought" ? `<span class="chip ok">Köpt</span>` : "",
      qtyText(p) ? `<span class="chip">${esc(qtyText(p))}</span>` : "",
      harvestText(p) ? `<span class="chip ok">Skörd ${esc(harvestText(p))}</span>` : "",
      p.status === "planned" && p.planned_sow_date ? `<span class="chip">Så ${fmtDate(p.planned_sow_date)}</span>` : "",
      wt ? `<span class="chip ${n <= 0 ? "warn" : ""}">💧 ${wt}</span>` : "",
    ].join("");
    return `<div class="plant">
      ${last ? `<img class="thumb" data-src="${esc(last.filename)}" alt="">` : `<div class="thumb">🌱</div>`}
      <div class="info">
        <div class="name">${esc(p.name)} ${p.variety ? `<span class="variety">${esc(p.variety)}</span>` : ""}</div>
        <div class="chips">${chips}</div>
      </div>
      <div class="actions">
        ${p.watering_interval_days && ["sown", "planted"].includes(p.status) ? `<button class="icon" title="Vattnat idag" data-action="water" data-id="${p.id}">💧</button>` : ""}
        ${opts.compact ? "" : `<button class="icon" title="Logg" data-action="log" data-id="${p.id}">📝</button>
        <button class="icon" title="Bilder" data-action="photos" data-id="${p.id}">📷</button>
        <button class="icon" title="Redigera" data-action="edit" data-id="${p.id}">✏️</button>`}
      </div>
    </div>`;
  }

  _renderWater() {
    const scheduled = this._data.plants
      .filter((p) => p.next_watering)
      .sort((a, b) => a.next_watering.localeCompare(b.next_watering));
    if (!scheduled.length) {
      return `<div class="empty">Inga plantor har vattningsschema. Ange "Vattna var … dag" på en sådd eller utplanterad planta.</div>`;
    }
    const due = scheduled.filter((p) => daysUntil(p.next_watering) <= 0);
    const week = scheduled.filter((p) => {
      const n = daysUntil(p.next_watering);
      return n > 0 && n <= 7;
    });
    const later = scheduled.filter((p) => daysUntil(p.next_watering) > 7);
    let html = "";
    if (due.length) {
      html += `<div class="row"><div class="group">Idag och försenade</div>
        <button class="btn primary" data-action="water-all">💧 Vattnat alla</button></div>`;
      html += due.map((p) => this._plantRow(p, { compact: true })).join("");
    } else {
      html += `<div class="empty">Inget behöver vattnas idag. 🌤️</div>`;
    }
    if (week.length) html += `<div class="group">Kommande 7 dagar</div>` + week.map((p) => this._plantRow(p, { compact: true })).join("");
    if (later.length) html += `<div class="group">Senare</div>` + later.map((p) => this._plantRow(p, { compact: true })).join("");
    return html;
  }

  _renderBuy() {
    const items = this._data.plants.filter((p) => ["to_buy", "bought"].includes(p.purchase_status));
    if (!items.length) return `<div class="empty">Inköpslistan är tom.</div>`;
    const byShop = {};
    for (const p of items) (byShop[p.shop || "Ingen butik vald"] ||= []).push(p);
    return Object.keys(byShop)
      .sort()
      .map(
        (shop) =>
          `<div class="group">${esc(shop)}</div>` +
          byShop[shop]
            .sort((a, b) => (a.purchase_status === "bought") - (b.purchase_status === "bought"))
            .map(
              (p) => `<label class="shop-item">
              <input type="checkbox" data-action="bought" data-id="${p.id}" ${p.purchase_status === "bought" ? "checked" : ""}>
              <span class="${p.purchase_status === "bought" ? "done" : ""}">${esc(p.name)}${p.variety ? ` <span class="variety">${esc(p.variety)}</span>` : ""}</span>
            </label>`
            )
            .join("")
      )
      .join("");
  }

  _renderSettings() {
    const s = this._data.settings;
    const area = (key, label) =>
      `<label>${label} (en per rad)<textarea rows="6" data-setting="${key}">${esc((s[key] || []).join("\n"))}</textarea></label>`;
    return `<div class="settings">
      ${area("categories", "Kategorier")}
      ${area("locations", "Platser")}
      ${area("shops", "Inköpsställen")}
      <button class="btn primary" data-action="save-settings">Spara</button>
      <p class="variety">Bilder sparas i <code>/media/odlingsplan/</code>. Version ${VERSION}.</p>
    </div>`;
  }

  _renderSeeds() {
    const all = this._data.seeds || [];
    const f = this._seedFilter;
    let html = `<div class="row"><span>${all.length} sorter</span>
      <button class="btn primary" data-action="seed-new">+ Ny sort</button></div>`;
    if (!all.length) {
      return html + `<div class="empty">Fröbanken är tom. Lägg in dina sorter med såanvisning, groningstid och utvecklingstid, så fylls uppgifterna i när du lägger till plantor.</div>`;
    }
    const categories = [...new Set(all.map((x) => x.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, "sv"));
    html += `<div class="filters">
      <input id="seed-q" type="search" placeholder="Sök sort, gröda, anteckning…" value="${esc(f.q)}">
      <select data-seed-filter="sort">${Object.entries(SEED_SORTS)
        .map(([k, v]) => `<option value="${k}" ${f.sort === k ? "selected" : ""}>Sortera: ${v.label}</option>`)
        .join("")}</select>
      <select data-seed-filter="category">${this._options(categories, f.category, "Alla kategorier")}</select>
      <select data-seed-filter="method">
        <option value="">Försådd och direktsådd</option>
        ${Object.entries(SOWING).map(([k, v]) => `<option value="${k}" ${f.method === k ? "selected" : ""}>${v}</option>`).join("")}
      </select>
    </div>`;
    const lastRating = (x) => {
      const ratings = [
        ...(x.journal || []).filter((j) => j.rating).map((j) => [j.year, j.rating]),
        ...this._seedPlants(x).filter((p) => p.result_rating).map((p) => [p.year, p.result_rating]),
      ].sort((a, b) => b[0] - a[0]);
      return ratings.length ? ratings[0][1] : null;
    };
    const lastGrown = (x) => Math.max(0, ...this._seedPlants(x).map((p) => p.year), ...(x.journal || []).map((j) => j.year));
    const ctx = { lastRating, lastGrown };
    const seeds = all
      .filter((x) => {
        if (f.category && x.category !== f.category) return false;
        if (f.method && x.sowing_method !== f.method) return false;
        if (f.q) {
          const hay = [x.name, x.variety, x.category, x.notes, x.sowing_instructions, x.sow_period, x.shop,
            ...(x.journal || []).map((j) => j.notes)].join(" ").toLowerCase();
          if (!hay.includes(f.q.toLowerCase())) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const sort = SEED_SORTS[f.sort] || SEED_SORTS.category;
        return sort.cmp(a, b, ctx) || cmpText(a.name, b.name) || cmpText(a.variety, b.variety);
      });
    if (seeds.length < all.length) html = html.replace(`<span>${all.length} sorter</span>`, `<span>${seeds.length} av ${all.length} sorter</span>`);
    if (!seeds.length) return html + `<div class="empty">Inga sorter matchar.</div>`;
    const grouped = f.sort === "category";
    let group = null;
    for (const x of seeds) {
      if (grouped) {
        const g = x.category || "Utan kategori";
        if (g !== group) {
          html += `<div class="group">${esc(g)}</div>`;
          group = g;
        }
      }
      const grown = this._seedPlants(x);
      const open = this._openSeed === x.id;
      html += `<div class="plant" style="flex-wrap:wrap">
        <div class="thumb">🌰</div>
        <div class="info">
          <div class="name">${esc(x.name)} ${x.variety ? `<span class="variety">${esc(x.variety)}</span>` : ""}</div>
          <div class="variety" style="font-size:13px">${this._seedSummary(x) || "Inga uppgifter än"}</div>
        </div>
        <div class="actions">
          <button class="icon" title="Odla den här sorten…" data-action="seed-plant" data-id="${x.id}">➕</button>
          <button class="btn" title="Hur har det gått?" data-action="seed-toggle" data-id="${x.id}">📈 Hur gick det?</button>
          <button class="icon" title="Redigera" data-action="seed-edit" data-id="${x.id}">✏️</button>
        </div>
        ${open ? `<div style="flex-basis:100%">${this._seedYears(x, grown)}</div>` : ""}
      </div>`;
    }
    return html;
  }

  _seedPlants(x) {
    const lc = (v) => String(v || "").trim().toLowerCase();
    return this._data.plants
      .filter(
        (p) =>
          p.variety_id === x.id ||
          (!p.variety_id && lc(p.name) === lc(x.name) && lc(p.variety) === lc(x.variety))
      )
      .sort((a, b) => b.year - a.year);
  }

  _seedYears(x, grown) {
    const journal = x.journal || [];
    const extra = (this._extraYears || {})[x.id] || [];
    const years = [...new Set([thisYear(), ...grown.map((p) => p.year), ...journal.map((j) => j.year), ...extra])]
      .filter(Boolean)
      .sort((a, b) => b - a);
    const plantLine = (p) => `<div class="variety" style="margin:4px 0">
        🌱 ${esc(p.name)}${p.variety ? " " + esc(p.variety) : ""} · ${esc(p.location || p.sow_location || "ingen plats")}${p.row ? ", rad " + esc(p.row) : ""}
        ${p.sowing_method ? " · " + SOWING[p.sowing_method] : ""}${p.sown_date ? " · sådd " + fmtShort(p.sown_date) : ""}
        ${p.emerged_date && p.sown_date && daysBetween(p.sown_date, p.emerged_date) >= 0 ? ` · grodde på ${daysBetween(p.sown_date, p.emerged_date)} d` : ""}
        ${harvestText(p) ? " · skörd " + esc(harvestText(p)) : ""}
        ${p.result_rating || p.result_notes ? `<br>Planta: ${stars(p.result_rating)} ${esc(p.result_notes)}` : ""}
        ${p.storage_rating || p.storage_notes || p.storage_months != null ? `<br>Lagring: ${stars(p.storage_rating)} ${p.storage_months != null ? num(p.storage_months) + " mån " : ""}${esc(p.storage_notes)}` : ""}
        <button class="icon" title="Redigera plantan" data-action="edit" data-id="${p.id}">✏️</button></div>`;
    return (
      years
        .map((y) => {
          const entry = journal.find((j) => j.year === y) || {};
          const plants = grown.filter((p) => p.year === y);
          return `<div class="group">${y}</div>
            ${plants.map(plantLine).join("")}
            <div class="inline">
              <select data-journal-rating="${x.id}-${y}">${Object.entries(RATINGS)
                .map(([k, v]) => `<option value="${k}" ${String(entry.rating ?? "") === k ? "selected" : ""}>${v}</option>`)
                .join("")}</select>
              <textarea rows="2" style="flex:1 1 220px" data-journal-notes="${x.id}-${y}" placeholder="Hur gick det ${y}? Groning, skörd, smak, lagring…">${esc(entry.notes)}</textarea>
              <button class="btn primary" data-action="journal-save" data-id="${x.id}" data-year="${y}">${this._saved === `${x.id}-${y}` ? "Sparat ✓" : `Spara ${y}`}</button>
            </div>`;
        })
        .join("") +
      `<div class="inline"><span class="variety">Odlade du den ett annat år?</span>
        <input type="number" min="1900" max="3000" placeholder="År" style="width:90px" data-extra-year="${x.id}">
        <button class="btn" data-action="journal-add-year" data-id="${x.id}">Lägg till år</button></div>`
    );
  }

  _historyRows() {
    const seeds = this._data.seeds || [];
    const seedFor = (p) => {
      if (p.variety_id) return seeds.find((x) => x.id === p.variety_id);
      const lc = (v) => String(v || "").trim().toLowerCase();
      return seeds.find((x) => lc(x.name) === lc(p.name) && lc(x.variety) === lc(p.variety));
    };
    const rows = [];
    const covered = new Set();
    for (const p of this._data.plants) {
      const seed = seedFor(p);
      const journal = seed ? (seed.journal || []).find((j) => j.year === p.year) : null;
      if (seed) covered.add(`${seed.id}-${p.year}`);
      rows.push({
        key: p.id,
        plant: p,
        seed,
        year: p.year,
        name: p.name,
        variety: p.variety,
        category: p.category || seed?.category || "",
        location: p.location || p.sow_location || "",
        row: p.row,
        quantity: qtyText(p),
        harvest: p.harvest_amount,
        harvestText: harvestText(p),
        harvestUnit: p.harvest_unit,
        rating: p.result_rating || journal?.rating || null,
        notes: [p.result_notes, journal?.notes].filter(Boolean),
        storageRating: p.storage_rating,
        storageText: [p.storage_months != null ? num(p.storage_months) + " mån" : "", p.storage_notes].filter(Boolean).join(" · "),
        status: p.status,
      });
    }
    for (const x of seeds) {
      for (const j of x.journal || []) {
        if (covered.has(`${x.id}-${j.year}`)) continue;
        rows.push({
          key: `${x.id}-${j.year}`,
          seed: x,
          year: j.year,
          name: x.name,
          variety: x.variety,
          category: x.category || "",
          location: "",
          quantity: "",
          harvest: null,
          harvestText: "",
          rating: j.rating || null,
          notes: [j.notes].filter(Boolean),
          storageRating: null,
          storageText: "",
          status: null,
        });
      }
    }
    return rows;
  }

  _renderHistory() {
    const all = this._historyRows();
    if (!all.length) return `<div class="empty">Ingen historik än.</div>`;
    const f = this._histFilter;
    const years = [...new Set(all.map((r) => r.year))].sort((a, b) => b - a);
    const categories = [...new Set(all.map((r) => r.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, "sv"));
    const locations = [...new Set(all.map((r) => r.location).filter(Boolean))].sort((a, b) => a.localeCompare(b, "sv"));
    const rows = all
      .filter((r) => {
        if (f.year && String(r.year) !== f.year) return false;
        if (f.category && r.category !== f.category) return false;
        if (f.location && r.location !== f.location) return false;
        if (f.rating && !(r.rating >= Number(f.rating))) return false;
        if (f.q) {
          const hay = [r.name, r.variety, r.category, r.location, ...r.notes, r.storageText].join(" ").toLowerCase();
          if (!hay.includes(f.q.toLowerCase())) return false;
        }
        return true;
      })
      .sort((a, b) => (HIST_SORTS[f.sort] || HIST_SORTS.year_desc).cmp(a, b) || cmpText(a.name, b.name) || cmpText(a.variety, b.variety));
    let html = `<div class="filters">
      <input id="hist-q" type="search" placeholder="Sök gröda, sort, anteckning…" value="${esc(f.q)}">
      <select data-hist-filter="sort">${Object.entries(HIST_SORTS)
        .map(([k, v]) => `<option value="${k}" ${f.sort === k ? "selected" : ""}>Sortera: ${v.label}</option>`)
        .join("")}</select>
      <select data-hist-filter="year"><option value="">Alla år</option>${years
        .map((y) => `<option value="${y}" ${f.year === String(y) ? "selected" : ""}>${y}</option>`)
        .join("")}</select>
      <select data-hist-filter="category">${this._options(categories, f.category, "Alla kategorier")}</select>
      <select data-hist-filter="location">${this._options(locations, f.location, "Alla platser")}</select>
      <select data-hist-filter="rating"><option value="">Alla betyg</option>${[5, 4, 3, 2, 1]
        .map((n) => `<option value="${n}" ${f.rating === String(n) ? "selected" : ""}>${stars(n)}${n < 5 ? " eller bättre" : ""}</option>`)
        .join("")}</select>
    </div>
    <div class="variety" style="margin-bottom:8px">${rows.length} av ${all.length} rader</div>`;
    if (!rows.length) return html + `<div class="empty">Inget matchar.</div>`;
    const grouped = f.sort === "year_desc" || f.sort === "year_asc";
    const table = (list) =>
      list
        .map((r) => {
          const meta = [
            r.location ? `📍 ${esc(r.location)}${r.row ? ", rad " + esc(r.row) : ""}` : "",
            r.quantity ? `Mängd ${esc(r.quantity)}` : "",
            r.harvestText ? `🧺 ${esc(r.harvestText)}` : "",
            r.storageRating || r.storageText ? `Lagring ${stars(r.storageRating)} ${esc(r.storageText)}` : "",
          ].filter(Boolean);
          const text = r.notes.join("\n\n");
          const [preview, rest] = splitPreview(text);
          const open = this._expanded?.has(r.key);
          return `<div class="hist-item">
            <div class="hist-head">
              <div>${grouped ? "" : `<b>${r.year}</b> · `}<span class="name">${esc(r.name)}</span>
                ${r.variety ? `<span class="variety">${esc(r.variety)}</span>` : ""}
                ${r.category ? `<span class="chip">${esc(r.category)}</span>` : ""}</div>
              <div class="hist-right">${r.rating ? `<span class="stars" title="${r.rating} av 5">${stars(r.rating)}</span>` : ""}
                ${
                  r.plant
                    ? `<button class="icon" title="Redigera plantan" data-action="edit" data-id="${r.plant.id}">✏️</button>`
                    : `<button class="icon" title="Öppna i fröbanken" data-action="open-seed" data-id="${r.seed.id}">🌰</button>`
                }</div>
            </div>
            ${meta.length ? `<div class="variety hist-meta">${meta.join(" · ")}</div>` : ""}
            ${text ? `<div class="hist-notes">${esc(preview)}${rest && !open && !/[.!?]$/.test(preview) ? "…" : ""}${rest && open ? `<div class="hist-rest">${esc(rest)}</div>` : ""}</div>
              ${rest ? `<button class="link" data-action="hist-more" data-id="${esc(r.key)}">${open ? "▴ Visa mindre" : "▾ Visa mer"}</button>` : ""}` : ""}
          </div>`;
        })
        .join("");
    if (!grouped) return html + table(rows);
    const order = [...new Set(rows.map((r) => r.year))];
    return (
      html +
      order
        .map((y) => {
          const list = rows.filter((r) => r.year === y);
          const totals = {};
          for (const r of list) if (r.harvest != null) totals[r.harvestUnit || ""] = (totals[r.harvestUnit || ""] || 0) + r.harvest;
          const totalText = Object.entries(totals).map(([u, v]) => `${num(Math.round(v * 100) / 100)} ${u}`).join(", ");
          return `<div class="group">${y} · ${list.length} rader${totalText ? ` · skörd ${esc(totalText)}` : ""}</div>${table(list)}`;
        })
        .join("")
    );
  }

  // ------------------------------------------------------------ map

  _currentMap() {
    const maps = this._data.maps || [];
    return maps.find((m) => m.id === this._mapId) || maps[0] || null;
  }

  _renderMap() {
    const maps = this._data.maps || [];
    const m = this._currentMap();
    if (!m) {
      return `<div class="map-empty">Ladda upp en flygbild eller satellitbild över tomten och rita ut dina odlingsplatser.
        <div class="inline" style="justify-content:center"><input id="map-name" placeholder="Namn, t.ex. Tomten" value="Tomten">
        <button class="btn primary" data-action="map-create">Skapa karta</button></div></div>`;
    }
    const d = this._draw;
    const yearPlants = this._data.plants.filter((p) => p.year === this._year);
    const atLocation = (loc) => yearPlants.filter((p) => p.location === loc && p.status !== "harvested");
    const harvestedAt = (loc) => yearPlants.filter((p) => p.location === loc && p.status === "harvested");
    const toolbar = d
      ? d.step === "name"
        ? `<div class="inline"><b>Vilken odlingsplats är det?</b>
            <input id="draw-location" list="dl-map-loc" value="${esc(d.location)}" placeholder="t.ex. Pallkrage 1">
            <datalist id="dl-map-loc">${(this._data.settings.locations || []).map((l) => `<option value="${esc(l)}">`).join("")}</datalist>
            <button class="btn primary" data-action="draw-save">Spara</button>
            <button class="btn" data-action="draw-cancel">Avbryt</button></div>`
        : `<div class="inline"><b>Klicka runt odlingsplatsen på bilden (${d.points.length} punkter).</b>
            <button class="btn primary" data-action="draw-done" ${d.points.length < 3 ? "disabled" : ""}>Klar</button>
            <button class="btn" data-action="draw-undo" ${d.points.length ? "" : "disabled"}>Ångra punkt</button>
            <button class="btn" data-action="draw-cancel">Avbryt</button></div>`
      : `<div class="inline">
          ${maps.length > 1 ? `<select data-action="map-select">${maps.map((x) => `<option value="${x.id}" ${x.id === m.id ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select>` : `<b>${esc(m.name)}</b>`}
          <span class="spacer" style="flex:1"></span>
          ${m.image ? `<button class="btn primary" data-action="draw-start">✏️ Rita odlingsplats</button>` : ""}
          <label class="btn">🛰️ ${m.image ? "Byt bild" : "Ladda upp bild"}<input type="file" accept="image/jpeg,image/png,image/webp" data-action="map-upload" data-id="${m.id}" hidden></label>
          <button class="btn" data-action="map-new">+ Ny karta</button>
          <button class="btn danger" data-action="map-delete" data-id="${m.id}">Ta bort karta</button>
        </div>`;
    if (!m.image) {
      return toolbar + `<div class="map-empty">Ingen bild än. Tryck på "Ladda upp bild" och välj din satellitbild.</div>`;
    }
    const polys = m.areas
      .map((a) => {
        const c = colorFor(a.location);
        const sel = a.id === this._area;
        return `<polygon data-action="area" data-area="${a.id}" points="${a.points.map((pt) => pt.join(",")).join(" ")}"
          fill="${c}" fill-opacity="${sel ? 0.55 : 0.3}" stroke="${sel ? "#fff" : c}"></polygon>`;
      })
      .join("");
    const lerp = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    const rowLines = m.areas
      .filter((a) => a.rows > 1 && a.points.length === 4)
      .map((a) => {
        const [p0, p1, p2, p3] = a.row_direction ? [a.points[1], a.points[2], a.points[3], a.points[0]] : a.points;
        let out = "";
        for (let i = 1; i < a.rows; i++) {
          const t = i / a.rows;
          const s1 = lerp(p0, p3, t);
          const s2 = lerp(p1, p2, t);
          out += `<line x1="${s1[0]}" y1="${s1[1]}" x2="${s2[0]}" y2="${s2[1]}" stroke="#fff" stroke-opacity=".8" stroke-width="1" vector-effect="non-scaling-stroke" pointer-events="none"></line>`;
        }
        return out;
      })
      .join("");
    const drawing = d && d.points.length
      ? `<polyline points="${d.points.map((pt) => pt.join(",")).join(" ")}${d.step === "name" ? " " + d.points[0].join(",") : ""}"
          fill="rgba(255,255,255,.25)" stroke="#fff" stroke-width="2" vector-effect="non-scaling-stroke" stroke-dasharray="4 3"></polyline>
         ${d.points.map((pt) => `<circle cx="${pt[0]}" cy="${pt[1]}" r="0.006" fill="#fff"></circle>`).join("")}`
      : "";
    const labels = m.areas
      .map((a) => {
        const cx = a.points.reduce((t, pt) => t + pt[0], 0) / a.points.length;
        const cy = a.points.reduce((t, pt) => t + pt[1], 0) / a.points.length;
        const plants = atLocation(a.location);
        const list = plants.slice(0, 4).map((p) => esc(p.name + (qtyText(p) ? " " + qtyText(p) : ""))).join("<br>");
        const more = plants.length > 4 ? `<br>+${plants.length - 4} till` : "";
        return `<div class="map-label" style="left:${cx * 100}%;top:${cy * 100}%"><b>${esc(a.location)}</b>${list}${more}</div>`;
      })
      .join("");
    const area = !d && m.areas.find((a) => a.id === this._area);
    let panel = "";
    if (area) {
      const plants = atLocation(area.location);
      const done = harvestedAt(area.location);
      const earlier = this._data.plants
        .filter((p) => p.location === area.location && p.year < this._year)
        .sort((a, b) => b.year - a.year);
      let growing = "";
      if (area.rows) {
        for (let r = 1; r <= area.rows; r++) {
          const inRow = plants.filter((p) => String(p.row).split(/[-,\s]+/).includes(String(r)) || p.row === String(r));
          growing += `<div class="group">Rad ${r}</div>${inRow.length ? inRow.map((p) => this._plantRow(p)).join("") : `<div class="variety">Ledig. <button class="btn" data-action="new" data-location="${esc(area.location)}" data-row="${r}">+ Så här</button></div>`}`;
        }
        const noRow = plants.filter((p) => !p.row);
        if (noRow.length) growing += `<div class="group">Ingen rad vald</div>${noRow.map((p) => this._plantRow(p)).join("")}`;
      } else {
        growing = plants.length ? plants.map((p) => this._plantRow(p)).join("") : `<div class="variety">Inget växer här just nu.</div>`;
      }
      panel = `<div class="area-panel">
        <div class="row"><b>${esc(area.location)} · ${this._year}</b>
          <span><button class="btn" data-action="new" data-location="${esc(area.location)}">+ Planta här</button>
          <button class="btn danger" data-action="area-delete" data-area="${area.id}">Ta bort område</button></span></div>
        <div class="inline">Rader <input id="area-rows" type="number" min="0" max="50" value="${area.rows || 0}" style="width:70px">
          ${area.points.length === 4 ? `<label><input type="checkbox" id="area-dir" ${area.row_direction ? "checked" : ""}> Vrid raderna</label>` : ""}
          <button class="btn" data-action="area-rows" data-area="${area.id}">Spara rader</button></div>
        ${growing}
        ${done.length ? `<div class="group">Skördat tidigare i år</div>${done.map((p) => this._plantRow(p)).join("")}` : ""}
        ${earlier.length ? `<div class="group">Tidigare år</div>${earlier
          .map((p) => `<div>${p.year}: ${esc(p.name)}${p.variety ? " " + esc(p.variety) : ""}${p.row ? " (rad " + esc(p.row) + ")" : ""}${qtyText(p) ? " · " + esc(qtyText(p)) : ""}${harvestText(p) ? " · skörd " + esc(harvestText(p)) : ""}</div>`)
          .join("")}` : ""}
      </div>`;
    }
    const unplaced = [...new Set(yearPlants.map((p) => p.location).filter(Boolean))].filter(
      (loc) => !m.areas.some((a) => a.location === loc)
    );
    return `${toolbar}
      <div class="map-wrap ${d && d.step === "points" ? "drawing" : ""}" data-action="map-click">
        <img data-src="${esc(m.image)}" alt="Karta" draggable="false">
        <svg viewBox="0 0 1 1" preserveAspectRatio="none">${polys}${rowLines}${drawing}</svg>
        ${d ? "" : labels}
      </div>
      ${!d && !m.areas.length ? `<div class="variety" style="margin-top:8px">Tryck på "Rita odlingsplats" och klicka ut hörnen på en bädd.</div>` : ""}
      ${!d && unplaced.length ? `<div class="variety" style="margin-top:8px">Platser utan område på kartan: ${unplaced.map(esc).join(", ")}</div>` : ""}
      ${panel}`;
  }

  async _saveAreas(m, areas) {
    await this._ws({ type: "odlingsplan/map/save", map_id: m.id, map: { areas } });
  }

  // ------------------------------------------------------------ modals

  _openModal(modal) {
    this._modal = modal;
    this._renderModal();
  }

  _closeModal() {
    this._modal = null;
    this.shadowRoot.querySelector("#modal").innerHTML = "";
  }

  _renderModal() {
    const el = this.shadowRoot.querySelector("#modal");
    const m = this._modal;
    if (!m) return;
    let body = "";
    if (m.type === "edit") body = this._editForm(m.plant);
    if (m.type === "photos") body = this._photosView(m.id);
    if (m.type === "view") body = this._bigView(m);
    if (m.type === "seed") body = this._seedForm(m.seed);
    if (m.type === "log") body = this._logView(m.id);
    if (m.type === "pick-year") body = this._pickYearView(m.id);
    el.innerHTML = `<div class="modal" data-action="backdrop"><div class="dialog">${body}</div></div>`;
    this._fillImages(el);
  }

  _rowsFor(location) {
    for (const m of this._data.maps || []) {
      const area = m.areas.find((a) => a.location === location);
      if (area && area.rows) return Array.from({ length: area.rows }, (_, i) => String(i + 1));
    }
    return [];
  }

  _seedLabel(seed) {
    return seed.variety ? `${seed.name} – ${seed.variety}` : seed.name;
  }

  _editForm(p) {
    const s = this._data.settings;
    const seeds = this._data.seeds || [];
    const dl = (id, list) => `<datalist id="${id}">${list.map((v) => `<option value="${esc(v)}">`).join("")}</datalist>`;
    const text = (key, label, extra = "") =>
      `<label>${label}<input name="${key}" value="${esc(p[key] ?? "")}" ${extra}></label>`;
    const date = (key, label) => `<label>${label}<input type="date" name="${key}" value="${esc(p[key] ?? "")}"></label>`;
    const select = (key, label, options) =>
      `<label>${label}<select name="${key}">${Object.entries(options)
        .map(([k, v]) => `<option value="${k}" ${String(p[key] ?? "") === k ? "selected" : ""}>${v}</option>`)
        .join("")}</select></label>`;
    const sp = p.self_pollinating === true ? "yes" : p.self_pollinating === false ? "no" : "";
    const seed = seeds.find((x) => x.id === p.variety_id);
    return `<h2>${p.id ? "Redigera " + esc(p.name) : "Ny planta"}</h2>
      <form id="plant-form" class="grid" autocomplete="off">
        <label class="full">Sort från fröbanken
          <select name="variety_id" data-action="pick-seed">
            <option value="">– Ingen (fyll i själv) –</option>
            ${seeds.map((x) => `<option value="${x.id}" ${x.id === p.variety_id ? "selected" : ""}>${esc(this._seedLabel(x))}</option>`).join("")}
          </select></label>
        <div class="full variety" id="seed-info" style="font-size:13px">${seed ? this._seedSummary(seed) : ""}</div>
        ${text("name", "Namn *", 'required placeholder="t.ex. Tomat"')}
        ${text("variety", "Sort", 'placeholder="t.ex. Gardener\'s Delight"')}
        ${text("category", "Kategori", 'list="dl-cat"')}
        <label>Självpollinerande
          <select name="self_pollinating">
            <option value="" ${sp === "" ? "selected" : ""}>Vet ej</option>
            <option value="yes" ${sp === "yes" ? "selected" : ""}>Ja</option>
            <option value="no" ${sp === "no" ? "selected" : ""}>Nej</option>
          </select></label>
        ${select("status", "Status", STATUS)}
        <label>Säsong (år)<input type="number" name="year" min="1900" max="3000" value="${esc(p.year ?? this._year)}" required></label>
        <h3>Sådd och plats</h3>
        ${select("sowing_method", "Sådd hur", { "": "Vet ej", ...SOWING })}
        ${text("sow_location", "Sådd var", 'list="dl-loc" placeholder="t.ex. Inomhus"')}
        ${text("location", "Odlingsplats (bädd)", 'list="dl-loc" data-action="pick-location" placeholder="Kan väljas senare"')}
        ${text("row", "Rad i bädden", 'list="dl-row" placeholder="t.ex. 2"')}
        <h3>Datum</h3>
        ${date("planned_sow_date", "Planerad sådd")}
        ${date("sown_date", "Sådd")}
        ${date("emerged_date", "Uppkomst")}
        ${date("planted_date", "Utplanterad")}
        ${date("expected_harvest_date", "Förväntad skörd")}
        ${date("harvested_date", "Skördad")}
        <h3>Mängd och skörd</h3>
        <label>Mängd<input type="number" step="any" min="0" name="quantity" value="${esc(p.quantity ?? "")}" placeholder="t.ex. 12"></label>
        <label>Enhet<input name="quantity_unit" list="dl-qty" value="${esc(p.quantity_unit ?? "st")}"></label>
        <label>Skörd<input type="number" step="any" min="0" name="harvest_amount" value="${esc(p.harvest_amount ?? "")}" placeholder="t.ex. 4,5"></label>
        <label>Enhet<input name="harvest_unit" list="dl-harvest" value="${esc(p.harvest_unit ?? "kg")}"></label>
        <h3>Hur gick det?</h3>
        ${select("result_rating", "Betyg", RATINGS)}
        <span></span>
        <label class="full">Resultat och lärdomar<textarea name="result_notes" rows="2" placeholder="t.ex. dålig groning, sådde för tidigt">${esc(p.result_notes ?? "")}</textarea></label>
        <h3>Lagring</h3>
        ${select("storage_rating", "Lagringsbetyg", RATINGS)}
        <label>Höll i (månader)<input type="number" step="any" min="0" name="storage_months" value="${esc(p.storage_months ?? "")}"></label>
        <label class="full">Hur lagrades den, hur höll den?<textarea name="storage_notes" rows="2" placeholder="t.ex. jordkällare i sand">${esc(p.storage_notes ?? "")}</textarea></label>
        <h3>Inköp</h3>
        ${text("shop", "Köps hos", 'list="dl-shop"')}
        ${select("purchase_status", "Köpstatus", PURCHASE)}
        <h3>Vattning</h3>
        <label>Vattna var … dag<input type="number" min="1" max="60" name="watering_interval_days" value="${esc(p.watering_interval_days ?? "")}" placeholder="t.ex. 3"></label>
        ${date("last_watered", "Senast vattnad")}
        <label class="full">Anteckningar<textarea name="notes" rows="3">${esc(p.notes ?? "")}</textarea></label>
        ${dl("dl-cat", s.categories || [])}${dl("dl-loc", s.locations || [])}${dl("dl-shop", s.shops || [])}
        ${dl("dl-qty", QTY_UNITS)}${dl("dl-harvest", HARVEST_UNITS)}
        <datalist id="dl-row">${this._rowsFor(p.location).map((r) => `<option value="${r}">`).join("")}</datalist>
      </form>
      <div class="error" id="form-error"></div>
      <div class="footer">
        ${p.id ? `<button class="btn danger" data-action="delete" data-id="${p.id}">Ta bort</button>
          <button class="btn" data-action="copy" data-id="${p.id}">Odla igen ${(p.year || thisYear()) + 1}</button>` : ""}
        <span class="spacer"></span>
        <button class="btn" data-action="close">Avbryt</button>
        <button class="btn primary" data-action="save">Spara</button>
      </div>`;
  }

  _seedSummary(seed) {
    const parts = [
      seed.sowing_method ? SOWING[seed.sowing_method] : "",
      seed.sow_period ? `Såtid ${esc(seed.sow_period)}` : "",
      seed.germination_days_min || seed.germination_days_max
        ? `Groning ${[seed.germination_days_min, seed.germination_days_max].filter(Boolean).join("–")} d`
        : "",
      seed.days_to_maturity ? `Utveckling ${seed.days_to_maturity} d från ${seed.maturity_from === "plant" ? "utplantering" : "sådd"}` : "",
      seed.plant_spacing_cm ? `${seed.plant_spacing_cm} cm mellan plantor` : "",
      seed.row_spacing_cm ? `${seed.row_spacing_cm} cm mellan rader` : "",
    ].filter(Boolean);
    return parts.join(" · ") + (seed.sowing_instructions ? `<br>${esc(seed.sowing_instructions)}` : "");
  }

  _seedForm(x) {
    const text = (key, label, extra = "") =>
      `<label>${label}<input name="${key}" value="${esc(x[key] ?? "")}" ${extra}></label>`;
    const numIn = (key, label, ph = "") =>
      `<label>${label}<input type="number" min="0" name="${key}" value="${esc(x[key] ?? "")}" placeholder="${ph}"></label>`;
    const select = (key, label, options) =>
      `<label>${label}<select name="${key}">${Object.entries(options)
        .map(([k, v]) => `<option value="${k}" ${String(x[key] ?? "") === k ? "selected" : ""}>${v}</option>`)
        .join("")}</select></label>`;
    const sp = x.self_pollinating === true ? "yes" : x.self_pollinating === false ? "no" : "";
    const s = this._data.settings;
    return `<h2>${x.id ? "Redigera sort" : "Ny sort i fröbanken"}</h2>
      <form id="seed-form" class="grid" autocomplete="off">
        ${text("name", "Gröda *", 'required placeholder="t.ex. Morot"')}
        ${text("variety", "Sort", 'placeholder="t.ex. Nantes 2"')}
        ${text("category", "Kategori", 'list="dl-cat"')}
        <label>Självpollinerande<select name="self_pollinating">
          <option value="" ${sp === "" ? "selected" : ""}>Vet ej</option>
          <option value="yes" ${sp === "yes" ? "selected" : ""}>Ja</option>
          <option value="no" ${sp === "no" ? "selected" : ""}>Nej</option></select></label>
        <h3>Sådd</h3>
        ${select("sowing_method", "Försådd eller direktsådd", { "": "Vet ej", ...SOWING })}
        ${text("sow_period", "Såtid", 'placeholder="t.ex. mars–april"')}
        <label class="full">Så här sås den<textarea name="sowing_instructions" rows="3" placeholder="t.ex. 1 cm djupt, 20 °C, ljus vid groning">${esc(x.sowing_instructions ?? "")}</textarea></label>
        ${numIn("plant_spacing_cm", "Avstånd mellan plantor (cm)")}
        ${numIn("row_spacing_cm", "Avstånd mellan rader (cm)")}
        <h3>Tider</h3>
        ${numIn("germination_days_min", "Groningstid från (dagar)", "t.ex. 7")}
        ${numIn("germination_days_max", "Groningstid till (dagar)", "t.ex. 14")}
        ${numIn("days_to_maturity", "Utvecklingstid (dagar)", "t.ex. 80")}
        ${select("maturity_from", "Räknas från", { sow: "Sådd", plant: "Utplantering" })}
        <h3>Övrigt</h3>
        ${text("shop", "Köps hos", 'list="dl-shop"')}
        <span></span>
        <label class="full">Anteckningar<textarea name="notes" rows="2">${esc(x.notes ?? "")}</textarea></label>
        <datalist id="dl-cat">${(s.categories || []).map((v) => `<option value="${esc(v)}">`).join("")}</datalist>
        <datalist id="dl-shop">${(s.shops || []).map((v) => `<option value="${esc(v)}">`).join("")}</datalist>
      </form>
      <div class="error" id="form-error"></div>
      <div class="footer">
        ${x.id ? `<button class="btn danger" data-action="seed-delete" data-id="${x.id}">Ta bort</button>` : ""}
        <span class="spacer"></span>
        <button class="btn" data-action="close">Avbryt</button>
        <button class="btn primary" data-action="seed-save">Spara</button>
      </div>`;
  }

  _pickYearView(id) {
    const x = (this._data.seeds || []).find((y) => y.id === id);
    if (!x) return "";
    const now = new Date();
    // From August the coming season is usually next year.
    const suggested = now.getMonth() >= 7 ? now.getFullYear() + 1 : now.getFullYear();
    const years = [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1, now.getFullYear() + 2];
    return `<h2>Odla ${esc(this._seedLabel(x))}</h2>
      <p>Vilket år ska den odlas?</p>
      <div class="inline">${years
        .map(
          (y) => `<button class="btn ${y === suggested ? "primary" : ""}" data-action="seed-plant-year" data-id="${id}" data-year="${y}">${y}</button>`
        )
        .join("")}</div>
      <div class="inline"><span class="variety">Annat år:</span>
        <input id="pick-year" type="number" min="1900" max="3000" style="width:100px" value="${suggested}">
        <button class="btn" data-action="seed-plant-year" data-id="${id}">Välj</button></div>
      <div class="footer"><button class="btn" data-action="close">Avbryt</button></div>`;
  }

  _logView(id) {
    const p = this._plant(id);
    if (!p) return `<div class="empty">Plantan finns inte längre.</div><div class="footer"><button class="btn" data-action="close">Stäng</button></div>`;
    const events = [...(p.events || [])].reverse();
    return `<h2>Logg: ${esc(p.name)}${p.variety ? ` <span class="variety">${esc(p.variety)}</span>` : ""}</h2>
      <div class="inline">
        <select id="ev-type">${Object.entries(EVENTS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select>
        <input id="ev-date" type="date" value="${todayIso()}">
        <input id="ev-note" placeholder="Anteckning (valfritt)" style="flex:1 1 160px">
        <button class="btn primary" data-action="ev-add" data-id="${p.id}">Logga</button>
      </div>
      ${
        events.length
          ? `<table><tbody>${events
              .map(
                (e) => `<tr><td style="width:110px">${fmtDate(e.date)}</td><td style="width:130px"><b>${EVENTS[e.type] || e.type}</b></td>
                  <td>${esc(e.note)}</td>
                  <td style="width:44px"><button class="icon" title="Ta bort" data-action="ev-delete" data-id="${p.id}" data-event="${e.id}">✕</button></td></tr>`
              )
              .join("")}</tbody></table>`
          : `<div class="empty">Inga händelser än. Sådd, utplantering och skörd fyller även i datumen på plantan.</div>`
      }
      <div class="footer"><button class="btn" data-action="close">Stäng</button></div>`;
  }

  _photosView(id) {
    const p = this._plant(id);
    if (!p) return `<div class="empty">Plantan finns inte längre.</div><div class="footer"><button class="btn" data-action="close">Stäng</button></div>`;
    const photos = [...(p.photos || [])].reverse();
    return `<h2>Bilder: ${esc(p.name)}</h2>
      <div class="row">
        <label class="btn primary">📷 Lägg till bilder
          <input type="file" accept="image/*" multiple data-action="upload" data-id="${p.id}" hidden></label>
        ${p.photos?.length >= 2 ? `<button class="btn" data-action="timelapse" data-id="${p.id}">🎞️ Skapa timelapse</button>` : ""}
      </div>
      <div id="upload-status" class="variety"></div>
      ${
        photos.length
          ? `<div class="gallery">${photos
              .map(
                (ph) => `<div class="photo">
            <img data-src="${esc(ph.filename)}" data-action="zoom" data-file="${esc(ph.filename)}" data-id="${p.id}" alt="">
            <button class="icon" title="Ta bort" data-action="delete-photo" data-id="${p.id}" data-file="${esc(ph.filename)}">✕</button>
            <div class="date">${fmtDate(ph.taken)}</div></div>`
              )
              .join("")}</div>`
          : `<div class="empty">Inga bilder än. Ta en bild med jämna mellanrum från samma vinkel, så blir timelapsen fin.</div>`
      }
      <div class="footer"><button class="btn" data-action="close">Stäng</button></div>`;
  }

  _bigView(m) {
    const media = m.video
      ? `<video controls autoplay loop playsinline data-src="${esc(m.file)}"></video>`
      : `<img data-src="${esc(m.file)}" alt="">`;
    return `<div class="big">${media}</div>
      <div class="footer">
        ${m.video ? `<span class="variety">Sparad i /media/odlingsplan/${esc(m.file)}</span><span class="spacer"></span>` : ""}
        <button class="btn" data-action="back" data-id="${m.id}">Tillbaka</button></div>`;
  }

  _formData(selector) {
    const fd = new FormData(this.shadowRoot.querySelector(selector));
    const data = {};
    for (const [k, v] of fd.entries()) data[k] = typeof v === "string" ? v.trim() : v;
    if ("self_pollinating" in data) {
      data.self_pollinating = data.self_pollinating === "yes" ? true : data.self_pollinating === "no" ? false : null;
    }
    for (const [k, v] of Object.entries(data)) if (v === "") data[k] = null;
    return data;
  }

  _readForm() {
    const data = this._formData("#plant-form");
    data.year = Number(data.year) || this._year;
    for (const k of ["name", "variety", "category", "location", "row", "sow_location", "shop", "notes", "result_notes", "storage_notes", "quantity_unit", "harvest_unit"]) {
      if (data[k] === null) data[k] = "";
    }
    return data;
  }


  // ------------------------------------------------------------ events

  _onInput(e) {
    if (e.target.dataset.action === "pick-location") {
      const dlRow = this.shadowRoot.querySelector("#dl-row");
      if (dlRow) dlRow.innerHTML = this._rowsFor(e.target.value.trim()).map((r) => `<option value="${r}">`).join("");
      return;
    }
    if (e.target.id === "draw-location" && this._draw) {
      this._draw.location = e.target.value;
      return;
    }
    if (e.target.id === "hist-q") {
      this._histFilter.q = e.target.value;
      this._focusSearch = true;
      this._render();
      return;
    }
    if (e.target.id === "seed-q") {
      this._seedFilter.q = e.target.value;
      this._focusSearch = true;
      this._render();
      return;
    }
    if (e.target.id === "q") {
      this._filter.q = e.target.value;
      this._focusSearch = true;
      this._render();
    }
  }

  async _onChange(e) {
    const t = e.target;
    if (t.dataset.histFilter) {
      this._histFilter[t.dataset.histFilter] = t.value;
      this._render();
      return;
    }
    if (t.dataset.seedFilter) {
      this._seedFilter[t.dataset.seedFilter] = t.value;
      this._render();
      return;
    }
    if (t.dataset.filter) {
      this._filter[t.dataset.filter] = t.value;
      this._render();
      return;
    }
    if (t.dataset.action === "bought") {
      await this._ws({
        type: "odlingsplan/plant/save",
        plant_id: t.dataset.id,
        plant: { purchase_status: t.checked ? "bought" : "to_buy" },
      });
      return;
    }
    if (t.dataset.action === "pick-seed") {
      const seed = (this._data.seeds || []).find((x) => x.id === t.value);
      const form = this.shadowRoot.querySelector("#plant-form");
      this.shadowRoot.querySelector("#seed-info").innerHTML = seed ? this._seedSummary(seed) : "";
      if (!seed) return;
      const set = (name, value) => {
        const field = form.querySelector(`[name=${name}]`);
        if (field && value !== undefined && value !== null && value !== "") field.value = value;
      };
      set("name", seed.name);
      form.querySelector("[name=variety]").value = seed.variety || "";
      set("category", seed.category);
      set("shop", seed.shop);
      set("sowing_method", seed.sowing_method);
      set("self_pollinating", seed.self_pollinating === true ? "yes" : seed.self_pollinating === false ? "no" : "");
      return;
    }
    if (t.dataset.action === "year") {
      this._year = Number(t.value);
      this._area = null;
      this._render();
      return;
    }
    if (t.dataset.action === "map-select") {
      this._mapId = t.value;
      this._area = null;
      this._render();
      return;
    }
    if (t.dataset.action === "map-upload") {
      const file = t.files[0];
      if (!file) return;
      const body = new FormData();
      body.append("file", file, file.name || "karta.jpg");
      const res = await this._hass.fetchWithAuth(`/api/odlingsplan/map/${t.dataset.id}`, { method: "POST", body });
      if (!res.ok) {
        const msg = await res.json().catch(() => ({}));
        alertLike(this, `Uppladdningen misslyckades: ${msg.message || res.status}`);
      }
      return;
    }
    if (t.dataset.action === "upload") {
      await this._upload(t.dataset.id, [...t.files]);
      t.value = "";
    }
    // Keep sow/plant dates in step with the status in the form.
    if (t.name === "status" && this._modal?.type === "edit") {
      const form = this.shadowRoot.querySelector("#plant-form");
      const map = { sown: "sown_date", planted: "planted_date" };
      const field = map[t.value] && form.querySelector(`[name=${map[t.value]}]`);
      if (field && !field.value) field.value = todayIso();
    }
  }

  async _upload(id, files) {
    const status = this.shadowRoot.querySelector("#upload-status");
    let done = 0;
    for (const file of files) {
      if (status) status.textContent = `Laddar upp ${done + 1} av ${files.length}…`;
      const body = new FormData();
      body.append("file", file, file.name || "bild.jpg");
      if (file.lastModified) body.append("taken", new Date(file.lastModified).toISOString());
      const res = await this._hass.fetchWithAuth(`/api/odlingsplan/photo/${id}`, { method: "POST", body });
      if (!res.ok) {
        const msg = await res.json().catch(() => ({}));
        if (status) status.textContent = `Uppladdningen misslyckades: ${msg.message || res.status}`;
        return;
      }
      done++;
    }
    if (status) status.textContent = `${done} bild${done === 1 ? "" : "er"} uppladdade.`;
  }

  async _onClick(e) {
    const el = e.target.closest("[data-action]");
    if (!el) return;
    const a = el.dataset.action;
    const id = el.dataset.id;
    if (a === "backdrop") {
      if (e.target === el) this._closeModal();
      return;
    }
    if (el.tagName === "INPUT" || el.tagName === "SELECT") return;
    switch (a) {
      case "tab":
        this._tab = el.dataset.tab;
        this._render();
        break;
      case "new":
        this._openModal({
          type: "edit",
          plant: {
            status: "planned",
            purchase_status: "to_buy",
            category: this._filter.category || "",
            location: el.dataset.location || "",
            row: el.dataset.row || "",
            year: this._year,
          },
        });
        break;
      case "edit":
        this._openModal({ type: "edit", plant: { ...this._plant(id) } });
        break;
      case "photos":
      case "back":
        this._openModal({ type: "photos", id });
        break;
      case "zoom":
        this._openModal({ type: "view", id, file: el.dataset.file });
        break;
      case "close":
        this._closeModal();
        break;
      case "water":
        await this._ws({ type: "odlingsplan/plant/water", plant_id: id });
        break;
      case "water-all":
        for (const p of this._data.plants.filter((p) => p.next_watering && daysUntil(p.next_watering) <= 0)) {
          await this._ws({ type: "odlingsplan/plant/water", plant_id: p.id });
        }
        break;
      case "save": {
        const form = this.shadowRoot.querySelector("#plant-form");
        if (!form.reportValidity()) return;
        const plant = this._readForm();
        try {
          await this._hass.callWS({ type: "odlingsplan/plant/save", plant_id: this._modal.plant.id, plant });
          this._closeModal();
        } catch (err) {
          this.shadowRoot.querySelector("#form-error").textContent = err.message || String(err);
        }
        break;
      }
      case "delete": {
        const p = this._plant(id);
        if (!el.dataset.confirm) {
          el.dataset.confirm = "1";
          el.textContent = "Säker? Tryck igen";
          return;
        }
        const withPhotos = p.photos?.length ? window.confirm(`Ta även bort ${p.photos.length} bilder från disken?`) : false;
        await this._ws({ type: "odlingsplan/plant/delete", plant_id: id, delete_photos: withPhotos });
        this._closeModal();
        break;
      }
      case "delete-photo":
        if (!el.dataset.confirm) {
          el.dataset.confirm = "1";
          el.textContent = "Ta bort?";
          return;
        }
        await this._ws({ type: "odlingsplan/photo/delete", plant_id: id, filename: el.dataset.file });
        break;
      case "timelapse": {
        el.disabled = true;
        el.textContent = "Skapar film…";
        try {
          const res = await this._ws({ type: "odlingsplan/timelapse", plant_id: id, fps: 4 });
          this._openModal({ type: "view", id, file: res.path, video: true });
        } catch (err) {
          el.disabled = false;
          el.textContent = "🎞️ Skapa timelapse";
        }
        break;
      }
      case "save-settings": {
        const settings = {};
        for (const ta of this.shadowRoot.querySelectorAll("[data-setting]")) {
          settings[ta.dataset.setting] = ta.value.split("\n");
        }
        await this._ws({ type: "odlingsplan/settings/save", settings });
        el.textContent = "Sparat ✓";
        break;
      }
      case "menu":
        break;
      case "hist-more":
        this._expanded = this._expanded || new Set();
        if (this._expanded.has(id)) this._expanded.delete(id);
        else this._expanded.add(id);
        this._render();
        break;
      case "open-seed":
        this._tab = "seeds";
        this._openSeed = id;
        this._seedFilter = { ...this._seedFilter, q: "", category: "", method: "" };
        this._render();
        break;
      case "flash-close":
        this._flash = null;
        this._render();
        break;
      case "log":
        this._openModal({ type: "log", id });
        break;
      case "ev-add": {
        const root = this.shadowRoot;
        await this._ws({
          type: "odlingsplan/event/add",
          plant_id: id,
          event: {
            type: root.querySelector("#ev-type").value,
            date: root.querySelector("#ev-date").value || null,
            note: root.querySelector("#ev-note").value,
          },
        });
        break;
      }
      case "ev-delete":
        await this._ws({ type: "odlingsplan/event/delete", plant_id: id, event_id: el.dataset.event });
        break;
      case "seed-new":
        this._openModal({ type: "seed", seed: { maturity_from: "sow" } });
        break;
      case "seed-edit":
        this._openModal({ type: "seed", seed: { ...(this._data.seeds || []).find((x) => x.id === id) } });
        break;
      case "journal-save": {
        const key = `${id}-${el.dataset.year}`;
        const rating = this.shadowRoot.querySelector(`[data-journal-rating="${key}"]`).value;
        const notes = this.shadowRoot.querySelector(`[data-journal-notes="${key}"]`).value;
        await this._ws({
          type: "odlingsplan/seed/journal",
          seed_id: id,
          year: Number(el.dataset.year),
          rating: rating ? Number(rating) : null,
          notes,
        });
        this._showSaved(key);
        break;
      }
      case "journal-add-year": {
        const year = Number(this.shadowRoot.querySelector(`[data-extra-year="${id}"]`).value);
        if (!year || year < 1900 || year > 3000) return;
        this._extraYears = this._extraYears || {};
        this._extraYears[id] = [...(this._extraYears[id] || []), year];
        this._render();
        break;
      }
      case "seed-toggle":
        this._openSeed = this._openSeed === id ? null : id;
        this._render();
        break;
      case "seed-plant":
        this._openModal({ type: "pick-year", id });
        break;
      case "seed-plant-year": {
        const year = Number(el.dataset.year || this.shadowRoot.querySelector("#pick-year")?.value);
        if (!year || year < 1900 || year > 3000) return;
        const x = (this._data.seeds || []).find((y) => y.id === id);
        this._openModal({
          type: "edit",
          plant: {
            variety_id: x.id,
            name: x.name,
            variety: x.variety,
            category: x.category,
            shop: x.shop,
            sowing_method: x.sowing_method,
            self_pollinating: x.self_pollinating,
            status: "planned",
            purchase_status: "to_buy",
            year,
          },
        });
        break;
      }
      case "seed-save": {
        const form = this.shadowRoot.querySelector("#seed-form");
        if (!form.reportValidity()) return;
        const seed = this._formData("#seed-form");
        for (const k of ["name", "variety", "category", "shop", "sow_period", "sowing_instructions", "notes"]) {
          if (seed[k] === null) seed[k] = "";
        }
        try {
          await this._hass.callWS({ type: "odlingsplan/seed/save", seed_id: this._modal.seed.id, seed });
          this._closeModal();
        } catch (err) {
          this.shadowRoot.querySelector("#form-error").textContent = err.message || String(err);
        }
        break;
      }
      case "seed-delete":
        if (!el.dataset.confirm) {
          el.dataset.confirm = "1";
          el.textContent = "Säker? Tryck igen";
          return;
        }
        await this._ws({ type: "odlingsplan/seed/delete", seed_id: id });
        this._closeModal();
        break;
      case "area-rows": {
        const m = this._currentMap();
        const rows = Number(this.shadowRoot.querySelector("#area-rows").value) || 0;
        const dir = this.shadowRoot.querySelector("#area-dir")?.checked ? 1 : 0;
        await this._saveAreas(
          m,
          m.areas.map((a) => (a.id === el.dataset.area ? { ...a, rows, row_direction: dir } : a))
        );
        break;
      }
      case "copy": {
        const p = this._plant(id);
        const year = (p.year || thisYear()) + 1;
        await this._ws({ type: "odlingsplan/plant/copy", plant_id: id, year });
        this._closeModal();
        this._year = year;
        this._tab = "plants";
        this._render();
        break;
      }
      case "map-create":
      case "map-new": {
        const input = this.shadowRoot.querySelector("#map-name");
        const name = input ? input.value : `Karta ${(this._data.maps || []).length + 1}`;
        const res = await this._ws({ type: "odlingsplan/map/save", map: { name } });
        this._mapId = res.id;
        this._render();
        break;
      }
      case "map-delete":
        if (!el.dataset.confirm) {
          el.dataset.confirm = "1";
          el.textContent = "Säker? Tryck igen";
          return;
        }
        await this._ws({ type: "odlingsplan/map/delete", map_id: id });
        this._mapId = null;
        break;
      case "draw-start":
        this._draw = { points: [], location: "", step: "points" };
        this._area = null;
        this._render();
        break;
      case "draw-undo":
        this._draw.points.pop();
        this._render();
        break;
      case "draw-cancel":
        this._draw = null;
        this._render();
        break;
      case "draw-done":
        this._draw.step = "name";
        this._render();
        this.shadowRoot.querySelector("#draw-location")?.focus();
        break;
      case "draw-save": {
        const loc = (this._draw.location || "").trim();
        if (!loc) {
          this.shadowRoot.querySelector("#draw-location")?.focus();
          return;
        }
        const m = this._currentMap();
        await this._saveAreas(m, [...m.areas, { location: loc, points: this._draw.points }]);
        this._draw = null;
        this._render();
        break;
      }
      case "area-delete": {
        if (!el.dataset.confirm) {
          el.dataset.confirm = "1";
          el.textContent = "Säker? Tryck igen";
          return;
        }
        const m = this._currentMap();
        await this._saveAreas(m, m.areas.filter((a) => a.id !== el.dataset.area));
        this._area = null;
        break;
      }
      case "area":
      case "map-click": {
        if (this._draw) {
          if (this._draw.step !== "points") return;
          const img = this.shadowRoot.querySelector(".map-wrap img");
          const r = img.getBoundingClientRect();
          const x = Math.round(((e.clientX - r.left) / r.width) * 10000) / 10000;
          const y = Math.round(((e.clientY - r.top) / r.height) * 10000) / 10000;
          this._draw.points.push([Math.min(Math.max(x, 0), 1), Math.min(Math.max(y, 0), 1)]);
          this._render();
          return;
        }
        this._area = a === "area" && this._area !== el.dataset.area ? el.dataset.area : null;
        this._render();
        break;
      }
    }
  }
}

function alertLike(host, message) {
  host.dispatchEvent(
    new CustomEvent("hass-notification", { detail: { message }, bubbles: true, composed: true })
  );
}

class OdlingsplanPanel extends OdlingsplanCard {
  constructor() {
    super();
    this.setAttribute("panel", "");
    this.shadowRoot.addEventListener("click", (e) => {
      if (e.target.closest("#menu")) {
        this.dispatchEvent(new Event("hass-toggle-menu", { bubbles: true, composed: true }));
      }
    });
  }

  set narrow(value) {
    this._narrow = value;
    const menu = this.shadowRoot.querySelector("#menu");
    if (menu) menu.style.display = value ? "" : "none";
  }

  set panel(_value) {}

  set route(_value) {}

  connectedCallback() {
    super.connectedCallback();
    if (!this.shadowRoot.querySelector("#main")) this._render();
  }
}

if (!customElements.get("odlingsplan-card")) {
  customElements.define("odlingsplan-card", OdlingsplanCard);
  customElements.define("odlingsplan-panel", OdlingsplanPanel);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: "odlingsplan-card",
    name: "Odlingsplan",
    description: "Plantor, vattning, inköp och bilder från Odlingsplan.",
    preview: false,
  });
  console.info(`%c ODLINGSPLAN %c ${VERSION} `, "background:#43a047;color:#fff", "");
}
