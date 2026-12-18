# Changelog

This is a local fork of the Seedance 3D Blockout Editor by Sirio Berati (Apache-2.0). The upstream version it starts
from is v0.1.5, imported unchanged as the first commit. Everything below is a change of this fork.

Versions follow Semantic Versioning from 0.2.0 on: a new feature raises the minor number, a fix only the patch number.
The tags v0.1.5-fork.1 to v0.1.5-fork.9 before it stay as they are.

## Unreleased

## 0.18.1 - 2026-12-18

Topview offers HappyWan too (D160).

### Added
- Topview: HappyWan and HappyWan Prime next to Seedance 2.5, by their display names on Topview's Omni Reference API.
  The blockout is the one reference video; tags stay `<<<Video1>>>`; up to 45 s; no finalize.

### Changed
- Topview's price is read live from its own credit estimate for every Topview model (Seedance 2.5 used a saved rate);
  a HappyWan run without a live price is not sent.

## 0.18.0 - 2026-12-18

Every video service in one edition, a model choice per service with HappyWan next to Seedance 2.5, and a new About page.

### Added
- Model choice per service (D158): a model field next to the provider on the draft page. Tein, Higgsfield and Magnific
  offer HappyWan (Standard and Prime) next to Seedance 2.5, which stays the default. HappyWan takes the blockout as
  video reference, runs 4 to 45 s, names references in words ("video 1", "image 1"), bills the output seconds plus
  every second of reference video, and has no finalize: its 480p run is the result. Models without a real blockout run
  are marked "untested". The model is part of what an approval and a price cover: a model changed afterwards is refused
  before anything is uploaded or paid.
- Prompt style H for HappyWan (D159): plain sentences, the blockout for camera and room only, a closing line of what
  spoils the take.
- About page (D156): "Hire me" with a prepared mail, the kinds of client work, a work sample, support through Ko-fi and
  the partner links, and where to follow.

### Changed
- One edition (D157): the public repository and the Windows ZIP carry every service (Tein, Higgsfield, Topview,
  Magnific, OpenArt by export package, ComfyUI locally) in `plugins/dev/`. There is one ZIP, `3dbe-windows.zip`.
- All partner links live in `links.js`, each marked "Affiliate link" (D156).
- The public copy is checked for private names and keys and by a secret scan (gitleaks) before it is written (D157).
- README, handbook and wiki name every service and the walkthrough video; more platforms can be added on request (D159).

## 0.17.2 - 2026-12-06

"Fix notes" works on Windows again (D155).

### Fixed
- "Fix notes", "Fix sheet" and "Review sheet" ended on Windows with "I have no way to run commands": their rights named
  the Bash tool, but an isolated Claude Code run on Windows has no Bash (it needs Git Bash, which the helper removes),
  only PowerShell. The helper runs now take the platform's shell, like "Build with Claude" (D130), each still limited
  to its own commands under `tools/`. A shell without a command pattern, or with one that allows every command, never
  starts. Proven with a real isolated run: the allowed command ran; a second command after `;`, a pipe into a file,
  `node -e`, a path that climbs out of `tools/` and a variable in front were refused.
- The progress bar of these runs moves on Windows too (it only knew the Bash tool).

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
