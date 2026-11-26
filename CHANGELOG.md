# Changelog

This is a local fork of the Seedance 3D Blockout Editor by Sirio Berati (Apache-2.0). The upstream version it starts
from is v0.1.5, imported unchanged as the first commit. Everything below is a change of this fork.

Versions follow Semantic Versioning from 0.2.0 on: a new feature raises the minor number, a fix only the patch number.
The tags v0.1.5-fork.1 to v0.1.5-fork.9 before it stay as they are.

## 0.17.1 - 2026-11-26

The public repository's landing page and four fixes from the ZIP test of 0.17.0 (D154).

### Changed
- The public repository gets a landing page (D154, research `docs/dev/2026-11-26_recherche_public-repo.md`): a new
  README with the walkthrough on YouTube, a download button, how it works, a feature table with one tutorial per
  feature, quick start in three steps, requirements, help, credits and support. Tutorials start as outlines in
  `docs/tutorials/` (11 pages); the troubleshooting page `docs/wiki/80-troubleshooting.md` grows to seven sections.
- `pack-windows` names the ZIPs without a version (`dist/<tag>/3dbe-windows.zip`, `3dbe-dev-windows.zip`) and writes
  `SHA256SUMS.txt`, so the link `releases/latest/download/3dbe-windows.zip` stays valid (D154).
- `Start 3DBE.cmd` takes the port from `PORT` and `BRIDGE_PORT`. A busy port opens the running 3DBE only when it is the
  same version; otherwise the start file says which version runs there and stops (D154, found in the ZIP test of 0.17.0).
- NOTICE describes the fork as it is (Tein and the export package) and carries a copyright line for the modifications.

### Fixed
- The guide next to the start file carried two private folder names in a CSS comment; the guide is built without CSS
  comments now, and the tripwires of `make-public` and `pack-windows` know both folders. `pack-windows` scans `.py` too
  and leaves `tools/build-schnellstart.py` out of the packages (D154).

## 0.17.0 - 2026-11-25

Two editions from one core (ADR 0021): this core runs complete with Tein and the export package; the five private
providers plug in as "3DBE dev".

### Added
- Prompt style in the Directions step (section "Look & sound") (D149, spec `docs/specs/spec-prompt-style.md`): S (Sirio,
  3DBE's own six blocks, the default), D (Dan Kieft), J (Joey, Shotcaller), C (Christian, staged). Each style is one file
  in `prompt-styles/` with a one-line info text that names its block order; `GET /api/prompt-styles` lists them, the write
  call and the request carry the choice, the draft keeps it in `prompt-style.txt` and the prompt shows "style X". Every
  style writes a line "FIRST FRAME: ..." and starts each timed block with "a to b s:", so tags, length caps and the take
  window work the same for all of them.
- `docs/de/MITENTWICKLER_de.md`: the start for a second developer (two repos, start, own keys, tests, rules) (D150).

### Changed
- The core loads the five private providers as the plugin "3DBE dev" from `plugins/dev/` (D148, ADR 0021).
- The tests of the five providers moved to the plugin's repo (`plugins/dev/test/`); `test/` of the core names none of them
  and runs green without the plugin. The public edition leaves out the decision records, the specs, the notes for
  co-developers and the record of a paid run, and its CHANGELOG starts with the first public version. The handbook,
  the wiki pages on prices and reference videos, the German quick start and the README name Tein only; the full texts
  are in the plugin's repo. The handbook pictures show the core edition (D152).
- Revise with Lucia keeps the block heads of every style (`[GOAL]`, `[STAGE n`, `FIRST FRAME:` ...) and reports a marking
  of a placeholder in her answer (rule 6b), like the writer (D149).
- `start-windows.cmd` and `start-windows-test.cmd` start in their own folder, not in `C:\dev\3dbe` (D150).
- Two editions, one filter (D151, spec-editions AK5 and AK6): `tools/public-edition.mjs` holds what the public edition
  leaves out, rewrites and must never contain. `make-public.mjs` and the core ZIP stop with exit 1 on a private name or on
  one of the five providers of "3DBE dev" outside `tools/public-allow.txt` (`<file> | <exact text> | <reason>`), file
  names included. `pack-windows.mjs` builds `3dbe-<tag>-windows.zip` (core, filtered like the public mirror) and
  `3dbe-dev-<tag>-windows.zip` (core and plugin), both from tags only, the guide next to the start file too; `--list`
  writes only the file lists.
- `docs/guides/QUICKSTART.md` and the guide in the core ZIP name Tein only; the full guide is built from the plugin repo
  (`py -3.13 tools\build-schnellstart.py dev` -> `plugins/dev/pack-extra/`) (D151).

### Fixed
- `seedance/prompt.txt`, the example the writer reads, no longer lists the colours of the placeholder figures (D149, AK12).
- Codex review of the plugin loader and the send path (D153, AK10, `docs/reviews/2026-11-25-codex-ak10-plugin-loader.md`):
  - The page server serves under `/plugins/` only the browser files of plugins the helper loaded (`pluginFiles` in
    `/api/info`); with `S3DBE_NO_PLUGINS=1`, a plugin left out or a file no `addUi()` named it answers 404. A backslash in
    an address is a slash now: `/%5C.git%5CHEAD` served `.git/HEAD` before.
  - `addProvider` refuses an adapter without what the core calls later (`submit` and `poll` for sending, `limits.secs`,
    the three tags, `draft.resolution`, `finalizeTo`, `finalize()` when it offers one) and a local provider without its
    plugin's local mode. The provider list reads each sign-in state on its own with a 10-s deadline: one that fails no
    longer takes Tein and the export package down with it.
  - A draft approved for a provider no plugin registered says "needs 3DBE dev" on finalize, on its library card and on the
    draft page (approve and send step) instead of showing up as a Tein draft.

Earlier versions are in the history of the private repository.
