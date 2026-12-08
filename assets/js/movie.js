import { getMovie, getCatalog, streamSources, driveDownload, submitPublic } from "./data.js";
import { $, $$, esc, icon, cardHtml, mountShell, setSuggestCatalog, setMeta, jsonLd, img, toast, modal } from "./ui.js";
import { createPlayer } from "./player.js";

const id = new URLSearchParams(location.search).get("id");
const site = await mountShell("");
const [m, all] = await Promise.all([getMovie(id), getCatalog()]);
setSuggestCatalog(all);
const root = $("#movie-root");

if (!m) {
  document.title = "Not found – " + site.name;
  const meta = document.createElement("meta"); meta.name = "robots"; meta.content = "noindex"; document.head.appendChild(meta);
  root.innerHTML = `<div class="empty"><h1>Movie not found</h1><p>It may have been removed or the link is wrong.</p><a class="btn btn-primary" href="./">${icon("home")} Go Home</a></div>`;
} else render();

function render() {
  const url = site.url.replace(/\/?$/, "/") + "movie.html?id=" + encodeURIComponent(m.id);
  const titleY = `${m.title}${m.year ? " (" + m.year + ")" : ""}`;
  const desc = (m.description || "").slice(0, 155) || `Watch ${titleY} online and download in HD on ${site.name}.`;
  const poster = img(m.poster, 600), backdrop = img(m.backdrop || m.poster, 1600);
  setMeta({ title: `${titleY} – Watch Online & Download HD | ${site.name}`, description: desc, image: poster, url, type: "video.movie" });
  jsonLd({
    "@context": "https://schema.org", "@type": m.category === "Web Series" ? "TVSeries" : "Movie",
    name: m.title, image: poster, description: m.description || desc, datePublished: m.year ? String(m.year) : undefined,
    genre: m.genres, inLanguage: m.language, url,
    director: m.director ? { "@type": "Person", name: m.director } : undefined,
    actor: (m.cast || "").split(",").map(s => s.trim()).filter(Boolean).map(n => ({ "@type": "Person", name: n })),
    aggregateRating: m.rating ? { "@type": "AggregateRating", ratingValue: m.rating, bestRating: 10, ratingCount: 100 } : undefined
  });
  jsonLd({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
    { "@type": "ListItem", position: 1, name: "Home", item: site.url },
    { "@type": "ListItem", position: 2, name: m.category || "Movies", item: site.url + "?cat=" + encodeURIComponent(m.category || "") },
    { "@type": "ListItem", position: 3, name: m.title, item: url }] }, "ld-bc");

  const downloads = (m.downloads || []).filter(d => d.url);
  if (!downloads.length && m.driveLink) downloads.push({ label: m.quality || "HD", url: m.driveLink, size: "" });
  const shots = (m.screenshots || []).filter(Boolean);
  const facts = [["Release", m.year], ["Language", m.language], ["Quality", m.quality], ["Duration", m.duration], ["Size", m.size], ["Director", m.director], ["Cast", m.cast], ["Category", m.category]].filter(f => f[1]);
  const yt = ytId(m.trailer);

  root.innerHTML = `
  <section class="mv-hero">
    <div class="bd" style="background-image:url('${esc(backdrop)}')"></div>
    <div class="mv-top">
      <div class="mv-poster"><img src="${esc(poster)}" alt="${esc(m.title)} poster" onerror="this.src='assets/img/poster-fallback.svg'"></div>
      <div class="mv-info">
        <div class="crumbs"><a href="./">Home</a> › <a href="./?cat=${encodeURIComponent(m.category || "")}">${esc(m.category || "Movies")}</a> › ${esc(m.title)}</div>
        <h1>${esc(m.title)}${m.year ? ` <span class="muted" style="font-weight:600">(${esc(m.year)})</span>` : ""}</h1>
        <div class="chips-meta">
          ${m.rating ? `<span class="rt">${icon("star")} ${Number(m.rating).toFixed(1)}</span>` : ""}
          ${m.quality ? `<span>${esc(m.quality)}</span>` : ""}
          ${m.language ? `<span>${esc(m.language)}</span>` : ""}
          ${m.duration ? `<span>${esc(m.duration)}</span>` : ""}
          ${m.year ? `<span>${icon("cal")} ${esc(m.year)}</span>` : ""}
        </div>
        <div class="genres">${(m.genres || []).map(g => `<a href="./?genre=${encodeURIComponent(g)}">${esc(g)}</a>`).join("")}</div>
        <p class="mv-desc">${esc(m.description || "")}</p>
        <div class="mv-actions">
          <a class="btn btn-primary" href="#watch" id="btnWatch">${icon("play")} Watch Now</a>
          ${downloads.length ? `<a class="btn btn-green" href="#download">${icon("download")} Download</a>` : ""}
          ${yt ? `<a class="btn btn-glass" href="#trailer">${icon("film")} Trailer</a>` : ""}
          <button class="btn btn-glass" id="btnShare">${icon("share")} Share</button>
        </div>
      </div>
    </div>
  </section>

  <section class="panel" id="watch"><div class="panel-box">
    <h2>Watch Online</h2>
    <div id="player"></div>
    <p class="help">Swipe right side = volume · left side = brightness · swipe sideways = seek · double-tap = 10s. On PC use the mouse wheel and keyboard (Space, ←, →, F).</p>
  </div></section>

  ${shots.length ? `<section class="panel" id="screens"><div class="panel-box"><h2>Screenshots</h2>
    <div class="shots">${shots.map((s, i) => `<button data-i="${i}" aria-label="Open screenshot ${i + 1}"><img loading="lazy" src="${esc(img(s, 800))}" alt="${esc(m.title)} screenshot ${i + 1}"></button>`).join("")}</div></div></section>` : ""}

  ${downloads.length ? `<section class="panel" id="download"><div class="panel-box"><h2>Download Links</h2>
    <div class="dl-list">${downloads.map(d => `<div class="dl-item"><div><b>${esc(m.title)} – ${esc(d.label || "Download")}</b>${d.size ? `<small>${esc(d.size)}</small>` : ""}</div>
      <a class="btn btn-green sm" href="${esc(driveDownload(d.url))}" target="_blank" rel="noopener nofollow">${icon("download")} Download ${esc(d.label || "")}</a></div>`).join("")}</div>
    <div class="help"><b>How to download:</b><ol><li>Click the download button – Google Drive will open.</li><li>If Drive shows “can't scan for viruses”, click <i>Download anyway</i>.</li><li>If you see “quota exceeded”, try again after some time or use another quality.</li></ol></div>
  </div></section>` : ""}

  ${yt ? `<section class="panel" id="trailer"><div class="panel-box"><h2>Trailer</h2><div class="trailer"><iframe loading="lazy" src="https://www.youtube-nocookie.com/embed/${yt}" title="${esc(m.title)} trailer" allow="encrypted-media; picture-in-picture" allowfullscreen></iframe></div></div></section>` : ""}

  <section class="panel"><div class="panel-box">
    <h2>Details</h2>
    <div class="facts" style="margin-top:0">${facts.map(f => `<div><small>${f[0]}</small><b>${esc(f[1])}</b></div>`).join("")}</div>
    <div class="share" style="margin-top:18px">
      <a class="btn btn-glass sm" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(titleY + " – " + url)}">${icon("whatsapp")} WhatsApp</a>
      <a class="btn btn-glass sm" target="_blank" rel="noopener" href="https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(titleY)}">${icon("telegram")} Telegram</a>
      <button class="btn btn-glass sm" id="btnCopy">${icon("copy")} Copy link</button>
      <button class="btn btn-glass sm" id="btnReport">${icon("flag")} Report broken link</button>
    </div>
    ${(m.tags || []).length ? `<p class="muted" style="font-size:13px;margin:16px 0 0">Tags: ${(m.tags || []).map(esc).join(", ")}</p>` : ""}
  </div></section>

  <section class="section" id="related"></section>`;

  // player
  const { sources, iframe } = streamSources(m, site);
  const player = createPlayer($("#player"), { sources, iframe, title: titleY, poster: backdrop, storageKey: m.id });
  const goWatch = e => { e && e.preventDefault(); $("#watch").scrollIntoView({ behavior: "smooth", block: "center" }); player.start && player.start(); };
  $("#btnWatch").onclick = goWatch;
  if (location.hash === "#watch") setTimeout(() => { $("#watch").scrollIntoView({ block: "center" }); }, 200);

  // screenshots lightbox
  $$("#screens .shots button").forEach(b => b.onclick = () => lightbox(shots, +b.dataset.i));

  // share
  const share = async () => {
    if (navigator.share) { try { await navigator.share({ title: titleY, url }); } catch (e) { } }
    else copy();
  };
  const copy = () => { navigator.clipboard?.writeText(url).then(() => toast("Link copied!", "ok")).catch(() => toast(url)); };
  $("#btnShare").onclick = share; $("#btnCopy").onclick = copy;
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

  // related
  const rel = all.filter(x => x.id !== m.id).map(x => ({ x, s: (x.category === m.category ? 2 : 0) + (x.genres || []).filter(g => (m.genres || []).includes(g)).length })).sort((a, b) => b.s - a.s).slice(0, 12).map(o => o.x);
  if (rel.length) $("#related").innerHTML = `<div class="sec-head"><h2>You May Also Like</h2></div><div class="row">${rel.map(cardHtml).join("")}</div>`;
}

function ytId(u) { if (!u) return ""; const mm = String(u).match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/); return mm ? mm[1] : ""; }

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
