/* ==========================================================================
 * 53-context-menu.js
 * --------------------------------------------------------------------------
 * Right-click menus, like Spotify's, on songs, albums, playlists and
 * artists everywhere in Kustomify.
 *
 * Anything can get a menu: ContextMenu.bind(element, item, extra) stores
 * the item on the element, and one listener on the whole app opens the
 * right menu. `item` is a song or an entity ({ type, uri, name, ... }),
 * `extra` can be { playlistUri } for "Remove from this playlist".
 * `item` may also be a function that returns the item when the menu opens
 * (the player uses this, so the menu is always about the song playing now).
 *
 * ContextMenu.open(entries, x, y) shows any list of entries:
 *   { label, icon?, run }               a normal entry
 *   { label, icon?, submenu: () => [] } opens a list beside it (may be async)
 *   "-"                                 a divider
 *
 * ContextMenu.moreButton(name) makes the \u22EF button for a row: it opens
 * the same menu as right-clicking the row, for people who don't know about
 * right-click. Settings > Right-click menus chooses when it shows.
 *
 * Settings > Right-click menus switches them off, or hides entries.
 * ========================================================================== */

const ContextMenu = (() => {
  const items = new WeakMap(); // element -> { item, extra }
  let menu = null;
  let sub = null;
  let openedBy = null; // the \u22EF button that opened the menu, if any
  let skipClick = null; // that button was pressed again: its click only closes

  const on = (key) => Settings.get(`menus.items.${key}`) !== false;
  const link = (uri) => {
    const [, type, id] = (uri || "").split(":");
    return type && id ? `https://open.spotify.com/${type}/${id}` : uri;
  };

  /** Spotify's embed player for a song, album, playlist, ... */
  const embed = (uri) => {
    const [, type, id] = (uri || "").split(":");
    const tall = type === "track" || type === "episode" ? 152 : 352;
    return `<iframe style="border-radius:12px" src="https://open.spotify.com/embed/${type}/${id}" width="100%" height="${tall}" frameborder="0" allowfullscreen allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy"></iframe>`;
  };

  /**
   * The Share list, like Spotify's: the link, the spotify: address, the
   * embed code and a short "Song by Artist" line with the link.
   */
  function shareEntries(item) {
    const copy = (text, what) => () => safely(() => Api.copy(text), "Couldn't copy", `${what} copied`);
    const url = link(item.uri);
    const by = (item.artists || []).map((a) => a.name).filter(Boolean).join(", ") || item.owner || "";
    return [
      { label: item.type === "track" || /^spotify:track:/.test(item.uri) ? "Copy song link" : "Copy link", icon: "link", run: copy(url, "Link") },
      { label: "Copy Spotify URI", icon: "link", run: copy(item.uri, "URI") },
      { label: "Copy embed code", icon: "code", run: copy(embed(item.uri), "Embed code") },
      { label: "Copy with name", icon: "copy", run: copy(`${item.name || ""}${by ? " by " + by : ""} ${url}`.trim(), "Text") },
    ];
  }

  async function safely(fn, failure, success) {
    try {
      await fn();
      if (success) States.toast(success);
    } catch (err) {
      warn(failure, err);
      States.toast(`${failure}. Try again in a moment.`);
    }
  }

  /* ---- What's in the menu ----------------------------------------------------- */

  /** "Add to playlist" list: a new playlist, then your own playlists. */
  async function playlistEntries(uris, name) {
    const mine = await Api.myPlaylists();
    return [
      {
        label: "New playlist",
        icon: "plus",
        run: async () => {
          const title = await Dialog.prompt({ title: "New playlist", value: name || "My playlist", ok: "Create" });
          if (!title) return;
          safely(async () => Api.addToPlaylist(await Api.createPlaylist(title), uris), "Couldn't create the playlist", `Added to ${title}`);
        },
      },
      "-",
      ...mine.map((p) => ({ label: p.name, run: () => safely(() => Api.addToPlaylist(p.uri, uris), `Couldn't add to ${p.name}`, `Added to ${p.name}`) })),
    ];
  }

  function trackEntries(t, extra) {
    const artist = (t.artists || []).find((a) => a.uri);
    const episode = /^spotify:episode:/.test(t.uri || "");
    const showUri = (t.show && t.show.uri) || (episode && t.album && t.album.uri) || null;
    const entries = [
      { label: "Play", icon: "play", run: () => Player.playTrack(t.uri) },
      on("queue") ? { label: "Add to queue", icon: "queue", run: () => safely(() => Player.addToQueue([t.uri]), "Couldn't add to the queue", "Added to queue") } : null,
      on("playlist") ? { label: "Add to playlist", icon: "plus", submenu: () => playlistEntries([t.uri], t.name) } : null,
      extra && extra.recent ? { label: "Remove from recently played", icon: "close", run: () => Api.hideRecent(t.uri) } : null,
      on("tags") && t.uri && t.uri.startsWith("spotify:track:") ? { label: Tags.has(t.uri) ? "Edit tags and note\u2026" : "Tags and note\u2026", icon: "tag", run: () => Tags.edit(t) } : null,
      extra && extra.playlistUri && t.uid
        ? {
            label: "Remove from this playlist",
            icon: "close",
            run: () =>
              safely(async () => {
                await Api.removeFromPlaylist(extra.playlistUri, [t]);
                if (extra.onRemoved) extra.onRemoved();
              }, "Couldn't remove the song", "Removed from the playlist"),
          }
        : null,
      on("like") ? { label: "Save to Liked Songs", icon: "heart", likeUri: t.uri } : null,
      on("goTo") ? "-" : null,
      on("goTo") && artist ? { label: "Go to artist", icon: "user", run: () => openEntity(artist.uri) } : null,
      on("goTo") && !episode && t.album && t.album.uri ? { label: "Go to album", icon: "disc", run: () => openEntity(t.album.uri) } : null,
      on("goTo") && showUri ? { label: "Go to show", icon: "podcast", run: () => openEntity(showUri) } : null,
      on("copy") ? "-" : null,
      on("copy") && /^spotify:(track|episode):/.test(t.uri || "") ? { label: "Share", icon: "share", submenu: () => shareEntries(t) } : null,
    ];
    return entries;
  }

  function entityEntries(e, extra) {
    const canSave = ["album", "playlist", "artist", "show", "audiobook"].includes(e.type);
    return [
      { label: "Play", icon: "play", run: () => playEntity(e) },
      extra && extra.recent ? { label: "Remove from recently played", icon: "close", run: () => Api.hideRecent(e.uri) } : null,
      { label: "Open", icon: "forward", run: () => openEntity(e.uri) },
      on("like") && canSave ? { label: e.type === "artist" || e.type === "show" ? "Follow" : "Save to Your Library", icon: "heart", likeUri: e.uri, entity: e.type } : null,
      on("copy") ? "-" : null,
      on("copy") && e.type !== "liked" ? { label: "Share", icon: "share", submenu: () => shareEntries(e) } : null,
    ];
  }

  /**
   * "Save to Liked Songs" turns into "Remove from Liked Songs" once
   * Spotify says it's saved (it asks while the menu is open).
   */
  function likeEntry(entry) {
    const button = row({ label: entry.label, icon: entry.icon });
    let saved = false;
    const labels = {
      track: ["Save to Liked Songs", "Remove from Liked Songs"],
      artist: ["Follow", "Unfollow"],
      other: ["Save to Your Library", "Remove from Your Library"],
    }[entry.entity === "artist" || entry.entity === "show" ? "artist" : entry.entity ? "other" : "track"];
    Api.inLibrary([entry.likeUri])
      .then(([found]) => {
        saved = !!found;
        button.querySelector(".kfy-menu__label").textContent = labels[saved ? 1 : 0];
        button.classList.toggle("is-on", saved);
      })
      .catch(() => {});
    button.addEventListener("click", () => {
      close();
      safely(() => Api.setInLibrary([entry.likeUri], !saved), "Couldn't change Your Library", saved ? "Removed" : "Saved");
    });
    return button;
  }

  /* ---- Drawing ------------------------------------------------------------------ */

  function row(entry) {
    return h(
      "button",
      { type: "button", class: "kfy-menu__item" + (entry.active ? " is-on" : ""), role: "menuitem", "aria-checked": entry.active ? "true" : null },
      entry.icon ? icon(entry.icon) : h("span", { class: "kfy-menu__space" }),
      h("span", { class: "kfy-menu__label" }, entry.label),
      entry.hint ? h("span", { class: "kfy-menu__hint" }, entry.hint) : null,
      entry.submenu ? icon("forward", "kfy-menu__more") : null
    );
  }

  function build(entries, isSub) {
    const box = h("div", { class: "kfy-menu" + (isSub ? " kfy-menu--sub" : ""), role: "menu" });
    const clean = entries.filter(Boolean).filter((e, i, all) => e !== "-" || (i > 0 && all[i - 1] !== "-" && i < all.length - 1));
    for (const entry of clean) {
      if (entry === "-") {
        box.append(h("div", { class: "kfy-menu__line" }));
        continue;
      }
      if (entry.likeUri) {
        box.append(likeEntry(entry));
        continue;
      }
      const button = row(entry);
      if (entry.submenu) {
        const openSub = async () => {
          closeSub();
          const list = await Promise.resolve(entry.submenu()).catch((err) => {
            warn("Menu list failed", err);
            return [{ label: "Couldn't load this list" }];
          });
          if (!menu || !button.isConnected) return;
          const r = button.getBoundingClientRect();
          sub = place(build(list, true), r.right - 4, r.top - 6, r.left + 4);
        };
        button.addEventListener("mouseenter", openSub);
        button.addEventListener("click", openSub);
      } else {
        button.addEventListener("mouseenter", () => sub && !sub.contains(button) && isSub === false && closeSub());
        button.addEventListener("click", () => {
          close();
          if (entry.run) entry.run();
        });
      }
      box.append(button);
    }
    return box;
  }

  /** Puts a menu at x/y, flipping it to stay inside the window. */
  function place(box, x, y, flipX) {
    const app = document.getElementById("kfy-app") || document.body;
    app.append(box);
    const w = box.offsetWidth;
    const hgt = box.offsetHeight;
    let left = x;
    if (left + w > window.innerWidth - 8) left = (flipX != null ? flipX : x) - w;
    const top = Math.max(8, Math.min(y, window.innerHeight - hgt - 8));
    box.style.left = `${Math.max(8, left)}px`;
    box.style.top = `${top}px`;
    return box;
  }

  function closeSub() {
    if (sub) sub.remove();
    sub = null;
  }

  function close() {
    closeSub();
    if (menu) menu.remove();
    menu = null;
    if (openedBy) openedBy.classList.remove("is-open");
    openedBy = null;
  }

  /** flipX: where the menu's right edge goes if it doesn't fit to the right of x. */
  function open(entries, x, y, flipX) {
    close();
    menu = place(build(entries, false), x, y, flipX);
    const first = menu.querySelector(".kfy-menu__item");
    if (first) first.focus({ preventScroll: true });
  }

  /* ---- Listening ------------------------------------------------------------------ */

  function onContextMenu(e) {
    const app = document.getElementById("kfy-app");
    if (!app || !app.contains(e.target)) return;
    if (e.target.closest("input, textarea")) return; // keep copy / paste in text boxes
    let el = e.target;
    while (el && el !== app && !items.has(el)) el = el.parentElement;
    if (!el || el === app || Settings.get("menus.enabled") === false) return;
    e.preventDefault();
    const entries = entriesFor(el);
    if (!entries) return; // nothing playing
    open(entries, e.clientX, e.clientY);
  }

  /** The menu for an element given to bind(), or null if there's nothing to show. */
  function entriesFor(el) {
    const stored = items.get(el);
    const item = typeof stored.item === "function" ? stored.item() : stored.item;
    const extra = stored.extra;
    if (!item || !item.uri) return null;
    return item.type === "track" || item.type === "episode" || /^spotify:(track|episode):/.test(item.uri) ? trackEntries(item, extra) : entityEntries(item, extra);
  }

  /**
   * The \u22EF button: opens the menu of the row it sits in, just under the
   * button. Pressing it again closes the menu.
   */
  function moreButton(name) {
    const btn = iconButton(
      "tools",
      name ? `More options for ${name}` : "More options",
      (e) => {
        e.stopPropagation();
        if (skipClick === btn || (menu && openedBy === btn)) {
          skipClick = null;
          close();
          return;
        }
        skipClick = null;
        let el = btn.parentElement;
        while (el && !items.has(el)) el = el.parentElement;
        const entries = el && entriesFor(el);
        if (!entries) return;
        const r = btn.getBoundingClientRect();
        open(entries, r.left, r.bottom + 4, r.right);
        openedBy = btn;
        btn.classList.add("is-open");
      },
      "kfy-more"
    );
    btn.addEventListener("keydown", (e) => e.stopPropagation()); // Enter mustn't play the song too
    btn.addEventListener("dblclick", (e) => e.stopPropagation());
    return btn;
  }

  document.addEventListener("contextmenu", onContextMenu);
  document.addEventListener("pointerdown", (e) => {
    if (menu && !menu.contains(e.target) && !(sub && sub.contains(e.target))) {
      if (openedBy && openedBy.contains(e.target)) skipClick = openedBy;
      close();
    }
  });
  window.addEventListener("blur", close);
  window.addEventListener("resize", close);

  return {
    bind(el, item, extra) {
      if (el && item && (typeof item === "function" || item.uri)) items.set(el, { item, extra: extra || null });
      return el;
    },
    open,
    moreButton,
    /** The song playing now, in the shape the menu wants (or null). */
    playing() {
      const t = Player.track();
      if (!t || !t.uri) return null;
      return { ...t, type: /^spotify:episode:/.test(t.uri) ? "episode" : "track", album: t.albumUri ? { uri: t.albumUri } : null };
    },
    close: () => (menu ? (close(), true) : false),
    isOpen: () => !!menu,
  };
})();
