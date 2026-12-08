/**
 * MovieHub — Starter Catalog, Sample Data & Google Drive URL Helpers
 */

window.MovieHubUtils = (function () {
  function escapeHtml(str) {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /**
   * Extracts a Google Drive File ID from any Drive share URL or raw ID.
   */
  function extractDriveId(input) {
    if (!input) return null;
    const trimmed = String(input).trim();
    if (/^[a-zA-Z0-9_-]{20,60}$/.test(trimmed)) {
      return trimmed;
    }
    const patterns = [
      /\/file\/d\/([a-zA-Z0-9_-]+)/,
      /[?&]id=([a-zA-Z0-9_-]+)/,
      /\/d\/([a-zA-Z0-9_-]+)/
    ];
    for (const pattern of patterns) {
      const match = trimmed.match(pattern);
      if (match && match[1]) return match[1];
    }
    return null;
  }

  /**
   * Resolves a pasted video URL (Google Drive or direct MP4/WebM/HLS) into
   * playable stream, embed, and download URLs.
   */
  function resolveMediaSource(rawUrl, workerProxyUrl) {
    const clean = (rawUrl || "").trim();
    if (!clean) {
      return {
        type: "none",
        driveId: null,
        streamUrl: "",
        embedUrl: "",
        downloadUrl: ""
      };
    }

    const driveId = extractDriveId(clean);
    if (driveId) {
      const proxyBase = (workerProxyUrl || "").trim().replace(/\/+$/, "");
      const directCandidate = proxyBase
        ? `${proxyBase}/?id=${encodeURIComponent(driveId)}`
        : `https://drive.usercontent.google.com/download?id=${encodeURIComponent(driveId)}&export=download&confirm=t`;

      return {
        type: "gdrive",
        driveId,
        streamUrl: directCandidate,
        embedUrl: `https://drive.google.com/file/d/${encodeURIComponent(driveId)}/preview`,
        downloadUrl: `https://drive.google.com/uc?export=download&id=${encodeURIComponent(driveId)}`
      };
    }

    return {
      type: "direct",
      driveId: null,
      streamUrl: clean,
      embedUrl: "",
      downloadUrl: clean
    };
  }

  function makeFallbackPoster(title) {
    const safeTitle = (title || "MovieHub").slice(0, 26);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1e1b4b"/><stop offset="100%" stop-color="#09090f"/></linearGradient></defs><rect width="400" height="600" fill="url(#bg)"/><circle cx="200" cy="240" r="46" fill="#7c3aed" opacity="0.9"/><path d="M188 220v40l32-20z" fill="#fff"/><text x="200" y="340" fill="#f8fafc" font-family="sans-serif" font-size="22" font-weight="bold" text-anchor="middle">${escapeHtml(safeTitle)}</text></svg>`;
    return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
  }

  function sanitizeUrl(url, fallback) {
    const val = (url || "").trim();
    if (!val) return fallback || "";
    if (/^(https?:\/\/|data:image\/|blob:)/i.test(val)) return val;
    return fallback || "";
  }

  function showToast(message, type = "info") {
    const container = document.getElementById("toast-container");
    if (!container) return;
    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 3400);
  }

  return {
    escapeHtml,
    extractDriveId,
    resolveMediaSource,
    makeFallbackPoster,
    sanitizeUrl,
    showToast
  };
})();

