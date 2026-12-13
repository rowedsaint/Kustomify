/* ==========================================================================
 * 79-backup.js
 * --------------------------------------------------------------------------
 * Back up everything Kustomify keeps (settings, saved looks, listening
 * history, tags and notes) to a file, and put it back later or on another
 * PC. Settings > Backup.
 *
 *   Backup.make({ history, tags })   -> the backup as an object
 *   Backup.saveFile(options)         downloads kustomify-backup-<date>.json
 *   Backup.copy(options)             copies it to the clipboard as text
 *   Backup.restore(object)           asks, then replaces everything
 *   Backup.chooseFile() / Backup.paste()
 * ========================================================================== */

const Backup = (() => {
  const FORMAT = "kustomify-backup";

  function make({ history = true, tags = true } = {}) {
    return {
      format: FORMAT,
      version: KUSTOMIFY_VERSION,
      savedAt: new Date().toISOString(),
      settings: Settings.all(),
      history: history ? History.all() : undefined,
      tags: tags ? Tags.export() : undefined,
    };
  }

  const fileName = () => `kustomify-backup-${new Date().toISOString().slice(0, 10)}.json`;

  function saveFile(options) {
    const blob = new Blob([JSON.stringify(make(options), null, 1)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = h("a", { href: url, download: fileName() });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    States.toast("Backup saved to your Downloads folder.");
  }

  async function copy(options) {
    try {
      await Api.copy(JSON.stringify(make(options)));
      States.toast("Backup copied. Paste it into a text file to keep it.");
    } catch (err) {
      warn("Copy backup", err);
      States.toast("Couldn't copy the backup.");
    }
  }

  /** Reads a backup (object or text); throws a friendly error if it isn't one. */
  function parse(value) {
    let data = value;
    if (typeof value === "string") {
      try {
        data = JSON.parse(value);
      } catch (_) {
        throw new Error("That isn't a Kustomify backup (it couldn't be read).");
      }
    }
    if (!data || data.format !== FORMAT || typeof data.settings !== "object") throw new Error("That isn't a Kustomify backup.");
    return data;
  }

  async function restore(value) {
    let data;
    try {
      data = parse(value);
    } catch (err) {
      States.toast(err.message);
      return false;
    }
    const when = data.savedAt ? new Date(data.savedAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "an unknown date";
    const parts = ["settings and saved looks", Array.isArray(data.history) ? `${data.history.length} counted plays` : null, data.tags ? "tags and notes" : null].filter(Boolean);
    const ok = await Dialog.confirm({
      title: "Restore this backup?",
      text: `From ${when}: ${parts.join(", ")}. This replaces what Kustomify has now.`,
      ok: "Restore",
    });
    if (!ok) return false;
    const saved = Settings.importAll(data.settings);
    if (Array.isArray(data.history)) History.import(data.history);
    if (data.tags) Tags.import(data.tags);
    States.toast(saved ? "Backup restored." : "Restored, but a picture in it is too big to keep after a restart.");
    return true;
  }

  function chooseFile() {
    const input = h("input", { type: "file", accept: ".json,application/json", hidden: true });
    input.addEventListener("change", async () => {
      const file = input.files && input.files[0];
      input.remove();
      if (file) restore(await file.text());
    });
    (document.getElementById("kfy-app") || document.body).append(input);
    input.click();
  }

  /** Restore from pasted text (when a file can't be picked). */
  function paste() {
    return Dialog.custom((box, done, buttons) => {
      const area = h("textarea", { class: "kfy-input kfy-textarea", rows: "6", placeholder: "Paste the backup text here" });
      area.addEventListener("keydown", (e) => e.stopPropagation());
      box.append(h("h2", {}, "Paste a backup"), h("p", {}, "Paste the text you copied with \u201CCopy backup\u201D."), area, buttons(done, "Restore", () => area.value.trim() || null));
      setTimeout(() => area.focus(), 30);
    }).then((text) => text && restore(text));
  }

  return { make, saveFile, copy, restore, chooseFile, paste };
})();
