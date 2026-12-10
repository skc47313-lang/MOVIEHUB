// Universal link helper: accepts ANY url (Google Drive, pCloud, Dropbox, direct mp4/mkv/m3u8,
// YouTube, embed pages, other hosts) and tells the player how to play it.

export function driveId(url) {
  if (!url) return "";
  const s = String(url).trim();
  const m = s.match(/\/file\/d\/([a-zA-Z0-9_-]{10,})/) || s.match(/[?&]id=([a-zA-Z0-9_-]{10,})/) || s.match(/\/d\/([a-zA-Z0-9_-]{10,})/);
  if (m) return m[1];
  if (/^[a-zA-Z0-9_-]{25,}$/.test(s)) return s;
  return "";
}
export const isDrive = u => /(^|\/\/)(drive|docs)\.google\.com|drive\.usercontent\.google\.com/.test(u || "");
export function driveImage(url, w = 1000) {
  const id = /drive\.google\.com|googleusercontent\.com/.test(url || "") ? driveId(url) : "";
  return id ? `https://drive.google.com/thumbnail?id=${id}&sz=w${w}` : url;
}

export function ytId(u) { const m = String(u || "").match(/(?:youtu\.be\/|[?&]v=|embed\/|shorts\/|live\/)([\w-]{11})/); return m ? m[1] : ""; }
const VIDEO_EXT = /\.(mp4|m4v|webm|mov|ogv|mkv)(\?|#|\/|$)/i;
const HLS_EXT = /\.m3u8(\?|#|$)/i;
const EMBED_HOSTS = /(streamtape|doodstream|dood\.|mixdrop|filemoon|vidhide|streamwish|voe\.sx|ok\.ru|rumble\.com\/embed|mega\.nz\/embed|streamlare|upstream|vidmoly|mp4upload|embedsito|fembed|sendvid|streamsb)/i;

function pcloudCode(u) { const m = String(u).match(/[?&]code=([\w-]+)/); return m ? m[1] : ""; }

// Human readable kind (used in the admin preview and in the UI)
export function detect(url) {
  const u = String(url || "").trim();
  if (!u) return { kind: "none", label: "" };
  if (!/^https?:\/\//i.test(u)) return { kind: "invalid", label: "Link must start with http:// or https://" };
  if (ytId(u) && /youtu/.test(u)) return { kind: "youtube", label: "YouTube" };
  if (isDrive(u)) return driveId(u) ? { kind: "drive", label: "Google Drive" } : { kind: "invalid", label: "Looks like Drive but no file ID found" };
  if (HLS_EXT.test(u)) return { kind: "hls", label: "HLS stream (.m3u8)" };
  if (/dropbox\.com/.test(u)) return { kind: "dropbox", label: "Dropbox" };
  if (/1drv\.ms|onedrive\.live\.com|sharepoint\.com/.test(u)) return { kind: "onedrive", label: "OneDrive" };
  if (/mega\.(nz|io)\/(file|embed)/.test(u)) return { kind: "mega", label: "MEGA" };
  if (/archive\.org\/(details|download|embed)/.test(u)) return { kind: "archive", label: "Internet Archive" };
  if (/streamable\.com\/(?!e\/)\w+/.test(u)) return { kind: "streamable", label: "Streamable" };
  if (/pcloud\.(link|com)|u\.pcloud/.test(u)) return { kind: "pcloud", label: "pCloud" };
  if (/vimeo\.com/.test(u)) return { kind: "vimeo", label: "Vimeo" };
  if (/dailymotion\.com|dai\.ly/.test(u)) return { kind: "dailymotion", label: "Dailymotion" };
  if (VIDEO_EXT.test(u)) return { kind: "direct", label: "Direct video file" };
  if (EMBED_HOSTS.test(u) || /\/(embed|e|player|v)\//i.test(u)) return { kind: "embed", label: "Embed / player page" };
  return { kind: "other", label: "Other link" };
}

// Builds the play instructions for the custom player.
// returns { sources:[...urls to try as <video>], iframe:"", open:"original url", kind }
export function playSpec(url, site = {}) {
  const u = String(url || "").trim();
  const d = detect(u);
  const spec = { sources: [], iframe: "", open: u, kind: d.kind };
  if (!u || d.kind === "invalid") return spec;
  switch (d.kind) {
    case "youtube": spec.iframe = `https://www.youtube-nocookie.com/embed/${ytId(u)}?rel=0&modestbranding=1`; break;
    case "drive": {
      const id = driveId(u);
      if (site.driveApiKey) spec.sources.push(`https://www.googleapis.com/drive/v3/files/${id}?alt=media&key=${site.driveApiKey}`);
      spec.sources.push(`https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`);
      spec.iframe = `https://drive.google.com/file/d/${id}/preview`;
      break;
    }
    case "dropbox": {
      let x = u.replace(/[?&]dl=0/, m => m.replace("dl=0", "raw=1"));
      if (!/[?&]raw=1/.test(x)) x += (x.includes("?") ? "&" : "?") + "raw=1";
      spec.sources.push(x); break;
    }
    case "pcloud": {
      const c = pcloudCode(u);
      if (c) spec.sources.push("pcloud:" + c);
      if (VIDEO_EXT.test(u)) spec.sources.push(u);
      break;
    }
    case "vimeo": { const m = u.match(/vimeo\.com\/(?:video\/)?(\d+)/); spec.iframe = m ? `https://player.vimeo.com/video/${m[1]}` : u; break; }
    case "dailymotion": { const m = u.match(/(?:video\/|dai\.ly\/)([a-z0-9]+)/i); spec.iframe = m ? `https://www.dailymotion.com/embed/video/${m[1]}` : u; break; }
    case "onedrive": {
      // public OneDrive share link -> direct content url (works for personal OneDrive), page embed as fallback
      try { const b = btoa(unescape(encodeURIComponent(u))).replace(/=+$/, "").replace(/\//g, "_").replace(/\+/g, "-"); spec.sources.push(`https://api.onedrive.com/v1.0/shares/u!${b}/root/content`); } catch (e) { }
      spec.iframe = u.includes("embed") ? u : u + (u.includes("?") ? "&" : "?") + "action=embedview"; break;
    }
    case "mega": spec.iframe = u.replace("mega.nz/file/", "mega.nz/embed/").replace("mega.io/file/", "mega.io/embed/"); break;
    case "archive": {
      const m = u.match(/archive\.org\/(?:details|embed)\/([^/?#]+)/);
      if (m) spec.iframe = `https://archive.org/embed/${m[1]}`; else spec.sources.push(u);
      break;
    }
    case "streamable": { const m = u.match(/streamable\.com\/(\w+)/); spec.iframe = m ? `https://streamable.com/e/${m[1]}` : u; break; }
    case "hls": case "direct": spec.sources.push(u); break;
    case "embed": spec.iframe = u; break;
    default: spec.sources.push(u); spec.iframe = u; // unknown: try as video first, then as a page
  }
  // plain http:// links are blocked as "mixed content" on an https site - try the https version first
  if (/^http:\/\//i.test(u)) {
    const up = x => x.replace(/^http:\/\//i, "https://");
    spec.sources = [...spec.sources.map(x => /^http:/i.test(x) ? up(x) : null).filter(Boolean), ...spec.sources];
    if (/^http:/i.test(spec.iframe)) spec.iframe = up(spec.iframe);
  }
  spec.sources = [...new Set(spec.sources)];
  return spec;
}

// A movie may hold up to two watch links (main + backup) and legacy fields from the old version.
export function movieSpec(m, site = {}) {
  const urls = [m.watchUrl, m.watchUrl2, m.streamUrl, m.driveLink].filter(Boolean);
  const merged = { sources: [], iframe: "", open: urls[0] || "", kind: "none" };
  urls.forEach((u, i) => {
    const s = playSpec(u, site);
    if (i === 0) merged.kind = s.kind;
    merged.sources.push(...s.sources);
    if (!merged.iframe && s.iframe) merged.iframe = s.iframe;
  });
  merged.sources = [...new Set(merged.sources)];
  return merged;
}

// pCloud public link -> temporary direct url (best effort; falls back automatically)
export async function pcloudDirect(code) {
  for (const host of ["api.pcloud.com", "eapi.pcloud.com"]) {
    try {
      const r = await fetch(`https://${host}/getpublinkdownload?code=${encodeURIComponent(code)}`);
      const j = await r.json();
      if (j && j.result === 0 && j.hosts && j.hosts[0]) return `https://${j.hosts[0]}${j.path}`;
    } catch (e) { }
  }
  throw new Error("pcloud");
}

export function isHls(u) { return HLS_EXT.test(u || ""); }
