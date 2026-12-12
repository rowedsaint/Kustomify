/* ==========================================================================
 * 70-views.js
 * --------------------------------------------------------------------------
 * The pages shown in the main area, one function per route name.
 * Each returns a Promise of an element; Views.show() handles loading
 * spinners, errors, ignoring out-of-date results and scroll position.
 *
 * To add a page: add a function to PAGES, then link to it with
 * Router.go({ name: "yourPage", ... }).
 * ========================================================================== */

const PAGES = {
  /* ---- Home -------------------------------------------------------------- */
  // The home screen is the "stage": search bar + big Now Playing card
  // (see 75-shell.js). The page area itself stays empty and hidden.
  async home() {
    return h("div", { class: "kfy-page kfy-page--home" });
  },

  /* ---- Search ------------------------------------------------------------ */
  async search(route) {
    const q = (route.q || "").trim();
    if (!q) {
      return h(
        "div",
        { class: "kfy-page" },
        States.empty("Search Spotify", "Find songs, artists, albums and playlists. Tip: press Ctrl+K from anywhere.")
      );
    }

    const r = await Api.search(q);
    if (!r.tracks.length && !r.artists.length && !r.albums.length && !r.playlists.length) {
      return h("div", { class: "kfy-page" }, States.empty(`No results for "${q}"`, "Check the spelling or try different words."));
    }

    const top = r.artists[0] || r.albums[0] || r.playlists[0];

    // Remember what gets opened or played from these results, for the
    // "Recent searches" list under the search bar (like Spotify).
    const byUri = new Map();
    r.tracks.forEach((t) =>
      byUri.set(t.uri, {
        type: "track",
        uri: t.uri,
        name: t.name,
        subtitle: "Song" + DOT + t.artists.map((a) => a.name).join(", "),
        image: t.album ? t.album.image : "",
      })
    );
    [...r.artists, ...r.albums, ...r.playlists].forEach((x) => byUri.set(x.uri, x));
    const remember = (e) => {
      if (e.target.closest("a")) return; // a link to an artist/album inside a song row
      const el = e.target.closest("[data-track-uri], [data-context-uri]");
      const uri = el && (el.dataset.trackUri || el.dataset.contextUri);
      if (byUri.has(uri)) Search.remember(byUri.get(uri));
    };
    const topResult = top
      ? h(
          "section",
          { class: "kfy-top-result" },
          h("h2", { class: "kfy-shelf__title" }, "Top result"),
          Card(top)
        )
      : null;
    const songs = r.tracks.length
      ? h(
          "section",
          { class: "kfy-search-songs" },
          h("h2", { class: "kfy-shelf__title" }, "Songs"),
          TrackList(r.tracks.slice(0, 6), { showAlbum: false })
        )
      : null;

    const page = h(
      "div",
      { class: "kfy-page" },
      h("div", { class: "kfy-search-top" }, topResult, songs),
      Shelf("Artists", r.artists),
      Shelf("Albums", r.albums),
      Shelf("Playlists", r.playlists)
    );
    // Capture phase: play buttons stop their clicks from bubbling up, so
    // listen on the way down instead.
    page.addEventListener("click", remember, true);
    page.addEventListener("dblclick", remember, true);
    return page;
  },

  /* ---- Settings ---------------------------------------------------------- */
  async settings(route, onDispose) {
    return SettingsPanel.page(onDispose);
  },

  /* ---- Playlist ---------------------------------------------------------- */
  async playlist(route) {
    const p = await Api.playlist(route.id);
    const list = TrackList(p.tracks, { contextUri: p.entity.uri });
    return h(
      "div",
      { class: "kfy-page" },
      PageHeader({
        item: p.entity,
        label: "Playlist",
        description: p.description,
        meta: [p.owner, `${formatNumber(p.total)} songs`],
        playContext: p.entity.uri,
      }),
      p.tracks.length ? list : States.empty("This playlist is empty"),
      LoadMore(list, p)
    );
  },

  /* ---- Album ------------------------------------------------------------- */
  async album(route) {
    const a = await Api.album(route.id);
    const list = TrackList(a.tracks, { contextUri: a.entity.uri, showAlbum: false, showArt: false });
    const totalMs = a.tracks.reduce((sum, t) => sum + t.durationMs, 0);
    return h(
      "div",
      { class: "kfy-page" },
      PageHeader({
        item: a.entity,
        label: a.kind,
        meta: [
          a.artists.map((x) => x.name).join(", "),
          a.year,
          `${a.total} songs`,
          a.nextOffset == null ? formatLongDuration(totalMs) : "",
        ],
        playContext: a.entity.uri,
      }),
      list,
      LoadMore(list, a)
    );
  },

  /* ---- Artist ------------------------------------------------------------ */
  async artist(route) {
    const a = await Api.artist(route.id);
    return h(
      "div",
      { class: "kfy-page" },
      PageHeader({
        item: a.entity,
        label: "Artist",
        meta: [
          a.listeners ? `${formatNumber(a.listeners)} monthly listeners` : "",
          a.followers ? `${formatNumber(a.followers)} followers` : "",
        ],
        playContext: a.entity.uri,
      }),
      a.topTracks.length
        ? h(
            "section",
            {},
            h("h2", { class: "kfy-shelf__title" }, "Popular"),
            TrackList(a.topTracks.slice(0, 10), { contextUri: a.entity.uri })
          )
        : null,
      Shelf("Discography", a.albums)
    );
  },

  /* ---- Liked Songs ------------------------------------------------------- */
  async liked() {
    const [page, me] = await Promise.all([Api.liked(), Api.me().catch(() => null)]);
    const contextUri = me && me.id ? `spotify:user:${me.id}:collection` : null;
    const list = TrackList(page.tracks, { contextUri });
    return h(
      "div",
      { class: "kfy-page" },
      PageHeader({
        item: { type: "liked" },
        label: "Playlist",
        title: "Liked Songs",
        meta: [me && me.name, `${formatNumber(page.total)} songs`],
        playContext: contextUri,
      }),
      page.tracks.length ? list : States.empty("Songs you like will appear here", "Save songs by tapping the heart."),
      LoadMore(list, page)
    );
  },
};

