/* ==========================================================================
 * 20-utils.js
 * --------------------------------------------------------------------------
 * Small helpers shared by every module: logging, element creation, icons,
 * waiting, formatting.
 *
 * NOTE: keep this folder ASCII-only. Write special characters as escapes,
 * e.g. "\u00B7" for a middle dot, so they show correctly in Spotify.
 * ========================================================================== */

const log = (...args) => console.log("%c[Kustomify]", "color:#9d8cff;font-weight:bold", ...args);
const warn = (...args) => console.warn("[Kustomify]", ...args);

const DOT = " \u00B7 "; // " \u00B7 " separator used in subtitles

/**
 * Tiny element builder.
 *   h("button", { class: "x", title: "Hi", onClick: fn }, "Label", otherNode)
 * Special props: class, html (trusted SVG only!), dataset, style (object),
 * on<Event>, and the properties checked/value/disabled/hidden/selected.
 * Strings passed as children become text, so Spotify data is always safe.
 */
const DOM_PROPERTIES = new Set(["checked", "value", "disabled", "hidden", "selected"]);
function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key === "class") el.className = value;
    else if (key === "html") el.innerHTML = value;
    else if (key === "dataset") Object.assign(el.dataset, value);
    else if (key === "style" && typeof value === "object") {
      // CSS variables ("--fill") need setProperty; Object.assign silently skips them.
      for (const [prop, v] of Object.entries(value)) {
        if (prop.startsWith("--")) el.style.setProperty(prop, v);
        else el.style[prop] = v;
      }
    }
    else if (DOM_PROPERTIES.has(key)) el[key] = value;
    else if (key.startsWith("on") && typeof value === "function") {
      el.addEventListener(key.slice(2).toLowerCase(), value);
    } else el.setAttribute(key, value === true ? "" : String(value));
  }
  appendChildren(el, children);
  return el;
}

/**
 * Like el.replaceChildren, but skips null/false children. (The browser version
 * would write them out as the text "null".)
 */
function setChildren(el, ...children) {
  el.replaceChildren();
  appendChildren(el, children);
}

function appendChildren(el, children) {
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
}

