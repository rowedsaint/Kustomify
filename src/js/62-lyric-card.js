/* ==========================================================================
 * 62-lyric-card.js
 * --------------------------------------------------------------------------
 * Turns a lyric line into a square picture to share: the line in big
 * letters over a blurred copy of the cover, with the song underneath.
 * Right-click a lyric line > Copy as picture / Save as picture.
 *
 *   LyricCard.copy(text, track)   picture to the clipboard
 *   LyricCard.save(text, track)   picture to a file
 * ========================================================================== */

const LyricCard = (() => {
  const SIZE = 1080;
  const FONT = '"Segoe UI Variable Display", "Segoe UI", system-ui, sans-serif';

  function loadImage(url) {
    return new Promise((resolve) => {
      if (!url) return resolve(null);
      const img = new Image();
      img.crossOrigin = "anonymous"; // so the picture can be copied afterwards
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
    });
  }

  /** Splits text into lines that fit `width` at the current font. */
  function wrap(ctx, text, width) {
    const words = text.split(/\s+/);
    const lines = [];
    let line = "";
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > width && line) {
        lines.push(line);
        line = word;
      } else line = test;
    }
    if (line) lines.push(line);
    return lines;
  }

  function roundRect(ctx, x, y, w, hgt, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + hgt, r);
    ctx.arcTo(x + w, y + hgt, x, y + hgt, r);
    ctx.arcTo(x, y + hgt, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  async function draw(text, track, withCover = true) {
    const canvas = document.createElement("canvas");
    canvas.width = SIZE;
    canvas.height = SIZE;
    const ctx = canvas.getContext("2d");
    const cover = withCover ? await loadImage(track && track.image) : null;

    // Background: blurred cover, or the accent colour.
    if (cover) {
      ctx.filter = "blur(50px) saturate(1.4) brightness(0.55)";
      ctx.drawImage(cover, -120, -120, SIZE + 240, SIZE + 240);
      ctx.filter = "none";
    } else {
      const accent = getComputedStyle(document.getElementById("kfy-app") || document.body).getPropertyValue("--kfy-accent").trim() || "#9d8cff";
      const g = ctx.createLinearGradient(0, 0, SIZE, SIZE);
      g.addColorStop(0, accent);
      g.addColorStop(1, "#111116");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, SIZE, SIZE);
    }
    const shade = ctx.createLinearGradient(0, 0, 0, SIZE);
    shade.addColorStop(0, "rgba(0,0,0,0.05)");
    shade.addColorStop(1, "rgba(0,0,0,0.55)");
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, SIZE, SIZE);

    // The lyric: as big as fits in the top part.
    ctx.fillStyle = "#ffffff";
    ctx.textBaseline = "top";
    let size = 92;
    let lines;
    do {
      ctx.font = `800 ${size}px ${FONT}`;
      lines = wrap(ctx, text, SIZE - 200);
      size -= 4;
    } while (lines.length * size * 1.25 > 620 && size > 36);
    const lineH = (size + 4) * 1.22;
    let y = 110 + (640 - lines.length * lineH) / 2;
    ctx.font = `800 ${size + 4}px ${FONT}`;
    for (const l of lines) {
      ctx.fillText(l, 100, y);
      y += lineH;
    }

    // The song: small cover, title and artist along the bottom.
    const bottom = SIZE - 100 - 120;
    if (cover) {
      ctx.save();
      roundRect(ctx, 100, bottom, 120, 120, 16);
      ctx.clip();
      ctx.drawImage(cover, 100, bottom, 120, 120);
      ctx.restore();
    }
    const textX = cover ? 250 : 100;
    ctx.font = `700 40px ${FONT}`;
    ctx.fillText(fit(ctx, (track && track.name) || "", SIZE - textX - 100), textX, bottom + 18);
    ctx.font = `500 32px ${FONT}`;
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.fillText(fit(ctx, track ? track.artists.map((a) => a.name).join(", ") : "", SIZE - textX - 100), textX, bottom + 70);
    return canvas;
  }

  /** Shortens text with "..." until it fits. */
  function fit(ctx, text, width) {
    if (ctx.measureText(text).width <= width) return text;
    while (text.length > 1 && ctx.measureText(text + "\u2026").width > width) text = text.slice(0, -1);
    return text + "\u2026";
  }

  /** The picture as a PNG blob. If the cover can't be used, it's left out. */
  async function blob(text, track) {
    const toBlob = (canvas) => new Promise((resolve, reject) => {
      try {
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("empty"))), "image/png");
      } catch (err) {
        reject(err);
      }
    });
    try {
      return await toBlob(await draw(text, track, true));
    } catch (_) {
      return toBlob(await draw(text, track, false));
    }
  }

  return {
    async copy(text, track) {
      try {
        const png = await blob(text, track);
        await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
        States.toast("Lyric picture copied. Paste it anywhere.");
      } catch (err) {
        warn("Copy lyric picture", err);
        States.toast("Couldn't copy the picture. Try Save as picture instead.");
      }
    },
    async save(text, track) {
      try {
        const png = await blob(text, track);
        const url = URL.createObjectURL(png);
        const a = h("a", { href: url, download: `${((track && track.name) || "lyrics").replace(/[\\/:*?"<>|]/g, "")} - lyrics.png` });
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
      } catch (err) {
        warn("Save lyric picture", err);
        States.toast("Couldn't save the picture.");
      }
    },
  };
})();
