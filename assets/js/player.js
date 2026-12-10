// =====================================================================
//  VLC-style HTML5 player with gestures
//  Touch: right side swipe up/down = volume, left side = brightness,
//         swipe left/right = seek, double-tap left/right = -/+10s,
//         double-tap center = play/pause, single tap = show/hide controls
//  PC:    wheel on right half = volume, left half = brightness,
//         double-click left/right = -/+10s, center = fullscreen,
//         keys: Space/K play, ←/→ 10s, J/L 10s, ↑/↓ volume, F full, M mute,
//         0-9 jump %, [ ] speed, B/N brightness
// =====================================================================

import { pcloudDirect, isHls } from "./links.js";

const I = {
  play: '<path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z"/>',
  pause: '<rect x="5.5" y="4" width="4.5" height="16" rx="1.2"/><rect x="14" y="4" width="4.5" height="16" rx="1.2"/>',
  back: '<path d="M12 5V2L7 6l5 4V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8z"/><text x="12" y="16.3" font-size="6.6" font-weight="800" text-anchor="middle" font-family="Arial">10</text>',
  fwd: '<path d="M12 5V2l5 4-5 4V7a6 6 0 1 0 6 6h2a8 8 0 1 1-8-8z"/><text x="12" y="16.3" font-size="6.6" font-weight="800" text-anchor="middle" font-family="Arial">10</text>',
  vol: '<path d="M4 9.5h3.5L12 5v14l-4.5-4.5H4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  volLow: '<path d="M4 9.5h3.5L12 5v14l-4.5-4.5H4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  mute: '<path d="M4 9.5h3.5L12 5v14l-4.5-4.5H4z"/><path d="m16 9 5 6m0-6-5 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
  exitFull: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
  gear: '<path d="M19.4 13a7.6 7.6 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7.5 7.5 0 0 0-1.7-1L15 3.5h-4l-.4 2.5a7.5 7.5 0 0 0-1.7 1l-2.4-1-2 3.4 2 1.6a7.6 7.6 0 0 0 0 2l-2 1.6 2 3.4 2.4-1a7.5 7.5 0 0 0 1.7 1l.4 2.5h4l.4-2.5a7.5 7.5 0 0 0 1.7-1l2.4 1 2-3.4zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z" transform="translate(-1 0)"/>',
  pip: '<rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><rect x="12" y="11" width="7" height="6" rx="1"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" stroke-width="2.2"/>',
  unlock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 7.7-1.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  fit: '<rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 9 6 12l2 3M16 9l2 3-2 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  cc: '<rect x="3" y="5" width="18" height="14" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10.5 10.2a2.3 2.3 0 1 0 0 3.6M17 10.2a2.3 2.3 0 1 0 0 3.6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
  seek: '<path d="M5 12h14M5 12l4-4M5 12l4 4M19 12l-4-4M19 12l-4 4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
  next: '<path d="M6 5.5v13a1 1 0 0 0 1.5.86l9.5-6.5a1 1 0 0 0 0-1.72L7.5 4.64A1 1 0 0 0 6 5.5z"/><rect x="18" y="5" width="2.4" height="14" rx="1"/>',
  speed: '<path d="M12 4a9 9 0 0 0-7.8 13.5h15.6A9 9 0 0 0 12 4z" fill="none" stroke="currentColor" stroke-width="2"/><path d="m12 14 4-5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>'
};
const svg = (n, c = "") => `<svg class="vi ${c}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${I[n]}</svg>`;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const fmt = s => {
  if (!isFinite(s) || s < 0) s = 0;
  s = Math.floor(s);
  const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
  return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(x).padStart(2, "0");
};
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }
};

