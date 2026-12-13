/* ==========================================================================
 * 55-library.js
 * --------------------------------------------------------------------------
 * The left sidebar: Liked Songs, playlists, albums, artists, podcasts
 * and audiobooks.
 *
 *  - Collapsible to a slim icon strip (button or Ctrl+B); remembered.
 *  - Filter chips: All / Playlists / Albums / Artists / Podcasts /
 *    Audiobooks (the last two only when you have some); remembered.
 *  - Click = open, double-click = play.
 *  - Highlights the open page and what is playing.
 *
 *   Library.mount(element)
 *   Library.data()          -> Promise of { playlists, albums, artists }
 *   Library.toggleCollapsed()
 * ========================================================================== */

const Library = (() => {
  const FILTERS = [
    ["all", "All"],
    ["playlist", "Playlists"],
    ["album", "Albums"],
    ["artist", "Artists"],
    ["show", "Podcasts"],
    ["audiobook", "Audiobooks"],
  ];

  let list, chips;
  let data = null;
  let loadedAt = 0;
  let loading = null; // current load promise
  let likedUri = null;

  /* ---- Data ---------------------------------------------------------------- */

  function load(force = false) {
    if (loading) return loading;
    if (!data) list.replaceChildren(...skeleton());
    loading = (async () => {
      try {
        const [library, me] = await Promise.all([Api.library({ force }), Api.me().catch(() => null)]);
        data = library;
        if (me && me.id) likedUri = `spotify:user:${me.id}:collection`;
        loadedAt = Date.now();
        render();
      } catch (err) {
        warn("Library failed to load", err);
        if (!data) {
          list.replaceChildren(
            h(
              "div",
              { class: "kfy-library__error" },
              h("p", {}, "Couldn't load your library."),
              h("button", { type: "button", class: "kfy-btn kfy-btn--small", onClick: () => load(true) }, "Try again")
            )
          );
        }
      } finally {
        loading = null;
      }
      return data;
    })();
    return loading;
  }

  function skeleton() {
    return Array.from({ length: 8 }, () =>
      h("div", { class: "kfy-lib-item kfy-lib-item--skeleton" }, h("div", { class: "kfy-art" }), h("div", { class: "kfy-lib-item__text" }, h("span"), h("span")))
    );
  }

  /* ---- Rendering ----------------------------------------------------------- */

  const showsOn = () => Settings.get("library.shows") !== false;

  function visibleItems() {
    const filter = Settings.get("library.filter");
    const liked = {
      type: "liked",
      uri: likedUri,
      name: "Liked Songs",
      subtitle: "Playlist",
      route: { name: "liked" },
    };
    const groups = {
      playlist: data.playlists,
      album: data.albums,
      artist: data.artists,
      show: showsOn() ? data.podcasts || [] : [],
      audiobook: showsOn() ? data.audiobooks || [] : [],
    };
    if (filter === "all") return [liked, ...groups.playlist, ...groups.album, ...groups.artist, ...groups.show, ...groups.audiobook];
    return filter === "playlist" ? [liked, ...groups.playlist] : groups[filter] || [];
  }

  function row(item) {
    const route = item.route || null;
    const open = () => (route ? Router.go(route) : openEntity(item.uri));
    const play = () => {
      if (item.uri) Player.playContext(item.uri).catch((err) => States.toast(`Couldn't play: ${err.message}`));
    };

    const art = Artwork(item.image, item.type);

    const el = h(
      "div",
      {
        class: "kfy-lib-item",
        role: "listitem",
        tabindex: "0",
        title: item.name,
        dataset: {
          contextUri: item.uri || "",
          routeKey: route ? route.name : `${(item.uri || "").split(":")[1]}:${item.id}`,
        },
        onClick: open,
        onDblclick: play,
        onKeydown: (e) => {
          if (e.key === "Enter") open();
        },
      },
      art,
      h("div", { class: "kfy-lib-item__text" }, h("span", { class: "kfy-lib-item__name" }, item.name), h("span", { class: "kfy-lib-item__sub" }, item.subtitle))
    );
    return ContextMenu.bind(el, item);
  }

  function render() {
    const filter = Settings.get("library.filter");
    chips.querySelectorAll(".kfy-chip").forEach((chip) => {
      chip.classList.toggle("is-active", chip.dataset.filter === filter);
      // Podcasts / Audiobooks chips only when you have some.
      const group = { show: "podcasts", audiobook: "audiobooks" }[chip.dataset.filter];
      if (group) chip.hidden = !data || !showsOn() || !(data[group] || []).length;
    });
    if (!data) return;
    const items = visibleItems();
    list.replaceChildren(...(items.length ? items.map(row) : [h("p", { class: "kfy-library__empty" }, "Nothing here yet.")]));
    markActive();
    Highlight.refresh();
  }

  function markActive() {
    const r = Router.current();
    const key = r.name === "liked" ? "liked" : `${r.name}:${r.id}`;
    list.querySelectorAll(".kfy-lib-item").forEach((el) => el.classList.toggle("is-active", el.dataset.routeKey === key));
  }

  /* ---- Public -------------------------------------------------------------- */

  return {
    mount(container) {
      const header = h(
        "div",
        { class: "kfy-library__header" },
        iconButton("sidebar", "Collapse or expand your library (Ctrl+B)", () => Library.toggleCollapsed(), "kfy-library__toggle"),
        h("h2", { class: "kfy-library__title" }, "Your Library"),
        iconButton("refresh", "Refresh your library", () => load(true), "kfy-library__refresh")
      );

      chips = h(
        "div",
        { class: "kfy-chips" },
        FILTERS.map(([value, label]) =>
          h("button", { type: "button", class: "kfy-chip", dataset: { filter: value }, onClick: () => Settings.set("library.filter", value) }, label)
        )
      );

      // The chips scroll sideways: let the mouse wheel do that too.
      chips.addEventListener("wheel", (e) => {
        if (!e.deltaY || chips.scrollWidth <= chips.clientWidth) return;
        chips.scrollLeft += e.deltaY;
        e.preventDefault();
      }, { passive: false });

      list = h("div", { class: "kfy-library__list", role: "list", "aria-label": "Your Library" });
      container.append(header, chips, list);

      Settings.onChange((path) => {
        if (path === "library.filter" || path === "library.shows" || path === "*") render();
      });
      Router.onChange(() => data && markActive());
      // Pick up library changes made elsewhere (e.g. on your phone).
      window.addEventListener("focus", () => {
        if (Date.now() - loadedAt > CONFIG.cacheTtlMs) load(true);
      });

      render();
      load();
    },

    data: () => (data ? Promise.resolve(data) : load()),
    likedUri: () => likedUri,
    /** Loads Your Library again (e.g. after Kustomify made a playlist). */
    refresh: () => load(true),
    toggleCollapsed: () => Settings.set("library.collapsed", !Settings.get("library.collapsed")),
  };
})();
