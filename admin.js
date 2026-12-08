/**
 * MovieHub — Hidden & Secure Admin Dashboard (#admin)
 *
 * Security model:
 * - Zero admin links or hints exist on the public UI.
 * - When Firebase is configured, access requires Firebase Email/Password Auth
 *   AND a matching `admins/{uid}` document verified by firestore.rules.
 * - When Firebase is not configured yet, runs in Local Preview Mode (localStorage)
 *   for testing UI/layout before deploying to Firebase Spark Plan.
 */

window.MovieHubAdmin = (function () {
  const { escapeHtml, extractDriveId, resolveMediaSource, sanitizeUrl, makeFallbackPoster, showToast } =
    window.MovieHubUtils;

  let activeTab = "movies";
  let editingMovieId = null;
  let editingHeroId = null;
  let adminVerified = false;

  async function checkIsAdminUser(user) {
    const fb = window.MovieHubFirebase;
    if (!fb.isConfigured) return true; // Local demo mode only
    if (!user) return false;
    try {
      const doc = await fb.db.collection("admins").doc(user.uid).get();
      return doc.exists;
    } catch (err) {
      console.error("Admin verification error:", err);
      return false;
    }
  }

  async function render(rootEl, ctx) {
    const fb = window.MovieHubFirebase;

    if (fb.isConfigured) {
      const user = fb.auth.currentUser;
      if (!user) {
        adminVerified = false;
        renderLoginScreen(rootEl, ctx);
        return;
      }
      adminVerified = await checkIsAdminUser(user);
      if (!adminVerified) {
        renderUnauthorizedScreen(rootEl, user);
        return;
      }
    }

    renderDashboard(rootEl, ctx);
  }

  function renderLoginScreen(rootEl, ctx) {
    rootEl.innerHTML = `
      <div class="container admin-shell">
        <div class="admin-login-card">
          <div style="display:flex;align-items:center;gap:10px;margin-bottom:14px;">
            <span class="brand-icon" aria-hidden="true">🔐</span>
            <div>
              <h1 style="margin:0;font-family:'Outfit',sans-serif;font-size:1.5rem;">Admin Access</h1>
              <p style="margin:0;font-size:0.84rem;color:#a1a1ba;">Protected by Firebase Authentication</p>
            </div>
          </div>
          <form id="admin-login-form" style="display:flex;flex-direction:column;gap:14px;">
            <div class="form-field">
              <label for="admin-email">Admin Email</label>
              <input type="email" id="admin-email" class="form-control" required autocomplete="username" placeholder="admin@example.com" />
            </div>
            <div class="form-field">
              <label for="admin-password">Password</label>
              <input type="password" id="admin-password" class="form-control" required autocomplete="current-password" placeholder="Enter your password" />
            </div>
            <p id="admin-login-err" style="margin:0;color:#fb7185;font-size:0.84rem;" class="hidden"></p>
            <button type="submit" class="btn btn-primary" style="width:100%;">Sign In to Dashboard</button>
            <a href="#home" class="btn btn-secondary btn-sm" style="width:100%;">Back to Home</a>
          </form>
        </div>
      </div>
    `;

    const form = document.getElementById("admin-login-form");
    const errEl = document.getElementById("admin-login-err");
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      errEl.classList.add("hidden");
      const email = document.getElementById("admin-email").value.trim();
      const password = document.getElementById("admin-password").value;
      try {
        await window.MovieHubFirebase.auth.signInWithEmailAndPassword(email, password);
        showToast("Signed in successfully", "success");
        render(rootEl, ctx);
      } catch (err) {
        errEl.textContent = err.message || "Authentication failed.";
        errEl.classList.remove("hidden");
      }
    });
  }

  function renderUnauthorizedScreen(rootEl, user) {
    rootEl.innerHTML = `
      <div class="container admin-shell">
        <div class="admin-login-card">
          <h2 style="margin-top:0;color:#fb7185;">Access Denied</h2>
          <p style="color:#cbd5e1;font-size:0.9rem;">
            Your account (<code>${escapeHtml(user.email)}</code>) is signed in, but its UID is not listed in the Firestore <code>admins</code> collection.
          </p>
          <p style="color:#a1a1ba;font-size:0.84rem;">
            In Firebase Console &rarr; Firestore Database, create a document in collection <code>admins</code> with Document ID:<br/>
            <code style="color:#c4b5fd;word-break:break-all;">${escapeHtml(user.uid)}</code>
          </p>
          <div style="display:flex;gap:10px;margin-top:16px;">
            <button type="button" id="admin-signout-btn" class="btn btn-danger btn-sm">Sign Out</button>
            <a href="#home" class="btn btn-secondary btn-sm">Return Home</a>
          </div>
        </div>
      </div>
    `;
    document.getElementById("admin-signout-btn").addEventListener("click", async () => {
      await window.MovieHubFirebase.auth.signOut();
      window.location.hash = "#home";
    });
  }

  function renderDashboard(rootEl, ctx) {
    const fb = window.MovieHubFirebase;
    const { movies, heroSlides, settings } = ctx.getState();

    const publishedCount = movies.filter((m) => m.published !== false).length;
    const activeHeroCount = heroSlides.filter((h) => h.active !== false).length;

    rootEl.innerHTML = `
      <div class="container admin-shell">
        <div class="admin-card" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px;">
          <div>
            <h1 style="margin:0;font-family:'Outfit',sans-serif;font-size:1.7rem;">MovieHub Admin Dashboard</h1>
            <p style="margin:4px 0 0;font-size:0.86rem;color:#a1a1ba;">
              Mode: <strong style="color:${fb.isConfigured ? "#34d399" : "#fbbf24"};">
                ${fb.isConfigured ? "Firebase Live (Spark Free Plan)" : "Local Preview Mode (Configure firebase-config.js for live sync)"}
              </strong>
            </p>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:10px;">
            <a href="#home" class="btn btn-secondary btn-sm">View Public Site</a>
            ${
              fb.isConfigured
                ? `<button type="button" id="admin-logout-btn" class="btn btn-danger btn-sm">Sign Out</button>`
                : ""
            }
          </div>
        </div>

        <div class="admin-stats">
          <div class="stat-tile">
            <div class="stat-num">${movies.length}</div>
            <div style="color:#a1a1ba;font-size:0.84rem;">Total Titles</div>
          </div>
          <div class="stat-tile">
            <div class="stat-num">${publishedCount}</div>
            <div style="color:#a1a1ba;font-size:0.84rem;">Published Titles</div>
          </div>
          <div class="stat-tile">
            <div class="stat-num">${activeHeroCount}</div>
            <div style="color:#a1a1ba;font-size:0.84rem;">Active Hero Slides</div>
          </div>
          <div class="stat-tile">
            <div class="stat-num">${movies.filter((m) => m.category === "Web Series").length}</div>
            <div style="color:#a1a1ba;font-size:0.84rem;">Web Series</div>
          </div>
        </div>

        <div class="admin-tabs">
          <button type="button" class="btn btn-sm ${activeTab === "movies" ? "btn-primary" : "btn-secondary"}" data-tab="movies">🎬 Movies &amp; Series</button>
          <button type="button" class="btn btn-sm ${activeTab === "hero" ? "btn-primary" : "btn-secondary"}" data-tab="hero">🖼️ Hero Carousel</button>
          <button type="button" class="btn btn-sm ${activeTab === "settings" ? "btn-primary" : "btn-secondary"}" data-tab="settings">⚙️ Site &amp; Backup</button>
        </div>

        <div id="admin-tab-body"></div>
      </div>
    `;

    rootEl.querySelectorAll("[data-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeTab = btn.dataset.tab;
        renderDashboard(rootEl, ctx);
      });
    });

    const logoutBtn = document.getElementById("admin-logout-btn");
    if (logoutBtn) {
      logoutBtn.addEventListener("click", async () => {
        await fb.auth.signOut();
        showToast("Signed out");
        render(rootEl, ctx);
      });
    }

    const tabBody = document.getElementById("admin-tab-body");
    if (activeTab === "movies") {
      renderMoviesTab(tabBody, rootEl, ctx);
    } else if (activeTab === "hero") {
      renderHeroTab(tabBody, rootEl, ctx);
    } else {
      renderSettingsTab(tabBody, rootEl, ctx);
    }
  }

  function renderMoviesTab(tabBody, rootEl, ctx) {
    const { movies, settings } = ctx.getState();
    const editing = editingMovieId ? movies.find((m) => m.id === editingMovieId) : null;

    const dlText = editing && Array.isArray(editing.downloadLinks)
      ? editing.downloadLinks.map((d) => `${d.label} | ${d.url}`).join("\n")
      : "";
    const epText = editing && Array.isArray(editing.episodes)
      ? editing.episodes.map((ep) => `${ep.title} | ${ep.videoUrl}`).join("\n")
      : "";
    const ssText = editing && Array.isArray(editing.screenshots)
      ? editing.screenshots.join("\n")
      : "";

    tabBody.innerHTML = `
      <div class="admin-card">
        <h2 style="margin-top:0;font-family:'Outfit',sans-serif;">
          ${editing ? `Edit: ${escapeHtml(editing.title)}` : "Add New Movie / Web Series"}
        </h2>
        <form id="movie-form" class="form-grid">
          <div class="form-field">
            <label for="m-title">Title *</label>
            <input id="m-title" class="form-control" required value="${escapeHtml(editing?.title || "")}" placeholder="e.g. John Wick: Chapter 4" />
          </div>
          <div class="form-field">
            <label for="m-category">Category *</label>
            <select id="m-category" class="form-control">
              ${["Hollywood", "Bollywood", "Web Series", "South Indian", "Anime", "Documentaries"]
                .map((cat) => `<option value="${cat}" ${editing?.category === cat ? "selected" : ""}>${cat}</option>`)
                .join("")}
            </select>
          </div>
          <div class="form-field">
            <label for="m-genres">Genres (comma separated)</label>
            <input id="m-genres" class="form-control" value="${escapeHtml((editing?.genres || []).join(", "))}" placeholder="Action, Thriller, Sci-Fi" />
          </div>
          <div class="form-field">
            <label for="m-quality">Quality / Season Tag</label>
            <input id="m-quality" class="form-control" value="${escapeHtml(editing?.quality || "HD")}" placeholder="HD, 4K, WEB-DL, S1-4" />
          </div>
          <div class="form-field">
            <label for="m-badge">Card Corner Badge</label>
            <select id="m-badge" class="form-control">
              ${["NEW", "TRENDING", "POPULAR", "4K", "NONE"]
                .map((b) => `<option value="${b}" ${(editing?.badge || "NEW") === b ? "selected" : ""}>${b}</option>`)
                .join("")}
            </select>
          </div>
          <div class="form-field">
            <label for="m-rating">Rating (out of 10)</label>
            <input id="m-rating" class="form-control" value="${escapeHtml(editing?.rating || "8.5")}" placeholder="8.8" />
          </div>
          <div class="form-field">
            <label for="m-year">Release Year</label>
            <input id="m-year" class="form-control" value="${escapeHtml(editing?.year || String(new Date().getFullYear()))}" placeholder="2026" />
          </div>
          <div class="form-field">
            <label for="m-duration">Duration / Runtime</label>
            <input id="m-duration" class="form-control" value="${escapeHtml(editing?.duration || "2h 15m")}" placeholder="2h 15m" />
          </div>
          <div class="form-field">
            <label for="m-language">Language</label>
            <input id="m-language" class="form-control" value="${escapeHtml(editing?.language || "English")}" placeholder="English, Hindi Dual Audio" />
          </div>
          <div class="form-field">
            <label for="m-director">Director</label>
            <input id="m-director" class="form-control" value="${escapeHtml(editing?.director || "")}" placeholder="Director Name" />
          </div>
          <div class="form-field full">
            <label for="m-cast">Cast</label>
            <input id="m-cast" class="form-control" value="${escapeHtml(editing?.cast || "")}" placeholder="Actor 1, Actor 2, Actor 3" />
          </div>

          <div class="form-field full">
            <label for="m-video">Google Drive Link OR Direct MP4 / WebM URL *</label>
            <input id="m-video" class="form-control" value="${escapeHtml(editing?.videoUrl || "")}" placeholder="https://drive.google.com/file/d/YOUR_FILE_ID/view?usp=sharing" />
            <small id="drive-preview-info" style="color:#c4b5fd;font-size:0.78rem;"></small>
          </div>

          <div class="form-field">
            <label for="m-poster">Thumbnail / Poster Image URL *</label>
            <input id="m-poster" class="form-control" required value="${escapeHtml(editing?.posterUrl || "")}" placeholder="https://.../poster.jpg" />
          </div>
          <div class="form-field">
            <label for="m-backdrop">Wide Backdrop Image URL</label>
            <input id="m-backdrop" class="form-control" value="${escapeHtml(editing?.backdropUrl || "")}" placeholder="https://.../backdrop.jpg" />
          </div>
          <div class="form-field">
            <label for="m-sub">Subtitle URL (.vtt optional)</label>
            <input id="m-sub" class="form-control" value="${escapeHtml(editing?.subtitleUrl || "")}" placeholder="https://.../subtitles.vtt" />
          </div>
          <div class="form-field">
            <label for="m-trailer">YouTube Trailer URL (optional)</label>
            <input id="m-trailer" class="form-control" value="${escapeHtml(editing?.trailerUrl || "")}" placeholder="https://www.youtube.com/watch?v=..." />
          </div>

          <div class="form-field full">
            <label for="m-screenshots">Screenshots URLs (one URL per line)</label>
            <textarea id="m-screenshots" class="form-control" rows="3" placeholder="https://.../shot1.jpg&#10;https://.../shot2.jpg">${escapeHtml(ssText)}</textarea>
          </div>

          <div class="form-field full">
            <label for="m-downloads">Download Links (one per line: <code>Label | Drive or Direct URL</code>)</label>
            <textarea id="m-downloads" class="form-control" rows="3" placeholder="Download 1080p HD | https://drive.google.com/file/d/.../view&#10;Download 720p | https://drive.google.com/file/d/.../view">${escapeHtml(dlText)}</textarea>
          </div>

          <div class="form-field full">
            <label for="m-episodes">Web Series Episodes (optional, one per line: <code>Episode 1: Title | Drive or Direct URL</code>)</label>
            <textarea id="m-episodes" class="form-control" rows="3" placeholder="Episode 1: Pilot | https://drive.google.com/file/d/.../view">${escapeHtml(epText)}</textarea>
          </div>

          <div class="form-field full">
            <label for="m-story">Storyline / Description</label>
            <textarea id="m-story" class="form-control" rows="3" placeholder="Write a concise plot summary...">${escapeHtml(editing?.storyline || "")}</textarea>
          </div>

          <div class="form-field full" style="flex-direction:row;align-items:center;gap:10px;">
            <input type="checkbox" id="m-published" ${editing?.published !== false ? "checked" : ""} style="width:18px;height:18px;accent-color:#8b5cf6;" />
            <label for="m-published" style="margin:0;">Publish immediately on public website</label>
          </div>

          <div class="form-field full" style="flex-direction:row;flex-wrap:wrap;gap:10px;">
            <button type="submit" class="btn btn-primary">${editing ? "Save Changes" : "Add Title"}</button>
            ${editing ? `<button type="button" id="cancel-edit-movie" class="btn btn-secondary">Cancel Edit</button>` : ""}
          </div>
        </form>
      </div>

      <div class="admin-card">
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px;">
          <h2 style="margin:0;font-family:'Outfit',sans-serif;">Catalog (${movies.length})</h2>
          <input type="search" id="admin-movie-filter" class="form-control" style="max-width:280px;" placeholder="Filter catalog..." />
        </div>
        <div class="admin-table-wrap">
          <table class="admin-table">
            <thead>
              <tr>
                <th>Poster</th>
                <th>Title</th>
                <th>Category</th>
                <th>Quality</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody id="admin-movies-tbody"></tbody>
          </table>
        </div>
      </div>
    `;

    const videoInput = document.getElementById("m-video");
    const previewInfo = document.getElementById("drive-preview-info");
    function updateDriveHint() {
      const val = videoInput.value.trim();
      const id = extractDriveId(val);
      if (id) {
        const res = resolveMediaSource(val, settings.workerProxyUrl);
        previewInfo.textContent = `✓ Google Drive ID detected (${id}) — Auto-generated Stream, Embed & Direct Download (${res.downloadUrl})`;
      } else if (val) {
        previewInfo.textContent = "Direct stream URL detected — plays natively in VLC Gesture Player.";
      } else {
        previewInfo.textContent = "Tip: Set Google Drive file sharing to 'Anyone with the link -> Viewer' before pasting.";
      }
    }
    videoInput.addEventListener("input", updateDriveHint);
    updateDriveHint();

    const cancelBtn = document.getElementById("cancel-edit-movie");
    if (cancelBtn) {
      cancelBtn.addEventListener("click", () => {
        editingMovieId = null;
        renderMoviesTab(tabBody, rootEl, ctx);
      });
    }

    document.getElementById("movie-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const title = document.getElementById("m-title").value.trim();
      if (!title) return;

      const rawDownloads = document.getElementById("m-downloads").value
        .split(/\n+/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const parts = line.split("|").map((p) => p.trim());
          return parts.length >= 2
            ? { label: parts[0], url: parts.slice(1).join("|") }
            : { label: "Download HD", url: parts[0] };
        });

      const videoUrl = document.getElementById("m-video").value.trim();
      if (rawDownloads.length === 0 && videoUrl) {
        rawDownloads.push({ label: "Download Main File", url: videoUrl });
      }

      const rawEpisodes = document.getElementById("m-episodes").value
        .split(/\n+/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line, i) => {
          const parts = line.split("|").map((p) => p.trim());
          return parts.length >= 2
            ? { title: parts[0], videoUrl: parts.slice(1).join("|") }
            : { title: `Episode ${i + 1}`, videoUrl: parts[0] };
        });

      const screenshots = document.getElementById("m-screenshots").value
        .split(/\n+/)
        .map((u) => u.trim())
        .filter(Boolean);

      const id =
        editingMovieId ||
        `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${Date.now().toString().slice(-4)}`;

      const payload = {
        id,
        title,
        category: document.getElementById("m-category").value,
        genres: document
          .getElementById("m-genres")
          .value.split(",")
          .map((g) => g.trim())
          .filter(Boolean),
        quality: document.getElementById("m-quality").value.trim() || "HD",
        badge: document.getElementById("m-badge").value,
        rating: document.getElementById("m-rating").value.trim() || "8.0",
        year: document.getElementById("m-year").value.trim() || String(new Date().getFullYear()),
        duration: document.getElementById("m-duration").value.trim() || "2h",
        language: document.getElementById("m-language").value.trim() || "English",
        director: document.getElementById("m-director").value.trim(),
        cast: document.getElementById("m-cast").value.trim(),
        videoUrl,
        posterUrl: document.getElementById("m-poster").value.trim(),
        backdropUrl: document.getElementById("m-backdrop").value.trim() || document.getElementById("m-poster").value.trim(),
        subtitleUrl: document.getElementById("m-sub").value.trim(),
        trailerUrl: document.getElementById("m-trailer").value.trim(),
        screenshots,
        downloadLinks: rawDownloads,
        episodes: rawEpisodes,
        storyline: document.getElementById("m-story").value.trim(),
        published: document.getElementById("m-published").checked,
        createdAt: editing?.createdAt || Date.now()
      };

      try {
        await ctx.saveMovie(payload);
        editingMovieId = null;
        showToast(editing ? "Movie updated!" : "Movie added!", "success");
        renderDashboard(rootEl, ctx);
      } catch (err) {
        showToast(err.message || "Failed to save movie.", "error");
      }
    });

    const tbody = document.getElementById("admin-movies-tbody");
    const filterInput = document.getElementById("admin-movie-filter");

    function renderRows() {
      const q = (filterInput.value || "").toLowerCase();
      const filtered = movies.filter(
        (m) =>
          m.title.toLowerCase().includes(q) ||
          (m.category || "").toLowerCase().includes(q)
      );
      tbody.innerHTML = filtered
        .map(
          (m) => `
          <tr>
            <td><img class="admin-thumb" src="${escapeHtml(sanitizeUrl(m.posterUrl, makeFallbackPoster(m.title)))}" alt="" /></td>
            <td><strong>${escapeHtml(m.title)}</strong><br/><span style="color:#a1a1ba;font-size:0.78rem;">${escapeHtml(m.year || "")} • ★ ${escapeHtml(m.rating || "N/A")}</span></td>
            <td>${escapeHtml(m.category)}</td>
            <td><span class="quality-tag">${escapeHtml(m.quality || "HD")}</span></td>
            <td>${m.published !== false ? `<span style="color:#34d399;font-weight:700;">Published</span>` : `<span style="color:#fbbf24;font-weight:700;">Draft</span>`}</td>
            <td>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" class="btn btn-blue btn-sm" data-edit-movie="${escapeHtml(m.id)}">Edit</button>
                <button type="button" class="btn btn-danger btn-sm" data-del-movie="${escapeHtml(m.id)}">Delete</button>
              </div>
            </td>
          </tr>
        `
        )
        .join("");

      tbody.querySelectorAll("[data-edit-movie]").forEach((b) => {
        b.addEventListener("click", () => {
          editingMovieId = b.dataset.editMovie;
          renderMoviesTab(tabBody, rootEl, ctx);
          window.scrollTo({ top: 0, behavior: "smooth" });
        });
      });

      tbody.querySelectorAll("[data-del-movie]").forEach((b) => {
        b.addEventListener("click", async () => {
          if (!confirm("Delete this title permanently?")) return;
          try {
            await ctx.deleteMovie(b.dataset.delMovie);
            showToast("Deleted title", "success");
            renderDashboard(rootEl, ctx);
          } catch (err) {
            showToast(err.message || "Failed to delete movie.", "error");
          }
        });
      });
    }

    filterInput.addEventListener("input", renderRows);
    renderRows();
  }

  function renderHeroTab(tabBody, rootEl, ctx) {
    const { heroSlides, movies } = ctx.getState();
    const editing = editingHeroId ? heroSlides.find((h) => h.id === editingHeroId) : null;

    tabBody.innerHTML = `
      <div class="admin-card">
        <h2 style="margin-top:0;font-family:'Outfit',sans-serif;">
          ${editing ? "Edit Hero Slide" : "Add Hero Banner Slide"}
        </h2>
        <form id="hero-form" class="form-grid">
          <div class="form-field">
            <label for="h-badge">Badge Label</label>
            <input id="h-badge" class="form-control" value="${escapeHtml(editing?.badge || "Trending Now")}" placeholder="Trending Now" />
          </div>
          <div class="form-field">
            <label for="h-white">Title (White Part) *</label>
            <input id="h-white" class="form-control" required value="${escapeHtml(editing?.titleWhite || "")}" placeholder="John" />
          </div>
          <div class="form-field">
            <label for="h-purple">Title (Purple Highlight Part)</label>
            <input id="h-purple" class="form-control" value="${escapeHtml(editing?.titleHighlight || "")}" placeholder="Wick" />
          </div>
          <div class="form-field">
            <label for="h-movie">Linked Movie</label>
            <select id="h-movie" class="form-control">
              <option value="">-- Select Movie --</option>
              ${movies
                .map(
                  (m) =>
                    `<option value="${escapeHtml(m.id)}" ${editing?.movieId === m.id ? "selected" : ""}>${escapeHtml(m.title)} (${escapeHtml(m.year || "")})</option>`
                )
                .join("")}
            </select>
          </div>
          <div class="form-field full">
            <label for="h-tagline">Tagline</label>
            <input id="h-tagline" class="form-control" value="${escapeHtml(editing?.tagline || "")}" placeholder="Short punchy tagline for the hero banner..." />
          </div>
          <div class="form-field">
            <label for="h-backdrop">Backdrop Image URL *</label>
            <input id="h-backdrop" class="form-control" required value="${escapeHtml(editing?.backdropUrl || "")}" placeholder="https://.../hero-banner.jpg" />
          </div>
          <div class="form-field">
            <label for="h-order">Display Order</label>
            <input id="h-order" type="number" class="form-control" value="${escapeHtml(String(editing?.order ?? heroSlides.length + 1))}" />
          </div>
          <div class="form-field full" style="flex-direction:row;align-items:center;gap:10px;">
            <input type="checkbox" id="h-active" ${editing?.active !== false ? "checked" : ""} style="width:18px;height:18px;accent-color:#8b5cf6;" />
            <label for="h-active" style="margin:0;">Active on Home Hero Carousel</label>
          </div>
          <div class="form-field full" style="flex-direction:row;gap:10px;">
            <button type="submit" class="btn btn-primary">${editing ? "Save Slide" : "Add Hero Slide"}</button>
            ${editing ? `<button type="button" id="cancel-hero-edit" class="btn btn-secondary">Cancel</button>` : ""}
          </div>
        </form>
      </div>

      <div class="admin-card">
        <h2 style="margin-top:0;font-family:'Outfit',sans-serif;">Hero Slides (${heroSlides.length})</h2>
        <div class="admin-table-wrap">
          <table class="admin-table">
            <thead>
              <tr>
                <th>Order</th>
                <th>Title</th>
                <th>Badge</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${heroSlides
                .map(
                  (h) => `
                  <tr>
                    <td>#${escapeHtml(String(h.order ?? 1))}</td>
                    <td><strong>${escapeHtml(h.titleWhite)} <span style="color:#c084fc;">${escapeHtml(h.titleHighlight || "")}</span></strong></td>
                    <td>${escapeHtml(h.badge || "")}</td>
                    <td>${h.active !== false ? `<span style="color:#34d399;">Active</span>` : `<span style="color:#fbbf24;">Hidden</span>`}</td>
                    <td>
                      <div style="display:flex;gap:6px;">
                        <button type="button" class="btn btn-blue btn-sm" data-edit-hero="${escapeHtml(h.id)}">Edit</button>
                        <button type="button" class="btn btn-danger btn-sm" data-del-hero="${escapeHtml(h.id)}">Delete</button>
                      </div>
                    </td>
                  </tr>
                `
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;

    const cancelHeroBtn = document.getElementById("cancel-hero-edit");
    if (cancelHeroBtn) {
      cancelHeroBtn.addEventListener("click", () => {
        editingHeroId = null;
        renderHeroTab(tabBody, rootEl, ctx);
      });
    }

    document.getElementById("hero-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const id = editingHeroId || `hero-${Date.now()}`;
      const slide = {
        id,
        badge: document.getElementById("h-badge").value.trim() || "Featured",
        titleWhite: document.getElementById("h-white").value.trim(),
        titleHighlight: document.getElementById("h-purple").value.trim(),
        movieId: document.getElementById("h-movie").value,
        tagline: document.getElementById("h-tagline").value.trim(),
        backdropUrl: document.getElementById("h-backdrop").value.trim(),
        order: parseInt(document.getElementById("h-order").value || "1", 10),
        active: document.getElementById("h-active").checked
      };
      try {
        await ctx.saveHeroSlide(slide);
        editingHeroId = null;
        showToast("Hero slide saved!", "success");
        renderDashboard(rootEl, ctx);
      } catch (err) {
        showToast(err.message || "Failed to save hero slide.", "error");
      }
    });

    tabBody.querySelectorAll("[data-edit-hero]").forEach((b) => {
      b.addEventListener("click", () => {
        editingHeroId = b.dataset.editHero;
        renderHeroTab(tabBody, rootEl, ctx);
      });
    });

    tabBody.querySelectorAll("[data-del-hero]").forEach((b) => {
      b.addEventListener("click", async () => {
        if (!confirm("Delete this hero slide?")) return;
        try {
          await ctx.deleteHeroSlide(b.dataset.delHero);
          showToast("Hero slide deleted", "success");
          renderDashboard(rootEl, ctx);
        } catch (err) {
          showToast(err.message || "Failed to delete slide.", "error");
        }
      });
    });
  }

  function renderSettingsTab(tabBody, rootEl, ctx) {
    const { settings } = ctx.getState();

    tabBody.innerHTML = `
      <div class="admin-card">
        <h2 style="margin-top:0;font-family:'Outfit',sans-serif;">Site &amp; Streaming Settings</h2>
        <form id="settings-form" class="form-grid">
          <div class="form-field">
            <label for="s-name">Website Name</label>
            <input id="s-name" class="form-control" value="${escapeHtml(settings.siteName || "MovieHub")}" />
          </div>
          <div class="form-field">
            <label for="s-email">Public Contact / DMCA Email</label>
            <input id="s-email" class="form-control" value="${escapeHtml(settings.contactEmail || "contact@example.com")}" />
          </div>
          <div class="form-field full">
            <label for="s-tagline">Footer Tagline</label>
            <input id="s-tagline" class="form-control" value="${escapeHtml(settings.tagline || "")}" />
          </div>
          <div class="form-field full">
            <label for="s-proxy">Optional Free Cloudflare Worker Proxy URL (for streaming huge Google Drive files directly inside VLC player)</label>
            <input id="s-proxy" class="form-control" value="${escapeHtml(settings.workerProxyUrl || "")}" placeholder="https://your-worker.your-subdomain.workers.dev" />
          </div>
          <div class="form-field full">
            <button type="submit" class="btn btn-primary" style="width:fit-content;">Save Settings</button>
          </div>
        </form>
      </div>

      <div class="admin-card">
        <h2 style="margin-top:0;font-family:'Outfit',sans-serif;">Database Tools &amp; JSON Backup</h2>
        <div style="display:flex;flex-wrap:wrap;gap:12px;">
          <button type="button" id="seed-sample-btn" class="btn btn-emerald btn-sm">Import Starter Demo Movies</button>
          <button type="button" id="export-json-btn" class="btn btn-blue btn-sm">Export Catalog JSON</button>
          <label class="btn btn-amber btn-sm" style="cursor:pointer;">
            Import Catalog JSON
            <input type="file" id="import-json-input" accept=".json" class="hidden" />
          </label>
        </div>
      </div>
    `;

    document.getElementById("settings-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        await ctx.saveSettings({
          siteName: document.getElementById("s-name").value.trim() || "MovieHub",
          contactEmail: document.getElementById("s-email").value.trim() || "contact@example.com",
          tagline: document.getElementById("s-tagline").value.trim(),
          workerProxyUrl: document.getElementById("s-proxy").value.trim()
        });
        showToast("Settings saved!", "success");
        renderDashboard(rootEl, ctx);
      } catch (err) {
        showToast(err.message || "Failed to save settings.", "error");
      }
    });

    document.getElementById("seed-sample-btn").addEventListener("click", async () => {
      if (!confirm("Import the starter sample movies and hero slides?")) return;
      try {
        await ctx.seedDefaults();
        showToast("Starter catalog imported!", "success");
        renderDashboard(rootEl, ctx);
      } catch (err) {
        showToast(err.message || "Failed to import starter catalog.", "error");
      }
    });

    document.getElementById("export-json-btn").addEventListener("click", () => {
      const data = JSON.stringify(ctx.getState(), null, 2);
      const blob = new Blob([data], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `moviehub-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
    });

    document.getElementById("import-json-input").addEventListener("change", async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        await ctx.importCatalog(parsed);
        showToast("Catalog imported successfully!", "success");
        renderDashboard(rootEl, ctx);
      } catch (err) {
        showToast("Invalid JSON backup file.", "error");
      }
    });
  }

  return { render };
})();
