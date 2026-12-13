/* ==========================================================================
 * 77-space.js
 * --------------------------------------------------------------------------
 * "Your space": the grid button in the title bar. One page that collects
 * your own things:
 *
 *   Quick actions      full screen, mini player, sound, queue, lyrics
 *   Your stats         this week / month / year / all time, top songs/artists
 *   Smart mixes        On repeat, Your top 50, Forgotten favourites, New to you
 *   Your tags          songs you tagged ("gym", "chill"...)
 *   Your looks         saved looks as little previews; click one to use it
 *   Recently played    what Spotify says you played lately
 *   Playlist wallpapers  playlists with their own picture
 *
 * It's a normal page (route "space"), so Back and Esc leave it.
 * Settings > Appearance > "Your space button" hides the button.
 * ========================================================================== */

const Space = (() => {
  const isOpen = () => Router.current().name === "space";

  /* ---- Pieces --------------------------------------------------------------- */

  function section(title, action, ...content) {
    return h(
      "section",
      { class: "kfy-space__section" },
      h("div", { class: "kfy-space__head" }, h("h2", { class: "kfy-shelf__title" }, title), action || null),
      content
    );
  }

  const pill = (text, onClick, extra = "") => h("button", { type: "button", class: "kfy-pill-btn " + extra, onClick }, text);

  function quickActions() {
    const action = (iconName, label, run) =>
      h("button", { type: "button", class: "kfy-space__action", onClick: run }, icon(iconName), h("span", {}, label));
    return h(
      "div",
      { class: "kfy-space__actions" },
      action("expand", "Full screen", () => FullScreen.open()),
      action("miniPlayer", MiniPlayer.isOpen() ? "Close mini player" : "Mini player", () => MiniPlayer.toggle()),
      action("equaliser", "Sound and speed", () => Sound.toggle()),
      action("queue", "Queue", () => Queue.toggle()),
      action("lyrics", "Lyrics", () => {
        Router.go({ name: "home" });
        if (!Settings.get("lyrics.open")) Lyrics.toggle();
      }),
      action("stats", "All your stats", () => Router.go({ name: "stats" })),
      action("sparkle", "Monthly recap", () => Router.go({ name: "recap" })),
      action("devices", "Play on a device", (e) => {
        const r = e.currentTarget.getBoundingClientRect();
        Devices.menu(r.left, r.bottom + 6);
      }),
      Settings.get("library.shows") !== false ? action("podcast", "Podcasts and audiobooks", () => Router.go({ name: "podcasts" })) : null,
      action("space", "Take the tour", () => Intro.start())
    );
  }

  function stats() {
    const period = Settings.get("home.statsPeriod");
    const st = History.stats(period);
    const chips = h(
      "div",
      { class: "kfy-chips" },
      Object.entries(History.PERIOD_LABELS).map(([value, label]) =>
        h("button", { type: "button", class: "kfy-chip" + (value === period ? " is-active" : ""), onClick: () => Settings.set("home.statsPeriod", value) }, label)
      )
    );
    if (!Settings.get("history.keep") && !st.plays) {
      return section("Your stats", null, h("p", { class: "kfy-settings__note" }, "Counting is switched off (Settings \u203A Listening history)."));
    }
    if (!st.plays) {
      return section("Your stats", null, chips, h("p", { class: "kfy-settings__note" }, "Nothing counted for this period yet. A song counts once you've listened for 30 seconds."));
    }
    const tiles = h(
      "div",
      { class: "kfy-stats__tiles" },
      [
        [formatNumber(st.minutes), "minutes listened"],
        [formatNumber(st.plays), "plays"],
        [st.artists[0] ? st.artists[0].name : "-", "top artist"],
        [st.songs[0] ? st.songs[0].name : "-", "top song"],
      ].map(([n, label]) => h("div", { class: "kfy-stats__tile" }, h("strong", {}, n), h("span", {}, label)))
    );
    const songs = st.songs.slice(0, 5).map((x) => ({ ...x, durationText: `${x.plays} ${x.plays === 1 ? "play" : "plays"}` }));
    return section("Your stats", pill("See all", () => Router.go({ name: "stats" })), chips, tiles, TrackList(songs, { showAlbum: false }));
  }

  /** Smart mixes as cards with a little collage of covers. */
  function mixes() {
    const list = Mixes.list();
    if (!History.count()) return null;
    return section(
      "Smart mixes",
      null,
      h(
        "div",
        { class: "kfy-space__mixes" },
        list.map((mix) => {
          const covers = [...new Set(mix.songs.map((s) => s.image).filter(Boolean))].slice(0, 4);
          const art = h("span", { class: "kfy-space__mix-art" + (covers.length >= 4 ? " is-grid" : "") });
          (covers.length >= 4 ? covers : covers.slice(0, 1)).forEach((url) => {
            const img = h("span");
            img.style.backgroundImage = `url(${JSON.stringify(url)})`;
            art.append(img);
          });
          if (!covers.length) art.append(icon("shuffle"));
          return h(
            "button",
            { type: "button", class: "kfy-space__mix", title: mix.hint, onClick: () => Router.go({ name: "mix", id: mix.id }) },
            art,
            h("span", { class: "kfy-space__look-name" }, mix.name),
            h("span", { class: "kfy-space__mix-sub" }, mix.songs.length ? `${mix.songs.length} songs` : "Not enough plays yet")
          );
        })
      )
    );
  }

  /** Your tags as chips. */
  function tags() {
    const list = Tags.all();
    return section(
      "Your tags",
      list.length ? pill("All tags", () => Router.go({ name: "tags" })) : null,
      list.length
        ? h(
            "div",
            { class: "kfy-chips" },
            list.map(({ tag, count }) => h("button", { type: "button", class: "kfy-chip", onClick: () => Router.go({ name: "tags", id: tag }) }, `${tag} \u00B7 ${count}`))
          )
        : h("p", { class: "kfy-settings__note" }, "Right-click any song and choose \u201CTags and note\u201D to sort songs your own way, like \u201Cgym\u201D or \u201Cchill\u201D.")
    );
  }

  function looks() {
    const list = SavedLooks.list();
    const saveCard = h(
      "button",
      {
        type: "button",
        class: "kfy-space__look kfy-space__look--new",
        onClick: async () => {
          const name = await Dialog.prompt({ title: "Save this look", text: "Saves how Kustomify looks right now, so you can switch back any time.", value: `Look ${list.length + 1}`, ok: "Save" });
          if (!name) return;
          States.toast(SavedLooks.save(name) ? `Saved \u201C${name.trim()}\u201D` : "Couldn't save it: your background picture may be too big.");
        },
      },
      h("span", { class: "kfy-space__look-preview" }, icon("plus")),
      h("span", { class: "kfy-space__look-name" }, "Save current look")
    );
    return section(
      "Your looks",
      null,
      h(
        "div",
        { class: "kfy-space__looks" },
        list.map((look) => {
          const preview = h("span", { class: "kfy-space__look-preview" });
          preview.style.background = SavedLooks.preview(look.name);
          return h(
            "button",
            {
              type: "button",
              class: "kfy-space__look",
              title: `Use \u201C${look.name}\u201D`,
              onClick: () => {
                SavedLooks.apply(look.name);
                States.toast(`Switched to \u201C${look.name}\u201D`);
              },
            },
            preview,
            h("span", { class: "kfy-space__look-name" }, look.name)
          );
        }),
        saveCard
      )
    );
  }

  function recent() {
    const items = Api.recentlyPlayed().slice(0, 12);
    if (!items.length) return null;
    return section(
      "Recently played",
      null,
      h(
        "div",
        { class: "kfy-shelf__grid" },
        items.map((item) => Card(item, item.type === "liked" ? { onOpen: () => Router.go({ name: "liked" }) } : {}))
      )
    );
  }

  function wallpapers() {
    if (!Settings.get("playlists.wallpapers")) return null;
    const list = Object.entries(Settings.get("playlists.wallpaperList") || {});
    if (!list.length) return null;
    return section(
      "Playlist wallpapers",
      null,
      h(
        "div",
        { class: "kfy-space__walls" },
        list.map(([uri, w]) => {
          const thumb = h("span", { class: "kfy-space__wall-img" });
          thumb.style.backgroundImage = `url(${JSON.stringify(w.image)})`;
          return h("button", { type: "button", class: "kfy-space__wall", title: `Open ${w.name || "playlist"}`, onClick: () => openEntity(uri) }, thumb, h("span", {}, w.name || "Playlist"));
        })
      )
    );
  }

  /* ---- The page ------------------------------------------------------------ */

  function page(onDispose) {
    const root = h("div", { class: "kfy-page kfy-page--space" });
    const render = () => {
      if (!root.isConnected && root.childNodes.length) return; // left the page
      const hour = new Date().getHours();
      setChildren(
        root,
        h(
          "header",
          { class: "kfy-stats__header" },
          h("div", { class: "kfy-page-header__label" }, "Kustomify"),
          h("h1", { class: "kfy-page-header__title" }, "Your space"),
          h("p", { class: "kfy-page-header__description" }, hour < 12 ? "Morning! Here's everything that's yours." : hour < 18 ? "Here's everything that's yours." : "Evening! Here's everything that's yours.")
        ),
        quickActions(),
        stats(),
        mixes(),
        tags(),
        looks(),
        recent(),
        wallpapers()
      );
      Highlight.refresh();
    };
    render();
    const offSettings = Settings.onChange((path) => {
      if (["*", "home.statsPeriod", "looks.saved", "history.keep", "playlists.wallpaperList", "playlists.wallpapers"].includes(path)) render();
    });
    History.onChange(render);
    Tags.onChange(render);
    MiniPlayer.onChange(render);
    Api.onRecentlyPlayed(render);
    onDispose(() => typeof offSettings === "function" && offSettings());
    return root;
  }

  return {
    isOpen,
    page,
    open: () => !isOpen() && Router.go({ name: "space" }),
    toggle() {
      if (!isOpen()) return Router.go({ name: "space" });
      if (Router.canBack()) Router.back();
      else Router.go({ name: "home" });
    },
  };
})();

PAGES.space = async (route, onDispose) => Space.page(onDispose);
