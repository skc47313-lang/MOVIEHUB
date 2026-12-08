/**
 * MovieHub — VLC-Style Gesture & Scroll-Wheel Video Player
 *
 * Features:
 * - Right-side vertical swipe/drag -> Volume (0% - 100%)
 * - Left-side vertical swipe/drag  -> Brightness (25% - 150%)
 * - Horizontal swipe/drag          -> Seek forward / backward with time delta OSD
 * - Double-click / Double-tap left -> -10s backward
 * - Double-click / Double-tap right-> +10s forward
 * - PC Mouse Scroll Wheel:
 *     - Right half of player       -> Volume up / down
 *     - Left half of player        -> Brightness up / down
 *     - Hovering progress bar      -> Seek ±5s
 * - Playback speed (0.25x - 2x), Aspect Ratio / Crop, Screen Lock,
 *   Local/URL Subtitles (.srt + .vtt), PiP, Fullscreen, Resume Position,
 *   and seamless Google Drive Embed fallback.
 */

window.MovieHubPlayer = (function () {
  const { escapeHtml, resolveMediaSource, showToast } = window.MovieHubUtils;

  let activeCleanup = null;

  function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
    const s = Math.floor(seconds);
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    const pad = (n) => String(n).padStart(2, "0");
    return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
  }

  function srtToVttBlobUrl(srtText) {
    const vtt =
      "WEBVTT\n\n" +
      srtText
        .replace(/\r+/g, "")
        .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2");
    const blob = new Blob([vtt], { type: "text/vtt" });
    return URL.createObjectURL(blob);
  }

  function destroyActive() {
    if (typeof activeCleanup === "function") {
      activeCleanup();
      activeCleanup = null;
    }
  }

  function mount(containerEl, options) {
    destroyActive();
    if (!containerEl) return;

    const {
      movieId,
      episodeIndex = 0,
      title = "Movie",
      rawVideoUrl = "",
      subtitleUrl = "",
      posterUrl = "",
      workerProxyUrl = ""
    } = options;

    const resolved = resolveMediaSource(rawVideoUrl, workerProxyUrl);
    const progressKey = `mh_progress_${movieId}_${episodeIndex}`;
    const savedTime = parseFloat(localStorage.getItem(progressKey) || "0");

    // Default to VLC custom HTML5 player; allow switching to Drive Embed if Drive URL
    let playerMode = resolved.type === "none" ? "none" : "vlc";
    let brightness = 100; // 25..150
    let isLocked = false;
    let controlsTimer = null;
    let osdTimer = null;
    let aspectIdx = 0;
    const aspects = [
      { label: "Fit", fit: "contain" },
      { label: "Fill", fit: "cover" },
      { label: "Stretch", fit: "fill" },
      { label: "16:9", fit: "contain", ratio: "16 / 9" },
      { label: "4:3", fit: "contain", ratio: "4 / 3" }
    ];

    containerEl.innerHTML = `
      <div class="player-wrapper" id="mh-player-wrapper">
        <div class="player-topbar">
          <div style="display:flex;align-items:center;gap:10px;min-width:0;">
            <span class="quality-tag">VLC PLAYER</span>
            <strong style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(title)}</strong>
          </div>
          <div class="player-mode-tabs">
            <button type="button" class="btn btn-sm btn-primary" id="mode-vlc-btn">🎬 VLC Gesture Player</button>
            ${
              resolved.embedUrl
                ? `<button type="button" class="btn btn-sm btn-secondary" id="mode-drive-btn">☁️ Drive Embed Player</button>`
                : ""
            }
          </div>
        </div>

        <div class="vlc-stage" id="vlc-stage">
          <div class="vlc-brightness-dimmer" id="vlc-dimmer"></div>

          <video
            id="vlc-video"
            class="vlc-video"
            playsinline
            preload="metadata"
            poster="${escapeHtml(posterUrl)}"
            crossorigin="anonymous"
          ></video>

          <iframe
            id="vlc-iframe"
            class="vlc-iframe hidden"
            allow="autoplay; fullscreen; encrypted-media"
            allowfullscreen
            referrerpolicy="no-referrer"
          ></iframe>

          <!-- Drive fallback notice if direct Drive video fails -->
          <div id="vlc-error-overlay" class="hidden" style="position:absolute;inset:0;z-index:11;background:rgba(7,7,14,0.92);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px;text-align:center;gap:12px;">
            <p style="margin:0;font-size:1rem;font-weight:700;color:#f8fafc;">Direct stream could not load in HTML5 player</p>
            <p style="margin:0;font-size:0.86rem;color:#a1a1ba;max-width:460px;">
              Large Google Drive files sometimes restrict direct browser streaming without a proxy. Switch to the built-in Google Drive Embed Player to watch instantly.
            </p>
            ${
              resolved.embedUrl
                ? `<button type="button" class="btn btn-primary btn-sm" id="fallback-drive-btn">☁️ Switch to Drive Embed Player</button>`
                : ""
            }
          </div>

          <button type="button" id="vlc-unlock-btn" class="vlc-lock-unlock-btn hidden">🔓 Unlock Screen</button>

          <!-- Double-tap Ripples -->
          <div class="vlc-seek-ripple left" id="ripple-left">&laquo; 10s</div>
          <div class="vlc-seek-ripple right" id="ripple-right">10s &raquo;</div>

          <!-- Center Gesture OSD HUD -->
          <div class="vlc-osd" id="vlc-osd">
            <div class="vlc-osd-label" id="vlc-osd-label">Volume 100%</div>
            <div class="vlc-osd-bar" id="vlc-osd-bar-wrap">
              <div class="vlc-osd-fill" id="vlc-osd-fill"></div>
            </div>
          </div>

          <!-- Bottom Controls -->
          <div class="vlc-controls" id="vlc-controls">
            <div class="vlc-progress-wrap" id="vlc-progress-wrap" title="Click or drag to seek (Scroll wheel: ±5s)">
              <div class="vlc-progress-track">
                <div class="vlc-progress-buffered" id="vlc-buffered"></div>
                <div class="vlc-progress-played" id="vlc-played"></div>
              </div>
            </div>

            <div class="vlc-controls-row">
              <div class="vlc-btn-group">
                <button type="button" class="vlc-ctrl-btn primary" id="vlc-play-btn" title="Play / Pause (Space)">&#9654;</button>
                <button type="button" class="vlc-ctrl-btn" id="vlc-back-btn" title="Back 10s (J / Left)">-10s</button>
                <button type="button" class="vlc-ctrl-btn" id="vlc-fwd-btn" title="Forward 10s (L / Right)">+10s</button>
                <button type="button" class="vlc-ctrl-btn" id="vlc-mute-btn" title="Mute (M)">🔊</button>
                <input type="range" class="vlc-vol-slider" id="vlc-vol-slider" min="0" max="1" step="0.02" value="1" aria-label="Volume" />
                <span class="vlc-time-readout" id="vlc-time">00:00 / 00:00</span>
              </div>

              <div class="vlc-btn-group">
                <select class="vlc-select" id="vlc-speed-select" title="Playback Speed" aria-label="Playback Speed">
                  <option value="0.25">0.25x</option>
                  <option value="0.5">0.5x</option>
                  <option value="0.75">0.75x</option>
                  <option value="1" selected>1x</option>
                  <option value="1.25">1.25x</option>
                  <option value="1.5">1.5x</option>
                  <option value="2">2x</option>
                </select>
                <button type="button" class="vlc-ctrl-btn" id="vlc-aspect-btn" title="Aspect Ratio / Crop (C)">Fit</button>
                <label class="vlc-ctrl-btn" title="Load .vtt or .srt Subtitle" style="cursor:pointer;">
                  CC
                  <input type="file" id="vlc-sub-file" accept=".vtt,.srt" class="hidden" />
                </label>
                <button type="button" class="vlc-ctrl-btn" id="vlc-lock-btn" title="Lock Touch Controls">🔒</button>
                <button type="button" class="vlc-ctrl-btn" id="vlc-pip-btn" title="Picture-in-Picture">PiP</button>
                <button type="button" class="vlc-ctrl-btn primary" id="vlc-fs-btn" title="Fullscreen (F)">⛶</button>
              </div>
            </div>
          </div>
        </div>

        <div class="vlc-gesture-hints">
          <span><strong>Left Swipe / Wheel:</strong> Brightness</span>
          <span><strong>Right Swipe / Wheel:</strong> Volume</span>
          <span><strong>Horizontal Swipe:</strong> Seek</span>
          <span><strong>Double-Click / Tap Left &amp; Right:</strong> -10s / +10s</span>
          <span><strong>Shortcuts:</strong> Space, &larr;/&rarr;, &uarr;/&darr;, M, F, C</span>
        </div>
      </div>
    `;

    const stage = document.getElementById("vlc-stage");
    const video = document.getElementById("vlc-video");
    const iframe = document.getElementById("vlc-iframe");
    const dimmer = document.getElementById("vlc-dimmer");
    const controls = document.getElementById("vlc-controls");
    const osd = document.getElementById("vlc-osd");
    const osdLabel = document.getElementById("vlc-osd-label");
    const osdBarWrap = document.getElementById("vlc-osd-bar-wrap");
    const osdFill = document.getElementById("vlc-osd-fill");
    const rippleLeft = document.getElementById("ripple-left");
    const rippleRight = document.getElementById("ripple-right");
    const errorOverlay = document.getElementById("vlc-error-overlay");

    const playBtn = document.getElementById("vlc-play-btn");
    const backBtn = document.getElementById("vlc-back-btn");
    const fwdBtn = document.getElementById("vlc-fwd-btn");
    const muteBtn = document.getElementById("vlc-mute-btn");
    const volSlider = document.getElementById("vlc-vol-slider");
    const timeReadout = document.getElementById("vlc-time");
    const progressWrap = document.getElementById("vlc-progress-wrap");
    const playedBar = document.getElementById("vlc-played");
    const bufferedBar = document.getElementById("vlc-buffered");
    const speedSelect = document.getElementById("vlc-speed-select");
    const aspectBtn = document.getElementById("vlc-aspect-btn");
    const subFileInput = document.getElementById("vlc-sub-file");
    const lockBtn = document.getElementById("vlc-lock-btn");
    const unlockBtn = document.getElementById("vlc-unlock-btn");
    const pipBtn = document.getElementById("vlc-pip-btn");
    const fsBtn = document.getElementById("vlc-fs-btn");
    const modeVlcBtn = document.getElementById("mode-vlc-btn");
    const modeDriveBtn = document.getElementById("mode-drive-btn");
    const fallbackDriveBtn = document.getElementById("fallback-drive-btn");

    // Load video source
    if (resolved.streamUrl) {
      video.src = resolved.streamUrl;
    }
    if (subtitleUrl) {
      attachTrack(subtitleUrl, "Subtitles");
    }

    function attachTrack(src, label) {
      Array.from(video.querySelectorAll("track")).forEach((t) => t.remove());
      const track = document.createElement("track");
      track.kind = "subtitles";
      track.label = label || "English";
      track.srclang = "en";
      track.src = src;
      track.default = true;
      video.appendChild(track);
      if (video.textTracks && video.textTracks[0]) {
        video.textTracks[0].mode = "showing";
      }
    }

    function showOsd(text, percent) {
      osdLabel.textContent = text;
      if (typeof percent === "number") {
        osdBarWrap.classList.remove("hidden");
        osdFill.style.width = `${Math.max(0, Math.min(100, percent))}%`;
      } else {
        osdBarWrap.classList.add("hidden");
      }
      osd.classList.add("visible");
      clearTimeout(osdTimer);
      osdTimer = setTimeout(() => osd.classList.remove("visible"), 950);
    }

    function applyBrightness(val) {
      brightness = Math.max(25, Math.min(150, Math.round(val)));
      if (brightness <= 100) {
        video.style.filter = "brightness(1)";
        dimmer.style.opacity = String(((100 - brightness) / 100) * 0.85);
      } else {
        dimmer.style.opacity = "0";
        video.style.filter = `brightness(${brightness / 100})`;
      }
      showOsd(`☀️ Brightness ${brightness}%`, ((brightness - 25) / 125) * 100);
    }

    function applyVolume(vol) {
      const clamped = Math.max(0, Math.min(1, vol));
      video.volume = clamped;
      video.muted = clamped === 0;
      volSlider.value = String(clamped);
      muteBtn.textContent = video.muted ? "🔇" : clamped < 0.45 ? "🔉" : "🔊";
      showOsd(`🔊 Volume ${Math.round(clamped * 100)}%`, clamped * 100);
    }

    function showRipple(side) {
      const el = side === "left" ? rippleLeft : rippleRight;
      el.classList.add("show");
      setTimeout(() => el.classList.remove("show"), 450);
    }

    function seekBy(deltaSec) {
      if (!Number.isFinite(video.duration)) return;
      const target = Math.max(0, Math.min(video.duration, video.currentTime + deltaSec));
      video.currentTime = target;
      if (deltaSec < 0) showRipple("left");
      if (deltaSec > 0) showRipple("right");
      showOsd(`${deltaSec >= 0 ? "+" : ""}${Math.round(deltaSec)}s (${formatTime(target)})`);
    }

    function revealControls() {
      if (isLocked || playerMode !== "vlc") return;
      controls.classList.remove("hidden-controls");
      clearTimeout(controlsTimer);
      if (!video.paused) {
        controlsTimer = setTimeout(() => {
          controls.classList.add("hidden-controls");
        }, 2800);
      }
    }

    function switchMode(mode) {
      playerMode = mode;
      if (mode === "drive" && resolved.embedUrl) {
        video.pause();
        video.classList.add("hidden");
        controls.classList.add("hidden");
        errorOverlay.classList.add("hidden");
        iframe.classList.remove("hidden");
        iframe.src = resolved.embedUrl;
        if (modeVlcBtn) {
          modeVlcBtn.classList.remove("btn-primary");
          modeVlcBtn.classList.add("btn-secondary");
        }
        if (modeDriveBtn) {
          modeDriveBtn.classList.add("btn-primary");
          modeDriveBtn.classList.remove("btn-secondary");
        }
      } else {
        iframe.classList.add("hidden");
        iframe.src = "";
        video.classList.remove("hidden");
        controls.classList.remove("hidden");
        if (modeVlcBtn) {
          modeVlcBtn.classList.add("btn-primary");
          modeVlcBtn.classList.remove("btn-secondary");
        }
        if (modeDriveBtn) {
          modeDriveBtn.classList.remove("btn-primary");
          modeDriveBtn.classList.add("btn-secondary");
        }
      }
    }

    if (modeVlcBtn) modeVlcBtn.addEventListener("click", () => switchMode("vlc"));
    if (modeDriveBtn) modeDriveBtn.addEventListener("click", () => switchMode("drive"));
    if (fallbackDriveBtn) fallbackDriveBtn.addEventListener("click", () => switchMode("drive"));

    // Video metadata / resume
    video.addEventListener("loadedmetadata", () => {
      errorOverlay.classList.add("hidden");
      if (savedTime > 5 && Number.isFinite(video.duration) && savedTime < video.duration - 8) {
        video.currentTime = savedTime;
        showToast(`Resumed at ${formatTime(savedTime)}`);
      }
      timeReadout.textContent = `${formatTime(video.currentTime)} / ${formatTime(video.duration)}`;
    });

    video.addEventListener("error", () => {
      if (playerMode === "vlc") {
        errorOverlay.classList.remove("hidden");
      }
    });

    video.addEventListener("timeupdate", () => {
      if (!Number.isFinite(video.duration) || video.duration <= 0) return;
      const pct = (video.currentTime / video.duration) * 100;
      playedBar.style.width = `${pct}%`;
      timeReadout.textContent = `${formatTime(video.currentTime)} / ${formatTime(video.duration)}`;
      if (Math.floor(video.currentTime) % 3 === 0) {
        localStorage.setItem(progressKey, String(Math.floor(video.currentTime)));
      }
    });

    video.addEventListener("progress", () => {
      if (!Number.isFinite(video.duration) || video.duration <= 0 || video.buffered.length === 0) return;
      const end = video.buffered.end(video.buffered.length - 1);
      bufferedBar.style.width = `${(end / video.duration) * 100}%`;
    });

    video.addEventListener("play", () => {
      playBtn.innerHTML = "&#10074;&#10074;";
      revealControls();
    });

    video.addEventListener("pause", () => {
      playBtn.innerHTML = "&#9654;";
      controls.classList.remove("hidden-controls");
    });

    function togglePlay() {
      if (video.paused) {
        video.play().catch(() => {});
      } else {
        video.pause();
      }
    }

    playBtn.addEventListener("click", togglePlay);
    backBtn.addEventListener("click", () => seekBy(-10));
    fwdBtn.addEventListener("click", () => seekBy(10));

    muteBtn.addEventListener("click", () => {
      video.muted = !video.muted;
      muteBtn.textContent = video.muted ? "🔇" : "🔊";
      showOsd(video.muted ? "🔇 Muted" : `🔊 Volume ${Math.round(video.volume * 100)}%`, video.muted ? 0 : video.volume * 100);
    });

    volSlider.addEventListener("input", (e) => applyVolume(parseFloat(e.target.value)));

    speedSelect.addEventListener("change", (e) => {
      const rate = parseFloat(e.target.value);
      video.playbackRate = rate;
      showOsd(`⚡ Speed ${rate}x`);
    });

    function cycleAspect() {
      aspectIdx = (aspectIdx + 1) % aspects.length;
      const mode = aspects[aspectIdx];
      video.style.objectFit = mode.fit;
      aspectBtn.textContent = mode.label;
      showOsd(`📐 Aspect: ${mode.label}`);
    }
    aspectBtn.addEventListener("click", cycleAspect);

    subFileInput.addEventListener("change", async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const text = await file.text();
      const url = file.name.toLowerCase().endsWith(".srt")
        ? srtToVttBlobUrl(text)
        : URL.createObjectURL(file);
      attachTrack(url, file.name);
      showToast(`Loaded subtitle: ${file.name}`, "success");
    });

    lockBtn.addEventListener("click", () => {
      isLocked = true;
      controls.classList.add("hidden-controls");
      unlockBtn.classList.remove("hidden");
      showOsd("🔒 Screen Locked");
    });

    unlockBtn.addEventListener("click", () => {
      isLocked = false;
      unlockBtn.classList.add("hidden");
      revealControls();
      showOsd("🔓 Screen Unlocked");
    });

    pipBtn.addEventListener("click", async () => {
      try {
        if (document.pictureInPictureElement) {
          await document.exitPictureInPicture();
        } else if (video.requestPictureInPicture) {
          await video.requestPictureInPicture();
        }
      } catch {
        showToast("Picture-in-Picture is not supported for this stream.", "error");
      }
    });

    function toggleFullscreen() {
      if (!document.fullscreenElement) {
        stage.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    }
    fsBtn.addEventListener("click", toggleFullscreen);

    // Seek Bar Click / Drag
    let seekingBar = false;
    function scrubBar(clientX) {
      if (!Number.isFinite(video.duration)) return;
      const rect = progressWrap.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      video.currentTime = ratio * video.duration;
    }

    progressWrap.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      seekingBar = true;
      scrubBar(e.clientX);
    });

    window.addEventListener("pointermove", (e) => {
      if (seekingBar) scrubBar(e.clientX);
    });

    window.addEventListener("pointerup", () => {
      seekingBar = false;
    });

    // Progress bar mouse scroll seek
    progressWrap.addEventListener(
      "wheel",
      (e) => {
        if (playerMode !== "vlc") return;
        e.preventDefault();
        e.stopPropagation();
        seekBy(e.deltaY < 0 ? 5 : -5);
      },
      { passive: false }
    );

    // =========================================================================
    // VLC Gestures on Stage:
    // - Right Vertical Swipe -> Volume
    // - Left Vertical Swipe  -> Brightness
    // - Horizontal Swipe     -> Seek
    // - Double-tap/click L/R -> -10s / +10s
    // - Mouse Scroll Wheel   -> Left half Brightness / Right half Volume
    // =========================================================================
    let gestureState = null;
    let tapTimer = null;
    let lastTapTime = 0;

    stage.addEventListener("pointerdown", (e) => {
      if (playerMode !== "vlc" || isLocked) return;
      if (e.target.closest(".vlc-controls") || e.target.closest(".vlc-lock-unlock-btn") || e.target.closest("#vlc-error-overlay")) {
        return;
      }
      const rect = stage.getBoundingClientRect();
      gestureState = {
        startX: e.clientX,
        startY: e.clientY,
        rect,
        mode: null, // 'volume' | 'brightness' | 'seek'
        startVolume: video.volume,
        startBrightness: brightness,
        startTime: video.currentTime || 0,
        pendingSeek: video.currentTime || 0,
        moved: false
      };
    });

    stage.addEventListener("pointermove", (e) => {
      if (playerMode !== "vlc" || isLocked) return;
      revealControls();
      if (!gestureState) return;

      const dx = e.clientX - gestureState.startX;
      const dy = e.clientY - gestureState.startY;
      if (!gestureState.mode && (Math.abs(dx) > 14 || Math.abs(dy) > 14)) {
        gestureState.moved = true;
        if (Math.abs(dx) > Math.abs(dy)) {
          gestureState.mode = "seek";
        } else {
          const relX = gestureState.startX - gestureState.rect.left;
          gestureState.mode = relX >= gestureState.rect.width / 2 ? "volume" : "brightness";
        }
      }

      if (!gestureState.mode) return;

      if (gestureState.mode === "volume") {
        const delta = -dy / (gestureState.rect.height * 0.72);
        applyVolume(gestureState.startVolume + delta);
      } else if (gestureState.mode === "brightness") {
        const delta = (-dy / (gestureState.rect.height * 0.72)) * 100;
        applyBrightness(gestureState.startBrightness + delta);
      } else if (gestureState.mode === "seek" && Number.isFinite(video.duration)) {
        const deltaSec = (dx / gestureState.rect.width) * 110;
        const target = Math.max(0, Math.min(video.duration, gestureState.startTime + deltaSec));
        gestureState.pendingSeek = target;
        const diff = Math.round(target - gestureState.startTime);
        showOsd(`⏩ ${diff >= 0 ? "+" : ""}${diff}s → ${formatTime(target)}`, (target / video.duration) * 100);
      }
    });

    stage.addEventListener("pointerup", (e) => {
      if (playerMode !== "vlc" || isLocked || !gestureState) return;
      const state = gestureState;
      gestureState = null;

      if (state.moved) {
        if (state.mode === "seek" && Number.isFinite(video.duration)) {
          video.currentTime = state.pendingSeek;
        }
        return;
      }

      // Handle Single Tap vs Double Tap (Left -10s / Right +10s / Center Fullscreen)
      const now = Date.now();
      const relRatio = (e.clientX - state.rect.left) / state.rect.width;

      if (now - lastTapTime < 280) {
        clearTimeout(tapTimer);
        lastTapTime = 0;
        if (relRatio < 0.38) {
          seekBy(-10);
        } else if (relRatio > 0.62) {
          seekBy(10);
        } else {
          toggleFullscreen();
        }
      } else {
        lastTapTime = now;
        tapTimer = setTimeout(() => {
          togglePlay();
          revealControls();
        }, 240);
      }
    });

    stage.addEventListener("pointercancel", () => {
      gestureState = null;
    });

    // PC Mouse Scroll Wheel on Stage:
    // Left half -> Brightness, Right half -> Volume
    stage.addEventListener(
      "wheel",
      (e) => {
        if (playerMode !== "vlc" || isLocked) return;
        if (e.target.closest(".vlc-progress-wrap")) return;
        e.preventDefault();
        const rect = stage.getBoundingClientRect();
        const relX = e.clientX - rect.left;
        const up = e.deltaY < 0;

        if (relX >= rect.width / 2) {
          applyVolume(video.volume + (up ? 0.05 : -0.05));
        } else {
          applyBrightness(brightness + (up ? 6 : -6));
        }
      },
      { passive: false }
    );

    // Keyboard shortcuts
    function onKeyDown(e) {
      if (playerMode !== "vlc" || isLocked) return;
      const tag = (e.target && e.target.tagName) || "";
      if (["INPUT", "TEXTAREA", "SELECT"].includes(tag)) return;

      switch (e.key.toLowerCase()) {
        case " ":
        case "k":
          e.preventDefault();
          togglePlay();
          break;
        case "arrowleft":
        case "j":
          e.preventDefault();
          seekBy(-10);
          break;
        case "arrowright":
        case "l":
          e.preventDefault();
          seekBy(10);
          break;
        case "arrowup":
          e.preventDefault();
          applyVolume(video.volume + 0.05);
          break;
        case "arrowdown":
          e.preventDefault();
          applyVolume(video.volume - 0.05);
          break;
        case "m":
          e.preventDefault();
          muteBtn.click();
          break;
        case "f":
          e.preventDefault();
          toggleFullscreen();
          break;
        case "c":
          e.preventDefault();
          cycleAspect();
          break;
      }
    }

    window.addEventListener("keydown", onKeyDown);

    activeCleanup = () => {
      clearTimeout(controlsTimer);
      clearTimeout(osdTimer);
      clearTimeout(tapTimer);
      window.removeEventListener("keydown", onKeyDown);
      video.pause();
      video.removeAttribute("src");
      video.load();
    };
  }

  return {
    mount,
    destroyActive
  };
})();
