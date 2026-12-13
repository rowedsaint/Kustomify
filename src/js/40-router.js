/* ==========================================================================
 * 40-router.js
 * --------------------------------------------------------------------------
 * Kustomify's own page navigation with back/forward history.
 *
 * A route is a plain object:
 *   { name: "home" }
 *   { name: "search", q: "daft punk" }
 *   { name: "playlist" | "album" | "artist", id: "..." }
 *   { name: "liked" }
 *   { name: "show", id: "..." }    a podcast or an audiobook
 *   { name: "podcasts" }           your podcasts and audiobooks
 *
 *   Router.go(route)       open a page (adds to history)
 *   Router.replace(route)  change the current page without adding history
 *   Router.openUri(uri)    open whatever a spotify: link points to
 *   Router.onChange((route, previous) => ...)
 * ========================================================================== */

const Router = (() => {
  let stack = [{ name: "home" }];
  let index = 0;
  const listeners = new Set();

  const key = (r) => `${r.name}:${r.id || ""}:${r.q || ""}`;

  function emit(previous) {
    for (const fn of listeners) {
      try {
        fn(stack[index], previous);
      } catch (err) {
        console.error("[Kustomify] route listener failed", err);
      }
    }
  }

  const ROUTE_FOR_TYPE = {
    playlist: "playlist",
    album: "album",
    artist: "artist",
    collection: "liked",
    show: "show", // podcasts and audiobooks
  };

  return {
    current: () => stack[index],
    canBack: () => index > 0,
    canForward: () => index < stack.length - 1,

    go(route) {
      const previous = stack[index];
      if (key(route) === key(previous)) return;
      stack = stack.slice(0, index + 1);
      stack.push({ ...route });
      index = stack.length - 1;
      emit(previous);
    },

    replace(route) {
      const previous = stack[index];
      stack[index] = { ...route };
      emit(previous);
    },

    back() {
      if (index === 0) return;
      const previous = stack[index];
      index--;
      emit(previous);
    },

    forward() {
      if (index >= stack.length - 1) return;
      const previous = stack[index];
      index++;
      emit(previous);
    },

    /** Returns false if Kustomify has no page for this kind of link. */
    openUri(uri) {
      const parsed = parseUri(uri);
      if (!parsed) return false;
      const name = ROUTE_FOR_TYPE[parsed.type];
      if (!name) return false;
      if (name === "show" && Settings.get("library.shows") === false) return false;
      this.go(name === "liked" ? { name } : { name, id: parsed.id });
      return true;
    },

    onChange(fn) {
      listeners.add(fn);
    },
  };
})();
