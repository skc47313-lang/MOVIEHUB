// =====================================================================
//  Hidden admin dashboard — opens only at  yoursite/#admin
//  Real security = Firebase Auth + Firestore Rules (firestore.rules).
//  This file can be public; without the admin UID nobody can read/write protected data.
// =====================================================================
import { isConfigured, fire, FB_VERSION, clearCache, driveImage, driveId } from "./data.js";
import { SITE_DEFAULTS } from "./config.js";
import { esc, slugify, icon, toast } from "./ui.js";
import { detect } from "./links.js";

document.body.dataset.admin = "1";
document.title = "Dashboard";
const nr = document.createElement("meta"); nr.name = "robots"; nr.content = "noindex, nofollow"; document.head.appendChild(nr);
const css = document.createElement("link"); css.rel = "stylesheet"; css.href = "assets/css/admin.css"; document.head.appendChild(css);
// admin has its own stylesheet + its own theme (never touches the public site theme)
document.querySelectorAll('link[rel="stylesheet"]').forEach(l => { if (!/admin\.css/.test(l.href)) l.remove(); });
const admTheme = () => { try { return localStorage.getItem("adm:theme") === "dark" ? "dark" : "light"; } catch (e) { return "light"; } };
document.documentElement.style.removeProperty("--accent");
document.documentElement.dataset.theme = admTheme();
document.body.innerHTML = `<div id="adm"></div><div id="toasts"></div>`;
const A = document.getElementById("adm");
const $ = (s, r = A) => r.querySelector(s);
const $$ = (s, r = A) => [...r.querySelectorAll(s)];

// ---------------------------------------------------------------------
// Backend adapter (Firebase or in-memory preview)
// ---------------------------------------------------------------------
let auth = null, authMod = null, fb = null, demoMode = false;
const S = { catalog: [], site: { ...SITE_DEFAULTS }, priv: {}, movies: {} };

const backend = {
  async loadAll() {
    if (demoMode) {
      const { DEMO } = await import("./demo.js");
      S.catalog = JSON.parse(JSON.stringify(DEMO.catalog)); S.movies = JSON.parse(JSON.stringify(DEMO.movies));
      S.site = { ...SITE_DEFAULTS, ...DEMO.site }; S.priv = {}; return;
    }
    const { db, fs } = fb;
    const [c, s, p] = await Promise.all([fs.getDoc(fs.doc(db, "meta", "catalog")), fs.getDoc(fs.doc(db, "meta", "site")), fs.getDoc(fs.doc(db, "private", "admin"))]);
    S.catalog = c.exists() ? (c.data().items || []) : [];
    S.catalog.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    S.site = { ...SITE_DEFAULTS, ...(s.exists() ? s.data() : {}) };
    S.priv = p.exists() ? p.data() : {};
  },
  async getMovie(id) {
    if (demoMode) return S.movies[id] || null;
    const { db, fs } = fb; const d = await fs.getDoc(fs.doc(db, "movies", id));
    return d.exists() ? { id: d.id, ...d.data() } : null;
  },
  async exists(id) { return !!(await this.getMovie(id)); },
  async saveMovie(movie) {
    const item = toItem(movie);
    if (demoMode) { S.movies[movie.id] = movie; upsertLocal(item); return; }
    const { db, fs } = fb;
    await fs.runTransaction(db, async tx => {
      const cref = fs.doc(db, "meta", "catalog");
      const c = await tx.get(cref);
      const items = (c.exists() ? c.data().items || [] : []).filter(x => x.id !== movie.id);
      items.unshift(item);
      tx.set(fs.doc(db, "movies", movie.id), movie);
      tx.set(cref, { items, updatedAt: Date.now() });
    });
    upsertLocal(item);
  },
  async deleteMovie(id) {
    if (!demoMode) {
      const { db, fs } = fb;
      await fs.runTransaction(db, async tx => {
        const cref = fs.doc(db, "meta", "catalog");
        const c = await tx.get(cref);
        const items = (c.exists() ? c.data().items || [] : []).filter(x => x.id !== id);
        tx.delete(fs.doc(db, "movies", id));
        tx.set(cref, { items, updatedAt: Date.now() });
      });
    } else delete S.movies[id];
    S.catalog = S.catalog.filter(x => x.id !== id);
    if ((S.site.hero || []).some(h => h.id === id)) { S.site.hero = S.site.hero.filter(h => h.id !== id); await this.saveSite({ hero: S.site.hero }); }
  },
  async saveSite(part) {
    Object.assign(S.site, part);
    if (demoMode) return;
    const { db, fs } = fb; await fs.setDoc(fs.doc(db, "meta", "site"), part, { merge: true });
  },
  async savePriv(part) {
    Object.assign(S.priv, part);
    if (demoMode) return;
    const { db, fs } = fb; await fs.setDoc(fs.doc(db, "private", "admin"), part, { merge: true });
  },
  async list(col) {
    if (demoMode) return col === "reports" ? [{ id: "r1", movieId: S.catalog[0]?.id, title: S.catalog[0]?.title, reason: "Video not playing (demo)", createdAt: null }] : [{ id: "q1", title: "Some Movie (2024) (demo)", name: "Rahul", note: "Hindi 720p" }];
    const { db, fs } = fb;
    const snap = await fs.getDocs(fs.query(fs.collection(db, col), fs.orderBy("createdAt", "desc"), fs.limit(100)));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  },
  async del(col, id) { if (demoMode) return; const { db, fs } = fb; await fs.deleteDoc(fs.doc(db, col, id)); },
  async allMovies() {
    if (demoMode) return Object.values(S.movies);
    const { db, fs } = fb; const snap = await fs.getDocs(fs.collection(db, "movies"));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  },
  async rebuildCatalog() {
    const movies = await this.allMovies();
    const items = movies.map(toItem).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    if (!demoMode) { const { db, fs } = fb; await fs.setDoc(fs.doc(db, "meta", "catalog"), { items, updatedAt: Date.now() }); }
    S.catalog = items; return items.length;
  },
  async importMovies(list) {
    if (demoMode) { list.forEach(m => { S.movies[m.id] = m; }); return this.rebuildCatalog(); }
    const { db, fs } = fb;
    for (let i = 0; i < list.length; i += 400) {
      const b = fs.writeBatch(db);
      list.slice(i, i + 400).forEach(m => b.set(fs.doc(db, "movies", m.id), m));
      await b.commit();
    }
    return this.rebuildCatalog();
  }
};
function toItem(m) {
  return { id: m.id, type: m.type || "movie", title: m.title, year: m.year || "", category: m.category || "", genres: m.genres || [], quality: m.quality || "", rating: m.rating || 0, badge: m.badge || "", poster: m.poster || "", backdrop: m.backdrop || "", language: m.language || "", createdAt: m.createdAt || Date.now() };
}
function upsertLocal(item) { S.catalog = [item, ...S.catalog.filter(x => x.id !== item.id)]; }

