/* ==========================================================================
 * 52-dialog.js
 * --------------------------------------------------------------------------
 * Small glass dialogs in the middle of the window:
 *
 *   await Dialog.confirm({ title, text, ok })   -> true / false
 *   await Dialog.prompt({ title, text, value })  -> the text, or null
 *   await Dialog.pickImage()                     -> a picture as a data URL, or null
 *
 * Esc or clicking outside cancels. Enter confirms.
 * ========================================================================== */

const Dialog = (() => {
  /** Shows a dialog; resolves with whatever `done` is called with. */
  function show(build) {
    return new Promise((resolve) => {
      const app = document.getElementById("kfy-app") || document.body;
      let finished = false;
      const done = (value) => {
        if (finished) return;
        finished = true;
        overlay.classList.add("is-leaving");
        setTimeout(() => overlay.remove(), 180);
        document.removeEventListener("keydown", onKey, true);
        resolve(value);
      };
      const box = h("div", { class: "kfy-dialog", role: "dialog", "aria-modal": "true" });
      const overlay = h("div", { class: "kfy-dialog-overlay", onClick: (e) => e.target === overlay && done(null) }, box);
      const onKey = (e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          e.preventDefault();
          done(null);
        }
      };
      document.addEventListener("keydown", onKey, true);
      build(box, done);
      app.append(overlay);
      const focus = box.querySelector("input, .kfy-dialog__ok");
      if (focus) setTimeout(() => focus.focus(), 30);
    });
  }

  const buttons = (done, okLabel, okValue) =>
    h(
      "div",
      { class: "kfy-dialog__buttons" },
      h("button", { type: "button", class: "kfy-pill-btn", onClick: () => done(null) }, "Cancel"),
      h("button", { type: "button", class: "kfy-pill-btn kfy-pill-btn--solid kfy-dialog__ok", onClick: () => done(okValue()) }, okLabel)
    );

  return {
    /**
     * Any dialog: build(box, done, buttons) fills the box; call done(value)
     * to close it. buttons(done, okLabel, okValue) makes Cancel + OK.
     */
    custom: (build) => show((box, done) => build(box, done, buttons)),

    confirm({ title, text = "", ok = "OK" }) {
      return show((box, done) =>
        box.append(h("h2", {}, title), text ? h("p", {}, text) : null, buttons(done, ok, () => true))
      ).then((v) => v === true);
    },

    prompt({ title, text = "", value = "", ok = "Save", placeholder = "" }) {
      return show((box, done) => {
        const input = h("input", { type: "text", class: "kfy-input", value, placeholder, maxlength: "100" });
        input.addEventListener("keydown", (e) => {
          e.stopPropagation(); // typing mustn't trigger shortcuts
          if (e.key === "Enter" && input.value.trim()) done(input.value.trim());
          if (e.key === "Escape") done(null);
        });
        box.append(h("h2", {}, title), text ? h("p", {}, text) : null, input, buttons(done, ok, () => input.value.trim() || null));
      });
    },

    /** Lets you choose a picture file; returns it shrunk to a data URL. */
    pickImage() {
      return new Promise((resolve) => {
        const input = h("input", { type: "file", accept: "image/*", hidden: true });
        input.addEventListener("change", async () => {
          const file = input.files && input.files[0];
          input.remove();
          if (!file) return resolve(null);
          try {
            resolve(await Theme.fileToDataUrl(file, 1920));
          } catch (err) {
            States.toast(err.message);
            resolve(null);
          }
        });
        (document.getElementById("kfy-app") || document.body).append(input);
        input.click();
      });
    },
  };
})();
