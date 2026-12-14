/* ==========================================================================
 * 75-shell.js
 * --------------------------------------------------------------------------
 * The Kustomify window frame:
 *
 *   #kfy-app
 *   +-- .kfy-bg              background (album art / colour / gradient / picture)
 *   +-- header.kfy-titlebar  full-width blurred bar: back / forward / home /
 *   |                        settings, window drag area, and empty gaps for
 *   |                        Spotify's menu dots (left) and Windows' buttons (right)
 *   +-- aside.kfy-library    library sidebar          (55-library.js)
 *   +-- main.kfy-main
 *   |   +-- .kfy-stage
 *   |   |   +-- greeting and clock, home only         (67-home.js)
 *   |   |   +-- search bar                            (65-search.js)
 *   |   |   +-- .kfy-np-row
 *   |   |       +-- side panel: up next, more by...   (67-home.js)
 *   |   |       +-- Now Playing card                  (60-nowplaying.js)
 *   |   |       +-- lyrics panel, home screen only    (62-lyrics.js)
 *   |   |   +-- recently played row, home only        (67-home.js)
 *   |   +-- .kfy-view           the current page      (70-views.js)
 *   +-- .kfy-dock               bottom bar position for the player
 *
 * Home screen (#kfy-app.is-home): the stage fills the screen with the search
 * bar and a big Now Playing card (#kfy-app.is-np-big). On any other page the
 * card becomes a slim bar and the page appears underneath.
 *
 * Settings > Now Playing > Position moves the player (placePlayer):
 *   card    big card on home, slim bar under the search bar elsewhere
 *   top     slim bar under the search bar everywhere
 *   bottom  full-width bar in .kfy-dock along the bottom, like Spotify
 *
 * Windows draws minimise/maximise/close over the top-right of the window, so
 * everything sits below the title bar (CONFIG.titlebarHeight) and the bar
 * keeps CONFIG.windowControlsWidth free on the right.
 * While Kustomify is on, body.kfy-active hides Spotify's own interface.
 * ========================================================================== */

