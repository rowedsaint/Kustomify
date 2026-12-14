# Contributing to Kustomify

Thanks for wanting to help! Ideas, bug reports and pull requests are all welcome.

## Reporting a bug

[Open an issue](https://github.com/rowedsaint/Kustomify/issues) and include:

1. What you did, what you expected, and what happened instead.
2. Your Windows version and Spotify version (Spotify: *⋯ → Help → About Spotify*).
3. If something doesn't load: the table from `Kustomify.debug()`
   (see *Building and testing* below for how to open DevTools).

## Suggesting a feature

Open an issue that describes what you'd like and why. A sketch or screenshot helps.

## Pull requests

1. Fork the repo and make a branch for your change.
2. Edit files in `src/`, then double-click `install.bat` to build and try it.
3. Keep to the house style:
   - British spelling in everything people read ("colour", "customise").
   - Short, clear comments that explain *why*.
   - JavaScript in `src/js` stays ASCII-only: write special characters as
     escapes, such as `"·"` for a middle dot.
   - Every new feature can be switched off or tuned in Settings.
   - `restore.bat` must always put Spotify back the way it was.
4. Go through the *Testing checklist* below.
5. Open the pull request with a short description and, for visual changes, a screenshot.

By contributing, you agree that your contribution is shared under the project's
[MIT License](LICENSE).

## Building and testing

1. Edit files in `src/`.
2. Double-click `install.bat` to rebuild and reapply (it takes a few seconds).
3. For DevTools inside Spotify, run `spicetify enable-devtools` once, then press <kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>I</kbd>:
   - `Kustomify.debug()` tests every data source (user, library, Liked Songs, search, a playlist, lyrics, equaliser and speed) and prints a table
   - `Kustomify.settings.get()` shows your settings

Keep `src/js` ASCII-only: write special characters as escapes, like `"·"` for a middle dot.

### Common changes

- **New setting**: a default in `10-settings.js`, a control in `80-settings-panel.js`, then apply it in `45-theme.js` or `user.css`
- **New page**: a function in `PAGES` in `70-views.js`, opened with `Router.go({ name: "..." })`
- **Look and feel**: everything is in `src/theme/user.css`; the design tokens are at the top of section 2

### Project layout

```
install.bat                 double-click: install or update Kustomify
restore.bat                 double-click: remove Kustomify, restore Spotify
LICENSE                     MIT licence
NOTICE.md                   the official version; not affiliated with Spotify
THIRD-PARTY-NOTICES.md      Spicetify and its licence
CHANGELOG.md                what changed in each version
CONTRIBUTING.md             how to help
SECURITY.md                 how to report a security problem
scripts/
├── install.ps1             checks, builds, copies, applies
├── restore.ps1             restores original Spotify (or your previous theme)
├── build.ps1               joins src/js/*.js into dist/Kustomify/theme.js
├── keeper.ps1              turns "put Kustomify back after Spotify updates" on or off
└── reapply.ps1             run by that task: puts Kustomify back after an update
installer/
├── kustomify.iss           Kustomify-Setup.exe (Inno Setup)
└── art/                    the app icon (.ico and a 512 px PNG) and the setup pictures
.github/workflows/
└── release.yml             builds the setup and zip for every release
src/
├── theme/
│   ├── color.ini           colours for Spotify's original view
│   └── user.css            all of Kustomify's styling
└── js/                     joined in file-name order into theme.js
    ├── 00-config.js        version and tunable constants
    ├── 10-settings.js      defaults, saving and loading settings
    ├── 20-utils.js         element builder, icons, formatting
    ├── 30-api.js           Spotify data: library, search, pages, lyrics
    ├── 35-player.js        playback: play, seek, volume, like, queue
    ├── 36-devices.js       Spotify Connect: play on other devices
    ├── 40-router.js        page navigation with back and forward
    ├── 45-theme.js         applies colours, background, styles, fonts
    ├── 50-components.js    cards, shelves, track lists, headers
    ├── 52-dialog.js        small pop-up questions (confirm, name, picture)
    ├── 53-context-menu.js  right-click menus
    ├── 55-library.js       library sidebar
    ├── 60-nowplaying.js    the player
    ├── 61-history.js       listening history and stats (kept on your PC)
    ├── 62-lyric-card.js    lyric lines as pictures to share
    ├── 62-lyrics.js        lyrics beside the player (translations, sing from memory)
    ├── 63-popup.js         song pop-up when the song changes
    ├── 64-queue.js         queue panel
    ├── 65-search.js        search bar and recent searches
    ├── 66-sound.js         sound panel: equaliser, speed, loudness, sleep timer
    ├── 67-home.js          home extras: greeting, clock, up next, stats, recently played, visualiser
    ├── 70-views.js         pages: search, playlist, album, artist, liked, stats, podcasts and audiobooks
    ├── 71-insights.js      heatmap, calendar, streaks, monthly recap, smart mixes
    ├── 71-tags.js          your tags and notes on songs
    ├── 72-fullscreen.js    full screen mode
    ├── 73-miniplayer.js    floating mini player
    ├── 74-playlist-tools.js  playlist tools and wallpapers
    ├── 75-shell.js         window frame, title bar, player position
    ├── 76-ambient.js       ambient light around the window
    ├── 77-space.js         "Your space": stats, looks and more in one place
    ├── 78-colour-picker.js the colour wheel
    ├── 79-backup.js        backup and restore
    ├── 79-intro.js         the first-time tour and its confetti
    ├── 79-looks.js         saved looks
    ├── 80-settings-panel.js  the settings page
    ├── 85-shortcuts.js     keyboard shortcuts
    └── 90-main.js          start-up and Kustomify.debug()
docs/
├── kustomify-hero.jpg      the header image of the README
├── cards/                  the feature cards in this README
└── screens/                the screenshots in the gallery
```

`dist/` is made by the build and isn't committed.

### Testing checklist

- [ ] Spotify opens straight into Kustomify, and nothing covers Windows' window buttons
- [ ] Playlists, albums and artists show in the library; the filter chips and <kbd>Ctrl</kbd> <kbd>B</kbd> work, and stay after a restart
- [ ] Search shows songs, artists, albums, playlists, podcasts and audiobooks; double-clicking a song plays it
- [ ] A podcast and an audiobook open on their own page, and an episode plays from there
- [ ] Opening a playlist and playing a song continues with that playlist
- [ ] Play / pause, next, previous, shuffle, repeat, like, volume and seeking all work
- [ ] Lyrics follow the song word by word, and clicking a line jumps there
- [ ] The queue and sound panels open, and their changes take effect
- [ ] Right-clicking a song, or the song in the player, shows its menu; Add to playlist lists your playlists and Share copies the link
- [ ] Full screen (<kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>F</kbd>) and the mini player (<kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>M</kbd>) open and follow the song
- [ ] The song pop-up appears on other pages when the song changes
- [ ] Each player position and style looks right on the home screen and on other pages
- [ ] <kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>K</kbd> switches to Spotify's view and back
- [ ] The window can be dragged by the title bar, and minimise / maximise / close still work
- [ ] It looks right in a small window (about 800 x 600) and a big one
- [ ] The tour starts on a fresh install and can be started again from Settings → General
- [ ] The setup installs, adds the Start menu shortcuts, and uninstalling puts Spotify back
- [ ] With "put Kustomify back" on, the *Keep Kustomify after Spotify updates* task is in Task Scheduler under *Kustomify*; `restore.bat` removes it
- [ ] The ⋯ button on a song, an episode and a queue item opens the same menu as right-clicking; Settings → Right-click menus changes when it shows



If a big Spotify update changes one of Spotify's data queries, its ID in `src/js/00-config.js` is the one place to update.

The changes in each version are in [CHANGELOG.md](CHANGELOG.md).

### Making a release

1. Set the version in `src/js/00-config.js` and add it to `CHANGELOG.md`.
2. Commit, then tag and push: `git tag -a v0.6.0 -m "Kustomify 0.6.0"` and `git push origin v0.6.0`.
3. On GitHub, draft a release for that tag and publish it.
4. A few minutes later `Kustomify-Setup-<version>.exe` and `Kustomify-<version>.zip` appear on the release page by themselves (`.github/workflows/release.yml`). If they don't, check the *Actions* tab.

To build the setup yourself, install [Inno Setup](https://jrsoftware.org/isinfo.php) and run `ISCC.exe /DAppVersion=0.6.0 installer\kustomify.iss`; it lands in `dist\installer`.

## Forks

You're free to fork and change Kustomify. If you share a changed version, please
give it its own name; see [NOTICE.md](NOTICE.md).
