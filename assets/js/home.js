import { cachedBoot, loadBoot, withDefaults } from "./data.js";
import { $, $$, esc, icon, cardHtml, renderShell, siteChanged, setSuggestCatalog, setMeta, img, reveal, IMG_ATTR, favs, hist, jsonLd } from "./ui.js";

const params = new URLSearchParams(location.search);
const q = (params.get("q") || "").trim();
const cat = params.get("cat") || "";
const genre = params.get("genre") || "";
const sort = params.get("sort") || "";
const type = params.get("type") || "";
const mine = params.get("list") === "fav";
const listing = !!(q || cat || genre || sort || type || mine);
const active = cat || (listing ? "" : "home");

let stripRaf = 0; // must be declared before the first draw() below

// 1) Paint instantly from the device cache (or defaults on the very first visit)
const cached = cachedBoot();
let site = cached ? cached.site : withDefaults({});
let all = cached ? cached.catalog : [];
renderShell(site, active);
setSuggestCatalog(all);
if (cached) draw();

// 2) Then ask the server (skipped automatically if the cache is only a few minutes old)
loadBoot().then(fresh => {
  const changedCatalog = JSON.stringify(fresh.catalog) !== JSON.stringify(all);
  const changedSite = siteChanged(site, fresh.site);
  const first = !cached;
  if (!first && !changedCatalog && !changedSite) return;
  site = fresh.site; all = fresh.catalog;
  setSuggestCatalog(all);
  if (changedSite || first) renderShell(site, active);
  draw();
}).catch(err => {
  console.warn(err);
  if (!cached) {
    const hero = $("#hero"); if (hero) hero.hidden = true;
    $("#home-sections").innerHTML = `<div class="empty"><h2>Could not load movies</h2><p>Please check your internet connection and try again.</p><button class="btn btn-primary" id="retryBtn">Try again</button><p class="muted small" style="margin-top:12px">Code: ${esc(err && (err.code || err.message) || "unknown")}</p></div>`;
    const rb = $("#retryBtn"); if (rb) rb.onclick = () => location.reload();
  }
});

function draw() { if (listing) renderListing(); else renderHome(); }

// ------------------------------------------------------------------
function renderHome() {
  const kw = ["watch movies online", "download movies", "web series download", "HD movies", "Hindi dubbed movies", "Bollywood movies", "Hollywood movies", "South movies", "dual audio", ...(site.categories || []), site.keywords || ""].filter(Boolean).join(", ");
  setMeta({ title: `${site.name} – Watch & Download Movies and Web Series in HD`, description: site.tagline, url: site.url, keywords: kw });
  jsonLd({ "@context": "https://schema.org", "@type": "ItemList", name: "Latest Releases", itemListElement: all.slice(0, 20).map((m, i) => ({ "@type": "ListItem", position: i + 1, url: site.url + "movie.html?id=" + encodeURIComponent(m.id), name: m.title })) }, "ld-list");
  renderStrip();
  const sec = $("#home-sections");
  if (!all.length) { sec.innerHTML = `<div class="empty"><h2>No movies yet</h2><p>New titles are coming soon. Check back shortly!</p></div>`; return; }
  let html = "";
  const pick = ids => ids.map(i => all.find(m => m.id === i)).filter(Boolean);
  const recent = pick(hist.list()).slice(0, 14), mylist = pick(favs.list()).slice(0, 14);
  if (recent.length) html += sectionRow("Recently Viewed", recent, "");
  if (mylist.length) html += sectionRow("My List", mylist, "./?list=fav");
  html += sectionGrid("Latest Releases", all.slice(0, 24), "./?sort=latest");
  const trending = all.filter(m => m.badge === "TRENDING" || m.badge === "POPULAR");
  if (trending.length) html += sectionRow("Trending Now", trending, "./?sort=trending");
  for (const c of site.categories || []) {
    const items = all.filter(m => m.category === c);
    if (items.length) html += sectionRow(c, items, "./?cat=" + encodeURIComponent(c));
  }
  const top = [...all].filter(m => m.rating).sort((a, b) => (b.rating || 0) - (a.rating || 0)).slice(0, 14);
  if (top.length) html += sectionRow("Top Rated", top, "./?sort=top");
  sec.innerHTML = html;
  reveal(sec);
}

