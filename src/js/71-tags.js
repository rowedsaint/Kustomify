/* ==========================================================================
 * 71-tags.js
 * --------------------------------------------------------------------------
 * Your own tags and notes on songs ("gym", "chill", "for the car"...).
 * Right-click a song > Tags and note. Songs with tags show them in lists,
 * and the Tags page (Your space > Your tags) plays everything with a tag.
 *
 *   Tags.get(uri)          -> { tags: [], note: "" } or null
 *   Tags.edit(track)       opens the tags-and-note dialog
 *   Tags.all()             -> [{ tag, count }] most used first
 *   Tags.songs(tag)        -> songs with that tag (track-like objects)
 *   Tags.onChange(fn)
 *
 * Kept on this computer (localStorage), like the listening history.
 * ========================================================================== */

const Tags = (() => {
  const STORAGE_KEY = "kustomify:tags:v1";
  // { songs: { uri: { tags: [], note, name, artist, artistUri, image, albumUri } } }
  let data = load();
  const listeners = new Set();

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      return { songs: saved && typeof saved.songs === "object" && saved.songs ? saved.songs : {} };
    } catch (_) {
      return { songs: {} };
    }
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (err) {
      warn("Couldn't save tags", err);
    }
    listeners.forEach((fn) => {
      try {
        fn();
      } catch (e) {
        warn("Tags listener failed", e);
      }
    });
  }

  const clean = (tag) => String(tag || "").trim().toLowerCase().replace(/\s+/g, " ").slice(0, 24);

  function all() {
    const counts = new Map();
    Object.values(data.songs).forEach((s) => s.tags.forEach((t) => counts.set(t, (counts.get(t) || 0) + 1)));
    return [...counts.entries()].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  }

  function set(track, tags, note) {
    const uri = track.uri;
    tags = [...new Set(tags.map(clean).filter(Boolean))];
    note = String(note || "").trim().slice(0, 500);
    if (!tags.length && !note) delete data.songs[uri];
    else {
      const artist = (track.artists && track.artists[0]) || {};
      data.songs[uri] = {
        tags,
        note,
        name: track.name || (data.songs[uri] && data.songs[uri].name) || "",
        artist: artist.name || "",
        artistUri: artist.uri || null,
        image: track.image || (track.album && track.album.image) || null,
        albumUri: track.albumUri || (track.album && track.album.uri) || null,
      };
    }
    save();
  }

  /** The dialog: tag chips to toggle, a box for a new tag, and a note. */
  function edit(track) {
    const current = data.songs[track.uri] || { tags: [], note: "" };
    const chosen = new Set(current.tags);
    return Dialog.custom((box, done, buttons) => {
      const chipsEl = h("div", { class: "kfy-chips kfy-tag-chips" });
      const drawChips = () => {
        const known = [...new Set([...all().map((t) => t.tag), ...chosen])];
        setChildren(
          chipsEl,
          known.length
            ? known.map((tag) =>
                h(
                  "button",
                  {
                    type: "button",
                    class: "kfy-chip" + (chosen.has(tag) ? " is-active" : ""),
                    onClick: () => {
                      chosen.has(tag) ? chosen.delete(tag) : chosen.add(tag);
                      drawChips();
                    },
                  },
                  tag
                )
              )
            : h("span", { class: "kfy-settings__note" }, "No tags yet: type one below.")
        );
      };
      const input = h("input", { type: "text", class: "kfy-input", placeholder: "New tag, then Enter (e.g. gym)", maxlength: "24" });
      input.addEventListener("keydown", (e) => {
        e.stopPropagation();
        if (e.key === "Enter" && clean(input.value)) {
          chosen.add(clean(input.value));
          input.value = "";
          drawChips();
        }
      });
      const note = h("textarea", { class: "kfy-input kfy-textarea", placeholder: "A note about this song (optional)", maxlength: "500", rows: "3" });
      note.value = current.note || "";
      note.addEventListener("keydown", (e) => e.stopPropagation());
      drawChips();
      box.append(
        h("h2", {}, "Tags and note"),
        h("p", {}, track.name || ""),
        chipsEl,
        input,
        note,
        buttons(done, "Save", () => {
          if (clean(input.value)) chosen.add(clean(input.value));
          set(track, [...chosen], note.value);
          return true;
        })
      );
    });
  }

  function songs(tag) {
    return Object.entries(data.songs)
      .filter(([, s]) => s.tags.includes(tag))
      .map(([uri, s]) => ({
        type: "track",
        uri,
        id: uri.split(":").pop(),
        name: s.name,
        artists: [{ name: s.artist, uri: s.artistUri }],
        album: s.albumUri || s.image ? { uri: s.albumUri, image: s.image, name: "" } : null,
        durationMs: 0,
        durationText: s.note ? "\u270E" : "",
      }));
  }

  return {
    get: (uri) => data.songs[uri] || null,
    has: (uri) => !!data.songs[uri],
    edit,
    set,
    all,
    songs,
    /** For backups. */
    export: () => JSON.parse(JSON.stringify(data)),
    import(value) {
      if (value && typeof value.songs === "object") {
        data = { songs: value.songs };
        save();
      }
    },
    onChange: (fn) => listeners.add(fn),
  };
})();

/* ---- The Tags page: every tag, and the songs with the one you pick ----------- */

PAGES.tags = async (route) => {
  const list = Tags.all();
  const current = route.id || (list[0] && list[0].tag);
  const page = h("div", { class: "kfy-page kfy-page--tags" });
  const header = h(
    "header",
    { class: "kfy-stats__header" },
    h("div", { class: "kfy-page-header__label" }, "Your tags"),
    h("h1", { class: "kfy-page-header__title" }, current ? current : "Tags"),
    h("p", { class: "kfy-page-header__description" }, "Right-click any song and choose Tags and note to tag it.")
  );
  if (!list.length) {
    page.append(header, States.empty("No tags yet", "Right-click a song, choose Tags and note, and give it a tag like \u201Cgym\u201D or \u201Cchill\u201D."));
    return page;
  }
  const songs = Tags.songs(current);
  const chips = h(
    "div",
    { class: "kfy-chips" },
    list.map(({ tag, count }) =>
      h("button", { type: "button", class: "kfy-chip" + (tag === current ? " is-active" : ""), onClick: () => Router.replace({ name: "tags", id: tag }) }, `${tag} \u00B7 ${count}`)
    )
  );
  const actions = songs.length ? songListActions(songs, `${current[0].toUpperCase()}${current.slice(1)}`) : null;
  header.append(chips);
  if (actions) header.append(actions);
  page.append(header, TrackList(songs, { showAlbum: false }));
  return page;
};
