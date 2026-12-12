# Kustomify for Spotify

A clean, fully customisable interface for the Spotify desktop app, with a minimal, clutter-free look. Choose solid colours, smooth gradients or your own background picture, and shape the details: accent colour, corner roundness, fonts, library sidebar and more.

> **Status: v0.3.0: the full custom interface, now with lyrics.** Kustomify replaces Spotify's interface with its own. See the [roadmap](#roadmap) for what's next.

## What it looks like

Home screen (blurred album art of the current song behind everything):

```
+---------------------------------------------------------------+
| < > ⌂ | ⚙ ⇄           K U S T O M I F Y         (window btns) |  <- frosted title bar
+-------------+-------------------------------------------------+
| Your Library|        (  What do you want to listen to?  )     |
| [All][Pl]...|                                                 |
| ♥ Liked     |              +---------------------+            |
| ▣ Playlist  |              |                     |            |
| ▣ Album     |              |     album art       |            |
| ● Artist    |              |                     |            |
|             |              +---------------------+            |
| (collapses  |                  Dancin - Remix                 |
|  to covers) |                   Aaron Smith                   |
|             |          1:07 ==========-------- 3:06           |
|             |               ⤨   ⏮   (⏸)   ⏭   ⟲              |
|             |             ♥   🎤   🔊 =======                 |
+-------------+-------------------------------------------------+
```

When you search or open a playlist, album or artist, the card shrinks to a slim bar under the search bar and the page appears below it. Clearing the search or pressing Home brings the big card back.

- **Frosted title bar** across the top of the window: back, forward and home on the left; **Original Spotify** (switch to Spotify's own interface) and the **gear** (Kustomify settings) on the right. Drag it to move the window; Windows' minimise / maximise / close buttons sit in their own space on the right, so nothing overlaps them.
- **Kustomify's own interface.** Kustomify draws everything itself: library, search, Now Playing card and pages. Spotify's interface is hidden, and Spotify keeps playing underneath.
- **Library sidebar** with Liked Songs, playlists, albums and artists, plus filter chips. Collapse it to a strip of covers with **Ctrl+B** (scroll it with the mouse wheel). Kustomify remembers your choice.
- **Centred search bar.** Results appear as you type. **Ctrl+K** jumps to it from anywhere. It uses the same search as Spotify's own app. Click into the empty search bar to see your **recent searches**: the same list Spotify shows (it syncs with Spotify on your other devices). Anything you open or play from results is added; click a song to play it, or use the play button on any item.
- **Big Now Playing card directly under the search bar**: large artwork, title, artist, a draggable progress bar, shuffle / previous / play / next / repeat, like, and volume. It replaces Spotify's bottom player bar.
- **Lyrics next to the card.** Click the microphone on the Now Playing card (or press **Ctrl+Shift+L**) and lyrics appear beside the big card on the home screen. The line being sung is bright while the others fade and blur, each word lights up as it's sung, and instrumental breaks show three breathing dots. Click a line to jump there. Lyrics always start at the top of a song. If Spotify only has lyrics that aren't synced to the song, a notice says they won't follow along, and if there are no lyrics at all you're told so. Kustomify remembers whether lyrics are open.
- **Queue.** The queue button on the Now Playing card (or **Ctrl+Shift+Q**) slides a glass panel in from the right: Now playing, Next in queue (with Clear) and Next from the playlist or album. Click a song to jump to it, or remove it with the X. It stays open while you browse.
- **Sound panel.** The sliders button on the Now Playing card (or **Ctrl+Shift+E**) opens every sound control Spotify's player has, in one place:
  - **Equaliser:** Spotify's own 6-band equaliser (it's the real one, so Spotify remembers it). Each band goes to +12 dB, the most Spotify's sound engine allows; the bass presets boost neighbouring bands together so they add up past that. Presets: Flat, Bass boost, Extra bass, Max bass, Bass overdrive, Deep sub, Warm, Loud, Vocals, Treble, Late night. Save your own presets, see the curve of the sound, and hold "Compare" to hear the song without the equaliser.
  - **Speed:** 0.5× to 2×, with Slowed and Sped up as one click. Spotify decides which songs allow it; the panel tells you when one doesn't.
  - **Loudness:** normalise volume, volume level (Quiet / Normal / Loud), podcast loudness balance.
  - **Between songs:** crossfade and its length, automix, gapless playback.
  - **Output and quality:** mono audio, streaming quality (up to Lossless if your account has it), auto-adjust quality.
  - **Sleep timer:** pause after 15 min to 1 hour, or at the end of the song.
  - Reverb and echo aren't possible: Spotify plays its sound outside the part of the app Kustomify can change.
