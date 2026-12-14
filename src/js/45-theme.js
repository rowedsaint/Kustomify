/* ==========================================================================
 * 45-theme.js
 * --------------------------------------------------------------------------
 * Turns the "appearance" settings into CSS variables on #kfy-app, which
 * user.css uses everywhere:
 *   --kfy-accent, --kfy-accent-rgb, --kfy-radius, --kfy-font,
 *   --kfy-bg-solid, --kfy-grad-from/to/angle, --kfy-bg-image/dim/blur
 * plus data-bg="solid|gradient|image" for the background type.
 * ========================================================================== */

const FONTS = {
  spotify: { label: "Spotify (default)", stack: 'var(--encore-body-font-stack, "SpotifyMixUI", "CircularSp", "Segoe UI", sans-serif)' },
  system: { label: "Segoe UI (Windows)", stack: '"Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif' },
  arial: { label: "Arial", stack: "Arial, Helvetica, sans-serif" },
  serif: { label: "Georgia (serif)", stack: 'Georgia, "Times New Roman", serif' },
  mono: { label: "Cascadia (monospace)", stack: '"Cascadia Code", Consolas, monospace' },
};

const ACCENT_PRESETS = ["#9d8cff", "#5b7cff", "#4cc2ff", "#2ee6c5", "#1ed760", "#b8e986", "#ffd93d", "#ffb547", "#ff7a59", "#ff6b9a", "#d66bff", "#f4f4f6"];

const GRADIENT_PRESETS = [
  ["#1d1733", "#0b1a22"],
  ["#2b0f1f", "#10162b"],
  ["#0f2027", "#2c5364"],
  ["#232526", "#414345"],
  ["#3a1c71", "#d76d77"],
  ["#0b3d2e", "#0a1416"],
  ["#41295a", "#2f0743"],
  ["#1f1c2c", "#928dab"],
  ["#5f2c82", "#49a09d"],
  ["#4b134f", "#c94b4b"],
  ["#000428", "#004e92"],
  ["#3e5151", "#decba4"],
];

/**
 * "Quick looks": one-click combinations of settings, shown at the top of
 * the settings window. Each only sets the values listed; everything else
 * stays as it is.
 */
const LOOKS = [
  { name: "Album glow", values: { background: "artwork", artworkDim: 0.45, artworkBlur: 70, artworkSaturation: 1.7, panelOpacity: 0.4 } },
  { name: "Frosted", values: { background: "artwork", artworkDim: 0.25, artworkBlur: 110, artworkSaturation: 1.2, panelOpacity: 0.22 } },
  { name: "Midnight", values: { background: "solid", solidColour: "#09090c", accent: "#9d8cff", panelOpacity: 0.75 } },
  { name: "Sunset", values: { background: "gradient", gradientFrom: "#3a1029", gradientTo: "#1a1030", gradientAngle: 160, gradientAnimated: true, accent: "#ffb547", panelOpacity: 0.45 } },
  { name: "Ocean", values: { background: "gradient", gradientFrom: "#0f2027", gradientTo: "#2c5364", gradientAngle: 135, gradientAnimated: true, accent: "#4cc2ff", panelOpacity: 0.45 } },
  { name: "Forest", values: { background: "gradient", gradientFrom: "#0b1f14", gradientTo: "#1d2b12", gradientAngle: 120, gradientAnimated: false, accent: "#1ed760", panelOpacity: 0.5 } },
];

/** Looks for the big player on the home screen (styles in user.css). */
const NP_STYLES = [
  { id: "classic", name: "Classic", hint: "Card with the cover on top" },
  { id: "vinyl", name: "Vinyl", hint: "A record that spins while playing" },
  { id: "minimal", name: "Minimal", hint: "No card, just cover and controls" },
  { id: "cover", name: "Cover", hint: "Controls over the full cover" },
  { id: "ambient", name: "Ambient", hint: "The cover glows in its own colours" },
  { id: "glass", name: "Glass", hint: "Extra frosted, softly lit" },
  { id: "record", name: "Just the record", hint: "A spinning record and tonearm, no card" },
  { id: "cd", name: "CD", hint: "A shiny disc that spins while playing" },
  { id: "floating", name: "Floating", hint: "The cover hovers gently, no card" },
  { id: "polaroid", name: "Polaroid", hint: "An instant photo of the cover" },
  { id: "split", name: "Split", hint: "Wide: cover left, controls right" },
  { id: "neon", name: "Neon", hint: "Glowing outline in your accent colour" },
];

/** Where the player sits (Settings > Now Playing > Position). */
const NP_PLACES = ["card", "top", "bottom"];

