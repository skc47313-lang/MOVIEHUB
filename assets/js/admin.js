// =====================================================================
//  Hidden admin dashboard — opens only at  yoursite/#admin
//  Real security = Firebase Auth + Firestore Rules (firestore.rules).
//  This file can be public; without the admin UID nobody can read/write protected data.
// =====================================================================
import { isConfigured, fire, FB_VERSION, clearCache, driveImage, driveId } from "./data.js";
import { SITE_DEFAULTS } from "./config.js";
import { esc, slugify, icon, toast } from "./ui.js";

document.body.dataset.admin = "1";
document.title = "Dashboard";
const nr = document.createElement("meta"); nr.name = "robots"; nr.content = "noindex, nofollow"; document.head.appendChild(nr);
const css = document.createElement("link"); css.rel = "stylesheet"; css.href = "assets/css/admin.css"; document.head.appendChild(css);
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
  return { id: m.id, title: m.title, year: m.year || "", category: m.category || "", genres: m.genres || [], quality: m.quality || "", rating: m.rating || 0, badge: m.badge || "", poster: m.poster || "", backdrop: m.backdrop || "", language: m.language || "", createdAt: m.createdAt || Date.now() };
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
      loginView("Access denied.");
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
      const n = Date.now() - lock.t > 5 * 60000 ? 1 : lock.n + 1;
      localStorage.setItem("adm:l", JSON.stringify({ n, t: Date.now() }));
      $(".err").textContent = "Wrong email or password."; btn.disabled = false;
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
const NAV = [["dash", "Dashboard", "grid"], ["movies", "Movies", "film"], ["add", "Add Movie", "plus"], ["hero", "Hero Slider", "star"], ["cats", "Categories", "tv"], ["settings", "Settings", "info"], ["reports", "Reports", "flag"], ["requests", "Requests", "send"], ["tools", "Tools & SEO", "bolt"]];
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
      <header class="mtop"><button class="ab-icon" id="mnav" aria-label="Menu">${icon("menu")}</button><h1 id="vt"></h1>${demoMode ? `<span class="demo-tag">Preview mode – not saved</span>` : ""}</header>
      <div id="view"></div>
    </div>
  </div>`;
  $$(".side nav button").forEach(b => b.onclick = () => { go(b.dataset.v); A.querySelector(".adm").classList.remove("navopen"); });
  $("#mnav").onclick = () => A.querySelector(".adm").classList.toggle("navopen");
  $("#logout").onclick = async () => { if (demoMode) return location.reload(); await authMod.signOut(auth); clearCache(); };
  go("dash");
}
function go(v, arg) {
  view = v;
  $$(".side nav button").forEach(b => b.classList.toggle("on", b.dataset.v === v || (v === "edit" && b.dataset.v === "add")));
  $("#vt").textContent = { dash: "Dashboard", movies: "Movies", add: "Add Movie", edit: "Edit Movie", hero: "Hero Slider", cats: "Categories", settings: "Settings", reports: "Broken-link Reports", requests: "Movie Requests", tools: "Tools & SEO" }[v];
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
      ${card("Quick actions", `<div class="qa"><button class="ab ab-primary" data-go="add">${icon("plus")} Add movie</button><button class="ab" data-go="hero">${icon("star")} Edit hero slider</button><button class="ab" data-go="tools">${icon("bolt")} Generate sitemap</button><button class="ab" data-go="settings">${icon("info")} Site settings</button></div>`)}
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

// ----------------------------- movie form -----------------------------
async function vForm(id) {
  const m = id ? await backend.getMovie(id) : null;
  if (id && !m) { $("#view").innerHTML = `<p class="err">Movie not found.</p>`; return; }
  const d = m || { genres: [], screenshots: [], downloads: [{ label: "480p", url: "", size: "" }, { label: "720p", url: "", size: "" }, { label: "1080p", url: "", size: "" }], badge: "NEW", quality: "HD", category: (S.site.categories || [])[0] || "" };
  const cats = S.site.categories || [];
  $("#view").innerHTML = `<form id="mf" class="mform">
    ${card("Basic info", `<div class="g2">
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
      <label class="full">SEO tags<input name="tags" value="${esc((d.tags || []).join(", "))}" placeholder="movie name download, movie name hindi"></label>
    </div>`)}
    ${card("Images", `<div class="g2">
      ${imgField("poster", "Poster / Thumbnail (vertical) *", d.poster, 600)}
      ${imgField("backdrop", "Backdrop (wide, for hero & page)", d.backdrop, 1600)}
      <label class="full">Screenshots (one URL per line)<textarea name="screenshots" rows="4" placeholder="https://… (Google Drive image links work too)">${esc((d.screenshots || []).join("\n"))}</textarea>
        <span class="uprow"><button type="button" class="ab sm" id="upShots">${icon("plus")} Upload screenshots</button><input type="file" id="fShots" accept="image/*" multiple hidden><small>To upload, add a free ImgBB key in Settings – or paste Drive image links.</small></span></label>
      <div class="full shots-prev" id="shotsPrev"></div>
    </div>`)}
    ${card("Video & downloads", `<div class="g2">
      <label class="full">Google Drive link (watch online) *<input name="driveLink" value="${esc(d.driveLink || "")}" placeholder="https://drive.google.com/file/d/XXXX/view?usp=sharing"><small id="dlChk"></small></label>
      <label class="full">Direct video URL (optional, best quality player)<input name="streamUrl" value="${esc(d.streamUrl || "")}" placeholder="https://…/movie.mp4  (optional)"></label>
      <div class="full"><b class="lbl">Download links</b><div id="dls"></div><button type="button" class="ab sm" id="addDl">${icon("plus")} Add link</button><small class="mut"> Label like 480p / 720p / 1080p. Google Drive links work.</small></div>
      <label class="full">YouTube trailer (optional)<input name="trailer" value="${esc(d.trailer || "")}" placeholder="https://youtu.be/…"></label>
    </div>`)}
    <div class="savebar"><button type="button" class="ab" id="cancel">Cancel</button><button class="ab ab-primary" type="submit">${icon("send")} ${id ? "Update movie" : "Publish movie"}</button></div>
  </form>`;

  // downloads editor
  const dlBox = $("#dls");
  const addDl = (x = { label: "", url: "", size: "" }) => {
    const r = document.createElement("div"); r.className = "dlrow";
    r.innerHTML = `<input placeholder="Label" value="${esc(x.label)}" class="dl-l"><input placeholder="Drive / download URL" value="${esc(x.url)}" class="dl-u"><input placeholder="Size" value="${esc(x.size || "")}" class="dl-s"><button type="button" class="ab-icon" aria-label="Remove">${icon("close")}</button>`;
    r.querySelector("button").onclick = () => r.remove(); dlBox.appendChild(r);
  };
  (d.downloads || []).forEach(addDl);
  $("#addDl").onclick = () => addDl();

  // drive link check
  const chk = () => { const v = $("[name=driveLink]").value.trim(); $("#dlChk").innerHTML = !v ? "Share the file in Drive as 'Anyone with the link – Viewer'." : driveId(v) ? `✔ File ID: <code>${esc(driveId(v))}</code> — MP4 (H.264 + AAC) plays best in browsers.` : `<span class="err">This does not look like a valid Drive file link.</span>`; };
  $("[name=driveLink]").oninput = chk; chk();

  // image fields
  bindImgFields();
  const shotsPrev = () => { $("#shotsPrev").innerHTML = $("[name=screenshots]").value.split("\n").map(s => s.trim()).filter(Boolean).map(u => `<img src="${esc(driveImage(u, 400))}" alt="">`).join(""); };
  $("[name=screenshots]").oninput = shotsPrev; shotsPrev();
  $("#upShots").onclick = () => $("#fShots").click();
  $("#fShots").onchange = async e => {
    const files = [...e.target.files]; if (!files.length) return;
    const btn = $("#upShots");
    await busy(btn, async () => {
      for (const f of files) { const u = await upload(f, 1280); const ta = $("[name=screenshots]"); ta.value = (ta.value.trim() + "\n" + u).trim(); }
      shotsPrev(); toast("Screenshots uploaded", "ok");
    });
    e.target.value = "";
  };

  // auto slug
  if (!id) $("[name=title]").addEventListener("input", e => { const y = $("[name=year]").value; $("[name=id]").placeholder = slugify(e.target.value + (y ? " " + y : "")) || "auto from title"; });
  $("#cancel").onclick = () => go("movies");

  $("#mf").onsubmit = async e => {
    e.preventDefault();
    const f = new FormData(e.target);
    const g = k => String(f.get(k) || "").trim();
    const list = k => g(k).split(",").map(s => s.trim()).filter(Boolean);
    if (!g("poster")) return toast("Poster is required", "err");
    let slug = id || slugify(g("id") || (g("title") + (g("year") ? " " + g("year") : "")));
    if (!slug) return toast("Title is required", "err");
    const btn = e.submitter || $("#mf [type=submit]");
    await busy(btn, async () => {
      if (!id) { let n = 2, base = slug; while (await backend.exists(slug)) slug = `${base}-${n++}`; }
      const movie = {
        id: slug, title: g("title"), year: +g("year") || "", category: g("category"), badge: g("badge"),
        genres: list("genres"), language: g("language"), quality: g("quality"), rating: +g("rating") || 0,
        duration: g("duration"), size: g("size"), director: g("director"), cast: g("cast"),
        description: g("description"), tags: list("tags"),
        poster: driveImage(g("poster"), 600), backdrop: g("backdrop") ? driveImage(g("backdrop"), 1600) : "",
        screenshots: g("screenshots").split("\n").map(s => s.trim()).filter(Boolean).map(u => driveImage(u, 1280)),
        driveLink: g("driveLink"), streamUrl: g("streamUrl"), trailer: g("trailer"),
        downloads: $$(".dlrow").map(r => ({ label: r.querySelector(".dl-l").value.trim(), url: r.querySelector(".dl-u").value.trim(), size: r.querySelector(".dl-s").value.trim() })).filter(x => x.url),
        createdAt: m?.createdAt || Date.now(), updatedAt: Date.now()
      };
      await backend.saveMovie(movie);
      clearCache();
      toast(id ? "Movie updated ✔" : "Movie published ✔", "ok");
      go("movies");
    });
  };
}

function imgField(name, label, val = "", w = 600) {
  return `<div class="imgf" data-w="${w}"><label>${label}<input name="${name}" value="${esc(val || "")}" placeholder="Image URL ya Drive image link"></label>
    <div class="imgf-row"><div class="imgf-prev ${name}">${val ? `<img src="${esc(driveImage(val, 400))}" alt="">` : "No image"}</div>
    <div><button type="button" class="ab sm imgf-up">${icon("plus")} Upload image</button><input type="file" accept="image/*" hidden></div></div></div>`;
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

// Compress in browser, then upload to ImgBB (free). Key stays in admin-only Firestore doc.
async function upload(file, maxW = 1280) {
  const key = S.priv.imgbbKey;
  if (!key) throw new Error("Add your free ImgBB API key in Settings – or paste an image URL");
  const blob = await compress(file, maxW);
  const fd = new FormData(); fd.append("image", blob, "img.webp");
  const r = await fetch(`https://api.imgbb.com/1/upload?key=${encodeURIComponent(key)}`, { method: "POST", body: fd });
  const j = await r.json();
  if (!j.success) throw new Error(j.error?.message || "Upload failed");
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

