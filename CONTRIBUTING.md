# Contributing to Kustomify

Thanks for wanting to help! Ideas, bug reports and pull requests are all welcome.

## Reporting a bug

[Open an issue](https://github.com/rowedsaint/Kustomify/issues) and include:

1. What you did, what you expected, and what happened instead.
2. Your Windows version and Spotify version (Spotify: *⋯ → Help → About Spotify*).
3. If something doesn't load: the table from `Kustomify.debug()`
   (see *Development* in the README for how to open DevTools).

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
4. Go through the *Testing checklist* in the README.
5. Open the pull request with a short description and, for visual changes, a screenshot.

By contributing, you agree that your contribution is shared under the project's
[MIT License](LICENSE).

## Forks

You're free to fork and change Kustomify. If you share a changed version, please
give it its own name; see [NOTICE.md](NOTICE.md).