/* ---- Icons (24x24, stroke style unless filled) --------------------------- */
const S = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
const F = 'viewBox="0 0 24 24" fill="currentColor"';
const ICONS = {
  play: `<svg ${F}><path d="M8 5.14v13.72a1 1 0 0 0 1.52.85l10.98-6.86a1 1 0 0 0 0-1.7L9.52 4.29A1 1 0 0 0 8 5.14z"/></svg>`,
  pause: `<svg ${F}><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>`,
  previous: `<svg ${F}><rect x="5" y="5" width="2.2" height="14" rx="1"/><path d="M19 6.2v11.6a1 1 0 0 1-1.55.83L9.3 13.24a1.5 1.5 0 0 1 0-2.48l8.15-5.39A1 1 0 0 1 19 6.2z"/></svg>`,
  next: `<svg ${F}><rect x="16.8" y="5" width="2.2" height="14" rx="1"/><path d="M5 6.2v11.6a1 1 0 0 0 1.55.83l8.15-5.39a1.5 1.5 0 0 0 0-2.48L6.55 5.37A1 1 0 0 0 5 6.2z"/></svg>`,
  shuffle: `<svg ${S}><path d="M16 3h5v5"/><path d="M4 20 21 3"/><path d="M21 16v5h-5"/><path d="m15 15 6 6"/><path d="M4 4l5 5"/></svg>`,
  repeat: `<svg ${S}><path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/></svg>`,
  repeatOne: `<svg ${S}><path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/><path d="M11 10h1v4"/></svg>`,
  heart: `<svg ${S}><path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.4 12 20 12 20z"/></svg>`,
  heartFilled: `<svg ${F}><path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.4 12 20 12 20z"/></svg>`,
  volume: `<svg ${S}><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>`,
  volumeMute: `<svg ${S}><path d="M11 5 6 9H3v6h3l5 4z"/><path d="m22 9-6 6"/><path d="m16 9 6 6"/></svg>`,
  search: `<svg ${S}><circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/></svg>`,
  back: `<svg ${S}><path d="m15 18-6-6 6-6"/></svg>`,
  forward: `<svg ${S}><path d="m9 18 6-6-6-6"/></svg>`,
  home: `<svg ${S}><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>`,
  library: `<svg ${S}><path d="M4 4v16"/><path d="M9 4v16"/><path d="m14 4 6 16"/></svg>`,
  sidebar: `<svg ${S}><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/></svg>`,
  settings: `<svg ${S}><path d="M4 7h9"/><path d="M17 7h3"/><path d="M4 17h3"/><path d="M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg>`,
  gear: `<svg ${S}><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>`,
  spotify: `<svg ${F}><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm4.6 14.4a.6.6 0 0 1-.9.2c-2.4-1.5-5.3-1.8-8.8-1a.6.6 0 1 1-.3-1.2c3.8-.9 7.1-.5 9.8 1.1.3.2.4.6.2.9zm1.2-2.7a.8.8 0 0 1-1 .3c-2.7-1.7-6.9-2.2-10.2-1.2a.8.8 0 0 1-.4-1.5c3.7-1.1 8.3-.6 11.4 1.4.3.2.4.7.2 1zm.1-2.8C14.7 9 9.4 8.8 6.3 9.7a.9.9 0 1 1-.5-1.8c3.5-1.1 9.4-.9 13.1 1.3a.9.9 0 0 1-1 1.7z"/></svg>`,
  equaliser: `<svg ${S}><path d="M6 4v5M6 13v7M12 4v10M12 18v2M18 4v2M18 10v10"/><circle cx="6" cy="11" r="2"/><circle cx="12" cy="16" r="2"/><circle cx="18" cy="8" r="2"/></svg>`,
  plus: `<svg ${S}><path d="M12 5v14M5 12h14"/></svg>`,
  share: `<svg ${S}><path d="M12 15V4"/><path d="m7.5 8.5 4.5-4.5 4.5 4.5"/><path d="M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7"/></svg>`,
  code: `<svg ${S}><path d="m8 7-5 5 5 5"/><path d="m16 7 5 5-5 5"/></svg>`,
  copy: `<svg ${S}><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>`,
  podcast: `<svg ${S}><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3"/></svg>`,
  book: `<svg ${S}><path d="M4 5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2z"/><path d="M4 20a2 2 0 0 0 2 2h13v-4"/></svg>`,
  link: `<svg ${S}><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>`,
  expand: `<svg ${S}><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>`,
  shrink: `<svg ${S}><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>`,
  miniPlayer: `<svg ${S}><rect x="3" y="5" width="18" height="14" rx="2"/><rect x="12" y="12" width="7" height="5" rx="1" fill="currentColor"/></svg>`,
  tools: `<svg ${S}><circle cx="5" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="19" cy="12" r="1.6" fill="currentColor"/></svg>`,
  image: `<svg ${S}><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/></svg>`,
  tag: `<svg ${S}><path d="M3.5 12.6V4.5a1 1 0 0 1 1-1h8.1a1 1 0 0 1 .7.3l7.4 7.4a1 1 0 0 1 0 1.4l-8.1 8.1a1 1 0 0 1-1.4 0l-7.4-7.4a1 1 0 0 1-.3-.7z"/><circle cx="8.5" cy="8.5" r="1.4" fill="currentColor"/></svg>`,
  devices: `<svg ${S}><rect x="3" y="4" width="11" height="16" rx="2"/><circle cx="8.5" cy="14.5" r="2.5"/><circle cx="8.5" cy="8" r=".8" fill="currentColor"/><rect x="16.5" y="9" width="4.5" height="11" rx="1.3"/></svg>`,
  sparkle: `<svg ${S}><path d="M12 3l1.9 5.6L19.5 10.5l-5.6 1.9L12 18l-1.9-5.6L4.5 10.5l5.6-1.9z"/><path d="M19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/></svg>`,
  download: `<svg ${S}><path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/></svg>`,
  upload: `<svg ${S}><path d="M12 15.5v-11M7 9l5-5 5 5M5 20h14"/></svg>`,
  calendar: `<svg ${S}><rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>`,
  space: `<svg ${S}><rect x="4" y="4" width="7" height="7" rx="1.6"/><rect x="13" y="4" width="7" height="7" rx="1.6"/><rect x="4" y="13" width="7" height="7" rx="1.6"/><rect x="13" y="13" width="7" height="7" rx="1.6"/></svg>`,
  stats: `<svg ${S}><path d="M5 20V11M12 20V4M19 20v-6"/></svg>`,
  swap: `<svg ${S}><path d="M4 8h14l-3-3"/><path d="M20 16H6l3 3"/></svg>`,
  close: `<svg ${S}><path d="M6 6l12 12"/><path d="M18 6 6 18"/></svg>`,
  music: `<svg ${S}><path d="M9 18V6l11-2v12"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>`,
  user: `<svg ${S}><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>`,
  disc: `<svg ${S}><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/></svg>`,
  clock: `<svg ${S}><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`,
  refresh: `<svg ${S}><path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/></svg>`,
  queue: `<svg ${S}><path d="M4 6h11"/><path d="M4 12h11"/><path d="M4 18h7"/><path d="M17 14v6l4-3z" fill="currentColor"/></svg>`,
  lyrics: `<svg ${S}><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3"/></svg>`,
};