window.MovieHubDefaults = {
  siteSettings: {
    siteName: "MovieHub",
    tagline: "Your destination for HD & 4K Hollywood, Bollywood, and Web Series streaming with built-in gesture playback and fast downloads.",
    contactEmail: "contact@example.com",
    workerProxyUrl: ""
  },
  heroSlides: [
    {
      id: "hero-sintel",
      badge: "Trending Now",
      titleWhite: "Sintel:",
      titleHighlight: "The Dragon",
      tagline: "An epic fantasy quest across frozen peaks and ancient ruins in crisp HD.",
      backdropUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/images/Sintel.jpg",
      movieId: "sintel-2010",
      active: true,
      order: 1
    },
    {
      id: "hero-tears",
      badge: "4K Sci-Fi",
      titleWhite: "Tears of",
      titleHighlight: "Steel",
      tagline: "In a futuristic Amsterdam, warriors and scientists battle to save humanity.",
      backdropUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/images/TearsOfSteel.jpg",
      movieId: "tears-of-steel-2012",
      active: true,
      order: 2
    },
    {
      id: "hero-bbb",
      badge: "Popular Pick",
      titleWhite: "Big Buck",
      titleHighlight: "Bunny",
      tagline: "A gentle giant stands up to mischievous forest bullies in vibrant animation.",
      backdropUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/images/BigBuckBunny.jpg",
      movieId: "big-buck-bunny-2008",
      active: true,
      order: 3
    }
  ],
  movies: [
    {
      id: "sintel-2010",
      title: "Sintel",
      category: "Hollywood",
      genres: ["Fantasy", "Adventure", "Animation"],
      quality: "HD",
      badge: "TRENDING",
      rating: "8.8",
      year: "2010",
      duration: "15 min",
      language: "English",
      director: "Colin Levy",
      cast: "Halina Reijn, Thom Hoffman",
      storyline: "A lonely young woman named Sintel helps a baby dragon she calls Scales. When Scales is kidnapped by a massive dragon, Sintel embarks on a perilous journey across mountains and deserts to find him.",
      posterUrl: "https://upload.wikimedia.org/wikipedia/commons/thumb/8/8f/Sintel_poster.jpg/640px-Sintel_poster.jpg",
      backdropUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/images/Sintel.jpg",
      screenshots: [
        "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/images/Sintel.jpg",
        "https://upload.wikimedia.org/wikipedia/commons/thumb/3/3e/Sintel-dragon-scales.jpg/800px-Sintel-dragon-scales.jpg",
        "https://upload.wikimedia.org/wikipedia/commons/thumb/4/45/Sintel_shaman.jpg/800px-Sintel_shaman.jpg"
      ],
      videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4",
      subtitleUrl: "",
      trailerUrl: "",
      downloadLinks: [
        { label: "Download 1080p HD", url: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4" },
        { label: "Download 720p", url: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4" }
      ],
      episodes: [],
      published: true,
      createdAt: 1735000006000
    },
    {
      id: "tears-of-steel-2012",
      title: "Tears of Steel",
      category: "Hollywood",
      genres: ["Sci-Fi", "Action"],
      quality: "4K",
      badge: "NEW",
      rating: "8.4",
      year: "2012",
      duration: "12 min",
      language: "English",
      director: "Ian Hubert",
      cast: "Derek de Lint, Sergio Hasselbaink",
      storyline: "In an apocalyptic future dominated by robots, a group of warriors and scientists gather at the Oude Kerk in Amsterdam to stage a desperate mission that could change the past.",
      posterUrl: "https://upload.wikimedia.org/wikipedia/commons/thumb/4/4f/Tears_of_Steel_poster.jpg/640px-Tears_of_Steel_poster.jpg",
      backdropUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/images/TearsOfSteel.jpg",
      screenshots: [
        "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/images/TearsOfSteel.jpg",
        "https://upload.wikimedia.org/wikipedia/commons/thumb/c/c0/Tears_of_Steel_-_bridge.jpg/800px-Tears_of_Steel_-_bridge.jpg"
      ],
      videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4",
      subtitleUrl: "",
      trailerUrl: "",
      downloadLinks: [
        { label: "Download 4K Master", url: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4" }
      ],
      episodes: [],
      published: true,
      createdAt: 1735000005000
    },
    {
      id: "big-buck-bunny-2008",
      title: "Big Buck Bunny",
      category: "Anime",
      genres: ["Comedy", "Animation", "Family"],
      quality: "HD",
      badge: "POPULAR",
      rating: "8.2",
      year: "2008",
      duration: "10 min",
      language: "English",
      director: "Sacha Goedegebure",
      cast: "Animated Feature",
      storyline: "A large and lovable rabbit tries to enjoy a peaceful spring morning, until three mischievous rodents push him too far and trigger an unforgettable forest payback.",
      posterUrl: "https://upload.wikimedia.org/wikipedia/commons/thumb/c/c5/Big_buck_bunny_poster_big.jpg/640px-Big_buck_bunny_poster_big.jpg",
      backdropUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/images/BigBuckBunny.jpg",
      screenshots: [
        "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/images/BigBuckBunny.jpg",
        "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a7/Big_Buck_Bunny_thumbnail_vlc.png/800px-Big_Buck_Bunny_thumbnail_vlc.png"
      ],
      videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
      subtitleUrl: "",
      trailerUrl: "",
      downloadLinks: [
        { label: "Download 1080p HD", url: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4" }
      ],
      episodes: [],
      published: true,
      createdAt: 1735000004000
    },
    {
      id: "elephants-dream-2006",
      title: "Elephants Dream",
      category: "Web Series",
      genres: ["Sci-Fi", "Mystery"],
      quality: "S1-2",
      badge: "NEW",
      rating: "7.9",
      year: "2006",
      duration: "11 min",
      language: "English",
      director: "Bassam Kurdali",
      cast: "Tygo Gernandt, Cas Jansen",
      storyline: "Two men explore a surreal mechanical world full of infinite corridors and shifting architecture—testing both their trust and their sanity.",
      posterUrl: "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e4/Elephants_Dream_poster.jpg/640px-Elephants_Dream_poster.jpg",
      backdropUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/images/ElephantsDream.jpg",
      screenshots: [
        "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/images/ElephantsDream.jpg"
      ],
      videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4",
      subtitleUrl: "",
      trailerUrl: "",
      downloadLinks: [
        { label: "Download HD", url: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4" }
      ],
      episodes: [
        {
          title: "Episode 1: The Machine",
          videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4"
        },
        {
          title: "Episode 2: Beyond the Gate",
          videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4"
        }
      ],
      published: true,
      createdAt: 1735000003000
    },
    {
      id: "cosmos-laundromat-2015",
      title: "Cosmos Laundromat",
      category: "Bollywood",
      genres: ["Drama", "Sci-Fi"],
      quality: "HD",
      badge: "TRENDING",
      rating: "8.5",
      year: "2015",
      duration: "12 min",
      language: "English",
      director: "Mathieu Auvray",
      cast: "Pierre Bokma, Reinout Scholten",
      storyline: "On a desolate island, a quirky stranger offers a hopeless traveler a chance at living any other life he wishes—for just one fateful day.",
      posterUrl: "https://upload.wikimedia.org/wikipedia/commons/thumb/4/41/Cosmos_Laundromat_poster.jpg/640px-Cosmos_Laundromat_poster.jpg",
      backdropUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/images/ForBiggerEscapes.jpg",
      screenshots: [
        "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/images/ForBiggerEscapes.jpg"
      ],
      videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4",
      subtitleUrl: "",
      trailerUrl: "",
      downloadLinks: [
        { label: "Download 1080p", url: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4" }
      ],
      episodes: [],
      published: true,
      createdAt: 1735000002000
    },
    {
      id: "subaru-escape-2019",
      title: "The Great Escape",
      category: "South Indian",
      genres: ["Action", "Thriller"],
      quality: "HD",
      badge: "POPULAR",
      rating: "8.1",
      year: "2019",
      duration: "15 min",
      language: "English / Hindi",
      director: "Demo Studio",
      cast: "Featured Ensemble",
      storyline: "High-octane pursuit through mountain passes and neon-lit highways as a courier races against time to deliver a classified drive.",
      posterUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/images/ForBiggerFun.jpg",
      backdropUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/images/ForBiggerJoy.jpg",
      screenshots: [
        "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/images/ForBiggerJoy.jpg",
        "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/images/ForBiggerFun.jpg"
      ],
      videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoy.mp4",
      subtitleUrl: "",
      trailerUrl: "",
      downloadLinks: [
        { label: "Download 720p HD", url: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoy.mp4" }
      ],
      episodes: [],
      published: true,
      createdAt: 1735000001000
    }
  ]
};
