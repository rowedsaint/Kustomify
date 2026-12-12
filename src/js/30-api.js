/* ==========================================================================
 * 30-api.js
 * --------------------------------------------------------------------------
 * Loads music data from the same internal services Spotify's own interface
 * uses. (Spotify's public Web API turned out to reject requests made with
 * the desktop app's login, so Kustomify doesn't rely on it.)
 *
 *   Library, liked songs, user   Spicetify.Platform.LibraryAPI / RootlistAPI / UserAPI
 *   Playlists                    Spicetify.Platform.PlaylistAPI
 *   Search, albums, artists      Spicetify.GraphQL (Spotify's internal queries)
 *   Lyrics                       Spotify's lyrics service (color-lyrics)
 *
 * Spotify's internal formats are not documented and can change, so every
 * field is read defensively, and every function returns Kustomify's own
 * simple shapes:
 *
 *   Track:  { type, uri, id, name, artists: [{name, uri}], album: {name, uri, image},
 *             durationMs, explicit }
 *   Entity: { type: "playlist"|"album"|"artist"|"show", uri, id, name, subtitle, image }
 *   Page of tracks: { tracks, total, nextOffset (null when finished), loadMore(offset) }
 *
 * Failures always throw an Error with a readable message, never return
 * silently empty data.
 * ========================================================================== */

