/* ==========================================================================
 * 79-intro.js
 * --------------------------------------------------------------------------
 * A short guided tour the first time Kustomify opens. Each step lights up
 * one part of the interface (everything else dims) with a small card that
 * explains it. Confetti at the end.
 *
 * Shown once (Settings "general.introSeen"). Start it again any time from
 * Settings > General or from Your space.
 *
 *   Intro.start()        start the tour
 *   Intro.maybeStart()   start it if it hasn't been seen yet
 * ========================================================================== */

const Intro = (() => {
  // target: a CSS selector inside #kfy-app; no target (or not on screen)
  // means the card sits in the middle.
  const STEPS = [
    {
      title: "Welcome to Kustomify",
      text: "Your own Spotify, painted your way. Here's a quick look around: it takes about 30 seconds.",
      next: "Show me",
    },
    {
      target: ".kfy-search",
      title: "Search",
      text: "Songs, artists, albums and playlists as you type. Press Ctrl+K from anywhere to jump here.",
    },
    {
      target: ".kfy-np",
      title: "The player",
      text: "The song that's playing. The buttons underneath open the lyrics, queue, sound, devices, mini player and full screen.",
    },
    {
      target: ".kfy-library",
      title: "Your library",
      text: "Liked Songs, playlists, albums and artists. Right-click anything for more, or press Ctrl+B to fold it away.",
    },
    {
      target: ".kfy-titlebar__space",
      title: "Your space",
      text: "Your stats, monthly recap, saved looks, tags and quick actions, all on one page.",
    },
    {
      target: ".kfy-titlebar__settings",
      title: "Make it yours",
      text: "Colours, backgrounds, player styles, lyrics and much more. Every extra can be switched off here.",
    },
    {
      target: ".kfy-titlebar__spotify",
      title: "Spotify's own view",
      text: "Need something Kustomify doesn't show yet? This switches to Spotify's original interface and back (Ctrl+Shift+K).",
    },
    {
      title: "You're all set!",
      text: "Enjoy your music. You can take this tour again any time from Settings or Your space.",
      next: "Let's go",
    },
  ];

  const GAP = 14;     // space between the lit-up part and the card
  const MARGIN = 16;  // the card never comes closer to the window edge
  let root = null;
  let hole, card, index = 0;

  function app() {
    return document.getElementById("kfy-app");
  }

  function targetOf(step) {
    if (!step.target || !app()) return null;
    const el = app().querySelector(step.target);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    // Hidden, collapsed or off screen: show the card in the middle instead.
    if (r.width < 4 || r.height < 4 || r.bottom < 0 || r.top > innerHeight) return null;
    return r;
  }

  function render() {
    const step = STEPS[index];
    const last = index === STEPS.length - 1;
    card.replaceChildren(
      h("div", { class: "kfy-intro__dots", "aria-hidden": "true" }, STEPS.map((_, i) => h("i", { class: i === index ? "is-on" : i < index ? "is-done" : "" }))),
      h("h2", { id: "kfy-intro-title" }, step.title),
      h("p", {}, step.text),
      h(
        "div",
        { class: "kfy-intro__buttons" },
        last ? null : h("button", { type: "button", class: "kfy-intro__skip", onClick: () => finish(false) }, "Skip"),
        h("span", { class: "kfy-intro__spacer" }),
        index > 0 && !last ? h("button", { type: "button", class: "kfy-pill-btn", onClick: () => go(index - 1) }, "Back") : null,
        h("button", { type: "button", class: "kfy-pill-btn kfy-pill-btn--solid", onClick: () => go(index + 1) }, step.next || (last ? "Finish" : "Next"))
      )
    );
    place();
    const primary = card.querySelector(".kfy-pill-btn--solid");
    if (primary) primary.focus({ preventScroll: true });
  }

  /** Moves the lit-up hole onto the target and puts the card beside it. */
  function place() {
    if (!root) return;
    const r = targetOf(STEPS[index]);
    const pad = 8;
    if (r) {
      Object.assign(hole.style, { left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px` });
      hole.classList.remove("is-empty");
    } else {
      Object.assign(hole.style, { left: `${innerWidth / 2}px`, top: `${innerHeight / 2}px`, width: "0px", height: "0px" });
      hole.classList.add("is-empty");
    }

    const cw = card.offsetWidth;
    const ch = card.offsetHeight;
    let x, y;
    if (!r) {
      x = (innerWidth - cw) / 2;
      y = (innerHeight - ch) / 2;
    } else if (r.bottom + pad + GAP + ch <= innerHeight - MARGIN) {
      // below
      x = r.left + r.width / 2 - cw / 2;
      y = r.bottom + pad + GAP;
    } else if (r.top - pad - GAP - ch >= MARGIN) {
      // above
      x = r.left + r.width / 2 - cw / 2;
      y = r.top - pad - GAP - ch;
    } else if (r.right + pad + GAP + cw <= innerWidth - MARGIN) {
      // right
      x = r.right + pad + GAP;
      y = r.top + r.height / 2 - ch / 2;
    } else {
      // left
      x = r.left - pad - GAP - cw;
      y = r.top + r.height / 2 - ch / 2;
    }
    x = Math.max(MARGIN, Math.min(x, innerWidth - cw - MARGIN));
    y = Math.max(MARGIN, Math.min(y, innerHeight - ch - MARGIN));
    card.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }

  function go(i) {
    if (i >= STEPS.length) return finish(true);
    index = Math.max(0, i);
    render();
  }

  function onKey(e) {
    if (!root) return;
    if (e.key === "Escape") finish(false);
    else if (e.key === "ArrowRight") go(index + 1);
    else if (e.key === "ArrowLeft") go(index - 1);
    else return;
    e.preventDefault();
    e.stopPropagation();
  }

  function finish(completed) {
    if (!root) return;
    Settings.set("general.introSeen", true);
    const old = root;
    root = null;
    document.removeEventListener("keydown", onKey, true);
    removeEventListener("resize", place);
    old.classList.add("is-leaving");
    setTimeout(() => old.remove(), 300);
    if (completed) confetti();
  }

  function start() {
    if (root || !app()) return;
    // The search bar and the player card live on the home screen.
    if (Router.current().name !== "home") Router.go({ name: "home" });
    index = 0;
    hole = h("div", { class: "kfy-intro__hole" });
    card = h("div", { class: "kfy-intro__card", role: "dialog", "aria-modal": "true", "aria-labelledby": "kfy-intro-title" });
    root = h("div", { class: "kfy-intro" }, hole, card);
    app().append(root);
    document.addEventListener("keydown", onKey, true);
    addEventListener("resize", place);
    // Give the home screen a moment to lay out before measuring.
    setTimeout(() => {
      if (!root) return;
      render();
      // Glide between steps from now on (not on the very first placement).
      setTimeout(() => root && root.classList.add("is-placed"), 50);
    }, 60);
  }

  /* ---------------- confetti ---------------- */

  function confetti() {
    if (!Settings.get("appearance.animations") || !app()) return;
    const canvas = h("canvas", { class: "kfy-confetti", "aria-hidden": "true" });
    app().append(canvas);
    const ctx = canvas.getContext("2d");
    const dpr = devicePixelRatio || 1;
    canvas.width = innerWidth * dpr;
    canvas.height = innerHeight * dpr;
    ctx.scale(dpr, dpr);

    const accent = getComputedStyle(app()).getPropertyValue("--kfy-accent").trim() || "#9d8cff";
    const colours = [accent, "#9d8cff", "#4cc2ff", "#1ed760", "#ff6b9a", "#ffd93d", "#ff7a59", "#ffffff"];
    // Two bursts from the bottom corners, aimed up and inwards.
    const pieces = [];
    for (let i = 0; i < 220; i++) {
      const left = i % 2 === 0;
      const angle = (left ? -60 : -120) + (Math.random() - 0.5) * 40;
      const speed = 14 + Math.random() * 12;
      pieces.push({
        x: left ? 0 : innerWidth,
        y: innerHeight,
        vx: Math.cos((angle * Math.PI) / 180) * speed,
        vy: Math.sin((angle * Math.PI) / 180) * speed * 1.35,
        size: 6 + Math.random() * 7,
        colour: colours[Math.floor(Math.random() * colours.length)],
        spin: Math.random() * Math.PI,
        spinSpeed: (Math.random() - 0.5) * 0.3,
        round: Math.random() < 0.3,
      });
    }

    const started = performance.now();
    const DURATION = 3200;
    (function frame(now) {
      const t = now - started;
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      ctx.globalAlpha = t > DURATION - 700 ? Math.max(0, (DURATION - t) / 700) : 1;
      for (const p of pieces) {
        p.vy += 0.32;   // gravity
        p.vx *= 0.985;  // air
        p.vy *= 0.985;
        p.x += p.vx;
        p.y += p.vy;
        p.spin += p.spinSpeed;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.spin);
        ctx.fillStyle = p.colour;
        if (p.round) {
          ctx.beginPath();
          ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // a flat strip that seems to flutter as it turns
          ctx.fillRect(-p.size / 2, (-p.size / 4) * Math.abs(Math.cos(p.spin * 2)), p.size, (p.size / 2) * Math.abs(Math.cos(p.spin * 2)) + 1);
        }
        ctx.restore();
      }
      if (t < DURATION) requestAnimationFrame(frame);
      else canvas.remove();
    })(started);
  }

  return {
    start,
    maybeStart() {
      if (Settings.get("general.introSeen") || !Shell.isEnabled()) return;
      setTimeout(start, 1200);
    },
    isOpen: () => !!root,
  };
})();
