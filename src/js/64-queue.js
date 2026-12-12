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
 * The list updates by itself when the queue changes.
 * ========================================================================== */

const Queue = (() => {
  const MAX_NEXT = 60; // songs shown under "Next from"
  let panel, body;
  let open = false;
  const onChangeFns = []; // told when the panel opens or closes

  /* ---- Rows ---------------------------------------------------------------- */

  function row(item, { current = false } = {}) {
    const artists = item.artists.map((a) => a.name).join(", ");
    return h(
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
    );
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
        h("header", { class: "kfy-queue__top" }, h("h2", {}, "Queue"), iconButton("close", "Close queue", () => setOpen(false))),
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
