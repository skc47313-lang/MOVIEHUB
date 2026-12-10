// Shared UI: header, footer, theme, mobile nav, cards, toast, modals, PWA
import { cachedBoot, loadBoot, withDefaults, submitPublic, isConfigured } from "./data.js";
import { driveImage } from "./links.js";

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const slugify = s => String(s || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
export const img = (u, w) => driveImage(u, w);

const P = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  search: '<circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="m20 20-4-4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  play: '<path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z"/>',
  info: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 11v6M12 7.5v.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  star: '<path d="m12 2.8 2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z"/>',
  cal: '<rect x="3.5" y="5" width="17" height="15" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3.5 10h17M8 3v4M16 3v4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  chevL: '<path d="m15 5-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
  chevR: '<path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
  chevD: '<path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
  arrowR: '<path d="M5 12h14m-5-5 5 5-5 5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
  film: '<rect x="3" y="4" width="18" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4" stroke="currentColor" stroke-width="2"/>',
  tv: '<rect x="3" y="7" width="18" height="13" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="m8 3 4 4 4-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  grid: '<rect x="3" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  close: '<path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  plus: '<path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  download: '<path d="M12 4v11m-5-5 5 5 5-5M5 20h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
  share: '<circle cx="18" cy="5.5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="18.5" r="2.5"/><path d="m8.2 10.8 7.6-4.1M8.2 13.2l7.6 4.1" stroke="currentColor" stroke-width="2"/>',
  flag: '<path d="M5 21V4m0 0h11l-2 4 2 4H5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  send: '<path d="m3 11 18-8-8 18-2-8z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  app: '<rect x="6" y="2.5" width="12" height="19" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10.5 18.5h3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  telegram: '<path d="M21.5 4.2 2.9 11.4c-1.2.5-1.2 1.2-.2 1.5l4.8 1.5 1.8 5.6c.2.6.4.8.9.8.4 0 .6-.2.9-.4l2.3-2.2 4.8 3.5c.9.5 1.5.2 1.7-.8l3.1-14.8c.3-1.3-.5-1.9-1.5-1.4zM8.6 14.1l9.6-6.1c.5-.3.9-.1.5.2l-7.9 7.2-.3 3.3z"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" fill="none" stroke="currentColor" stroke-width="2"/>',
  sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5.3 5.3 7 7M17 17l1.7 1.7M5.3 18.7 7 17M17 7l1.7-1.7" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  heart: '<path d="M12 20.5s-8-4.9-8-10.6A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8 2.9c0 5.7-8 10.6-8 10.6z"/>',
  moon: '<path d="M20.5 14.3A8.5 8.5 0 0 1 9.7 3.5a8.5 8.5 0 1 0 10.8 10.8z"/>',
  ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  whatsapp: '<path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.3 14.2c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.4-.7-2.8-1.1-4.6-4-4.8-4.2-.1-.2-1.1-1.5-1.1-2.9s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.2.1.3 0 .5l-.4.6-.4.4c-.1.1-.3.3-.1.6.2.3.7 1.2 1.5 1.9 1 .9 1.9 1.2 2.2 1.3.3.1.4.1.6-.1l.8-1c.2-.3.4-.2.6-.1l1.9.9c.3.1.5.2.5.3.1.2.1.7-.1 1.4z"/>'
};
export function icon(n, cls = "") { return `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${P[n] || ""}</svg>`; }


// ---------------- My List + Recently viewed (stored only on the visitor's device) ----------------
const lsj = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return Array.isArray(v) ? v : d; } catch (e) { return d; } };
const lsw = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };
export const favs = {
  list: () => lsj("mh:fav", []),
  has: id => favs.list().includes(id),
  toggle(id) { let l = favs.list(); const on = !l.includes(id); l = on ? [id, ...l] : l.filter(x => x !== id); lsw("mh:fav", l.slice(0, 200)); return on; }
};
export const hist = { list: () => lsj("mh:hist", []), add(id) { lsw("mh:hist", [id, ...hist.list().filter(x => x !== id)].slice(0, 24)); } };

