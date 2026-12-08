/**
 * MovieHub — Main SPA Router, Data Store, Catalog UI, Detail Page & Legal Views
 */

(function () {
  const { escapeHtml, resolveMediaSource, sanitizeUrl, makeFallbackPoster, showToast } =
    window.MovieHubUtils;

  const STORAGE_KEYS = {
    movies: "mh_demo_movies_v1",
    heroes: "mh_demo_heroes_v1",
    settings: "mh_demo_settings_v1",
    watchlist: "mh_watchlist_v1"
  };

  let state = {
    movies: [],
    heroSlides: [],
    settings: { ...window.MovieHubDefaults.siteSettings },
    watchlist: JSON.parse(localStorage.getItem(STORAGE_KEYS.watchlist) || "[]"),
    heroIndex: 0,
    heroTimer: null,
    lightboxItems: [],
    lightboxIndex: 0
  };

  const appEl = document.getElementById("app");
  const fb = window.MovieHubFirebase;

  // ---------------------------------------------------------------------------
  // Firestore Schema Mappers (Exact match with firestore.rules)
  // ---------------------------------------------------------------------------
  function isHttpUrl(val) {
    return typeof val === "string" && /^https?:\/\/.+/i.test(val.trim());
  }

  function toMillis(ts) {
    if (!ts) return 0;
    if (typeof ts.toMillis === "function") return ts.toMillis();
    if (typeof ts.seconds === "number") return ts.seconds * 1000;
    return Number(ts) || 0;
  }

  function fromFirestoreMovie(id, d) {
    const castVal = Array.isArray(d.cast) ? d.cast.join(", ") : d.cast || "";
    const dlList = Array.isArray(d.sources)
      ? d.sources.map((s) => ({ label: s.label || "Download", url: s.url || "" }))
      : d.downloadUrl
      ? [{ label: "Download HD", url: d.downloadUrl }]
      : [];
    const epList = Array.isArray(d.episodes)
      ? d.episodes.map((ep) => ({ title: ep.title || "Episode", videoUrl: ep.url || ep.videoUrl || "" }))
      : [];
    const subUrl =
      Array.isArray(d.subtitles) && d.subtitles[0] && d.subtitles[0].url
        ? d.subtitles[0].url
        : "";

    return {
      id,
      title: d.title || "Untitled",
      category: d.category || "Hollywood",
      genres: Array.isArray(d.genres) ? d.genres : [],
      quality: d.quality || "HD",
      badge: d.badge || "NONE",
      rating: d.rating !== undefined ? String(d.rating) : "8.0",
      year: d.releaseYear ? String(d.releaseYear) : "",
      duration: d.duration || "",
      language: d.language || "English",
      director: d.director || "",
      cast: castVal,
      storyline: d.description || "",
      posterUrl: d.posterUrl || "",
      backdropUrl: d.backdropUrl || "",
      screenshots: Array.isArray(d.screenshots) ? d.screenshots : [],
      videoUrl: d.streamUrl || "",
      subtitleUrl: subUrl,
      trailerUrl: d.trailerUrl || "",
      downloadLinks: dlList,
      episodes: epList,
      published: d.published !== false,
      createdAt: toMillis(d.createdAt),
      _rawCreatedAt: d.createdAt || null,
      _rawCreatedBy: d.createdBy || null
    };
  }

  function toFirestoreMovie(movie, existingRaw) {
    const Timestamp = firebase.firestore.Timestamp;
    const uid = fb.auth && fb.auth.currentUser ? fb.auth.currentUser.uid : null;
    const nowTs = Timestamp.now();

    const parsedYear = parseInt(movie.year, 10);
    const parsedRating = parseFloat(movie.rating);
    const castArr = String(movie.cast || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 20);
    const genresArr = (Array.isArray(movie.genres) ? movie.genres : [])
      .map((g) => String(g).trim())
      .filter(Boolean)
      .slice(0, 10);
    const screenshotsArr = (Array.isArray(movie.screenshots) ? movie.screenshots : [])
      .filter((u) => isHttpUrl(u))
      .slice(0, 10);
    const sourcesArr = (Array.isArray(movie.downloadLinks) ? movie.downloadLinks : [])
      .filter((d) => d && d.label && isHttpUrl(d.url))
      .slice(0, 8)
      .map((d) => ({
        label: String(d.label).slice(0, 50),
        url: String(d.url).trim().slice(0, 2048)
      }));
    const episodesArr = (Array.isArray(movie.episodes) ? movie.episodes : [])
      .filter((ep) => ep && ep.title && isHttpUrl(ep.videoUrl || ep.url))
      .slice(0, 25)
      .map((ep) => ({
        title: String(ep.title).slice(0, 120),
        url: String(ep.videoUrl || ep.url).trim().slice(0, 2048)
      }));

    const doc = {
      title: String(movie.title || "Untitled").slice(0, 200),
      published: movie.published !== false,
      createdAt: existingRaw && existingRaw._rawCreatedAt ? existingRaw._rawCreatedAt : nowTs,
      updatedAt: nowTs,
      category: String(movie.category || "Hollywood").slice(0, 60),
      description: String(movie.storyline || "").slice(0, 5000),
      duration: String(movie.duration || "").slice(0, 40),
      quality: String(movie.quality || "HD").slice(0, 30),
      badge: String(movie.badge || "NONE").slice(0, 30),
      language: String(movie.language || "English").slice(0, 50),
      director: String(movie.director || "").slice(0, 150),
      genres: genresArr,
      cast: castArr,
      posterUrl: isHttpUrl(movie.posterUrl) ? movie.posterUrl.trim().slice(0, 2048) : "",
      backdropUrl: isHttpUrl(movie.backdropUrl) ? movie.backdropUrl.trim().slice(0, 2048) : "",
      trailerUrl: isHttpUrl(movie.trailerUrl) ? movie.trailerUrl.trim().slice(0, 2048) : "",
      streamUrl: isHttpUrl(movie.videoUrl) ? movie.videoUrl.trim().slice(0, 2048) : "",
      downloadUrl: sourcesArr[0] ? sourcesArr[0].url : "",
      sources: sourcesArr,
      screenshots: screenshotsArr,
      episodes: episodesArr,
      subtitles: isHttpUrl(movie.subtitleUrl)
        ? [{ lang: "en", label: "English", url: movie.subtitleUrl.trim().slice(0, 2048) }]
        : []
    };

    if (!Number.isNaN(parsedYear) && parsedYear >= 1888 && parsedYear <= 2100) {
      doc.releaseYear = parsedYear;
    }
    if (!Number.isNaN(parsedRating) && parsedRating >= 0 && parsedRating <= 10) {
      doc.rating = parsedRating;
    }
    if (existingRaw && existingRaw._rawCreatedBy) {
      doc.createdBy = existingRaw._rawCreatedBy;
    } else if (uid) {
      doc.createdBy = uid;
    }
    if (uid) {
      doc.updatedBy = uid;
    }
    return doc;
  }

  function fromFirestoreHero(id, d) {
    return {
      id,
      badge: d.badge || "Featured",
      titleWhite: d.title || "",
      titleHighlight: d.titleHighlight || "",
      tagline: d.subtitle || d.description || "",
      backdropUrl: d.imageUrl || "",
      movieId: d.movieId || "",
      order: typeof d.order === "number" ? d.order : 1,
      active: d.active !== false,
      _rawCreatedAt: d.createdAt || null,
      _rawCreatedBy: d.createdBy || null
    };
  }

  function toFirestoreHero(slide, existingRaw) {
    const Timestamp = firebase.firestore.Timestamp;
    const uid = fb.auth && fb.auth.currentUser ? fb.auth.currentUser.uid : null;
    const nowTs = Timestamp.now();
    const orderNum = parseInt(slide.order, 10);

    const doc = {
      title: String(slide.titleWhite || "Featured").slice(0, 200),
      titleHighlight: String(slide.titleHighlight || "").slice(0, 100),
      subtitle: String(slide.tagline || "").slice(0, 300),
      imageUrl: isHttpUrl(slide.backdropUrl) ? slide.backdropUrl.trim().slice(0, 2048) : "",
      movieId: String(slide.movieId || "").slice(0, 128),
      badge: String(slide.badge || "Featured").slice(0, 40),
      order: !Number.isNaN(orderNum) ? Math.max(0, Math.min(1000, orderNum)) : 1,
      active: slide.active !== false,
      createdAt: existingRaw && existingRaw._rawCreatedAt ? existingRaw._rawCreatedAt : nowTs,
      updatedAt: nowTs
    };
    if (existingRaw && existingRaw._rawCreatedBy) {
      doc.createdBy = existingRaw._rawCreatedBy;
    } else if (uid) {
      doc.createdBy = uid;
    }
    if (uid) {
      doc.updatedBy = uid;
    }
    return doc;
  }

  // ---------------------------------------------------------------------------
  // Data Layer (Firebase Firestore when configured, else LocalStorage Demo)
  // ---------------------------------------------------------------------------
  async function loadAllData(includeDrafts = false) {
    if (fb.isConfigured) {
      try {
        const settingsDoc = await fb.db.collection("settings").doc("public").get();
        if (settingsDoc.exists) {
          state.settings = { ...state.settings, ...settingsDoc.data() };
        }

        const moviesQuery = includeDrafts
          ? fb.db.collection("movies")
          : fb.db.collection("movies").where("published", "==", true);
        const movieSnap = await moviesQuery.get();
        state.movies = movieSnap.docs
          .map((d) => fromFirestoreMovie(d.id, d.data()))
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

        const heroQuery = includeDrafts
          ? fb.db.collection("heroSlides")
          : fb.db.collection("heroSlides").where("active", "==", true);
        const heroSnap = await heroQuery.get();
        state.heroSlides = heroSnap.docs
          .map((d) => fromFirestoreHero(d.id, d.data()))
          .sort((a, b) => (a.order || 1) - (b.order || 1));

        // If database is brand new & empty, display starter samples visually until admin adds items
        if (state.movies.length === 0 && !includeDrafts) {
          state.movies = [...window.MovieHubDefaults.movies];
          state.heroSlides = [...window.MovieHubDefaults.heroSlides];
        }
      } catch (err) {
        console.error("Firestore read error:", err);
        loadDemoData();
      }
    } else {
      loadDemoData();
    }
    applySiteBranding();
  }

  function loadDemoData() {
    const savedMovies = localStorage.getItem(STORAGE_KEYS.movies);
    const savedHeroes = localStorage.getItem(STORAGE_KEYS.heroes);
    const savedSettings = localStorage.getItem(STORAGE_KEYS.settings);

    state.movies = savedMovies ? JSON.parse(savedMovies) : [...window.MovieHubDefaults.movies];
    state.heroSlides = savedHeroes ? JSON.parse(savedHeroes) : [...window.MovieHubDefaults.heroSlides];
    state.settings = savedSettings
      ? { ...window.MovieHubDefaults.siteSettings, ...JSON.parse(savedSettings) }
      : { ...window.MovieHubDefaults.siteSettings };
  }

  async function saveMovie(movie) {
    if (fb.isConfigured) {
      const existing = state.movies.find((m) => m.id === movie.id) || null;
      const docData = toFirestoreMovie(movie, existing);
      await fb.db.collection("movies").doc(movie.id).set(docData);
      await loadAllData(true);
    } else {
      const idx = state.movies.findIndex((m) => m.id === movie.id);
      if (idx >= 0) state.movies[idx] = movie;
      else state.movies.unshift(movie);
      localStorage.setItem(STORAGE_KEYS.movies, JSON.stringify(state.movies));
    }
  }

  async function deleteMovie(id) {
    if (fb.isConfigured) {
      await fb.db.collection("movies").doc(id).delete();
      await loadAllData(true);
    } else {
      state.movies = state.movies.filter((m) => m.id !== id);
      localStorage.setItem(STORAGE_KEYS.movies, JSON.stringify(state.movies));
    }
  }

  async function saveHeroSlide(slide) {
    if (fb.isConfigured) {
      const existing = state.heroSlides.find((h) => h.id === slide.id) || null;
      const docData = toFirestoreHero(slide, existing);
      await fb.db.collection("heroSlides").doc(slide.id).set(docData);
      await loadAllData(true);
    } else {
      const idx = state.heroSlides.findIndex((h) => h.id === slide.id);
      if (idx >= 0) state.heroSlides[idx] = slide;
      else state.heroSlides.push(slide);
      state.heroSlides.sort((a, b) => (a.order || 1) - (b.order || 1));
      localStorage.setItem(STORAGE_KEYS.heroes, JSON.stringify(state.heroSlides));
    }
  }

  async function deleteHeroSlide(id) {
    if (fb.isConfigured) {
      await fb.db.collection("heroSlides").doc(id).delete();
      await loadAllData(true);
    } else {
      state.heroSlides = state.heroSlides.filter((h) => h.id !== id);
      localStorage.setItem(STORAGE_KEYS.heroes, JSON.stringify(state.heroSlides));
    }
  }

  async function saveSettings(newSettings) {
    state.settings = { ...state.settings, ...newSettings };
    if (fb.isConfigured) {
      const Timestamp = firebase.firestore.Timestamp;
      const uid = fb.auth && fb.auth.currentUser ? fb.auth.currentUser.uid : null;
      const payload = {
        siteName: String(state.settings.siteName || "MovieHub").slice(0, 100),
        tagline: String(state.settings.tagline || "").slice(0, 300),
        contactEmail: String(state.settings.contactEmail || "").trim().slice(0, 254),
        workerProxyUrl: isHttpUrl(state.settings.workerProxyUrl)
          ? state.settings.workerProxyUrl.trim().slice(0, 2048)
          : "",
        updatedAt: Timestamp.now()
      };
      if (uid) payload.updatedBy = uid;
      await fb.db.collection("settings").doc("public").set(payload);
    } else {
      localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(state.settings));
    }
    applySiteBranding();
  }

  async function seedDefaults() {
    for (const m of window.MovieHubDefaults.movies) {
      await saveMovie(m);
    }
    for (const h of window.MovieHubDefaults.heroSlides) {
      await saveHeroSlide(h);
    }
  }

  async function importCatalog(parsed) {
    if (Array.isArray(parsed.movies)) {
      for (const m of parsed.movies) await saveMovie(m);
    }
    if (Array.isArray(parsed.heroSlides)) {
      for (const h of parsed.heroSlides) await saveHeroSlide(h);
    }
    if (parsed.settings) {
      await saveSettings(parsed.settings);
    }
  }

  function applySiteBranding() {
    const name = state.settings.siteName || "MovieHub";
    const brandName = document.getElementById("brand-name");
    const footerBrand = document.getElementById("footer-brand-name");
    const footerCopy = document.getElementById("footer-copy-name");
    const footerTagline = document.getElementById("footer-tagline");
    const footerYear = document.getElementById("footer-year");
    if (brandName) brandName.textContent = name;
    if (footerBrand) footerBrand.textContent = name;
    if (footerCopy) footerCopy.textContent = name;
    if (footerTagline && state.settings.tagline) footerTagline.textContent = state.settings.tagline;
    if (footerYear) footerYear.textContent = String(new Date().getFullYear());
    updateWatchlistBadge();
  }

  function updateWatchlistBadge() {
    const badge = document.getElementById("watchlist-count");
    if (badge) badge.textContent = String(state.watchlist.length);
  }

  function toggleWatchlist(movieId) {
    const idx = state.watchlist.indexOf(movieId);
    if (idx >= 0) {
      state.watchlist.splice(idx, 1);
      showToast("Removed from Watchlist");
    } else {
      state.watchlist.push(movieId);
      showToast("Added to Watchlist", "success");
    }
    localStorage.setItem(STORAGE_KEYS.watchlist, JSON.stringify(state.watchlist));
    updateWatchlistBadge();
  }

  // ---------------------------------------------------------------------------
  // Dynamic SEO & Schema Updater
  // ---------------------------------------------------------------------------
  function updateSeoMeta({ title, description, image, movieSchema }) {
    const siteName = state.settings.siteName || "MovieHub";
    document.title = title ? `${title} | ${siteName}` : `${siteName} — Watch & Download HD Movies`;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc && description) metaDesc.setAttribute("content", description);
    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.setAttribute("content", document.title);
    const ogDesc = document.querySelector('meta[property="og:description"]');
    if (ogDesc && description) ogDesc.setAttribute("content", description);
    if (image) {
      document.getElementById("og-image")?.setAttribute("content", image);
      document.getElementById("twitter-image")?.setAttribute("content", image);
    }
    const schemaEl = document.getElementById("schema-movie");
    if (schemaEl) {
      schemaEl.textContent = movieSchema ? JSON.stringify(movieSchema) : "";
    }
  }

  // ---------------------------------------------------------------------------
  // Reusable Card & Grid Renderers
  // ---------------------------------------------------------------------------
  function renderMovieCard(movie) {
    const poster = sanitizeUrl(movie.posterUrl, makeFallbackPoster(movie.title));
    const badge = movie.badge && movie.badge !== "NONE" ? movie.badge : "";
    const badgeClass =
      badge === "NEW"
        ? "badge-new"
        : badge === "TRENDING"
        ? "badge-trending"
        : badge === "4K"
        ? "badge-4k"
        : "badge-popular";
    const saved = state.watchlist.includes(movie.id);
    const genres = (movie.genres || []).slice(0, 2).join(" • ") || movie.category;

    return `
      <article class="movie-card" data-movie-id="${escapeHtml(movie.id)}" tabindex="0" aria-label="${escapeHtml(movie.title)}">
        <div class="poster-box">
          ${badge ? `<span class="card-badge ${badgeClass}">${escapeHtml(badge)}</span>` : ""}
          <button
            type="button"
            class="card-watchlist-btn ${saved ? "saved" : ""}"
            data-toggle-watchlist="${escapeHtml(movie.id)}"
            title="${saved ? "Remove from Watchlist" : "Save to Watchlist"}"
            aria-label="Toggle Watchlist"
          >
            ${saved ? "&#10003;" : "+"}
          </button>
          <img
            src="${escapeHtml(poster)}"
            alt="${escapeHtml(movie.title)} Poster"
            loading="lazy"
            onerror="this.onerror=null;this.src='${makeFallbackPoster(movie.title)}';"
          />
        </div>
        <div class="card-body">
          <h3 class="card-title">${escapeHtml(movie.title)}</h3>
          <div class="card-meta-row">
            <span class="quality-tag">${escapeHtml(movie.quality || "HD")}</span>
            <span class="genre-text">${escapeHtml(genres)}</span>
          </div>
          <div class="card-footer-row">
            <div class="rating-year">
              <span class="star-rating">&#9733; ${escapeHtml(movie.rating || "8.0")}</span>
              <span>&#128197; ${escapeHtml(movie.year || "2026")}</span>
            </div>
            <span class="card-play-circle" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="currentColor" width="12" height="12"><path d="M8 5v14l11-7z"/></svg>
            </span>
          </div>
        </div>
      </article>
    `;
  }

  function bindCardInteractions(container) {
    container.querySelectorAll("[data-toggle-watchlist]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const id = btn.dataset.toggleWatchlist;
        toggleWatchlist(id);
        const isSaved = state.watchlist.includes(id);
        btn.classList.toggle("saved", isSaved);
        btn.innerHTML = isSaved ? "&#10003;" : "+";
      });
    });

    container.querySelectorAll(".movie-card").forEach((card) => {
      card.addEventListener("click", () => {
        window.location.hash = `#movie/${encodeURIComponent(card.dataset.movieId)}`;
      });
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          window.location.hash = `#movie/${encodeURIComponent(card.dataset.movieId)}`;
        }
      });
    });
  }

  // ---------------------------------------------------------------------------
  // Home View (Hero Carousel + Latest + Category Rows)
  // ---------------------------------------------------------------------------
  function renderHome() {
    clearInterval(state.heroTimer);
    window.MovieHubPlayer.destroyActive();

    updateSeoMeta({
      title: "",
      description:
        "Watch and download the latest Hollywood movies, Bollywood blockbusters, and Web Series in HD & 4K on MovieHub.",
      movieSchema: null
    });

    const publishedMovies = state.movies.filter((m) => m.published !== false);
    const activeSlides = state.heroSlides.filter((h) => h.active !== false);

    const heroHtml =
      activeSlides.length > 0
        ? `
      <section class="hero-section">
        <div class="hero-carousel" id="hero-carousel">
          ${activeSlides
            .map((slide, idx) => {
              const targetHash = slide.movieId ? `#movie/${encodeURIComponent(slide.movieId)}` : "#all";
              const bg = sanitizeUrl(slide.backdropUrl, makeFallbackPoster(slide.titleWhite));
              return `
                <div class="hero-slide ${idx === 0 ? "active" : ""}" data-slide="${idx}">
                  <img class="hero-backdrop" src="${escapeHtml(bg)}" alt="${escapeHtml(slide.titleWhite)}" />
                  <div class="hero-scrim"></div>
                  <div class="hero-content">
                    <span class="hero-badge">&#9733; ${escapeHtml(slide.badge || "Trending Now")}</span>
                    <h1 class="hero-title">
                      ${escapeHtml(slide.titleWhite)}
                      <span class="highlight">${escapeHtml(slide.titleHighlight || "")}</span>
                    </h1>
                    <p class="hero-tagline">${escapeHtml(slide.tagline || "")}</p>
                    <div class="hero-actions">
                      <a href="${targetHash}" class="btn btn-primary">&#9654; Watch Now</a>
                      <a href="${targetHash}" class="btn btn-secondary">&#9432; More Info</a>
                    </div>
                  </div>
                </div>
              `;
            })
            .join("")}
          ${
            activeSlides.length > 1
              ? `
            <button type="button" class="hero-arrow prev" id="hero-prev" aria-label="Previous Slide">&#10094;</button>
            <button type="button" class="hero-arrow next" id="hero-next" aria-label="Next Slide">&#10095;</button>
            <div class="hero-dots" id="hero-dots">
              ${activeSlides
                .map((_, i) => `<button type="button" class="hero-dot ${i === 0 ? "active" : ""}" data-dot="${i}" aria-label="Slide ${i + 1}"></button>`)
                .join("")}
            </div>
          `
              : ""
          }
        </div>
      </section>
    `
        : "";

    const sections = [
      { title: "Latest Releases", list: publishedMovies.slice(0, 12), link: "#all" },
      {
        title: "Hollywood Movies",
        list: publishedMovies.filter((m) => m.category === "Hollywood").slice(0, 6),
        link: "#category/Hollywood"
      },
      {
        title: "Bollywood Movies",
        list: publishedMovies.filter((m) => m.category === "Bollywood").slice(0, 6),
        link: "#category/Bollywood"
      },
      {
        title: "Web Series",
        list: publishedMovies.filter((m) => m.category === "Web Series").slice(0, 6),
        link: "#category/Web%20Series"
      }
    ].filter((sec) => sec.list.length > 0);

    appEl.innerHTML = `
      <div class="container">
        ${heroHtml}
        ${sections
          .map(
            (sec) => `
          <section class="section-block">
            <div class="section-header">
              <div class="section-title-wrap">
                <span class="section-bar"></span>
                <h2 class="section-title">${escapeHtml(sec.title)}</h2>
              </div>
              <a href="${sec.link}" class="view-all-btn">View All &rarr;</a>
            </div>
            <div class="movie-grid">
              ${sec.list.map(renderMovieCard).join("")}
            </div>
          </section>
        `
          )
          .join("")}
      </div>
    `;

    bindCardInteractions(appEl);
    initHeroCarousel(activeSlides.length);
  }

  function initHeroCarousel(total) {
    if (total <= 1) return;
    state.heroIndex = 0;

    const showSlide = (idx) => {
      state.heroIndex = (idx + total) % total;
      appEl.querySelectorAll(".hero-slide").forEach((s, i) => s.classList.toggle("active", i === state.heroIndex));
      appEl.querySelectorAll(".hero-dot").forEach((d, i) => d.classList.toggle("active", i === state.heroIndex));
    };

    document.getElementById("hero-prev")?.addEventListener("click", () => showSlide(state.heroIndex - 1));
    document.getElementById("hero-next")?.addEventListener("click", () => showSlide(state.heroIndex + 1));
    appEl.querySelectorAll("[data-dot]").forEach((dot) => {
      dot.addEventListener("click", () => showSlide(parseInt(dot.dataset.dot, 10)));
    });

    const carousel = document.getElementById("hero-carousel");
    const startTimer = () => {
      clearInterval(state.heroTimer);
      state.heroTimer = setInterval(() => showSlide(state.heroIndex + 1), 6000);
    };
    carousel?.addEventListener("mouseenter", () => clearInterval(state.heroTimer));
    carousel?.addEventListener("mouseleave", startTimer);
    startTimer();
  }

  // ---------------------------------------------------------------------------
  // Catalog / Category / Search / Watchlist View
  // ---------------------------------------------------------------------------
  function renderCatalog({ heading, baseList, emptyMsg }) {
    clearInterval(state.heroTimer);
    window.MovieHubPlayer.destroyActive();

    updateSeoMeta({
      title: heading,
      description: `Browse ${heading} in HD & 4K on ${state.settings.siteName}.`,
      movieSchema: null
    });

    const genres = Array.from(new Set(baseList.flatMap((m) => m.genres || []))).sort();
    const years = Array.from(new Set(baseList.map((m) => m.year).filter(Boolean))).sort().reverse();

    appEl.innerHTML = `
      <div class="container">
        <div class="section-header">
          <div class="section-title-wrap">
            <span class="section-bar"></span>
            <h1 class="section-title">${escapeHtml(heading)}</h1>
          </div>
          <a href="#home" class="view-all-btn">&larr; Back Home</a>
        </div>

        <div class="filter-strip">
          <select id="filter-genre" class="filter-select" aria-label="Filter by Genre">
            <option value="">All Genres</option>
            ${genres.map((g) => `<option value="${escapeHtml(g)}">${escapeHtml(g)}</option>`).join("")}
          </select>
          <select id="filter-year" class="filter-select" aria-label="Filter by Year">
            <option value="">All Years</option>
            ${years.map((y) => `<option value="${escapeHtml(y)}">${escapeHtml(y)}</option>`).join("")}
          </select>
          <select id="filter-sort" class="filter-select" aria-label="Sort Movies">
            <option value="newest">Sort: Latest Added</option>
            <option value="rating">Sort: Top Rated</option>
            <option value="year">Sort: Release Year</option>
          </select>
        </div>

        <div id="catalog-grid-target"></div>
      </div>
    `;

    const gridTarget = document.getElementById("catalog-grid-target");
    const genreSel = document.getElementById("filter-genre");
    const yearSel = document.getElementById("filter-year");
    const sortSel = document.getElementById("filter-sort");

    function updateGrid() {
      const g = genreSel.value;
      const y = yearSel.value;
      const sort = sortSel.value;

      let list = baseList.filter((m) => {
        if (g && !(m.genres || []).includes(g)) return false;
        if (y && String(m.year) !== y) return false;
        return true;
      });

      if (sort === "rating") {
        list.sort((a, b) => parseFloat(b.rating || 0) - parseFloat(a.rating || 0));
      } else if (sort === "year") {
        list.sort((a, b) => parseInt(b.year || 0, 10) - parseInt(a.year || 0, 10));
      } else {
        list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      }

      if (list.length === 0) {
        gridTarget.innerHTML = `<div class="admin-card" style="text-align:center;"><p style="color:#a1a1ba;margin:0;">${escapeHtml(emptyMsg || "No movies found matching your filters.")}</p></div>`;
      } else {
        gridTarget.innerHTML = `<div class="movie-grid">${list.map(renderMovieCard).join("")}</div>`;
        bindCardInteractions(gridTarget);
      }
    }

    genreSel.addEventListener("change", updateGrid);
    yearSel.addEventListener("change", updateGrid);
    sortSel.addEventListener("change", updateGrid);
    updateGrid();
  }

  // ---------------------------------------------------------------------------
  // Movie Detail Page (Info + Screenshots + Watch/Download + VLC Player)
  // ---------------------------------------------------------------------------
  function renderMovieDetail(movieId) {
    clearInterval(state.heroTimer);
    window.MovieHubPlayer.destroyActive();

    const movie = state.movies.find((m) => m.id === movieId);
    if (!movie) {
      appEl.innerHTML = `
        <div class="container">
          <div class="admin-card" style="text-align:center;">
            <h2>Title Not Found</h2>
            <p style="color:#a1a1ba;">This movie may have been removed or unpublished.</p>
            <a href="#home" class="btn btn-primary">Return Home</a>
          </div>
        </div>
      `;
      return;
    }

    const poster = sanitizeUrl(movie.posterUrl, makeFallbackPoster(movie.title));
    const backdrop = sanitizeUrl(movie.backdropUrl || movie.posterUrl, poster);
    const screenshots = Array.isArray(movie.screenshots) && movie.screenshots.length > 0
      ? movie.screenshots
      : [backdrop];
    const episodes = Array.isArray(movie.episodes) ? movie.episodes : [];
    const saved = state.watchlist.includes(movie.id);

    updateSeoMeta({
      title: `${movie.title} (${movie.year || ""})`,
      description: movie.storyline || `Watch and download ${movie.title} in ${movie.quality || "HD"} on MovieHub.`,
      image: backdrop,
      movieSchema: {
        "@context": "https://schema.org",
        "@type": movie.category === "Web Series" ? "TVSeries" : "Movie",
        name: movie.title,
        description: movie.storyline || "",
        image: poster,
        datePublished: movie.year || "",
        genre: movie.genres || []
      }
    });

    const downloadLinks = (Array.isArray(movie.downloadLinks) && movie.downloadLinks.length > 0
      ? movie.downloadLinks
      : movie.videoUrl
      ? [{ label: `Download ${movie.quality || "HD"}`, url: movie.videoUrl }]
      : []
    ).map((dl) => {
      const resolved = resolveMediaSource(dl.url, state.settings.workerProxyUrl);
      return {
        label: dl.label || "Download",
        url: resolved.downloadUrl || dl.url
      };
    });

    const related = state.movies
      .filter((m) => m.id !== movie.id && m.published !== false && m.category === movie.category)
      .slice(0, 6);

    appEl.innerHTML = `
      <div class="container">
        <div style="margin-bottom:14px;">
          <a href="#home" class="btn btn-secondary btn-sm">&larr; Back to Browse</a>
        </div>

        <section class="detail-hero">
          <img class="detail-backdrop" src="${escapeHtml(backdrop)}" alt="" />
          <div class="detail-scrim"></div>
          <div class="detail-inner">
            <div class="detail-poster">
              <img src="${escapeHtml(poster)}" alt="${escapeHtml(movie.title)} Poster" onerror="this.onerror=null;this.src='${makeFallbackPoster(movie.title)}';" />
            </div>
            <div>
              <div class="detail-badges">
                <span class="info-chip">${escapeHtml(movie.category)}</span>
                <span class="info-chip">${escapeHtml(movie.quality || "HD")}</span>
                <span class="info-chip gold">&#9733; ${escapeHtml(movie.rating || "8.0")}</span>
                <span class="info-chip">${escapeHtml(movie.year || "2026")}</span>
                <span class="info-chip">${escapeHtml(movie.duration || "2h")}</span>
              </div>
              <h1 class="detail-title">${escapeHtml(movie.title)}</h1>
              <p class="detail-story">${escapeHtml(movie.storyline || "No description provided.")}</p>

              <div class="detail-specs">
                <div><span class="spec-label">Genres</span><span class="spec-value">${escapeHtml((movie.genres || []).join(", ") || "General")}</span></div>
                <div><span class="spec-label">Language</span><span class="spec-value">${escapeHtml(movie.language || "English")}</span></div>
                <div><span class="spec-label">Director</span><span class="spec-value">${escapeHtml(movie.director || "N/A")}</span></div>
                <div><span class="spec-label">Cast</span><span class="spec-value">${escapeHtml(movie.cast || "N/A")}</span></div>
              </div>

              <div class="action-buttons-row">
                <button type="button" id="top-watch-btn" class="btn btn-primary">&#9654; Watch Now</button>
                <a href="#action-hub" class="btn btn-emerald">&#11015; Download</a>
                <button type="button" id="detail-watchlist-btn" class="btn btn-secondary">${saved ? "&#10003; In Watchlist" : "+ Add to Watchlist"}</button>
                <button type="button" id="detail-share-btn" class="btn btn-blue">Share Link</button>
              </div>
            </div>
          </div>
        </section>

        <!-- Screenshots Section -->
        <section class="screenshots-panel" aria-label="Movie Screenshots">
          <div class="section-header" style="margin-bottom:16px;">
            <div class="section-title-wrap">
              <span class="section-bar"></span>
              <h2 class="section-title">Screenshots</h2>
            </div>
            <span style="color:#a1a1ba;font-size:0.84rem;">Click any screenshot to zoom</span>
          </div>
          <div class="screenshots-grid">
            ${screenshots
              .map(
                (src, i) => `
              <div class="screenshot-item" data-ss-idx="${i}">
                <img src="${escapeHtml(sanitizeUrl(src, backdrop))}" alt="${escapeHtml(movie.title)} Screenshot ${i + 1}" loading="lazy" />
              </div>
            `
              )
              .join("")}
          </div>
        </section>

        <!-- Watch & Download Options Directly Below Screenshots -->
        <section class="action-hub" id="action-hub">
          <div class="action-hub-header">
            <div>
              <h2 style="margin:0;font-family:'Outfit',sans-serif;font-size:1.35rem;">Stream &amp; Download</h2>
              <p style="margin:4px 0 0;color:#cbd5e1;font-size:0.88rem;">Watch directly inside MovieHub with VLC gesture controls or download for offline viewing.</p>
            </div>
            <div class="action-buttons-row">
              <button type="button" id="hub-watch-btn" class="btn btn-primary">&#9654; Watch Inside Website</button>
              ${
                movie.trailerUrl
                  ? `<a href="${escapeHtml(sanitizeUrl(movie.trailerUrl, "#"))}" target="_blank" rel="noopener noreferrer" class="btn btn-amber">Watch Trailer</a>`
                  : ""
              }
            </div>
          </div>

          ${
            episodes.length > 0
              ? `
            <div class="episode-bar" id="episode-bar">
              ${episodes
                .map(
                  (ep, idx) =>
                    `<button type="button" class="ep-btn ${idx === 0 ? "active" : ""}" data-ep-idx="${idx}">${escapeHtml(ep.title)}</button>`
                )
                .join("")}
            </div>
          `
              : ""
          }

          ${
            downloadLinks.length > 0
              ? `
            <div class="download-links-grid">
              ${downloadLinks
                .map(
                  (dl) =>
                    `<a href="${escapeHtml(dl.url)}" target="_blank" rel="noopener noreferrer" class="btn btn-emerald btn-sm">&#11015; ${escapeHtml(dl.label)}</a>`
                )
                .join("")}
            </div>
          `
              : `<p style="margin:10px 0 0;color:#a1a1ba;font-size:0.86rem;">No download mirror attached yet.</p>`
          }
        </section>

        <!-- Built-in VLC Video Player Mount -->
        <section id="player-mount"></section>

        ${
          related.length > 0
            ? `
          <section class="section-block">
            <div class="section-header">
              <div class="section-title-wrap">
                <span class="section-bar"></span>
                <h2 class="section-title">More in ${escapeHtml(movie.category)}</h2>
              </div>
            </div>
            <div class="movie-grid">${related.map(renderMovieCard).join("")}</div>
          </section>
        `
            : ""
        }
      </div>
    `;

    bindCardInteractions(appEl);

    const playerMount = document.getElementById("player-mount");
    let currentEpIdx = 0;

    function launchPlayer(epIdx = 0, shouldScroll = false) {
      currentEpIdx = epIdx;
      const sourceUrl = episodes[epIdx]?.videoUrl || movie.videoUrl;
      const epTitle = episodes[epIdx] ? `${movie.title} — ${episodes[epIdx].title}` : movie.title;

      window.MovieHubPlayer.mount(playerMount, {
        movieId: movie.id,
        episodeIndex: epIdx,
        title: epTitle,
        rawVideoUrl: sourceUrl,
        subtitleUrl: movie.subtitleUrl || "",
        posterUrl: backdrop,
        workerProxyUrl: state.settings.workerProxyUrl || ""
      });

      if (shouldScroll) {
        playerMount.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }

    // Mount player immediately so user can see & play directly on the movie page
    if (movie.videoUrl || episodes.length > 0) {
      launchPlayer(0, false);
    }

    document.getElementById("top-watch-btn")?.addEventListener("click", () => launchPlayer(currentEpIdx, true));
    document.getElementById("hub-watch-btn")?.addEventListener("click", () => launchPlayer(currentEpIdx, true));

    appEl.querySelectorAll("[data-ep-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        appEl.querySelectorAll("[data-ep-idx]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        launchPlayer(parseInt(btn.dataset.epIdx, 10), true);
      });
    });

    document.getElementById("detail-watchlist-btn")?.addEventListener("click", (e) => {
      toggleWatchlist(movie.id);
      const isNowSaved = state.watchlist.includes(movie.id);
      e.target.innerHTML = isNowSaved ? "&#10003; In Watchlist" : "+ Add to Watchlist";
    });

    document.getElementById("detail-share-btn")?.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(window.location.href);
        showToast("Movie link copied to clipboard!", "success");
      } catch {
        showToast("Copy URL from your browser bar.");
      }
    });

    // Screenshot Lightbox binding
    state.lightboxItems = screenshots.map((s) => sanitizeUrl(s, backdrop));
    appEl.querySelectorAll("[data-ss-idx]").forEach((el) => {
      el.addEventListener("click", () => openLightbox(parseInt(el.dataset.ssIdx, 10), movie.title));
    });
  }

  // ---------------------------------------------------------------------------
  // Screenshot Lightbox
  // ---------------------------------------------------------------------------
  const lightbox = document.getElementById("lightbox");
  const lightboxImg = document.getElementById("lightbox-img");
  const lightboxCaption = document.getElementById("lightbox-caption");

  function openLightbox(index, captionPrefix) {
    if (!state.lightboxItems.length) return;
    state.lightboxIndex = (index + state.lightboxItems.length) % state.lightboxItems.length;
    lightboxImg.src = state.lightboxItems[state.lightboxIndex];
    lightboxCaption.textContent = `${captionPrefix || "Screenshot"} (${state.lightboxIndex + 1} / ${state.lightboxItems.length})`;
    lightbox.classList.remove("hidden");
  }

  document.getElementById("lightbox-close")?.addEventListener("click", () => lightbox.classList.add("hidden"));
  document.getElementById("lightbox-prev")?.addEventListener("click", () => openLightbox(state.lightboxIndex - 1));
  document.getElementById("lightbox-next")?.addEventListener("click", () => openLightbox(state.lightboxIndex + 1));
  lightbox?.addEventListener("click", (e) => {
    if (e.target === lightbox) lightbox.classList.add("hidden");
  });

  // ---------------------------------------------------------------------------
  // Legal & Static Information Pages (All English)
  // ---------------------------------------------------------------------------
  function renderLegalPage(page) {
    clearInterval(state.heroTimer);
    window.MovieHubPlayer.destroyActive();
    const siteName = escapeHtml(state.settings.siteName || "MovieHub");
    const email = escapeHtml(state.settings.contactEmail || "contact@example.com");

    const pages = {
      privacy: {
        title: "Privacy Policy",
        body: `
          <p><strong>Effective Date:</strong> December 2026</p>
          <p>${siteName} respects your privacy. You can browse, search, watch, and download titles without creating an account or logging in.</p>
          <h2>1. Information We Collect</h2>
          <ul>
            <li><strong>No User Accounts:</strong> We do not collect names, phone numbers, or user login credentials from visitors.</li>
            <li><strong>Browser Local Storage:</strong> We store your Watchlist and video playback resume timestamps strictly inside your own browser's <code>localStorage</code>. This data never leaves your device.</li>
            <li><strong>Server &amp; Hosting Logs:</strong> Our static host (GitHub Pages) and third-party media providers (such as Google Drive) may log standard IP and browser user-agent metadata in accordance with their respective privacy policies.</li>
          </ul>
          <h2>2. Third-Party Links &amp; Embeds</h2>
          <p>Media streams and downloads may be served via external cloud providers. When you play or download a file, you interact directly with those providers under their terms.</p>
          <h2>3. Contact</h2>
          <p>For privacy questions, contact us at <a href="mailto:${email}" style="color:#c4b5fd;">${email}</a>.</p>
        `
      },
      terms: {
        title: "Terms & Conditions",
        body: `
          <p>By accessing ${siteName}, you agree to be bound by these Terms and Conditions and all applicable laws.</p>
          <h2>1. Acceptable Use</h2>
          <ul>
            <li>You may use ${siteName} solely for personal, non-commercial viewing and informational purposes.</li>
            <li>You agree not to attempt unauthorized access, automated scraping, or disruption of site infrastructure.</li>
          </ul>
          <h2>2. External Content</h2>
          <p>${siteName} functions as an index and catalog interface for publicly shared or externally hosted video links. We do not guarantee uninterrupted availability or accuracy of third-party links.</p>
          <h2>3. Changes to Terms</h2>
          <p>We may update these Terms at any time without prior notice. Continued use of the website constitutes acceptance of the revised Terms.</p>
        `
      },
      dmca: {
        title: "DMCA & Copyright Policy",
        body: `
          <p>${siteName} respects the intellectual property rights of creators and copyright owners and complies with the Digital Millennium Copyright Act (DMCA).</p>
          <h2>1. No Media Hosted Locally</h2>
          <p>${siteName} does not host, upload, or store any video files on its web servers. All streams and download links point to external third-party cloud services.</p>
          <h2>2. Takedown Requests</h2>
          <p>If you believe that copyrighted work accessible via ${siteName} infringes your rights, please send a written notice to <a href="mailto:${email}" style="color:#c4b5fd;">${email}</a> containing:</p>
          <ul>
            <li>Identification of the copyrighted work claimed to be infringed.</li>
            <li>The exact URL or title page on ${siteName} where the material is referenced.</li>
            <li>Your contact details and a statement of good-faith belief and accuracy under penalty of perjury.</li>
          </ul>
          <p>Valid requests are reviewed and removed promptly.</p>
        `
      },
      disclaimer: {
        title: "Disclaimer",
        body: `
          <p>All content indexed on ${siteName} is provided "as is" for informational and entertainment purposes only.</p>
          <p>${siteName} makes no warranties regarding the completeness, reliability, or availability of third-party streams, subtitles, or download links. Users are responsible for verifying compliance with local laws in their jurisdiction before downloading or streaming any media.</p>
        `
      },
      about: {
        title: `About ${siteName}`,
        body: `
          <p>${siteName} is a lightweight, fast, dark-themed movie catalog and streaming portal built for both desktop and mobile devices.</p>
          <h2>Key Features</h2>
          <ul>
            <li>Clean catalog across Hollywood, Bollywood, Web Series, South Indian, and Anime.</li>
            <li>Dedicated movie pages featuring high-resolution screenshots, cast metadata, and direct downloads.</li>
            <li>Built-in VLC-inspired gesture video player with swipe/scroll brightness, volume, and double-tap seek controls.</li>
            <li>Zero mandatory registration or user login barriers.</li>
          </ul>
        `
      },
      contact: {
        title: "Contact & Request a Movie",
        body: `
          <p>Want to request a movie, report a broken link, or reach out? Send us an email at <a href="mailto:${email}" style="color:#c4b5fd;">${email}</a> or use the quick request composer below.</p>
          <form id="contact-request-form" class="form-grid" style="margin-top:18px;">
            <div class="form-field">
              <label for="c-title">Movie / Web Series Title *</label>
              <input id="c-title" class="form-control" required placeholder="e.g. Interstellar (2014)" />
            </div>
            <div class="form-field">
              <label for="c-type">Request Type</label>
              <select id="c-type" class="form-control">
                <option value="Movie Request">Movie Request</option>
                <option value="Broken Link Report">Broken Link Report</option>
                <option value="DMCA / General">DMCA / General Inquiry</option>
              </select>
            </div>
            <div class="form-field full">
              <label for="c-notes">Details (Quality, Language, Link URL)</label>
              <textarea id="c-notes" class="form-control" rows="4" placeholder="Write any helpful details..."></textarea>
            </div>
            <div class="form-field full">
              <button type="submit" class="btn btn-primary" style="width:fit-content;">Send Request via Email</button>
            </div>
          </form>
        `
      }
    };

    const current = pages[page] || pages.about;
    updateSeoMeta({ title: current.title, description: `${current.title} — ${state.settings.siteName}` });

    appEl.innerHTML = `
      <div class="container">
        <article class="prose-card">
          <h1>${current.title}</h1>
          ${current.body}
        </article>
      </div>
    `;

    const contactForm = document.getElementById("contact-request-form");
    if (contactForm) {
      contactForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const title = document.getElementById("c-title").value.trim();
        const type = document.getElementById("c-type").value;
        const notes = document.getElementById("c-notes").value.trim();
        const subject = encodeURIComponent(`[${state.settings.siteName}] ${type}: ${title}`);
        const body = encodeURIComponent(`Title: ${title}\nType: ${type}\n\nDetails:\n${notes}`);
        window.location.href = `mailto:${state.settings.contactEmail || "contact@example.com"}?subject=${subject}&body=${body}`;
      });
    }
  }

  // ---------------------------------------------------------------------------
  // Hash Router & Navigation Sync
  // ---------------------------------------------------------------------------
  function syncActiveNav(hash) {
    document.querySelectorAll(".nav-pill[data-nav]").forEach((el) => el.classList.remove("active"));
    if (!hash || hash === "#home") {
      document.querySelector('.nav-pill[data-nav="home"]')?.classList.add("active");
    } else if (hash.startsWith("#category/")) {
      const cat = decodeURIComponent(hash.replace("#category/", ""));
      document.querySelector(`.nav-pill[data-nav="${cat}"]`)?.classList.add("active");
    } else if (hash === "#watchlist") {
      document.querySelector('.nav-pill[data-nav="watchlist"]')?.classList.add("active");
    }
  }

  async function handleRoute() {
    const rawHash = window.location.hash || "#home";
    const hash = rawHash.split("?")[0];
    syncActiveNav(hash);

    // Close mobile drawer on route change
    document.getElementById("mobile-drawer")?.classList.add("hidden");
    document.getElementById("more-dropdown-menu")?.classList.remove("open");

    if (hash === "#admin") {
      await loadAllData(true);
      await window.MovieHubAdmin.render(appEl, {
        getState: () => state,
        saveMovie,
        deleteMovie,
        saveHeroSlide,
        deleteHeroSlide,
        saveSettings,
        seedDefaults,
        importCatalog
      });
      window.scrollTo({ top: 0 });
      return;
    }

    const published = state.movies.filter((m) => m.published !== false);

    if (hash === "#home" || hash === "") {
      renderHome();
    } else if (hash.startsWith("#movie/")) {
      const id = decodeURIComponent(hash.slice("#movie/".length));
      renderMovieDetail(id);
    } else if (hash.startsWith("#category/")) {
      const cat = decodeURIComponent(hash.slice("#category/".length));
      renderCatalog({
        heading: cat,
        baseList: published.filter((m) => (m.category || "").toLowerCase() === cat.toLowerCase()),
        emptyMsg: `No titles available in ${cat} yet.`
      });
    } else if (hash === "#top-rated") {
      renderCatalog({
        heading: "Top Rated Releases",
        baseList: [...published].sort((a, b) => parseFloat(b.rating || 0) - parseFloat(a.rating || 0))
      });
    } else if (hash === "#all") {
      renderCatalog({
        heading: "All Releases",
        baseList: published
      });
    } else if (hash === "#watchlist") {
      renderCatalog({
        heading: "My Watchlist",
        baseList: published.filter((m) => state.watchlist.includes(m.id)),
        emptyMsg: "Your watchlist is empty. Click the + button on any movie card to save it here."
      });
    } else if (hash.startsWith("#search/")) {
      const q = decodeURIComponent(hash.slice("#search/".length)).trim().toLowerCase();
      renderCatalog({
        heading: `Search: "${q}"`,
        baseList: published.filter(
          (m) =>
            m.title.toLowerCase().includes(q) ||
            (m.category || "").toLowerCase().includes(q) ||
            (m.genres || []).some((g) => g.toLowerCase().includes(q)) ||
            (m.cast || "").toLowerCase().includes(q) ||
            String(m.year || "").includes(q)
        ),
        emptyMsg: `No results found for "${q}".`
      });
    } else if (["#privacy", "#terms", "#dmca", "#disclaimer", "#about", "#contact"].includes(hash)) {
      renderLegalPage(hash.slice(1));
    } else {
      renderHome();
    }

    window.scrollTo({ top: 0, behavior: "instant" });
  }

  // ---------------------------------------------------------------------------
  // Global Search, Dropdowns & Boot
  // ---------------------------------------------------------------------------
  function setupUiListeners() {
    const searchInput = document.getElementById("global-search-input");
    const mobileSearchInput = document.getElementById("mobile-search-input");
    const clearBtn = document.getElementById("search-clear-btn");

    let searchDebounce = null;
    function onSearchInput(val) {
      clearBtn?.classList.toggle("hidden", !val);
      clearTimeout(searchDebounce);
      searchDebounce = setTimeout(() => {
        const trimmed = val.trim();
        if (trimmed) {
          window.location.hash = `#search/${encodeURIComponent(trimmed)}`;
        } else if (window.location.hash.startsWith("#search/")) {
          window.location.hash = "#home";
        }
      }, 240);
    }

    searchInput?.addEventListener("input", (e) => onSearchInput(e.target.value));
    mobileSearchInput?.addEventListener("input", (e) => onSearchInput(e.target.value));

    clearBtn?.addEventListener("click", () => {
      if (searchInput) searchInput.value = "";
      clearBtn.classList.add("hidden");
      if (window.location.hash.startsWith("#search/")) {
        window.location.hash = "#home";
      }
    });

    const moreBtn = document.getElementById("more-dropdown-btn");
    const moreMenu = document.getElementById("more-dropdown-menu");
    moreBtn?.addEventListener("click", (e) => {
      e.stopPropagation();
      const open = moreMenu.classList.toggle("open");
      moreBtn.setAttribute("aria-expanded", String(open));
    });

    document.addEventListener("click", (e) => {
      if (!e.target.closest("#more-dropdown-wrap")) {
        moreMenu?.classList.remove("open");
        moreBtn?.setAttribute("aria-expanded", "false");
      }
    });

    const mobileBtn = document.getElementById("mobile-menu-btn");
    const mobileDrawer = document.getElementById("mobile-drawer");
    mobileBtn?.addEventListener("click", () => {
      const hidden = mobileDrawer.classList.toggle("hidden");
      mobileBtn.setAttribute("aria-expanded", String(!hidden));
    });
  }

  async function init() {
    setupUiListeners();
    const isAdminRoute = window.location.hash === "#admin";
    await loadAllData(isAdminRoute);
    await handleRoute();
    window.addEventListener("hashchange", handleRoute);
  }

  init();
})();