// ---------------------------------------------------------------------
// Boot / Auth
// ---------------------------------------------------------------------
boot();
async function boot() {
  if (!isConfigured) {
    A.innerHTML = `<div class="auth"><div class="auth-box">
      <h1>Setup needed</h1>
      <p class="mut">Firebase is not connected yet. Paste your firebaseConfig in <b>assets/js/config.js</b>.</p>
      <button class="ab ab-primary" id="prev">Preview dashboard (demo, nothing is saved)</button>
      <a class="ab ab-ghost" href="./">← Back to site</a></div></div>`;
    $("#prev").onclick = async () => { demoMode = true; await backend.loadAll(); shell(); };
    return;
  }
  A.innerHTML = `<div class="auth"><div class="spinner"></div></div>`;
  try {
    fb = await fire();
    authMod = await import(`https://www.gstatic.com/firebasejs/${FB_VERSION}/firebase-auth.js`);
  } catch (e) {
    A.innerHTML = `<div class="auth"><div class="auth-box"><h1>Connection problem</h1><p class="mut">Could not reach Firebase. Check your internet connection and reload.</p><button class="ab ab-primary" onclick="location.reload()">Reload</button></div></div>`;
    return;
  }
  auth = authMod.getAuth(fb.app);
  await authMod.setPersistence(auth, authMod.browserSessionPersistence);
  authMod.onAuthStateChanged(auth, async user => {
    if (!user) return loginView();
    try {
      await backend.loadAll();            // fails with permission-denied if not admin
      shell(); idleLogout();
    } catch (e) {
      console.warn(e);
      await authMod.signOut(auth);
      const c = e.code || "";
      loginView(c.includes("permission-denied") ? "Access denied: this account's UID is not the admin UID in Firestore Rules."
        : /not-found|NOT_FOUND|does not exist/i.test(c + e.message) ? "Firestore database not created yet. Firebase > Firestore Database > Create database."
        : "Could not load data: " + (c || e.message));
    }
  });
}

function loginView(err = "") {
  A.innerHTML = `<div class="auth"><form class="auth-box" id="lf" autocomplete="on">
    <h1>Sign in</h1>
    <label>Email<input type="email" name="email" required autocomplete="username"></label>
    <label>Password<input type="password" name="pass" required autocomplete="current-password"></label>
    <p class="err">${esc(err)}</p>
    <button class="ab ab-primary" type="submit">Sign in</button>
    <a class="ab ab-ghost" href="./">← Back to site</a>
  </form></div>`;
  $("#lf").onsubmit = async e => {
    e.preventDefault();
    const lock = JSON.parse(localStorage.getItem("adm:l") || '{"n":0,"t":0}');
    if (lock.n >= 5 && Date.now() - lock.t < 5 * 60000) { $(".err").textContent = "Too many attempts. Try again in a few minutes."; return; }
    const f = new FormData(e.target); const btn = $("button[type=submit]"); btn.disabled = true;
    try {
      await authMod.signInWithEmailAndPassword(auth, f.get("email"), f.get("pass"));
      localStorage.removeItem("adm:l");
    } catch (er) {
      const code = er.code || "";
      const cred = /invalid-credential|wrong-password|user-not-found|invalid-login|invalid-email/.test(code);
      if (cred) { const n = Date.now() - lock.t > 5 * 60000 ? 1 : lock.n + 1; localStorage.setItem("adm:l", JSON.stringify({ n, t: Date.now() })); }
      const MSG = {
        "api-key-not-valid": "Firebase API key is invalid. Copy the config again from Firebase > Project settings into assets/js/config.js.",
        "operation-not-allowed": "Email/Password sign-in is not enabled. Firebase > Authentication > Sign-in method > Email/Password > Enable.",
        "configuration-not-found": "Authentication is not set up. Firebase > Authentication > Get started, then enable Email/Password.",
        "too-many-requests": "Too many attempts. Please wait a few minutes.",
        "network-request-failed": "Network error. Check your internet connection.",
        "user-disabled": "This account is disabled in Firebase."
      };
      const key = Object.keys(MSG).find(k => code.includes(k));
      $(".err").textContent = cred ? "Wrong email or password. (Check the user exists in Firebase > Authentication > Users.)" : (key ? MSG[key] : "Sign-in failed: " + (code || er.message));
      btn.disabled = false;
    }
  };
}

function idleLogout() {
  let t; const reset = () => { clearTimeout(t); t = setTimeout(() => { authMod.signOut(auth); toast("Logged out (inactive)"); }, 30 * 60000); };
  ["pointerdown", "keydown"].forEach(ev => document.addEventListener(ev, reset)); reset();
}

// ---------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------
const NAV = [["dash", "Dashboard", "grid"], ["movies", "Movies", "film"], ["add", "Add Movie / Series", "plus"], ["hero", "Homepage Strip", "star"], ["cats", "Categories", "tv"], ["settings", "Settings", "info"], ["reports", "Reports", "flag"], ["requests", "Requests", "send"], ["tools", "Tools & SEO", "bolt"]];
let view = "dash";
function shell() {
  A.innerHTML = `
  <div class="adm">
    <aside class="side">
      <div class="side-logo">${icon("play")} <span>${esc(S.site.name)}</span><small>Admin</small></div>
      <nav>${NAV.map(([k, l, i]) => `<button data-v="${k}">${icon(i)} ${l}</button>`).join("")}</nav>
      <div class="side-foot">
        <a href="./" target="_blank">${icon("home")} View site</a>
        <button id="logout">${icon("close")} Logout</button>
      </div>
    </aside>
    <div class="main">
      <header class="mtop"><button class="ab-icon" id="mnav" aria-label="Menu">${icon("menu")}</button><h1 id="vt"></h1><span class="grow" style="flex:1"></span><button class="ab-icon" id="admTheme" aria-label="Switch light / dark" title="Switch light / dark">${icon("moon")}</button>${demoMode ? `<span class="demo-tag">Preview mode – not saved</span>` : ""}</header>
      <div id="view"></div>
    </div>
  </div>`;
  $$(".side nav button").forEach(b => b.onclick = () => { go(b.dataset.v); A.querySelector(".adm").classList.remove("navopen"); });
  $("#admTheme").onclick = () => { const t = admTheme() === "dark" ? "light" : "dark"; try { localStorage.setItem("adm:theme", t); } catch (e) { } document.documentElement.dataset.theme = t; };
  $("#mnav").onclick = () => A.querySelector(".adm").classList.toggle("navopen");
  $("#logout").onclick = async () => { if (demoMode) return location.reload(); await authMod.signOut(auth); clearCache(); };
  go("dash");
}
function go(v, arg) {
  view = v;
  $$(".side nav button").forEach(b => b.classList.toggle("on", b.dataset.v === v || (v === "edit" && b.dataset.v === "add")));
  $("#vt").textContent = { dash: "Dashboard", movies: "Movies", add: "Add Movie / Series", edit: "Edit", hero: "Homepage Poster Strip", cats: "Categories", settings: "Settings", reports: "Broken-link Reports", requests: "Movie Requests", tools: "Tools & SEO" }[v];
  const V = { dash: vDash, movies: vMovies, add: () => vForm(null), edit: () => vForm(arg), hero: vHero, cats: vCats, settings: vSettings, reports: () => vList("reports"), requests: () => vList("requests"), tools: vTools }[v];
  $("#view").innerHTML = `<div class="spinner"></div>`;
  Promise.resolve(V()).catch(e => { console.error(e); $("#view").innerHTML = `<p class="err">Error: ${esc(e.message)}</p>`; });
  window.scrollTo(0, 0);
}
const card = (t, body, extra = "") => `<section class="acard ${extra}"><h2>${t}</h2>${body}</section>`;
const busy = async (btn, fn) => { const t = btn.innerHTML; btn.disabled = true; btn.innerHTML = "Saving…"; try { await fn(); } catch (e) { console.error(e); toast("Error: " + e.message, "err"); } finally { btn.disabled = false; btn.innerHTML = t; } };

