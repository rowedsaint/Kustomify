/* ==========================================================================
 * 66-sound.js
 * --------------------------------------------------------------------------
 * The Sound panel: every sound control Spotify's player has, in one glass
 * panel that slides in from the right like the queue. Open it with the
 * sliders button on the Now Playing card or Ctrl+Shift+E.
 *
 *   Equaliser     Spotify's own 6-band equaliser (60 Hz to 15 kHz, each band
 *                 -12 to +12 dB: that's the limit of Spotify's sound engine).
 *                 Presets that go much further than Spotify's, your own saved
 *                 presets, a curve of the sound, and "hold to compare".
 *   Speed         Spotify's playback speed (Spotify decides what it allows).
 *   Loudness      Normalise volume, volume level (quiet/normal/loud),
 *                 podcast loudness balance.
 *   Between songs Crossfade (and its length), automix, gapless.
 *   Output        Mono audio.
 *   Quality       Streaming quality, auto-adjust quality.
 *   Sleep timer   Pauses after a set time or at the end of the song.
 *
 * Everything except the sleep timer and your own presets is a real Spotify
 * setting, so Spotify remembers it and its own settings page shows the same.
 *
 * Reverb and echo are NOT possible: Spotify plays its sound outside the
 * part of the app Kustomify can change, so there's no sound to add them to.
 * ========================================================================== */

