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
    const shows = Settings.get("library.shows") !== false;
    const podcasts = shows ? r.podcasts || [] : [];
    const audiobooks = shows ? r.audiobooks || [] : [];
    if (!r.tracks.length && !r.artists.length && !r.albums.length && !r.playlists.length && !podcasts.length && !audiobooks.length) {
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
    [...r.artists, ...r.albums, ...r.playlists, ...podcasts, ...audiobooks].forEach((x) => byUri.set(x.uri, x));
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
      Shelf("Playlists", r.playlists),
      Shelf("Podcasts", podcasts),
      Shelf("Audiobooks", audiobooks)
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
    // Your own playlists get "Remove from this playlist" in the right-click menu.
    const list = TrackList(p.tracks, { contextUri: p.entity.uri, editablePlaylist: p.canEdit ? p.entity.uri : null });
    return h(
      "div",
      { class: "kfy-page" },
      PageHeader({
        item: p.entity,
        label: "Playlist",
        description: p.description,
        meta: [p.owner, `${formatNumber(p.total)} songs`],
        playContext: p.entity.uri,
        actions: [PlaylistTools.button(p, () => Views.reload())].filter(Boolean),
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

  /* ---- Podcast or audiobook ---------------------------------------------- */
  // Spotify keeps both as "shows": a podcast lists its episodes newest
  // first, an audiobook its chapters in order.
  async show(route) {
    const uri = `spotify:show:${route.id}`;
    let s;
    try {
      s = await Api.show(route.id);
    } catch (err) {
      // Spotify's show service isn't there or failed: offer its own page.
      warn("Show page failed", err);
      return h(
        "div",
        { class: "kfy-page" },
        States.error(err.message || String(err), () => Views.reload()),
        h("div", { class: "kfy-state" }, h("button", { type: "button", class: "kfy-btn", onClick: () => Shell.openInSpotify(uri) }, "Open in Spotify's view"))
      );
    }
    const list = EpisodeList(s.tracks, { contextUri: uri, isBook: s.isBook });
    const word = s.isBook ? "chapters" : "episodes";
    return h(
      "div",
      { class: "kfy-page kfy-page--show" },
      PageHeader({
        item: s.entity,
        label: s.isBook ? "Audiobook" : "Podcast",
        description: s.description,
        meta: [s.by, s.total ? `${formatNumber(s.total)} ${word}` : ""],
        playContext: uri,
        actions: [FollowButton(s.entity, s.isBook ? ["Save", "Saved"] : ["Follow", "Following"])],
      }),
      h("section", {}, h("h2", { class: "kfy-shelf__title" }, s.isBook ? "Chapters" : "All episodes"), s.tracks.length ? list : States.empty(`No ${word} yet`)),
      LoadMore(list, s)
    );
  },

  /* ---- Your podcasts and audiobooks -------------------------------------- */
  async podcasts() {
    const lib = await Library.data();
    const podcasts = (lib && lib.podcasts) || [];
    const audiobooks = (lib && lib.audiobooks) || [];
    return h(
      "div",
      { class: "kfy-page" },
      h(
        "header",
        { class: "kfy-stats__header" },
        h("div", { class: "kfy-page-header__label" }, "Your Library"),
        h("h1", { class: "kfy-page-header__title" }, "Podcasts and audiobooks")
      ),
      podcasts.length || audiobooks.length
        ? null
        : States.empty("Nothing here yet", "Search for a podcast or an audiobook and follow it to see it here."),
      Shelf("Podcasts you follow", podcasts),
      Shelf("Your audiobooks", audiobooks)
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

  /* ---- Your listening stats ---------------------------------------------- */
  // Counted by Kustomify itself (61-history.js), so it starts from the day
  // you installed it. Period chips: this week / month / year / all time.
  async stats(route, onDispose) {
    const page = h("div", { class: "kfy-page kfy-page--stats" });
    const render = () => {
      const period = Settings.get("home.statsPeriod");
      const st = History.stats(period);
      const chips = h(
        "div",
        { class: "kfy-chips" },
        Object.entries(History.PERIOD_LABELS).map(([value, label]) =>
          h(
            "button",
            { type: "button", class: "kfy-chip" + (value === period ? " is-active" : ""), onClick: () => Settings.set("home.statsPeriod", value) },
            label
          )
        )
      );
      const since = st.since ? new Date(st.since).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : null;
      const header = h(
        "header",
        { class: "kfy-stats__header" },
        h("div", { class: "kfy-page-header__label" }, "Your listening"),
        h("h1", { class: "kfy-page-header__title" }, "Stats"),
        h("p", { class: "kfy-page-header__description" }, since ? `Counted by Kustomify since ${since}.` : "Kustomify counts the songs you play from now on."),
        chips,
        h(
          "div",
          { class: "kfy-page-header__actions" },
          h("button", { type: "button", class: "kfy-pill-btn kfy-tools-btn", onClick: () => Router.go({ name: "recap" }) }, icon("sparkle"), "Monthly recap")
        )
      );
      if (!st.plays) {
        setChildren(page, header, States.empty("Nothing counted for this period yet", "A song counts once you've listened for 30 seconds."));
        return;
      }
      const tiles = h(
        "div",
        { class: "kfy-stats__tiles" },
        [
          [formatNumber(st.minutes), "minutes listened"],
          [formatNumber(st.plays), "plays"],
          [formatNumber(st.songs.length), "different songs"],
          [formatNumber(st.artists.length), "different artists"],
        ].map(([n, label]) => h("div", { class: "kfy-stats__tile" }, h("strong", {}, n), h("span", {}, label)))
      );
      // The plays in this period, for the heatmap; all plays for the calendar and streaks.
      const all = History.all();
      const from = period === "all" ? 0 : Date.now() - { week: 7, month: 30, year: 365 }[period] * 86400000;
      const streak = Insights.streaks(all);
      const style = Insights.personality(all.filter((p) => p.t >= from));
      const extras = [
        h(
          "div",
          { class: "kfy-stats__tiles" },
          [
            [String(streak.current), streak.current === 1 ? "day streak now" : "days in a row now"],
            [String(streak.longest), "longest streak (days)"],
            style ? [style[0], style[1]] : null,
          ]
            .filter(Boolean)
            .map(([n, label]) => h("div", { class: "kfy-stats__tile" }, h("strong", {}, n), h("span", {}, label)))
        ),
        h("section", { class: "kfy-shelf" }, h("h2", { class: "kfy-shelf__title" }, "When you listen"), Insights.heatmap(all.filter((p) => p.t >= from))),
        h("section", { class: "kfy-shelf" }, h("h2", { class: "kfy-shelf__title" }, "Days you listened"), Insights.calendar(all)),
      ];
      const topArtists = st.artists.slice(0, 10).map((a) => ({ ...a, subtitle: `${a.plays} ${a.plays === 1 ? "play" : "plays"}` }));
      setChildren(
        page,
        header,
        tiles,
        h("section", { class: "kfy-shelf" }, h("h2", { class: "kfy-shelf__title" }, "Top songs"), TrackList(st.songs.slice(0, 20).map((x) => ({ ...x, durationText: `${x.plays} ${x.plays === 1 ? "play" : "plays"}` })), { showAlbum: false })),
        Shelf("Top artists", topArtists, (a) => (a.uri ? Card(a) : null)),
        ...extras
      );
    };
    render();
    const off = Settings.onChange((path) => path === "home.statsPeriod" && render());
    onDispose(() => typeof off === "function" && off());
    return page;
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
