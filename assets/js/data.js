// Data layer: Firebase Firestore (free Spark plan) + demo fallback
import { firebaseConfig, SITE_DEFAULTS } from "./config.js";

export const FB_VERSION = "10.12.2";
export const isConfigured = !!firebaseConfig.apiKey && !firebaseConfig.apiKey.startsWith("PASTE");

let _fb = null;
export async function fire() {
  if (_fb) return _fb;
  const base = `https://www.gstatic.com/firebasejs/${FB_VERSION}`;
  const [appMod, fs] = await Promise.all([import(`${base}/firebase-app.js`), import(`${base}/firebase-firestore.js`)]);
  const app = appMod.initializeApp(firebaseConfig);
  const db = fs.getFirestore(app);
  _fb = { app, db, fs, base };
  return _fb;
}

let _demo = null;
async function demo() { if (!_demo) _demo = (await import("./demo.js")).DEMO; return _demo; }

// --- small session cache to save Firestore reads (free quota friendly) ---
const TTL = 3 * 60 * 1000;
function cacheGet(k) { try { const v = JSON.parse(sessionStorage.getItem(k)); if (v && Date.now() - v.t < TTL) return v.d; } catch (e) { } return null; }
function cacheSet(k, d) { try { sessionStorage.setItem(k, JSON.stringify({ t: Date.now(), d })); } catch (e) { } }
export function clearCache() { try { Object.keys(sessionStorage).filter(k => k.startsWith("mh:")).forEach(k => sessionStorage.removeItem(k)); } catch (e) { } }

const AUTO_URL = new URL("./", location.href).href;
const withUrl = s => ({ ...s, url: s.url || AUTO_URL });
export async function getSite() {
  if (!isConfigured) return withUrl({ ...SITE_DEFAULTS, ...(await demo()).site, demo: true });
  const c = cacheGet("mh:site"); if (c) return withUrl({ ...SITE_DEFAULTS, ...c });
  try {
    const { db, fs } = await fire();
    const snap = await fs.getDoc(fs.doc(db, "meta", "site"));
    const d = snap.exists() ? snap.data() : {};
    cacheSet("mh:site", d);
    return withUrl({ ...SITE_DEFAULTS, ...d });
  } catch (e) { console.warn(e); return withUrl({ ...SITE_DEFAULTS }); }
}

export async function getCatalog() {
  if (!isConfigured) return (await demo()).catalog;
  const c = cacheGet("mh:catalog"); if (c) return c;
  try {
    const { db, fs } = await fire();
    const snap = await fs.getDoc(fs.doc(db, "meta", "catalog"));
    const items = snap.exists() ? (snap.data().items || []) : [];
    items.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    cacheSet("mh:catalog", items);
    return items;
  } catch (e) { console.warn(e); return []; }
}

export async function getMovie(id) {
  if (!id) return null;
  if (!isConfigured) return (await demo()).movies[id] || null;
  const c = cacheGet("mh:m:" + id); if (c) return c;
  try {
    const { db, fs } = await fire();
    const snap = await fs.getDoc(fs.doc(db, "movies", id));
    if (!snap.exists()) return null;
    const d = { id: snap.id, ...snap.data() };
    cacheSet("mh:m:" + id, d);
    return d;
  } catch (e) { console.warn(e); return null; }
}

// Public forms: broken-link report & movie request (rules limit size/fields)
export async function submitPublic(col, data) {
  if (!isConfigured) return true;
  const { db, fs } = await fire();
  await fs.addDoc(fs.collection(db, col), { ...data, createdAt: fs.serverTimestamp() });
  return true;
}

// ---------- Google Drive helpers ----------
export function driveId(url) {
  if (!url) return "";
  const s = String(url).trim();
  let m = s.match(/\/file\/d\/([a-zA-Z0-9_-]{10,})/) || s.match(/[?&]id=([a-zA-Z0-9_-]{10,})/) || s.match(/\/d\/([a-zA-Z0-9_-]{10,})/);
  if (m) return m[1];
  if (/^[a-zA-Z0-9_-]{20,}$/.test(s)) return s;
  return "";
}
export function driveImage(url, w = 1000) {
  const id = /drive\.google\.com|googleusercontent/.test(url || "") ? driveId(url) : "";
  return id ? `https://drive.google.com/thumbnail?id=${id}&sz=w${w}` : url;
}
export function driveDownload(url) {
  const id = /drive\.google\.com/.test(url || "") ? driveId(url) : "";
  return id ? `https://drive.google.com/uc?export=download&id=${id}` : url;
}
// Ordered list of stream sources for the custom player
export function streamSources(movie, site) {
  const out = [];
  if (movie.streamUrl) out.push(movie.streamUrl);
  const id = driveId(movie.driveLink);
  if (id) {
    if (site && site.driveApiKey) out.push(`https://www.googleapis.com/drive/v3/files/${id}?alt=media&key=${site.driveApiKey}`);
    out.push(`https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`);
  }
  return { sources: [...new Set(out)], iframe: id ? `https://drive.google.com/file/d/${id}/preview` : "" };
}