// ---------------------------------------------------------------------
// Views
// ---------------------------------------------------------------------
async function vDash() {
  const byCat = {};
  S.catalog.forEach(m => byCat[m.category || "—"] = (byCat[m.category || "—"] || 0) + 1);
  let rep = "–", req = "–";
  try { rep = (await backend.list("reports")).length; req = (await backend.list("requests")).length; } catch (e) { }
  $("#view").innerHTML = `
    <div class="stats">
      <div class="stat"><small>Total titles</small><b>${S.catalog.length}</b></div>
      <div class="stat"><small>Categories</small><b>${(S.site.categories || []).length}</b></div>
      <div class="stat"><small>Open reports</small><b>${rep}</b></div>
      <div class="stat"><small>Requests</small><b>${req}</b></div>
    </div>
    <div class="two">
      ${card("Quick actions", `<div class="qa"><button class="ab ab-primary" data-go="add">${icon("plus")} Add movie</button><button class="ab" data-go="hero">${icon("star")} Edit homepage strip</button><button class="ab" data-go="tools">${icon("bolt")} Generate sitemap</button><button class="ab" data-go="settings">${icon("info")} Site settings</button></div>`)}
      ${card("Titles by category", Object.entries(byCat).map(([k, n]) => `<div class="bar"><span>${esc(k)}</span><i style="--w:${Math.round(n / Math.max(1, S.catalog.length) * 100)}%"></i><b>${n}</b></div>`).join("") || `<p class="mut">No movies yet.</p>`)}
    </div>
    ${card("Recently added", tableHtml(S.catalog.slice(0, 8)))}`;
  $$("[data-go]").forEach(b => b.onclick = () => go(b.dataset.go));
  bindTable();
}

function tableHtml(list) {
  if (!list.length) return `<p class="mut">No movies yet. Click “Add Movie”.</p>`;
  return `<div class="tbl">${list.map(m => `<div class="tr">
    <img src="${esc(driveImage(m.poster, 120))}" alt="">
    <div class="tm"><b>${esc(m.title)}</b><small>${esc(m.year)} · ${esc(m.category)} · ${esc(m.quality)} ${m.badge ? `· <em>${esc(m.badge)}</em>` : ""}</small></div>
    <div class="ta">
      <a class="ab sm" href="movie.html?id=${encodeURIComponent(m.id)}" target="_blank">View</a>
      <button class="ab sm" data-edit="${esc(m.id)}">Edit</button>
      <button class="ab sm ab-danger" data-del="${esc(m.id)}">Delete</button>
    </div></div>`).join("")}</div>`;
}
function bindTable() {
  $$("[data-edit]").forEach(b => b.onclick = () => go("edit", b.dataset.edit));
  $$("[data-del]").forEach(b => b.onclick = async () => {
    const m = S.catalog.find(x => x.id === b.dataset.del);
    if (!confirm(`Delete “${m?.title}”? This cannot be undone.`)) return;
    await busy(b, async () => { await backend.deleteMovie(b.dataset.del); toast("Deleted", "ok"); go(view); });
  });
}

function vMovies() {
  $("#view").innerHTML = card("All titles", `
    <div class="filters"><input type="search" id="ms" placeholder="Search title…"><select id="mc"><option value="">All categories</option>${(S.site.categories || []).map(c => `<option>${esc(c)}</option>`).join("")}</select><button class="ab ab-primary" id="madd">${icon("plus")} Add</button></div>
    <div id="mlist"></div>`);
  const draw = () => {
    const q = $("#ms").value.toLowerCase(), c = $("#mc").value;
    $("#mlist").innerHTML = tableHtml(S.catalog.filter(m => (!q || m.title.toLowerCase().includes(q)) && (!c || m.category === c)));
    bindTable();
  };
  $("#ms").oninput = draw; $("#mc").onchange = draw; $("#madd").onclick = () => go("add");
  draw();
}

