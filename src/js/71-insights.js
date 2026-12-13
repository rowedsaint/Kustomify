/* ==========================================================================
 * 71-insights.js
 * --------------------------------------------------------------------------
 * Everything Kustomify can tell you from your listening history
 * (61-history.js), all worked out on your own PC:
 *
 *   Insights.heatmap(plays)    7 x 24 grid: which days and hours you listen
 *   Insights.calendar(plays)   the last 20 weeks, one square per day
 *   Insights.streaks(plays)    { longest, current } days in a row
 *   Insights.recap("2026-12")  a month in numbers (the Recap page)
 *   Mixes.list() / Mixes.get(id)   "smart mixes" made from your plays
 *
 * Pages: "recap" (monthly recap) and "mix" (one smart mix).
 * ========================================================================== */

const DAY_MS = 86400000;
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const Insights = (() => {
  /** Monday = 0 ... Sunday = 6 */
  const weekday = (d) => (d.getDay() + 6) % 7;
  const dayKey = (t) => {
    const d = new Date(t);
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  };
  const startOfDay = (t) => {
    const d = new Date(t);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  };

  /* ---- Heatmap: days x hours ------------------------------------------------ */

  function heatmap(plays) {
    const grid = Array.from({ length: 7 }, () => new Array(24).fill(0));
    plays.forEach((p) => {
      const d = new Date(p.t);
      grid[weekday(d)][d.getHours()]++;
    });
    const max = Math.max(1, ...grid.flat());
    const cells = [h("span", { class: "kfy-heat__corner" })];
    for (let hr = 0; hr < 24; hr++) cells.push(h("span", { class: "kfy-heat__hour" }, hr % 3 === 0 ? String(hr).padStart(2, "0") : ""));
    grid.forEach((row, day) => {
      cells.push(h("span", { class: "kfy-heat__day" }, WEEKDAYS[day]));
      row.forEach((n, hr) => {
        const cell = h("span", { class: "kfy-heat__cell", title: `${WEEKDAYS[day]} ${String(hr).padStart(2, "0")}:00 \u00B7 ${n} ${n === 1 ? "play" : "plays"}` });
        cell.style.setProperty("--v", n ? String(0.15 + (n / max) * 0.85) : "0");
        cells.push(cell);
      });
    });
    return h("div", { class: "kfy-heat", role: "img", "aria-label": "When you listen, by day and hour" }, cells);
  }

  /** "You're a night owl" style summary of the busiest hours. */
  function personality(plays) {
    if (!plays.length) return null;
    const parts = { morning: 0, afternoon: 0, evening: 0, night: 0 };
    plays.forEach((p) => {
      const hr = new Date(p.t).getHours();
      parts[hr >= 5 && hr < 12 ? "morning" : hr >= 12 && hr < 17 ? "afternoon" : hr >= 17 && hr < 22 ? "evening" : "night"]++;
    });
    const top = Object.entries(parts).sort((a, b) => b[1] - a[1])[0][0];
    return {
      morning: ["Early bird", "Most of your listening happens in the morning."],
      afternoon: ["Afternoon groover", "You listen most in the afternoon."],
      evening: ["Evening listener", "Your music comes out in the evening."],
      night: ["Night owl", "You listen most late at night."],
    }[top];
  }

  /* ---- Calendar: one square per day -------------------------------------------- */

  function calendar(plays, weeks = 20) {
    const perDay = new Map();
    plays.forEach((p) => perDay.set(dayKey(p.t), (perDay.get(dayKey(p.t)) || 0) + p.ms));
    const max = Math.max(1, ...perDay.values());
    // Start on the Monday `weeks` weeks ago.
    const today = startOfDay(Date.now());
    const first = today - (weekday(new Date(today)) + (weeks - 1) * 7) * DAY_MS;
    const cols = [];
    for (let w = 0; w < weeks; w++) {
      const days = [];
      for (let d = 0; d < 7; d++) {
        const t = first + (w * 7 + d) * DAY_MS;
        if (t > today) {
          days.push(h("span", { class: "kfy-cal__day is-future" }));
          continue;
        }
        const ms = perDay.get(dayKey(t)) || 0;
        const date = new Date(t).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
        const cell = h("span", { class: "kfy-cal__day", title: `${date} \u00B7 ${Math.round(ms / 60000)} min` });
        cell.style.setProperty("--v", ms ? String(0.2 + (ms / max) * 0.8) : "0");
        days.push(cell);
      }
      cols.push(h("div", { class: "kfy-cal__week" }, days));
    }
    return h("div", { class: "kfy-cal", role: "img", "aria-label": `Days you listened, last ${weeks} weeks` }, cols);
  }

  /* ---- Streaks ---------------------------------------------------------------- */

  function streaks(plays) {
    const days = [...new Set(plays.map((p) => startOfDay(p.t)))].sort((a, b) => a - b);
    let longest = 0;
    let run = 0;
    let prev = null;
    for (const d of days) {
      // 20-26 h apart = the next day (allows for clock changes)
      run = prev !== null && d - prev <= DAY_MS + 3600000 ? run + 1 : 1;
      longest = Math.max(longest, run);
      prev = d;
    }
    const today = startOfDay(Date.now());
    const current = prev !== null && today - prev <= DAY_MS + 3600000 ? run : 0;
    return { longest, current, days: days.length };
  }

  /* ---- Monthly recap ---------------------------------------------------------- */

  const monthKey = (t) => {
    const d = new Date(t);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  };
  const monthName = (key) => {
    const [y, m] = key.split("-").map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  };

  /** Months with plays, newest first. */
  const months = () => [...new Set(History.all().map((p) => monthKey(p.t)))].sort().reverse();

  function recap(key) {
    const all = History.all();
    const plays = all.filter((p) => monthKey(p.t) === key);
    const before = all.filter((p) => monthKey(p.t) < key);
    const knownArtists = new Set(before.map((p) => p.au || p.a));
    const count = (keyOf, make) => {
      const map = new Map();
      plays.forEach((p) => {
        const k = keyOf(p);
        if (!k) return;
        const hit = map.get(k) || { ...make(p), plays: 0, ms: 0 };
        hit.plays++;
        hit.ms += p.ms;
        map.set(k, hit);
      });
      return [...map.values()].sort((a, b) => b.plays - a.plays || b.ms - a.ms);
    };
    const songs = count(
      (p) => p.u,
      (p) => ({ type: "track", uri: p.u, name: p.n, artists: [{ name: p.a, uri: p.au }], image: p.i, album: p.al ? { uri: p.al, image: p.i } : null })
    );
    const artists = count(
      (p) => p.au || p.a,
      (p) => ({ type: "artist", uri: p.au, name: p.a, image: p.i })
    );
    const perDay = new Map();
    plays.forEach((p) => perDay.set(dayKey(p.t), (perDay.get(dayKey(p.t)) || 0) + p.ms));
    const busiest = [...perDay.entries()].sort((a, b) => b[1] - a[1])[0];
    return {
      key,
      name: monthName(key),
      plays,
      minutes: Math.round(plays.reduce((s, p) => s + p.ms, 0) / 60000),
      songs,
      artists,
      newArtists: artists.filter((a) => !knownArtists.has(a.uri || a.name)),
      days: perDay.size,
      busiest: busiest ? { date: busiest[0], minutes: Math.round(busiest[1] / 60000) } : null,
      streak: streaks(plays).longest,
      personality: personality(plays),
    };
  }

  return { heatmap, calendar, streaks, personality, recap, months, monthKey, monthName, startOfDay };
})();

