/* ==========================================================================
 * 76-ambient.js
 * --------------------------------------------------------------------------
 * Ambient light: a soft glow around the edges of the window in the main
 * colour of the cover, like a TV with lights behind it. With "pulse" on it
 * breathes with the music: it follows the song's loudness when Spotify has
 * beat data for it, and gently breathes otherwise.
 *
 * Settings > Ambient light: on/off, strength, size, pulse.
 * ========================================================================== */

const Ambient = (() => {
  let el = null;
  let frame = 0;
  let level = 0; // smoothed 0..1
  let colourFor = null;
  let lastDraw = 0;

  const settings = () => Settings.get("ambient");
  const running = () => settings().enabled && Shell.isEnabled() && !document.hidden;

  async function updateColour() {
    const t = Player.track();
    const uri = t && t.uri;
    if (!el || uri === colourFor) return;
    colourFor = uri;
    const colour = (await Theme.artColour()) || getComputedStyle(Shell.element()).getPropertyValue("--kfy-accent").trim() || "#9d8cff";
    if (colourFor === uri) el.style.setProperty("--kfy-amb-colour", colour);
  }

  function loop(now) {
    frame = 0;
    if (!running()) return;
    frame = requestAnimationFrame(loop);
    if (now - lastDraw < 33) return; // about 30 times a second is plenty
    lastDraw = now;
    const s = settings();
    let target = 0.55;
    if (s.pulse && Player.isPlaying()) {
      const music = Home.level();
      // Real loudness when there's beat data; otherwise a slow breath.
      target = music !== null ? 0.25 + music * 0.75 : 0.5 + Math.sin(now / 900) * 0.18;
    } else if (!Player.isPlaying()) {
      target = 0.35;
    }
    // Rise fast, fall slowly: it feels like it's following the beat.
    level += (target - level) * (target > level ? 0.45 : 0.12);
    el.style.setProperty("--kfy-amb-level", level.toFixed(3));
  }

  function apply() {
    const s = settings();
    if (!el) return;
    el.hidden = !s.enabled;
    el.style.setProperty("--kfy-amb-strength", String(clamp(Number(s.strength) || 0.6, 0.1, 1)));
    el.style.setProperty("--kfy-amb-size", `${clamp(Number(s.size) || 120, 40, 300)}px`);
    if (s.enabled) {
      colourFor = null;
      updateColour();
      if (s.pulse) Home.needAnalysis();
      if (!frame) frame = requestAnimationFrame(loop);
    } else if (frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  }

  return {
    mount(app) {
      el = h("div", { class: "kfy-ambient", "aria-hidden": "true", hidden: true });
      app.append(el);
      Settings.onChange((path) => (path === "*" || path === "enabled" || path.startsWith("ambient.")) && apply());
      Player.on("songchange", () => {
        if (!settings().enabled) return;
        updateColour();
        if (settings().pulse) Home.needAnalysis();
      });
      document.addEventListener("visibilitychange", apply);
      apply();
    },
  };
})();
