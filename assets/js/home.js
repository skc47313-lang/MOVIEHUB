import { getCatalog } from "./data.js";
import { $, $$, esc, icon, cardHtml, mountShell, setSuggestCatalog, setMeta, img } from "./ui.js";

const params = new URLSearchParams(location.search);
const q = (params.get("q") || "").trim();
const cat = params.get("cat") || "";
const genre = params.get("genre") || "";
const sort = params.get("sort") || "";
const listing = !!(q || cat || genre || sort);

const site = await mountShell(cat || (listing ? "" : "home"));
const all = await getCatalog();
setSuggestCatalog(all);

if (listing) renderListing(); else renderHome();

// ------------------------------------------------------------------
function renderHome() {
  setMeta({ title: `${site.name} – Watch & Download Movies and Web Series in HD`, description: site.tagline, url: site.url });
  renderHero();
  const sec = $("#home-sections");
  if (!all.length) { sec.innerHTML = `<div class="empty"><h2>No movies yet</h2><p>New titles are coming soon. Check back shortly!</p></div>`; return; }
  let html = sectionGrid("Latest Releases", all.slice(0, 12), "./?sort=latest");
  const trending = all.filter(m => m.badge === "TRENDING" || m.badge === "POPULAR");
  if (trending.length) html += sectionRow("Trending Now", trending, "./?sort=trending");
  for (const c of site.categories || []) {
    const items = all.filter(m => m.category === c);
    if (items.length) html += sectionRow(c, items, "./?cat=" + encodeURIComponent(c));
  }
  const top = [...all].sort((a, b) => (b.rating || 0) - (a.rating || 0)).slice(0, 12);
  html += sectionRow("Top Rated", top, "./?sort=top");
  sec.innerHTML = html;
}

function sectionGrid(title, items, more) {
  return `<section class="section"><div class="sec-head"><h2>${esc(title)}</h2><a class="view-all" href="${more}">View All ${icon("arrowR")}</a></div><div class="grid">${items.map(cardHtml).join("")}</div></section>`;
}
function sectionRow(title, items, more) {
  return `<section class="section"><div class="sec-head"><h2>${esc(title)}</h2><a class="view-all" href="${more}">View All ${icon("arrowR")}</a></div><div class="row">${items.slice(0, 18).map(cardHtml).join("")}</div></section>`;
}

function renderHero() {
  const box = $("#hero");
  let slides = (site.hero || []).map(h => {
    const m = all.find(x => x.id === h.id);
    return m ? { ...m, tagline: h.tagline || "", heroImg: h.image || m.backdrop || m.poster } : null;
  }).filter(Boolean);
  if (!slides.length) slides = all.slice(0, 5).map(m => ({ ...m, tagline: "", heroImg: m.backdrop || m.poster }));
  if (!slides.length) { box.remove(); return; }

  const titleHtml = t => {
    const w = String(t).split(" ");
    if (w.length < 2) return `<em>${esc(t)}</em>`;
    const last = w.pop();
    return `${esc(w.join(" "))} <em>${esc(last)}</em>`;
  };
  box.innerHTML = `<div class="hero-frame">
    ${slides.map((m, i) => `<div class="slide ${i === 0 ? "on" : ""}" aria-hidden="${i !== 0}">
      <img class="bg" src="${esc(img(m.heroImg, 1600))}" alt="" ${i ? 'loading="lazy"' : 'fetchpriority="high"'}>
      <div class="slide-in">
        <span class="tag-trend">${icon("star")} ${esc(m.badge === "NEW" ? "New Release" : "Trending Now")}</span>
        <h2>${titleHtml(m.title)}</h2>
        <p class="tl">${esc(m.tagline || [m.year, (m.genres || []).join(" • ")].filter(Boolean).join(" · "))}</p>
        <div class="hero-actions">
          <a class="btn btn-primary" href="movie.html?id=${encodeURIComponent(m.id)}#watch">${icon("play")} Watch Now</a>
          <a class="btn btn-glass" href="movie.html?id=${encodeURIComponent(m.id)}">${icon("info")} More Info</a>
        </div>
      </div></div>`).join("")}
    ${slides.length > 1 ? `<button class="hero-nav prev" aria-label="Previous">${icon("chevL")}</button><button class="hero-nav next" aria-label="Next">${icon("chevR")}</button>
    <div class="dots">${slides.map((_, i) => `<button class="${i === 0 ? "on" : ""}" aria-label="Slide ${i + 1}"></button>`).join("")}</div>` : ""}
  </div>`;
  if (slides.length < 2) return;
  let cur = 0, timer;
  const els = $$(".slide", box), dots = $$(".dots button", box);
  const go = n => {
    els[cur].classList.remove("on"); els[cur].setAttribute("aria-hidden", "true"); dots[cur].classList.remove("on");
    cur = (n + els.length) % els.length;
    els[cur].classList.add("on"); els[cur].setAttribute("aria-hidden", "false"); dots[cur].classList.add("on");
    restart();
  };
  const restart = () => { clearInterval(timer); timer = setInterval(() => go(cur + 1), 6000); };
  $(".prev", box).onclick = () => go(cur - 1);
  $(".next", box).onclick = () => go(cur + 1);
  dots.forEach((d, i) => d.onclick = () => go(i));
  // swipe on mobile
  let sx = null;
  box.addEventListener("touchstart", e => sx = e.touches[0].clientX, { passive: true });
  box.addEventListener("touchend", e => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) go(cur + (dx < 0 ? 1 : -1)); sx = null; });
  restart();
}

// ------------------------------------------------------------------
function renderListing() {
  $("#hero").remove();
  let items = all;
  let title = "All Movies";
  if (cat) { items = items.filter(m => m.category === cat); title = cat; }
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
  let shown = 24;
  const draw = () => {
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
      ${list.length ? `<div class="grid">${list.slice(0, shown).map(cardHtml).join("")}</div>` : `<div class="empty"><p>Nothing found. Want us to add it?</p><button class="btn btn-primary js-request">${icon("plus")} Request it</button></div>`}
      ${list.length > shown ? `<div class="load-more"><button class="btn btn-glass">Load more</button></div>` : ""}
    </section>`;
    $(".select", sec).onchange = e => { order = e.target.value; draw(); };
    const lm = $(".load-more button", sec); if (lm) lm.onclick = () => { shown += 24; draw(); };
  };
  draw();
}
