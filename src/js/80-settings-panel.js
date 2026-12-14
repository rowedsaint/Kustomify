/* ==========================================================================
 * 80-settings-panel.js
 * --------------------------------------------------------------------------
 * Kustomify's settings page (gear icon in the title bar). Styled like
 * Spotify's own settings page: one column, bold section headings, labels
 * on the left and controls on the right.
 *
 * It's a normal page (route "settings", see 70-views.js), so the back
 * button and Esc leave it. Every change applies immediately and is saved
 * automatically.
 *
 * To add an option: build a row in render() with one of the control
 * helpers below (toggle, range, select, choice, ColourPicker.field).
 * ========================================================================== */

/** Base colours offered next to the rainbow "custom colour" swatch. */
const BASE_COLOURS = {
  accent: ["#9d8cff", "#4cc2ff", "#1ed760", "#ffd93d", "#ff7a59", "#ff6b9a", "#f4f4f6"],
  dark: ["#101014", "#0d1b2a", "#1b1030", "#2a1420", "#0f1f17", "#241a10"],
  highlight: ["#ffffff", "#ffd93d", "#4cc2ff", "#1ed760", "#ff6b9a"],
};

const SettingsPanel = (() => {
  let body = null; // the page's content while it's on screen

  /* ---- Control helpers ----------------------------------------------------- */

  function row(label, control, hint) {
    return h(
      "div",
      { class: "kfy-row" },
      h("div", { class: "kfy-row__text" }, h("span", { class: "kfy-row__label" }, label), hint ? h("span", { class: "kfy-row__hint" }, hint) : null),
      h("div", { class: "kfy-row__control" }, control)
    );
  }

  function section(title, ...rows) {
    return h("section", { class: "kfy-settings__section" }, h("h2", {}, title), rows);
  }

  const toggle = (path, label) =>
    h("input", { type: "checkbox", class: "kfy-switch", "aria-label": label, checked: !!Settings.get(path), onChange: (e) => Settings.set(path, e.target.checked) });

  const colour = (path, label, presets, options) => ColourPicker.field(path, label, presets, options);

  /** Spotify-style thin slider; --fill shows how far along it is. */
  function range(path, { min, max, step, format, label }) {
    const output = h("span", { class: "kfy-range__value" }, format(Settings.get(path)));
    const fill = (v) => `${((v - min) / (max - min)) * 100}%`;
    const input = h("input", {
      type: "range",
      class: "kfy-range",
      "aria-label": label,
      min: String(min),
      max: String(max),
      step: String(step),
      value: String(Settings.get(path)),
      style: { "--fill": fill(Settings.get(path)) },
      onInput: (e) => {
        const v = Number(e.target.value);
        Settings.set(path, v);
        output.textContent = format(v);
        input.style.setProperty("--fill", fill(v));
      },
    });
    return h("div", { class: "kfy-range-wrap" }, input, output);
  }

  function select(path, options, label) {
    const current = Settings.get(path);
    return h(
      "select",
      { class: "kfy-select", "aria-label": label, onChange: (e) => Settings.set(path, e.target.value) },
      options.map(([value, text]) => h("option", { value, selected: value === current }, text))
    );
  }

  /** A row of pill "chips", one of which is selected (like Spotify's filters). */
  function choice(path, options) {
    const current = Settings.get(path);
    const chips = options.map(([value, text]) =>
      h("button", { type: "button", role: "radio", class: "kfy-chip" + (value === current ? " is-active" : ""), "aria-checked": String(value === current), dataset: { value } }, text)
    );
    chips.forEach((chip) =>
      chip.addEventListener("click", () => {
        chips.forEach((c) => {
          const on = c === chip;
          c.classList.toggle("is-active", on);
          c.setAttribute("aria-checked", String(on));
        });
        Settings.set(path, chip.dataset.value);
      })
    );
    return h("div", { class: "kfy-chips kfy-chips--choice", role: "radiogroup" }, chips);
  }

  const button = (text, onClick) => h("button", { type: "button", class: "kfy-pill-btn", onClick }, text);

  function gradientPresets() {
    return h(
      "div",
      { class: "kfy-colours" },
      GRADIENT_PRESETS.map(([from, to]) =>
        h("button", {
          type: "button",
          class: "kfy-gradient-dot",
          style: { background: `linear-gradient(135deg, ${from}, ${to})` },
          "aria-label": `Gradient ${from} to ${to}`,
          onClick: () => {
            Settings.set("appearance.gradientFrom", from);
            Settings.set("appearance.gradientTo", to);
            render();
          },
        })
      )
    );
  }

  function imagePicker() {
    const file = h("input", {
      type: "file",
      accept: "image/*",
      hidden: true,
      onChange: async (e) => {
        const picked = e.target.files && e.target.files[0];
        if (!picked) return;
        try {
          const dataUrl = await Theme.fileToDataUrl(picked);
          if (!Settings.set("appearance.imageUrl", dataUrl)) {
            States.toast("That picture is too large to remember after a restart. Try a smaller one.");
          }
          render();
        } catch (err) {
          States.toast(err.message);
        }
      },
    });
    const url = h("input", {
      type: "url",
      class: "kfy-input",
      placeholder: "Paste a picture link",
      "aria-label": "Picture web address",
      value: Settings.get("appearance.imageUrl").startsWith("data:") ? "" : Settings.get("appearance.imageUrl"),
      onChange: (e) => Settings.set("appearance.imageUrl", e.target.value.trim()),
      onKeydown: (e) => e.stopPropagation(),
    });
    return h("div", { class: "kfy-image-picker" }, url, button("Choose file", () => file.click()), file);
  }

  function looks() {
    return h(
      "div",
      { class: "kfy-looks" },
      LOOKS.map((look) =>
        h(
          "button",
          {
            type: "button",
            class: "kfy-look",
            onClick: () => {
              Theme.applyLook(look);
              render();
            },
          },
          h("span", { class: "kfy-look__preview", style: { background: lookPreview(look.values) } }),
          h("span", { class: "kfy-look__name" }, look.name)
        )
      )
    );
  }

  /** Open / Close for the mini player; its label follows the window. */
  let miniBtn = null;
  MiniPlayer.onChange(() => miniBtn && (miniBtn.textContent = MiniPlayer.isOpen() ? "Close" : "Open"));
  function miniButton() {
    miniBtn = button(MiniPlayer.isOpen() ? "Close" : "Open", () => MiniPlayer.toggle());
    return miniBtn;
  }

  /** Your saved looks (79-looks.js): put one back, or delete it. */
  function savedLooks() {
    const list = SavedLooks.list();
    const save = button("Save current look", async () => {
      const name = await Dialog.prompt({
        title: "Save this look",
        text: "Saves your colours, background, player, home screen, lyrics, full screen and mini player settings. Using a name you already have replaces it.",
        value: `Look ${list.length + 1}`,
        ok: "Save",
      });
      if (!name) return;
      States.toast(SavedLooks.save(name) ? `Saved \u201C${name.trim()}\u201D` : "Couldn't save it: your background picture may be too big. Try a smaller one.");
    });
    return h(
      "div",
      { class: "kfy-saved-looks" },
      list.length
        ? h(
            "ul",
            { class: "kfy-saved-looks__list" },
            list.map((look) =>
              h(
                "li",
                { class: "kfy-saved-looks__item" },
                h("span", { class: "kfy-saved-looks__name" }, look.name),
                h("span", { class: "kfy-saved-looks__date" }, new Date(look.savedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })),
                button("Use", () => (SavedLooks.apply(look.name), States.toast(`Switched to \u201C${look.name}\u201D`))),
                iconButton("close", `Delete ${look.name}`, async () => {
                  if (await Dialog.confirm({ title: "Delete this look?", text: `\u201C${look.name}\u201D will be gone for good.`, ok: "Delete" })) SavedLooks.remove(look.name);
                })
              )
            )
          )
        : h("p", { class: "kfy-settings__note" }, "No saved looks yet. Set Kustomify up the way you like it, then save it here to switch back any time."),
      h("div", { class: "kfy-settings__actions" }, save)
    );
  }

  /** The playlists that have their own wallpaper, each with a remove button. */
  function wallpaperList() {
    const list = Object.entries(Settings.get("playlists.wallpaperList") || {});
    if (!list.length) return h("p", { class: "kfy-settings__note" }, "No playlist wallpapers yet. Open a playlist and choose Tools \u203A Set a wallpaper.");
    return h(
      "ul",
      { class: "kfy-saved-looks__list" },
      list.map(([uri, w]) =>
        h(
          "li",
          { class: "kfy-saved-looks__item" },
          h("span", { class: "kfy-wallpaper-thumb", style: { backgroundImage: `url(${JSON.stringify(w.image)})` } }),
          h("span", { class: "kfy-saved-looks__name" }, w.name || "Playlist"),
          button("Open", () => openEntity(uri)),
          iconButton("close", `Remove the wallpaper of ${w.name || "this playlist"}`, () => PlaylistTools.setWallpaperFor({ uri, name: w.name }, null))
        )
      )
    );
  }

  /** A small picture that hints at what a look will do. */
  function lookPreview(v) {
    if (v.background === "gradient") return `linear-gradient(135deg, ${v.gradientFrom}, ${v.gradientTo})`;
    if (v.background === "solid") return `linear-gradient(135deg, ${v.solidColour} 60%, ${v.accent || "#9d8cff"})`;
    return `radial-gradient(circle at 30% 30%, #ff9a5a, #6a3dbd ${Math.round(40 + v.artworkBlur / 3)}%, #111)`;
  }

  /**
   * Accent colour: an "album" swatch (the current cover; the accent then
   * follows each song's colours) followed by base colours and the rainbow
   * custom swatch. Picking a colour turns the album option off.
   */
  function accentField() {
    const t = Player.track();
    const album = h("button", {
      type: "button",
      class: "kfy-colour-dot kfy-colour-dot--album",
      title: "Album colour: changes with each song's cover",
      "aria-label": "Accent colour: follow the album cover",
      style: t && t.image ? { backgroundImage: `url(${JSON.stringify(t.image)})` } : {},
    });
    let field = null;
    const sync = () => {
      const on = !!Settings.get("appearance.accentFromArt");
      album.classList.toggle("is-active", on);
      if (field) field.classList.toggle("is-album", on);
    };
    field = colour("appearance.accent", "Accent colour", BASE_COLOURS.accent, {
      onPick: () => {
        Settings.set("appearance.accentFromArt", false);
        sync();
      },
    });
    album.addEventListener("click", () => {
      ColourPicker.close();
      Settings.set("appearance.accentFromArt", true);
      sync();
    });
    field.prepend(album);
    sync();
    return field;
  }

  /** Cards for the big player's style, each with a tiny drawing of it. */
  function playerStyles() {
    const current = Settings.get("nowPlaying.style");
    const cards = NP_STYLES.map((style) =>
      h(
        "button",
        { type: "button", class: "kfy-npstyle" + (style.id === current ? " is-active" : ""), "aria-pressed": String(style.id === current), dataset: { id: style.id } },
        h(
          "span",
          { class: `kfy-npstyle__thumb kfy-npstyle__thumb--${style.id}`, "aria-hidden": "true" },
          h("span", { class: "kfy-npstyle__art" }),
          h("span", { class: "kfy-npstyle__line" }),
          h("span", { class: "kfy-npstyle__line kfy-npstyle__line--short" })
        ),
        h("span", { class: "kfy-npstyle__name" }, style.name),
        h("span", { class: "kfy-npstyle__hint" }, style.hint)
      )
    );
    cards.forEach((card) =>
      card.addEventListener("click", () => {
        cards.forEach((c) => {
          c.classList.toggle("is-active", c === card);
          c.setAttribute("aria-pressed", String(c === card));
        });
        Settings.set("nowPlaying.style", card.dataset.id);
      })
    );
    return h("div", { class: "kfy-npstyles" }, cards);
  }

  /** One row per shortcut: click the key, then press the new keys. */
  function shortcutRows() {
    const map = Settings.get("shortcuts") || {};
    return Shortcuts.ACTIONS.map((action) => {
      const key = h("button", { type: "button", class: "kfy-key" }, Shortcuts.label(map[action.id]));
      key.classList.toggle("is-empty", !map[action.id]);
      key.addEventListener("click", () => {
        if (key.classList.contains("is-recording")) return Shortcuts.cancelRecording();
        Shortcuts.cancelRecording();
        key.classList.add("is-recording");
        key.textContent = "Press keys\u2026";
        Shortcuts.record(action.id, () => render());
      });
      return row(action.label, key);
    });
  }

  /* ---- Page contents ------------------------------------------------------- */

  function render() {
    if (!body) return;
    const bg = Settings.get("appearance.background");
    const px = (v) => `${v}px`;
    const percent = (v) => `${Math.round(v * 100)}%`;

    const backgroundRows = {
      artwork: [
        row("Darken", range("appearance.artworkDim", { min: 0, max: 0.9, step: 0.05, format: percent, label: "Darken album art" }), "Keeps text readable."),
        row("Blur", range("appearance.artworkBlur", { min: 0, max: 120, step: 5, format: px, label: "Blur album art" })),
        row("Colour boost", range("appearance.artworkSaturation", { min: 0.5, max: 2.5, step: 0.1, format: percent, label: "Colour boost" }), "Makes the album colours more or less vivid."),
      ],
      solid: [row("Colour", colour("appearance.solidColour", "Background colour", BASE_COLOURS.dark))],
      gradient: [
        row("Presets", gradientPresets()),
        row("From", colour("appearance.gradientFrom", "Gradient start colour", BASE_COLOURS.dark)),
        row("To", colour("appearance.gradientTo", "Gradient end colour", BASE_COLOURS.dark)),
        row("Angle", range("appearance.gradientAngle", { min: 0, max: 360, step: 5, format: (v) => `${v}\u00B0`, label: "Gradient angle" })),
        row("Animate", toggle("appearance.gradientAnimated", "Animate gradient"), "Slowly drifts the colours."),
      ],
      image: [
        row("Picture", imagePicker(), "A link to a picture, or a file from your PC."),
        row("Darken", range("appearance.imageDim", { min: 0, max: 0.9, step: 0.05, format: percent, label: "Darken picture" }), "Keeps text readable."),
        row("Blur", range("appearance.imageBlur", { min: 0, max: 40, step: 1, format: px, label: "Blur picture" })),
      ],
    };

    const scroller = body.closest(".kfy-view");
    const scroll = scroller ? scroller.scrollTop : 0; // keep the reader's place
    ColourPicker.close();
    body.replaceChildren(
      section("Quick looks", looks()),
      section("Your looks", savedLooks()),
      section(
        "Colours",
        row("Accent colour", accentField(), "The first swatch follows the colours of each song's cover."),
        row("Panel colour", colour("appearance.panelTint", "Panel colour", BASE_COLOURS.dark), "Tints the library, card and search bar.")
      ),
      section(
        "Appearance",
        row("Title bar", choice("appearance.titlebar", [["glass", "Glass"], ["clear", "Clear"], ["dark", "Dark"]]), "The bar along the top, behind the window buttons."),
        row("Compact mode", toggle("appearance.compact", "Compact mode"), "A narrower library and tighter lists, for small screens."),
        row("Your space button", toggle("appearance.spaceButton", "Your space button"), "The grid button in the title bar: your stats, looks, recently played and shortcuts in one place."),
        row("Panel transparency", range("appearance.panelOpacity", { min: 0.05, max: 0.95, step: 0.05, format: (v) => `${Math.round((1 - v) * 100)}%`, label: "Panel transparency" })),
        row("Corner roundness", range("appearance.radius", { min: 0, max: 28, step: 1, format: px, label: "Corner roundness" })),
        row("Font", select("appearance.font", Object.entries(FONTS).map(([key, f]) => [key, f.label]), "Font")),
        row("Animations", toggle("appearance.animations", "Animations"))
      ),
      section(
        "General",
        row(
          "Open Kustomify on",
          select("general.startPage", [["home", "Home"], ["space", "Your space"], ["stats", "Your stats"], ["liked", "Liked Songs"], ["last", "The page I was on last"]], "Start page"),
          "The page you see when Spotify starts."
        ),
        row("Introduction", button("Show the tour", () => Intro.start()), "The short tour from the first time you opened Kustomify.")
      ),
      section(
        "Ambient light",
        row("Glow around the window", toggle("ambient.enabled", "Ambient light"), "A soft glow along the edges in the colours of the cover, like lights behind a TV."),
        Settings.get("ambient.enabled")
          ? [
              row("Strength", range("ambient.strength", { min: 0.1, max: 1, step: 0.05, format: percent, label: "Glow strength" })),
              row("Size", range("ambient.size", { min: 40, max: 300, step: 10, format: px, label: "Glow size" })),
              row("Pulse with the music", toggle("ambient.pulse", "Pulse with the music"), "Follows the beat when Spotify has beat data for the song; breathes gently otherwise."),
            ]
          : null
      ),
      section(
        "Background",
        row("Style", choice("appearance.background", [["artwork", "Album art"], ["solid", "Colour"], ["gradient", "Gradient"], ["image", "Picture"]])),
        ...(backgroundRows[bg] || [])
      ),
      section(
        "Home screen",
        row("Greeting", toggle("home.greeting", "Greeting"), "\u201CGood evening\u201D with your name, above the search bar."),
        row("Clock and date", toggle("home.clock", "Clock and date")),
        row("Search bar", toggle("home.search", "Search bar on the home screen"), "Off: press Ctrl+K to search; the bar appears on other pages."),
        row("Up next", toggle("home.upNext", "Up next"), "The next song, in a panel beside the player."),
        row("More by the artist", toggle("home.suggestions", "More by the artist"), "Popular songs by the artist playing now."),
        row("Visualiser", toggle("home.visualiser", "Visualiser"), "Bars under the big card. They follow the music when Spotify has beat data for the song."),
        Settings.get("home.visualiser")
          ? row("Visualiser look", choice("home.visualiserStyle", [["bars", "Bars"], ["mirror", "Mirror"], ["dots", "Dots"], ["wave", "Wave"]]))
          : null,
        row("Your stats", toggle("home.stats", "Listening stats"), "Minutes listened, plays and your top artist and songs, beside the player."),
        Settings.get("home.stats")
          ? row("Stats for", choice("home.statsPeriod", Object.entries(History.PERIOD_LABELS)))
          : null,
        row("Recently played", toggle("home.recent", "Recently played row"), "Albums, playlists and artists you played lately, along the bottom. Point at one and click \u2715 to remove it."),
        Object.keys(Settings.get("home.recentHidden") || {}).length
          ? row(
              "Removed from recently played",
              button("Show them again", () => Api.showAllRecent()),
              `${Object.keys(Settings.get("home.recentHidden")).length} hidden. They also come back by themselves when you play them again.`
            )
          : null
      ),
      section(
        "Now Playing",
        row(
          "Position",
          choice("nowPlaying.place", [["card", "Big card"], ["top", "Bar at the top"], ["bottom", "Bar at the bottom"]]),
          "Big card: on the home screen, a slim bar on other pages. Bar at the bottom: like Spotify's own."
        ),
        Settings.get("nowPlaying.place") === "card"
          ? [
              h("p", { class: "kfy-settings__note" }, "Style of the big card. Go to Home to see it change."),
              playerStyles(),
              row("Card size", choice("nowPlaying.size", [["small", "Small"], ["medium", "Medium"], ["large", "Large"]])),
            ]
          : null,
        row("Show volume", toggle("nowPlaying.showVolume", "Show volume")),
        h("h3", { class: "kfy-settings__sub" }, "Buttons on the player"),
        row("Shuffle and repeat", toggle("nowPlaying.parts.shuffleRepeat", "Shuffle and repeat")),
        row("Like", toggle("nowPlaying.parts.like", "Like button")),
        row("Lyrics", toggle("nowPlaying.parts.lyrics", "Lyrics button")),
        row("Queue", toggle("nowPlaying.parts.queue", "Queue button")),
        row("Sound", toggle("nowPlaying.parts.sound", "Sound button")),
        row("Song times", toggle("nowPlaying.parts.times", "Song times")),
        row("Devices", toggle("nowPlaying.parts.devices", "Devices button"), Devices.supported() ? "Play on your phone, speaker or TV (Spotify Connect)." : "Spotify Connect isn't available in this version of Spotify."),
        row("Mini player", toggle("nowPlaying.parts.miniPlayer", "Mini player button")),
        row("Full screen", toggle("nowPlaying.parts.fullscreen", "Full screen button"))
      ),
      section(
        "Full screen",
        row("Open full screen", button("Open", () => FullScreen.open()), "Also Ctrl+Shift+F or the expand button on the player. Esc leaves."),
        row("Look", choice("fullscreen.style", [["cover", "Cover"], ["vinyl", "Spinning record"]])),
        row("Lyrics", toggle("fullscreen.lyrics", "Lyrics in full screen"), "The current line under the controls, for songs with timed lyrics."),
        row("Clock", toggle("fullscreen.clock", "Clock in full screen")),
        row("Hide buttons when idle", toggle("fullscreen.hideIdle", "Hide buttons when idle"), "The buttons and pointer fade out when you stop moving the mouse."),
        row("Fill the whole monitor", toggle("fullscreen.wholeScreen", "Fill the whole monitor"), "Off: it fills the Spotify window only.")
      ),
      section(
        "Mini player",
        row(
          "Mini player window",
          miniButton(),
          MiniPlayer.supported() ? "A small window that stays on top of other apps. Also Ctrl+Shift+M." : "This version of Spotify can't open floating windows."
        ),
        row("Look", choice("miniPlayer.style", [["bar", "Bar"], ["square", "Square"]])),
        row("Progress line", toggle("miniPlayer.progress", "Progress line"))
      ),
      section(
        "Song pop-up",
        row("Show a pop-up when the song changes", toggle("popup.enabled", "Song pop-up")),
        Settings.get("popup.enabled")
          ? [
              row("When", choice("popup.when", [["away", "When the big card isn't showing"], ["always", "Always"]])),
              row("Corner", choice("popup.position", [["top-left", "Top left"], ["top-right", "Top right"], ["bottom-left", "Bottom left"], ["bottom-right", "Bottom right"]])),
              row("Stays for", range("popup.seconds", { min: 2, max: 15, step: 1, format: (v) => `${v} s`, label: "Pop-up seconds" })),
              row("Try it", button("Preview", () => Popup.preview())),
            ]
          : null
      ),
      section(
        "Lyrics",
        row("Show lyrics next to the card", toggle("lyrics.open", "Show lyrics")),
        row("Text size", choice("lyrics.size", [["small", "Small"], ["medium", "Medium"], ["large", "Large"]])),
        row("Alignment", choice("lyrics.align", [["left", "Left"], ["center", "Centre"]])),
        row("Highlight", choice("lyrics.highlight", [["white", "White"], ["accent", "Accent"], ["custom", "Custom"]])),
        Settings.get("lyrics.highlight") === "custom" ? row("Highlight colour", colour("lyrics.highlightColour", "Lyrics highlight colour", BASE_COLOURS.highlight)) : null,
        row("Word by word", toggle("lyrics.karaoke", "Word by word"), "Off: the whole line lights up at once."),
        row("Blur other lines", toggle("lyrics.blur", "Blur other lines")),
        row("Sing from memory", toggle("lyrics.singAlong", "Sing from memory"), "Lines stay hidden until they're sung. Only for lyrics that follow the song."),
        row("Translate", toggle("lyrics.translate", "Translate lyrics"), "A translation under each line. Uses Spotify's own when it has one, otherwise Google Translate (only the lyrics are sent)."),
        Settings.get("lyrics.translate")
          ? row(
              "Translate into",
              select(
                "lyrics.translateTo",
                [["en", "English"], ["nl", "Dutch"], ["fr", "French"], ["de", "German"], ["es", "Spanish"], ["pt", "Portuguese"], ["it", "Italian"], ["pl", "Polish"], ["tr", "Turkish"], ["ar", "Arabic"], ["ja", "Japanese"], ["ko", "Korean"], ["zh-CN", "Chinese"]],
                "Translation language"
              )
            )
          : null,
        h("p", { class: "kfy-settings__note" }, "Tip: right-click a lyric line to copy it or turn it into a picture to share.")
      ),
      section(
        "Sound",
        row("Equaliser and speed", button("Open", () => Sound.toggle()), "Bass, treble and playback speed. Also on the Now Playing card or Ctrl+Shift+E."),
        row("Keep speed for every song", toggle("sound.keepSpeed", "Keep speed for every song"))
      ),
      section(
        "Playlists",
        row("Load the whole list as you scroll", toggle("playlists.autoLoad", "Load the whole list as you scroll"), "Long playlists, albums and Liked Songs keep going as you scroll, like in Spotify. Off: a Load more button at the bottom."),
        row("Playlist tools", toggle("playlists.tools", "Playlist tools"), "A Tools button on playlist pages: remove duplicates, sorted copies, merging and wallpapers."),
        row("Playlist wallpapers", toggle("playlists.wallpapers", "Playlist wallpapers"), "Give a playlist its own background picture (Tools \u203A Set a wallpaper)."),
        Settings.get("playlists.wallpapers")
          ? [
              row("Show the wallpaper", choice("playlists.wallpaperWhen", [["both", "Viewing or playing"], ["viewing", "While viewing"], ["playing", "While playing"]])),
              row("Darken", range("playlists.wallpaperDim", { min: 0, max: 0.9, step: 0.05, format: percent, label: "Darken wallpapers" })),
              row("Blur", range("playlists.wallpaperBlur", { min: 0, max: 40, step: 1, format: px, label: "Blur wallpapers" })),
              wallpaperList(),
            ]
          : null
      ),
      section(
        "Right-click menus",
        row("Right-click menus", toggle("menus.enabled", "Right-click menus"), "Right-click a song, album, playlist or artist for more options."),
        Settings.get("menus.enabled")
          ? [
              row(
                "\u22EF button on songs",
                choice("menus.dots", [["hover", "When you point at a song"], ["always", "Always"], ["off", "Off"]]),
                "Opens the same menu as right-clicking, for anyone who doesn't know about right-click."
              ),
              row("Add to queue", toggle("menus.items.queue", "Add to queue")),
              row("Add to playlist", toggle("menus.items.playlist", "Add to playlist")),
              row("Save / Like", toggle("menus.items.like", "Save or like")),
              row("Go to artist / album", toggle("menus.items.goTo", "Go to artist or album")),
              row("Copy link", toggle("menus.items.copy", "Copy link")),
              row("Tags and note", toggle("menus.items.tags", "Tags and note")),
            ]
          : null
      ),
      section(
        "Listening history",
        row("Count what I play", toggle("history.keep", "Count what I play"), "Used for your stats. Stays on this PC only."),
        row(
          "Your stats",
          button("Open", () => Router.go({ name: "stats" })),
          `${formatNumber(History.count())} ${History.count() === 1 ? "play" : "plays"} counted so far.`
        ),
        row(
          "Clear history",
          button("Clear", async () => {
            if (await Dialog.confirm({ title: "Clear your listening history?", text: "Your stats start again from zero. This can't be undone.", ok: "Clear" })) {
              History.clear();
              render();
            }
          })
        )
      ),
      section(
        "Library",
        row("Collapse to covers", toggle("library.collapsed", "Collapse library")),
        row("Podcasts and audiobooks", toggle("library.shows", "Podcasts and audiobooks"), "Show them in Your Library and search, with their own pages. Off: they open in Spotify's own view.")
      ),
      section(
        "Backup",
        h("p", { class: "kfy-settings__note" }, "Keep your settings, saved looks, listening history, tags and notes safe, or move them to another PC."),
        row("Save a backup", h("div", { class: "kfy-settings__buttons" }, button("Save file", () => Backup.saveFile()), button("Copy as text", () => Backup.copy())), "The file goes to your Downloads folder."),
        row("Restore a backup", h("div", { class: "kfy-settings__buttons" }, button("Choose file", () => Backup.chooseFile()), button("Paste text", () => Backup.paste())), "Replaces what Kustomify has now. It asks first.")
      ),
      section(
        "Keyboard shortcuts",
        h("p", { class: "kfy-settings__note" }, "Click a shortcut, then press the keys you want. Esc cancels, Backspace removes it."),
        ...shortcutRows(),
        h("div", { class: "kfy-settings__actions" }, button("Reset shortcuts", () => (Shortcuts.reset(), render())))
      ),
      section(
        "About",
        row("Original Spotify", button("Open", () => Shell.setEnabled(false)), "Spotify's own interface, for podcasts and Spotify's settings. Ctrl+Shift+K switches back."),
        row("Reset Kustomify", button("Reset", () => Settings.reset()), "Puts every setting back to how it started."),
        h("p", { class: "kfy-settings__note" }, `Kustomify ${KUSTOMIFY_VERSION}. To remove it completely, run restore.bat.`)
      )
    );
    if (scroller) scroller.scrollTop = scroll;
  }

  /* ---- Opening and closing ------------------------------------------------- */

  const isOpen = () => Router.current().name === "settings";

  function open() {
    if (!isOpen()) Router.go({ name: "settings" });
  }

  function close() {
    if (!isOpen()) return;
    if (Router.canBack()) Router.back();
    else Router.go({ name: "home" });
  }

  // Rebuild when something changes which controls are shown.
  Settings.onChange((path) => {
    if (!body || Shortcuts.isRecording()) return;
    const reshape = ["*", "appearance.background", "lyrics.highlight", "shortcuts", "home.visualiser", "home.stats", "nowPlaying.place", "popup.enabled", "menus.enabled", "playlists.wallpapers", "playlists.wallpaperList", "looks.saved", "ambient.enabled", "lyrics.translate", "home.recentHidden"];
    // ".*" = a whole group changed at once (a saved look was put back).
    if (reshape.includes(path) || path.endsWith(".*")) render();
  });

  return {
    open,
    close,
    isOpen,
    toggle: () => (isOpen() ? close() : open()),

    /** Builds the page (called by PAGES.settings). */
    page(onDispose) {
      body = h("div", { class: "kfy-settings__body" });
      const page = h("div", { class: "kfy-page kfy-settings" }, h("h1", { class: "kfy-settings__title" }, "Settings"), body);
      onDispose(() => {
        Shortcuts.cancelRecording();
        ColourPicker.close();
        body = null;
      });
      render();
      return page;
    },
  };
})();
