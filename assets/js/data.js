// Data layer. Public pages read Firestore through the lightweight REST API (no heavy SDK = fast),
// with a localStorage stale-while-revalidate cache so pages paint instantly.
// The Firebase SDK is only loaded for the admin panel, public forms, and as a fallback.
import { firebaseConfig, SITE_DEFAULTS } from "./config.js";
export { driveId, driveImage } from "./links.js";

export const FB_VERSION = "10.12.2";
export const isConfigured = !!firebaseConfig.apiKey && !firebaseConfig.apiKey.startsWith("PASTE");

// ---------------- Firebase SDK (admin / forms / fallback) ----------------
let _fb = null;
export async function fire() {
  if (_fb) return _fb;
  const base = `https://www.gstatic.com/firebasejs/${FB_VERSION}`;
  const [appMod, fs] = await Promise.all([import(`${base}/firebase-app.js`), import(`${base}/firebase-firestore.js`)]);
  const app = appMod.initializeApp(firebaseConfig);
  _fb = { app, db: fs.getFirestore(app), fs, base };
  return _fb;
}

let _demo = null;
async function demo() { if (!_demo) _demo = (await import("./demo.js")).DEMO; return _demo; }

// ---------------- Firestore REST helpers ----------------
const PID = firebaseConfig.projectId, KEY = firebaseConfig.apiKey;
const ROOT = `projects/${PID}/databases/(default)/documents`;
const API = `https://firestore.googleapis.com/v1/${ROOT}`;

function dec(v) {
  if (v == null) return null;
  if ("stringValue" in v) return v.stringValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return v.doubleValue;
  if ("booleanValue" in v) return v.booleanValue;
  if ("nullValue" in v) return null;
  if ("timestampValue" in v) return Date.parse(v.timestampValue);
  if ("arrayValue" in v) return (v.arrayValue.values || []).map(dec);
  if ("mapValue" in v) return decFields(v.mapValue.fields);
  return null;
}
function decFields(f) { const o = {}; for (const k in (f || {})) o[k] = dec(f[k]); return o; }

// fetch with a hard timeout so a slow / blocked network can never leave the page loading forever
async function tfetch(url, opt = {}, ms = 7000) {
  const ac = new AbortController(); const t = setTimeout(() => ac.abort(), ms);
  try { return await fetch(url, { ...opt, signal: ac.signal }); }
  catch (e) { throw new Error(e.name === "AbortError" ? "TIMEOUT" : "NETWORK"); }
  finally { clearTimeout(t); }
}
const withTimeout = (p, ms, msg = "TIMEOUT") => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(msg)), ms))]);

