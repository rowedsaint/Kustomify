/* ==========================================================================
 * 72-fullscreen.js
 * --------------------------------------------------------------------------
 * Full screen mode: the song you're playing, big, over a blurred copy of
 * its cover. Ctrl+Shift+F, the expand button on the player, or Esc to leave.
 *
 *   +---------------------------------------------------------------+
 *   | [x]                                                    21:42  |
 *   |                                                               |
 *   |                  +-------------+                              |
 *   |                  |   artwork   |   (or a spinning record)     |
 *   |                  +-------------+                              |
 *   |                     Title                                     |
 *   |                     Artist                                    |
 *   |          0:42 ==========--------- 3:15                        |
 *   |                  <<    (>)    >>                              |
 *   |                                                               |
 *   |       previous lyric line / CURRENT LINE / next line          |
 *   +---------------------------------------------------------------+
 *
 * Settings > Full screen: cover or record, lyrics, clock, hide the buttons
 * when the mouse stops moving, and whether it fills the whole monitor
 * (true full screen) or just the Spotify window.
 * ========================================================================== */

const FullScreen = (() => {
  let overlay = null;
  let el = {};
  let timer = 0;
  let idleTimer = 0;
  let lyrics = null; // { uri, data } for the song showing
  let shownUri = null;

  const settings = () => Settings.get("fullscreen");

  /* ---- Building --------------------------------------------------------- */

  function build() {
    const s = settings();
    el.bg = h("div", { class: "kfy-fs__bg" });
    el.art = ContextMenu.bind(h("div", { class: "kfy-fs__art" }), ContextMenu.playing);
    el.title = h("h1", { class: "kfy-fs__title" });
    el.artist = h("p", { class: "kfy-fs__artist" });
    el.now = h("span", { class: "kfy-fs__time" }, "0:00");
    el.length = h("span", { class: "kfy-fs__time" }, "0:00");
    el.fill = h("div", { class: "kfy-fs__fill" });
    el.bar = h(
      "div",
      {
        class: "kfy-fs__bar",
        title: "Jump to this point",
        onClick: (e) => {
          const rect = el.bar.getBoundingClientRect();
          Player.seek(clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1) * Player.duration());
          setTimeout(update, 100);
        },
      },
      el.fill
    );
    el.play = iconButton("play", "Play", () => Player.togglePlay(), "kfy-fs__play");
    el.clock = h("span", { class: "kfy-fs__clock", hidden: !s.clock });
    el.lyrics = h("div", { class: "kfy-fs__lyrics", hidden: true });

    overlay = h(
      "div",
      {
        class: `kfy-fs kfy-fs--${s.style === "vinyl" ? "vinyl" : "cover"}`,
        role: "dialog",
        "aria-label": "Full screen player",
        onPointermove: wake,
        onPointerdown: wake,
      },
      el.bg,
      h("div", { class: "kfy-fs__top" }, iconButton("shrink", "Leave full screen (Esc)", close, "kfy-fs__exit"), el.clock),
      h(
        "div",
        { class: "kfy-fs__centre" },
        el.art,
        ContextMenu.bind(h("div", { class: "kfy-fs__meta" }, el.title, el.artist), ContextMenu.playing),
        h("div", { class: "kfy-fs__progress" }, el.now, el.bar, el.length),
        h(
          "div",
          { class: "kfy-fs__controls" },
          iconButton("previous", "Previous", () => Player.previous()),
          el.play,
          iconButton("next", "Next", () => Player.next())
        ),
        el.lyrics
      )
    );
    return overlay;
  }

  /* ---- Keeping it up to date ---------------------------------------------- */

  function renderTrack() {
    const t = Player.track();
    shownUri = t ? t.uri : null;
    el.title.textContent = t ? t.name : "Nothing playing";
    el.artist.textContent = t ? t.artists.map((a) => a.name).join(", ") : "";
    el.bg.style.backgroundImage = t && t.image ? `url(${JSON.stringify(t.image)})` : "none";
    const art = Artwork(t && t.image, "track", "kfy-fs__cover");
    el.art.replaceChildren(settings().style === "vinyl" ? h("div", { class: "kfy-fs__record" }, art) : art);
    loadLyrics(t);
  }

  async function loadLyrics(t) {
    lyrics = null;
    el.lyrics.hidden = true;
    if (!t || !settings().lyrics) return;
    try {
      const data = await Api.lyrics(t.uri);
      // Only keep them if the same song is still showing and they follow the music.
      if (overlay && shownUri === t.uri && data && data.synced) lyrics = { uri: t.uri, data };
    } catch (_) {
      /* no lyrics is fine */
    }
    update();
  }

  function renderLyrics(ms) {
    if (!lyrics || !settings().lyrics) {
      el.lyrics.hidden = true;
      return;
    }
    const lines = lyrics.data.lines;
    let i = -1;
    for (let n = 0; n < lines.length && lines[n].time <= ms + 200; n++) i = n;
    const text = (n) => (n >= 0 && n < lines.length ? lines[n].text || "\u266A" : "");
    el.lyrics.hidden = false;
    if (el.lyrics.dataset.index === String(i)) return;
    el.lyrics.dataset.index = String(i);
    setChildren(
      el.lyrics,
      h("p", { class: "kfy-fs__line kfy-fs__line--past" }, text(i - 1)),
      h("p", { class: "kfy-fs__line kfy-fs__line--now" }, i < 0 ? "\u266A" : text(i)),
      h("p", { class: "kfy-fs__line kfy-fs__line--next" }, text(i + 1))
    );
  }

  function update() {
    if (!overlay) return;
    const t = Player.track();
    if ((t ? t.uri : null) !== shownUri) renderTrack();
    const ms = Player.progress();
    const total = Player.duration();
    el.now.textContent = formatTime(ms);
    el.length.textContent = formatTime(total);
    el.fill.style.width = `${total ? clamp((ms / total) * 100, 0, 100) : 0}%`;
    const playing = Player.isPlaying();
    overlay.classList.toggle("is-paused", !playing);
    if (el.play.dataset.icon !== (playing ? "pause" : "play")) {
      el.play.dataset.icon = playing ? "pause" : "play";
      el.play.replaceChildren(icon(playing ? "pause" : "play"));
      el.play.title = playing ? "Pause" : "Play";
    }
    if (settings().clock) el.clock.textContent = new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    renderLyrics(ms);
  }

  /* ---- Hiding the buttons when the mouse is still -------------------------- */

  function wake() {
    if (!overlay) return;
    overlay.classList.remove("is-idle");
    clearTimeout(idleTimer);
    if (settings().hideIdle) idleTimer = setTimeout(() => overlay && overlay.classList.add("is-idle"), 3000);
  }

  /* ---- Opening and closing ------------------------------------------------- */

  function onKey(e) {
    if (e.key === "Escape" && !document.querySelector(".kfy-dialog-overlay")) {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === " " && !/INPUT|TEXTAREA/.test((e.target && e.target.tagName) || "")) {
      e.preventDefault();
      e.stopPropagation();
      Player.togglePlay();
      setTimeout(update, 100);
    }
  }

  function onFullscreenChange() {
    // Leaving the browser's full screen (F11 or Esc) closes ours too.
    if (overlay && !document.fullscreenElement && overlay.dataset.whole === "1") close();
  }

  function open() {
    if (overlay) return;
    const app = Shell.element();
    if (!app) return;
    ContextMenu.close();
    app.append(build());
    renderTrack();
    update();
    wake();
    timer = setInterval(update, 250);
    document.addEventListener("keydown", onKey, true);
    if (settings().wholeScreen && document.documentElement.requestFullscreen) {
      overlay.dataset.whole = "1";
      document.documentElement.requestFullscreen().catch(() => (overlay && (overlay.dataset.whole = "0")));
    }
  }

  function close() {
    if (!overlay) return;
    const old = overlay;
    overlay = null;
    clearInterval(timer);
    clearTimeout(idleTimer);
    document.removeEventListener("keydown", onKey, true);
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
    old.classList.add("is-leaving");
    setTimeout(() => old.remove(), 250);
    el = {};
    lyrics = null;
    shownUri = null;
  }

  return {
    mount() {
      document.addEventListener("fullscreenchange", onFullscreenChange);
      Player.on("onplaypause", () => setTimeout(update, 50));
      // Changing the full screen settings while it's open: rebuild it.
      Settings.onChange((path) => {
        if (overlay && (path === "*" || path.startsWith("fullscreen."))) {
          const whole = overlay.dataset.whole;
          overlay.remove();
          overlay = null;
          clearInterval(timer);
          document.removeEventListener("keydown", onKey, true);
          open();
          if (overlay && whole) overlay.dataset.whole = whole;
        }
        if (path === "enabled" && !Settings.get("enabled")) close();
      });
    },
    open,
    close,
    toggle: () => (overlay ? close() : open()),
    isOpen: () => !!overlay,
  };
})();