const Views = (() => {
  let container;
  let token = 0; // ignores results from pages the user already left

  // Clean-up functions registered by the current page (timers, listeners).
  let disposers = [];
  function dispose() {
    disposers.forEach((fn) => {
      try {
        fn();
      } catch (err) {
        warn("Page clean-up failed", err);
      }
    });
    disposers = [];
  }

  async function show(route) {
    const mine = ++token;
    const page = PAGES[route.name];
    dispose();
    container.dataset.page = route.name;
    const onDispose = (fn) => {
      if (mine === token) disposers.push(fn);
      else fn(); // the user already left this page
    };

    if (!page) {
      container.replaceChildren(States.empty("Page not found"));
      return;
    }

    // Only show a spinner if loading takes a moment, to avoid flicker.
    const spinnerTimer = setTimeout(() => {
      if (mine === token) container.replaceChildren(States.loading());
    }, 150);

    try {
      const content = await page(route, onDispose);
      if (mine !== token) return;
      container.replaceChildren(content);
      container.scrollTop = route.scroll || 0;
      Highlight.refresh();
    } catch (err) {
      if (mine !== token) return;
      warn(`Page "${route.name}" failed`, err);
      container.replaceChildren(States.error(err.message || String(err), () => show(route)));
    } finally {
      clearTimeout(spinnerTimer);
    }
  }

  return {
    mount(element) {
      container = element;
      Router.onChange((route, previous) => {
        if (previous) previous.scroll = container.scrollTop; // restored on Back
        show(route);
      });
      show(Router.current());
    },
    reload: () => show(Router.current()),
  };
})();