function sectionGrid(title, items, more) {
  return `<section class="section"><div class="sec-head"><h2>${esc(title)}</h2><a class="view-all" href="${more}">View all ${icon("arrowR")}</a></div><div class="grid">${items.map((m, i) => cardHtml(m, i)).join("")}</div></section>`;
}
function sectionRow(title, items, more) {
  return `<section class="section"><div class="sec-head"><h2>${esc(title)}</h2>${more ? `<a class="view-all" href="${more}">View all ${icon("arrowR")}</a>` : ""}</div><div class="row">${items.slice(0, 16).map(m => cardHtml(m)).join("")}</div></section>`;
}

// ------------------------------------------------------------------
// Poster strip (hero): auto-scrolling, swipe / drag / arrows, pauses on hover.
function renderStrip() {
  cancelAnimationFrame(stripRaf);
  const box = $("#hero");
  if (site.heroOn === false) { document.documentElement.dataset.hero = "off"; box.hidden = true; return; }
  delete document.documentElement.dataset.hero;
  let list = (site.hero || []).map(h => all.find(x => x.id === h.id)).filter(Boolean);
  if (!list.length) list = all.slice(0, 20);
  if (!list.length) { box.hidden = true; return; }
  box.hidden = false;
  const one = (m, clone) => `<a class="sp" href="movie.html?id=${encodeURIComponent(m.id)}" title="${esc(m.title)}" ${clone ? 'aria-hidden="true" tabindex="-1"' : ""}>
      <img ${clone ? 'loading="lazy"' : ""} decoding="async" src="${esc(img(m.poster, 300))}" alt="${clone ? "" : esc(m.title) + " poster"}" ${IMG_ATTR}>
      ${m.quality ? `<span class="sp-q">${esc(m.quality)}</span>` : ""}<span class="sp-t">${esc(m.title)}</span></a>`;
  box.innerHTML = `<div class="strip-in">
    <button class="strip-nav prev" aria-label="Previous">${icon("chevL")}</button>
    <div class="strip-track" role="list">${list.map(m => one(m)).join("")}</div>
    <button class="strip-nav next" aria-label="Next">${icon("chevR")}</button></div>`;
  const track = $(".strip-track", box);
  reveal(box);

  // endless loop only when the posters do not already fit on screen
  if (track.scrollWidth <= track.clientWidth + 4) { $$(".strip-nav", box).forEach(b => b.hidden = true); return; }
  const first = track.firstElementChild;
  track.insertAdjacentHTML("beforeend", list.map(m => one(m, true)).join(""));
  const setW = track.children[list.length].offsetLeft - first.offsetLeft;
  let pos = 0, paused = false, last = 0, resumeT = 0;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pause = ms => { paused = true; clearTimeout(resumeT); if (ms) resumeT = setTimeout(() => { pos = track.scrollLeft; paused = false; }, ms); };
  track.addEventListener("pointerenter", e => { if (e.pointerType === "mouse") pause(0); });
  track.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") { pos = track.scrollLeft; paused = false; } });
  track.addEventListener("touchstart", () => pause(0), { passive: true });
  track.addEventListener("touchend", () => pause(2500), { passive: true });
  track.addEventListener("wheel", () => pause(2500), { passive: true });
  track.addEventListener("scroll", () => {
    if (track.scrollLeft >= setW) track.scrollLeft -= setW;
    else if (track.scrollLeft <= 0 && paused) track.scrollLeft += setW;
  }, { passive: true });
  const jump = dir => { pause(3500); if (track.scrollLeft <= 0) track.scrollLeft = setW; track.scrollBy({ left: dir * track.clientWidth * 0.8, behavior: "smooth" }); };
  $(".prev", box).onclick = () => jump(-1);
  $(".next", box).onclick = () => jump(1);
  if (reduce) return;
  const tick = t => {
    if (!last) last = t;
    const dt = Math.min(64, t - last); last = t;
    if (!paused && !document.hidden) { pos += dt * 0.035; if (pos >= setW) pos -= setW; track.scrollLeft = pos; }
    stripRaf = requestAnimationFrame(tick);
  };
  stripRaf = requestAnimationFrame(tick);
}

