/* ==========================================================================
 * 79-looks.js
 * --------------------------------------------------------------------------
 * Saved looks: take a snapshot of how Kustomify looks right now (colours,
 * background, player style and position, home screen, lyrics, full screen
 * and mini player) under a name, and switch back to it with one click.
 *
 *   SavedLooks.list()          -> [{ name, savedAt }]
 *   SavedLooks.save(name)      saves (or replaces) a look with that name
 *   SavedLooks.apply(name)     puts a saved look back
 *   SavedLooks.remove(name)
 *
 * Stored in Settings as looks.saved = [{ name, savedAt, values }].
 * Settings > Your looks is where you use it.
 * ========================================================================== */

const SavedLooks = (() => {
  // The settings groups that make up "a look".
  const GROUPS = ["appearance", "nowPlaying", "home", "lyrics", "fullscreen", "miniPlayer"];
  const MAX = 20;

  const saved = () => Settings.get("looks.saved") || [];

  function snapshot() {
    const values = {};
    GROUPS.forEach((g) => (values[g] = JSON.parse(JSON.stringify(Settings.get(g) || {}))));
    return values;
  }

  return {
    GROUPS,
    list: () => saved().map(({ name, savedAt }) => ({ name, savedAt })),

    /** Returns false when the look couldn't be saved (storage full). */
    save(name) {
      name = String(name || "").trim().slice(0, 40);
      if (!name) return false;
      const rest = saved().filter((l) => l.name !== name);
      const next = [{ name, savedAt: Date.now(), values: snapshot() }, ...rest].slice(0, MAX);
      return Settings.set("looks.saved", next);
    },

    apply(name) {
      const look = saved().find((l) => l.name === name);
      if (!look) return false;
      GROUPS.forEach((g) => look.values[g] && Settings.setGroup(g, look.values[g]));
      return true;
    },

    /** A CSS background that hints at what a saved look looks like. */
    preview(name) {
      const look = saved().find((l) => l.name === name);
      const a = (look && look.values.appearance) || {};
      const accent = a.accent || "#9d8cff";
      if (a.background === "gradient") return `linear-gradient(${a.gradientAngle || 135}deg, ${a.gradientFrom}, ${a.gradientTo})`;
      if (a.background === "solid") return `linear-gradient(135deg, ${a.solidColour} 55%, ${accent})`;
      if (a.background === "image" && a.imageUrl) return `linear-gradient(rgba(0,0,0,.25), rgba(0,0,0,.25)), center / cover no-repeat url(${JSON.stringify(a.imageUrl)})`;
      return `radial-gradient(circle at 30% 30%, ${accent}, #1a1a22 70%)`;
    },

    remove(name) {
      Settings.set(
        "looks.saved",
        saved().filter((l) => l.name !== name)
      );
    },
  };
})();
