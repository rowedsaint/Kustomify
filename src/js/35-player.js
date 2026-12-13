/* ==========================================================================
 * 35-player.js
 * --------------------------------------------------------------------------
 * Everything to do with playback, wrapped around Spicetify.Player so the
 * rest of Kustomify uses one small, documented API.
 *
 *   Player.track()                -> what is playing now (or null)
 *   Player.playContext(ctx, uri)  -> play a playlist/album/... from a track
 *   Player.playTrack(uri)         -> play one song
 *   Player.on("songchange" | "onplaypause", fn)
 *   Player.queue()                -> { current, queued, nextUp } (see below)
 * ========================================================================== */

const Player = (() => {
  const sp = () => Spicetify.Player;

  function rawItem() {
    const data = sp().data;
    return data ? data.item || data.track || null : null;
  }

  /** The current track in Kustomify's own shape. */
  function track() {
    const item = rawItem();
    if (!item) return null;
    const meta = item.metadata || {};
    const artists =
      Array.isArray(item.artists) && item.artists.length
        ? item.artists.map((a) => ({ name: a.name, uri: a.uri }))
        : [{ name: meta.artist_name || "", uri: meta.artist_uri }];
    const images = (item.album && item.album.images) || item.images || [];
    return {
      uri: item.uri,
      name: meta.title || item.name || "",
      artists,
      albumUri: meta.album_uri || (item.album && item.album.uri) || null,
      image: imageUrl(meta.image_xlarge_url || meta.image_large_url || meta.image_url || (images[0] && images[0].url)),
    };
  }

  function contextUri() {
    const data = sp().data;
    if (!data) return null;
    return (data.context && data.context.uri) || data.context_uri || null;
  }

  async function playContext(context, trackUri) {
    try {
      await sp().playUri(context, {}, trackUri ? { skipTo: { uri: trackUri } } : {});
    } catch (err) {
      warn("Could not play from context, playing the song on its own.", err);
      if (trackUri) await sp().playUri(trackUri);
      else throw err;
    }
  }

  /* ---- Queue (Spotify's PlayerAPI) --------------------------------------- */

  const playerApi = () => Spicetify.Platform && Spicetify.Platform.PlayerAPI;

  /** A queue entry in Kustomify's shape. uid identifies this exact entry. */
  function queueTrack(x) {
    if (!x || !x.uri || !/^spotify:(track|episode|local):/.test(x.uri)) return null;
    const album = x.album || {};
    return {
      uri: x.uri,
      uid: x.uid || null,
      name: x.name || "",
      artists: (x.artists || []).map((a) => ({ name: a.name || "", uri: a.uri })),
      image: pickImage(album.images || x.images || [], 64),
      durationMs: (x.duration && (x.duration.milliseconds || x.duration.totalMilliseconds)) || 0,
    };
  }

  /**
   * What's playing and what comes next:
   *   current: the song playing now
   *   queued:  songs you added with "Add to queue" (play first)
   *   nextUp:  the rest of the playlist/album that's playing
   */
  function queue() {
    const api = playerApi();
    const q = (api && api.getQueue && api.getQueue()) || {};
    const list = (items) => (Array.isArray(items) ? items.map(queueTrack).filter(Boolean) : []);
    return { current: queueTrack(q.current), queued: list(q.queued), nextUp: list(q.nextUp) };
  }

  /** Name of the playlist/album/... that's playing, if Spotify says. */
  function contextName() {
    const d = sp().data || {};
    const meta = (d.context && d.context.metadata) || d.context_metadata || {};
    return meta.context_description || meta.title || "";
  }

  /** Calls fn whenever the queue changes. */
  function onQueue(fn) {
    const api = playerApi();
    const events = api && (api.getEvents ? api.getEvents() : api._events);
    if (events && events.addListener) events.addListener("queue_update", () => fn());
    sp().addEventListener("songchange", () => fn());
  }

  const safe = (fn, fallback) => {
    try {
      return fn();
    } catch (_) {
      return fallback;
    }
  };

  return {
    track,
    contextUri,
    playContext,
    playTrack: (uri) => sp().playUri(uri),

    isPlaying: () => safe(() => !!sp().isPlaying(), false),
    togglePlay: () => sp().togglePlay(),
    pause: () => sp().pause(),
    next: () => sp().next(),
    previous: () => sp().back(),

    progress: () => safe(() => sp().getProgress(), 0),
    duration: () => safe(() => sp().getDuration(), 0),
    seek(ms) {
      // Spicetify treats values from 0 to 1 as a percentage.
      sp().seek(ms <= 1 ? 0 : Math.round(ms));
    },

    shuffle: () => safe(() => !!sp().getShuffle(), false),
    toggleShuffle: () => sp().toggleShuffle(),
    repeat: () => safe(() => sp().getRepeat() || 0, 0), // 0 off, 1 all, 2 one
    toggleRepeat: () => sp().toggleRepeat(),

    liked: () => safe(() => !!sp().getHeart(), false),
    toggleLike: () => sp().toggleHeart(),

    volume: () => safe(() => sp().getVolume(), 1), // 0..1
    setVolume: (v) => sp().setVolume(clamp(v, 0, 1)),

    queue,
    contextName,
    onQueue,
    /** Jumps to a song further down the queue. */
    skipTo: (item) => playerApi().skipToNext({ uri: item.uri, uid: item.uid }),
    removeFromQueue: (items) => playerApi().removeFromQueue(items.map((x) => ({ uri: x.uri, uid: x.uid }))),
    clearQueue: () => playerApi().clearQueue(),
    /** Adds songs to the end of "Next in queue". */
    /** Moves queue entries before/after another: target = { before: item } or { after: item }. */
    reorderQueue(items, target) {
      const ref = (x) => ({ uri: x.uri, uid: x.uid || null });
      const where = target.before ? { before: ref(target.before) } : { after: ref(target.after) };
      return playerApi().reorderQueue(items.map(ref), where);
    },

    /**
     * Plays a list of songs: the first one now, the rest added to the queue
     * (Spotify can't play a loose list as one "playlist").
     */
    async playList(uris) {
      const list = uris.filter(Boolean).slice(0, 100);
      if (!list.length) return;
      await sp().playUri(list[0]);
      if (list.length > 1) await playerApi().addToQueue(list.slice(1).map((uri) => ({ uri })));
    },

    addToQueue: (uris) => playerApi().addToQueue(uris.map((uri) => ({ uri }))),

    on: (event, fn) => sp().addEventListener(event, fn),
    off: (event, fn) => safe(() => sp().removeEventListener(event, fn)),
  };
})();
