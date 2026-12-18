# 3DBE dev

Plugin of the 3DBE core: Higgsfield, Topview, ComfyUI, Magnific and OpenArt. Since ADR 0022 (18.12.2026) the public
repository and the Windows ZIP carry it in `plugins/dev/`; its source is the private repository `schneegecko/3dbe-dev`.

## Setup (development)

Clone this repo into the core checkout, next to `bridge.mjs`:

```
git clone https://github.com/schneegecko/3dbe-dev.git C:\dev\3dbe\plugins\dev
```

The core ignores `plugins/`, so the two repos never mix. Start 3DBE as usual: the helper finds `plugins/dev/plugin.json`
and loads the plugin. A checkout somewhere else works too: name its folder in `S3DBE_PLUGIN_DIRS`.

`plugin.json` names the core versions this plugin fits (`coreRange`). If it does not fit, the core starts without it and
says why in the helper log.

## Rules

- Commit and push only on Christian's word; release tags and ZIPs only by DEV on Christian's word.
- No keys in files: keys live in the user's key store (DPAPI or keychain), never in this repo.
- The tests of these providers live here in `test/` (D152), their stand-ins in `test/fixtures/`. They import the core
  through `../../../` and its helpers from `../../../test/helpers.mjs`, so they run with this repo in `plugins/dev/` of a
  core checkout. Full run from the core's folder:

  ```
  node --test --test-concurrency=4 --test-timeout=240000 "test/*.test.mjs" "plugins/dev/test/*.test.mjs"
  ```

## Docs with the five providers (D152)

The core's docs describe Tein and point here for the other providers. The full texts are here: `docs/handbook/HANDBOOK.md`,
`docs/wiki/50-send-and-prices.md`, `docs/wiki/60-reference-videos.md`, `docs/de/SCHNELLSTART_de.md`, and the two theme
pictures of a local draft in `docs/media/themes/`. A change to a provider's behaviour updates them here.

Affiliate links of these providers (since D156 in the core's `links.js`, one list with Tein's):

| Platform | Affiliate link |
|---|---|
| Higgsfield | <https://higgsfield.ai/?fpr=christian-d53bf8> |
| Topview | <https://www.topview.ai/refer/d69318d69097> |
| Magnific | <https://referral.magnific.com/mzZHm8G> |

ComfyUI (the local way) has no affiliate programme. Two channels the local setup builds on: the optimised ComfyUI build by
[Dr. Furkan Gözükara (SECourses)](https://www.youtube.com/@SECourses) and the Ultra workflows by [Aitrepreneur](https://www.youtube.com/@Aitrepreneur).

## The guide of the ZIP

`docs/QUICKSTART.md` is the full quick start with the five providers. `py -3.13 tools\build-schnellstart.py dev` (in the
core) builds `pack-extra/3DBE Guide.html` and `.pdf` here, and `pack-windows.mjs` puts them into `3dbe-windows.zip` instead of
the core guide (D151, one ZIP since D157).