export function createPlayer(root, opts) {
  const { sources = [], iframe = "", open = "", title = "", poster = "", storageKey = "", onNext = null, autoplay = false } = opts;
  let hls = null, destroyed = false;
  root.classList.add("vp");
  root.tabIndex = 0;
  root.innerHTML = `
    <video playsinline webkit-playsinline preload="none" ${poster ? `poster="${poster}"` : ""}></video>
    <div class="vp-touch"></div>
    <div class="vp-ripple l"><div>${svg("back")}<b>10s</b></div></div>
    <div class="vp-ripple r"><div>${svg("fwd")}<b>10s</b></div></div>
    <div class="vp-osd"><div class="vp-osd-ic"></div><div class="vp-osd-txt"></div><div class="vp-osd-bar"><i></i></div></div>
    <div class="vp-spin"></div>
    <div class="vp-msg"></div>
    <button class="vp-big" aria-label="Play">${svg("play")}</button>
    <div class="vp-top">
      <div class="vp-title">${title.replace(/</g, "&lt;")}</div>
      <button class="vp-btn vp-lockbtn" aria-label="Lock controls" title="Lock (mobile)">${svg("lock")}</button>
      <button class="vp-btn vp-setbtn" aria-label="Settings" title="Settings">${svg("gear")}</button>
    </div>
    <div class="vp-bottom">
      <div class="vp-prog" role="slider" aria-label="Seek" tabindex="0"><div class="vp-rail"><i class="buf"></i><i class="pl"></i></div><span class="vp-thumb"></span><span class="vp-tip">0:00</span></div>
      <div class="vp-bar">
        <button class="vp-btn vp-pp" aria-label="Play">${svg("play")}</button>
        <button class="vp-btn vp-b10" aria-label="Back 10 seconds">${svg("back")}</button>
        <button class="vp-btn vp-f10" aria-label="Forward 10 seconds">${svg("fwd")}</button>
        ${onNext ? `<button class="vp-btn vp-nextb" aria-label="Next episode" title="Next episode">${svg("next")}</button>` : ""}
        <div class="vp-vol"><button class="vp-btn vp-mute" aria-label="Mute">${svg("vol")}</button><input class="vp-vr" type="range" min="0" max="1" step="0.02" aria-label="Volume"></div>
        <button class="vp-time" title="Toggle remaining time">0:00 / 0:00</button>
        <span class="vp-sp"></span>
        <button class="vp-btn vp-spd" title="Speed">1x</button>
        <button class="vp-btn vp-fitb" aria-label="Aspect ratio" title="Fit / Fill / Stretch">${svg("fit")}</button>
        <button class="vp-btn vp-ccb" aria-label="Subtitles" title="Load subtitles (.srt / .vtt)">${svg("cc")}</button>
        ${document.pictureInPictureEnabled ? `<button class="vp-btn vp-pipb" aria-label="Picture in picture">${svg("pip")}</button>` : ""}
        <button class="vp-btn vp-fs" aria-label="Fullscreen">${svg("full")}</button>
      </div>
    </div>
    <div class="vp-menu" hidden></div>
    <button class="vp-unlock" hidden aria-label="Unlock">${svg("unlock")}<span>Tap to unlock</span></button>
    <input type="file" class="vp-file" accept=".srt,.vtt,text/vtt" hidden>`;

  const q = s => root.querySelector(s);
  const v = q("video"), touch = q(".vp-touch"), osd = q(".vp-osd"), osdIc = q(".vp-osd-ic"), osdTxt = q(".vp-osd-txt"), osdBar = q(".vp-osd-bar i");
  const prog = q(".vp-prog"), pl = q(".pl"), buf = q(".buf"), thumb = q(".vp-thumb"), tip = q(".vp-tip");
  const ppBtn = q(".vp-pp"), big = q(".vp-big"), timeBtn = q(".vp-time"), muteBtn = q(".vp-mute"), vr = q(".vp-vr");
  const menu = q(".vp-menu"), msg = q(".vp-msg");

  // ---------- state ----------
  let started = false, srcIndex = -1, loadTimer = null, showRemain = false;
  let brightness = store.get("vp:bright", 1);
  let fitMode = store.get("vp:fit", "contain");
  let locked = false, hideTimer = null, sleepTimer = null, loop = false;
  v.volume = store.get("vp:vol", 1);
  applyBrightness(); applyFit();
  v.setAttribute("referrerpolicy", "no-referrer"); // many hosts refuse hot-linking when a referrer is sent
  v.setAttribute("playsinline", ""); v.setAttribute("preload", "metadata");

  // ---------- source loading with fallback ----------
  function killHls() { if (hls) { try { hls.destroy(); } catch (e) { } hls = null; } }
  let hlsLib = null;
  function loadHlsLib() {
    if (window.Hls) return Promise.resolve(window.Hls);
    return hlsLib || (hlsLib = new Promise((res, rej) => {
      const sc = document.createElement("script");
      sc.src = "https://cdn.jsdelivr.net/npm/hls.js@1.5.8/dist/hls.min.js";
      sc.onload = () => res(window.Hls); sc.onerror = () => rej(new Error("hls"));
      document.head.appendChild(sc);
    }));
  }
  async function tryNext() {
    if (destroyed) return;
    clearTimeout(loadTimer); killHls();
    srcIndex++;
    if (srcIndex >= sources.length) return fallbackIframe();
    if (srcIndex > 0) note("Trying server " + (srcIndex + 1) + "…");
    let src = sources[srcIndex];
    const my = srcIndex;
    loadTimer = setTimeout(() => { if (my === srcIndex && v.readyState < 1) tryNext(); }, 20000);
    try {
      if (src.startsWith("pcloud:")) src = await pcloudDirect(src.slice(7));
      if (destroyed || my !== srcIndex) return;
      if (isHls(src) && !v.canPlayType("application/vnd.apple.mpegurl")) {
        const Hls = await loadHlsLib();
        if (destroyed || my !== srcIndex) return;
        if (!Hls.isSupported()) throw new Error("no hls");
        hls = new Hls({ maxBufferLength: 30 });
        hls.on(Hls.Events.ERROR, (e, d) => { if (d.fatal) tryNext(); });
        hls.loadSource(src); hls.attachMedia(v);
      } else { v.src = src; v.load(); }
      v.play().catch(() => { });
    } catch (e) { if (my === srcIndex) tryNext(); }
  }
  v.addEventListener("error", () => { if (started && !hls) tryNext(); });
  v.addEventListener("loadedmetadata", () => {
    clearTimeout(loadTimer); note("");
    const t = store.get("vp:pos:" + storageKey, 0);
    if (storageKey && t > 30 && t < v.duration - 30 && !v._resumed) {
      v._resumed = true; v.currentTime = t;
      showResume(t);
    }
  });
  const openLink = open ? `<a class="vp-open" href="${open.replace(/"/g, "&quot;")}" target="_blank" rel="noopener nofollow">Open in new tab ↗</a>` : "";
  function fallbackIframe() {
    killHls(); v.pause();
    if (!iframe) {
      spin(false);
      note("This link can't be played inside the page.");
      root.insertAdjacentHTML("beforeend", `<div class="vp-fail"><p>This link can't be played inside the page.</p>${openLink || "<p>Please try the download button below.</p>"}</div>`);
      return;
    }
    root.classList.add("vp-iframe");
    const isr = /youtube-nocookie/.test(iframe) ? iframe + "&autoplay=1" : iframe;
    root.innerHTML = `<iframe src="${isr}" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowfullscreen referrerpolicy="no-referrer"></iframe>`;
  }
  function start() {
    if (started) return v.play();
    started = true; root.classList.add("vp-started");
    if (!sources.length) return fallbackIframe();
    spin(true); tryNext();
  }
  if (!sources.length && !iframe) root.classList.add("vp-nolink");

  // ---------- helpers ----------
  function note(t) { msg.textContent = t; msg.classList.toggle("on", !!t); }
  function spin(on) { root.classList.toggle("vp-loading", on); }
  let osdT;
  function showOSD(icon, text, frac) {
    osdIc.innerHTML = svg(icon); osdTxt.textContent = text;
    osd.querySelector(".vp-osd-bar").style.display = frac == null ? "none" : "";
    if (frac != null) osdBar.style.width = clamp(frac, 0, 1) * 100 + "%";
    osd.classList.add("on"); clearTimeout(osdT); osdT = setTimeout(() => osd.classList.remove("on"), 900);
  }
  function applyBrightness() { v.style.filter = brightness === 1 ? "" : `brightness(${brightness})`; }
  function applyFit() { v.style.objectFit = fitMode; }
  function setVolume(x, show = true) {
    x = clamp(Math.round(x * 100) / 100, 0, 1);
    v.volume = x; v.muted = x === 0; store.set("vp:vol", x);
    if (show) showOSD(x === 0 ? "mute" : x < .5 ? "volLow" : "vol", "Volume " + Math.round(x * 100) + "%", x);
  }
  function setBrightness(x, show = true) {
    brightness = clamp(Math.round(x * 100) / 100, 0.1, 1.5); applyBrightness(); store.set("vp:bright", brightness);
    if (show) showOSD("sun", "Brightness " + Math.round(brightness / 1.5 * 100) + "%", brightness / 1.5);
  }
  function seekBy(s) {
    if (!started) return;
    v.currentTime = clamp(v.currentTime + s, 0, v.duration || 0);
  }
  function togglePlay() { if (!started) return start(); v.paused ? v.play().catch(() => { }) : v.pause(); }
  function isFs() { return document.fullscreenElement === root || document.webkitFullscreenElement === root; }
  async function toggleFs() {
    try {
      if (isFs()) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
      if (root.requestFullscreen) await root.requestFullscreen({ navigationUI: "hide" });
      else if (root.webkitRequestFullscreen) root.webkitRequestFullscreen();
      else if (v.webkitEnterFullscreen) return v.webkitEnterFullscreen(); // iPhone
      if (screen.orientation && screen.orientation.lock && (v.videoWidth >= v.videoHeight)) screen.orientation.lock("landscape").catch(() => { });
    } catch (e) { if (v.webkitEnterFullscreen) v.webkitEnterFullscreen(); }
  }
  function showControls() {
    root.classList.add("vp-show");
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => { if (!v.paused && menu.hidden) root.classList.remove("vp-show"); }, 3000);
  }
  function hideControls() { if (!v.paused) root.classList.remove("vp-show"); }
  function toggleControls() { root.classList.contains("vp-show") ? hideControls() : showControls(); }

  function showResume(t) {
    const b = document.createElement("div");
    b.className = "vp-resume";
    b.innerHTML = `Resumed from ${fmt(t)} <button>Start over</button>`;
    root.appendChild(b);
    b.querySelector("button").onclick = () => { v.currentTime = 0; b.remove(); };
    setTimeout(() => b.remove(), 6000);
  }

  // ---------- video events ----------
  const setPP = () => {
    const p = v.paused;
    ppBtn.innerHTML = svg(p ? "play" : "pause"); ppBtn.setAttribute("aria-label", p ? "Play" : "Pause");
    root.classList.toggle("vp-paused", p);
    if (p) root.classList.add("vp-show"); else showControls();
  };
  v.addEventListener("play", setPP); v.addEventListener("pause", setPP);
  v.addEventListener("waiting", () => spin(true));
  v.addEventListener("playing", () => { spin(false); note(""); });
  v.addEventListener("canplay", () => spin(false));
  v.addEventListener("timeupdate", () => {
    updateTime();
    if (storageKey && v.currentTime > 5 && (!v._lastSave || Math.abs(v.currentTime - v._lastSave) > 5)) {
      v._lastSave = v.currentTime; store.set("vp:pos:" + storageKey, Math.floor(v.currentTime));
    }
  });
  v.addEventListener("progress", updateBuf);
  v.addEventListener("durationchange", updateTime);
  v.addEventListener("volumechange", () => {
    vr.value = v.muted ? 0 : v.volume;
    muteBtn.innerHTML = svg(v.muted || v.volume === 0 ? "mute" : v.volume < .5 ? "volLow" : "vol");
    vr.style.setProperty("--p", (v.muted ? 0 : v.volume) * 100 + "%");
  });
  v.addEventListener("ended", () => { if (storageKey) store.set("vp:pos:" + storageKey, 0); if (loop) { v.currentTime = 0; v.play(); } else if (onNext) onNext(); });
  const nb = q(".vp-nextb"); if (nb) nb.onclick = () => onNext();
  vr.value = v.volume; vr.style.setProperty("--p", v.volume * 100 + "%");

  function updateTime() {
    const d = v.duration || 0, c = v.currentTime || 0;
    pl.style.width = d ? (c / d * 100) + "%" : "0";
    thumb.style.left = d ? (c / d * 100) + "%" : "0";
    timeBtn.textContent = (showRemain ? "-" + fmt(d - c) : fmt(c)) + " / " + fmt(d);
    prog.setAttribute("aria-valuenow", Math.floor(c));
  }
  function updateBuf() {
    try { const d = v.duration; if (!d || !v.buffered.length) return; buf.style.width = (v.buffered.end(v.buffered.length - 1) / d * 100) + "%"; } catch (e) { }
  }

  // ---------- control buttons ----------
  big.onclick = () => togglePlay();
  ppBtn.onclick = () => togglePlay();
  q(".vp-b10").onclick = () => { seekBy(-10); ripple("l", 10); };
  q(".vp-f10").onclick = () => { seekBy(10); ripple("r", 10); };
  muteBtn.onclick = () => { if (v.muted || v.volume === 0) { v.muted = false; if (v.volume === 0) v.volume = .5; } else v.muted = true; };
  vr.oninput = () => setVolume(+vr.value, false);
  timeBtn.onclick = () => { showRemain = !showRemain; updateTime(); };
  q(".vp-fs").onclick = toggleFs;
  const pipB = q(".vp-pipb");
  if (pipB) pipB.onclick = async () => { try { document.pictureInPictureElement ? await document.exitPictureInPicture() : await v.requestPictureInPicture(); } catch (e) { } };
  q(".vp-fitb").onclick = () => {
    const modes = ["contain", "cover", "fill"], names = { contain: "Fit", cover: "Fill / Zoom", fill: "Stretch" };
    fitMode = modes[(modes.indexOf(fitMode) + 1) % modes.length]; applyFit(); store.set("vp:fit", fitMode);
    showOSD("fit", names[fitMode]);
  };
  q(".vp-spd").onclick = () => openMenu("speed");
  q(".vp-setbtn").onclick = () => openMenu("main");
  q(".vp-ccb").onclick = () => q(".vp-file").click();
  q(".vp-lockbtn").onclick = () => { locked = true; root.classList.add("vp-locked"); root.classList.remove("vp-show"); flashUnlock(); };
  const unlock = q(".vp-unlock");
  unlock.onclick = () => { locked = false; root.classList.remove("vp-locked"); unlock.hidden = true; showControls(); };
  let ulT; function flashUnlock() { unlock.hidden = false; clearTimeout(ulT); ulT = setTimeout(() => unlock.hidden = true, 2500); }
  ["fullscreenchange", "webkitfullscreenchange"].forEach(ev => document.addEventListener(ev, () => {
    const f = isFs(); root.classList.toggle("vp-fsmode", f); q(".vp-fs").innerHTML = svg(f ? "exitFull" : "full");
  }));

  // subtitles from device
  q(".vp-file").onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    let t = await f.text();
    if (!/^WEBVTT/.test(t.trim())) t = "WEBVTT\n\n" + t.replace(/\r/g, "").replace(/(\d\d:\d\d:\d\d),(\d\d\d)/g, "$1.$2");
    [...v.querySelectorAll("track")].forEach(x => x.remove());
    const tr = document.createElement("track");
    tr.kind = "subtitles"; tr.label = f.name; tr.srclang = "en"; tr.default = true;
    tr.src = URL.createObjectURL(new Blob([t], { type: "text/vtt" }));
    v.appendChild(tr);
    setTimeout(() => { if (v.textTracks[0]) v.textTracks[0].mode = "showing"; }, 50);
    showOSD("cc", "Subtitles loaded");
    e.target.value = "";
  };

  // ---------- settings menu ----------
  function openMenu(page) {
    const speeds = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
    let h = "";
    if (page === "main") {
      h = `<div class="vp-mh">Settings</div>
        <button data-go="speed">${svg("speed")} Playback speed <span>${v.playbackRate}x</span></button>
        <button data-act="fit">${svg("fit")} Aspect ratio <span>${{ contain: "Fit", cover: "Fill", fill: "Stretch" }[fitMode]}</span></button>
        <button data-act="sub">${svg("cc")} Load subtitle file <span>.srt/.vtt</span></button>
        ${v.textTracks.length ? `<button data-act="suboff">${svg("cc")} Subtitles <span>${v.textTracks[0].mode === "showing" ? "On" : "Off"}</span></button>` : ""}
        <button data-go="sleep">${svg("pause")} Sleep timer <span>${sleepTimer ? "On" : "Off"}</span></button>
        <button data-act="loop">${svg("back")} Loop <span>${loop ? "On" : "Off"}</span></button>
        <button data-act="bright">${svg("sun")} Reset brightness <span>${Math.round(brightness / 1.5 * 100)}%</span></button>
        ${iframe ? `<button data-act="iframe">${svg("play")} Switch server <span>Basic player</span></button>` : ""}
        ${open ? `<button data-act="newtab">${svg("seek")} Open link in new tab</button>` : ""}
        <div class="vp-keys">Tips: swipe right side = volume · left side = brightness · swipe sideways = seek · double-tap sides = 10s</div>`;
    } else if (page === "speed") {
      h = `<div class="vp-mh"><button data-go="main">‹</button> Playback speed</div>` + speeds.map(s => `<button data-speed="${s}" class="${v.playbackRate === s ? "on" : ""}">${s === 1 ? "Normal" : s + "x"}</button>`).join("");
    } else if (page === "sleep") {
      h = `<div class="vp-mh"><button data-go="main">‹</button> Sleep timer</div>` + [0, 15, 30, 45, 60, 90].map(m => `<button data-sleep="${m}">${m ? m + " minutes" : "Off"}</button>`).join("");
    }
    menu.innerHTML = h; menu.hidden = false; root.classList.add("vp-show");
  }
  menu.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.go) return openMenu(b.dataset.go);
    if (b.dataset.speed) { v.playbackRate = +b.dataset.speed; q(".vp-spd").textContent = v.playbackRate + "x"; showOSD("speed", "Speed " + v.playbackRate + "x"); return closeMenu(); }
    if (b.dataset.sleep != null) {
      clearTimeout(sleepTimer); sleepTimer = null; const m = +b.dataset.sleep;
      if (m) { sleepTimer = setTimeout(() => { v.pause(); sleepTimer = null; }, m * 60000); showOSD("pause", "Sleep in " + m + " min"); }
      return closeMenu();
    }
    const a = b.dataset.act;
    if (a === "fit") { q(".vp-fitb").click(); openMenu("main"); }
    if (a === "sub") { q(".vp-file").click(); closeMenu(); }
    if (a === "suboff") { const t = v.textTracks[0]; t.mode = t.mode === "showing" ? "hidden" : "showing"; openMenu("main"); }
    if (a === "loop") { loop = !loop; openMenu("main"); }
    if (a === "bright") { setBrightness(1); openMenu("main"); }
    if (a === "iframe") { v.pause(); fallbackIframe(); }
    if (a === "newtab") { window.open(open, "_blank", "noopener"); closeMenu(); }
  });
  function closeMenu() { menu.hidden = true; showControls(); }
  document.addEventListener("pointerdown", e => { if (!menu.hidden && !menu.contains(e.target) && !e.target.closest(".vp-setbtn,.vp-spd")) closeMenu(); });

  // ---------- progress bar (drag to seek) ----------
  function progFrac(x) { const r = prog.getBoundingClientRect(); return clamp((x - r.left) / r.width, 0, 1); }
  let dragging = false;
  prog.addEventListener("pointerdown", e => { if (!started) return; dragging = true; prog.setPointerCapture(e.pointerId); root.classList.add("vp-scrub"); move(e); });
  prog.addEventListener("pointermove", e => {
    const f = progFrac(e.clientX); tip.textContent = fmt(f * (v.duration || 0)); tip.style.left = f * 100 + "%";
    if (dragging) move(e);
  });
  prog.addEventListener("pointerup", e => { if (!dragging) return; dragging = false; root.classList.remove("vp-scrub"); v.currentTime = progFrac(e.clientX) * (v.duration || 0); });
  function move(e) { const f = progFrac(e.clientX); pl.style.width = thumb.style.left = f * 100 + "%"; showControls(); }

  // ---------- gestures on the video surface ----------
  let g = null, lastTap = null, singleT = null, streak = null;
  touch.addEventListener("pointerdown", e => {
    if (e.button && e.button !== 0) return;
    if (locked) { flashUnlock(); return; }
    const r = touch.getBoundingClientRect();
    g = { id: e.pointerId, x: e.clientX, y: e.clientY, w: r.width, h: r.height, lx: e.clientX - r.left, mode: null, vol: v.muted ? 0 : v.volume, br: brightness, t0: v.currentTime, type: e.pointerType };
    try { touch.setPointerCapture(e.pointerId); } catch (er) { }
  });
  touch.addEventListener("pointermove", e => {
    if (!g || e.pointerId !== g.id) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.mode) {
      if (Math.abs(dx) < 12 && Math.abs(dy) < 12) return;
      if (!started) return;
      g.mode = Math.abs(dx) > Math.abs(dy) ? "seek" : (g.lx > g.w / 2 ? "vol" : "bright");
      clearTimeout(singleT); lastTap = null;
    }
    if (g.mode === "vol") setVolume(g.vol - dy / (g.h * 0.8));
    else if (g.mode === "bright") setBrightness(g.br - dy / (g.h * 0.8) * 1.5);
    else if (g.mode === "seek") {
      const d = v.duration || 0, span = Math.min(d, 180);
      const delta = dx / g.w * span;
      g.target = clamp(g.t0 + delta, 0, d);
      const sign = delta >= 0 ? "+" : "-";
      showOSD("seek", `${sign}${fmt(Math.abs(g.target - g.t0))}  ·  ${fmt(g.target)} / ${fmt(d)}`, d ? g.target / d : 0);
    }
  });
  const endGesture = e => {
    if (!g || e.pointerId !== g.id) return;
    const was = g; g = null;
    if (was.mode === "seek" && was.target != null) { v.currentTime = was.target; return; }
    if (was.mode) return;
    if (e.type === "pointercancel") return;
    handleTap(was.lx, was.w, was.type);
  };
  touch.addEventListener("pointerup", endGesture);
  touch.addEventListener("pointercancel", endGesture);

  function handleTap(x, w, type) {
    const now = performance.now();
    const zone = x < w * 0.35 ? "l" : x > w * 0.65 ? "r" : "c";
    if (!started) return start();
    // continuing streak of taps after a double-tap seek (YouTube style)
    if (streak && streak.zone === zone && zone !== "c" && now - streak.t < 700) {
      streak.t = now; streak.n += 10; seekBy(zone === "l" ? -10 : 10); ripple(zone, streak.n); clearTimeout(singleT); return;
    }
    if (lastTap && now - lastTap.t < 300 && lastTap.zone === zone) {
      clearTimeout(singleT); lastTap = null;
      if (zone === "c") { type === "mouse" ? toggleFs() : togglePlay(); }
      else { seekBy(zone === "l" ? -10 : 10); streak = { zone, t: now, n: 10 }; ripple(zone, 10); }
      return;
    }
    lastTap = { t: now, zone };
    clearTimeout(singleT);
    singleT = setTimeout(() => { lastTap = null; streak = null; type === "mouse" ? (togglePlay(), showControls()) : toggleControls(); }, 290);
  }
  let rippleT = {};
  function ripple(side, n) {
    const el = q(".vp-ripple." + side);
    el.querySelector("b").textContent = (side === "l" ? "-" : "+") + n + "s";
    el.classList.remove("on"); void el.offsetWidth; el.classList.add("on");
    clearTimeout(rippleT[side]); rippleT[side] = setTimeout(() => el.classList.remove("on"), 650);
  }

  // mouse wheel: right half = volume, left half = brightness
  touch.addEventListener("wheel", e => {
    if (locked) return;
    e.preventDefault();
    const r = touch.getBoundingClientRect();
    const step = (e.deltaY < 0 ? 1 : -1) * 0.05;
    if (e.clientX - r.left > r.width / 2) setVolume((v.muted ? 0 : v.volume) + step);
    else setBrightness(brightness + step * 1.5);
  }, { passive: false });

  root.addEventListener("pointermove", e => { if (e.pointerType === "mouse" && !locked) showControls(); });
  root.addEventListener("mouseleave", hideControls);

  // ---------- keyboard ----------
  const onKey = e => {
    if (e.target.matches("input, textarea, select") && e.target !== vr) return;
    const r = root.getBoundingClientRect();
    if (!(root.contains(document.activeElement) || isFs() || (r.top < innerHeight && r.bottom > 0 && started))) return;
    const k = e.key.toLowerCase();
    const map = {
      " ": () => togglePlay(), k: () => togglePlay(),
      arrowright: () => { seekBy(10); ripple("r", 10); }, l: () => { seekBy(10); ripple("r", 10); },
      arrowleft: () => { seekBy(-10); ripple("l", 10); }, j: () => { seekBy(-10); ripple("l", 10); },
      arrowup: () => setVolume((v.muted ? 0 : v.volume) + 0.05), arrowdown: () => setVolume(v.volume - 0.05),
      f: toggleFs, m: () => muteBtn.click(),
      b: () => setBrightness(brightness - 0.075), n: () => setBrightness(brightness + 0.075),
      "]": () => { v.playbackRate = Math.min(4, v.playbackRate + 0.25); q(".vp-spd").textContent = v.playbackRate + "x"; showOSD("speed", "Speed " + v.playbackRate + "x"); },
      "[": () => { v.playbackRate = Math.max(0.25, v.playbackRate - 0.25); q(".vp-spd").textContent = v.playbackRate + "x"; showOSD("speed", "Speed " + v.playbackRate + "x"); }
    };
    if (/^[0-9]$/.test(k) && v.duration) { e.preventDefault(); v.currentTime = v.duration * (+k / 10); return; }
    if (map[k]) { e.preventDefault(); map[k](); showControls(); }
  };
  document.addEventListener("keydown", onKey);

  root.classList.add("vp-show", "vp-paused");
  function destroy() {
    destroyed = true; clearTimeout(loadTimer); clearTimeout(sleepTimer); clearTimeout(hideTimer);
    document.removeEventListener("keydown", onKey);
    killHls();
    try { v.pause(); v.removeAttribute("src"); v.load(); } catch (e) { }
    root.className = ""; root.innerHTML = "";
  }
  if (autoplay) setTimeout(start, 0);
  return { video: v, start, togglePlay, destroy, el: root, get started() { return started; } };
}
