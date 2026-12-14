/* ==========================================================================
 * 50-components.js
 * --------------------------------------------------------------------------
 * Reusable building blocks for pages:
 *   Card        square tile (playlist / album / artist), with a play button
 *   Shelf       titled grid of cards
 *   TrackList   numbered list of songs
 *   PageHeader  big artwork + title + play button
 *   States      loading / error / empty messages
 *   Highlight   marks whatever is playing right now
 * ========================================================================== */

/* ---- Artwork --------------------------------------------------------------- */

function Artwork(src, type, extraClass) {
  const fallbackIcon = { artist: "user", album: "disc", liked: "heartFilled", show: "podcast", audiobook: "book" }[type] || "music";
  const classes = ["kfy-art"];
  if (type === "artist") classes.push("kfy-art--round");
  if (type === "liked") classes.push("kfy-art--liked");
  if (extraClass) classes.push(extraClass);
  const box = h("div", { class: classes.join(" ") });
  if (src) {
    const img = h("img", { src, alt: "", loading: "lazy", draggable: "false" });
    img.addEventListener("error", () => img.replaceWith(icon(fallbackIcon)));
    box.append(img);
  } else {
    box.append(icon(fallbackIcon));
  }
  return box;
}

/** Plays a playlist, album or artist (an "entity") from the start. */
function playEntity(item) {
  return Player.playContext(item.uri).catch((err) => States.toast(`Couldn't play: ${err.message}`));
}

/** Opens an entity in Kustomify, or in Spotify's own view if Kustomify has no page for it. */
function openEntity(uri) {
  if (!Router.openUri(uri)) Shell.openInSpotify(uri);
}

/* ---- Card ------------------------------------------------------------------ */

/**
 * @param item     normalised entity (or track-like object for TrackCard)
 * @param options  onOpen(item): what clicking the card does (default: open its page)
 *                 onPlay(item): what the round play button does (default: play it)
 *                 dataset:      extra data-* attributes (used for highlighting)
 */
function Card(item, { onOpen, onPlay, dataset } = {}) {
  const open = () => (onOpen ? onOpen(item) : openEntity(item.uri));
  const play = iconButton(
    "play",
    `Play ${item.name}`,
    (e) => {
      e.stopPropagation();
      (onPlay || playEntity)(item);
    },
    "kfy-card__play"
  );

  const card = h(
    "div",
    {
      class: "kfy-card",
      role: "button",
      tabindex: "0",
      title: item.name,
      dataset: dataset || { contextUri: item.uri },
      onClick: open,
      onKeydown: (e) => {
        if (e.key === "Enter") open();
      },
    },
    h("div", { class: "kfy-card__art" }, Artwork(item.image, item.type), play),
    h("div", { class: "kfy-card__title" }, item.name),
    h("div", { class: "kfy-card__subtitle" }, item.subtitle || "")
  );
  return ContextMenu.bind(card, item.track || item);
}

/** A card for a single song (e.g. "Recently played"): opens its album, plays the song. */
function TrackCard(t) {
  const item = {
    type: "track",
    uri: t.uri,
    name: t.name,
    subtitle: t.artists.map((a) => a.name).join(", "),
    image: t.album ? t.album.image : "",
    track: t,
  };
  return Card(item, {
    onOpen: () => (t.album && t.album.uri ? openEntity(t.album.uri) : Player.playTrack(t.uri)),
    onPlay: () => Player.playTrack(t.uri),
    dataset: { trackUri: t.uri },
  });
}

/* ---- Shelf ----------------------------------------------------------------- */

function Shelf(title, items, makeCard = Card) {
  if (!items || !items.length) return null;
  return h(
    "section",
    { class: "kfy-shelf" },
    h("h2", { class: "kfy-shelf__title" }, title),
    h("div", { class: "kfy-shelf__grid" }, items.map((item) => makeCard(item)))
  );
}

/* ---- Track list ------------------------------------------------------------ */

