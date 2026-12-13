# Third-party notices

Kustomify's own code is under the [MIT License](LICENSE). It works together with
the software below, which has its own licence and its own authors.

## Spicetify

- **What it is:** a command-line tool that lets themes load into the Spotify desktop app.
- **How Kustomify uses it:** the installer (`scripts/install.ps1`) asks before
  installing Spicetify, then downloads it with Spicetify's own official install
  command from its official source. Kustomify then uses Spicetify's command line to
  apply the theme, and `restore.bat` uses it to put Spotify back.
- **Not included here:** no Spicetify code or files are in this repository or are
  shipped with Kustomify, and Kustomify doesn't change Spicetify in any way.
- **Licence:** GNU Lesser General Public License v2.1 (LGPL-2.1)
- **Source and licence text:** https://github.com/spicetify/cli
  (licence: https://github.com/spicetify/cli/blob/main/LICENSE)
- **Website:** https://spicetify.app

Thank you to the Spicetify authors and contributors.

## Optional online services

- **Google Translate:** only when you switch on *Translate* in Settings > Lyrics,
  and Spotify has no translation of its own. Only the lyric text is sent.

Everything else Kustomify shows comes from the Spotify app you're already logged in to.