// ----------------------------- movie / series form -----------------------------
const QUICK_COLS = ["720p Drive", "1080p Drive"];
async function vForm(id) {
  const m = id ? await backend.getMovie(id) : null;
  if (id && !m) { $("#view").innerHTML = `<p class="err">Movie not found.</p>`; return; }
  const d = m || { genres: [], screenshots: [], downloads: [{ label: "480p", url: "", size: "" }, { label: "720p", url: "", size: "" }, { label: "1080p", url: "", size: "" }], badge: "NEW", quality: "HD", category: (S.site.categories || [])[0] || "" };
  const cats = S.site.categories || [];
  let type = (d.type === "series" || (d.seasons || []).length) ? "series" : "movie";
  const w1 = d.watchUrl || d.streamUrl || d.driveLink || "";
  const w2 = d.watchUrl2 || (!d.watchUrl && d.streamUrl && d.driveLink ? d.driveLink : "");

  // ---- series state ----
  const colsOf = s => { const c = []; (s.episodes || []).forEach(e => (e.links || []).forEach(l => { if (l.label && !c.includes(l.label)) c.push(l.label); })); return c; };
  let seasons = JSON.parse(JSON.stringify(d.seasons || [])).map(s => ({ name: s.name || "", cols: (s.cols && s.cols.length ? s.cols : colsOf(s)), packs: s.packs || [], episodes: (s.episodes || []).map(e => ({ title: e.title || "", watch: e.watch || "", links: e.links || [] })) }));
  const newSeason = n => ({ name: "Season " + n, cols: [...QUICK_COLS], packs: [], episodes: [] });
  if (!seasons.length) seasons = [newSeason(1)];
  let cur = 0, bulkOpen = false;

  $("#view").innerHTML = `<form id="mf" class="mform">
    ${card("Basic info", `<div class="g2">
      <div class="full fld"><span>Type</span><div class="seg"><label><input type="radio" name="type" value="movie" ${type === "movie" ? "checked" : ""}> Movie</label><label><input type="radio" name="type" value="series" ${type === "series" ? "checked" : ""}> Web Series</label></div></div>
      <label class="full">Title *<input name="title" required value="${esc(d.title || "")}" placeholder="Movie / series name"></label>
      <label>URL slug<input name="id" value="${esc(d.id || "")}" ${id ? "readonly" : ""} placeholder="auto from title"><small>${id ? "Slug is locked (keeps SEO links working)" : "Leave empty – generated automatically"}</small></label>
      <label>Release year<input name="year" type="number" min="1900" max="2100" value="${esc(d.year || "")}"></label>
      <label>Category<select name="category">${cats.map(c => `<option ${c === d.category ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></label>
      <label>Badge<select name="badge">${["", "NEW", "TRENDING", "POPULAR"].map(b => `<option value="${b}" ${b === (d.badge || "") ? "selected" : ""}>${b || "None"}</option>`).join("")}</select></label>
      <label>Genres<input name="genres" value="${esc((d.genres || []).join(", "))}" placeholder="Action, Thriller"></label>
      <label>Language<input name="language" value="${esc(d.language || "")}" placeholder="Hindi / Dual Audio"></label>
      <label>Quality label<input name="quality" value="${esc(d.quality || "")}" placeholder="HD / 4K / S1-2"></label>
      <label>Rating (0-10)<input name="rating" type="number" step="0.1" min="0" max="10" value="${esc(d.rating || "")}"></label>
      <label>Duration<input name="duration" value="${esc(d.duration || "")}" placeholder="2h 15m / 8 Episodes"></label>
      <label>Size info<input name="size" value="${esc(d.size || "")}" placeholder="480p 400MB · 720p 1GB"></label>
      <label>Director<input name="director" value="${esc(d.director || "")}"></label>
      <label class="full">Cast<input name="cast" value="${esc(d.cast || "")}" placeholder="Actor 1, Actor 2"></label>
      <label class="full">Description / Story<textarea name="description" rows="4">${esc(d.description || "")}</textarea></label>
      <label class="full">SEO tags<input name="tags" value="${esc((d.tags || []).join(", "))}" placeholder="movie name download, movie name hindi"><span style="margin-top:6px"><button type="button" class="ab sm" id="autoTags">Auto-generate tags from title</button></span></label>
    </div>`)}
    ${card("Images", `<div class="g2">
      ${imgField("poster", "Poster / Thumbnail (vertical) *", d.poster, 600)}
      ${imgField("backdrop", "Backdrop (wide, optional)", d.backdrop, 1600)}
      <label class="full">Screenshots (one URL per line)<textarea name="screenshots" rows="4" placeholder="https://… (any image link; Google Drive image links work too)">${esc((d.screenshots || []).join("\n"))}</textarea>
        <span class="uprow"><button type="button" class="ab sm" id="upShots">${icon("plus")} Upload screenshots</button><input type="file" id="fShots" accept="image/*" multiple hidden><small>${uploadReady() ? "Uploads go to your free image storage." : "Upload is not set up yet – see Settings › Image uploads, or paste image links."}</small></span></label>
      <div class="full shots-prev" id="shotsPrev"></div>
    </div>`)}
    <div id="cardMovie">${card("Watch & download (movie)", `<div class="g2">
      <label class="full">Watch link – any URL *<input name="watchUrl" value="${esc(w1)}" placeholder="Google Drive, pCloud, Dropbox, direct .mp4 / .m3u8, YouTube, embed link…"><span class="kind" id="k1"></span></label>
      <label class="full">Backup watch link (optional – used if the first one fails)<input name="watchUrl2" value="${esc(w2)}" placeholder="https://…"><span class="kind" id="k2"></span></label>
      <div class="full"><b class="lbl">Download links</b><div id="dls"></div><div class="qa"><button type="button" class="ab sm" id="addDl">${icon("plus")} Add link</button></div><small class="mut">Any link works – it opens in a new tab for the visitor (Drive, pCloud, Mega, Telegram, GoFile…). Label example: 720p.</small></div>
    </div>`)}</div>
    <div id="cardSeries">${card("Seasons & episodes (web series)", `
      <p class="mut" style="margin-bottom:10px">Add seasons, then episodes. Each episode can have a <b>Watch link</b> (plays on your site) and one download link per <b>column</b> (e.g. “720p Drive”, “720p Instant”, “1080p Drive”). Any URL is allowed.</p>
      <div id="serBox"></div>`)}</div>
    ${card("Trailer", `<label class="fld">YouTube trailer (optional)<input name="trailer" value="${esc(d.trailer || "")}" placeholder="https://youtu.be/…"></label>`)}
    <div class="savebar"><button type="button" class="ab" id="cancel">Cancel</button><button class="ab ab-primary" type="submit">${icon("send")} ${id ? "Update" : "Publish"}</button></div>
  </form>`;

  const form = $("#mf");
  form.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.tagName === "INPUT") e.preventDefault(); });
  const applyType = () => { type = form.elements.type.value; $("#cardMovie").hidden = type !== "movie"; $("#cardSeries").hidden = type !== "series"; };
  $$("input[name=type]").forEach(r => r.onchange = applyType); applyType();

  // movie: link check + download rows
  const KIND = { ok: ["drive", "direct", "hls", "dropbox", "youtube", "vimeo", "dailymotion", "embed"], warn: ["pcloud", "other"] };
  const kindText = u => {
    const k = detect(u);
    if (k.kind === "none") return ["", ""];
    if (k.kind === "invalid") return ["bad", k.label];
    if (k.kind === "drive") return ["ok", "✔ Google Drive – share as “Anyone with the link: Viewer”. MP4 (H.264 + AAC) plays best."];
    if (["direct", "hls", "dropbox"].includes(k.kind)) return ["ok", `✔ ${k.label} – plays in the full gesture player.`];
    if (["youtube", "vimeo", "dailymotion", "embed"].includes(k.kind)) return ["ok", `✔ ${k.label} – shown in an embedded player (swipe gestures not available).`];
    if (k.kind === "pcloud") return ["warn", "pCloud – we try to stream it; if the browser blocks it, visitors get an “Open in new tab” button."];
    return ["warn", "Unknown link – the player tries it as a video, then as a page. Visitors always get an “Open in new tab” link."];
  };
  [["watchUrl", "#k1"], ["watchUrl2", "#k2"]].forEach(([n, k]) => { const inp = $(`[name=${n}]`), out = $(k); const f = () => { const [c, t] = kindText(inp.value); out.className = "kind " + c; out.textContent = t; }; inp.oninput = f; f(); });
  const dlBox = $("#dls");
  const addDl = (x = { label: "", url: "", size: "" }) => {
    const r = document.createElement("div"); r.className = "dlrow";
    r.innerHTML = `<input placeholder="Label (720p)" value="${esc(x.label)}" class="dl-l"><input placeholder="Download URL (any link)" value="${esc(x.url)}" class="dl-u"><input placeholder="Size" value="${esc(x.size || "")}" class="dl-s"><button type="button" class="ab-icon" aria-label="Remove">${icon("close")}</button>`;
    r.querySelector("button").onclick = () => r.remove(); dlBox.appendChild(r);
  };
  (d.downloads || []).forEach(addDl);
  $("#addDl").onclick = () => addDl();

  // series editor
  const box = $("#serBox");
  const linkOf = (e, c) => ((e.links || []).find(l => l.label === c) || {}).url || "";
  const setLink = (e, c, v) => { e.links = e.links || []; const l = e.links.find(x => x.label === c); if (l) l.url = v; else e.links.push({ label: c, url: v }); };
  const serDraw = () => {
    const s = seasons[cur], q = s.cols.length;
    box.innerHTML = `
      <div class="stabs">${seasons.map((x, i) => `<button type="button" class="stab ${i === cur ? "on" : ""}" data-st="${i}">${esc(x.name || "Season " + (i + 1))}</button>`).join("")}<button type="button" class="ab sm" data-act="addSeason">${icon("plus")} Season</button></div>
      <div class="g2"><label>Season name<input data-sf="name" value="${esc(s.name)}" placeholder="Season 1"></label><div class="fld"><span>&nbsp;</span><button type="button" class="ab sm ab-danger" data-act="delSeason">Delete this season</button></div></div>
      <h3>Link columns <small>– one button per episode for each column</small></h3>
      <div class="cols">${s.cols.map((c, i) => `<span class="colchip">${esc(c)}<button type="button" data-rc="${i}" aria-label="Remove column">×</button></span>`).join("")}<span class="coladd"><input id="newCol" placeholder="e.g. 720p Instant"><button type="button" class="ab sm" data-act="addCol">Add</button></span></div>
      <h3>Episodes</h3>
      <div class="eps-scroll"><div>
        <div class="eprow head" style="--qc:${q}"><span>#</span><span>Title</span><span>Watch link</span>${s.cols.map(c => `<span>${esc(c)}</span>`).join("")}<span></span></div>
        ${s.episodes.map((e, i) => `<div class="eprow" style="--qc:${q}"><span class="n">${i + 1}</span>
          <input data-e="${i}" data-f="title" placeholder="Episode ${i + 1}" value="${esc(e.title)}">
          <input data-e="${i}" data-f="watch" placeholder="Watch link (optional)" value="${esc(e.watch)}">
          ${s.cols.map(c => `<input data-e="${i}" data-c="${esc(c)}" placeholder="${esc(c)} link" value="${esc(linkOf(e, c))}">`).join("")}
          <button type="button" class="ab-icon" data-re="${i}" aria-label="Remove episode">${icon("close")}</button></div>`).join("") || `<p class="mut">No episodes yet – add some below.</p>`}
      </div></div>
      <div class="qa" style="margin-top:8px"><button type="button" class="ab sm" data-act="addEp">${icon("plus")} Add episode</button>
        <span class="coladd"><input id="nEps" type="number" min="1" max="200" value="10" style="width:80px"><button type="button" class="ab sm" data-act="addN">Add N episodes</button></span></div>
      <details class="bulk" ${bulkOpen ? "open" : ""}><summary>Bulk paste links (fast)</summary><div class="g2">
        <label>Column<select id="bulkCol"><option value="__watch">Watch link</option>${s.cols.map(c => `<option>${esc(c)}</option>`).join("")}</select></label>
        <label class="full">One link per line – line 1 goes to Episode 1, line 2 to Episode 2… (missing episodes are created)<textarea id="bulkTxt" rows="5" placeholder="https://…"></textarea></label>
        <div class="full"><button type="button" class="ab sm ab-primary" data-act="applyBulk">Apply to episodes</button></div></div></details>
      <h3>Complete season packs <small>– optional (zip / full-season links)</small></h3>
      ${(s.packs || []).map((p, i) => `<div class="dlrow"><input data-p="${i}" data-pf="label" placeholder="Label" value="${esc(p.label || "")}"><input data-p="${i}" data-pf="url" class="dl-u" placeholder="Download URL" value="${esc(p.url || "")}"><input data-p="${i}" data-pf="size" placeholder="Size" value="${esc(p.size || "")}"><button type="button" class="ab-icon" data-rp="${i}" aria-label="Remove">${icon("close")}</button></div>`).join("")}
      <button type="button" class="ab sm" data-act="addPack">${icon("plus")} Add pack link</button>`;
  };
  const newEp = n => ({ title: "Episode " + n, watch: "", links: [] });
  box.addEventListener("input", e => {
    const t = e.target, s = seasons[cur];
    if (t.dataset.sf) s[t.dataset.sf] = t.value;
    else if (t.dataset.e != null) { const ep = s.episodes[+t.dataset.e]; if (t.dataset.f) ep[t.dataset.f] = t.value; else setLink(ep, t.dataset.c, t.value); }
    else if (t.dataset.p != null) s.packs[+t.dataset.p][t.dataset.pf] = t.value;
  });
  box.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    const s = seasons[cur];
    const bd = $("details.bulk", box); if (bd) bulkOpen = bd.open;
    if (b.dataset.st != null) cur = +b.dataset.st;
    else if (b.dataset.rc != null) { const c = s.cols[+b.dataset.rc]; if (!confirm(`Remove column “${c}” and its links from this season?`)) return; s.cols.splice(+b.dataset.rc, 1); s.episodes.forEach(x => x.links = (x.links || []).filter(l => l.label !== c)); }
    else if (b.dataset.re != null) s.episodes.splice(+b.dataset.re, 1);
    else if (b.dataset.rp != null) s.packs.splice(+b.dataset.rp, 1);
    else switch (b.dataset.act) {
      case "addSeason": seasons.push(newSeason(seasons.length + 1)); cur = seasons.length - 1; break;
      case "delSeason": if (!confirm("Delete this whole season?")) return; seasons.splice(cur, 1); if (!seasons.length) seasons.push(newSeason(1)); cur = Math.min(cur, seasons.length - 1); break;
      case "addCol": { const v = $("#newCol").value.trim(); if (!v || s.cols.includes(v)) return; s.cols.push(v); break; }
      case "addEp": s.episodes.push(newEp(s.episodes.length + 1)); break;
      case "addN": { const n = Math.max(1, Math.min(200, +$("#nEps").value || 1)); for (let i = 0; i < n; i++) s.episodes.push(newEp(s.episodes.length + 1)); break; }
      case "addPack": s.packs.push({ label: "Complete Season (zip)", url: "", size: "" }); break;
      case "applyBulk": {
        const col = $("#bulkCol").value, lines = $("#bulkTxt").value.split("\n").map(x => x.trim()).filter(Boolean);
        if (!lines.length) return toast("Paste some links first", "err");
        lines.forEach((u, i) => { while (s.episodes.length <= i) s.episodes.push(newEp(s.episodes.length + 1)); if (col === "__watch") s.episodes[i].watch = u; else setLink(s.episodes[i], col, u); });
        toast(`Applied ${lines.length} links`, "ok"); bulkOpen = false; break;
      }
      default: return;
    }
    serDraw();
  });
  box.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.id === "newCol") { e.preventDefault(); $('[data-act=addCol]', box).click(); } });
  serDraw();

  // images
  bindImgFields();
  $("#autoTags").onclick = () => {
    const f = $("#mf") || document.forms[0]; const g = n => (f.elements[n] ? String(f.elements[n].value).trim() : "");
    const t = g("title"); if (!t) return toast("Enter the title first", "err");
    const y = g("year"), lang = g("language") || "Hindi", cat = g("category");
    const tags = [`${t} download`, `${t} watch online`, `${t} ${y} full movie`.replace(/\s+/g, " "), `${t} ${lang}`, `${t} ${lang} dubbed`, `${t} 480p`, `${t} 720p`, `${t} 1080p`, `${t} HD`, `${t} free`, `${t} web series`.replace(" web series", g("type") === "series" ? " web series all episodes" : " movie"), cat, ...g("genres").split(",").map(x => x.trim())].filter(Boolean);
    f.elements.tags.value = [...new Set(tags)].join(", ");
  };
  const shotsPrev = () => { $("#shotsPrev").innerHTML = $("[name=screenshots]").value.split("\n").map(s => s.trim()).filter(Boolean).map(u => `<img src="${esc(driveImage(u, 400))}" alt="">`).join(""); };
  $("[name=screenshots]").oninput = shotsPrev; shotsPrev();
  $("#upShots").onclick = () => $("#fShots").click();
  $("#fShots").onchange = async e => {
    const files = [...e.target.files]; if (!files.length) return;
    await busy($("#upShots"), async () => {
      for (const f of files) { const u = await upload(f, 1280); const ta = $("[name=screenshots]"); ta.value = (ta.value.trim() + "\n" + u).trim(); }
      shotsPrev(); toast("Screenshots uploaded", "ok");
    });
    e.target.value = "";
  };

  if (!id) $("[name=title]").addEventListener("input", e => { const y = $("[name=year]").value; $("[name=id]").placeholder = slugify(e.target.value + (y ? " " + y : "")) || "auto from title"; });
  $("#cancel").onclick = () => go("movies");

  form.onsubmit = async e => {
    e.preventDefault();
    const f = new FormData(form);
    const g = k => String(f.get(k) || "").trim();
    const list = k => g(k).split(",").map(s => s.trim()).filter(Boolean);
    if (!g("poster")) return toast("Poster is required", "err");
    const isSeries = g("type") === "series";
    for (const k of ["watchUrl", "watchUrl2"]) if (g(k) && !/^https?:\/\//i.test(g(k))) return toast("Watch links must start with http:// or https://", "err");
    let slug = id || slugify(g("id") || (g("title") + (g("year") ? " " + g("year") : "")));
    if (!slug) return toast("Title is required", "err");
    const btn = e.submitter || $("#mf [type=submit]");
    await busy(btn, async () => {
      if (!id) { let n = 2, base = slug; while (await backend.exists(slug)) slug = `${base}-${n++}`; }
      const cleanSeasons = isSeries ? seasons.map((s, si) => ({
        name: (s.name || "").trim() || "Season " + (si + 1), cols: s.cols,
        packs: (s.packs || []).filter(p => (p.url || "").trim()).map(p => ({ label: (p.label || "").trim(), url: p.url.trim(), size: (p.size || "").trim() })),
        episodes: s.episodes.map((x, i) => ({ title: (x.title || "").trim() || "Episode " + (i + 1), watch: (x.watch || "").trim(), links: (x.links || []).filter(l => (l.url || "").trim()).map(l => ({ label: l.label, url: l.url.trim() })) })).filter(x => x.watch || x.links.length)
      })).filter(s => s.episodes.length || s.packs.length) : [];
      if (isSeries && !cleanSeasons.length) throw new Error("Add at least one episode (with a watch or download link)");
      const movie = {
        id: slug, type: isSeries ? "series" : "movie", title: g("title"), year: +g("year") || "", category: g("category"), badge: g("badge"),
        genres: list("genres"), language: g("language"), quality: g("quality"), rating: +g("rating") || 0,
        duration: g("duration"), size: g("size"), director: g("director"), cast: g("cast"),
        description: g("description"), tags: list("tags"),
        poster: driveImage(g("poster"), 600), backdrop: g("backdrop") ? driveImage(g("backdrop"), 1600) : "",
        screenshots: g("screenshots").split("\n").map(s => s.trim()).filter(Boolean).map(u => driveImage(u, 1280)),
        watchUrl: isSeries ? "" : g("watchUrl"), watchUrl2: isSeries ? "" : g("watchUrl2"), trailer: g("trailer"),
        downloads: isSeries ? [] : $$(".dlrow", dlBox).map(r => ({ label: r.querySelector(".dl-l").value.trim(), url: r.querySelector(".dl-u").value.trim(), size: r.querySelector(".dl-s").value.trim() })).filter(x => x.url),
        seasons: cleanSeasons,
        createdAt: m?.createdAt || Date.now(), updatedAt: Date.now()
      };
      await backend.saveMovie(movie);
      clearCache();
      toast(id ? "Updated ✔" : "Published ✔", "ok");
      go("movies");
    });
  };
}

function imgField(name, label, val = "", w = 600) {
  return `<div class="imgf" data-w="${w}"><label>${label}<input name="${name}" value="${esc(val || "")}" placeholder="Image URL (any link) or upload"></label>
    <div class="imgf-row"><div class="imgf-prev ${name}">${val ? `<img src="${esc(driveImage(val, 400))}" alt="">` : "No image"}</div>
    <div><button type="button" class="ab sm imgf-up">${icon("plus")} Upload image</button><input type="file" accept="image/*" hidden>${uploadReady() ? "" : `<br><small>Upload not set up – see Settings.</small>`}</div></div></div>`;
}
function bindImgFields(root = A) {
  root.querySelectorAll(".imgf").forEach(box => {
    const inp = box.querySelector("input[name]"), prev = box.querySelector(".imgf-prev"), file = box.querySelector("input[type=file]");
    const show = () => prev.innerHTML = inp.value.trim() ? `<img src="${esc(driveImage(inp.value.trim(), 400))}" alt="" onerror="this.replaceWith('Image failed to load')">` : "No image";
    inp.addEventListener("input", show);
    box.querySelector(".imgf-up").onclick = () => file.click();
    file.onchange = async () => {
      const f = file.files[0]; if (!f) return;
      await busy(box.querySelector(".imgf-up"), async () => { inp.value = await upload(f, +box.dataset.w); show(); toast("Image uploaded", "ok"); });
      file.value = "";
    };
  });
}

// ----- free image uploads: GitHub repo (via jsDelivr CDN) or ImgBB -----
const uploadReady = () => !!((S.priv.githubToken && S.priv.imgRepo) || S.priv.imgbbKey);
async function upload(file, maxW = 1280) {
  const p = S.priv;
  if (!uploadReady()) throw new Error("Image upload is not set up yet. Open Settings › Image uploads (free, 2 minutes) – or paste an image link instead.");
  const blob = await compress(file, maxW);
  if (p.githubToken && p.imgRepo) return ghUpload(blob, p);
  return imgbbUpload(blob, p.imgbbKey);
}
const toB64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1]); r.onerror = () => rej(new Error("Could not read image")); r.readAsDataURL(blob); });
const repoName = p => String(p.imgRepo || "").trim().replace(/^https?:\/\/github\.com\//, "").replace(/\.git$/, "").replace(/\/+$/, "");
async function ghUpload(blob, p) {
  const repo = repoName(p), branch = (p.imgBranch || "main").trim();
  const dt = new Date(), path = `uploads/${dt.getFullYear()}/${String(dt.getMonth() + 1).padStart(2, "0")}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}.webp`;
  const r = await fetch(`https://api.github.com/repos/${repo}/contents/${path}`, {
    method: "PUT", headers: { Authorization: `Bearer ${p.githubToken.trim()}`, Accept: "application/vnd.github+json", "Content-Type": "application/json" },
    body: JSON.stringify({ message: "upload image", content: await toB64(blob), branch })
  });
  if (!r.ok) {
    let msg = ""; try { msg = (await r.json()).message || ""; } catch (e) { }
    throw new Error(r.status === 401 ? "GitHub token is invalid or expired – create a new one in Settings."
      : r.status === 404 ? "GitHub repo not found, or the token has no access to it. Check the repo name (owner/name) and give the token “Contents: Read and write”."
      : r.status === 409 || r.status === 422 ? "GitHub could not save the file (is the repo empty? Add a README first, and check the branch name): " + msg
      : "GitHub error " + r.status + ": " + msg);
  }
  return `https://cdn.jsdelivr.net/gh/${repo}@${branch}/${path}`;
}
async function imgbbUpload(blob, key) {
  const fd = new FormData(); fd.append("image", blob, "img.webp");
  const r = await fetch(`https://api.imgbb.com/1/upload?key=${encodeURIComponent(key.trim())}`, { method: "POST", body: fd });
  const j = await r.json().catch(() => ({}));
  if (!j.success) throw new Error("ImgBB: " + (j.error?.message || "upload failed – check your API key"));
  return j.data.url;
}
function compress(file, maxW) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => {
      const s = Math.min(1, maxW / im.naturalWidth);
      const c = document.createElement("canvas"); c.width = Math.round(im.naturalWidth * s); c.height = Math.round(im.naturalHeight * s);
      c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
      c.toBlob(b => b ? res(b) : rej(new Error("Compress failed")), "image/webp", 0.85);
      URL.revokeObjectURL(im.src);
    };
    im.onerror = () => rej(new Error("Invalid image"));
    im.src = URL.createObjectURL(file);
  });
}