const Api = (() => {
  /* ---- Small helpers ------------------------------------------------------ */

  const idOf = (uri) => (typeof uri === "string" ? uri.split(":")[2] || "" : "");
  const capitalise = (s) => (s ? s[0].toUpperCase() + s.slice(1).toLowerCase() : "");
  const list = (x) => (Array.isArray(x) ? x : x && Array.isArray(x.items) ? x.items : []);

  function platform(name) {
    const api = Spicetify.Platform && Spicetify.Platform[name];
    if (!api) throw new Error(`Spotify's ${name} is not available in this version of Spotify.`);
    return api;
  }

  /** Simple time-based cache for whole results. */
  const cache = new Map();
  async function cached(key, load, { force = false } = {}) {
    const hit = cache.get(key);
    if (!force && hit && Date.now() - hit.time < CONFIG.cacheTtlMs) return hit.value;
    const value = await load();
    cache.set(key, { time: Date.now(), value });
    return value;
  }

  /* ---- Spotify's internal GraphQL queries --------------------------------- */

  const definitions = {};

  /**
   * Spotify registers each query when the page that uses it first loads.
   * Kustomify hides those pages, so if a query isn't registered yet we
   * create it ourselves from the ID in CONFIG.queryHashes.
   */
  function definition(name) {
    const gql = Spicetify.GraphQL;
    if (gql && gql.Definitions && gql.Definitions[name]) return gql.Definitions[name];
    if (definitions[name]) return definitions[name];

    const hash = CONFIG.queryHashes[name];
    const sample = gql && gql.Definitions && Object.values(gql.Definitions).find((d) => d && d.constructor && d.name);
    if (!hash || !sample) throw new Error(`Spotify's "${name}" request is not available.`);
    const operation = CONFIG.mutations.includes(name) ? "mutation" : "query";
    definitions[name] = new sample.constructor(name, operation, hash, null);
    return definitions[name];
  }

  async function graphql(name, variables) {
    const gql = Spicetify.GraphQL;
    if (!gql || !gql.Request) throw new Error("Spotify's data service is not available.");
    const response = await gql.Request(definition(name), variables);
    if (!response || (!response.data && response.errors)) {
      const message = response && response.errors && response.errors[0] && response.errors[0].message;
      throw new Error(message || `Spotify's "${name}" request failed.`);
    }
    return response.data || {};
  }

  /* ---- Normalising: Platform API shapes ----------------------------------- */

  function platformImages(x) {
    if (!x) return [];
    if (Array.isArray(x.images)) return x.images;
    if (x.images && Array.isArray(x.images.items)) return x.images.items.flatMap((i) => i.sources || []);
    if (typeof x.image === "string") return [{ url: x.image }];
    if (x.coverArt && Array.isArray(x.coverArt.sources)) return x.coverArt.sources;
    return [];
  }

  function msOf(t) {
    const d = t.duration;
    if (d && typeof d === "object") return d.milliseconds || d.totalMilliseconds || 0;
    return t.durationMilliseconds || t.duration_ms || (typeof d === "number" ? d : 0);
  }

  function platformTrack(t) {
    t = t && (t.track || t.item || t);
    if (!t || !t.uri) return null;
    const album = t.album || t.albumOfTrack || null;
    const artists = list(t.artists).map((a) => ({ name: a.name || (a.profile && a.profile.name) || "", uri: a.uri }));
    return {
      type: t.uri.startsWith("spotify:episode:") ? "episode" : "track",
      uri: t.uri,
      id: idOf(t.uri),
      name: t.name || "Unknown",
      artists,
      album: album ? { name: album.name || "", uri: album.uri || null, image: pickImage(platformImages(album), 64) } : null,
      durationMs: msOf(t),
      explicit: !!(t.isExplicit || t.explicit || (t.contentRating && t.contentRating.label === "EXPLICIT")),
    };
  }

  function ownerName(o) {
    if (!o) return "";
    return o.displayName || o.display_name || o.name || o.username || (o.data && o.data.name) || "";
  }

  function platformEntity(x) {
    if (!x || !x.uri) return null;
    const type = x.type || (x.uri.split(":")[1] === "user" ? "playlist" : x.uri.split(":")[1]);
    const artistNames = list(x.artists).map((a) => a.name || (a.profile && a.profile.name)).filter(Boolean).join(", ");
    let subtitle = "";
    if (type === "playlist") subtitle = "Playlist" + (ownerName(x.owner) ? DOT + ownerName(x.owner) : "");
    else if (type === "album") subtitle = "Album" + (artistNames ? DOT + artistNames : "");
    else if (type === "artist") subtitle = "Artist";
    else if (type === "show") subtitle = "Podcast" + (x.publisher ? DOT + (x.publisher.name || x.publisher) : "");
    return { type, uri: x.uri, id: idOf(x.uri), name: x.name || (x.profile && x.profile.name) || "", subtitle, image: pickImage(platformImages(x), 300) };
  }

  /* ---- Normalising: GraphQL shapes ---------------------------------------- */

  const gqlItem = (x) => (x && (x.item ? x.item.data : x.data || x)) || null;
  const sources = (cover) => (cover && Array.isArray(cover.sources) ? cover.sources : []);
  const gqlArtists = (a) => list(a).map((x) => ({ name: (x.profile && x.profile.name) || x.name || "", uri: x.uri }));

  function gqlTrack(t, albumFallback) {
    t = t && (t.track || t.itemV2 || t);
    if (t && t.data && !t.uri) t = t.data;
    if (!t || !t.uri) return null;
    const album = t.albumOfTrack || albumFallback || null;
    return {
      type: "track",
      uri: t.uri,
      id: idOf(t.uri),
      name: t.name || "Unknown",
      artists: gqlArtists(t.artists),
      album: album ? { name: album.name || "", uri: album.uri || null, image: pickImage(sources(album.coverArt), 64) } : null,
      durationMs: (t.duration && t.duration.totalMilliseconds) || 0,
      explicit: !!(t.contentRating && t.contentRating.label === "EXPLICIT"),
    };
  }

  function gqlEntity(x) {
    x = gqlItem(x);
    if (!x || !x.uri) return null;
    const type = x.uri.split(":")[1];
    if (type === "artist") {
      return { type, uri: x.uri, id: idOf(x.uri), name: (x.profile && x.profile.name) || "", subtitle: "Artist", image: pickImage(sources(x.visuals && x.visuals.avatarImage), 300) };
    }
    if (type === "album") {
      const year = x.date && (x.date.year || String(x.date.isoString || "").slice(0, 4));
      const names = gqlArtists(x.artists).map((a) => a.name).join(", ");
      return {
        type,
        uri: x.uri,
        id: idOf(x.uri),
        name: x.name || "",
        subtitle: [capitalise(x.type || "album"), names || year].filter(Boolean).join(DOT),
        image: pickImage(sources(x.coverArt), 300),
      };
    }
    if (type === "playlist") {
      return {
        type,
        uri: x.uri,
        id: idOf(x.uri),
        name: x.name || "",
        subtitle: "Playlist" + (ownerName(x.ownerV2) ? DOT + ownerName(x.ownerV2) : ""),
        image: pickImage(platformImages(x), 300),
      };
    }
    return null;
  }

  /* ---- Library -------------------------------------------------------------- */

  async function libraryContents() {
    const library = platform("LibraryAPI");
    const items = [];
    let offset = 0;
    while (items.length < CONFIG.libraryMaxItems) {
      const page = await library.getContents({ offset, limit: 50 });
      const got = list(page);
      items.push(...got);
      offset += got.length;
      if (!got.length || offset >= (page.totalLength || 0)) break;
    }
    return items;
  }

  async function rootlistPlaylists() {
    const rootlist = platform("RootlistAPI");
    const page = await rootlist.getContents({ flatten: true });
    return list(page).filter((x) => x && x.uri && (x.type === "playlist" || /:playlist:/.test(x.uri)));
  }

  /* ---- Recent searches (Spotify's own list) ------------------------------- */

  /** One saved recent search in Kustomify's entity shape, or null. */
  function recentItem(wrapper) {
    const type = wrapper && wrapper.__typename;
    if (type === "TrackResponseWrapper") {
      const t = gqlTrack(gqlItem(wrapper));
      if (!t) return null;
      return {
        type: "track",
        uri: t.uri,
        id: t.id,
        name: t.name,
        subtitle: "Song" + DOT + t.artists.map((a) => a.name).join(", "),
        image: t.album ? t.album.image : "",
      };
    }
    if (["AlbumResponseWrapper", "ArtistResponseWrapper", "PlaylistResponseWrapper"].includes(type)) return gqlEntity(wrapper);
    return null; // podcasts, genres, users ...: not shown in Kustomify yet
  }

  /** Throws if a Spotify change request came back with an error. */
  function checkMutation(data, field) {
    const result = data && data[field];
    if (result && result.__typename === "GenericError") throw new Error(result.message || "Spotify refused the change.");
  }

  /* ---- Lyrics --------------------------------------------------------------- */

  function lyricsFrom(response) {
    const l = response && response.lyrics;
    if (!l || !Array.isArray(l.lines) || !l.lines.length) return null;
    const synced = l.syncType === "LINE_SYNCED";
    return {
      synced,
      provider: l.providerDisplayName || l.provider || "",
      lines: l.lines
        .map((line) => ({ time: Number(line.startTimeMs) || 0, text: (line.words || "").trim() }))
        .filter((line, i, all) => line.text !== "" || (i > 0 && all[i - 1].text !== "")), // keep single gaps
    };
  }

  /* ---- Public functions ----------------------------------------------------- */

  return {
    clearCache: () => cache.clear(),

    /** { id, name } of the logged-in user. */
    me: () =>
      cached("me", async () => {
        const user = await platform("UserAPI").getUser();
        return { id: user.username || user.id || "", name: user.displayName || user.display_name || user.username || "" };
      }),

    /** The user's playlists (folders flattened), albums and artists. */
    library: ({ force = false } = {}) =>
      cached(
        "library",
        async () => {
          const [contents, rootlist] = await Promise.allSettled([libraryContents(), rootlistPlaylists()]);
          if (contents.status === "rejected" && rootlist.status === "rejected") throw contents.reason;

          const items = contents.status === "fulfilled" ? contents.value : [];
          const byType = (type) => items.filter((x) => x && x.type === type).map(platformEntity).filter(Boolean);

          // Prefer the rootlist for playlists: it includes playlists inside folders.
          let playlists = rootlist.status === "fulfilled" ? rootlist.value.map(platformEntity).filter(Boolean) : [];
          if (!playlists.length) playlists = byType("playlist");

          return { playlists, albums: byType("album"), artists: byType("artist") };
        },
        { force }
      ),

    async search(query) {
      const data = await graphql("searchDesktop", {
        searchTerm: query,
        offset: 0,
        limit: 10,
        numberOfTopResults: 5,
        includeAudiobooks: true,
        includeArtistHasConcertsField: false,
        includePreReleases: true,
        includeLocalConcertsField: false,
        includeAuthors: false,
      });
      const s = data.searchV2;
      if (!s) throw new Error("Spotify didn't return any search data.");
      return {
        tracks: list(s.tracksV2).map((x) => gqlTrack(gqlItem(x))).filter(Boolean),
        artists: list(s.artists).map(gqlEntity).filter(Boolean),
        albums: list(s.albumsV2).map(gqlEntity).filter(Boolean),
        playlists: list(s.playlists).map(gqlEntity).filter(Boolean),
      };
    },

    async playlist(id) {
      const uri = `spotify:playlist:${id}`;
      const playlists = platform("PlaylistAPI");
      const loadMore = async (offset) => {
        const page = await playlists.getContents(uri, { offset, limit: 100 });
        const tracks = list(page).map(platformTrack).filter(Boolean);
        const total = page.totalLength || 0;
        const next = offset + list(page).length;
        return { tracks, total, nextOffset: list(page).length && next < total ? next : null };
      };
      const [meta, first] = await Promise.all([playlists.getMetadata(uri), loadMore(0)]);
      const entity = platformEntity({ ...meta, uri, type: "playlist" });
      return {
        entity,
        description: htmlToText(meta.description || ""),
        owner: ownerName(meta.owner),
        total: meta.totalLength || first.total,
        ...first,
        loadMore,
      };
    },

    async album(id) {
      const uri = `spotify:album:${id}`;
      const fetchPage = (offset) => graphql("getAlbum", { uri, locale: "", offset, limit: 50 });
      const data = await fetchPage(0);
      const a = data.albumUnion;
      if (!a || !a.name) throw new Error("Spotify couldn't find this album.");
      const albumInfo = { name: a.name, uri, coverArt: a.coverArt };
      const tracksOf = (d) => {
        const part = (d.albumUnion && (d.albumUnion.tracksV2 || d.albumUnion.tracks)) || {};
        return { items: list(part).map((x) => gqlTrack(x, albumInfo)).filter(Boolean), total: part.totalCount || 0 };
      };
      const first = tracksOf(data);
      const loadMore = async (offset) => {
        const page = tracksOf(await fetchPage(offset));
        const next = offset + page.items.length;
        return { tracks: page.items, nextOffset: page.items.length && next < page.total ? next : null };
      };
      return {
        entity: gqlEntity({ data: a }) || { type: "album", uri, id, name: a.name, subtitle: "Album", image: "" },
        kind: capitalise(a.type || "album"),
        artists: gqlArtists(a.artists),
        year: (a.date && (a.date.year || String(a.date.isoString || "").slice(0, 4))) || "",
        total: first.total,
        tracks: first.items,
        nextOffset: first.items.length < first.total ? first.items.length : null,
        loadMore,
      };
    },

    async artist(id) {
      const uri = `spotify:artist:${id}`;
      const data = await graphql("queryArtistOverview", { uri, locale: "", includePrerelease: true });
      const a = data.artistUnion;
      if (!a || !a.profile) throw new Error("Spotify couldn't find this artist.");
      const d = a.discography || {};
      const releases = (part) => list(part).flatMap((x) => (x.releases ? list(x.releases) : [x]));
      const albums = [...releases(d.popularReleasesAlbums), ...releases(d.albums), ...releases(d.singles)];
      const seen = new Set();
      return {
        entity: {
          type: "artist",
          uri,
          id,
          name: a.profile.name || "",
          subtitle: "Artist",
          image: pickImage(sources((a.visuals && a.visuals.avatarImage) || (a.headerImage && a.headerImage.data)), 300),
        },
        listeners: a.stats ? a.stats.monthlyListeners : null,
        followers: a.stats ? a.stats.followers : null,
        topTracks: list(d.topTracks).map((x) => gqlTrack(x)).filter(Boolean),
        albums: albums
          .map((x) => gqlEntity({ data: x }))
          .filter((x) => x && !seen.has(x.uri) && seen.add(x.uri)),
      };
    },

    async liked() {
      const library = platform("LibraryAPI");
      const loadMore = async (offset) => {
        const page = await library.getTracks({ offset, limit: 100 });
        const tracks = list(page).map(platformTrack).filter(Boolean);
        const total = page.totalLength || 0;
        const next = offset + list(page).length;
        return { tracks, total, nextOffset: list(page).length && next < total ? next : null };
      };
      return { ...(await loadMore(0)), loadMore };
    },

    /** Spotify's recent searches, newest first. */
    async recentSearches() {
      const data = await graphql("recentSearches", { limit: 50, includeAuthors: false, includeEpisodeContentRatingsV2: false });
      const r = data.recentSearches;
      if (!r || r.__typename !== "RecentSearchesResult") throw new Error("Spotify didn't return your recent searches.");
      return list(r.recentSearchesItems).map(recentItem).filter(Boolean);
    },

    /** Adds something to Spotify's recent searches (moves it to the top). */
    async saveRecentSearch(uri) {
      checkMutation(await graphql("saveRecentSearches", { uris: [uri] }), "saveToRecentSearches");
    },

    /** Removes items from Spotify's recent searches. */
    async removeRecentSearches(uris) {
      if (!uris.length) return;
      checkMutation(await graphql("removeRecentSearches", { uris }), "removeFromRecentSearches");
    },

    /** Lyrics for a track, or null if Spotify has none. */
    lyrics: (trackUri) =>
      cached(`lyrics:${trackUri}`, async () => {
        const id = idOf(trackUri);
        if (!id || !trackUri.startsWith("spotify:track:")) return null;
        if (!Spicetify.CosmosAsync) throw new Error("Spotify's lyrics service is not available.");
        const response = await Spicetify.CosmosAsync.get(
          `https://spclient.wg.spotify.com/color-lyrics/v2/track/${id}?format=json&vocalRemoval=false&market=from_token`
        );
        if (response && response.code === 404) return null;
        if (response && typeof response.code === "number" && response.code >= 400) {
          throw new Error(`Spotify's lyrics service answered with error ${response.code}.`);
        }
        return lyricsFrom(response);
      }),
  };
})();
