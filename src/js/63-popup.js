/* ==========================================================================
 * 63-popup.js
 * --------------------------------------------------------------------------
 * A small glass card in a corner of the window when the song changes:
 * cover, "Now playing", title and artist. Click it to go to the home
 * screen; it slides away by itself after a few seconds.
 *
 * Settings > Song pop-up: on or off, always or only when the big card
 * isn't showing, which corner, and for how long.
 * ========================================================================== */

const Popup = (() => {
  let el = null;
  let hideTimer = 0;
  let lastUri = null;

  function hide() {
    clearTimeout(hideTimer);
    if (!el) return;
    const old = el;
    el = null;
    old.classList.add("is-leaving");
    setTimeout(() => old.remove(), 300);
  }

  /** force: show it now, whatever the settings say (the settings preview). */
  function show(force = false) {
    const s = Settings.get("popup");
    const t = Player.track();
    if (!t || !t.uri) return;
    if (!force) {
      if (!s.enabled || t.uri === lastUri) return;
      lastUri = t.uri;
      if (!Shell.isEnabled() || FullScreen.isOpen()) return;
      if (s.when !== "always" && Shell.element().classList.contains("is-np-big")) return;
    }
    const app = Shell.element();

    hide();
    el = h(
      "div",
      {
        class: `kfy-popup kfy-popup--${s.position || "bottom-right"}`,
        role: "status",
        title: "Go to the home screen",
        onClick: () => {
          Router.go({ name: "home" });
          hide();
        },
      },
      Artwork(t.image, "track", "kfy-popup__art"),
      h(
        "div",
        { class: "kfy-popup__text" },
        h("span", { class: "kfy-popup__label" }, "Now playing"),
        h("span", { class: "kfy-popup__title" }, t.name),
        h("span", { class: "kfy-popup__artist" }, t.artists.map((a) => a.name).join(", "))
      ),
      iconButton(
        "close",
        "Close",
        (e) => {
          e.stopPropagation();
          hide();
        },
        "kfy-popup__close"
      )
    );
    app.append(el);
    hideTimer = setTimeout(hide, clamp(Number(s.seconds) || 5, 2, 15) * 1000);
    // Pointing at it keeps it open.
    el.addEventListener("mouseenter", () => clearTimeout(hideTimer));
    el.addEventListener("mouseleave", () => (hideTimer = setTimeout(hide, 1500)));
  }

  return {
    mount() {
      const t = Player.track();
      lastUri = t ? t.uri : null; // no pop-up for the song already playing at start
      Player.on("songchange", () => setTimeout(() => show(), 300));
    },
    /** For the settings page: shows the pop-up for the current song. */
    preview: () => show(true),
    hide,
  };
})();
