import { cachedMovie, loadMovie, cachedBoot, loadBoot, withDefaults, submitPublic } from "./data.js";
import { movieSpec, playSpec, ytId } from "./links.js";
import { $, $$, esc, icon, cardHtml, renderShell, siteChanged, setSuggestCatalog, setMeta, jsonLd, img, toast, modal, reveal, IMG_ATTR, favs, hist } from "./ui.js";
import { createPlayer } from "./player.js";

const id = new URLSearchParams(location.search).get("id");
const root = $("#movie-root");
const safeUrl = u => /^https?:\/\//i.test(String(u || "").trim()) ? String(u).trim() : "#";

const dlBtn = (l, cls = "btn-soft sm") => `<a class="btn ${cls}" href="${esc(safeUrl(l.url))}" target="_blank" rel="noopener nofollow">${icon("download")} ${esc(l.label || "Download")}</a>`;

// 1) instant paint from device cache
const cb = cachedBoot();
let site = cb ? cb.site : withDefaults({});
let all = cb ? cb.catalog : [];
renderShell(site, "");
setSuggestCatalog(all);
let m = (cachedMovie(id) || {}).movie || null;
let player = null;
let shown = "";
if (m) render();

// 2) then the server (movie + catalog in parallel)
Promise.all([loadMovie(id).catch(() => undefined), loadBoot().catch(() => null)]).then(([fm, boot]) => {
  if (boot) {
    if (siteChanged(site, boot.site)) { site = boot.site; renderShell(site, ""); }
    site = boot.site; all = boot.catalog; setSuggestCatalog(all);
  }
  if (fm === undefined) { if (!m) root.innerHTML = `<div class="empty"><h1>Could not load</h1><p>Please check your internet connection.</p><button class="btn btn-primary" onclick="location.reload()">Reload</button></div>`; return; }
  if (fm === null) { m = null; return notFound(); }
  const changed = JSON.stringify(fm) !== JSON.stringify(m);
  m = fm;
  if (!shown || (changed && !(player && player.started))) render(); else renderRelated();
});

function notFound() {
  document.title = "Not found – " + site.name;
  const meta = document.createElement("meta"); meta.name = "robots"; meta.content = "noindex"; document.head.appendChild(meta);
  root.innerHTML = `<div class="empty"><h1>Movie not found</h1><p>It may have been removed or the link is wrong.</p><a class="btn btn-primary" href="./">${icon("home")} Go Home</a></div>`;
}
if (!id) notFound();