async function restBatch(paths) {
  const r = await tfetch(`${API}:batchGet?key=${KEY}`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ documents: paths.map(p => `${ROOT}/${p}`) })
  });
  if (!r.ok) throw new Error("REST " + r.status);
  const arr = await r.json();
  const out = {};
  for (const x of arr) if (x.found) out[x.found.name.split("/documents/")[1]] = decFields(x.found.fields);
  return out;
}
async function restDoc(path) {
  const r = await tfetch(`${API}/${path}?key=${KEY}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error("REST " + r.status);
  return decFields((await r.json()).fields);
}

// ---------------- localStorage cache ----------------
const ls = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch (e) { } }
};
const FRESH = 3 * 60 * 1000; // within 3 minutes: no network call at all (saves free quota)
export function clearCache() {
  try { Object.keys(localStorage).filter(k => k.startsWith("mh:boot") || k.startsWith("mh:m:")).forEach(k => localStorage.removeItem(k)); } catch (e) { }
}

const AUTO_URL = new URL("./", location.href).href;
export function withDefaults(site) {
  const s = { ...SITE_DEFAULTS, ...(site || {}) };
  if (!s.url || !/^https?:/.test(s.url)) s.url = SITE_DEFAULTS.url || AUTO_URL;
  if (!s.url.endsWith("/")) s.url += "/";
  return s;
}
const sortCatalog = items => items.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

// What is already on this device (instant). Returns null on a first visit.
export function cachedBoot() {
  if (!isConfigured) return null;
  const c = ls.get("mh:boot");
  return c ? { site: withDefaults(c.site), catalog: c.catalog || [], age: Date.now() - (c.t || 0) } : null;
}
// Fresh data from the server. `force` ignores the 3-minute window.
export async function loadBoot(force = false) {
  if (!isConfigured) { const d = await demo(); return { site: withDefaults({ ...d.site, demo: true }), catalog: d.catalog, fresh: true }; }
  const c = cachedBoot();
  if (c && !force && c.age < FRESH) return { site: c.site, catalog: c.catalog, fresh: false };
  let site = {}, catalog = [];
  try {
    let r;
    try { r = await restBatch(["meta/site", "meta/catalog"]); }
    catch (e0) { if (e0.message !== "NETWORK") throw e0; r = await restBatch(["meta/site", "meta/catalog"]); } // one quick retry
    site = r["meta/site"] || {}; catalog = (r["meta/catalog"] || {}).items || [];
  } catch (e) {
    console.warn("REST failed, using SDK", e);
    try {
      const got = await withTimeout((async () => {
        const { db, fs } = await fire();
        return Promise.all([fs.getDoc(fs.doc(db, "meta", "site")), fs.getDoc(fs.doc(db, "meta", "catalog"))]);
      })(), 6000);
      const [s, cs] = got;
      site = s.exists() ? s.data() : {}; catalog = cs.exists() ? (cs.data().items || []) : [];
    } catch (e2) {
      console.warn(e2);
      if (c) return { site: c.site, catalog: c.catalog, fresh: false };
      const err = new Error(e.message || e2.message); err.code = e.message; throw err;
    }
  }
  sortCatalog(catalog);
  ls.set("mh:boot", { t: Date.now(), site, catalog });
  try { localStorage.setItem("mh:hero", site.heroOn === false ? "0" : "1"); } catch (e) { }
  try { if (site.theme) localStorage.setItem("mh:defTheme", site.theme); site.accent ? localStorage.setItem("mh:accent", site.accent) : localStorage.removeItem("mh:accent"); } catch (e) { }
  return { site: withDefaults(site), catalog, fresh: true };
}

// ---------------- single movie ----------------
export function cachedMovie(id) {
  if (!isConfigured || !id) return null;
  const c = ls.get("mh:m:" + id);
  return c ? { movie: c.d, age: Date.now() - (c.t || 0) } : null;
}
export async function loadMovie(id, force = false) {
  if (!id) return null;
  if (!isConfigured) return (await demo()).movies[id] || null;
  const c = cachedMovie(id);
  if (c && !force && c.age < FRESH) return c.movie;
  let d = null;
  try { d = await restDoc("movies/" + encodeURIComponent(id)); }
  catch (e) {
    try { const s = await withTimeout((async () => { const { db, fs } = await fire(); return fs.getDoc(fs.doc(db, "movies", id)); })(), 9000); d = s.exists() ? s.data() : null; }
    catch (e2) { console.warn(e2); if (c) return c.movie; throw e2; }
  }
  if (!d) { ls.del("mh:m:" + id); return null; }
  d.id = id;
  if (!ls.set("mh:m:" + id, { t: Date.now(), d })) { // storage full: drop old movie caches and retry once
    try { Object.keys(localStorage).filter(k => k.startsWith("mh:m:")).forEach(k => localStorage.removeItem(k)); } catch (e) { }
    ls.set("mh:m:" + id, { t: Date.now(), d });
  }
  return d;
}

// Public forms: broken-link report & movie request (rules limit size/fields)
export async function submitPublic(col, data) {
  if (!isConfigured) return true;
  const { db, fs } = await fire();
  await fs.addDoc(fs.collection(db, col), { ...data, createdAt: fs.serverTimestamp() });
  return true;
}