// ----------------------------- homepage poster strip -----------------------------
function vHero() {
  let ids = (S.site.hero || []).map(h => h.id).filter(id => S.catalog.some(m => m.id === id));
  let heroOn = S.site.heroOn !== false;
  const byId = id => S.catalog.find(m => m.id === id);
  const draw = () => {
    $("#view").innerHTML = card("Homepage poster strip", `
      <div class="fld" style="margin-bottom:14px"><span>Show the poster strip on the homepage</span><div class="seg"><label><input type="radio" name="heroOn" value="1" ${heroOn ? "checked" : ""}> On</label><label><input type="radio" name="heroOn" value="0" ${heroOn ? "" : "checked"}> Off</label></div>
        <small>Off = the strip disappears completely and the page moves up (no empty space). Your selection below is kept for when you switch it on again.</small></div>
      <div id="heroBody" ${heroOn ? "" : 'style="opacity:.5"'}>
      <p class="mut" style="margin-bottom:12px">The auto-scrolling row of posters under the header. Pick titles and order them. <b>If the list is empty, the latest 20 titles are shown automatically.</b></p>
      <div id="hrows">${ids.map((id, i) => { const m = byId(id); return `<div class="hrow" data-i="${i}"><img src="${esc(driveImage(m.poster, 120))}" alt=""><b>${esc(m.title)} <small>${esc(m.year)}</small></b><button type="button" class="ab-icon up" title="Up">▲</button><button type="button" class="ab-icon dn" title="Down">▼</button><button type="button" class="ab-icon rm" title="Remove">${icon("close")}</button></div>`; }).join("") || `<p class="mut">Automatic mode (latest 20).</p>`}</div>
      <div class="qa" style="margin-top:12px">
        <select id="hadd" style="max-width:340px"><option value="">+ Add a title…</option>${S.catalog.filter(m => !ids.includes(m.id)).map(m => `<option value="${esc(m.id)}">${esc(m.title)} (${esc(m.year)})</option>`).join("")}</select>
        <button class="ab ab-primary" id="saveS">${icon("send")} Save</button>
        <button class="ab" id="autoS">Reset to automatic</button>
      </div></div>`);
    $$("input[name=heroOn]").forEach(r => r.onchange = () => { heroOn = r.value === "1"; $("#heroBody").style.opacity = heroOn ? "" : ".5"; });
    $$(".hrow").forEach(el => {
      const i = +el.dataset.i;
      el.querySelector(".up").onclick = () => { if (i > 0) [ids[i - 1], ids[i]] = [ids[i], ids[i - 1]]; draw(); };
      el.querySelector(".dn").onclick = () => { if (i < ids.length - 1) [ids[i + 1], ids[i]] = [ids[i], ids[i + 1]]; draw(); };
      el.querySelector(".rm").onclick = () => { ids.splice(i, 1); draw(); };
    });
    $("#hadd").onchange = e => { if (e.target.value && ids.length < 30) { ids.push(e.target.value); draw(); } };
    $("#autoS").onclick = () => { ids = []; draw(); };
    $("#saveS").onclick = e => busy(e.currentTarget, async () => { await backend.saveSite({ hero: ids.map(id => ({ id })), heroOn }); clearCache(); toast(heroOn ? "Poster strip saved ✔" : "Poster strip is now OFF on the homepage ✔", "ok"); });
  };
  draw();
}

