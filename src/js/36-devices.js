/* ==========================================================================
 * 36-devices.js
 * --------------------------------------------------------------------------
 * Spotify Connect: play on your phone, speaker, TV or another computer.
 * The devices button on the player opens a list; pick one and the music
 * moves there. While it plays somewhere else, the player says where.
 *
 *   Devices.list()          -> [{ id, name, type, active, local }]
 *   Devices.active()        -> the device playing now (or null)
 *   Devices.transfer(id)    move playback there
 *   Devices.menu(x, y)      show the list as a menu
 *   Devices.onChange(fn)
 *
 * Uses Spotify's own ConnectAPI (the same one its devices button uses).
 * ========================================================================== */

const Devices = (() => {
  const listeners = new Set();
  const api = () => Spicetify.Platform && Spicetify.Platform.ConnectAPI;

  const TYPE_LABELS = {
    computer: "Computer",
    smartphone: "Phone",
    tablet: "Tablet",
    speaker: "Speaker",
    tv: "TV",
    avr: "Receiver",
    stb: "TV box",
    audio_dongle: "Speaker",
    game_console: "Games console",
    cast_video: "Cast device",
    cast_audio: "Cast speaker",
    automobile: "Car",
    smartwatch: "Watch",
  };

  function state() {
    const a = api();
    try {
      return (a && (a.getState ? a.getState() : a.state)) || null;
    } catch (_) {
      return null;
    }
  }

  function normalise(d, activeId) {
    if (!d) return null;
    const id = d.id || d.deviceId || d.identifier;
    if (!id) return null;
    const type = String(d.type || d.deviceType || "").toLowerCase();
    return {
      id,
      name: d.name || "Unknown device",
      type,
      typeLabel: TYPE_LABELS[type] || "Device",
      active: !!(d.isActive || d.is_active || (activeId && id === activeId)),
      local: !!(d.isLocal || d.is_local),
    };
  }

  function list() {
    const s = state();
    if (!s) return [];
    const activeId = s.activeDevice && (s.activeDevice.id || s.activeDevice.deviceId);
    return (Array.isArray(s.devices) ? s.devices : []).map((d) => normalise(d, activeId)).filter(Boolean);
  }

  const active = () => list().find((d) => d.active) || null;

  async function transfer(id) {
    const a = api();
    if (!a || !a.transferPlayback) throw new Error("Spotify Connect isn't available.");
    await a.transferPlayback(id, {});
  }

  function menu(x, y) {
    const a = api();
    // Ask Spotify to look for devices again (they appear a moment later).
    try {
      if (a && a.updateListOfDevices) a.updateListOfDevices();
    } catch (_) {
      /* not important */
    }
    const devices = list();
    const entries = devices.length
      ? devices.map((d) => ({
          label: d.local ? `${d.name} (this computer)` : d.name,
          hint: d.typeLabel,
          icon: d.active ? "volume" : "devices",
          active: d.active,
          run: () =>
            d.active
              ? null
              : transfer(d.id)
                  .then(() => States.toast(`Playing on ${d.name}`))
                  .catch((err) => {
                    warn("Transfer failed", err);
                    States.toast(`Couldn't switch to ${d.name}.`);
                  }),
        }))
      : [{ label: "No other devices found", icon: "devices" }, { label: "Open Spotify on your phone or speaker, on the same Wi-Fi" }];
    ContextMenu.open(entries, x, y);
  }

  function emit() {
    listeners.forEach((fn) => {
      try {
        fn();
      } catch (err) {
        warn("Devices listener failed", err);
      }
    });
  }

  return {
    start() {
      const a = api();
      const events = a && a.getEvents && a.getEvents();
      if (events && events.addListener) events.addListener("update", emit);
    },
    supported: () => !!(api() && api().transferPlayback),
    list,
    active,
    transfer,
    menu,
    onChange: (fn) => listeners.add(fn),
  };
})();