/**
 * @param tracks   array of normalised tracks
 * @param options  contextUri: play the list as a playlist/album (recommended)
 *                 showAlbum:  show the album column (off for album pages)
 *                 showArt:    show small cover art
 *                 numberFrom: first track number
 *                 editablePlaylist: uri of your own playlist this list shows
 *                   (adds "Remove from this playlist" to the right-click menu)
 */
function TrackList(tracks, { contextUri = null, showAlbum = true, showArt = true, numberFrom = 1, editablePlaylist = null } = {}) {
  const list = h("div", { class: "kfy-tracks" + (showAlbum ? "" : " kfy-tracks--no-album"), role: "list" });

  const play = (t) => {
    const action = contextUri ? Player.playContext(contextUri, t.uri) : Player.playTrack(t.uri);
    Promise.resolve(action).catch((err) => States.toast(`Couldn't play: ${err.message}`));
  };

  function row(t, i) {
    const artists = h("div", { class: "kfy-track__artists" });
    t.artists.forEach((a, n) => {
      if (n) artists.append(", ");
      artists.append(h("a", { onClick: (e) => (e.stopPropagation(), a.uri && openEntity(a.uri)) }, a.name));
    });

    const el = h(
      "div",
      {
        class: "kfy-track",
        role: "listitem",
        tabindex: "0",
        dataset: { trackUri: t.uri },
        onDblclick: () => play(t),
        onKeydown: (e) => {
          if (e.key === "Enter") play(t);
        },
      },
      h(
        "div",
        { class: "kfy-track__index" },
        h("span", { class: "kfy-track__number" }, String(numberFrom + i)),
        iconButton("play", `Play ${t.name}`, (e) => (e.stopPropagation(), play(t)), "kfy-track__play")
      ),
      h(
        "div",
        { class: "kfy-track__main" },
        showArt ? Artwork(t.album && t.album.image, "track", "kfy-art--small") : null,
        h(
          "div",
          { class: "kfy-track__text" },
          h("div", { class: "kfy-track__name" }, t.name, t.explicit ? h("span", { class: "kfy-badge", title: "Explicit" }, "E") : null, tagBadges(t.uri)),
          artists
        )
      ),
      showAlbum
        ? h(
            "a",
            { class: "kfy-track__album", onClick: (e) => (e.stopPropagation(), t.album && t.album.uri && openEntity(t.album.uri)) },
            (t.album && t.album.name) || ""
          )
        : null,
      h(
        "div",
        { class: "kfy-track__end" },
        h("div", { class: "kfy-track__duration" }, t.durationText || formatTime(t.durationMs)), // durationText: e.g. "12 plays" on the Stats page
        ContextMenu.moreButton(t.name)
      )
    );
    return ContextMenu.bind(el, t, editablePlaylist ? { playlistUri: editablePlaylist, onRemoved: () => el.remove() } : null);
  }

  let count = 0;
  /** Append more tracks (for "Load more"). */
  list.addTracks = (more) => {
    more.forEach((t) => list.append(row(t, count++)));
    Highlight.refresh();
  };
  list.addTracks(tracks);
  return list;
}

/**
 * "Load more" button that fetches the next page into a TrackList.
 * `page` is a page of tracks from Api: { nextOffset, loadMore(offset) }.
 *
 * With Settings > Playlists > "Load the whole list as you scroll" on (the
 * default), the next page loads by itself a little before you reach the
 * bottom, so a long list scrolls on like Spotify's. If a page fails, it
 * stops and leaves the button, so it never keeps retrying.
 */
