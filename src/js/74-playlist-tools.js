/* ==========================================================================
 * 74-playlist-tools.js
 * --------------------------------------------------------------------------
 * The "Tools" button on a playlist page, and wallpapers per playlist.
 *
 * Tools (Settings > Playlists > Playlist tools):
 *   Remove duplicates      your own playlists only; asks first
 *   Make a sorted copy     by title, artist, album, date added, length or
 *                          shuffled, as a NEW playlist (the original stays)
 *   Merge with...          this playlist + another one -> a new playlist
 *   Set / remove wallpaper a picture behind Kustomify for this playlist
 *   Copy link
 *
 * Wallpapers (Settings > Playlists > Wallpapers) are stored in
 * playlists.wallpaperList as { "spotify:playlist:...": { name, image } }.
 * Which one shows depends on playlists.wallpaperWhen:
 *   viewing  while you look at that playlist's page
 *   playing  while you play from that playlist
 *   both     either (the page you're looking at wins)
 * ========================================================================== */

const PlaylistTools = (() => {
  const SORTS = [
    ["title", "Title (A to Z)", (a, b) => a.name.localeCompare(b.name)],
    ["artist", "Artist (A to Z)", (a, b) => artistOf(a).localeCompare(artistOf(b)) || a.name.localeCompare(b.name)],
    ["album", "Album (A to Z)", (a, b) => ((a.album && a.album.name) || "").localeCompare((b.album && b.album.name) || "")],
    ["added", "Date added (newest first)", (a, b) => (b.addedAt || 0) - (a.addedAt || 0)],
    ["length", "Length (shortest first)", (a, b) => a.durationMs - b.durationMs],
    ["shuffle", "Shuffled", null],
  ];

  const artistOf = (t) => (t.artists[0] && t.artists[0].name) || "";
  const playable = (t) => t && /^spotify:(track|episode):/.test(t.uri);

  async function busy(message, fn, done) {
    States.toast(message);
    try {
      const result = await fn();
      if (done) States.toast(typeof done === "function" ? done(result) : done);
      return result;
    } catch (err) {
      warn(message, err);
      States.toast("That didn't work. Try again in a moment.");
      return null;
    }
  }

  /* ---- The tools ---------------------------------------------------------- */

  async function removeDuplicates(entity, onDone) {
    const tracks = await busy("Looking for duplicates\u2026", () => Api.allPlaylistTracks(entity.uri));
    if (!tracks) return;
    const seen = new Set();
    const extra = tracks.filter((t) => {
      // Same song, or the same title by the same artist (e.g. on a single and an album).
      const keys = [t.uri, `${t.name.toLowerCase()}|${artistOf(t).toLowerCase()}`];
      const dupe = keys.some((k) => seen.has(k));
      keys.forEach((k) => seen.add(k));
      return dupe && t.uid;
    });
    if (!extra.length) return States.toast("No duplicates in this playlist.");
    const ok = await Dialog.confirm({
      title: "Remove duplicates?",
      text: `${extra.length} ${extra.length === 1 ? "song appears" : "songs appear"} more than once in \u201C${entity.name}\u201D. The first copy of each stays.`,
      ok: "Remove",
    });
    if (!ok) return;
    await busy("Removing duplicates\u2026", () => Api.removeFromPlaylist(entity.uri, extra), `Removed ${extra.length} ${extra.length === 1 ? "duplicate" : "duplicates"}`);
    if (onDone) onDone();
  }

  async function sortedCopy(entity, key) {
    const sort = SORTS.find((s) => s[0] === key);
    const name = await Dialog.prompt({ title: "Make a sorted copy", text: `A new playlist, sorted by ${sort[1].toLowerCase()}. The original stays as it is.`, value: `${entity.name} (sorted)`, ok: "Create" });
    if (!name) return;
    await busy(
      "Making your copy\u2026",
      async () => {
        const tracks = (await Api.allPlaylistTracks(entity.uri)).filter(playable);
        if (sort[2]) tracks.sort(sort[2]);
        else shuffle(tracks);
        const uri = await Api.createPlaylist(name);
        await Api.addToPlaylist(uri, tracks.map((t) => t.uri));
        Library.refresh();
        return uri;
      },
      `Created \u201C${name}\u201D`
    );
  }

  async function merge(entity, other) {
    const name = await Dialog.prompt({ title: "Merge playlists", text: `\u201C${entity.name}\u201D and \u201C${other.name}\u201D together in a new playlist, without songs twice.`, value: `${entity.name} + ${other.name}`, ok: "Create" });
    if (!name) return;
    await busy(
      "Merging\u2026",
      async () => {
        const [a, b] = await Promise.all([Api.allPlaylistTracks(entity.uri), Api.allPlaylistTracks(other.uri)]);
        const uris = [...new Set([...a, ...b].filter(playable).map((t) => t.uri))];
        const uri = await Api.createPlaylist(name);
        await Api.addToPlaylist(uri, uris);
        Library.refresh();
        return uri;
      },
      `Created \u201C${name}\u201D`
    );
  }

  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
  }

  /* ---- Wallpapers ------------------------------------------------------- */

  const wallpapers = () => Settings.get("playlists.wallpaperList") || {};

  function setWallpaperFor(entity, image) {
    const next = { ...wallpapers() };
    if (image) next[entity.uri] = { name: entity.name, image };
    else delete next[entity.uri];
    // Very large pictures can be too big to save.
    if (!Settings.set("playlists.wallpaperList", next)) States.toast("That picture is too big to keep after a restart. Try a smaller one.");
    refreshWallpaper();
  }

  async function chooseWallpaper(entity) {
    const image = await Dialog.pickImage();
    if (image) {
      setWallpaperFor(entity, image);
      States.toast("Wallpaper set for this playlist");
    }
  }

  async function wallpaperFromLink(entity) {
    const link = await Dialog.prompt({ title: "Wallpaper from a link", text: "Paste a link to a picture (https://\u2026).", placeholder: "https://", ok: "Use it" });
    if (!link) return;
    if (!/^https:\/\/\S+$/i.test(link.trim())) return States.toast("That doesn't look like a picture link.");
    setWallpaperFor(entity, link.trim());
  }

  /** Puts the right wallpaper up (or takes it down) for what you're viewing/playing. */
  function refreshWallpaper() {
    const s = Settings.get("playlists");
    let image = null;
    if (s.wallpapers) {
      const list = s.wallpaperList || {};
      const route = Router.current();
      const viewing = route.name === "playlist" && route.id ? list[`spotify:playlist:${route.id}`] : null;
      const playing = list[Player.contextUri() || ""] || null;
      const pick = s.wallpaperWhen === "viewing" ? viewing : s.wallpaperWhen === "playing" ? playing : viewing || playing;
      image = pick ? pick.image : null;
    }
    Theme.setWallpaper(image);
  }

  /* ---- The Tools button -------------------------------------------------- */

  function entries(p, onChanged) {
    const e = p.entity;
    const hasWallpaper = !!wallpapers()[e.uri];
    const wallOn = Settings.get("playlists.wallpapers");
    return [
      p.canEdit ? { label: "Remove duplicates", icon: "refresh", run: () => removeDuplicates(e, onChanged) } : null,
      { label: "Make a sorted copy", icon: "queue", submenu: () => SORTS.map(([key, label]) => ({ label, run: () => sortedCopy(e, key) })) },
      {
        label: "Merge with\u2026",
        icon: "plus",
        submenu: async () => {
          const lib = await Api.library();
          return lib.playlists.filter((x) => x.uri !== e.uri).map((x) => ({ label: x.name, run: () => merge(e, x) }));
        },
      },
      "-",
      wallOn ? { label: hasWallpaper ? "Change wallpaper" : "Set a wallpaper", icon: "image", run: () => chooseWallpaper(e) } : null,
      wallOn ? { label: "Wallpaper from a link", icon: "link", run: () => wallpaperFromLink(e) } : null,
      wallOn && hasWallpaper ? { label: "Remove wallpaper", icon: "close", run: () => setWallpaperFor(e, null) } : null,
      "-",
      { label: "Copy link", icon: "link", run: () => Api.copy(`https://open.spotify.com/playlist/${e.id || e.uri.split(":").pop()}`).then(() => States.toast("Link copied")) },
    ];
  }

  /** The Tools button for a playlist page header (or null when switched off). */
  function button(p, onChanged) {
    if (!Settings.get("playlists.tools")) return null;
    const b = h(
      "button",
      {
        type: "button",
        class: "kfy-pill-btn kfy-tools-btn",
        title: "Playlist tools",
        onClick: (ev) => {
          ev.stopPropagation();
          const rect = b.getBoundingClientRect();
          ContextMenu.open(entries(p, onChanged), rect.left, rect.bottom + 6);
        },
      },
      icon("tools"),
      "Tools"
    );
    return b;
  }

  return {
    mount() {
      Router.onChange(refreshWallpaper);
      Player.on("songchange", refreshWallpaper);
      Settings.onChange((path) => {
        if (path === "*" || path.startsWith("playlists.")) refreshWallpaper();
      });
      refreshWallpaper();
    },
    button,
    refreshWallpaper,
    setWallpaperFor,
    wallpapers,
  };
})();
