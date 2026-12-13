/* ==========================================================================
 * 00-config.js
 * --------------------------------------------------------------------------
 * Kustomify for Spotify: a complete replacement interface for the Spotify
 * desktop app.
 *
 * HOW IT WORKS
 *   Kustomify draws its own full-window app (#kfy-app) on top of Spotify and
 *   hides Spotify's interface underneath. Spotify keeps running as the
 *   playback engine. Kustomify never reads Spotify's HTML. For data it uses
 *   the same internal services Spotify's own interface uses (via Spicetify):
 *     - Spicetify.Platform.*API   library, playlists, liked songs, user
 *     - Spicetify.GraphQL         search, albums, artists
 *     - Spotify's lyrics service  lyrics
 *     - Spicetify.Player          playback
 *
 * FILE ORDER
 *   scripts\build.ps1 joins every file in this folder, in name order, into
 *   one theme.js. Lower numbers are foundations, higher numbers use them.
 * ========================================================================== */

const KUSTOMIFY_VERSION = "0.4.0";

const CONFIG = {
  // Height of the blurred title bar across the top of the window.
  titlebarHeight: 64,

  // Space kept free in the top-right corner for Windows' minimise /
  // maximise / close buttons (Spotify draws them natively above the page).
  windowControlsWidth: 160,

  // Space kept free in the top-left corner for Spotify's own menu button
  // (the three dots), which is also drawn natively above the page.
  windowMenuWidth: 72,

  // How long loaded data is reused before asking Spotify again.
  cacheTtlMs: 5 * 60 * 1000,

  // Library loading limit per request round.
  libraryMaxItems: 2000,

  // Delay before searching while typing.
  searchDebounceMs: 300,

  // How often the Now Playing card refreshes the progress bar.
  progressIntervalMs: 500,

  /*
   * IDs of Spotify's internal requests (GraphQL "persisted queries").
   * Kustomify uses Spotify's own copy when it has loaded one; these are
   * only a fallback. If search, album or artist pages stop working after a
   * Spotify update, the new IDs can be found in Spotify's files: search
   * %APPDATA%\Spotify\Apps\xpui\*.js for  "searchDesktop","query","<id>"
   * Taken from Spotify 1.3.13.
   */
  queryHashes: {
    searchDesktop: "dd4baf2c2759133c5422531bda654eadd8363589991778e0496abb8b9d9a40bc",
    getAlbum: "0b6ce3511e1b02e4a40fa95440f992acbe85080eb308af9194322d708fc1914f",
    queryArtistOverview: "1ac33ddab5d39a3a9c27802774e6d78b9405cc188c6f75aed007df2a32737c72",
    // Spotify's own recent searches (the same list Spotify shows, synced
    // across your devices). All three share one ID.
    recentSearches: "167ce429fb79589360d2f75a6f63eb71a08a68c8cf833f70ec291742e01cb4cc",
    saveRecentSearches: "167ce429fb79589360d2f75a6f63eb71a08a68c8cf833f70ec291742e01cb4cc",
    removeRecentSearches: "167ce429fb79589360d2f75a6f63eb71a08a68c8cf833f70ec291742e01cb4cc",
  },

  // Which of the requests above change data instead of reading it.
  mutations: ["saveRecentSearches", "removeRecentSearches"],
};
