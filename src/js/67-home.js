/* ==========================================================================
 * 67-home.js
 * --------------------------------------------------------------------------
 * Extras on the home screen, each switched on or off in Settings > Home
 * screen:
 *
 *   Greeting      "Good evening, <name>" above the search bar
 *   Clock         the time and date under the greeting
 *   Up next       the next song, in a glass panel beside the player
 *   More by ...   other popular songs by the artist playing now
 *   Visualiser    moving bars under the big card. When Spotify has its
 *                 beat analysis for the song, the bars follow the music
 *                 (loudness and notes); otherwise they just dance.
 * ========================================================================== */

const Home = (() => {
  const MORE_COUNT = 5; // songs under "More by ..."
  const VIZ_BARS = 28;

  let greetingEl, timeEl, dateEl, side, upNextEl, moreEl, viz;
  let userName = "";

  /* ---- Greeting and clock ---------------------------------------------------- */

  function greetingFor(hour) {
    if (hour < 5) return "Up late";
    if (hour < 12) return "Good morning";
    if (hour < 18) return "Good afternoon";
    return "Good evening";
  }

  function tickClock() {
    const now = new Date();
    greetingEl.textContent = userName ? `${greetingFor(now.getHours())}, ${userName}` : greetingFor(now.getHours());
    timeEl.textContent = now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    dateEl.textContent = now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  }

  function buildGreeting() {
    greetingEl = h("h1", { class: "kfy-greet__hello" });
    timeEl = h("span", { class: "kfy-greet__time" });
    dateEl = h("span", { class: "kfy-greet__date" });
    return h("div", { class: "kfy-greet" }, greetingEl, h("div", { class: "kfy-greet__clock" }, timeEl, h("span", { class: "kfy-greet__dot" }, "\u00B7"), dateEl));
  }

  /* ---- Side panel: up next and more by the artist --------------------------- */

  function songRow(item, onPlay, extra) {
    const artists = (item.artists || []).map((a) => a.name).join(", ");
    return h(
      "li",
      { class: "kfy-side__item", role: "button", tabindex: "0", title: `Play ${item.name}`, onClick: onPlay, onKeydown: (e) => e.key === "Enter" && onPlay() },
      h("div", { class: "kfy-side__art-wrap" }, Artwork(item.image || (item.album && item.album.image), "track", "kfy-side__art"), icon("play", "kfy-side__play")),
      h("div", { class: "kfy-side__text" }, h("span", { class: "kfy-side__name" }, item.name), h("span", { class: "kfy-side__sub" }, extra || artists)),
      item.durationMs ? h("span", { class: "kfy-side__time" }, formatTime(item.durationMs)) : null
    );
  }

  function renderUpNext() {
    if (!upNextEl) return;
    let q = { queued: [], nextUp: [] };
    try {
      q = Player.queue();
    } catch (_) {
      /* no queue yet */
    }
    const next = q.queued[0] || q.nextUp[0];
    setChildren(
      upNextEl,
      h("h3", { class: "kfy-side__head" }, "Up next"),
      next
        ? h("ul", { class: "kfy-side__list" }, songRow(next, () => Player.skipTo(next).catch(() => States.toast("Couldn't play that song."))))
        : h("p", { class: "kfy-side__empty" }, "Nothing after this song.")
    );
  }

  const artistCache = new Map(); // artist id -> promise of top tracks
  let moreFor = null; // artist uri the "More by" list is for

  async function renderMore() {
    if (!moreEl) return;
    const t = Player.track();
    const artist = t && t.artists.find((a) => a.uri && a.uri.startsWith("spotify:artist:"));
    if (!artist) {
      moreFor = null;
      moreEl.hidden = true;
      return;
    }
    if (moreFor === artist.uri + t.uri) return;
    moreFor = artist.uri + t.uri;
    const id = artist.uri.split(":")[2];
    if (!artistCache.has(id)) artistCache.set(id, Api.artist(id).then((a) => a.topTracks));
    setChildren(moreEl, h("h3", { class: "kfy-side__head" }, `More by ${artist.name}`), h("p", { class: "kfy-side__empty" }, "Loading\u2026"));
    moreEl.hidden = false;
    try {
      const tracks = (await artistCache.get(id)).filter((x) => x.uri !== t.uri).slice(0, MORE_COUNT);
      if (moreFor !== artist.uri + t.uri) return; // the song changed meanwhile
      if (!tracks.length) {
        moreEl.hidden = true;
        return;
      }
      setChildren(
        moreEl,
        h("h3", { class: "kfy-side__head" }, `More by ${artist.name}`),
        h(
          "ul",
          { class: "kfy-side__list" },
          tracks.map((x) =>
            songRow(x, () => Player.playContext(artist.uri, x.uri).catch((err) => States.toast(`Couldn't play: ${err.message}`)), x.album && x.album.name)
          )
        )
      );
    } catch (err) {
      warn("Couldn't load more songs by the artist", err);
      artistCache.delete(id);
      moreEl.hidden = true;
    }
  }

  function buildSide() {
    upNextEl = h("section", { class: "kfy-side__section" });
    moreEl = h("section", { class: "kfy-side__section", hidden: true });
    return h("aside", { class: "kfy-side", "aria-label": "Up next and suggestions" }, upNextEl, moreEl);
  }

  /* ---- Visualiser ------------------------------------------------------------ */

  const analysis = { uri: null, segments: null };
  let vizFrame = 0;
  const levels = new Array(VIZ_BARS).fill(0.2);

  /** Asks Spotify for the song's beat analysis (may not exist). */
  async function loadAnalysis(uri) {
    analysis.uri = uri;
    analysis.segments = null;
    viz.classList.remove("is-live");
    if (!uri || !uri.startsWith("spotify:track:") || typeof Spicetify.getAudioData !== "function") return;
    try {
      const data = await Spicetify.getAudioData(uri);
      if (analysis.uri !== uri) return;
      if (data && Array.isArray(data.segments) && data.segments.length) {
        analysis.segments = data.segments;
        viz.classList.add("is-live");
      }
    } catch (_) {
      /* no analysis for this song: the bars just dance */
    }
  }

  /** The analysis segment playing at this second (binary search). */
  function segmentAt(seconds) {
    const list = analysis.segments;
    let lo = 0;
    let hi = list.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (list[mid].start <= seconds) lo = mid;
      else hi = mid - 1;
    }
    return list[lo];
  }

  /** Hands the bars back to the stylesheet (they settle down when paused). */
  function resetBars() {
    for (const bar of viz.children) bar.style.removeProperty("--h");
  }

  function vizLoop() {
    vizFrame = 0;
    if (!vizShouldRun()) return resetBars();
    const seg = segmentAt(Player.progress() / 1000);
    const loud = clamp(((seg.loudness_max || -60) + 40) / 40, 0, 1);
    const pitches = seg.pitches || [];
    const bars = viz.children;
    for (let i = 0; i < VIZ_BARS; i++) {
      // Spread Spotify's 12 notes over the bars, mirrored from the middle.
      const p = pitches[Math.floor((Math.abs(i - VIZ_BARS / 2) / (VIZ_BARS / 2)) * 11.99)] || 0;
      const target = 0.12 + 0.88 * loud * (0.35 + 0.65 * p);
      levels[i] = levels[i] * 0.55 + target * 0.45; // smooth the movement
      bars[i].style.setProperty("--h", levels[i].toFixed(3));
    }
    vizFrame = requestAnimationFrame(vizLoop);
  }

  const vizShouldRun = () =>
    !!analysis.segments && Settings.get("home.visualiser") && Shell.element().classList.contains("is-np-big") && Player.isPlaying() && !document.hidden;

  function startViz() {
    if (vizFrame) return;
    if (vizShouldRun()) vizFrame = requestAnimationFrame(vizLoop);
    else resetBars();
  }

  /* ---- Showing and hiding ------------------------------------------------------ */

  function applySettings() {
    const s = Settings.get("home");
    const app = Shell.element();
    greetingEl.parentNode.hidden = !s.greeting && !s.clock;
    greetingEl.hidden = !s.greeting;
    timeEl.parentNode.hidden = !s.clock;
    upNextEl.hidden = !s.upNext;
    app.classList.toggle("has-side", !!(s.upNext || s.suggestions));
    app.classList.toggle("has-greeting", !!(s.greeting || s.clock));
    if (s.suggestions) renderMore();
    else moreEl.hidden = true;
    if (s.upNext) renderUpNext();
    if (s.visualiser && Player.track() && analysis.uri !== Player.track().uri) loadAnalysis(Player.track().uri);
    startViz();
  }

  return {
    mount({ greeting, side: sideSlot }) {
      greeting.append(buildGreeting());
      side = buildSide();
      sideSlot.append(side);

      viz = h("div", { class: "kfy-viz", "aria-hidden": "true" }, Array.from({ length: VIZ_BARS }, (_, i) => h("i", { style: { animationDelay: `${-i * 97}ms` } })));
      NowPlaying.element().append(viz);

      Api.me()
        .then((me) => {
          userName = (me.name || "").split(" ")[0];
          tickClock();
        })
        .catch(() => {});
      tickClock();
      setInterval(tickClock, 15000);

      Player.onQueue(() => Settings.get("home.upNext") && renderUpNext());
      Player.on("songchange", () => {
        if (Settings.get("home.suggestions")) renderMore();
        if (Settings.get("home.visualiser")) loadAnalysis(Player.track() && Player.track().uri).then(startViz);
      });
      Player.on("onplaypause", () => setTimeout(startViz, 50));
      Router.onChange(() => setTimeout(startViz, 50));
      document.addEventListener("visibilitychange", startViz);
      Settings.onChange((path) => (path === "*" || path.startsWith("home.")) && applySettings());
      applySettings();
    },
  };
})();