function render() {
  if (player) { player.destroy(); player = null; }
  shown = JSON.stringify(m);
  const isSeries = m.type === "series" || (m.seasons || []).length > 0;
  const seasons = (m.seasons || []).filter(s => (s.episodes || []).length || (s.packs || []).length);
  const base = site.url.replace(/\/?$/, "/");
  const url = base + "movie.html?id=" + encodeURIComponent(m.id);
  const titleY = `${m.title}${m.year ? " (" + m.year + ")" : ""}`;
  const desc = (m.description || "").slice(0, 155) || `Watch ${titleY} online and download in HD on ${site.name}.`;
  const poster = img(m.poster, 600), backdrop = img(m.backdrop || m.poster, 1600);
  hist.add(m.id);
  const kwList = [...(m.tags || []), `${m.title} download`, `${m.title} watch online`, `${m.title} ${m.year || ""} full movie`.trim(), `${m.title} ${m.language || "hindi"}`, m.title + " HD", m.title + " 720p", m.title + " 1080p", ...(m.genres || []), m.category, m.language, isSeries ? "web series download" : "movie download", site.keywords].filter(Boolean);
  const kw = [...new Set(kwList.map(x => String(x).trim()))].join(", ").slice(0, 600);
  setMeta({ title: `${titleY} – Watch Online & Download HD | ${site.name}`, description: desc, image: poster, url, type: isSeries ? "video.tv_show" : "video.movie", keywords: kw });
  jsonLd({
    "@context": "https://schema.org", "@type": isSeries ? "TVSeries" : "Movie",
    name: m.title, image: poster, description: m.description || desc, datePublished: m.year ? String(m.year) : undefined,
    genre: m.genres, inLanguage: m.language, url,
    numberOfSeasons: isSeries && seasons.length ? seasons.length : undefined,
    director: m.director ? { "@type": "Person", name: m.director } : undefined,
    actor: (m.cast || "").split(",").map(s => s.trim()).filter(Boolean).map(n => ({ "@type": "Person", name: n })),
    aggregateRating: m.rating ? { "@type": "AggregateRating", ratingValue: m.rating, bestRating: 10, ratingCount: 100 } : undefined
  });
  jsonLd({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
    { "@type": "ListItem", position: 1, name: "Home", item: base },
    { "@type": "ListItem", position: 2, name: m.category || "Movies", item: base + "?cat=" + encodeURIComponent(m.category || "") },
    { "@type": "ListItem", position: 3, name: m.title, item: url }] }, "ld-bc");

  // ---- links ----
  const mSpec = movieSpec(m, site);
  const movieHasWatch = !isSeries && (mSpec.sources.length || mSpec.iframe);
  const downloads = (m.downloads || []).filter(d => d.url);
  if (!isSeries && !downloads.length && m.driveLink) downloads.push({ label: m.quality || "Download", url: m.driveLink, size: "" });
  let firstEp = null; // first episode that has a watch link
  seasons.forEach((s, si) => (s.episodes || []).forEach((e, ei) => { if (!firstEp && e.watch) firstEp = { si, ei }; }));
  const canWatch = isSeries ? !!firstEp : !!movieHasWatch;

  const shots = (m.screenshots || []).filter(Boolean);
  const facts = [["Release", m.year], ["Language", m.language], ["Quality", m.quality], ["Duration", m.duration], ["Size", m.size], ["Director", m.director], ["Cast", m.cast], ["Category", m.category]].filter(f => f[1]);
  const yt = ytId(m.trailer);

  root.innerHTML = `
  <div class="crumbs"><a href="./">Home</a> › <a href="./?cat=${encodeURIComponent(m.category || "")}">${esc(m.category || "Movies")}</a> › <span>${esc(m.title)}</span></div>
  <section class="panel mv-head">
    <div class="mv-poster"><img src="${esc(poster)}" alt="${esc(m.title)} poster" ${IMG_ATTR}></div>
    <div class="mv-info">
      <h1>${esc(m.title)}${m.year ? ` <span>(${esc(m.year)})</span>` : ""}</h1>
      <div class="chips-meta">
        ${m.rating ? `<span class="rt">${icon("star")} ${Number(m.rating).toFixed(1)}</span>` : ""}
        ${isSeries ? `<span>Web Series</span>` : ""}
        ${m.quality ? `<span>${esc(m.quality)}</span>` : ""}
        ${m.language ? `<span>${esc(m.language)}</span>` : ""}
        ${m.duration ? `<span>${esc(m.duration)}</span>` : ""}
      </div>
      <div class="genres">${(m.genres || []).map(g => `<a href="./?genre=${encodeURIComponent(g)}">${esc(g)}</a>`).join("")}</div>
      <p class="mv-desc">${esc(m.description || "")}</p>
      <div class="mv-actions">
        ${canWatch ? `<a class="btn btn-primary" href="#watch" id="btnWatch">${icon("play")} Watch Now</a>` : ""}
        ${isSeries ? (seasons.length ? `<a class="btn btn-outline" href="#episodes">${icon("download")} Episodes &amp; Downloads</a>` : "") : (downloads.length ? `<a class="btn btn-outline" href="#download">${icon("download")} Download</a>` : "")}
        ${yt ? `<a class="btn btn-outline" href="#trailer">${icon("film")} Trailer</a>` : ""}
        <button class="btn btn-outline" id="btnFav" aria-pressed="false">${icon("heart")} <span>Save</span></button>
        <button class="btn btn-outline" id="btnShare">${icon("share")} Share</button>
      </div>
    </div>
  </section>

  ${shots.length ? `<section class="panel" id="screens"><div class="panel-h"><h2>Screenshots</h2></div><div class="panel-b">
    <div class="shots">${shots.map((s, i) => `<button data-i="${i}" aria-label="Open screenshot ${i + 1}"><img loading="lazy" decoding="async" src="${esc(img(s, 800))}" alt="${esc(m.title)} screenshot ${i + 1}" ${IMG_ATTR}></button>`).join("")}</div></div></section>` : ""}

  ${canWatch ? `<section class="panel" id="watch"><div class="panel-h"><h2>Watch Online</h2></div><div class="panel-b">
    <div id="player"></div>
    <div class="player-meta"><span class="now" id="nowPlaying"></span><span class="pm-tip">Video not playing here?</span><a class="btn btn-outline sm" id="openTab" href="#" target="_blank" rel="noopener nofollow" hidden>${icon("ext")} Open in new tab</a></div>
    <p class="help">Plays right here on the page. If it does not start (some hosts block embedding), tap <b>Open in new tab</b> – the video opens on its own page. Gestures: right side = volume · left side = brightness · swipe = seek · double-tap = 10s. PC: Space, ←, →, F.</p>
  </div></section>` : ""}

  ${isSeries && seasons.length ? `<section class="panel" id="episodes"><div class="panel-h"><h2>Episodes &amp; Download Links</h2></div><div class="panel-b">
    ${seasons.length > 1 ? `<div class="tabs" id="seasonTabs" role="tablist">${seasons.map((s, i) => `<button class="tab" role="tab" data-s="${i}">${esc(s.name || "Season " + (i + 1))}</button>`).join("")}</div>` : ""}
    <div id="epBox"></div>
    <p class="help">Download buttons open the link in a new tab - follow the steps on that page. If Google Drive says “can't scan for viruses”, choose <i>Download anyway</i>.</p>
  </div></section>` : ""}

  ${!isSeries && downloads.length ? `<section class="panel" id="download"><div class="panel-h"><h2>Download Links</h2></div><div class="panel-b">
    <div class="dl-list">${downloads.map(d => `<div class="dl-item"><div><b>${esc(m.title)}${d.label ? " – " + esc(d.label) : ""}</b>${d.size ? `<small>${esc(d.size)}</small>` : ""}</div>${dlBtn({ label: "Download " + (d.label || ""), url: d.url }, "btn-primary sm")}</div>`).join("")}</div>
    <div class="help"><b>How to download:</b><ol><li>Click the button – the link opens in a new tab.</li><li>Follow the steps on that page to start the download.</li><li>If Google Drive shows “can't scan for viruses”, click <i>Download anyway</i>. If you see “quota exceeded”, try again later or use another quality.</li></ol></div>
  </div></section>` : ""}

  ${yt ? `<section class="panel" id="trailer"><div class="panel-h"><h2>Trailer</h2></div><div class="panel-b"><div class="trailer"><iframe loading="lazy" src="https://www.youtube-nocookie.com/embed/${yt}" title="${esc(m.title)} trailer" allow="encrypted-media; picture-in-picture" allowfullscreen></iframe></div></div></section>` : ""}

  <section class="panel"><div class="panel-h"><h2>Details</h2></div><div class="panel-b">
    ${facts.length ? `<div class="facts">${facts.map(f => `<div><small>${f[0]}</small><b>${esc(f[1])}</b></div>`).join("")}</div>` : ""}
    <div class="share" style="margin-top:16px">
      <a class="btn btn-outline sm" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(titleY + " – " + url)}">${icon("whatsapp")} WhatsApp</a>
      <a class="btn btn-outline sm" target="_blank" rel="noopener" href="https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(titleY)}">${icon("telegram")} Telegram</a>
      <button class="btn btn-outline sm" id="btnCopy">${icon("copy")} Copy link</button>
      <button class="btn btn-outline sm" id="btnReport">${icon("flag")} Report broken link</button>
    </div>
    ${(m.tags || []).length ? `<p class="muted" style="font-size:13px;margin:14px 0 0">Tags: ${(m.tags || []).map(esc).join(", ")}</p>` : ""}
  </div></section>
  <section class="section" id="related" style="padding:6px 0 0"></section>`;
  reveal(root);

  // ---- player ----
  let curSeason = firstEp ? firstEp.si : 0, curEp = null;
  const mount = (spec, label, opts = {}) => {
    if (player) player.destroy();
    player = createPlayer($("#player"), { sources: spec.sources, iframe: spec.iframe, open: spec.open, title: label, poster: backdrop, storageKey: opts.key || m.id, autoplay: !!opts.autoplay, onNext: opts.onNext || null });
    $("#nowPlaying").textContent = isSeries ? label.replace(m.title + " – ", "") : "";
    const o = $("#openTab"); o.hidden = !spec.open; o.href = safeUrl(spec.open);
  };
  const flat = [];
  seasons.forEach((s, si) => (s.episodes || []).forEach((e, ei) => { if (e.watch) flat.push({ si, ei }); }));
  const nextOf = (si, ei) => { const i = flat.findIndex(x => x.si === si && x.ei === ei); return i >= 0 && flat[i + 1] ? flat[i + 1] : null; };
  const playEpisode = (si, ei, autoplay = true) => {
    const s = seasons[si], e = s.episodes[ei];
    curEp = { si, ei };
    const nx = nextOf(si, ei);
    mount(playSpec(e.watch, site), `${m.title} – ${s.name || "Season " + (si + 1)} ${e.title || "Episode " + (ei + 1)}`,
      { key: `${m.id}-s${si}e${ei}`, autoplay, onNext: nx ? () => { drawEps(nx.si); playEpisode(nx.si, nx.ei); } : null });
    drawEps(si);
    if (autoplay) $("#watch").scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const drawEps = si => {
    curSeason = si;
    $$("#seasonTabs .tab").forEach(t => t.classList.toggle("on", +t.dataset.s === si));
    const s = seasons[si]; if (!s) return;
    const packs = (s.packs || []).filter(p => p.url);
    $("#epBox").innerHTML =
      (packs.length ? `<div class="sub-h">Complete season pack</div><div class="eps">${packs.map(p => `<div class="ep pack"><div class="ep-t">${esc(p.label || "Season pack")}${p.size ? `<small>${esc(p.size)}</small>` : ""}</div><div class="ep-a">${dlBtn({ label: "Download", url: p.url }, "btn-primary sm")}</div></div>`).join("")}</div>` : "") +
      ((s.episodes || []).length ? `<div class="sub-h">Episodes</div><div class="eps">${s.episodes.map((e, ei) => `<div class="ep ${curEp && curEp.si === si && curEp.ei === ei ? "playing" : ""}"><div class="ep-t">${esc(e.title || "Episode " + (ei + 1))}</div><div class="ep-a">
        ${e.watch ? `<button class="btn btn-primary sm" data-play="${ei}">${icon("play")} Watch</button>` : ""}
        ${(e.links || []).filter(l => l.url).map(l => dlBtn(l)).join("")}</div></div>`).join("")}</div>` : "");
    $$("#epBox [data-play]").forEach(b => b.onclick = () => playEpisode(si, +b.dataset.play));
  };

  if (canWatch) {
    if (isSeries) {
      playEpisode(firstEp.si, firstEp.ei, false);
      $("#btnWatch").onclick = e => { e.preventDefault(); playEpisode(curEp ? curEp.si : firstEp.si, curEp ? curEp.ei : firstEp.ei, true); };
    } else {
      mount(mSpec, titleY, { key: m.id });
      $("#btnWatch").onclick = e => { e.preventDefault(); $("#watch").scrollIntoView({ behavior: "smooth", block: "start" }); player.start(); };
    }
  }
  if (isSeries && seasons.length) {
    drawEps(curSeason);
    $$("#seasonTabs .tab").forEach(t => t.onclick = () => drawEps(+t.dataset.s));
  }
  if (location.hash === "#watch" && canWatch) setTimeout(() => $("#watch").scrollIntoView({ block: "start" }), 150);

  // ---- screenshots / share / report ----
  $$("#screens .shots button").forEach(b => b.onclick = () => lightbox(shots, +b.dataset.i));
  const copy = () => { navigator.clipboard?.writeText(url).then(() => toast("Link copied!", "ok")).catch(() => toast(url)); };
  $("#btnShare").onclick = async () => { if (navigator.share) { try { await navigator.share({ title: titleY, url }); } catch (e) { } } else copy(); };
  $("#btnCopy").onclick = copy;
  const favBtn = $("#btnFav"), paintFav = () => { const on = favs.has(m.id); favBtn.classList.toggle("on", on); favBtn.setAttribute("aria-pressed", on); $("span", favBtn).textContent = on ? "Saved" : "Save"; };
  favBtn.onclick = () => { const on = favs.toggle(m.id); paintFav(); toast(on ? "Added to My List" : "Removed from My List", "ok"); };
  paintFav();
  $("#btnReport").onclick = () => modal("Report a problem", `<form class="form" id="repForm">
      <label>What's wrong?<select name="reason"><option>Video not playing</option><option>Download link not working</option><option>Wrong movie / bad quality</option><option>Audio problem</option><option>Other</option></select></label>
      <label>Details (optional)<textarea name="more" maxlength="300" rows="3"></textarea></label>
      <button class="btn btn-primary" type="submit">${icon("send")} Send report</button></form>`, (box, close) => {
    $("#repForm", box).onsubmit = async e => {
      e.preventDefault();
      const f = new FormData(e.target);
      try { await submitPublic("reports", { movieId: m.id.slice(0, 110), title: m.title.slice(0, 190), reason: (f.get("reason") + (f.get("more") ? ": " + f.get("more") : "")).slice(0, 480) }); toast("Thanks! We'll fix it soon.", "ok"); close(); }
      catch (er) { toast("Could not send report.", "err"); }
    };
  });
  renderRelated();
}