/* ==========================================================================
 * Smart mixes: lists of songs worked out from your history.
 * ========================================================================== */

const Mixes = (() => {
  const toSong = (p, plays) => ({
    type: "track",
    uri: p.u,
    id: p.u.split(":").pop(),
    name: p.n,
    artists: [{ name: p.a, uri: p.au }],
    album: p.al || p.i ? { uri: p.al, image: p.i, name: "" } : null,
    image: p.i,
    durationMs: 0,
    durationText: `${plays} ${plays === 1 ? "play" : "plays"}`,
  });

  /** Plays per song: Map uri -> { last, first, n, p } */
  function perSong(filter = () => true) {
    const map = new Map();
    History.all().forEach((p) => {
      if (!filter(p) || !/^spotify:track:/.test(p.u)) return;
      const hit = map.get(p.u) || { first: p.t, last: p.t, n: 0, p };
      hit.n++;
      hit.last = Math.max(hit.last, p.t);
      hit.first = Math.min(hit.first, p.t);
      hit.p = p;
      map.set(hit.p.u, hit);
    });
    return [...map.values()];
  }

  const ago = (days) => Date.now() - days * DAY_MS;

  const MIXES = [
    {
      id: "on-repeat",
      name: "On repeat",
      hint: "Your most played songs of the last two weeks",
      songs: () => perSong((p) => p.t >= ago(14)).filter((s) => s.n >= 2).sort((a, b) => b.n - a.n).slice(0, 30),
    },
    {
      id: "top-month",
      name: "Your top 50",
      hint: "The songs you played most in the last 30 days",
      songs: () => perSong((p) => p.t >= ago(30)).sort((a, b) => b.n - a.n).slice(0, 50),
    },
    {
      id: "forgotten",
      name: "Forgotten favourites",
      hint: "Songs you loved but haven't played for a month",
      songs: () => perSong().filter((s) => s.n >= 3 && s.last < ago(30)).sort((a, b) => b.n - a.n).slice(0, 30),
    },
    {
      id: "discoveries",
      name: "New to you",
      hint: "Songs you played for the first time in the last two weeks",
      songs: () => perSong().filter((s) => s.first >= ago(14)).sort((a, b) => b.last - a.last).slice(0, 40),
    },
  ];

  function get(id) {
    const mix = MIXES.find((m) => m.id === id);
    if (!mix) return null;
    const songs = mix.songs().map((s) => toSong(s.p, s.n));
    return { ...mix, songs };
  }

  return {
    list: () => MIXES.map((m) => get(m.id)),
    get,
  };
})();