// ----------------------------- categories -----------------------------
function vCats() {
  $("#view").innerHTML = card("Categories (menu)", `
    <p class="mut">One category per line. The first ones appear in the header, the rest under “More”. Movies pick their category from this list.</p>
    <form class="g2" id="cf">
      <label class="full">Categories<textarea name="cats" rows="8">${esc((S.site.categories || []).join("\n"))}</textarea></label>
      <label>How many to show in header (rest go to More)<input type="number" name="navMain" min="0" max="6" value="${S.site.navMain ?? 3}"></label>
      <div class="full"><button class="ab ab-primary" type="submit">${icon("send")} Save categories</button></div>
    </form>`);
  $("#cf").onsubmit = e => { e.preventDefault(); const f = new FormData(e.target); busy(e.submitter, async () => { await backend.saveSite({ categories: String(f.get("cats")).split("\n").map(s => s.trim()).filter(Boolean), navMain: +f.get("navMain") }); clearCache(); toast("Saved ✔", "ok"); }); };
}

// ----------------------------- settings -----------------------------
function vSettings() {
  const s = S.site, p = S.priv;
  const PRESETS = ["#e11d48", "#2563eb", "#16a34a", "#ea580c", "#7c3aed", "#0f766e"];
  let acc = s.accent || "";
  $("#view").innerHTML = `<form id="sf">
    ${card("Website", `<div class="g2">
      <label>Site name<input name="name" value="${esc(s.name)}"></label>
      <label>Site URL (GitHub Pages link)<input name="url" value="${esc(s.url)}" placeholder="${esc(new URL("./", location.href).href)}"></label>
      <label class="full">Tagline / SEO description<input name="tagline" value="${esc(s.tagline)}"></label>
      <label>Contact email<input name="email" type="email" value="${esc(s.email)}"></label>
      <label>Telegram channel link<input name="telegram" value="${esc(s.telegram)}" placeholder="https://t.me/…"></label>
      <label class="full">Announcement bar (top, optional)<input name="announcement" value="${esc(s.announcement)}" placeholder="e.g. New movies added daily!"></label>
      <label class="full">Footer note<input name="footerNote" value="${esc(s.footerNote)}"></label>
    </div>`)}
    ${card("Appearance", `<div class="g2">
      <div class="full fld"><span>Default theme for visitors</span><div class="seg"><label><input type="radio" name="theme" value="light" ${s.theme !== "dark" ? "checked" : ""}> Light</label><label><input type="radio" name="theme" value="dark" ${s.theme === "dark" ? "checked" : ""}> Dark</label></div>
        <small>Visitors can switch with the sun/moon button in the header. Their own choice is saved only in their own browser – it never changes the site for anyone else, and it never affects this dashboard.</small></div>
      <div class="full fld"><span>Brand colour (buttons, highlights)</span>
        <div class="swatches" id="sws">${PRESETS.map(c => `<button type="button" class="sw" data-c="${c}" style="background:${c}" aria-label="${c}"></button>`).join("")}<input type="color" id="accPick" value="${acc || "#e11d48"}"><button type="button" class="ab sm" id="accReset">Default</button></div></div>
    </div>`)}
    ${card("SEO &amp; Analytics", `<div class="g2">
      <label class="full">Extra keywords for the whole site (comma separated)<input name="keywords" value="${esc(s.keywords || "")}" placeholder="free movies, hindi dubbed, hd movies download"><small>Added to the homepage keywords. Every movie page already gets automatic tags: title + download / watch online / 720p / 1080p / language / genres, plus the SEO tags you type for that title.</small></label>
      <label class="full">Google Analytics ID (optional)<input name="gaId" value="${esc(s.gaId || "")}" placeholder="G-XXXXXXXXXX"><small>Leave empty for no tracking. Visitors count then appears in your Google Analytics account.</small></label>
    </div>`)}
    ${card("Player (optional)", `<div class="g2">
      <label class="full">Google Drive API key (optional – only for Drive links; makes streaming more reliable)<input name="driveApiKey" value="${esc(s.driveApiKey || "")}" placeholder="AIza…"><small>Restrict the key to your website address in Google Cloud. Not needed for other kinds of links.</small></label>
    </div>`)}
    ${card("Image uploads (free)", `
      <div class="note" style="margin-bottom:14px"><b>Option A – GitHub (recommended, unlimited &amp; fast).</b> 1) On GitHub create a <b>second, public repo</b> just for images, e.g. <code>moviehub-img</code> (tick “Add a README”). 2) GitHub › Settings › Developer settings › Fine-grained tokens › Generate: repository access = <i>only that image repo</i>, permission <i>Contents: Read and write</i>. 3) Paste the repo name and token below. Images are served through the free jsDelivr CDN.<br><br><b>Option B – ImgBB</b> (free key from api.imgbb.com). <br><br>You can always skip uploads and just paste any image link. These keys are stored in a private, admin-only record.</div>
      <div class="g2">
        <label>GitHub image repo (owner/name)<input name="imgRepo" value="${esc(p.imgRepo || "")}" placeholder="skc47313-lang/moviehub-img"></label>
        <label>Branch<input name="imgBranch" value="${esc(p.imgBranch || "main")}" placeholder="main"></label>
        <label class="full">GitHub token<input name="githubToken" type="password" autocomplete="off" value="${esc(p.githubToken || "")}" placeholder="github_pat_…"></label>
        <div class="full"><button type="button" class="ab sm" id="ghTest">Test GitHub connection</button> <span class="kind" id="ghRes"></span></div>
        <label class="full">ImgBB API key (alternative)<input name="imgbbKey" value="${esc(p.imgbbKey || "")}" placeholder="optional"></label>
      </div>`)}
    <div class="savebar"><button class="ab ab-primary" type="submit">${icon("send")} Save settings</button></div>
  </form>`;
  const pick = $("#accPick");
  const mark = () => $$("#sws .sw").forEach(b => b.classList.toggle("on", b.dataset.c === acc));
  $$("#sws .sw").forEach(b => b.onclick = () => { acc = b.dataset.c; pick.value = acc; mark(); });
  pick.oninput = () => { acc = pick.value; mark(); };
  $("#accReset").onclick = () => { acc = ""; pick.value = "#e11d48"; mark(); };
  mark();
  $("#ghTest").onclick = async () => {
    const out = $("#ghRes"), tok = $("[name=githubToken]").value.trim(), repo = repoName({ imgRepo: $("[name=imgRepo]").value });
    if (!tok || !repo) { out.className = "kind bad"; out.textContent = "Enter repo and token first"; return; }
    out.className = "kind"; out.textContent = "Checking…";
    try {
      const r = await fetch(`https://api.github.com/repos/${repo}`, { headers: { Authorization: `Bearer ${tok}`, Accept: "application/vnd.github+json" } });
      const j = await r.json();
      if (r.ok && j.permissions && j.permissions.push) { out.className = "kind ok"; out.textContent = "✔ Connected – uploads will work" + (j.private ? " (note: repo is private; images will not load publicly – make it public)" : ""); }
      else if (r.ok) { out.className = "kind bad"; out.textContent = "Repo found, but the token cannot write. Give it “Contents: Read and write”."; }
      else { out.className = "kind bad"; out.textContent = r.status === 401 ? "Token invalid or expired" : r.status === 404 ? "Repo not found or token has no access" : "GitHub error " + r.status; }
    } catch (e) { out.className = "kind bad"; out.textContent = "Network error"; }
  };
  $("#sf").onsubmit = e => {
    e.preventDefault(); const f = new FormData(e.target); const g = k => String(f.get(k) || "").trim();
    busy(e.submitter, async () => {
      let url = g("url"); if (url && !url.endsWith("/")) url += "/";
      await backend.saveSite({ name: g("name"), url, tagline: g("tagline"), email: g("email"), telegram: g("telegram"), announcement: g("announcement"), footerNote: g("footerNote"), driveApiKey: g("driveApiKey"), keywords: g("keywords"), gaId: g("gaId"), theme: g("theme") === "dark" ? "dark" : "light", accent: acc });
      await backend.savePriv({ imgbbKey: g("imgbbKey"), githubToken: g("githubToken"), imgRepo: repoName({ imgRepo: g("imgRepo") }), imgBranch: g("imgBranch") || "main" });
      clearCache(); toast("Settings saved ✔", "ok");
    });
  };
}