function LoadMore(list, page) {
  if (!page || page.nextOffset == null || !page.loadMore) return null;
  let offset = page.nextOffset;
  let loading = false;
  let watcher = null;
  const button = h("button", { type: "button", class: "kfy-btn kfy-load-more" }, "Load more");

  async function load() {
    if (loading || offset == null) return;
    loading = true;
    button.disabled = true;
    button.textContent = "Loading\u2026";
    try {
      const more = await page.loadMore(offset);
      list.addTracks(more.tracks);
      offset = more.nextOffset;
      if (offset == null) {
        if (watcher) watcher.disconnect();
        button.remove();
        return;
      }
      // Still near the bottom (a short page)? Watching again checks at once.
      if (watcher) {
        watcher.unobserve(button);
        watcher.observe(button);
      }
    } catch (err) {
      if (watcher) watcher.disconnect();
      watcher = null;
      States.toast(`Couldn't load more: ${err.message}`);
    } finally {
      loading = false;
      button.disabled = false;
      button.textContent = "Load more";
    }
  }
  button.addEventListener("click", load);

  // Start watching once the button is on the page, inside its scrolling view.
  if (Settings.get("playlists.autoLoad") !== false && typeof IntersectionObserver === "function") {
    let tries = 0;
    const watch = () => {
      if (!button.isConnected) return ++tries < 120 && requestAnimationFrame(watch); // about 2 seconds
      watcher = new IntersectionObserver((entries) => entries.some((x) => x.isIntersecting) && load(), {
        root: button.closest(".kfy-view"),
        rootMargin: "0px 0px 900px 0px", // about 15 songs before the end
      });
      watcher.observe(button);
    };
    requestAnimationFrame(watch);
  }
  return button;
}

/** Your own tags on a song (71-tags.js), as small labels after its name. */
function tagBadges(uri) {
  const info = typeof Tags !== "undefined" && Tags.get(uri);
  if (!info || !info.tags.length) return null;
  return h(
    "span",
    { class: "kfy-track__tags", title: info.note || info.tags.join(", ") },
    info.tags.slice(0, 3).map((tag) => h("span", { class: "kfy-track__tag", onClick: (e) => (e.stopPropagation(), Router.go({ name: "tags", id: tag })) }, tag))
  );
}

/* ---- Episode list (podcasts and audiobooks) ------------------------------- */

/**
 * Episodes of a podcast (cover, name, a line of the description, date and
 * length) or chapters of an audiobook (number instead of the cover).
 * Double-click or the play button plays it from the show. Has addTracks()
 * like TrackList, so LoadMore works with it.
 */