function icon(name, extraClass) {
  return h("span", { class: "kfy-icon" + (extraClass ? " " + extraClass : ""), "aria-hidden": "true", html: ICONS[name] || "" });
}

/** A round icon-only button. */
function iconButton(name, label, onClick, extraClass) {
  return h(
    "button",
    { type: "button", class: "kfy-icon-btn" + (extraClass ? " " + extraClass : ""), title: label, "aria-label": label, onClick },
    icon(name)
  );
}

/* ---- Waiting ------------------------------------------------------------- */

/** Resolve once `check()` returns something truthy (polls every `interval` ms). */
function waitFor(check, { timeout = 30000, interval = 100 } = {}) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const tick = () => {
      let result;
      try {
        result = check();
      } catch (_) {
        result = null;
      }
      if (result) return resolve(result);
      if (Date.now() - started > timeout) return reject(new Error("waitFor timed out"));
      setTimeout(tick, interval);
    };
    tick();
  });
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function debounce(fn, ms) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/* ---- Formatting ---------------------------------------------------------- */

/** 83500 -> "1:23" */
function formatTime(ms) {
  if (!Number.isFinite(ms) || ms < 0) ms = 0;
  const total = Math.floor(ms / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, "0");
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}` : `${minutes}:${seconds}`;
}

/** 7_250_000 ms -> "2 hr 1 min" */
function formatLongDuration(ms) {
  const minutes = Math.round(ms / 60000);
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours} hr ${minutes % 60} min` : `${minutes} min`;
}

const formatNumber = (n) => (Number.isFinite(n) ? n.toLocaleString("en-GB") : "");

/** "spotify:image:abc" -> "https://i.scdn.co/image/abc"; URLs pass through. */
function imageUrl(src) {
  if (!src) return "";
  if (src.startsWith("spotify:image:")) return "https://i.scdn.co/image/" + src.slice("spotify:image:".length);
  return src;
}

/**
 * From an images array, pick the smallest one at least `size` px wide.
 * Handles {url, width} (pixel sizes) and {url, label: "small"|"standard"|
 * "large"|"xlarge"} (Spotify's internal size names).
 */
const IMAGE_LABEL_WIDTH = { small: 64, standard: 300, large: 640, xlarge: 1000 };
function pickImage(images, size = 300) {
  if (!Array.isArray(images) || !images.length) return "";
  const widthOf = (i) => i.width || i.maxWidth || IMAGE_LABEL_WIDTH[i.label] || 0;
  const sorted = images.filter((i) => i && i.url).sort((a, b) => widthOf(a) - widthOf(b));
  const fit = sorted.find((i) => widthOf(i) >= size) || sorted[sorted.length - 1];
  return fit ? imageUrl(fit.url) : "";
}

/** Playlist descriptions contain HTML: turn them into plain text safely. */
function htmlToText(html) {
  if (!html) return "";
  return new DOMParser().parseFromString(html, "text/html").body.textContent || "";
}

/** "spotify:album:abc" -> { type: "album", id: "abc" } (or null). */
function parseUri(uri) {
  if (typeof uri !== "string" || !uri.startsWith("spotify:")) return null;
  const parts = uri.split(":");
  if (parts[1] === "user" && parts[3] === "collection") return { type: "collection", id: parts[2] };
  if (parts[1] === "user" && parts[3] === "playlist") return { type: "playlist", id: parts[4] };
  return { type: parts[1], id: parts[2] };
}

function greeting() {
  const hour = new Date().getHours();
  if (hour < 5) return "Good night";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}