// ----------------------------- reports / requests -----------------------------
async function vList(col) {
  const list = await backend.list(col);
  const date = t => t && t.toDate ? t.toDate().toLocaleString() : "";
  $("#view").innerHTML = card(col === "reports" ? "Reports from users" : "Requests from users", list.length ? `<div class="tbl">${list.map(r => `<div class="tr">
      <div class="tm"><b>${esc(r.title || "")}</b><small>${col === "reports" ? esc(r.reason) : esc([r.name, r.note].filter(Boolean).join(" · "))} ${date(r.createdAt) ? "· " + date(r.createdAt) : ""}</small></div>
      <div class="ta">${col === "reports" && r.movieId ? `<button class="ab sm" data-edit="${esc(r.movieId)}">Fix movie</button>` : ""}${col === "requests" ? `<button class="ab sm" data-addreq="${esc(r.title)}">Add</button>` : ""}<button class="ab sm ab-danger" data-rm="${esc(r.id)}">${col === "reports" ? "Resolve" : "Delete"}</button></div>
    </div>`).join("")}</div>` : `<p class="mut">Nothing here 🎉</p>`);
  $$("[data-edit]").forEach(b => b.onclick = () => go("edit", b.dataset.edit));
  $$("[data-addreq]").forEach(b => b.onclick = () => { go("add"); setTimeout(() => { const t = $("[name=title]"); if (t) t.value = b.dataset.addreq; }, 300); });
  $$("[data-rm]").forEach(b => b.onclick = () => busy(b, async () => { await backend.del(col, b.dataset.rm); b.closest(".tr").remove(); toast("Done", "ok"); }));
}

