# brand/

The Tein logo used by this app.

**Not licensed for other use. Must stay in this project unmodified.**

Tein, the Tein logo and the wordmark are trademarks of Endpoint Studios Inc. The code licence of this repository (see `LICENSE`) does not cover them and gives no right to use them for anything else. If you use, fork or modify this project you must keep the Tein logo and the "Built by Tein" notice visible and unmodified in the app. See `TRADEMARKS.md`.

| File | What |
|---|---|
| `tein-logo-dark.svg` | mark + wordmark for dark backgrounds (ink #f4f4f6, Signal block #1F18C0) |
| `tein-logo-light.svg` | mark + wordmark for light backgrounds (ink #16161a) |
| `tein-mark.svg` | the block mark alone |
| `tein-logo-dark@2x.png`, `tein-logo-light@2x.png` | 512 px wide exports |
| `tein-logo.js` | the same logo as inline SVG for the app (`teinMark`, `teinWord`, `teinLogo`) |

## 3DBE logo (D144, 23.11.2026)

Two orbs merged like the Mastercard mark: Vio's portrait (`vio-logo.png`) on the left, the 3DBE orb on the right, the overlap is the third colour, orange, with a keyframe star. The 3DBE orb is drawn in the style of Vio's "Steel & Stardust" mission patch: navy field, cream thread ring, steel rim, orange four-point stars; the camera rides on the orbit (the camera path). The tab icon is Vio's portrait alone. Ko-fi gets the 3DBE orb without Vio (money page, ATLAS decision 07.10.2026). Vio's portrait is hers; the drawn orb is licensed with the code, unlike the Tein files above.

| File | What |
|---|---|
| `3dbe-orbs.svg` | the logo: Vio + 3DBE (portrait embedded as PNG) |
| `3dbe-orb.svg` | the 3DBE orb alone, no Vio |
| `3dbe-orbs-96.png` | the logo for the app header and the page bar (162 x 96, shown at 24 and 28 px high) |
| `favicon-16.png`, `favicon-32.png`, `../favicon.ico` | tab icon: Vio's portrait, round |
| `logo/3dbe-orb-512.png`, `logo/3dbe-orbs-864x512.png` | transparent exports |
| `logo/kofi-profile-400.png` | Ko-fi profile picture (3DBE orb) |
| `logo/kofi-cover-1500x500-neutral.png` | Ko-fi cover banner (3DBE orb + wordmark), content centred |
| `logo/github-social-1280x640.png` | GitHub social preview (with Vio) |
| `logo/3dbe-logo-dark-1200x360.png` | logo + wordmark for dark backgrounds, transparent |
| `sirio-512.jpg` | Sirio's YouTube picture for his card (D144) |
| `chris-bedford-224.jpg` | Chris Bedford's Instagram picture for About (D144) |

All of it: `node tools\logo-orb.mjs` (Segoe UI and Cascadia Mono in the wordmark, so render on Windows). Vio's portrait is 96 px, so the large exports show her orb soft; a sharper source would go into `vio-logo.png`.

## Tein

The wordmark is vector outlines, not text: it cannot be selected, copied or restyled with a font. Do not recolour, rearrange, round or stretch the blocks; the blue Signal block stays #1F18C0.
