/* ==========================================================================
 * 65-search.js
 * --------------------------------------------------------------------------
 * The centred search bar. Typing opens the search page and updates the
 * results as you type (Ctrl+K to jump here, Esc to leave).
 *
 * Recent searches: the same list Spotify itself shows (stored by Spotify,
 * so it's shared with Spotify's own interface and your other devices).
 * Songs, artists, albums and playlists you open or play from search
 * results are added to it. Click into the empty search bar to see it; click
 * a song to play it, anything else to open it, or the play button to play
 * it. If Spotify's list can't be reached, a list kept by Kustomify
 * (setting "search.recent") is used instead.
 * ========================================================================== */

const Search = (() => {
  const MAX_RECENT = 10;
  let input, clearButton, dropdown;

  const recent = () => Settings.get("search.recent") || [];

  function updateClear() {
    clearButton.hidden = !input.value;
  }

  /**
   * Show results for what is typed. Replaces history while refining, and
   * returns to the home screen (big player) when the box is emptied.
   */
  function run() {
    const q = input.value.trim();
    const current = Router.current();
    if (current.name === "search") {
      if (!q) Router.replace({ name: "home" });
      else if (current.q !== q) Router.replace({ name: "search", q });
    } else if (q) {
      Router.go({ name: "search", q });
    }
  }

  const runDebounced = debounce(run, CONFIG.searchDebounceMs);

  /* ---- Recent searches ----------------------------------------------------- */

  let items = []; // what the list shows right now

  const local = () => Settings.get("search.recent") || [];
  const slim = (item) => ({ type: item.type, uri: item.uri, name: item.name, subtitle: item.subtitle || "", image: item.image || "" });

  /** Fetches Spotify's list (or falls back to the local one) and redraws. */
  async function refreshRecent() {
    try {
      items = await Api.recentSearches();
    } catch (err) {
      warn("Spotify's recent searches are unavailable, using Kustomify's own list.", err);
      items = local();
    }
    if (!dropdown.hidden) drawRecent();
  }

  function remember(item) {
    if (!item || !item.uri) return;
    const keep = slim(item);
    items = [keep, ...items.filter((x) => x.uri !== item.uri)];
    Settings.set("search.recent", [keep, ...local().filter((x) => x.uri !== item.uri)].slice(0, MAX_RECENT));
    Api.saveRecentSearch(item.uri).catch((err) => warn("Couldn't add to Spotify's recent searches", err));
  }

  function forget(uris) {
    items = items.filter((x) => !uris.includes(x.uri));
    Settings.set("search.recent", local().filter((x) => !uris.includes(x.uri)));
    Api.removeRecentSearches(uris).catch((err) => warn("Couldn't remove from Spotify's recent searches", err));
  }

  function openRecent(item) {
    hideRecent();
    input.blur();
    remember(item); // move it back to the top
    if (item.type === "track") Player.playTrack(item.uri);
    else openEntity(item.uri);
  }

  function playRecent(item) {
    hideRecent();
    input.blur();
    remember(item);
    if (item.type === "track") Player.playTrack(item.uri);
    else playEntity(item);
  }

  function drawRecent() {
    const head = h(
      "div",
      { class: "kfy-recent__head" },
      h("span", {}, "Recent searches"),
      items.length ? h("button", { type: "button", class: "kfy-recent__clear", onClick: () => (forget(items.map((x) => x.uri)), drawRecent()) }, "Clear") : null
    );
    if (!items.length) {
      dropdown.replaceChildren(head, h("p", { class: "kfy-recent__empty" }, "Songs, artists, albums and playlists you open from search will show up here."));
      return;
    }
    dropdown.replaceChildren(
      head,
      h(
        "ul",
        { class: "kfy-recent__list" },
        items.slice(0, MAX_RECENT).map((item) =>
          h(
            "li",
            {
              class: "kfy-recent__item",
              role: "button",
              tabindex: "0",
              title: item.type === "track" ? `Play ${item.name}` : `Open ${item.name}`,
              onClick: () => openRecent(item),
              onKeydown: (e) => e.key === "Enter" && openRecent(item),
            },
            h(
              "div",
              { class: "kfy-recent__art-wrap" },
              Artwork(item.image, item.type, "kfy-recent__art"),
              iconButton("play", `Play ${item.name}`, (e) => (e.stopPropagation(), playRecent(item)), "kfy-recent__play")
            ),
            h("div", { class: "kfy-recent__text" }, h("span", { class: "kfy-recent__name" }, item.name), h("span", { class: "kfy-recent__sub" }, item.subtitle)),
            iconButton(
              "close",
              `Remove ${item.name} from recent searches`,
              (e) => {
                e.stopPropagation();
                forget([item.uri]);
                drawRecent();
              },
              "kfy-recent__remove"
            )
          )
        )
      )
    );
  }

  /** Opens the list: shows what we have at once, then refreshes from Spotify. */
  function renderRecent() {
    dropdown.hidden = false;
    drawRecent();
    refreshRecent();
  }

  function hideRecent() {
    if (dropdown) dropdown.hidden = true;
  }

  /* ---- Building ------------------------------------------------------------ */

  return {
    remember,

    mount(container) {
      input = h("input", {
        type: "search",
        class: "kfy-search__input",
        placeholder: "What do you want to listen to?",
        "aria-label": "Search Spotify",
        spellcheck: "false",
        autocomplete: "off",
        onInput: () => {
          updateClear();
          if (input.value) hideRecent();
          else renderRecent();
          runDebounced();
        },
        onFocus: () => !input.value && renderRecent(),
        onClick: () => !input.value && renderRecent(), // already focused: show it again
        onBlur: () => setTimeout(hideRecent, 120), // lets a click on the list land first
        onKeydown: (e) => {
          // Keep Spotify's own keyboard shortcuts away from what you type.
          e.stopPropagation();
          if (e.key === "Enter") run();
          if (e.key === "Escape") {
            hideRecent();
            input.blur();
          }
        },
        onKeyup: (e) => e.stopPropagation(),
        onKeypress: (e) => e.stopPropagation(),
      });

      clearButton = iconButton(
        "close",
        "Clear search",
        () => {
          input.value = "";
          updateClear();
          run();
          input.focus();
          renderRecent();
        },
        "kfy-search__clear"
      );

      // Clicking inside the list must not take focus from the search box.
      dropdown = h("div", { class: "kfy-recent", hidden: true, onPointerdown: (e) => e.preventDefault() });

      container.append(
        h(
          "div",
          { class: "kfy-search-wrap" },
          h("form", { class: "kfy-search", role: "search", onSubmit: (e) => e.preventDefault() }, icon("search"), input, clearButton),
          dropdown
        )
      );
      updateClear();
      refreshRecent(); // have the list ready before the first click

      // Keep the box in step with back/forward navigation.
      Router.onChange((route) => {
        if (document.activeElement === input) return; // still typing: leave the list alone
        hideRecent();
        input.value = route.name === "search" ? route.q || "" : "";
        updateClear();
      });
    },

    focus() {
      input.focus();
      input.select();
      if (!input.value) renderRecent();
    },
  };
})();
