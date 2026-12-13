/* ==========================================================================
 * 62-lyrics.js
 * --------------------------------------------------------------------------
 * The lyrics panel that sits next to the big Now Playing card on the home
 * screen. Turn it on and off with the microphone button or Ctrl+Shift+L;
 * the choice is remembered (setting "lyrics.open").
 *
 * The look:
 *   - The line being sung is bright and full-size; other lines shrink
 *     slightly and get dimmer and blurrier the further away they are.
 *   - Inside the current line each word lights up as it's sung (karaoke).
 *     Spotify only gives a start time per line, so word timing is
 *     estimated from word length.
 *   - Instrumental breaks show three dots that fill up and "breathe".
 *   - The current line glides to the middle; the panel fades out at the
 *     top and bottom edges.
 *
 * Click a line to jump to it. Right-click a line to copy it, or to make a
 * picture of it to share (62-lyric-card.js). Scroll freely; following
 * resumes after a few seconds.
 *
 * Extras (Settings > Lyrics):
 *   Translate       a translation under each line (Spotify's own when it
 *                   has one, otherwise Google Translate)
 *   Sing from memory  lines stay hidden until they're sung
 *
 * Lyrics always start at the top. The current line stays about a third of
 * the way down; the lyrics only start moving once the singing gets there.
 * Like Spotify, a notice says when lyrics aren't synced to the song (they
 * can't follow along), and a message says when there are no lyrics.
 * ========================================================================== */

