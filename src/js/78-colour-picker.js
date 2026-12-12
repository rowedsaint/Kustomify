/* ==========================================================================
 * 78-colour-picker.js
 * --------------------------------------------------------------------------
 * Colour choices in the settings page.
 *
 *   ColourPicker.field("appearance.accent", "Accent colour", ["#9d8cff", ...])
 *
 * gives a row of base colours plus a rainbow "custom" swatch. The rainbow
 * swatch opens a small picker under it:
 *
 *   - a shade square (left to right = more colourful, top to bottom = darker)
 *   - a hue bar
 *   - a hex box (#rrggbb) for exact colours
 *
 * Changes apply live and are saved automatically. Click outside the picker
 * or press Esc to close it.
 * ========================================================================== */

const ColourPicker = (() => {
  let current = null; // the open picker: { el, button, cleanup }

  /* ---- Colour maths -------------------------------------------------------- */

  function hexToHsv(hex) {
    const n = parseInt((normalise(hex) || "#9d8cff").slice(1), 16);
    const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
    const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
    let hue = 0;
    if (d) {
      if (max === r) hue = ((g - b) / d) % 6;
      else if (max === g) hue = (b - r) / d + 2;
      else hue = (r - g) / d + 4;
      hue = (hue * 60 + 360) % 360;
    }
    return { h: hue, s: max ? d / max : 0, v: max };
  }

  function hsvToHex({ h: hue, s, v }) {
    const f = (n) => {
      const k = (n + hue / 60) % 6;
      return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255);
    };
    return "#" + [f(5), f(3), f(1)].map((x) => x.toString(16).padStart(2, "0")).join("");
  }

  function normalise(text) {
    const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(text || "").trim());
    if (!m) return null;
    return "#" + (m[1].length === 3 ? m[1].replace(/./g, "$&$&") : m[1]).toLowerCase();
  }

  /** Calls onMove(xRatio, yRatio) while the pointer is dragged over `el`. */
  function drag(el, onMove) {
    el.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      const move = (ev) => {
        const r = el.getBoundingClientRect();
        onMove(clamp((ev.clientX - r.left) / (r.width || 1), 0, 1), clamp((ev.clientY - r.top) / (r.height || 1), 0, 1));
      };
      const up = () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      move(e);
    });
  }

  /* ---- The picker ---------------------------------------------------------- */

  function build(path, onPick) {
    let hsv = hexToHsv(Settings.get(path));
    let frame = 0;

    const shadeMarker = h("span", { class: "kfy-cp__marker" });
    const shade = h("div", { class: "kfy-cp__shade", "aria-label": "Shade" }, shadeMarker);
    const hueThumb = h("span", { class: "kfy-cp__hue-thumb" });
    const hue = h("div", { class: "kfy-cp__hue", "aria-label": "Hue" }, hueThumb);
    const hex = h("input", { type: "text", class: "kfy-cp__hex", maxLength: 7, spellcheck: "false", "aria-label": "Hex colour code" });

    function show(save) {
      const colour = hsvToHex(hsv);
      shade.style.backgroundColor = hsvToHex({ h: hsv.h, s: 1, v: 1 });
      shadeMarker.style.left = `${hsv.s * 100}%`;
      shadeMarker.style.top = `${(1 - hsv.v) * 100}%`;
      shadeMarker.style.background = colour;
      hueThumb.style.left = `${(hsv.h / 360) * 100}%`;
      hueThumb.style.background = hsvToHex({ h: hsv.h, s: 1, v: 1 });
      if (document.activeElement !== hex) hex.value = colour;
      if (save && !frame) {
        frame = requestAnimationFrame(() => {
          frame = 0;
          const value = hsvToHex(hsv);
          Settings.set(path, value);
          onPick(value);
        });
      }
    }

    drag(shade, (x, y) => {
      hsv = { ...hsv, s: x, v: 1 - y };
      show(true);
    });
    drag(hue, (x) => {
      hsv = { ...hsv, h: Math.min(359.9, x * 360) };
      show(true);
    });
    hex.addEventListener("input", () => {
      const colour = normalise(hex.value);
      if (!colour) return;
      hsv = hexToHsv(colour);
      show(true);
    });
    hex.addEventListener("blur", () => (hex.value = hsvToHex(hsv)));
    // Typing here must not trigger keyboard shortcuts (Esc still closes).
    hex.addEventListener("keydown", (e) => e.key !== "Escape" && e.stopPropagation());

    show(false);
    return h("div", { class: "kfy-cp", role: "dialog", "aria-label": "Custom colour" }, shade, hue, h("div", { class: "kfy-cp__hex-row" }, h("span", { class: "kfy-cp__hash" }, "Hex"), hex));
  }

  function close() {
    if (!current) return false;
    current.cleanup();
    current.el.remove();
    current.button.classList.remove("is-open");
    current = null;
    return true;
  }

  /**
   * Base colours plus the rainbow "custom" swatch for one colour setting.
   * `presets` may be empty for just the rainbow swatch.
   * `onPick(colour)` (optional) is called whenever the user picks a colour.
   */
  function field(path, label, presets = [], { onPick } = {}) {
    const picked = (colour) => onPick && onPick(colour);
    const swatches = presets.map((c) =>
      h("button", { type: "button", class: "kfy-colour-dot", style: { background: c }, title: c, "aria-label": `${label}: ${c}`, dataset: { colour: c } })
    );
    const custom = h("button", { type: "button", class: "kfy-colour-dot kfy-colour-dot--custom", title: "Custom colour", "aria-label": `${label}: custom colour` }, h("span", { class: "kfy-colour-dot__inner" }));
    const wrap = h("div", { class: "kfy-colours" }, swatches, custom);

    /** Marks the chosen swatch (or the rainbow one for a custom colour). */
    function mark(value) {
      const v = normalise(value);
      let matched = false;
      swatches.forEach((s) => {
        const on = normalise(s.dataset.colour) === v;
        matched = matched || on;
        s.classList.toggle("is-active", on);
      });
      custom.classList.toggle("is-active", !matched);
      custom.firstChild.style.background = matched ? "" : v;
    }

    swatches.forEach((s) =>
      s.addEventListener("click", () => {
        close();
        Settings.set(path, s.dataset.colour);
        mark(s.dataset.colour);
        picked(s.dataset.colour);
      })
    );

    custom.addEventListener("click", () => {
      const wasMine = current && current.button === custom;
      close();
      if (wasMine) return;
      const el = build(path, (colour) => (mark(colour), picked(colour)));
      (custom.closest(".kfy-row") || wrap).append(el);
      custom.classList.add("is-open");
      // Click anywhere else to close.
      const outside = (e) => {
        if (!el.contains(e.target) && e.target !== custom && !custom.contains(e.target)) close();
      };
      setTimeout(() => document.addEventListener("pointerdown", outside, true), 0);
      current = { el, button: custom, cleanup: () => document.removeEventListener("pointerdown", outside, true) };
    });

    mark(Settings.get(path));
    return wrap;
  }

  return { field, close, isOpen: () => !!current, normalise };
})();
