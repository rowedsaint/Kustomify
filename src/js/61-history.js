/* ==========================================================================
 * 61-history.js
 * --------------------------------------------------------------------------
 * Your listening history, kept only on this computer, for the stats on
 * the home screen and the Stats page.
 *
 * Spotify doesn't let apps read your listening stats, so Kustomify counts
 * them itself from the moment it's installed: a song counts as played
 * once you've listened to it for 30 seconds (or to the end of a shorter
 * one). Switch it off, or clear it, in Settings > Listening stats.
 *
 *   History.stats("month") -> { plays, minutes, songs: [...], artists: [...] }
 *   History.onChange(fn)    called after each counted play
 * ========================================================================== */

const History = (() => {
  const STORAGE_KEY = "kustomify:history:v1";
  const MAX_PLAYS = 8000; // oldest plays are dropped after this
  const MIN_LISTEN_MS = 30000;
  const TICK_MS = 2000;
  const PERIOD_DAYS = { week: 7, month: 30, year: 365, all: Infinity };

  // Each play: { u: uri, n: name, a: artist, au: artist uri, i: image, al: album uri, t: when, ms: listened }
  let plays = load();
  let current = null; // the song being listened to now
  const listeners = new Set();

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      return Array.isArray(saved) ? saved : [];
    } catch (_) {
      return [];
    }
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(plays));
    } catch (err) {
      // Out of space: keep the newer half and try once more.
      plays = plays.slice(-Math.floor(plays.length / 2));
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(plays));
      } catch (_) {
        warn("Couldn't save the listening history", err);
      }
    }
  }

  /** Counts the song that just ended, if it was listened to long enough. */
  function finish() {
    if (!current) return;
    const done = current;
    current = null;
    const enough = done.ms >= Math.min(MIN_LISTEN_MS, Math.max(5000, done.duration * 0.8 || MIN_LISTEN_MS));
    if (!enough || Settings.get("history.keep") === false) return;
    plays.push({ u: done.uri, n: done.name, a: done.artist, au: done.artistUri, i: done.image, al: done.albumUri, t: done.start, ms: Math.round(done.ms) });
    if (plays.length > MAX_PLAYS) plays = plays.slice(-MAX_PLAYS);
    save();
    listeners.forEach((fn) => fn());
  }

  function begin() {
    const t = Player.track();
    if (!t || !t.uri || !/^spotify:(track|episode|local):/.test(t.uri)) return;
    const artist = t.artists.find((a) => a.name) || {};
    current = {
      uri: t.uri,
      name: t.name,
      artist: artist.name || "",
      artistUri: artist.uri || null,
      image: t.image || "",
      albumUri: t.albumUri,
      start: Date.now(),
      duration: Player.duration(),
      ms: 0,
    };
  }

  let lastTick = Date.now();
  function tick() {
    const now = Date.now();
    const step = now - lastTick;
    lastTick = now;
    if (!current) return begin();
    const t = Player.track();
    if (!t || t.uri !== current.uri) {
      finish();
      return begin();
    }
    if (Player.isPlaying() && step < TICK_MS * 3) current.ms += step;
  }

  /** Top songs, top artists and totals for a period. */
  function stats(period = "month") {
    const since = Date.now() - (PERIOD_DAYS[period] || PERIOD_DAYS.month) * 86400000;
    const inPeriod = plays.filter((p) => p.t >= since);
    const count = (keyOf, make) => {
      const map = new Map();
      for (const p of inPeriod) {
        const key = keyOf(p);
        if (!key) continue;
        const hit = map.get(key) || { ...make(p), plays: 0, ms: 0 };
        hit.plays++;
        hit.ms += p.ms;
        map.set(key, hit);
      }
      return [...map.values()].sort((a, b) => b.plays - a.plays || b.ms - a.ms);
    };
    return {
      plays: inPeriod.length,
      minutes: Math.round(inPeriod.reduce((sum, p) => sum + p.ms, 0) / 60000),
      songs: count(
        (p) => p.u,
        (p) => ({ type: "track", uri: p.u, name: p.n, artists: [{ name: p.a, uri: p.au }], image: p.i, album: p.al ? { uri: p.al, image: p.i } : null })
      ),
      artists: count(
        (p) => p.au || p.a,
        (p) => ({ type: "artist", uri: p.au, name: p.a, image: p.i })
      ),
      since: plays.length ? plays[0].t : null,
    };
  }

  return {
    start() {
      setInterval(tick, TICK_MS);
      Player.on("songchange", tick);
    },
    stats,
    /** Songs played lately, newest first, each song once. */
    recent(limit = 20) {
      const seen = new Set();
      const out = [];
      for (let i = plays.length - 1; i >= 0 && out.length < limit; i--) {
        const p = plays[i];
        if (seen.has(p.u)) continue;
        seen.add(p.u);
        out.push(p);
      }
      return out;
    },
    clear() {
      plays = [];
      save();
      listeners.forEach((fn) => fn());
    },
    count: () => plays.length,
    /** Every play (oldest first), as copies: { u, n, a, au, i, al, t, ms }. */
    all: () => plays.map((p) => ({ ...p })),
    /** For backups: replaces the history with a saved one. */
    import(list) {
      if (!Array.isArray(list)) return;
      plays = list.filter((p) => p && p.u && p.t).slice(-MAX_PLAYS);
      save();
      listeners.forEach((fn) => fn());
    },
    onChange: (fn) => listeners.add(fn),
    PERIOD_LABELS: { week: "This week", month: "This month", year: "This year", all: "All time" },
  };
})();