- **Player position.** A big card on the home screen (a slim bar on other pages), a slim bar at the top of every page, or a full-width bar along the bottom like Spotify's own. Every button on the player (shuffle and repeat, like, lyrics, queue, sound, song times, volume) can be switched off.
- **Player styles.** Choose how the big card looks: Classic, Vinyl (a record that spins while music plays), Minimal, Cover, Ambient (the cover glows in its own colours), Glass, Just the record (no card, with a tonearm that swings on), CD, Floating, Polaroid, Split (wide) or Neon.
- **Home screen extras**, each on or off: a greeting with your name, a clock and date, an Up next panel, More by the artist playing now, and a visualiser (Bars, Mirror, Dots or Wave) that follows the music when Spotify has beat data for the song. The search bar on the home screen can be hidden too (Ctrl+K still opens it).
- **Album-art background** (default): a soft, blurred copy of the current cover that fades as songs change. You can also choose a colour, gradient or your own picture.
- **Pages**: Home, search results, playlists, albums, artists and Liked Songs. Click to open, double-click a song to play it.
- **Settings page** (gear icon), styled like Spotify's own settings. Everything applies instantly and is saved:
  - **Quick looks:** one click for Album glow, Frosted, Midnight, Sunset, Ocean or Forest, then fine-tune.
  - **Colours:** the accent row starts with an **album swatch** (the current cover): pick it and the accent follows each song's colours, fading smoothly between songs. After it come base colours and a rainbow swatch for any custom colour (shade square, hue bar and hex code). A panel colour tints the glass.
  - **Title bar:** Glass (matches the panels), Clear (no bar) or Dark. Windows' minimise / maximise / close buttons are drawn by Spotify itself and can't be restyled, but they sit on whichever bar you choose.
  - **Appearance:** panel transparency, corner roundness, font, animations on/off.
  - **Background:** album art (darken, blur, colour boost), colour, gradient (optionally animated) or your own picture.
  - **Home screen:** greeting, clock, search bar, Up next, More by the artist, visualiser and its look.
  - **Now Playing:** position (big card, top bar, bottom bar), player style, card size, volume, and which buttons show.
  - **Lyrics:** text size, left or centred, white / accent / custom highlight colour, word-by-word on/off, blur other lines on/off.
- **Escape hatch.** **Ctrl+Shift+K** switches to Spotify's original view, for podcasts, Spotify's own settings and anything Kustomify doesn't show yet. Press it again, or click *Back to Kustomify*, to return.
- **Fully reversible.** `restore.bat` puts Spotify back exactly as it was.

### Keyboard shortcuts

All of these can be changed in the settings window (**Shortcuts** section): click one, press the new keys. Esc cancels, Backspace removes it.

| Action | Default |
|---|---|
| Switch Kustomify / Spotify view | Ctrl+Shift+K |
| Search | Ctrl+K |
| Show / hide lyrics | Ctrl+Shift+L |
| Show / hide queue | Ctrl+Shift+Q |
| Sound panel (equaliser, speed, ...) | Ctrl+Shift+E |
| Collapse library | Ctrl+B |
| Home / open settings | Alt+H / Ctrl+, |
| Back / forward | Alt+Left / Alt+Right |
| Play / pause | Space (not while typing) |
| Next / previous song | Ctrl+Right / Ctrl+Left |
| Forward / back 10 seconds | Shift+Right / Shift+Left |
| Volume up / down, mute | Ctrl+Up / Ctrl+Down, Ctrl+M |
| Like, shuffle, repeat | Alt+Shift+B, Ctrl+S, Ctrl+R |