/** Play / save buttons for a list of songs (mixes, tags). */
function songListActions(songs, defaultName) {
  return h(
    "div",
    { class: "kfy-page-header__actions" },
    h(
      "button",
      { type: "button", class: "kfy-play-big", title: "Play", "aria-label": "Play", onClick: () => Player.playList(songs.map((s) => s.uri)).catch(() => States.toast("Couldn't play these songs.")) },
      icon("play")
    ),
    h(
      "button",
      {
        type: "button",
        class: "kfy-pill-btn",
        onClick: async () => {
          const name = await Dialog.prompt({ title: "Save as a playlist", value: defaultName, ok: "Create" });
          if (!name) return;
          try {
            await Api.addToPlaylist(await Api.createPlaylist(name), songs.map((s) => s.uri));
            Library.refresh();
            States.toast(`Created \u201C${name}\u201D`);
          } catch (err) {
            warn("Save as playlist", err);
            States.toast("Couldn't create the playlist.");
          }
        },
      },
      "Save as playlist"
    )
  );
}

/* ---- Pages ------------------------------------------------------------------- */

PAGES.mix = async (route) => {
  const mix = Mixes.get(route.id);
  if (!mix) return States.empty("This mix doesn't exist");
  const header = h(
    "header",
    { class: "kfy-stats__header" },
    h("div", { class: "kfy-page-header__label" }, "Smart mix"),
    h("h1", { class: "kfy-page-header__title" }, mix.name),
    h("p", { class: "kfy-page-header__description" }, mix.hint),
    mix.songs.length ? songListActions(mix.songs, mix.name) : null
  );
  return h(
    "div",
    { class: "kfy-page" },
    header,
    mix.songs.length ? TrackList(mix.songs, { showAlbum: false }) : States.empty("Not enough listening yet", "This mix fills up as Kustomify counts what you play.")
  );
};

