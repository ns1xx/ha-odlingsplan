/* Odlingsplan: card and sidebar panel for Home Assistant. No build step needed. */

const VERSION = "0.1.0";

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
  water: "Vattna",
  buy: "Inköp",
  settings: "Inställningar",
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
  button.btn { font: inherit; cursor: pointer; border-radius: 18px; padding: 6px 14px; border: 1px solid var(--primary-color);
    background: none; color: var(--primary-color); white-space: nowrap; }
  button.btn.primary { background: var(--primary-color); color: var(--text-primary-color, #fff); }
  button.btn.danger { border-color: var(--error-color); color: var(--error-color); }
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
        if (this._modal && this._modal.type !== "edit") this._renderModal();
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
      alertLike(this, err.message || String(err));
      throw err;
    }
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
      this.shadowRoot.addEventListener("click", (e) => this._onClick(e));
      this.shadowRoot.addEventListener("change", (e) => this._onChange(e));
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
    main.innerHTML = `${title}
      <div class="tabs">${Object.entries(TABS)
        .map(
          ([k, v]) =>
            `<button class="tab ${this._tab === k ? "active" : ""}" data-action="tab" data-tab="${k}">${v}${
              badges[k] ? `<span class="badge">${badges[k]}</span>` : ""
            }</button>`
        )
        .join("")}</div>
      <div id="content">${this._renderTab()}</div>`;
    this._fillImages(main);
    const q = main.querySelector("#q");
    if (q && this._focusSearch) {
      q.focus();
      q.setSelectionRange(q.value.length, q.value.length);
      this._focusSearch = false;
    }
  }

  _renderTab() {
    switch (this._tab) {
      case "water":
        return this._renderWater();
      case "buy":
        return this._renderBuy();
      case "settings":
        return this._renderSettings();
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
    const plants = this._data.plants.filter((p) => {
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
      <div class="row"><span>${this._data.plants.length} plantor</span>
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
      return html + `<div class="empty">${this._data.plants.length ? "Inga plantor matchar filtret." : "Inga plantor än. Tryck på Lägg till för att börja."}</div>`;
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
      p.location ? `<span class="chip">📍 ${esc(p.location)}</span>` : "",
      p.self_pollinating === true ? `<span class="chip">Självpollinerande</span>` : "",
      p.self_pollinating === false ? `<span class="chip">🐝 Behöver pollinering</span>` : "",
      p.purchase_status === "to_buy" ? `<span class="chip warn">🛒 Ska köpas${p.shop ? " · " + esc(p.shop) : ""}</span>` : "",
      p.purchase_status === "bought" ? `<span class="chip ok">Köpt</span>` : "",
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
        ${opts.compact ? "" : `<button class="icon" title="Bilder" data-action="photos" data-id="${p.id}">📷</button>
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
    el.innerHTML = `<div class="modal" data-action="backdrop"><div class="dialog">${body}</div></div>`;
    this._fillImages(el);
  }

  _editForm(p) {
    const s = this._data.settings;
    const dl = (id, list) => `<datalist id="${id}">${list.map((v) => `<option value="${esc(v)}">`).join("")}</datalist>`;
    const text = (key, label, extra = "") =>
      `<label>${label}<input name="${key}" value="${esc(p[key] ?? "")}" ${extra}></label>`;
    const date = (key, label) => `<label>${label}<input type="date" name="${key}" value="${esc(p[key] ?? "")}"></label>`;
    const sp = p.self_pollinating === true ? "yes" : p.self_pollinating === false ? "no" : "";
    return `<h2>${p.id ? "Redigera " + esc(p.name) : "Ny planta"}</h2>
      <form id="plant-form" class="grid" autocomplete="off">
        ${text("name", "Namn *", 'required placeholder="t.ex. Tomat"')}
        ${text("variety", "Sort", 'placeholder="t.ex. Gardener\'s Delight"')}
        ${text("category", "Kategori", 'list="dl-cat"')}
        ${text("location", "Plats", 'list="dl-loc"')}
        <label>Självpollinerande
          <select name="self_pollinating">
            <option value="" ${sp === "" ? "selected" : ""}>Vet ej</option>
            <option value="yes" ${sp === "yes" ? "selected" : ""}>Ja</option>
            <option value="no" ${sp === "no" ? "selected" : ""}>Nej</option>
          </select></label>
        <label>Status<select name="status">${Object.entries(STATUS)
          .map(([k, v]) => `<option value="${k}" ${p.status === k ? "selected" : ""}>${v}</option>`)
          .join("")}</select></label>
        <h3>Inköp</h3>
        ${text("shop", "Köps hos", 'list="dl-shop"')}
        <label>Köpstatus<select name="purchase_status">${Object.entries(PURCHASE)
          .map(([k, v]) => `<option value="${k}" ${p.purchase_status === k ? "selected" : ""}>${v}</option>`)
          .join("")}</select></label>
        <h3>Datum</h3>
        ${date("planned_sow_date", "Planerad sådd")}
        ${date("sown_date", "Sådd")}
        ${date("planted_date", "Utplanterad")}
        ${date("expected_harvest_date", "Förväntad skörd")}
        <h3>Vattning</h3>
        <label>Vattna var … dag<input type="number" min="1" max="60" name="watering_interval_days" value="${esc(p.watering_interval_days ?? "")}" placeholder="t.ex. 3"></label>
        ${date("last_watered", "Senast vattnad")}
        <label class="full">Anteckningar<textarea name="notes" rows="3">${esc(p.notes ?? "")}</textarea></label>
        ${dl("dl-cat", s.categories || [])}${dl("dl-loc", s.locations || [])}${dl("dl-shop", s.shops || [])}
      </form>
      <div class="error" id="form-error"></div>
      <div class="footer">
        ${p.id ? `<button class="btn danger" data-action="delete" data-id="${p.id}">Ta bort</button>` : ""}
        <span class="spacer"></span>
        <button class="btn" data-action="close">Avbryt</button>
        <button class="btn primary" data-action="save">Spara</button>
      </div>`;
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

  _readForm() {
    const form = this.shadowRoot.querySelector("#plant-form");
    const fd = new FormData(form);
    const data = {};
    for (const [k, v] of fd.entries()) data[k] = typeof v === "string" ? v.trim() : v;
    data.self_pollinating = data.self_pollinating === "yes" ? true : data.self_pollinating === "no" ? false : null;
    for (const k of ["planned_sow_date", "sown_date", "planted_date", "expected_harvest_date", "last_watered"]) {
      if (!data[k]) data[k] = null;
    }
    data.watering_interval_days = data.watering_interval_days ? Number(data.watering_interval_days) : null;
    return data;
  }

  // ------------------------------------------------------------ events

  _onInput(e) {
    if (e.target.id === "q") {
      this._filter.q = e.target.value;
      this._focusSearch = true;
      this._render();
    }
  }

  async _onChange(e) {
    const t = e.target;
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
          plant: { status: "planned", purchase_status: "to_buy", category: this._filter.category || "" },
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