// ---------------- Theme (per visitor; admin only controls the default) ----------------
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } };
export function currentTheme() { return document.documentElement.dataset.theme === "dark" ? "dark" : "light"; }
function paintTheme(t) {
  document.documentElement.dataset.theme = t;
  const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = t === "dark" ? "#171a20" : "#ffffff";
}
export function toggleTheme() { const t = currentTheme() === "dark" ? "light" : "dark"; lsSet("mh:theme", t); paintTheme(t); }
// Admin default applies only while the visitor has not picked their own theme.
function applyLook(site) {
  if (!lsGet("mh:theme")) paintTheme(site.theme === "dark" ? "dark" : "light");
  const root = document.documentElement.style;
  if (site.accent && /^#[0-9a-f]{3,8}$/i.test(site.accent)) root.setProperty("--accent", site.accent); else root.removeProperty("--accent");
}

export function badgeHtml(b) { return b ? `<span class="badge">${esc(b)}</span>` : ""; }
export function reveal(root = document) { $$("img:not(.in)", root).forEach(i => { if (i.complete && i.naturalWidth) i.classList.add("in"); }); }
const IMG_ATTR = `onload="this.classList.add('in')" onerror="this.onerror=null;this.src='assets/img/poster-fallback.svg';this.classList.add('in')"`;
export { IMG_ATTR };

export function cardHtml(m, i = 99) {
  const meta = [m.type === "series" ? "Series" : "", m.year, m.language].filter(Boolean).join(" · ");
  return `<a class="card" href="movie.html?id=${encodeURIComponent(m.id)}" title="${esc(m.title)}">
    <div class="card-img">
      <img ${i < 6 ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" src="${esc(img(m.poster, 400))}" alt="${esc(m.title)} poster" ${IMG_ATTR}>
      ${m.quality ? `<span class="tag-q">${esc(m.quality)}</span>` : ""}${badgeHtml(m.badge)}
    </div>
    <h3 class="card-title">${esc(m.title)}</h3>
    <div class="card-meta">${m.rating ? `<span class="r">★ ${Number(m.rating).toFixed(1)}</span> · ` : ""}${esc(meta)}</div>
  </a>`;
}

// ---------------- Toast & Modal ----------------
export function toast(msg, type = "") {
  let wrap = $("#toasts");
  if (!wrap) { wrap = document.createElement("div"); wrap.id = "toasts"; document.body.appendChild(wrap); }
  const t = document.createElement("div");
  t.className = "toast " + type; t.textContent = msg; wrap.appendChild(t);
  setTimeout(() => t.classList.add("out"), 2800); setTimeout(() => t.remove(), 3300);
}
export function modal(title, bodyHtml, onMount) {
  const m = document.createElement("div");
  m.className = "modal";
  m.innerHTML = `<div class="modal-box" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="modal-head"><h3>${esc(title)}</h3><button class="icon-btn m-close" aria-label="Close">${icon("close")}</button></div><div class="modal-body">${bodyHtml}</div></div>`;
  document.body.appendChild(m);
  requestAnimationFrame(() => m.classList.add("show"));
  const close = () => { m.classList.remove("show"); setTimeout(() => m.remove(), 200); document.removeEventListener("keydown", k); };
  const k = e => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", k);
  m.addEventListener("click", e => { if (e.target === m || e.target.closest(".m-close")) close(); });
  onMount && onMount(m, close);
  return close;
}

export function openRequest() {
  modal("Request a Movie / Series", `
    <form class="form" id="reqForm">
      <label>Movie / Series name *<input name="title" required maxlength="150" placeholder="e.g. Movie name (2024)"></label>
      <label>Your name<input name="name" maxlength="60" placeholder="Optional"></label>
      <label>Note<textarea name="note" maxlength="400" rows="3" placeholder="Language, quality, season…"></textarea></label>
      <button class="btn btn-primary" type="submit">${icon("send")} Send Request</button>
    </form>`, (m, close) => {
    $("#reqForm", m).addEventListener("submit", async e => {
      e.preventDefault();
      const f = new FormData(e.target);
      const last = +(lsGet("mh:lastReq") || 0);
      if (Date.now() - last < 60000) return toast("Please wait a minute before sending another request.", "err");
      try {
        await submitPublic("requests", { title: String(f.get("title")).slice(0, 150), name: String(f.get("name") || "").slice(0, 60), note: String(f.get("note") || "").slice(0, 400) });
        lsSet("mh:lastReq", Date.now());
        toast("Request sent! We'll try to add it soon.", "ok"); close();
      } catch (er) { toast("Could not send. Try again later.", "err"); }
    });
  });
}

// ---------------- Header / Footer ----------------
const logoHtml = site => `<span class="logo-mark">${icon("play")}</span><span>${esc(site.name)}</span>`;
function headerHtml(site, active) {
  const cats = site.categories || [];
  const n = site.navMain ?? 4;
  const main = cats.slice(0, n), more = cats.slice(n);
  return `
  ${site.announcement ? `<div class="announce">${esc(site.announcement)}</div>` : ""}
  ${site.demo ? `<div class="announce demo">Demo mode - showing sample titles.</div>` : ""}
  <header class="topbar">
    <div class="wrap topbar-in">
      <a href="./" class="logo" aria-label="${esc(site.name)} home">${logoHtml(site)}</a>
      <nav class="nav hide-m" aria-label="Categories">
        <a class="nl ${active === "home" ? "active" : ""}" href="./">Home</a>
        ${main.map((c, i) => `<a class="nl ${i > 2 ? "xl" : ""} ${active === c ? "active" : ""}" href="./?cat=${encodeURIComponent(c)}">${esc(c)}</a>`).join("")}
        <div class="dd"><button class="nl dd-btn" type="button">More ${icon("chevD")}</button><div class="dd-menu">${more.map(c => `<a href="./?cat=${encodeURIComponent(c)}">${esc(c)}</a>`).join("")}<a href="./?sort=top">Top Rated</a><a href="./?sort=latest">Latest</a><a href="./?list=fav">My List</a></div></div>
      </nav>
      <form class="search hide-m" action="./" role="search">
        ${icon("search")}<input type="search" name="q" placeholder="Search movies, series…" aria-label="Search" autocomplete="off">
        <div class="suggest"></div>
      </form>
      <div class="top-actions">
        <button class="icon-btn show-m js-search" aria-label="Search">${icon("search")}</button>
        <button class="icon-btn theme-btn js-theme" title="Switch light / dark theme" aria-label="Switch light / dark theme">${icon("moon", "i-moon")}${icon("sun", "i-sun")}</button>
        <button class="icon-btn js-request hide-m" title="Request a movie" aria-label="Request a movie">${icon("plus")}</button>
        <button class="icon-btn js-install" title="Install app" aria-label="Install app" hidden>${icon("app")}</button>
        <button class="icon-btn show-m js-menu" aria-label="Menu">${icon("menu")}</button>
      </div>
    </div>
  </header>
  <div class="msearch"><form action="./" role="search" class="search">${icon("search")}<input type="search" name="q" placeholder="Search movies, series…" aria-label="Search"><button type="button" class="icon-btn js-msclose" aria-label="Close">${icon("close")}</button><div class="suggest"></div></form></div>
  <aside class="drawer" aria-label="Menu"><div class="drawer-box">
    <div class="drawer-head"><a href="./" class="logo" style="padding:0">${logoHtml(site)}</a><button class="icon-btn js-dclose" aria-label="Close">${icon("close")}</button></div>
    <a href="./">${icon("home")} Home</a>
    ${cats.map((c, i) => `<a href="./?cat=${encodeURIComponent(c)}">${icon(["film", "bolt", "tv"][i % 3])} ${esc(c)}</a>`).join("")}
    <a href="./?sort=top">${icon("star")} Top Rated</a>
    <a href="./?list=fav">${icon("heart")} My List</a>
    <button class="js-request">${icon("plus")} Request a Movie</button>
    ${site.telegram ? `<a href="${esc(site.telegram)}" target="_blank" rel="noopener">${icon("telegram")} Join Telegram</a>` : ""}
    <hr><a href="about.html">About</a><a href="contact.html">Contact</a><a href="privacy-policy.html">Privacy Policy</a><a href="terms.html">Terms</a><a href="dmca.html">DMCA</a><a href="disclaimer.html">Disclaimer</a>
  </div></aside>`;
}

function footerHtml(site, active) {
  const y = new Date().getFullYear();
  return `<footer class="footer"><div class="wrap">
    <div class="foot-grid">
      <div><a href="./" class="logo">${logoHtml(site)}</a>
        <p class="muted">${esc(site.tagline)}</p>
        ${site.telegram ? `<a class="btn btn-tg sm" style="display:inline-flex" href="${esc(site.telegram)}" target="_blank" rel="noopener">${icon("telegram")} Join Telegram</a>` : ""}
      </div>
      <div><h4>Browse</h4>${(site.categories || []).slice(0, 6).map(c => `<a href="./?cat=${encodeURIComponent(c)}">${esc(c)}</a>`).join("")}</div>
      <div><h4>Help</h4><a href="./?list=fav">My List</a><a href="about.html">About Us</a><a href="contact.html">Contact Us</a><button class="linkbtn js-request">Request a Movie</button></div>
      <div><h4>Legal</h4><a href="privacy-policy.html">Privacy Policy</a><a href="terms.html">Terms &amp; Conditions</a><a href="dmca.html">DMCA</a><a href="disclaimer.html">Disclaimer</a></div>
    </div>
    <p class="foot-note">${esc(site.footerNote || "")}</p>
    <p class="copy">© ${y} ${esc(site.name)}. All rights reserved.</p>
  </div></footer>
  <nav class="bnav" aria-label="Mobile navigation">
    <a href="./" class="${active === "home" ? "on" : ""}">${icon("home")}<span>Home</span></a>
    <button class="js-search">${icon("search")}<span>Search</span></button>
    <button class="js-menu">${icon("grid")}<span>Categories</span></button>
    <button class="js-request">${icon("plus")}<span>Request</span></button>
  </nav>`;
}

let _catalogForSuggest = null, _bound = false;
export function setSuggestCatalog(c) { _catalogForSuggest = c; }

// Renders header + footer immediately (no waiting for the network).
// Optional Google Analytics (id is set by the admin in Settings). Loaded once, after the page is usable.
let _ga = "";
function loadAnalytics(site) {
  const id = String(site.gaId || "").trim();
  if (!/^G-[A-Z0-9]{4,}$/i.test(id) || _ga === id || site.demo) return;
  _ga = id;
  const go = () => {
    const sc = document.createElement("script"); sc.async = true; sc.src = "https://www.googletagmanager.com/gtag/js?id=" + id; document.head.appendChild(sc);
    window.dataLayer = window.dataLayer || []; window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag("js", new Date()); window.gtag("config", id);
  };
  ("requestIdleCallback" in window) ? requestIdleCallback(go, { timeout: 3000 }) : setTimeout(go, 1500);
}
export function renderShell(site, active = "") {
  const h = $("#site-header"), f = $("#site-footer");
  if (h) h.innerHTML = headerHtml(site, active);
  if (f) f.innerHTML = footerHtml(site, active);
  applyLook(site);
  loadAnalytics(site);
  document.body.classList.add("ready");

  if (!_bound) {
    _bound = true;
    const closeDrawer = () => $(".drawer")?.classList.remove("open");
    document.addEventListener("click", e => {
      const t = e.target.closest("button, a");
      if (!t) { $$(".dd.open").forEach(d => d.classList.remove("open")); return; }
      if (t.classList.contains("js-request")) { e.preventDefault(); closeDrawer(); openRequest(); }
      else if (t.classList.contains("js-theme")) toggleTheme();
      else if (t.classList.contains("js-menu")) $(".drawer")?.classList.add("open");
      else if (t.classList.contains("js-dclose")) closeDrawer();
      else if (t.classList.contains("js-search")) { $(".msearch")?.classList.add("open"); setTimeout(() => $(".msearch input")?.focus(), 50); }
      else if (t.classList.contains("js-msclose")) $(".msearch")?.classList.remove("open");
      else if (t.classList.contains("dd-btn")) t.parentElement.classList.toggle("open");
      if (!t.classList.contains("dd-btn")) $$(".dd.open").forEach(d => d.classList.remove("open"));
    });
    document.addEventListener("click", e => { if (e.target.classList?.contains("drawer")) closeDrawer(); });
    initPWA();
  }

  $$(".search").forEach(form => {
    const inp = $("input", form), box = $(".suggest", form);
    const q0 = new URLSearchParams(location.search).get("q"); if (q0) inp.value = q0;
    inp.addEventListener("input", async () => {
      const q = inp.value.trim().toLowerCase();
      if (q.length < 2) { box.innerHTML = ""; box.classList.remove("on"); return; }
      if (!_catalogForSuggest) { _catalogForSuggest = (cachedBoot() || {}).catalog || []; }
      const res = _catalogForSuggest.filter(m => (m.title + " " + (m.genres || []).join(" ") + " " + m.year).toLowerCase().includes(q)).slice(0, 6);
      box.innerHTML = res.map(m => `<a href="movie.html?id=${encodeURIComponent(m.id)}"><img src="${esc(img(m.poster, 120))}" alt=""><span><b>${esc(m.title)}</b><small>${esc(m.year || "")} · ${esc(m.category || "")}</small></span></a>`).join("") || `<p class="muted">No results</p>`;
      box.classList.add("on");
    });
    inp.addEventListener("blur", () => setTimeout(() => box.classList.remove("on"), 200));
  });
}

const sig = s => JSON.stringify([s.name, s.tagline, s.categories, s.navMain, s.announcement, s.telegram, s.footerNote, s.theme, s.accent, s.demo, s.heroOn, s.keywords, s.gaId]);
export const siteChanged = (a, b) => sig(a) !== sig(b);

// For simple pages (legal, 404): instant shell from cache; first visit waits once for the server.
export async function mountShell(active = "") {
  const c = cachedBoot();
  let site = c ? c.site : withDefaults({});
  if (!c && isConfigured) { try { site = (await loadBoot()).site; } catch (e) { } }
  renderShell(site, active);
  if (c) loadBoot().then(b => { if (siteChanged(site, b.site)) { site = b.site; renderShell(site, active); } }).catch(() => { });
  return site;
}

// ---------------- PWA (installable browser app) ----------------
let deferredPrompt = null;
function initPWA() {
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    navigator.serviceWorker.register("sw.js").catch(() => { });
  }
  window.addEventListener("beforeinstallprompt", e => {
    e.preventDefault(); deferredPrompt = e;
    $$(".js-install").forEach(b => b.hidden = false);
  });
  document.addEventListener("click", async e => {
    if (!e.target.closest(".js-install") || !deferredPrompt) return;
    deferredPrompt.prompt(); await deferredPrompt.userChoice; deferredPrompt = null;
    $$(".js-install").forEach(b => b.hidden = true);
  });
}