// ----------------------------- hero slider -----------------------------
function vHero() {
  let slides = JSON.parse(JSON.stringify(S.site.hero || []));
  const opts = sel => `<option value="">— choose movie —</option>` + S.catalog.map(m => `<option value="${esc(m.id)}" ${m.id === sel ? "selected" : ""}>${esc(m.title)} (${esc(m.year)})</option>`).join("");
  const draw = () => {
    $("#view").innerHTML = card("Home page hero slider", `
      <p class="mut">Control the big banner (slider) on the home page. If empty, the latest 5 titles are shown automatically. Max 8 slides.</p>
      <div id="slides">${slides.map((s, i) => `<div class="slide-ed" data-i="${i}">
        <div class="se-n">${i + 1}</div>
        <div class="se-f g2">
          <label>Movie<select class="se-id">${opts(s.id)}</select></label>
          <label>Tagline<input class="se-tl" value="${esc(s.tagline || "")}" placeholder="e.g. Baba Yaga is back…"></label>
          ${imgField("hero" + i, "Custom banner image (optional, wide 1600×600)", s.image || "", 1600)}
        </div>
        <div class="se-a"><button type="button" class="ab-icon up" title="Up">▲</button><button type="button" class="ab-icon dn" title="Down">▼</button><button type="button" class="ab-icon rm" title="Remove">${icon("close")}</button></div>
      </div>`).join("") || `<p class="mut">No slides. Auto mode on (latest 5).</p>`}</div>
      <div class="qa"><button class="ab" id="addS" ${slides.length >= 8 ? "disabled" : ""}>${icon("plus")} Add slide</button><button class="ab ab-primary" id="saveS">${icon("send")} Save slider</button></div>`);
    bindImgFields($("#view"));
    const collect = () => { slides = $$(".slide-ed").map(el => ({ id: el.querySelector(".se-id").value, tagline: el.querySelector(".se-tl").value.trim(), image: el.querySelector(".imgf input[name]").value.trim() })); };
    $$(".slide-ed").forEach(el => {
      const i = +el.dataset.i;
      el.querySelector(".up").onclick = () => { collect(); if (i > 0) [slides[i - 1], slides[i]] = [slides[i], slides[i - 1]]; draw(); };
      el.querySelector(".dn").onclick = () => { collect(); if (i < slides.length - 1) [slides[i + 1], slides[i]] = [slides[i], slides[i + 1]]; draw(); };
      el.querySelector(".rm").onclick = () => { collect(); slides.splice(i, 1); draw(); };
    });
    $("#addS").onclick = () => { collect(); slides.push({ id: "", tagline: "", image: "" }); draw(); };
    $("#saveS").onclick = e => { collect(); busy(e.currentTarget, async () => { const hero = slides.filter(s => s.id).map(s => ({ ...s, image: s.image ? driveImage(s.image, 1600) : "" })); await backend.saveSite({ hero }); clearCache(); toast("Hero slider saved ✔", "ok"); }); };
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
  const s = S.site;
  $("#view").innerHTML = `<form id="sf">
    ${card("Website", `<div class="g2">
      <label>Site name<input name="name" value="${esc(s.name)}"></label>
      <label>Site URL (GitHub Pages link)<input name="url" value="${esc(s.url)}" placeholder="Auto: ${esc(new URL("./", location.href).href)}"></label>
      <label class="full">Tagline / SEO description<input name="tagline" value="${esc(s.tagline)}"></label>
      <label>Contact email<input name="email" type="email" value="${esc(s.email)}"></label>
      <label>Telegram channel link<input name="telegram" value="${esc(s.telegram)}" placeholder="https://t.me/…"></label>
      <label class="full">Announcement bar (top, optional)<input name="announcement" value="${esc(s.announcement)}" placeholder="e.g. New movies added daily!"></label>
      <label class="full">Footer note<input name="footerNote" value="${esc(s.footerNote)}"></label>
    </div>`)}
    ${card("Player & uploads (free keys)", `<div class="g2">
      <label class="full">Google Drive API key (optional – makes the player faster and more reliable)<input name="driveApiKey" value="${esc(s.driveApiKey || "")}" placeholder="AIza…"><small>See the setup guide. Restrict the key to your website domain.</small></label>
      <label class="full">ImgBB API key (free, for image uploads)<input name="imgbbKey" value="${esc(S.priv.imgbbKey || "")}" placeholder="Free key from api.imgbb.com"><small>Only visible to the admin (stored privately).</small></label>
    </div>`)}
    <div class="savebar"><button class="ab ab-primary" type="submit">${icon("send")} Save settings</button></div>
  </form>`;
  $("#sf").onsubmit = e => {
    e.preventDefault(); const f = new FormData(e.target); const g = k => String(f.get(k) || "").trim();
    busy(e.submitter, async () => {
      let url = g("url"); if (url && !url.endsWith("/")) url += "/";
      await backend.saveSite({ name: g("name"), url, tagline: g("tagline"), email: g("email"), telegram: g("telegram"), announcement: g("announcement"), footerNote: g("footerNote"), driveApiKey: g("driveApiKey") });
      await backend.savePriv({ imgbbKey: g("imgbbKey") });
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