const Lyrics = (() => {
  const GAP_MIN_MS = 3000;     // breaks shorter than this get no dots
  const MS_PER_CHAR = 70;      // estimated singing speed for word timing
  const LINE_MIN_MS = 900;
  const SCROLL_PAUSE_MS = 3000;
  const EARLY_MS = 200;        // highlight slightly early; it feels in time

  let panel, scroller, body;
  let lines = [];     // [{ time, end, el, gap, words: [{ el, start, end }] }]
  let synced = false;
  let active = -1;
  let trackUri = null;
  let loadToken = 0;
  let frame = 0;
  let pausedUntil = 0;

  const isOpen = () => !!Settings.get("lyrics.open");
  const isVisible = () => isOpen() && Shell.element().classList.contains("is-home") && Shell.isEnabled();

  /* ---- Building ------------------------------------------------------------ */

  function build() {
    body = h("div", { class: "kfy-ly__body" });
    scroller = h("div", { class: "kfy-ly__scroll" }, body);
    panel = h("section", { class: "kfy-ly", "aria-label": "Lyrics" }, scroller);
    const pause = () => (pausedUntil = Date.now() + SCROLL_PAUSE_MS);
    scroller.addEventListener("wheel", pause, { passive: true });
    scroller.addEventListener("touchmove", pause, { passive: true });
    return panel;
  }

  /** Back to the very top, at once (cancels any smooth scroll in progress). */
  function toTop() {
    pausedUntil = 0;
    scroller.scrollTo({ top: 0, behavior: "instant" });
  }

  /** A centred message in place of lyrics (loading, none available, error). */
  function message(title, detail) {
    synced = false;
    lines = [];
    body.className = "kfy-ly__body is-message";
    body.replaceChildren(
      h(
        "div",
        { class: "kfy-ly__message" },
        h("span", { class: "kfy-ly__message-icon" }, icon("lyrics")),
        h("strong", {}, title),
        detail ? h("span", {}, detail) : null
      )
    );
    toTop();
  }

  /** Splits a line into word spans with estimated start/end times. */
  function wordsFor(text, start, end) {
    const parts = text.split(/(\s+)/).filter((p) => p !== "");
    const chars = parts.reduce((sum, p) => sum + p.length, 0) || 1;
    let t = start;
    const words = [];
    for (const part of parts) {
      const share = ((end - start) * part.length) / chars;
      if (/^\s+$/.test(part)) {
        words.push({ el: document.createTextNode(part), start: t, end: t + share, space: true });
      } else {
        words.push({ el: h("span", { class: "kfy-ly__word" }, part), start: t, end: t + share });
      }
      t += share;
    }
    return words;
  }

  function render(result) {
    synced = result.synced;
    body.className = "kfy-ly__body" + (synced ? " is-synced" : "");

    // An intro gap if the singing starts late.
    const raw = result.lines.slice();
    if (synced && raw.length && raw[0].time >= GAP_MIN_MS) raw.unshift({ time: 0, text: "" });

    lines = [];
    raw.forEach((line, i) => {
      const next = raw[i + 1] ? raw[i + 1].time : line.time + 6000;
      if (!line.text) {
        if (!synced || next - line.time < GAP_MIN_MS) return; // too short to show
        const dots = [0, 1, 2].map(() => h("span", { class: "kfy-ly__dot" }));
        const el = h("div", { class: "kfy-ly__gap", "aria-hidden": "true" }, h("div", { class: "kfy-ly__dots" }, ...dots));
        lines.push({ time: line.time, end: next - 400, el, gap: true, dots });
        return;
      }
      const sungFor = Math.max(LINE_MIN_MS, line.text.length * MS_PER_CHAR);
      const end = Math.min(next, line.time + sungFor);
      const words = synced ? wordsFor(line.text, line.time, end) : [];
      const el = h(
        "p",
        { class: "kfy-ly__line", onclick: synced ? () => Player.seek(line.time) : null },
        ...(words.length ? words.map((w) => w.el) : [line.text])
      );
      el.addEventListener("contextmenu", (e) => lineMenu(e, line));
      lines.push({ time: line.time, end, el, text: line.text, alts: line.alts || {}, words: words.filter((w) => !w.space) });
    });

    setChildren(
      body,
      // Like Spotify: say so when the lyrics can't follow the song.
      synced
        ? null
        : h(
            "div",
            { class: "kfy-ly__notice" },
            icon("clock"),
            h("span", {}, "These lyrics aren't synced to the song yet, so they won't follow along.")
          ),
      ...lines.map((l) => l.el),
      result.provider ? h("p", { class: "kfy-ly__credit" }, `Lyrics by ${result.provider}`) : null
    );
    active = -2; // force the first update to place everything
    toTop();
    update(true);
    if (Settings.get("lyrics.translate")) translate(loadToken);
  }

  /** Right-click a line: copy it, make a picture of it, or jump to it. */
  function lineMenu(e, line) {
    e.preventDefault();
    e.stopPropagation();
    const t = Player.track();
    ContextMenu.open(
      [
        synced ? { label: "Play from this line", icon: "play", run: () => Player.seek(line.time) } : null,
        { label: "Copy as picture", icon: "image", run: () => LyricCard.copy(line.text, t) },
        { label: "Save as picture", icon: "download", run: () => LyricCard.save(line.text, t) },
        { label: "Copy text", icon: "link", run: () => Api.copy(line.text).then(() => States.toast("Lyric copied")) },
      ],
      e.clientX,
      e.clientY
    );
  }

  /** Adds a translation under each line. */
  async function translate(token) {
    const to = (Settings.get("lyrics.translateTo") || "en").toLowerCase();
    const textLines = lines.filter((l) => !l.gap && l.text);
    if (!textLines.length) return;
    let result;
    // Spotify's own translation, when it has one in that language.
    if (textLines.every((l) => l.alts[to])) result = textLines.map((l) => l.alts[to]);
    else {
      try {
        result = await Api.translate(textLines.map((l) => l.text), to);
      } catch (err) {
        warn("Lyrics translation failed", err);
        if (token === loadToken) States.toast("Couldn't translate these lyrics right now.");
        return;
      }
    }
    if (token !== loadToken) return; // the song changed meanwhile
    textLines.forEach((l, i) => {
      const text = result[i];
      if (!text || text.toLowerCase() === l.text.toLowerCase()) return;
      l.el.append(h("span", { class: "kfy-ly__translation" }, text));
    });
  }

  async function load() {
    const t = Player.track();
    const uri = t && t.uri;
    if (uri === trackUri && lines.length) return;
    trackUri = uri;
    const mine = ++loadToken;
    if (!uri) return message("Nothing playing", "Play a song to see its lyrics.");
    if (!uri.startsWith("spotify:track:")) {
      return message("No lyrics here", uri.startsWith("spotify:local:") ? "Lyrics aren't available for songs on your computer." : "Lyrics are only available for songs.");
    }
    message("Loading lyrics\u2026");
    try {
      const result = await Api.lyrics(uri);
      if (mine !== loadToken) return;
      if (!result) return message("No lyrics available", "Spotify doesn't have lyrics for this song yet.");
      render(result);
    } catch (err) {
      if (mine !== loadToken) return;
      trackUri = null; // try again next time
      message("Couldn't load lyrics", err.message || String(err));
    }
  }

  /* ---- Animating ----------------------------------------------------------- */

  const progressOf = (now, start, end) => clamp((now - start) / Math.max(1, end - start), 0, 1);

  function setActive(index, jump) {
    active = index;
    lines.forEach((l, i) => {
      const distance = index < 0 ? Math.min(4, i + 1) : Math.min(4, Math.abs(i - index));
      l.el.style.setProperty("--d", distance);
      l.el.classList.toggle("is-active", i === index);
      l.el.classList.toggle("is-past", i < index);
      // Words of other lines are either all sung (past) or not yet.
      if (i !== index && l.words) l.words.forEach((w) => w.el.style.setProperty("--p", i < index ? 1 : 0));
    });
    if (index >= 0 && Date.now() > pausedUntil) {
      const el = lines[index].el;
      // Keep the current line about a third of the way down. Near the start
      // this is below 0, so the lyrics simply stay at the top.
      const target = el.offsetTop - scroller.clientHeight * 0.32 + el.offsetHeight / 2;
      scroller.scrollTo({ top: Math.max(0, target), behavior: jump ? "auto" : "smooth" });
    }
  }

  function update(jump) {
    if (!synced || !lines.length) return;
    const now = Player.progress() + EARLY_MS;
    let index = -1;
    for (let i = 0; i < lines.length && lines[i].time <= now; i++) index = i;
    if (index !== active || jump) setActive(index, jump);
    if (index < 0) return;

    const line = lines[index];
    if (line.gap) {
      const p = progressOf(now, line.time, line.end);
      line.dots.forEach((dot, i) => dot.style.setProperty("--p", clamp(p * 3 - i, 0, 1)));
      line.el.classList.toggle("is-ending", p > 0.92);
    } else {
      line.words.forEach((w) => w.el.style.setProperty("--p", progressOf(now, w.start, w.end).toFixed(3)));
    }
  }

  function loop() {
    frame = 0;
    if (!isVisible()) return;
    update(false);
    frame = requestAnimationFrame(loop);
  }

  /** Starts or stops everything depending on whether the panel is visible. */
  function refresh() {
    const app = Shell.element();
    app.classList.toggle("is-lyrics-open", isOpen());
    if (!isVisible()) {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      return;
    }
    load();
    if (lines.length) {
      active = -2;
      update(true);
    }
    if (!frame) frame = requestAnimationFrame(loop);
  }

  return {
    mount(slot) {
      slot.append(build());
      Player.on("songchange", () => {
        trackUri = null;
        if (isVisible()) load();
      });
      Settings.onChange((path) => {
        if (path === "lyrics.translate" || path === "lyrics.translateTo") {
          trackUri = null; // load again, with or without the translation
          lines = [];
        }
        if (path === "*" || path === "lyrics.open" || path === "enabled" || path === "lyrics.translate" || path === "lyrics.translateTo") refresh();
      });
      Router.onChange(() => setTimeout(refresh, 0));
      refresh();
    },
    isOpen,
    /** Shows or hides lyrics; opens the home screen if needed. */
    toggle() {
      const home = Router.current().name === "home";
      if (!home) {
        Settings.set("lyrics.open", true);
        Router.go({ name: "home" });
      } else {
        Settings.set("lyrics.open", !isOpen());
      }
    },
  };
})();