// ------------------------------------------------------------------
function renderListing() {
  $("#hero").hidden = true;
  let items = all;
  let title = "All Movies";
  if (mine) { const ids = favs.list(); items = ids.map(i => all.find(m => m.id === i)).filter(Boolean); title = "My List"; }
  if (cat) { items = items.filter(m => m.category === cat); title = cat; }
  if (type === "series") { items = items.filter(m => m.type === "series"); title = "Web Series"; }
  if (genre) { items = items.filter(m => (m.genres || []).includes(genre)); title = genre; }
  if (q) {
    const ql = q.toLowerCase();
    items = items.filter(m => [m.title, m.year, m.category, m.language, ...(m.genres || [])].join(" ").toLowerCase().includes(ql));
    title = `Results for “${q}”`;
  }
  if (sort === "trending") { items = items.filter(m => m.badge === "TRENDING" || m.badge === "POPULAR"); title = "Trending Now"; }
  if (sort === "latest") title = "Latest Releases";
  if (sort === "top") title = "Top Rated";

  const genres = [...new Set(items.flatMap(m => m.genres || []))].sort();
  setMeta({ title: `${title} – ${site.name}`, description: `${title}: watch and download in HD on ${site.name}.`, url: site.url + location.search });

  const sec = $("#home-sections");
  let order = sort === "top" ? "rating" : "new";
  let shown = 30;
  const drawList = () => {
    let list = [...items];
    if (order === "rating") list.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    else if (order === "year") list.sort((a, b) => (b.year || 0) - (a.year || 0));
    else if (order === "az") list.sort((a, b) => a.title.localeCompare(b.title));
    sec.innerHTML = `<section class="section">
      <div class="sec-head"><h2>${esc(title)}</h2><span class="muted">${list.length} titles</span></div>
      <div class="toolbar">
        <div class="chips">${genres.length > 1 ? genres.map(g => `<a class="chip ${g === genre ? "on" : ""}" href="./?${new URLSearchParams({ ...(cat && { cat }), ...(q && { q }), genre: g })}">${esc(g)}</a>`).join("") : ""}</div>
        <select class="select" aria-label="Sort">
          <option value="new" ${order === "new" ? "selected" : ""}>Recently added</option>
          <option value="year" ${order === "year" ? "selected" : ""}>Release year</option>
          <option value="rating" ${order === "rating" ? "selected" : ""}>Rating</option>
          <option value="az" ${order === "az" ? "selected" : ""}>A–Z</option>
        </select>
      </div>
      ${list.length ? `<div class="grid">${list.slice(0, shown).map((m, i) => cardHtml(m, i)).join("")}</div>` : (mine ? `<div class="empty"><p>Your list is empty. Open any movie and tap the heart (Save) button.</p><a class="btn btn-primary" href="./">${icon("home")} Browse movies</a></div>` : `<div class="empty"><p>Nothing found. Want us to add it?</p><button class="btn btn-primary js-request">${icon("plus")} Request it</button></div>`)}
      ${list.length > shown ? `<div class="load-more"><button class="btn btn-outline">Load more</button></div>` : ""}
    </section>`;
    $(".select", sec).onchange = e => { order = e.target.value; drawList(); };
    const lm = $(".load-more button", sec); if (lm) lm.onclick = () => { shown += 30; drawList(); };
    reveal(sec);
  };
  drawList();
}