// ---------------- SEO helpers ----------------
export function setMeta({ title, description, image, url, type = "website", keywords }) {
  if (title) document.title = title;
  const set = (sel, attr, val) => { if (!val) return; let el = document.head.querySelector(sel); if (!el) { el = document.createElement(sel.startsWith("link") ? "link" : "meta"); const m = sel.match(/\[(\w+)="([^"]+)"\]/); el.setAttribute(m[1], m[2]); document.head.appendChild(el); } el.setAttribute(attr, val); };
  set('meta[name="description"]', "content", description);
  set('meta[name="keywords"]', "content", keywords);
  set('meta[property="og:image:alt"]', "content", title);
  set('meta[property="og:title"]', "content", title);
  set('meta[property="og:description"]', "content", description);
  set('meta[property="og:image"]', "content", image);
  set('meta[property="og:url"]', "content", url);
  set('meta[property="og:type"]', "content", type);
  set('meta[name="twitter:title"]', "content", title);
  set('meta[name="twitter:description"]', "content", description);
  set('meta[name="twitter:image"]', "content", image);
  set('link[rel="canonical"]', "href", url);
}
export function jsonLd(obj, id = "ld-dyn") {
  let s = document.getElementById(id);
  if (!s) { s = document.createElement("script"); s.type = "application/ld+json"; s.id = id; document.head.appendChild(s); }
  s.textContent = JSON.stringify(obj);
}
