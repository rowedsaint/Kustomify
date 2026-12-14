/* ==========================================================================
 * 64-queue.js
 * --------------------------------------------------------------------------
 * The queue: a glass panel that slides in from the right side of the
 * window (it never covers the whole screen). Open it with the queue button
 * on the Now Playing card or Ctrl+Shift+Q; close it the same way, with its
 * X, or with Esc. It stays open while you browse, like Spotify's.
 *
 * It shows, like Spotify:
 *   Now playing    the current song
 *   Next in queue  songs you added with "Add to queue" (Clear removes them)
 *   Next from ...  the rest of the playlist or album that's playing
 *
 * Click a song to jump to it. Point at a song for an X that removes it.
 * Drag songs up and down to change the order. "Save as playlist" at the
 * top keeps everything that's coming up as a new playlist.
 * The list updates by itself when the queue changes.
 * ========================================================================== */

const Queue = (() => {
  const MAX_NEXT = 60; // songs shown under "Next from"
  let panel, body;
  let open = false;
  const onChangeFns = []; // told when the panel opens or closes

  /* ---- Rows ---------------------------------------------------------------- */

  let dragged = null; // the queue entry being dragged

  /** Lets a row be dragged, and other rows be dropped on (before or after). */
  function draggable(el, item) {
    el.setAttribute("draggable", "true");
    el.addEventListener("dragstart", (e) => {
      dragged = item;
      el.classList.add("is-dragging");
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", item.uri);
    });
    el.addEventListener("dragend", () => {
      dragged = null;
      el.classList.remove("is-dragging");
      body.querySelectorAll(".is-drop-before, .is-drop-after").forEach((x) => x.classList.remove("is-drop-before", "is-drop-after"));
    });
    const half = (e) => {
      const r = el.getBoundingClientRect();
      return e.clientY < r.top + r.height / 2 ? "before" : "after";
    };
    el.addEventListener("dragover", (e) => {
      if (!dragged || dragged === item) return;
      e.preventDefault();
      const where = half(e);
      el.classList.toggle("is-drop-before", where === "before");
      el.classList.toggle("is-drop-after", where === "after");
    });
    el.addEventListener("dragleave", () => el.classList.remove("is-drop-before", "is-drop-after"));
    el.addEventListener("drop", (e) => {
      if (!dragged || dragged === item) return;
      e.preventDefault();
      const moving = dragged;
      const where = half(e);
      el.classList.remove("is-drop-before", "is-drop-after");
      act(() => Player.reorderQueue([moving], { [where]: item }), "Couldn't move that song");
    });
    return el;
  }

  /** Everything coming up, as a new playlist. */
  async function saveAsPlaylist() {
    const q = Player.queue();
    const uris = [q.current, ...q.queued, ...q.nextUp].filter((x) => x && /^spotify:track:/.test(x.uri)).map((x) => x.uri);
    if (!uris.length) return States.toast("There's nothing in the queue to save.");
    const name = await Dialog.prompt({ title: "Save the queue as a playlist", text: `${uris.length} ${uris.length === 1 ? "song" : "songs"}, starting with the one playing now.`, value: "My queue", ok: "Create" });
    if (!name) return;
    try {
      await Api.addToPlaylist(await Api.createPlaylist(name), uris);
      Library.refresh();
      States.toast(`Created \u201C${name}\u201D`);
    } catch (err) {
      warn("Save queue", err);
      States.toast("Couldn't create the playlist.");
    }
  }

  function row(item, { current = false } = {}) {
    const artists = item.artists.map((a) => a.name).join(", ");
    const el = rowElement(item, current, artists);
    return current ? el : draggable(el, item);
  }

  function rowElement(item, current, artists) {
    return ContextMenu.bind(h(
      "li",
      {
        class: "kfy-queue__item" + (current ? " is-current" : ""),
        role: current ? null : "button",
        tabindex: current ? null : "0",
        title: current ? item.name : `Play ${item.name}`,
        onClick: current ? null : () => jump(item),
        onKeydown: (e) => !current && e.key === "Enter" && jump(item),
      },
      h(
        "div",
        { class: "kfy-queue__art-wrap" },
        Artwork(item.image, "track", "kfy-queue__art"),
        current ? h("span", { class: "kfy-queue__eq", "aria-hidden": "true" }, h("i"), h("i"), h("i")) : icon("play", "kfy-queue__play")
      ),
      h("div", { class: "kfy-queue__text" }, h("span", { class: "kfy-queue__name" }, item.name), h("span", { class: "kfy-queue__sub" }, artists)),
      h("span", { class: "kfy-queue__time" }, item.durationMs ? formatTime(item.durationMs) : ""),
      ContextMenu.moreButton(item.name),
      current
        ? null
        : iconButton(
            "close",
            `Remove ${item.name} from the queue`,
            (e) => {
              e.stopPropagation();
              act(() => Player.removeFromQueue([item]), "Couldn't remove that song");
            },
            "kfy-queue__remove"
          )
    ), { ...item, type: "track" });
  }

  function section(title, items, action) {
    if (!items.length) return null;
    return h(
      "section",
      { class: "kfy-queue__section" },
      h("div", { class: "kfy-queue__head" }, h("h3", {}, title), action || null),
      h("ul", { class: "kfy-queue__list" }, items)
    );
  }

  /* ---- Actions ------------------------------------------------------------- */

  async function act(fn, failure) {
    try {
      await fn();
    } catch (err) {
      warn(failure, err);
      States.toast(`${failure}. Try again in a moment.`);
    }
    setTimeout(render, 250); // Spotify also tells us via queue_update
  }

  const jump = (item) => act(() => Player.skipTo(item), "Couldn't play that song");

  /* ---- Drawing ------------------------------------------------------------- */

  function render() {
    if (!open || !body) return;
    let q;
    try {
      q = Player.queue();
    } catch (err) {
      warn("Couldn't read the queue", err);
      body.replaceChildren(States.error("Spotify's queue isn't available right now.", render));
      return;
    }
    if (!q.current && !q.queued.length && !q.nextUp.length) {
      body.replaceChildren(h("p", { class: "kfy-queue__empty" }, "Nothing is queued. Play a playlist or album, or add songs to the queue."));
      return;
    }
    const scroll = body.scrollTop;
    const from = Player.contextName();
    setChildren(
      body,
      q.current ? section("Now playing", [row(q.current, { current: true })]) : null,
      section(
        "Next in queue",
        q.queued.map((x) => row(x)),
        h("button", { type: "button", class: "kfy-queue__clear", onClick: () => act(() => Player.clearQueue(), "Couldn't clear the queue") }, "Clear queue")
      ),
      section(from ? `Next from: ${from}` : "Next up", q.nextUp.slice(0, MAX_NEXT).map((x) => row(x)))
    );
    body.scrollTop = scroll;
    panel.classList.toggle("is-playing", Player.isPlaying());
  }

  function setOpen(value) {
    open = !!value;
    panel.classList.toggle("is-open", open);
    panel.setAttribute("aria-hidden", String(!open));
    panel.inert = !open;
    Shell.element().classList.toggle("is-queue-open", open);
    if (open) render();
    onChangeFns.forEach((fn) => fn(open));
  }

  /* ---- Building ------------------------------------------------------------ */

  return {
    mount(parent) {
      body = h("div", { class: "kfy-queue__body" });
      panel = h(
        "aside",
        { class: "kfy-queue", "aria-label": "Queue", "aria-hidden": "true" },
        h(
          "header",
          { class: "kfy-queue__top" },
          h("h2", {}, "Queue"),
          h("button", { type: "button", class: "kfy-queue__clear kfy-queue__save", title: "Save everything coming up as a new playlist", onClick: saveAsPlaylist }, "Save as playlist"),
          iconButton("close", "Close queue", () => setOpen(false))
        ),
        body
      );
      panel.inert = true;
      parent.append(panel);

      Player.onQueue(() => open && render());
      Player.on("onplaypause", () => open && panel.classList.toggle("is-playing", Player.isPlaying()));

    },
    isOpen: () => open,
    toggle: () => setOpen(!open),
    onChange: (fn) => onChangeFns.push(fn),
    close: () => (open ? (setOpen(false), true) : false),
  };
})();
