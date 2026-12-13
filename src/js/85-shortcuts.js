/* ==========================================================================
 * 85-shortcuts.js
 * --------------------------------------------------------------------------
 * Keyboard shortcuts. Every action below can be given a different key in
 * the settings window (Shortcuts section); the keys are saved in the
 * "shortcuts" settings (defaults in 10-settings.js).
 *
 *   Shortcuts.bind()             start listening (called once at start-up)
 *   Shortcuts.record(id, done)   wait for the next key press and save it
 *   Shortcuts.label(combo)       "Ctrl+Left" -> "Ctrl + \u2190" for display
 *
 * Esc always closes the open menu / dialog / full screen / colour picker /
 * settings window and can't be changed.
 * ========================================================================== */

const Shortcuts = (() => {
  const SEEK_MS = 10000;
  const VOLUME_STEP = 0.05;
  let lastVolume = 0.5;
  let recording = null; // { id, done }

  /**
   * Everything a shortcut can do. `typing: true` means it also works while
   * typing in a text box (only for combos that can't be text editing).
   */
  const ACTIONS = [
    { id: "toggleView", label: "Switch Kustomify / Spotify view", typing: true, always: true, run: () => Shell.setEnabled(!Shell.isEnabled()) },
    { id: "search", label: "Search", typing: true, run: () => Search.focus() },
    { id: "lyrics", label: "Show / hide lyrics", typing: true, run: () => Lyrics.toggle() },
    { id: "queue", label: "Show / hide queue", typing: true, run: () => Queue.toggle() },
    { id: "sound", label: "Equaliser and speed", typing: true, run: () => Sound.toggle() },
    { id: "fullscreen", label: "Full screen mode", typing: true, run: () => FullScreen.toggle() },
    { id: "miniPlayer", label: "Mini player", typing: true, run: () => MiniPlayer.toggle() },
    { id: "library", label: "Collapse library", typing: true, run: () => Library.toggleCollapsed() },
    { id: "home", label: "Home", typing: true, run: () => Router.go({ name: "home" }) },
    { id: "space", label: "Your space", typing: true, run: () => Space.toggle() },
    { id: "settings", label: "Open settings", typing: true, run: () => (SettingsPanel.isOpen() ? SettingsPanel.close() : SettingsPanel.open()) },
    { id: "back", label: "Go back", typing: true, run: () => Router.back() },
    { id: "forward", label: "Go forward", typing: true, run: () => Router.forward() },
    { id: "playPause", label: "Play / pause", run: () => Player.togglePlay() },
    { id: "next", label: "Next song", run: () => Player.next() },
    { id: "previous", label: "Previous song", run: () => Player.previous() },
    { id: "seekForward", label: "Forward 10 seconds", run: () => Player.seek(Math.min(Player.duration(), Player.progress() + SEEK_MS)) },
    { id: "seekBack", label: "Back 10 seconds", run: () => Player.seek(Math.max(0, Player.progress() - SEEK_MS)) },
    { id: "volumeUp", label: "Volume up", run: () => Player.setVolume(Player.volume() + VOLUME_STEP) },
    { id: "volumeDown", label: "Volume down", run: () => Player.setVolume(Player.volume() - VOLUME_STEP) },
    { id: "mute", label: "Mute / unmute", run: toggleMute },
    { id: "like", label: "Like / unlike song", run: () => Player.toggleLike() },
    { id: "shuffle", label: "Shuffle on / off", run: () => Player.toggleShuffle() },
    { id: "repeat", label: "Repeat mode", run: () => Player.toggleRepeat() },
  ];

  function toggleMute() {
    const v = Player.volume();
    if (v > 0) {
      lastVolume = v;
      Player.setVolume(0);
    } else {
      Player.setVolume(lastVolume || 0.5);
    }
  }

  /* ---- Key names ----------------------------------------------------------- */

  const CODE_NAMES = {
    Space: "Space", ArrowLeft: "Left", ArrowRight: "Right", ArrowUp: "Up", ArrowDown: "Down",
    Comma: ",", Period: ".", Slash: "/", Semicolon: ";", Quote: "'", BracketLeft: "[", BracketRight: "]",
    Backslash: "\\", Minus: "-", Equal: "=", Backquote: "`", Enter: "Enter", Tab: "Tab", Backspace: "Backspace",
    Delete: "Delete", Insert: "Insert", Home: "Home", End: "End", PageUp: "PageUp", PageDown: "PageDown",
  };
  const ARROWS = { Left: "\u2190", Right: "\u2192", Up: "\u2191", Down: "\u2193" };

  /** The key pressed, by its position on the keyboard (Shift+1 stays "1"). */
  function keyName(e) {
    const code = e.code || "";
    let m;
    if ((m = /^Key([A-Z])$/.exec(code))) return m[1];
    if ((m = /^Digit(\d)$/.exec(code))) return m[1];
    if ((m = /^Numpad(\d)$/.exec(code))) return "Num" + m[1];
    if (/^F\d{1,2}$/.test(code)) return code;
    if (CODE_NAMES[code]) return CODE_NAMES[code];
    if (["Control", "Shift", "Alt", "Meta", "AltGraph", "CapsLock"].includes(e.key)) return null;
    return e.key && e.key.length === 1 ? e.key.toUpperCase() : e.key || null;
  }

  /** "Ctrl+Shift+K" style name for a key press, or null for a lone modifier. */
  function comboOf(e) {
    const key = keyName(e);
    if (!key) return null;
    const parts = [];
    if (e.ctrlKey || e.metaKey) parts.push("Ctrl");
    if (e.altKey) parts.push("Alt");
    if (e.shiftKey) parts.push("Shift");
    parts.push(key);
    return parts.join("+");
  }

  const label = (combo) =>
    combo ? combo.split("+").map((p) => ARROWS[p] || p).join(" + ") : "Not set";

  function isTyping(target) {
    if (!target || !target.tagName) return false;
    const tag = target.tagName.toLowerCase();
    return tag === "textarea" || tag === "select" || target.isContentEditable || (tag === "input" && !["checkbox", "radio", "range", "button", "color"].includes(target.type));
  }

  /* ---- Listening ----------------------------------------------------------- */

  function onKey(e) {
    if (recording) return captureForRecording(e);

    if (e.key === "Escape" && Shell.isEnabled()) {
      // Dialogs and full screen handle Esc themselves.
      if (document.querySelector(".kfy-dialog-overlay") || FullScreen.isOpen()) return;
      if (ContextMenu.close() || ColourPicker.close() || Queue.close() || Sound.close() || (SettingsPanel.isOpen() && (SettingsPanel.close(), true)) || (Space.isOpen() && (Space.toggle(), true))) {
        e.preventDefault();
        e.stopPropagation();
      }
      return;
    }

    const combo = comboOf(e);
    if (!combo) return;
    const map = Settings.get("shortcuts") || {};
    const action = ACTIONS.find((a) => map[a.id] === combo);
    if (!action) return;
    if (!action.always && !Shell.isEnabled()) return; // Spotify's own view: leave keys alone
    if (isTyping(e.target) && !action.typing) return; // let the user type
    if (e.repeat && !/^(volume|seek)/.test(action.id)) return;

    e.preventDefault();
    e.stopPropagation();
    try {
      action.run();
    } catch (err) {
      warn(`Shortcut "${action.id}" failed`, err);
    }
  }

  /* ---- Changing a shortcut ------------------------------------------------- */

  function captureForRecording(e) {
    e.preventDefault();
    e.stopPropagation();
    const { id, done } = recording;
    if (e.key === "Escape") return finish(null);
    if (e.key === "Backspace" && !e.ctrlKey && !e.altKey && !e.shiftKey) return finish("");
    const combo = comboOf(e);
    if (!combo) return; // only a modifier so far; keep waiting
    finish(combo);

    function finish(value) {
      recording = null;
      if (value !== null) {
        // A key can only do one thing: take it away from any other action.
        const map = Settings.get("shortcuts") || {};
        const clash = value && ACTIONS.find((a) => a.id !== id && map[a.id] === value);
        if (clash) {
          Settings.set(`shortcuts.${clash.id}`, "");
          States.toast(`${label(value)} was used for "${clash.label}". That one is now not set.`);
        }
        Settings.set(`shortcuts.${id}`, value);
      }
      done(value);
    }
  }

  return {
    ACTIONS,
    label,
    bind() {
      window.addEventListener("keydown", onKey, true); // capture: we see keys before Spotify does
    },
    /** Waits for the next key press for action `id`. done(combo | "" | null=cancelled). */
    record(id, done) {
      recording = { id, done };
    },
    cancelRecording() {
      if (recording) {
        const { done } = recording;
        recording = null;
        done(null);
      }
    },
    isRecording: () => !!recording,
    reset() {
      Settings.set("shortcuts", JSON.parse(JSON.stringify(DEFAULT_SETTINGS.shortcuts)));
    },
  };
})();