## How it works

Kustomify runs inside the Spotify desktop app.
- **Getting inside Spotify:** the installer uses [Spicetify](https://spicetify.app) only as a hidden engine. It loads Kustomify into Spotify and handles backups and restores. You never need to configure Spicetify yourself.
- **The interface** is entirely Kustomify's own HTML, CSS and JavaScript (`#kfy-app`), drawn on top of Spotify.
- **Music data** comes from the same internal services Spotify's own interface uses, with your logged-in session (no developer account needed):
  - library, Liked Songs, playlists: Spotify's built-in library and playlist services;
  - search, albums, artists: Spotify's internal GraphQL queries (IDs in `src/js/00-config.js`);
  - lyrics: Spotify's lyrics service.
  Spotify's public Web API is not used: it often refuses requests made with the desktop app's login, which left search and the library empty.
- **Playback** goes through Spotify's own player, so Free, Premium, downloads and Spotify Connect all keep working.

Because Kustomify never reads Spotify's interface, **Spotify's frequent UI updates can't break the layout.** It depends only on Spotify's data services and Spicetify's player API. If a big Spotify update changes a search/album/artist query, its ID in `00-config.js` is the one place to update.

## Project structure

```
Kustomify/
├── install.bat                 Double-click: install or update Kustomify
├── restore.bat                 Double-click: remove Kustomify, restore Spotify
├── README.md
├── scripts/
│   ├── install.ps1             Checks, builds, copies, applies
│   ├── restore.ps1             Restores original Spotify (or your previous theme)
│   └── build.ps1               Joins src/js/*.js into dist/Kustomify/theme.js
└── src/
    ├── theme/
    │   ├── color.ini           Colours for Spotify's original view
    │   └── user.css            All of Kustomify's styling
    └── js/                     Joined in file-name order into theme.js
        ├── 00-config.js        Version and tunable constants
        ├── 10-settings.js      Defaults + saving/loading settings
        ├── 20-utils.js         Element builder, icons, formatting
        ├── 30-api.js           Spotify data: library, search, pages, lyrics
        ├── 35-player.js        Playback (play, seek, volume, like ...)
        ├── 40-router.js        Page navigation with back/forward
        ├── 45-theme.js         Applies colours, background, font, roundness
        ├── 50-components.js    Cards, shelves, track lists, headers
        ├── 55-library.js       Library sidebar
        ├── 60-nowplaying.js    Now Playing card
        ├── 62-lyrics.js        Lyrics panel next to the card
        ├── 64-queue.js         Queue panel (slides in from the right)
        ├── 66-sound.js         Sound panel: equaliser, speed, loudness, sleep timer
        ├── 67-home.js          Home extras: greeting, clock, up next, more by, visualiser
        ├── 65-search.js        Centred search bar
        ├── 70-views.js         Pages: home, search, playlist, album, artist, liked
        ├── 75-shell.js         Window frame, title bar, Spotify-view switch
        ├── 78-colour-picker.js The colour wheel used in settings
        ├── 80-settings-panel.js  The customisation window
        ├── 85-shortcuts.js     Keyboard shortcuts (changeable)
        └── 90-main.js          Start-up
```

`dist/` is created by the build and is not committed.

## Installing on Windows

### What you need

- **Spotify from [spotify.com](https://www.spotify.com/download/windows/).** The Microsoft Store version won't work. The installer checks for it and tells you how to switch.
- Windows 10 or 11. Everything else is installed for you.

### Steps

1. **If you have the Microsoft Store version of Spotify**, uninstall it: *Settings → Apps → Installed apps → Spotify → ⋯ → Uninstall*.
2. **Install Spotify from spotify.com**, open it once, log in, then close it.
3. **Double-click `install.bat`.** It will:
   - check your Spotify version,
   - offer to install Spicetify if it isn't installed (type `Y`),
   - build Kustomify and apply it.

   Spotify restarts with Kustomify. If a question appears, type `Y` and press Enter.
4. If Windows shows *"Windows protected your PC"*, click **More info → Run anyway**. The scripts are plain text, so you can open them in Notepad to check what they do.

> Don't run the installer as administrator.

### Testing checklist

- [ ] Spotify opens straight into Kustomify: frosted title bar at the top, library on the left, search bar and Now Playing card in the middle.
- [ ] Nothing overlaps Windows' minimise / maximise / close buttons at the top right.
- [ ] Your playlists, albums and artists appear in the library. The filter chips work.
- [ ] **Ctrl+B** collapses the library to covers and expands it again. Restart Spotify: the state is kept.
- [ ] Type in the search bar. Songs, artists, albums and playlists appear, and double-clicking a song plays it.
- [ ] Open a playlist. Double-click a song: it plays, and the next songs come from that playlist.
- [ ] The Now Playing card updates. Play/pause, next, previous, shuffle, repeat, like, volume and seeking all work.
- [ ] Microphone button (or **Ctrl+Shift+L**): lyrics appear next to the card. The current line lights up word by word and follows the song. Clicking a line jumps there. Skipping a song loads its lyrics.
- [ ] Back / forward (or **Alt+←/→**) move between pages.
- [ ] Sliders icon: change the accent colour, try each background style, change roundness and font.
- [ ] **Ctrl+Shift+K** shows Spotify's original view. *Back to Kustomify* returns.
- [ ] You can drag the window by the title bar, and minimise / maximise / close still work.

### Restoring Spotify

Double-click **`restore.bat`** and choose:

- **1:** Spotify goes back to 100% original.
- **2:** switch back to the Spicetify theme you used before Kustomify (only shown if you had one).

### After Spotify updates itself

Kustomify disappears when Spotify updates. Run **`install.bat`** again.

## Developing

1. Edit files in `src/`.
2. Double-click `install.bat` to rebuild and reapply (it takes a few seconds).
3. For DevTools inside Spotify, run `spicetify enable-devtools` once, then press **Ctrl+Shift+I**.
   - `Kustomify.debug()` tests every data source (user, library, Liked Songs, search, a playlist, lyrics) and prints a table.
   - `Kustomify.settings.get()` shows your settings.

Common changes:

- **New setting:** add a default in `10-settings.js`, a control in `80-settings-panel.js`, and apply it in `45-theme.js` or `user.css`.
- **New page:** add a function to `PAGES` in `70-views.js`, then open it with `Router.go({ name: "..." })`.
- **Look and feel:** everything is in `src/theme/user.css`. The design tokens are at the top of section 2.

Keep `src/js` ASCII-only. Write special characters as escapes, for example `"\u00B7"` for a middle dot.

## Troubleshooting

| Problem | Fix |
|---|---|
| Spotify looks normal (no Kustomify) | Close Spotify fully (tray icon → Quit) and run `install.bat` again. Also try **Ctrl+Shift+K**: you may be in Spotify's view. |
| Search or library is empty, or a page says "Something went wrong" | Click *Try again*. If it keeps failing, run `Kustomify.debug()` in DevTools and share the result. |
| Window buttons are covered or misplaced | Change `windowControlsWidth` in `src/js/00-config.js`, then run `install.bat`. |
| No lyrics | Not every song has lyrics on Spotify. Check whether Spotify's own lyrics view shows them (**Ctrl+Shift+K**). |
| Spotify shows a blank screen | Run `restore.bat` (option 1), then `install.bat`. |
| A setting got into a strange state | Settings → *Reset to defaults*. |

## Roadmap

- [x] Own interface: library, centred search, Now Playing card, pages
- [x] Colours, gradients (animated), background pictures, roundness, fonts
- [x] Frosted title bar, synced lyrics
- [ ] Queue view and "Add to playlist"
- [ ] Right-click menus (add to queue, go to artist ...)
- [ ] Podcasts and audiobooks pages
- [ ] Spotify Connect device picker
- [ ] Light theme and colour presets
- [ ] Import / export settings

---

Kustomify is an independent project. It is not affiliated with or endorsed by Spotify. It is built on [Spicetify](https://spicetify.app).