const Sound = (() => {
  /* ---- Spotify's services -------------------------------------------------- */

  const platform = () => (Spicetify && Spicetify.Platform) || {};
  const eqApi = () => platform().EqualizerAPI;
  const settingsApi = () => platform().SettingsAPI;
  const playerApi = () => platform().PlayerAPI;

  const eqAvailable = () => !!(eqApi() && typeof eqApi().setFilterGain === "function");
  const speedAvailable = () => !!(playerApi() && typeof playerApi().setSpeed === "function");

  /** One of Spotify's settings, e.g. setting("playback", "gapless"), or null. */
  function setting(group, name) {
    const api = settingsApi();
    const s = api && api[group] && api[group][name];
    return s && typeof s.setValue === "function" ? s : null;
  }

  /** Shows a Spotify setting's value now and whenever it changes. */
  function follow(s, show) {
    const apply = (v) => v !== undefined && v !== null && show(v);
    Promise.resolve()
      .then(() => s.getValue())
      .then(apply)
      .catch((err) => warn("Couldn't read a Spotify setting", err));
    try {
      if (typeof s.subValue === "function") s.subValue(apply);
    } catch (_) {
      /* not every setting can be followed; reading once is enough */
    }
  }

  async function write(s, value, what) {
    try {
      await s.setValue(value);
    } catch (err) {
      warn(`Couldn't change ${what}`, err);
      States.toast(`Couldn't change ${what}. Try again in a moment.`);
    }
  }

  /* ---- Equaliser ----------------------------------------------------------- */

  // Spotify's bands, low to high. type/q are used only to draw the curve.
  const BANDS = [
    { key: "audio.equalizer.low_shelf_gain_v2", frequency: 60, name: "Sub bass", type: "lowshelf" },
    { key: "audio.equalizer.low_peak_gain_v2", frequency: 150, name: "Bass", type: "peaking" },
    { key: "audio.equalizer.low_mid_peak_gain_v2", frequency: 400, name: "Low mids", type: "peaking" },
    { key: "audio.equalizer.high_mid_peak_gain_v2", frequency: 1000, name: "Mids", type: "peaking" },
    { key: "audio.equalizer.high_peak_gain_v2", frequency: 2400, name: "Presence", type: "peaking" },
    { key: "audio.equalizer.high_shelf_gain_v2", frequency: 15000, name: "Treble", type: "highshelf" },
  ];
  const MAX_GAIN = 12; // Spotify's limit per band, in dB

  // Built-in presets: gains for the 6 bands above. Boosting neighbouring
  // bass bands together adds up, so the bass presets go past +12 dB overall.
  const PRESETS = [
    { id: "flat", label: "Flat", gains: [0, 0, 0, 0, 0, 0] },
    { id: "bass", label: "Bass boost", gains: [4.5, 3.5, 1.5, 0, 0, 0] },
    { id: "extraBass", label: "Extra bass", gains: [8, 6, 2, 0, 0, 0] },
    { id: "maxBass", label: "Max bass", gains: [12, 9.5, 3.5, -1, 0, 0] },
    { id: "overdrive", label: "Bass overdrive", gains: [12, 12, 6, 0, 0, 0] },
    { id: "subOnly", label: "Deep sub", gains: [12, 4, -2, -2, 0, 0] },
    { id: "warm", label: "Warm", gains: [5, 3, 1, -1, -3, -5] },
    { id: "loud", label: "Loud", gains: [6, 4, 0, -1, 3, 5] },
    { id: "vocal", label: "Vocals", gains: [-2, -1, 1.5, 3.5, 3, 1] },
    { id: "treble", label: "Treble", gains: [0, 0, 0, 1.5, 4, 6] },
    { id: "night", label: "Late night", gains: [-4, -2, 1, 2, 1, -3] },
  ];

  /** The bands with Spotify's current gains. */
  function readBands() {
    let filters = [];
    try {
      const preset = eqApi().getActivePreset();
      filters = (preset && preset.filters) || [];
    } catch (err) {
      warn("Couldn't read the equaliser", err);
    }
    return BANDS.map((band) => {
      const f = filters.find((x) => x.key === band.key);
      return { ...band, gain: f && typeof f.gain === "number" ? f.gain : 0 };
    });
  }

  function setGain(key, gain) {
    try {
      eqApi().setFilterGain(key, clamp(gain, -MAX_GAIN, MAX_GAIN));
    } catch (err) {
      warn("Couldn't change the equaliser", err);
    }
  }

  function setEqOn(on) {
    try {
      eqApi().setEnabledState(!!on);
    } catch (err) {
      warn("Couldn't switch the equaliser", err);
    }
  }

  /**
   * How loud each frequency ends up (in dB) with these gains, using the
   * standard filter formulas. Spotify's exact filter widths aren't public,
   * so the curve is a close picture, not a measurement.
   */
  function response(gains, frequency) {
    const fs = 48000;
    const w = (2 * Math.PI * frequency) / fs;
    let total = 0;
    BANDS.forEach((band, i) => {
      const g = gains[i];
      if (!g) return;
      const A = Math.pow(10, g / 40);
      const w0 = (2 * Math.PI * band.frequency) / fs;
      const cos = Math.cos(w0);
      const sin = Math.sin(w0);
      let b0, b1, b2, a0, a1, a2;
      if (band.type === "peaking") {
        const alpha = sin / 2; // Q = 1
        [b0, b1, b2, a0, a1, a2] = [1 + alpha * A, -2 * cos, 1 - alpha * A, 1 + alpha / A, -2 * cos, 1 - alpha / A];
      } else {
        const alpha = (sin / 2) * Math.SQRT2; // shelf slope 1
        const s = 2 * Math.sqrt(A) * alpha;
        if (band.type === "lowshelf") {
          [b0, b1, b2] = [A * (A + 1 - (A - 1) * cos + s), 2 * A * (A - 1 - (A + 1) * cos), A * (A + 1 - (A - 1) * cos - s)];
          [a0, a1, a2] = [A + 1 + (A - 1) * cos + s, -2 * (A - 1 + (A + 1) * cos), A + 1 + (A - 1) * cos - s];
        } else {
          [b0, b1, b2] = [A * (A + 1 + (A - 1) * cos + s), -2 * A * (A - 1 + (A + 1) * cos), A * (A + 1 + (A - 1) * cos - s)];
          [a0, a1, a2] = [A + 1 - (A - 1) * cos + s, 2 * (A - 1 - (A + 1) * cos), A + 1 - (A - 1) * cos - s];
        }
      }
      const mag = (c0, c1, c2) => Math.hypot(c0 + c1 * Math.cos(w) + c2 * Math.cos(2 * w), c1 * Math.sin(w) + c2 * Math.sin(2 * w));
      total += 20 * Math.log10(mag(b0, b1, b2) / mag(a0, a1, a2));
    });
    return total;
  }

  /* ---- Speed --------------------------------------------------------------- */

  const SPEEDS = [
    [0.75, "0.75\u00D7"],
    [0.85, "Slowed"],
    [1, "Normal"],
    [1.15, "Sped up"],
    [1.25, "1.25\u00D7"],
    [1.5, "1.5\u00D7"],
  ];

  /** The speed Spotify is playing at, or null if it doesn't say. */
  function currentSpeed() {
    try {
      const api = playerApi();
      const state = api.getState ? api.getState() : api._state;
      return state && typeof state.speed === "number" ? state.speed : null;
    } catch (_) {
      return null;
    }
  }

  let speedCheck = 0;
  async function applySpeed(speed, { quiet = false } = {}) {
    if (!speedAvailable()) return;
    try {
      await playerApi().setSpeed(speed);
    } catch (err) {
      warn("Couldn't change the speed", err);
    }
    // Spotify decides what it allows: check whether it actually changed.
    clearTimeout(speedCheck);
    speedCheck = setTimeout(() => {
      const now = currentSpeed();
      const refused = now !== null && Math.abs(now - speed) > 0.01;
      note(speedNote, refused && !quiet ? "Spotify didn't change the speed of this song. Spotify only allows speed changes on some content for your account." : "");
    }, 700);
  }

  /* ---- Panel state --------------------------------------------------------- */

  let panel, body;
  let open = false;
  const onChangeFns = [];
  let eqSwitch = null;
  let presetsWrap = null;
  let sliders = []; // { input, value, el } per band
  let curve = null; // <canvas>
  let dragging = false; // don't move a slider under the mouse while dragging
  let speedNote = null;
  let sleepNote = null;

  const fmtGain = (g) => (g > 0 ? "+" : "") + g.toFixed(1);
  const fmtFreq = (f) => (f >= 1000 ? `${f / 1000}k` : String(f));
  const gainsNow = () => sliders.map((s) => Number(s.input.value));

  function note(el, text) {
    if (!el) return;
    el.textContent = text;
    el.hidden = !text;
  }

  /* ---- Small building blocks ----------------------------------------------- */

  const rowText = (label, hint) => h("div", { class: "kfy-sound__row-text" }, h("span", { class: "kfy-sound__label" }, label), hint ? h("span", { class: "kfy-sound__hint" }, hint) : null);

  function section(title, ...content) {
    const kids = content.filter(Boolean);
    if (!kids.length) return null;
    return h("section", { class: "kfy-sound__section" }, typeof title === "string" ? h("h3", {}, title) : title, kids);
  }

  /** On/off row for a Spotify setting (hidden if Spotify doesn't have it). */
  function switchRow(group, name, label, hint) {
    const s = setting(group, name);
    if (!s) return null;
    const input = h("input", { type: "checkbox", class: "kfy-switch", "aria-label": label, onChange: (e) => write(s, e.target.checked, label.toLowerCase()) });
    follow(s, (v) => (input.checked = !!v));
    return h("div", { class: "kfy-sound__row" }, rowText(label, hint), input);
  }

  /** Chips for a Spotify setting with a few choices. */
  function choiceRow(group, name, label, hint, options) {
    const s = setting(group, name);
    if (!s) return null;
    const mark = (v) => chips.forEach((c) => c.classList.toggle("is-active", c.dataset.value === String(v)));
    const chips = options.map(([value, text]) =>
      h("button", { type: "button", class: "kfy-chip", dataset: { value: String(value) }, onClick: () => (mark(value), write(s, value, label.toLowerCase())) }, text)
    );
    follow(s, mark);
    return h("div", { class: "kfy-sound__row kfy-sound__row--stack" }, rowText(label, hint), h("div", { class: "kfy-chips kfy-sound__chips" }, chips));
  }

  /** Crossfade length in seconds (Spotify stores milliseconds). */
  function crossfadeLengthRow() {
    const s = setting("playback", "audioCrossfadeMs");
    if (!s) return null;
    const out = h("span", { class: "kfy-range__value" }, "5 s");
    const input = h("input", { type: "range", class: "kfy-range kfy-sound__wide", "aria-label": "Crossfade length", min: "0", max: "12", step: "1", value: "5" });
    const show = (sec) => {
      input.value = String(sec);
      input.style.setProperty("--fill", `${(sec / 12) * 100}%`);
      out.textContent = `${sec} s`;
    };
    input.addEventListener("input", () => show(Number(input.value)));
    input.addEventListener("change", () => write(s, Number(input.value) * 1000, "the crossfade length"));
    follow(s, (ms) => show(Math.round(Number(ms) / 1000)));
    return h("div", { class: "kfy-sound__row kfy-sound__row--stack" }, rowText("Crossfade length", "How long songs overlap."), h("div", { class: "kfy-range-wrap kfy-sound__range" }, input, out));
  }

  /* ---- Equaliser section ---------------------------------------------------- */

  function paintSlider(slider, gain) {
    slider.input.value = String(gain);
    slider.input.style.setProperty("--fill", `${((gain + MAX_GAIN) / (2 * MAX_GAIN)) * 100}%`);
    slider.value.textContent = fmtGain(gain);
  }

  /** Draws the shape of the sound: how much each frequency is raised or cut. */
  function drawCurve(gains) {
    const ctx = curve && curve.getContext && curve.getContext("2d");
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, curve.clientWidth * dpr);
    const hgt = Math.max(1, curve.clientHeight * dpr);
    curve.width = w;
    curve.height = hgt;
    const range = 24; // dB shown above and below the middle line
    const y = (db) => hgt / 2 - (clamp(db, -range, range) / range) * (hgt / 2 - 4 * dpr);
    const x = (f) => (Math.log10(f / 20) / Math.log10(20000 / 20)) * w;
    const accent = getComputedStyle(panel).getPropertyValue("--kfy-accent").trim() || "#1ed760";

    ctx.clearRect(0, 0, w, hgt);
    // Guide lines: 0 dB across, and 100 Hz / 1 kHz / 10 kHz down.
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.lineWidth = dpr;
    ctx.setLineDash([3 * dpr, 4 * dpr]);
    ctx.beginPath();
    ctx.moveTo(0, y(0));
    ctx.lineTo(w, y(0));
    [100, 1000, 10000].forEach((f) => (ctx.moveTo(x(f), 0), ctx.lineTo(x(f), hgt)));
    ctx.stroke();
    ctx.setLineDash([]);

    // The curve, with a soft fill towards the middle line.
    ctx.beginPath();
    for (let i = 0; i <= 120; i++) {
      const f = 20 * Math.pow(1000, i / 120); // 20 Hz to 20 kHz on a log scale
      const py = y(response(gains, f));
      i === 0 ? ctx.moveTo(x(f), py) : ctx.lineTo(x(f), py);
    }
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2 * dpr;
    ctx.stroke();
    ctx.lineTo(w, y(0));
    ctx.lineTo(0, y(0));
    ctx.closePath();
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  /** Highlights the preset matching the sliders (none = your own mix). */
  function markPreset(gains) {
    if (!presetsWrap) return;
    const same = (list) => list.every((g, i) => Math.abs(g - gains[i]) < 0.05);
    let found = false;
    presetsWrap.querySelectorAll("[data-preset]").forEach((chip) => {
      const on = !found && same(JSON.parse(chip.dataset.gains));
      if (on) found = true;
      chip.classList.toggle("is-active", on);
    });
  }

  /** Shows gains on the sliders, the curve and the presets. */
  function showGains(gains) {
    sliders.forEach((s, i) => paintSlider(s, gains[i]));
    drawCurve(gains);
    markPreset(gains);
  }

  /** Moves everything to Spotify's current values. */
  function syncEq() {
    if (!open || !sliders.length || dragging) return;
    showGains(readBands().map((b) => b.gain));
  }

  function useGains(gains) {
    setEqOn(true);
    gains.forEach((gain, i) => setGain(BANDS[i].key, gain));
    showGains(gains); // at once; Spotify confirms a moment later
  }

  function renderPresets() {
    const mine = Settings.get("sound.presets") || [];
    const chip = (label, gains, extra) =>
      h("button", { type: "button", class: "kfy-chip", dataset: { preset: label, gains: JSON.stringify(gains) }, onClick: () => useGains(gains) }, label, extra || null);
    setChildren(
      presetsWrap,
      PRESETS.map((p) => chip(p.label, p.gains)),
      mine.map((p, i) =>
        chip(
          p.name,
          p.gains,
          h(
            "span",
            {
              class: "kfy-sound__del",
              role: "button",
              title: `Delete ${p.name}`,
              onClick: (e) => {
                e.stopPropagation();
                Settings.set("sound.presets", mine.filter((_, j) => j !== i));
                renderPresets();
              },
            },
            "\u00D7"
          )
        )
      )
    );
    markPreset(gainsNow());
  }

  /** "Save as preset": a name box appears; Enter or Save keeps it. */
  function saveControls() {
    const box = h("div", { class: "kfy-sound__save", hidden: true });
    const input = h("input", { type: "text", class: "kfy-input", placeholder: "Name your preset", maxlength: "24", "aria-label": "Preset name" });
    const close = () => ((box.hidden = true), (openBtn.hidden = false));
    const save = () => {
      const name = input.value.trim();
      if (!name) return input.focus();
      const list = (Settings.get("sound.presets") || []).filter((p) => p.name !== name);
      Settings.set("sound.presets", [...list, { name, gains: gainsNow() }]);
      input.value = "";
      close();
      renderPresets();
    };
    input.addEventListener("keydown", (e) => {
      e.stopPropagation(); // typing here mustn't trigger shortcuts
      if (e.key === "Enter") save();
      if (e.key === "Escape") close();
    });
    const openBtn = h("button", { type: "button", class: "kfy-pill-btn", onClick: () => ((box.hidden = false), (openBtn.hidden = true), input.focus()) }, "Save as preset");
    box.append(input, h("button", { type: "button", class: "kfy-pill-btn", onClick: save }, "Save"), h("button", { type: "button", class: "kfy-queue__clear", onClick: close }, "Cancel"));
    return [openBtn, box];
  }

  /** Hold to hear the song without the equaliser. */
  function compareButton() {
    let wasOn = null;
    const btn = h("button", { type: "button", class: "kfy-pill-btn", title: "Hold to hear the song without the equaliser" }, "Hold to compare");
    const down = () => {
      wasOn = !!(eqSwitch && eqSwitch.checked);
      if (wasOn) setEqOn(false);
      btn.classList.add("is-on");
    };
    const up = () => {
      if (wasOn) setEqOn(true);
      wasOn = null;
      btn.classList.remove("is-on");
    };
    btn.addEventListener("pointerdown", down);
    btn.addEventListener("pointerup", up);
    btn.addEventListener("pointerleave", () => wasOn !== null && up());
    return btn;
  }

  function equaliserSection() {
    if (!eqAvailable()) {
      return section("Equaliser", h("p", { class: "kfy-sound__note" }, "Spotify's equaliser isn't available in this version of Spotify."));
    }

    eqSwitch = h("input", { type: "checkbox", class: "kfy-switch", "aria-label": "Equaliser on", onChange: (e) => setEqOn(e.target.checked) });
    presetsWrap = h("div", { class: "kfy-chips kfy-sound__chips" });
    curve = h("canvas", { class: "kfy-sound__curve", "aria-hidden": "true" });

    sliders = BANDS.map((band) => {
      const value = h("span", { class: "kfy-sound__db" }, "0.0");
      const input = h("input", {
        type: "range",
        class: "kfy-sound__slider",
        "aria-label": `${band.name} (${fmtFreq(band.frequency)}Hz)`,
        min: String(-MAX_GAIN),
        max: String(MAX_GAIN),
        step: "0.5",
        value: "0",
      });
      const slider = { input, value, el: null };
      input.addEventListener("pointerdown", () => (dragging = true));
      input.addEventListener("pointerup", () => setTimeout(() => (dragging = false), 300));
      input.addEventListener("input", () => {
        const gain = Number(input.value);
        paintSlider(slider, gain);
        setGain(band.key, gain);
        drawCurve(gainsNow());
        markPreset(gainsNow());
      });
      input.addEventListener("dblclick", () => {
        input.value = "0";
        input.dispatchEvent(new Event("input"));
      });
      slider.el = h(
        "div",
        { class: "kfy-sound__band", title: `${band.name}: double-click to reset` },
        value,
        h("div", { class: "kfy-sound__track" }, input),
        h("span", { class: "kfy-sound__hz" }, fmtFreq(band.frequency)),
        h("span", { class: "kfy-sound__band-name" }, band.name)
      );
      return slider;
    });

    // Follow changes made elsewhere (e.g. in Spotify's own settings).
    try {
      eqApi().subscribeToEnabledState((on) => {
        if (eqSwitch) eqSwitch.checked = !!on;
        if (panel) panel.classList.toggle("is-eq-off", !on);
      });
      eqApi().subscribeToPresetChange(() => syncEq());
    } catch (err) {
      warn("Couldn't follow the equaliser", err);
    }

    renderPresets();
    return section(
      h("div", { class: "kfy-sound__head" }, h("h3", {}, "Equaliser"), eqSwitch),
      presetsWrap,
      curve,
      h("div", { class: "kfy-sound__bands" }, h("span", { class: "kfy-sound__zero", "aria-hidden": "true" }), sliders.map((s) => s.el)),
      h(
        "div",
        { class: "kfy-sound__actions" },
        ...saveControls(),
        compareButton(),
        h("button", { type: "button", class: "kfy-queue__clear", onClick: () => useGains([0, 0, 0, 0, 0, 0]) }, "Reset")
      ),
      h(
        "p",
        { class: "kfy-sound__note" },
        "Drag a bar up for more, down for less; double-click to reset it. Each bar goes to +12 dB, the most Spotify's sound engine allows, but boosting neighbouring bars adds up. If loud bass crackles, turn the volume down a little."
      )
    );
  }

  /* ---- Speed section ------------------------------------------------------- */

  function speedSection() {
    if (!speedAvailable()) {
      return section("Speed", h("p", { class: "kfy-sound__note" }, "Spotify doesn't offer speed changes in this version."));
    }
    const saved = Settings.get("sound.speed");
    const value = h("span", { class: "kfy-range__value" });
    const chips = SPEEDS.map(([v, text]) => h("button", { type: "button", class: "kfy-chip", dataset: { value: String(v) }, onClick: () => change(v) }, text));
    const range = h("input", { type: "range", class: "kfy-range kfy-sound__wide", "aria-label": "Speed", min: "0.5", max: "2", step: "0.05", onInput: (e) => change(Number(e.target.value)) });

    const setSpeedUi = (v) => {
      range.value = String(v);
      range.style.setProperty("--fill", `${((v - 0.5) / 1.5) * 100}%`);
      value.textContent = `${v.toFixed(2)}\u00D7`;
      chips.forEach((c) => c.classList.toggle("is-active", Number(c.dataset.value) === v));
    };
    const change = (v) => {
      v = Math.round(clamp(v, 0.5, 2) * 100) / 100;
      Settings.set("sound.speed", v);
      setSpeedUi(v);
      applySpeed(v);
    };
    setSpeedUi(saved);
    speedNote = h("p", { class: "kfy-sound__warn", hidden: true });
    const keep = h("input", {
      type: "checkbox",
      class: "kfy-switch",
      "aria-label": "Keep speed for every song",
      checked: !!Settings.get("sound.keepSpeed"),
      onChange: (e) => Settings.set("sound.keepSpeed", e.target.checked),
    });

    return section(
      h("div", { class: "kfy-sound__head" }, h("h3", {}, "Speed"), h("button", { type: "button", class: "kfy-queue__clear", onClick: () => change(1) }, "Reset")),
      h("div", { class: "kfy-chips kfy-sound__chips" }, chips),
      h("div", { class: "kfy-range-wrap kfy-sound__range" }, range, value),
      speedNote,
      h("div", { class: "kfy-sound__row" }, rowText("Keep speed for every song", "Sets the speed again when the song changes."), keep)
    );
  }

  /* ---- Spotify's playback settings ----------------------------------------- */

  function playbackSections() {
    if (!settingsApi()) {
      return section("More sound settings", h("p", { class: "kfy-sound__note" }, "Spotify's playback settings aren't available here. Use Spotify's own settings instead (Ctrl+Shift+K)."));
    }
    return [
      section(
        "Loudness",
        switchRow("quality", "normalizeVolume", "Normalise volume", "Plays every song at about the same loudness."),
        choiceRow("quality", "volumeLevel", "Volume level", "Loud makes everything louder (works with normalise on).", [
          [0, "Quiet"],
          [1, "Normal"],
          [2, "Loud"],
        ]),
        switchRow("playback", "loudnessBalancePodcasts", "Balance podcast loudness", "Evens out loud and quiet voices in podcasts.")
      ),
      section(
        "Between songs",
        switchRow("playback", "audioCrossfade", "Crossfade", "Fades one song into the next."),
        crossfadeLengthRow(),
        switchRow("playback", "autoMix", "Automix", "Smooth DJ-style transitions on some playlists."),
        switchRow("playback", "gapless", "Gapless playback", "No silence between songs.")
      ),
      section("Output", switchRow("playback", "monoAudio", "Mono audio", "Left and right speakers play the same sound.")),
      section(
        "Quality",
        choiceRow("quality", "streamingQuality", "Streaming quality", "Higher sounds better and uses more data. Spotify picks the closest your account allows.", [
          [0, "Auto"],
          [1, "Low"],
          [2, "Normal"],
          [3, "High"],
          [4, "Very high"],
          [5, "Lossless"],
        ]),
        switchRow("quality", "autoAdjustQuality", "Auto-adjust quality", "Lowers quality on a slow connection.")
      ),
    ];
  }

  /* ---- Sleep timer (Kustomify's own) ---------------------------------------- */

  const sleep = { timer: 0, tick: 0, at: 0, endOfSong: false };
  let sleepChips = [];

  function setSleep(choice) {
    clearTimeout(sleep.timer);
    clearInterval(sleep.tick);
    sleep.at = 0;
    sleep.endOfSong = choice === "end";
    if (typeof choice === "number" && choice > 0) {
      sleep.at = Date.now() + choice * 60000;
      sleep.timer = setTimeout(() => sleepNow(), choice * 60000);
      sleep.tick = setInterval(showSleep, 15000);
    }
    sleepChips.forEach((c) => c.classList.toggle("is-active", c.dataset.value === String(choice)));
    showSleep();
  }

  function sleepNow() {
    Player.pause();
    setSleep(0);
    States.toast("Sleep timer: playback paused. Good night!");
  }

  function showSleep() {
    if (sleep.endOfSong) note(sleepNote, "Pausing when this song ends.");
    else if (sleep.at) note(sleepNote, `Pausing in ${Math.max(1, Math.round((sleep.at - Date.now()) / 60000))} min.`);
    else note(sleepNote, "");
  }

  function sleepSection() {
    sleepChips = [
      [0, "Off"],
      [15, "15 min"],
      [30, "30 min"],
      [45, "45 min"],
      [60, "1 hour"],
      ["end", "End of song"],
    ].map(([v, text]) => h("button", { type: "button", class: "kfy-chip" + (v === 0 ? " is-active" : ""), dataset: { value: String(v) }, onClick: () => setSleep(v) }, text));
    sleepNote = h("p", { class: "kfy-sound__warn", hidden: true });
    return section("Sleep timer", h("div", { class: "kfy-chips kfy-sound__chips" }, sleepChips), sleepNote);
  }

  /* ---- Panel --------------------------------------------------------------- */

  function build() {
    setChildren(
      body,
      equaliserSection(),
      speedSection(),
      playbackSections(),
      sleepSection(),
      section(
        "Reverb and echo",
        h("p", { class: "kfy-sound__note" }, "Not possible, sorry: Spotify plays its sound outside the part of the app Kustomify can change, so there's nothing to add reverb to.")
      )
    );
  }

  function setOpen(value) {
    open = !!value;
    if (open && Queue.isOpen()) Queue.close(); // one panel on the right at a time
    panel.classList.toggle("is-open", open);
    panel.setAttribute("aria-hidden", String(!open));
    panel.inert = !open;
    if (open) {
      if (!body.firstChild) build();
      syncEq();
      // The curve needs the panel's size, which it has once it's showing.
      requestAnimationFrame(() => sliders.length && drawCurve(gainsNow()));
    }
    onChangeFns.forEach((fn) => fn(open));
  }

  return {
    mount(parent) {
      body = h("div", { class: "kfy-queue__body kfy-sound__body" });
      panel = h(
        "aside",
        { class: "kfy-queue kfy-sound", "aria-label": "Sound", "aria-hidden": "true" },
        h("header", { class: "kfy-queue__top" }, h("h2", {}, "Sound"), iconButton("close", "Close sound", () => setOpen(false))),
        body
      );
      panel.inert = true;
      parent.append(panel);

      // The queue and this panel share the right side: opening one closes the other.
      Queue.onChange((queueOpen) => queueOpen && open && setOpen(false));

      Player.on("songchange", () => {
        // Sleep timer "end of song": the next song has just started, so stop it.
        if (sleep.endOfSong) {
          sleepNow();
          Player.seek(0);
        }
        // Put the chosen speed back on every new song (Spotify may reset it).
        const speed = Settings.get("sound.speed");
        if (Settings.get("sound.keepSpeed") && speed !== 1) applySpeed(speed, { quiet: !open });
      });
      const speed = Settings.get("sound.speed");
      if (Settings.get("sound.keepSpeed") && speed !== 1) setTimeout(() => applySpeed(speed, { quiet: true }), 1500);
    },
    isOpen: () => open,
    toggle: () => setOpen(!open),
    onChange: (fn) => onChangeFns.push(fn),
    close: () => (open ? (setOpen(false), true) : false),
    /** For Kustomify.debug(). */
    status: () => ({
      equaliser: eqAvailable() ? "available" : "missing",
      speed: speedAvailable() ? `available (now ${currentSpeed() === null ? "?" : currentSpeed()})` : "missing",
      settings: settingsApi() ? "available" : "missing",
    }),
  };
})();