function EpisodeList(episodes, { contextUri, isBook = false } = {}) {
  const box = h("div", { class: "kfy-episodes" + (isBook ? " kfy-episodes--book" : ""), role: "list" });
  let count = 0;
  const dateText = (ms) => (ms ? new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");

  function row(ep, number) {
    const play = () => Player.playContext(contextUri, ep.uri).catch((err) => States.toast(`Couldn't play: ${err.message}`));
    const left = ep.durationMs && ep.progressMs && !ep.played ? ep.durationMs - ep.progressMs : 0;
    const meta = [
      ep.played ? "Played" : "",
      isBook ? "" : dateText(ep.date),
      left ? `${formatLongDuration(left)} left` : ep.durationMs ? formatLongDuration(ep.durationMs) : "",
    ].filter(Boolean);
    const el = h(
      "div",
      {
        class: "kfy-episode" + (ep.played ? " is-played" : ""),
        role: "listitem",
        tabindex: "0",
        dataset: { trackUri: ep.uri },
        onDblclick: play,
        onKeydown: (e) => e.key === "Enter" && play(),
      },
      isBook ? h("div", { class: "kfy-episode__num" }, String(number)) : Artwork(ep.image, "track", "kfy-episode__art"),
      h(
        "div",
        { class: "kfy-episode__text" },
        h("div", { class: "kfy-episode__name" }, ep.name, ep.explicit ? h("span", { class: "kfy-badge", title: "Explicit" }, "E") : null),
        !isBook && ep.description ? h("p", { class: "kfy-episode__desc" }, ep.description) : null,
        h("div", { class: "kfy-episode__meta" }, meta.join(DOT)),
        ep.progressMs && ep.durationMs && !ep.played
          ? h("div", { class: "kfy-episode__progress" }, h("span", { style: `width:${Math.min(100, (ep.progressMs / ep.durationMs) * 100).toFixed(1)}%` }))
          : null
      ),
      h("div", { class: "kfy-episode__end" }, ContextMenu.moreButton(ep.name), iconButton("play", "Play", (e) => (e.stopPropagation(), play()), "kfy-episode__play"))
    );
    return ContextMenu.bind(el, ep);
  }

  box.addTracks = (more) => {
    more.forEach((ep) => box.append(row(ep, ++count)));
    Highlight.refresh();
  };
  box.addTracks(episodes);
  return box;
}

/**
 * A pill that follows / saves something (a podcast, an audiobook) and shows
 * whether you already do. labels: [not saved, saved].
 */
function FollowButton(item, labels) {
  let saved = false;
  const button = h("button", { type: "button", class: "kfy-pill-btn kfy-tools-btn" }, labels[0]);
  const show = () => {
    button.textContent = labels[saved ? 1 : 0];
    button.classList.toggle("is-on", saved);
  };
  Api.inLibrary([item.uri])
    .then(([found]) => ((saved = !!found), show()))
    .catch(() => {});
  button.addEventListener("click", async () => {
    try {
      await Api.setInLibrary([item.uri], !saved);
      saved = !saved;
      show();
      Library.refresh();
    } catch (err) {
      States.toast(`Couldn't change Your Library: ${err.message}`);
    }
  });
  return button;
}

/* ---- Page header ----------------------------------------------------------- */

function PageHeader({ item, label, title, meta = [], description = "", playContext = null, actions = [] }) {
  const playButton = playContext
    ? h(
        "button",
        {
          type: "button",
          class: "kfy-play-big",
          title: "Play",
          "aria-label": "Play",
          onClick: () => Player.playContext(playContext).catch((err) => States.toast(`Couldn't play: ${err.message}`)),
        },
        icon("play")
      )
    : null;

  return h(
    "header",
    { class: "kfy-page-header" },
    Artwork(item && item.image, item ? item.type : "playlist", "kfy-art--hero"),
    h(
      "div",
      { class: "kfy-page-header__text" },
      label ? h("div", { class: "kfy-page-header__label" }, label) : null,
      h("h1", { class: "kfy-page-header__title" }, title || (item && item.name) || ""),
      description ? h("p", { class: "kfy-page-header__description" }, description) : null,
      h("div", { class: "kfy-page-header__meta" }, meta.filter(Boolean).join(DOT)),
      playButton || actions.length ? h("div", { class: "kfy-page-header__actions" }, playButton, actions) : null
    )
  );
}

/* ---- States ---------------------------------------------------------------- */

const States = {
  loading() {
    return h("div", { class: "kfy-state" }, h("div", { class: "kfy-spinner", "aria-label": "Loading" }));
  },

  error(message, retry) {
    return h(
      "div",
      { class: "kfy-state" },
      h("p", { class: "kfy-state__title" }, "Something went wrong"),
      h("p", { class: "kfy-state__text" }, message),
      retry ? h("button", { type: "button", class: "kfy-btn", onClick: retry }, "Try again") : null
    );
  },

  empty(title, text) {
    return h("div", { class: "kfy-state" }, h("p", { class: "kfy-state__title" }, title), text ? h("p", { class: "kfy-state__text" }, text) : null);
  },

  /** Short message at the bottom of the window. */
  toast(message) {
    const el = h("div", { class: "kfy-toast", role: "status" }, message);
    (document.getElementById("kfy-app") || document.body).append(el);
    setTimeout(() => el.classList.add("is-leaving"), 3200);
    setTimeout(() => el.remove(), 3600);
  },
};

/* ---- Highlight what is playing --------------------------------------------- */

const Highlight = {
  refresh() {
    const app = document.getElementById("kfy-app");
    if (!app) return;
    app.querySelectorAll(".is-current").forEach((el) => el.classList.remove("is-current"));
    const current = Player.track();
    const context = Player.contextUri();
    const mark = (attr, value) => {
      if (!value) return;
      app.querySelectorAll(`[data-${attr}="${CSS.escape(value)}"]`).forEach((el) => el.classList.add("is-current"));
    };
    mark("track-uri", current && current.uri);
    mark("context-uri", context);
  },
};
