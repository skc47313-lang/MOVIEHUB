// Demo data — only used when Firebase is not configured in config.js.

const PAL = [
  ["#ff8a00", "#5b1300"], ["#7c3aed", "#13072e"], ["#0ea5e9", "#04192b"], ["#e11d48", "#2a0510"],
  ["#22c55e", "#04210f"], ["#f59e0b", "#2b1a02"], ["#14b8a6", "#03201d"], ["#a855f7", "#1c0630"],
  ["#ef4444", "#260505"], ["#3b82f6", "#061633"], ["#eab308", "#231c02"], ["#ec4899", "#2a0618"]
];

function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }

export function svgArt(title, i, w = 400, h = 600) {
  const [a, b] = PAL[i % PAL.length];
  const words = title.toUpperCase().split(" ");
  const lines = [];
  let cur = "";
  for (const w2 of words) { if ((cur + " " + w2).trim().length > 11) { if (cur) lines.push(cur); cur = w2; } else cur = (cur + " " + w2).trim(); }
  if (cur) lines.push(cur);
  const fs = w > h ? 64 : 44;
  const startY = w > h ? h * 0.55 : h * 0.78 - (lines.length - 1) * fs * 0.6;
  const x = w > h ? 70 : w / 2;
  const anchor = w > h ? "start" : "middle";
  const text = w > h ? "" : lines.map((l, k) => `<text x="${x}" y="${startY + k * fs * 1.05}" text-anchor="${anchor}" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="${fs}" fill="#fff" letter-spacing="2">${esc(l)}</text>`).join("");
  const cx = w > h ? w * 0.72 : w * 0.5, cy = w > h ? h * 0.45 : h * 0.36;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>
<radialGradient id="r" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
<linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset=".45" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".85"/></linearGradient></defs>
<rect width="100%" height="100%" fill="url(#g)"/>
<circle cx="${cx}" cy="${cy}" r="${Math.min(w, h) * 0.42}" fill="url(#r)"/>
<circle cx="${cx}" cy="${cy}" r="${Math.min(w, h) * 0.2}" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="3"/>
<path d="M0 ${h * 0.62} L${w * 0.3} ${h * 0.5} L${w * 0.55} ${h * 0.6} L${w} ${h * 0.45} L${w} ${h} L0 ${h}Z" fill="#000" fill-opacity=".35"/>
<rect width="100%" height="100%" fill="url(#f)"/>${text}</svg>`;
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

const RAW = [
  ["Neon Horizon", 2025, "Hollywood", ["Sci-Fi", "Adventure"], 8.6, "NEW", "HD", "English"],
  ["Shadow Protocol", 2025, "Hollywood", ["Action", "Thriller"], 7.9, "TRENDING", "HD", "Dual Audio"],
  ["Monsoon Diaries", 2024, "Bollywood", ["Drama", "Romance"], 7.4, "NEW", "HD", "Hindi"],
  ["The Last Orbit", 2023, "Hollywood", ["Sci-Fi", "Drama"], 8.2, "POPULAR", "4K", "English"],
  ["Iron Kingdom", 2024, "Web Series", ["Action", "Fantasy"], 8.8, "TRENDING", "S1-2", "Hindi"],
  ["Gully Kings", 2024, "Bollywood", ["Action", "Crime"], 7.1, "", "HD", "Hindi"],
  ["Silent Coast", 2022, "Hollywood", ["Mystery", "Thriller"], 7.6, "", "HD", "English"],
  ["Rakshak", 2025, "South", ["Action", "Drama"], 8.0, "NEW", "HD", "Hindi Dubbed"],
  ["Paper Planets", 2023, "Anime", ["Animation", "Fantasy"], 8.9, "POPULAR", "HD", "Japanese"],
  ["Midnight Lane", 2024, "Web Series", ["Crime", "Drama"], 8.4, "", "S1", "Hindi"],
  ["Desert Wind", 2021, "Dual Audio", ["Adventure", "War"], 7.3, "", "HD", "Dual Audio"],
  ["Kaala Samundar", 2023, "South", ["Thriller"], 7.8, "TRENDING", "HD", "Hindi Dubbed"],
  ["Little Lantern", 2022, "Anime", ["Animation", "Family"], 8.1, "", "HD", "English"],
  ["Code Red Mumbai", 2025, "Bollywood", ["Action", "Thriller"], 7.7, "NEW", "HD", "Hindi"]
];

const SAMPLE_STREAM = "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4";

const movies = {};
const catalog = RAW.map((r, i) => {
  const [title, year, category, genres, rating, badge, quality, language] = r;
  const id = title.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-" + year;
  const poster = svgArt(title, i, 400, 600);
  const backdrop = svgArt(title, i, 1280, 540);
  const type = category === "Web Series" ? "series" : "movie";
  const item = { id, title, year, category, type, genres, rating, badge, quality, language, poster, backdrop, createdAt: Date.now() - i * 86400000 };
  movies[id] = {
    ...item,
    duration: category === "Web Series" ? "8 Episodes" : "2h 1" + (i % 6) + "m",
    size: "480p 450MB · 720p 1.1GB · 1080p 2.4GB",
    description: `${title} is a demo title used to preview the layout of this website. Once you connect Firebase and add your own movies from the admin dashboard, this sample content disappears automatically.`,
    director: "Demo Director",
    cast: "Actor One, Actor Two, Actor Three",
    tags: [title.toLowerCase(), category.toLowerCase(), ...genres.map(g => g.toLowerCase())],
    screenshots: [svgArt(title + " scene", i + 1, 960, 540), svgArt(title + " scene", i + 3, 960, 540), svgArt(title + " scene", i + 5, 960, 540), svgArt(title + " scene", i + 7, 960, 540)],
    watchUrl: SAMPLE_STREAM,
    downloads: type === "series" ? [] : [{ label: "480p", url: SAMPLE_STREAM, size: "450MB" }, { label: "720p", url: SAMPLE_STREAM, size: "1.1GB" }, { label: "1080p", url: SAMPLE_STREAM, size: "2.4GB" }],
    seasons: type !== "series" ? [] : [1, 2].map(n => ({
      name: "Season " + n,
      packs: [{ label: "Complete Season " + n + " (zip) 720p", url: "https://example.com/pack" + n, size: "6.4GB" }],
      episodes: [1, 2, 3, 4].map(e => ({ title: "Episode " + e, watch: e === 4 && n === 2 ? "" : SAMPLE_STREAM, links: [{ label: "720p Drive", url: "https://example.com/s" + n + "e" + e + "-720" }, { label: "720p Instant", url: "https://example.com/s" + n + "e" + e + "-720i" }, { label: "1080p Drive", url: "https://example.com/s" + n + "e" + e + "-1080" }] }))
    })),
    trailer: ""
  };
  return item;
});

export const DEMO = {
  site: { hero: [] },
  catalog,
  movies
};