PAGES.recap = async (route) => {
  const months = Insights.months();
  const page = h("div", { class: "kfy-page kfy-page--recap" });
  if (!months.length) {
    page.append(States.empty("No recap yet", "Your monthly recap appears once Kustomify has counted some listening."));
    return page;
  }
  const key = months.includes(route.id) ? route.id : months[0];
  const r = Insights.recap(key);
  const top = r.songs[0];
  const topArtist = r.artists[0];

  const chips = h(
    "div",
    { class: "kfy-chips" },
    months.slice(0, 12).map((m) => h("button", { type: "button", class: "kfy-chip" + (m === key ? " is-active" : ""), onClick: () => Router.replace({ name: "recap", id: m }) }, Insights.monthName(m)))
  );

  const card = (cls, ...kids) => h("section", { class: "kfy-recap__card " + cls }, kids);
  const big = (n, label) => h("div", { class: "kfy-recap__big" }, h("strong", {}, n), h("span", {}, label));

  const topArt = Artwork(top && top.image, "track", "kfy-recap__art");
  const busiest = r.busiest
    ? (() => {
        const [y, m, d] = r.busiest.date.split("-").map(Number);
        return new Date(y, m - 1, d).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
      })()
    : null;

  page.append(
    h(
      "header",
      { class: "kfy-stats__header" },
      h("div", { class: "kfy-page-header__label" }, "Your monthly recap"),
      h("h1", { class: "kfy-page-header__title" }, r.name),
      chips
    ),
    h(
      "div",
      { class: "kfy-recap" },
      card("kfy-recap__card--hero", h("span", { class: "kfy-recap__kicker" }, "You listened for"), big(formatNumber(r.minutes), "minutes"), h("p", {}, `That's ${(r.minutes / 60).toFixed(1)} hours over ${r.days} ${r.days === 1 ? "day" : "days"}, ${formatNumber(r.plays.length)} plays in all.`)),
      top
        ? card(
            "kfy-recap__card--song",
            topArt,
            h("span", { class: "kfy-recap__kicker" }, "Your song of the month"),
            h("h2", {}, top.name),
            h("p", {}, `${top.artists[0].name} \u00B7 ${top.plays} ${top.plays === 1 ? "play" : "plays"}`)
          )
        : null,
      topArtist
        ? card("kfy-recap__card--artist", h("span", { class: "kfy-recap__kicker" }, "Your top artist"), h("h2", {}, topArtist.name), h("p", {}, `${topArtist.plays} plays, ${Math.round(topArtist.ms / 60000)} minutes`))
        : null,
      r.personality ? card("kfy-recap__card--mood", h("span", { class: "kfy-recap__kicker" }, "Your listening style"), h("h2", {}, r.personality[0]), h("p", {}, r.personality[1])) : null,
      card(
        "kfy-recap__card--streak",
        h("span", { class: "kfy-recap__kicker" }, "Longest streak"),
        big(String(r.streak), r.streak === 1 ? "day" : "days in a row"),
        busiest ? h("p", {}, `Busiest day: ${busiest} (${r.busiest.minutes} min)`) : null
      ),
      card(
        "kfy-recap__card--new",
        h("span", { class: "kfy-recap__kicker" }, "New artists"),
        big(String(r.newArtists.length), r.newArtists.length === 1 ? "artist you found" : "artists you found"),
        r.newArtists.length ? h("p", {}, r.newArtists.slice(0, 4).map((a) => a.name).join(", ")) : null
      )
    ),
    h("section", { class: "kfy-shelf" }, h("h2", { class: "kfy-shelf__title" }, "Top songs"), TrackList(r.songs.slice(0, 10).map((s) => ({ ...s, durationText: `${s.plays} ${s.plays === 1 ? "play" : "plays"}` })), { showAlbum: false })),
    h("section", { class: "kfy-shelf" }, h("h2", { class: "kfy-shelf__title" }, "When you listened"), Insights.heatmap(r.plays))
  );
  return page;
};