/** Buttons on the player that can be hidden (settings key -> CSS class on #kfy-app). */
const NP_PARTS = {
  shuffleRepeat: "kfy-np-no-shuffle",
  like: "kfy-np-no-like",
  lyrics: "kfy-np-no-lyrics",
  queue: "kfy-np-no-queue",
  sound: "kfy-np-no-sound",
  times: "kfy-np-no-times",
  fullscreen: "kfy-np-no-fullscreen",
  miniPlayer: "kfy-np-no-mini",
  devices: "kfy-np-no-devices",
};

const LYRICS_SIZES = { small: 0.8, medium: 1, large: 1.25 };
const CARD_SIZES = { small: 320, medium: 380, large: 460 };

const Theme = (() => {
  function hexToRgb(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || "");
    if (!m) return "157, 140, 255";
    const n = parseInt(m[1], 16);
    return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
  }

  function apply(app) {
    if (!app) return;
    const a = Settings.get("appearance");
    const set = (name, value) => app.style.setProperty(name, value);

    const accent = a.accentFromArt && artAccent ? artAccent : a.accent;
    set("--kfy-accent", accent);
    set("--kfy-accent-rgb", hexToRgb(accent));
    set("--kfy-radius", `${clamp(Number(a.radius) || 0, 0, 32)}px`);
    set("--kfy-font", (FONTS[a.font] || FONTS.spotify).stack);

    app.dataset.bg = a.background;
    set("--kfy-art-dim", String(clamp(Number(a.artworkDim) || 0, 0, 1)));
    set("--kfy-art-blur", `${clamp(Number(a.artworkBlur) || 0, 0, 120)}px`);
    set("--kfy-bg-solid", a.solidColour);
    set("--kfy-grad-from", a.gradientFrom);
    set("--kfy-grad-to", a.gradientTo);
    set("--kfy-grad-angle", `${Number(a.gradientAngle) || 0}deg`);
    app.classList.toggle("kfy-bg-animated", !!a.gradientAnimated);
    set("--kfy-bg-image", a.imageUrl ? `url(${JSON.stringify(a.imageUrl)})` : "none");
    set("--kfy-bg-dim", String(clamp(Number(a.imageDim) || 0, 0, 1)));
    set("--kfy-bg-blur", `${clamp(Number(a.imageBlur) || 0, 0, 40)}px`);
    set("--kfy-art-sat", String(clamp(Number(a.artworkSaturation) || 1, 0.5, 3)));

    // A playlist's own wallpaper (74-playlist-tools.js) wins over the background.
    if (wallpaper) {
      const p = Settings.get("playlists");
      app.dataset.bg = "image";
      set("--kfy-bg-image", `url(${JSON.stringify(wallpaper)})`);
      set("--kfy-bg-dim", String(clamp(Number(p.wallpaperDim) || 0, 0, 1)));
      set("--kfy-bg-blur", `${clamp(Number(p.wallpaperBlur) || 0, 0, 40)}px`);
    }

    // Panel transparency: the library, card, search bar and menus.
    const solid = clamp(Number(a.panelOpacity), 0, 0.95);
    const tint = hexToRgb(a.panelTint || "#101014");
    set("--kfy-surface", `rgba(${tint}, ${solid})`);
    set("--kfy-surface-strong", `rgba(${tint}, ${clamp(solid + 0.28, 0, 0.97)})`);
    app.classList.toggle("kfy-no-motion", a.animations === false);
    app.classList.toggle("kfy-compact", !!a.compact); // smaller library, tighter lists
    const menus = Settings.get("menus") || {};
    app.dataset.dots = menus.enabled === false ? "off" : ["hover", "always", "off"].includes(menus.dots) ? menus.dots : "hover"; // the \u22EF button on songs
    app.dataset.titlebar = ["glass", "clear", "dark"].includes(a.titlebar) ? a.titlebar : "glass";

    // Now Playing card
    const np = Settings.get("nowPlaying");
    set("--kfy-card-max", `${CARD_SIZES[np.size] || CARD_SIZES.medium}px`);
    app.dataset.npStyle = NP_STYLES.some((s) => s.id === np.style) ? np.style : "classic";
    app.classList.toggle("kfy-hide-volume", np.showVolume === false);
    app.dataset.npPlace = NP_PLACES.includes(np.place) ? np.place : "card";
    const parts = np.parts || {};
    Object.entries(NP_PARTS).forEach(([key, cls]) => app.classList.toggle(cls, parts[key] === false));

    // Home screen extras
    const home = Settings.get("home");
    app.classList.toggle("kfy-home-no-search", home.search === false);
    app.dataset.viz = home.visualiser ? home.visualiserStyle || "bars" : "off";

    // Lyrics
    const ly = Settings.get("lyrics");
    set("--kfy-ly-scale", String(LYRICS_SIZES[ly.size] || 1));
    const highlight = { accent: hexToRgb(accent), custom: hexToRgb(ly.highlightColour) }[ly.highlight];
    set("--kfy-ly-hi", highlight || "255, 255, 255");
    app.dataset.lyAlign = ly.align === "center" ? "center" : "left";
    app.classList.toggle("kfy-ly-lines", ly.karaoke === false);
    app.classList.toggle("kfy-ly-noblur", ly.blur === false);
    app.classList.toggle("kfy-ly-singalong", !!ly.singAlong); // lines hidden until they're sung
  }

  /* ---- Colours from album art ---------------------------------------------- */

  let artAccent = null; // accent taken from the current cover ("Match album art")
  let artFor = null;

  /** Makes a colour bright and vivid enough to read on a dark background. */
  function readable(hex) {
    const n = parseInt(hex.slice(1), 16);
    let [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    const max = Math.max(r, g, b, 1);
    if (max < 170) {
      const k = 170 / max;
      [r, g, b] = [r, g, b].map((x) => Math.min(255, Math.round(x * k)));
    }
    return "#" + [r, g, b].map((x) => x.toString(16).padStart(2, "0")).join("");
  }

  /** Average colour of a picture, used when Spotify's colour service isn't available. */
  function sampleImage(url) {
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = canvas.height = 16;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, 16, 16);
          const d = ctx.getImageData(0, 0, 16, 16).data;
          let best = null, bestScore = -1;
          for (let i = 0; i < d.length; i += 4) {
            const max = Math.max(d[i], d[i + 1], d[i + 2]), min = Math.min(d[i], d[i + 1], d[i + 2]);
            const score = (max - min) * 2 + max; // prefer colourful, then bright
            if (score > bestScore) (bestScore = score), (best = [d[i], d[i + 1], d[i + 2]]);
          }
          resolve(best ? "#" + best.map((x) => x.toString(16).padStart(2, "0")).join("") : null);
        } catch (_) {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = url;
    });
  }

  /** The main colour of the current song's cover, or null. */
  async function artColour() {
    const t = Player.track();
    if (!t) return null;
    try {
      if (typeof Spicetify.colorExtractor === "function" && t.uri) {
        const c = await Spicetify.colorExtractor(t.uri);
        const pick = c && (c.LIGHT_VIBRANT || c.VIBRANT_NON_ALARMING || c.VIBRANT || c.PROMINENT);
        if (pick && /^#[0-9a-f]{6}$/i.test(pick)) return readable(pick.toLowerCase());
      }
    } catch (_) {
      /* fall back to reading the picture */
    }
    const sampled = t.image ? await sampleImage(t.image) : null;
    return sampled ? readable(sampled) : null;
  }

  /** Called on every song change; updates the album-art accent if it's on. */
  async function trackChanged() {
    if (!Settings.get("appearance.accentFromArt")) return;
    const t = Player.track();
    const uri = t && t.uri;
    if (uri === artFor) return;
    artFor = uri;
    const colour = await artColour();
    if (artFor !== uri) return; // the song changed again meanwhile
    artAccent = colour;
    apply(document.getElementById("kfy-app"));
  }

  Settings.onChange((path) => {
    if (path === "appearance.accentFromArt" || path === "*") {
      artFor = null;
      trackChanged();
    }
  });

  /** Applies one of LOOKS. */
  function applyLook(look) {
    for (const [key, value] of Object.entries(look.values)) Settings.set(`appearance.${key}`, value);
  }

  /** Shrink a picked image file to at most `maxSize` px and return a data URL. */
  function fileToDataUrl(file, maxSize = 1920) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(reader.error);
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("That file is not a picture Kustomify can read."));
        img.onload = () => {
          const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
          const canvas = document.createElement("canvas");
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL("image/jpeg", 0.85));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  /**
   * "Album art" background: cross-fade to the new cover. Two layers take
   * turns so the change is smooth instead of flashing.
   */
  let artworkUrl = null;
  function setArtwork(url) {
    const app = document.getElementById("kfy-app");
    if (!app || url === artworkUrl) return;
    artworkUrl = url;
    const layers = app.querySelectorAll(".kfy-bg__art");
    if (layers.length < 2) return;
    const [front, back] = layers[0].classList.contains("is-shown") ? [layers[1], layers[0]] : [layers[0], layers[1]];
    if (!url) {
      front.classList.remove("is-shown");
      back.classList.remove("is-shown");
      return;
    }
    const img = new Image();
    img.onload = () => {
      if (artworkUrl !== url) return; // a newer song already took over
      front.style.backgroundImage = `url(${JSON.stringify(url)})`;
      front.classList.add("is-shown");
      back.classList.remove("is-shown");
    };
    img.src = url;
  }

  /** Shows a playlist's wallpaper instead of the background (null = none). */
  let wallpaper = null;
  function setWallpaper(url) {
    if ((url || null) === wallpaper) return;
    wallpaper = url || null;
    apply(document.getElementById("kfy-app"));
  }

  return { apply, applyLook, fileToDataUrl, setArtwork, artColour, trackChanged, setWallpaper };
})();