// ----------------------------- tools -----------------------------
function vTools() {
  $("#view").innerHTML = `
    ${card("Sitemap for Google Search Console", `<p class="mut">After adding new titles, download sitemap.xml, replace the old file in your GitHub repo, then resubmit it in Search Console.</p><button class="ab ab-primary" id="sm">${icon("download")} Download sitemap.xml</button>`)}
    ${card("Get found on Google – checklist", `<ol class="mut" style="margin:0 0 0 18px;line-height:1.7"><li>Search Console is already verified (the <code>google100c95d1bb879abe.html</code> file must stay in the repo).</li><li>Download <b>sitemap.xml</b> above, replace the file in your GitHub repo, then in Search Console › Sitemaps submit <code>sitemap.xml</code>.</li><li>Do this every time you add several new titles. Google reads each title page automatically (title, description, tags, poster and structured data are generated for every movie).</li><li>In Search Console › URL inspection you can paste a new movie link and press <b>Request indexing</b> to speed it up.</li><li>Fill <b>SEO tags</b> (use the Auto-generate button) and a good description for every title – it helps ranking.</li></ol>`)}
    ${card("Backup", `<p class="mut">Back up all titles and settings to a JSON file. You can import it again any time.</p><div class="qa"><button class="ab" id="ex">${icon("download")} Export backup</button><button class="ab" id="im">${icon("plus")} Import backup</button><input type="file" id="imf" accept=".json" hidden></div>`)}
    ${card("Maintenance", `<p class="mut">If a title is missing on the home page, rebuild the catalog from the movies collection.</p><button class="ab" id="rb">${icon("bolt")} Rebuild catalog</button>`)}`;
  $("#sm").onclick = () => {
    const base = (S.site.url || new URL("./", location.href).href).replace(/\/?$/, "/");
    if (!/^https?:\/\//.test(base)) return toast("Add your Site URL in Settings first", "err");
    const today = new Date().toISOString().slice(0, 10);
    const pages = ["", "about.html", "contact.html", "privacy-policy.html", "terms.html", "dmca.html", "disclaimer.html"];
    const cats = (S.site.categories || []).map(c => "?cat=" + encodeURIComponent(c));
    const x = s => s.replace(/&/g, "&amp;");
    const urls = [...pages.map(p => `<url><loc>${x(base + p)}</loc><lastmod>${today}</lastmod><changefreq>${p ? "yearly" : "daily"}</changefreq><priority>${p ? "0.3" : "1.0"}</priority></url>`),
      ...cats.map(c => `<url><loc>${x(base + c)}</loc><changefreq>daily</changefreq><priority>0.6</priority></url>`),
      ...S.catalog.map(m => `<url><loc>${x(base + "movie.html?id=" + encodeURIComponent(m.id))}</loc><lastmod>${new Date(m.createdAt || Date.now()).toISOString().slice(0, 10)}</lastmod><changefreq>weekly</changefreq><priority>0.8</priority></url>`)];
    dl("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`, "application/xml");
    toast(`sitemap.xml ready (${urls.length} URLs)`, "ok");
  };
  $("#ex").onclick = e => busy(e.currentTarget, async () => { const movies = await backend.allMovies(); dl(`backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ site: S.site, movies }, null, 1), "application/json"); });
  $("#im").onclick = () => $("#imf").click();
  $("#imf").onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const j = JSON.parse(await f.text());
      if (!Array.isArray(j.movies)) throw new Error("Invalid backup file");
      if (!confirm(`Import ${j.movies.length} movies? Titles with the same slug will be overwritten.`)) return;
      const n = await backend.importMovies(j.movies.filter(m => m.id && m.title));
      if (j.site) { const { demo, _active, ...site } = j.site; await backend.saveSite(site); }
      clearCache(); toast(`Imported. Catalog: ${n} titles`, "ok");
    } catch (er) { toast("Import failed: " + er.message, "err"); }
    e.target.value = "";
  };
  $("#rb").onclick = e => busy(e.currentTarget, async () => { const n = await backend.rebuildCatalog(); clearCache(); toast(`Catalog rebuilt: ${n} titles`, "ok"); });
}
function dl(name, text, type) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove();
}
