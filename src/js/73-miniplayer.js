/* ==========================================================================
 * 73-miniplayer.js
 * --------------------------------------------------------------------------
 * A tiny always-on-top player window (Ctrl+Shift+M or the button on the
 * player). It uses the same "picture-in-picture window" feature Spotify uses
 * for its own mini player, so it floats above every other app.
 *
 *   bar:     [art] Title           (<<) (>) (>>)      about 360 x 110
 *                  Artist
 *                  ==========------
 *
 *   square:  +---------------+                         about 260 x 300
 *            |    artwork    |   buttons appear when you point at it
 *            +---------------+
 *             Title / Artist
 *
 * Settings > Mini player: bar or square, and whether to show the progress line.
 * ========================================================================== */

const MiniPlayer = (() => {
  let win = null; // the floating window
  let el = {};
  let timer = 0;
  let shownUri = null;
  const listeners = new Set(); // told when the window opens or closes
  const emit = () => listeners.forEach((fn) => fn(isOpen()));

  const SIZES = { bar: [360, 110], square: [260, 300] };

  // The floating window is a separate page: it gets its own small stylesheet.
  const CSS_TEXT = `
    * { box-sizing: border-box; margin: 0; }
    html, body { height: 100%; }
    body { font-family: "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif; color: #fff; background: #0b0b0d;
      overflow: hidden; user-select: none; }
    .bg { position: fixed; inset: -30px; background-size: cover; background-position: center; filter: blur(28px) saturate(1.3) brightness(.55); }
    .mini { position: relative; height: 100%; display: flex; align-items: center; gap: 12px; padding: 12px; }
    .art { width: 86px; height: 86px; flex: none; border-radius: 10px; background: #222 center / cover; box-shadow: 0 6px 18px rgba(0,0,0,.45); }
    .text { min-width: 0; flex: 1; display: flex; flex-direction: column; gap: 2px; }
    .title { font-size: 14px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .artist { font-size: 12px; opacity: .7; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .buttons { display: flex; align-items: center; gap: 4px; margin-top: 6px; }
    button { width: 32px; height: 32px; border: 0; border-radius: 50%; display: grid; place-items: center; color: #fff;
      background: transparent; cursor: pointer; padding: 0; }
    button:hover { background: rgba(255,255,255,.14); }
    button.play { width: 36px; height: 36px; background: #fff; color: #000; }
    button.play:hover { transform: scale(1.06); background: #fff; }
    svg { width: 18px; height: 18px; fill: currentColor; }
    .line { position: absolute; left: 0; right: 0; bottom: 0; height: 3px; background: rgba(255,255,255,.15); }
    .line div { height: 100%; width: 0; background: #fff; border-radius: 0 2px 2px 0; }

    /* Square: the cover as big as fits, title underneath. The buttons sit in
       a dark layer exactly the size of the cover (it's inside the cover). */
    .square .mini { flex-direction: column; align-items: center; justify-content: flex-start; padding: 14px; gap: 10px; }
    .square .art { position: relative; width: auto; height: calc(100vh - 82px); max-width: 100%; aspect-ratio: 1; flex: none; overflow: hidden; }
    .square .text { flex: none; width: 100%; text-align: center; }
    .square .buttons { position: absolute; inset: 0; justify-content: center; margin: 0; border-radius: inherit;
      background: rgba(0,0,0,.5); opacity: 0; transition: opacity .18s; }
    .square .mini:hover .buttons { opacity: 1; }
  `;

  const isOpen = () => !!(win && !win.closed);
  const supported = () => !!window.documentPictureInPicture;

  /* ---- Building ------------------------------------------------------------ */

  function button(name, label, onClick, cls) {
    const b = h("button", { type: "button", class: cls || "", title: label, "aria-label": label, onClick, html: ICONS[name] || "" });
    return b;
  }

  function build(doc) {
    const s = Settings.get("miniPlayer");
    doc.title = "Kustomify mini player";
    doc.head.append(Object.assign(doc.createElement("style"), { textContent: CSS_TEXT }));
    doc.body.className = s.style === "square" ? "square" : "bar";

    el.bg = h("div", { class: "bg" });
    el.art = h("div", { class: "art" });
    el.title = h("div", { class: "title" });
    el.artist = h("div", { class: "artist" });
    el.play = button("play", "Play", () => (Player.togglePlay(), setTimeout(update, 120)), "play");
    el.fill = h("div");
    el.line = h("div", { class: "line", hidden: !s.progress }, el.fill);
    const buttons = h(
      "div",
      { class: "buttons" },
      button("previous", "Previous", () => Player.previous()),
      el.play,
      button("next", "Next", () => Player.next())
    );
    // The page has its own document, but h() builds in ours: adopt the nodes.
    const square = doc.body.className === "square";
    if (square) el.art.append(buttons); // the overlay lives inside the cover, so it always fits it
    const root = h("div", { class: "mini" }, el.art, h("div", { class: "text" }, el.title, el.artist, square ? null : buttons));
    doc.body.append(doc.adoptNode(el.bg), doc.adoptNode(root), doc.adoptNode(el.line));
    shownUri = null;
  }

  /* ---- Keeping it up to date -------------------------------------------- */

  function update() {
    if (!isOpen()) return stop();
    const t = Player.track();
    const uri = t ? t.uri : null;
    if (uri !== shownUri) {
      shownUri = uri;
      const bg = t && t.image ? `url(${JSON.stringify(t.image)})` : "none";
      el.art.style.backgroundImage = bg;
      el.bg.style.backgroundImage = bg;
      el.title.textContent = t ? t.name : "Nothing playing";
      el.artist.textContent = t ? t.artists.map((a) => a.name).join(", ") : "";
    }
    const playing = Player.isPlaying();
    const name = playing ? "pause" : "play";
    if (el.play.dataset.icon !== name) {
      el.play.dataset.icon = name;
      el.play.innerHTML = ICONS[name];
      el.play.title = playing ? "Pause" : "Play";
    }
    const total = Player.duration();
    el.fill.style.width = `${total ? clamp((Player.progress() / total) * 100, 0, 100) : 0}%`;
  }

  function stop() {
    if (!win && !timer) return;
    clearInterval(timer);
    timer = 0;
    win = null;
    el = {};
    document.getElementById("kfy-app")?.classList.remove("has-mini");
    emit();
  }

  /* ---- Opening and closing --------------------------------------------- */

  async function open() {
    if (isOpen()) return win.focus();
    if (!supported()) {
      States.toast("This version of Spotify can't open a floating mini player.");
      return;
    }
    const [width, height] = SIZES[Settings.get("miniPlayer.style")] || SIZES.bar;
    try {
      win = await window.documentPictureInPicture.requestWindow({ width, height });
    } catch (err) {
      States.toast("Couldn't open the mini player.");
      warn("Mini player failed to open.", err);
      win = null;
      return;
    }
    build(win.document);
    update();
    timer = setInterval(update, 500);
    win.addEventListener("pagehide", stop);
    Shell.element()?.classList.add("has-mini");
    emit();
  }

  function close() {
    if (isOpen()) win.close();
    stop();
  }

  return {
    mount() {
      // New look picked while it's open: reopen it with the new look.
      Settings.onChange((path) => {
        if (isOpen() && (path === "*" || path.startsWith("miniPlayer."))) {
          close();
          setTimeout(open, 150);
        }
      });
    },
    open,
    close,
    toggle: () => (isOpen() ? close() : open()),
    isOpen,
    supported,
    /** fn(isOpen) whenever the mini player opens or closes. */
    onChange: (fn) => listeners.add(fn),
  };
})();
