/* ==========================================================================
 * 10-settings.js
 * --------------------------------------------------------------------------
 * User settings, saved in Spotify's localStorage so they survive restarts.
 *
 *   Settings.get()                         -> whole settings object
 *   Settings.get("appearance.accent")      -> one value
 *   Settings.set("appearance.accent", "#ff6b9a")
 *   Settings.onChange((path, value) => { ... })
 *   Settings.reset()
 *
 * To add a setting: give it a default below, add a control for it in
 * 80-settings-panel.js, and use it (usually in 45-theme.js).
 * ========================================================================== */

const DEFAULT_SETTINGS = {
  // false = show Spotify's original interface instead (Ctrl+Shift+K).
  enabled: true,

  library: {
    collapsed: false, // slim icon-only strip
    filter: "all",    // "all" | "playlist" | "album" | "artist"
  },

  lyrics: {
    open: false,         // lyrics panel next to the Now Playing card (home screen)
    size: "medium",      // "small" | "medium" | "large"
    align: "left",       // "left" | "center"
    karaoke: true,       // light up word by word (false = whole line at once)
    blur: true,          // blur lines away from the one being sung
    highlight: "white",  // "white" | "accent" | "custom": colour of the sung words
    highlightColour: "#ffd93d", // used when highlight is "custom"
  },

  // Keyboard shortcuts, changeable in the settings window. "" = none.
  // Names: Ctrl / Alt / Shift + a key, e.g. "Ctrl+Shift+K", "Alt+Left", "Space".
  shortcuts: {
    toggleView: "Ctrl+Shift+K",
    search: "Ctrl+K",
    lyrics: "Ctrl+Shift+L",
    queue: "Ctrl+Shift+Q",
    sound: "Ctrl+Shift+E",
    library: "Ctrl+B",
    home: "Alt+H",
    settings: "Ctrl+,",
    back: "Alt+Left",
    forward: "Alt+Right",
    playPause: "Space",
    next: "Ctrl+Right",
    previous: "Ctrl+Left",
    seekForward: "Shift+Right",
    seekBack: "Shift+Left",
    volumeUp: "Ctrl+Up",
    volumeDown: "Ctrl+Down",
    mute: "Ctrl+M",
    like: "Alt+Shift+B",
    shuffle: "Ctrl+S",
    repeat: "Ctrl+R",
  },

  // Sound panel (66-sound.js). The equaliser itself is saved by Spotify.
  sound: {
    speed: 1,            // playback speed, 0.5 to 2
    keepSpeed: true,     // set the speed again on every new song
    presets: [],         // your own equaliser presets: [{ name, gains: [6 numbers] }]
  },

  search: {
    recent: [], // songs, artists, albums and playlists opened from search results
  },

  nowPlaying: {
    // Where the player sits:
    //   "card"   big card on the home screen, slim bar under search elsewhere
    //   "top"    slim bar under the search bar on every page
    //   "bottom" full-width bar along the bottom, like Spotify's own
    place: "card",
    // Look of the big card: an id from NP_STYLES in 45-theme.js
    style: "classic",
    size: "medium",      // big card on the home screen: "small" | "medium" | "large"
    showVolume: true,
    // Buttons on the player; false hides one.
    parts: {
      shuffleRepeat: true,
      like: true,
      lyrics: true,
      queue: true,
      sound: true,
      times: true,
    },
  },

  // Extras on the home screen, each on or off (67-home.js).
  home: {
    search: true,        // search bar on the home screen
    greeting: true,      // "Good evening, name"
    clock: true,         // time and date under the greeting
    upNext: true,        // the next song, in a panel beside the player
    suggestions: true,   // more songs by the artist playing now
    visualiser: false,   // moving bars under the big card
    visualiserStyle: "bars", // "bars" | "mirror" | "dots" | "wave"
  },

  appearance: {
    accent: "#9d8cff",
    accentFromArt: false, // true = accent follows the current album's colours
    panelTint: "#101014", // colour of the glass panels (library, card, search)
    titlebar: "glass",    // "glass" | "clear" | "dark": the bar along the top

    background: "artwork", // "artwork" | "solid" | "gradient" | "image"
    artworkDim: 0.5,  // "artwork" = blurred cover of the current song
    artworkBlur: 70,
    solidColour: "#111114",
    gradientFrom: "#1d1733",
    gradientTo: "#0b1a22",
    gradientAngle: 135,
    gradientAnimated: false,
    imageUrl: "",   // web address or an uploaded picture (data URL)
    imageDim: 0.55, // 0 = full brightness, 1 = black
    imageBlur: 0,   // px

    artworkSaturation: 1.3, // "Colour boost" for the album-art background
    panelOpacity: 0.5,  // how solid the library, card and search bar are (0 = clear glass)

    radius: 16,       // corner roundness in px
    font: "spotify",  // key of FONTS in 45-theme.js
    animations: true, // false = no transitions or moving effects
  },
};

const Settings = (() => {
  // v3: new home layout and album-art background (older settings are not carried over).
  const STORAGE_KEY = "kustomify:settings:v3";
  const listeners = new Set();

  const clone = (obj) => JSON.parse(JSON.stringify(obj));
  const isPlainObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

  /** Deep-merge saved values over defaults, so new settings get defaults. */
  function merge(defaults, saved) {
    const out = clone(defaults);
    if (!isPlainObject(saved)) return out;
    for (const key of Object.keys(saved)) {
      out[key] = isPlainObject(out[key]) ? merge(out[key], saved[key]) : saved[key];
    }
    return out;
  }

  function load() {
    try {
      return merge(DEFAULT_SETTINGS, JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}"));
    } catch (err) {
      console.warn("[Kustomify] Could not read settings, using defaults.", err);
      return clone(DEFAULT_SETTINGS);
    }
  }

  let state = load();

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (err) {
      // Usually: an uploaded background picture is too big for storage.
      console.warn("[Kustomify] Could not save settings.", err);
      return false;
    }
  }

  function notify(path, value) {
    for (const fn of listeners) {
      try {
        fn(path, value);
      } catch (err) {
        console.error("[Kustomify] settings listener failed", err);
      }
    }
  }

  return {
    get(path) {
      if (!path) return state;
      return path.split(".").reduce((obj, key) => (obj == null ? undefined : obj[key]), state);
    },

    /** Returns false if the value could not be saved (it still applies until restart). */
    set(path, value) {
      const keys = path.split(".");
      const last = keys.pop();
      let target = state;
      for (const key of keys) {
        if (!isPlainObject(target[key])) target[key] = {};
        target = target[key];
      }
      if (target[last] === value) return true;
      target[last] = value;
      const saved = save();
      notify(path, value);
      return saved;
    },

    reset() {
      state = clone(DEFAULT_SETTINGS);
      save();
      notify("*", state);
    },

    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
})();