function renderRelated() {
  const box = $("#related"); if (!box || !m) return;
  const rel = all.filter(x => x.id !== m.id).map(x => ({ x, s: (x.category === m.category ? 2 : 0) + (x.genres || []).filter(g => (m.genres || []).includes(g)).length })).sort((a, b) => b.s - a.s).slice(0, 12).map(o => o.x);
  box.innerHTML = rel.length ? `<div class="sec-head"><h2>You May Also Like</h2></div><div class="row">${rel.map(x => cardHtml(x)).join("")}</div>` : "";
  reveal(box);
}

function lightbox(list, i) {
  const lb = document.createElement("div");
  lb.className = "lightbox";
  const draw = () => lb.innerHTML = `<img src="${esc(img(list[i], 1600))}" alt=""><button class="icon-btn lb-x" aria-label="Close">${icon("close")}</button>${list.length > 1 ? `<button class="icon-btn lb-p" aria-label="Previous">${icon("chevL")}</button><button class="icon-btn lb-n" aria-label="Next">${icon("chevR")}</button>` : ""}`;
  draw(); document.body.appendChild(lb);
  const close = () => { lb.remove(); document.removeEventListener("keydown", k); };
  const nav = d => { i = (i + d + list.length) % list.length; draw(); };
  const k = e => { if (e.key === "Escape") close(); if (e.key === "ArrowRight") nav(1); if (e.key === "ArrowLeft") nav(-1); };
  document.addEventListener("keydown", k);
  lb.onclick = e => { if (e.target.closest(".lb-x") || e.target === lb) close(); else if (e.target.closest(".lb-p")) nav(-1); else if (e.target.closest(".lb-n")) nav(1); };
}