const Shell = (() => {
  let app, returnButton, backButton, forwardButton, settingsButton, spaceButton;
  let stage, row, sideSlot, nowPlayingSlot, lyricsSlot, recentSlot, dock;

  function build() {
    const library = h("aside", { class: "kfy-library", "aria-label": "Your Library" });

    backButton = iconButton("back", "Go back (Alt+Left)", () => Router.back());
    forwardButton = iconButton("forward", "Go forward (Alt+Right)", () => Router.forward());
    const titlebar = h(
      "header",
      { class: "kfy-titlebar" },
      // Left: getting around.
      h(
        "div",
        { class: "kfy-titlebar__nav" },
        backButton,
        forwardButton,
        iconButton("home", "Home", () => Router.go({ name: "home" }))
      ),
      // Right: leaving Kustomify (a labelled button, so it's never mistaken
      // for settings) and Kustomify's own settings (gear).
      h(
        "div",
        { class: "kfy-titlebar__actions" },
        h(
          "button",
          { type: "button", class: "kfy-titlebar__spotify", title: "Show Spotify's original interface (Ctrl+Shift+K)", onClick: () => setEnabled(false) },
          icon("spotify"),
          "Original Spotify"
        ),
        // "Your space": stats, saved looks, recently played... (77-space.js)
        (spaceButton = iconButton("space", "Your space: stats, looks and more", () => Space.toggle(), "kfy-titlebar__space")),
        (settingsButton = iconButton("gear", "Kustomify settings", () => SettingsPanel.toggle(), "kfy-titlebar__settings"))
      )
    );

    const greetingSlot = h("div", { class: "kfy-greet-slot" });
    const searchSlot = h("div", { class: "kfy-search-slot" });
    sideSlot = h("div", { class: "kfy-side-slot" });
    nowPlayingSlot = h("div", { class: "kfy-np-slot" });
    lyricsSlot = h("div", { class: "kfy-ly-slot" });
    row = h("div", { class: "kfy-np-row" }, sideSlot, nowPlayingSlot, lyricsSlot);
    recentSlot = h("div", { class: "kfy-recent-slot" });
    stage = h("div", { class: "kfy-stage" }, greetingSlot, searchSlot, row, recentSlot);
    const view = h("div", { class: "kfy-view", tabindex: "-1" });
    const main = h("main", { class: "kfy-main" }, stage, view);
    dock = h("div", { class: "kfy-dock" });

    const background = h(
      "div",
      { class: "kfy-bg", "aria-hidden": "true" },
      h("div", { class: "kfy-bg__art" }),
      h("div", { class: "kfy-bg__art" })
    );
    app = h("div", { id: "kfy-app" }, background, titlebar, library, main, dock);
    app.style.setProperty("--kfy-wc-w", `${CONFIG.windowControlsWidth}px`);
    app.style.setProperty("--kfy-wm-w", `${CONFIG.windowMenuWidth}px`);
    app.style.setProperty("--kfy-titlebar-h", `${CONFIG.titlebarHeight}px`);

    returnButton = h("button", { type: "button", id: "kfy-return", onClick: () => setEnabled(true) }, icon("swap"), "Back to Kustomify");

    document.body.append(app, returnButton);

    Library.mount(library);
    Search.mount(searchSlot);
    NowPlaying.mount(nowPlayingSlot);
    Lyrics.mount(lyricsSlot);
    Home.mount({ greeting: greetingSlot, side: sideSlot, recent: recentSlot });
    Queue.mount(app);
    Sound.mount(app);
    Views.mount(view);
    History.start();
    Devices.start();
    Popup.mount();
    FullScreen.mount();
    MiniPlayer.mount();
    Ambient.mount(app);
    PlaylistTools.mount();
  }

  function onRoute(route) {
    backButton.disabled = !Router.canBack();
    forwardButton.disabled = !Router.canForward();
    app.classList.toggle("is-home", route.name === "home");
    placePlayer();
    settingsButton.classList.toggle("is-on", route.name === "settings");
    spaceButton.classList.toggle("is-on", route.name === "space");
  }

  // In a narrow window the library folds to covers by itself, so the page
  // keeps enough room. Your own setting is left as it is.
  const narrowWindow = window.matchMedia ? window.matchMedia("(max-width: 900px)") : { matches: false, addEventListener() {} };
  function applyLibraryFold() {
    app.classList.toggle("is-library-collapsed", !!Settings.get("library.collapsed") || narrowWindow.matches);
  }
  narrowWindow.addEventListener("change", () => app && applyLibraryFold());

  function applySettings(path) {
    const all = !path || path === "*";
    if (all || path === "enabled") {
      const on = !!Settings.get("enabled");
      document.body.classList.toggle("kfy-active", on);
      app.hidden = !on;
      returnButton.hidden = on;
    }
    if (all || path === "appearance.spaceButton") {
      spaceButton.hidden = Settings.get("appearance.spaceButton") === false;
    }
    if (all || path === "library.collapsed") applyLibraryFold();
    if (all || path.startsWith("appearance.") || path.startsWith("lyrics.") || path.startsWith("nowPlaying.") || path.startsWith("home.") || path.startsWith("playlists.wallpaper") || path.startsWith("general.") || path.startsWith("menus.")) {
      Theme.apply(app);
      placePlayer();
    }
  }

  /**
   * Puts the player where Settings > Now Playing > Position says.
   * is-np-big = the big card is showing (home screen, "card" position).
   */
  function placePlayer() {
    if (!app) return;
    const place = app.dataset.npPlace || "card";
    app.classList.toggle("is-np-big", place === "card" && app.classList.contains("is-home"));
    if (place === "bottom") {
      if (nowPlayingSlot.parentNode !== dock) dock.append(nowPlayingSlot);
    } else if (place === "top" && !app.classList.contains("is-home")) {
      if (nowPlayingSlot.parentNode !== row) row.insertBefore(nowPlayingSlot, lyricsSlot);
    } else if (place === "top") {
      // Home with the bar on top: the bar sits right under the search bar.
      if (nowPlayingSlot.parentNode !== stage) stage.insertBefore(nowPlayingSlot, row);
    } else if (nowPlayingSlot.parentNode !== row) {
      row.insertBefore(nowPlayingSlot, lyricsSlot);
    }
  }

  /* ---- Start-up page (Settings > General) ------------------------------------ */

  const LAST_PAGE_KEY = "kustomify:lastPage:v1";
  const REMEMBERED = ["home", "playlist", "album", "artist", "liked", "stats", "space", "tags", "recap", "mix"];

  function rememberPage(route) {
    if (!REMEMBERED.includes(route.name)) return;
    try {
      localStorage.setItem(LAST_PAGE_KEY, JSON.stringify({ name: route.name, id: route.id || undefined }));
    } catch (_) {
      /* not important */
    }
  }

  function openStartPage() {
    const start = Settings.get("general.startPage") || "home";
    let route = null;
    if (start === "last") {
      try {
        route = JSON.parse(localStorage.getItem(LAST_PAGE_KEY) || "null");
      } catch (_) {
        route = null;
      }
      if (!route || !REMEMBERED.includes(route.name)) route = null;
    } else if (start !== "home") {
      route = { name: start };
    }
    if (route && route.name !== "home") Router.replace(route);
  }

  function setEnabled(on) {
    Settings.set("enabled", !!on);
  }

  return {
    mount() {
      build();
      applySettings("*");
      onRoute(Router.current());
      Settings.onChange(applySettings);
      Router.onChange(onRoute);
      Router.onChange(rememberPage);
      openStartPage();
    },

    setEnabled,
    isEnabled: () => !!Settings.get("enabled"),
    element: () => app,

    /** Show something Kustomify has no page for (e.g. a podcast) in Spotify's view. */
    openInSpotify(uri) {
      const path = typeof uri === "string" && uri.startsWith("spotify:") ? "/" + uri.split(":").slice(1).join("/") : null;
      setEnabled(false);
      if (path) Spicetify.Platform.History.push(path);
    },
  };
})();
