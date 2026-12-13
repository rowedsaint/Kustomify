/* ==========================================================================
 * 90-main.js
 * --------------------------------------------------------------------------
 * Start-up. Also exposes window.Kustomify for DevTools (try
 * Kustomify.debug()). Keyboard shortcuts live in 85-shortcuts.js.
 * ========================================================================== */

async function boot() {
  // Spicetify loads this file early; wait until its APIs are ready.
  await waitFor(
    () =>
      window.Spicetify &&
      Spicetify.Player &&
      Spicetify.Player.addEventListener &&
      Spicetify.Platform &&
      Spicetify.Platform.History &&
      Spicetify.CosmosAsync &&
      document.body,
    { timeout: 60000 }
  );

  Shell.mount();
  Shortcuts.bind();
  Intro.maybeStart(); // the short tour, the first time only

  try {
    new Spicetify.Menu.Item("Switch to Kustomify", false, () => Shell.setEnabled(true)).register();
  } catch (_) {
    /* the floating "Back to Kustomify" button still works */
  }

  window.Kustomify = {
    version: KUSTOMIFY_VERSION,
    settings: Settings,
    api: Api,
    player: Player,
    router: Router,
    history: History,
    looks: SavedLooks,
    fullScreen: FullScreen,
    miniPlayer: MiniPlayer,
    popup: Popup,
    tags: Tags,
    backup: Backup,
    devices: Devices,
    intro: Intro,
    mixes: Mixes,
    insights: Insights,
    toggle: () => Shell.setEnabled(!Shell.isEnabled()),
    /**
     * Tests every data source Kustomify uses and prints a table.
     * If something doesn't work, run Kustomify.debug() in DevTools and
     * share the table.
     */
    async debug(query = "daft punk") {
      const checks = {
        Version: KUSTOMIFY_VERSION,
        "Spotify version": (Spicetify.Platform && Spicetify.Platform.version) || "?",
        "Now playing": (Player.track() || {}).name || "(nothing)",
      };
      const check = async (name, fn) => {
        try {
          checks[name] = "OK: " + (await fn());
        } catch (err) {
          checks[name] = "FAILED: " + ((err && err.message) || err);
        }
      };
      let firstPlaylist = null;
      await check("User", async () => (await Api.me()).name);
      await check("Library", async () => {
        const lib = await Api.library({ force: true });
        firstPlaylist = lib.playlists[0];
        return `${lib.playlists.length} playlists, ${lib.albums.length} albums, ${lib.artists.length} artists`;
      });
      await check("Recent searches", async () => `${(await Api.recentSearches()).length} items from Spotify`);
      await check("Liked Songs", async () => `${(await Api.liked()).total} songs`);
      await check(`Search "${query}"`, async () => {
        const r = await Api.search(query);
        return `${r.tracks.length} songs, ${r.artists.length} artists, ${r.albums.length} albums, ${r.playlists.length} playlists`;
      });
      if (firstPlaylist) {
        await check("Open a playlist", async () => {
          const p = await Api.playlist(firstPlaylist.id);
          return `"${p.entity.name}" with ${p.tracks.length} songs loaded`;
        });
      }
      const t = Player.track();
      if (t && t.uri) {
        await check("Lyrics", async () => {
          const l = await Api.lyrics(t.uri);
          return l ? `${l.lines.length} lines${l.synced ? ", synced" : ""}` : "none for this song";
        });
      }
      await check("Equaliser and speed", async () => {
        const s = Sound.status();
        return `equaliser ${s.equaliser}, speed ${s.speed}, playback settings ${s.settings}`;
      });
      console.table(checks);
      return checks;
    },
  };

  log(`v${KUSTOMIFY_VERSION} ready. Ctrl+Shift+K switches to Spotify's original view.`);
}

boot().catch((err) => console.error("[Kustomify] failed to start", err));
