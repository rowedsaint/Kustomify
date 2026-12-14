/* ==========================================================================
 * 60-nowplaying.js
 * --------------------------------------------------------------------------
 * The Now Playing card under the search bar. It replaces Spotify's bottom
 * player bar completely. user.css gives it two looks:
 *
 *   Large (home screen):        Compact (while browsing pages):
 *   +------------------+        [art] Title   [<<] (>) [>>]  [like] [vol --]
 *   |   big artwork    |              Artist
 *   |                  |              0:42 ======---- 3:15
 *   +------------------+
 *        Title  (like)
 *        Artist
 *   0:42 =======---- 3:15
 *    shuffle << (>) >> repeat
 *        vol --------
 * ========================================================================== */

const NowPlaying = (() => {
  const el = {};
  let card;
  let dragging = false;
  let currentUri = null;
  let volumeBeforeMute = 0.5;

  /* ---- Building ------------------------------------------------------------ */

  function build() {
    el.art = h("div", { class: "kfy-np__art" });
    el.title = h("a", { class: "kfy-np__title" }, "Nothing playing");
    el.artists = h("div", { class: "kfy-np__artists" }, "Pick something to play");

    el.current = h("span", { class: "kfy-np__time" }, "0:00");
    el.duration = h("span", { class: "kfy-np__time" }, "0:00");
    el.bar = h(
      "div",
      { class: "kfy-slider kfy-np__bar", role: "slider", "aria-label": "Seek", "aria-valuemin": "0", "aria-valuemax": "100", tabindex: "0" },
      h("div", { class: "kfy-slider__track" }, h("div", { class: "kfy-slider__fill" })),
      h("div", { class: "kfy-slider__knob" })
    );
    bindSlider(el.bar, {
      preview: (ratio) => renderProgress(ratio * Player.duration(), Player.duration()),
      commit: (ratio) => Player.seek(ratio * Player.duration()),
      step: () => 5000 / Math.max(1, Player.duration()),
      value: () => Player.progress() / Math.max(1, Player.duration()),
    });

    el.shuffle = iconButton("shuffle", "Shuffle", () => (Player.toggleShuffle(), later(updateStates)), "kfy-np__toggle");
    el.previous = iconButton("previous", "Previous", () => Player.previous());
    el.play = iconButton("play", "Play", () => Player.togglePlay(), "kfy-np__play");
    el.next = iconButton("next", "Next", () => Player.next());
    el.repeat = iconButton("repeat", "Repeat", () => (Player.toggleRepeat(), later(updateStates)), "kfy-np__toggle");

    el.like = iconButton("heart", "Save to Liked Songs", () => (Player.toggleLike(), later(updateStates)), "kfy-np__like");
    el.lyrics = iconButton("lyrics", "Lyrics (Ctrl+Shift+L)", toggleLyrics, "kfy-np__lyrics");
    el.queue = iconButton("queue", "Queue (Ctrl+Shift+Q)", () => Queue.toggle(), "kfy-np__queue");
    el.sound = iconButton("equaliser", "Equaliser and speed (Ctrl+Shift+E)", () => Sound.toggle(), "kfy-np__sound");
    el.devices = iconButton(
      "devices",
      "Play on another device",
      () => {
        const r = el.devices.getBoundingClientRect();
        Devices.menu(r.left, r.top - 8);
      },
      "kfy-np__devices"
    );
    // "Playing on Kitchen speaker" when the music plays somewhere else.
    el.remote = h("div", { class: "kfy-np__remote", hidden: true });
    el.mini = iconButton("miniPlayer", "Mini player (Ctrl+Shift+M)", () => MiniPlayer.toggle(), "kfy-np__mini");
    el.fullscreen = iconButton("expand", "Full screen (Ctrl+Shift+F)", () => FullScreen.toggle(), "kfy-np__fullscreen");
    el.volumeIcon = iconButton("volume", "Mute", toggleMute, "kfy-np__volume-btn");
    el.volume = h(
      "div",
      { class: "kfy-slider kfy-np__volume", role: "slider", "aria-label": "Volume", "aria-valuemin": "0", "aria-valuemax": "100", tabindex: "0" },
      h("div", { class: "kfy-slider__track" }, h("div", { class: "kfy-slider__fill" })),
      h("div", { class: "kfy-slider__knob" })
    );
    bindSlider(el.volume, {
      preview: (ratio) => renderVolume(ratio),
      commit: (ratio) => Player.setVolume(ratio),
      live: true,
      step: () => 0.05,
      value: () => Player.volume(),
    });

    card = h(
      "section",
      { class: "kfy-np", "aria-label": "Now playing", dataset: { state: "empty" } },
      // Right-click the cover or the song name for the song menu.
      ContextMenu.bind(el.art, ContextMenu.playing),
      h(
        "div",
        { class: "kfy-np__body" },
        ContextMenu.bind(h("div", { class: "kfy-np__meta" }, el.title, el.artists, el.remote), ContextMenu.playing),
        h("div", { class: "kfy-np__progress" }, el.current, el.bar, el.duration)
      ),
      h("div", { class: "kfy-np__controls" }, el.shuffle, el.previous, el.play, el.next, el.repeat),
      h(
        "div",
        { class: "kfy-np__extras" },
        el.like, el.lyrics, el.queue, el.sound, el.devices, el.mini, el.fullscreen,
        // The volume slider floats in a small pill that opens from the button,
        // so it never needs room in the row (the bottom bar shows it in line).
        h("div", { class: "kfy-np__vol" }, el.volumeIcon, h("div", { class: "kfy-np__vol-pop" }, el.volume))
      )
    );
    return card;
  }

  const later = (fn) => setTimeout(fn, 150);

  const toggleLyrics = () => Lyrics.toggle();

  /**
   * Makes a .kfy-slider draggable and keyboard-controllable.
   * preview(ratio) while dragging, commit(ratio) on release (or live while dragging).
   */
  function bindSlider(slider, { preview, commit, live = false, step, value }) {
    // A slider turned upright by CSS (the volume on the big card) is taller
    // than wide: it then counts from the bottom up.
    const ratioFrom = (e) => {
      const rect = slider.getBoundingClientRect();
      if (rect.height > rect.width) return clamp((rect.bottom - e.clientY) / Math.max(1, rect.height), 0, 1);
      return clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
    };
    let active = false;
    slider.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || card.dataset.state === "empty") return;
      active = true;
      if (slider === el.bar) dragging = true;
      slider.classList.add("is-dragging");
      slider.setPointerCapture(e.pointerId);
      preview(ratioFrom(e));
      if (live) commit(ratioFrom(e));
    });
    slider.addEventListener("pointermove", (e) => {
      if (!active) return;
      preview(ratioFrom(e));
      if (live) commit(ratioFrom(e));
    });
    const end = (e, apply) => {
      if (!active) return;
      active = false;
      dragging = false;
      slider.classList.remove("is-dragging");
      if (apply) commit(ratioFrom(e));
    };
    slider.addEventListener("pointerup", (e) => end(e, true));
    slider.addEventListener("pointercancel", (e) => end(e, false));
    slider.addEventListener("keydown", (e) => {
      const up = e.key === "ArrowRight" || e.key === "ArrowUp";
      if (!up && e.key !== "ArrowLeft" && e.key !== "ArrowDown") return;
      e.preventDefault();
      e.stopPropagation();
      const ratio = clamp(value() + (up ? step() : -step()), 0, 1);
      preview(ratio);
      commit(ratio);
    });
  }

  function toggleMute() {
    const v = Player.volume();
    if (v > 0) {
      volumeBeforeMute = v;
      Player.setVolume(0);
    } else {
      Player.setVolume(volumeBeforeMute || 0.5);
    }
    later(updateStates);
  }

  /* ---- Updating ------------------------------------------------------------ */

  function setIcon(button, name, label) {
    if (button.dataset.icon === name) return;
    button.dataset.icon = name;
    button.replaceChildren(icon(name));
    button.title = label;
    button.setAttribute("aria-label", label);
  }

  function updateTrack() {
    const t = Player.track();
    currentUri = t ? t.uri : null;

    if (!t || !t.name) {
      card.dataset.state = "empty";
      el.title.textContent = "Nothing playing";
      el.title.onclick = null;
      el.artists.replaceChildren("Pick something to play");
      el.art.replaceChildren(Artwork("", "track"));
      renderProgress(0, 0);
      Theme.setArtwork(null);
      return;
    }
    Theme.setArtwork(t.image);
    Theme.trackChanged();
    // Some player styles (Ambient, Cover) use the cover as a background too.
    card.style.setProperty("--kfy-np-art", t.image ? `url(${JSON.stringify(t.image)})` : "none");

    card.dataset.state = "ready";
    el.title.textContent = t.name;
    el.title.title = t.name;
    el.title.onclick = t.albumUri ? () => openEntity(t.albumUri) : null;
    el.title.classList.toggle("is-link", !!t.albumUri);

    const nodes = [];
    t.artists.forEach((a, i) => {
      if (i) nodes.push(", ");
      nodes.push(h("a", { class: a.uri ? "is-link" : "", onClick: () => a.uri && openEntity(a.uri) }, a.name));
    });
    el.artists.replaceChildren(...nodes);

    const art = Artwork(t.image, "track");
    if (t.albumUri) {
      art.classList.add("is-link");
      art.title = "Open album";
      art.addEventListener("click", () => openEntity(t.albumUri));
    }
    el.art.replaceChildren(art);

    updateStates();
    Highlight.refresh();
  }

  function updateStates() {
    const playing = Player.isPlaying();
    setIcon(el.play, playing ? "pause" : "play", playing ? "Pause" : "Play");
    card.classList.toggle("is-playing", playing);

    el.shuffle.classList.toggle("is-on", Player.shuffle());
    const repeat = Player.repeat();
    setIcon(el.repeat, repeat === 2 ? "repeatOne" : "repeat", repeat === 2 ? "Repeat one" : repeat === 1 ? "Repeat all" : "Repeat");
    el.repeat.classList.toggle("is-on", repeat > 0);

    const liked = Player.liked();
    setIcon(el.like, liked ? "heartFilled" : "heart", liked ? "Remove from Liked Songs" : "Save to Liked Songs");
    el.like.classList.toggle("is-on", liked);

    if (!el.volume.classList.contains("is-dragging")) renderVolume(Player.volume());
  }

  function renderProgress(position, duration) {
    const ratio = duration > 0 ? clamp(position / duration, 0, 1) : 0;
    el.bar.style.setProperty("--kfy-value", ratio.toFixed(4));
    el.bar.setAttribute("aria-valuenow", String(Math.round(ratio * 100)));
    el.current.textContent = formatTime(position);
    el.duration.textContent = formatTime(duration);
  }

  function renderVolume(ratio) {
    el.volume.style.setProperty("--kfy-value", clamp(ratio, 0, 1).toFixed(3));
    el.volume.setAttribute("aria-valuenow", String(Math.round(ratio * 100)));
    setIcon(el.volumeIcon, ratio > 0 ? "volume" : "volumeMute", ratio > 0 ? "Mute" : "Unmute");
  }

  function tick() {
    const t = Player.track();
    if ((t ? t.uri : null) !== currentUri) updateTrack();
    updateStates();
    if (!dragging && card.dataset.state === "ready") renderProgress(Player.progress(), Player.duration());
  }

  return {
    mount(container) {
      container.append(build());
      Player.on("songchange", updateTrack);
      const showDevice = () => {
        const d = Devices.active();
        const away = !!(d && !d.local);
        el.remote.hidden = !away;
        el.remote.replaceChildren(...(away ? [icon("devices"), `Playing on ${d.name}`] : []));
        el.devices.classList.toggle("is-on", away);
      };
      Devices.onChange(showDevice);
      showDevice();
      Player.on("onplaypause", updateStates);
      const markLyrics = () => el.lyrics.classList.toggle("is-on", Lyrics.isOpen() && Router.current().name === "home");
      Router.onChange(markLyrics);
      Settings.onChange(markLyrics);
      setTimeout(markLyrics, 0);
      Queue.onChange((open) => el.queue.classList.toggle("is-on", open));
      Sound.onChange((open) => el.sound.classList.toggle("is-on", open));
      setInterval(tick, CONFIG.progressIntervalMs);
      updateTrack();
    },
    toggleLyrics,
    /** The card element (67-home.js adds the visualiser to it). */
    element: () => card,
  };
})();
