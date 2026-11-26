# Building the handbook

The source is `docs/handbook/HANDBOOK.md` (English). From it come two versions:

- `docs/handbook/handbook.html`: one file, no network, for reading and clicking (contents, search, copy buttons, checklists).
- `docs/handbook/handbook.pdf`: the complete reference with cover, contents with page numbers and bookmarks.

The pictures are in `docs/handbook/img/`, taken from the running app.

## What you need

- Node 20 or newer and `npm install` in the repository (the scripts use `puppeteer-core` and `browser.mjs` of this repository)
- Google Chrome or Microsoft Edge
- ffmpeg on the path (for the pictures)
- Python 3 with PyMuPDF for the page numbers of the PDF: `pip install pymupdf`

## After a release

Run everything from the root of the repository.

1. Start the sandbox in a second window. It is a copy of 3DBE on port 5821 with its own empty folders for drafts, assets and keys, paid sending locked and every provider call switched off. Your own work and keys are never touched.

   ```
   node docs/handbook/build/sandbox.mjs
   ```

2. Take the pictures (about two minutes). The script makes three neutral demo assets in the sandbox and a demo scene from the template "Hero arc", takes 16 pictures and removes the demo scene again.

   ```
   node docs/handbook/build/shoot.mjs
   ```

   Only some pictures: `node docs/handbook/build/shoot.mjs editor cast check`. Names: welcome, start, scenes, assets, asset-open, templates, editor, take (file timeline.jpg), export, theme, lucia, cast, settings, check, revise, docs.

3. Stop the sandbox (Ctrl+C in its window).

4. Update `HANDBOOK.md`: the version and date in the front matter, and every text that the release changed. Check each statement against the app or the code.

5. Build both versions and check the PDF:

   ```
   node docs/handbook/build/build.mjs
   ```

   ```
   py -3.13 docs/handbook/build/pdf_check.py 1 2 5
   ```

   `pdf_check.py` prints the page count, checks that the contents list every chapter and that every bookmark lands on its heading, and renders the named pages to `%TEMP%\3dbe-handbook-build\` to look at.

6. Open `handbook.html` in a browser and click through: contents, search, a copy button, a checklist, a picture.

## Files

| File | What it does |
|---|---|
| `sandbox.mjs` | starts 3DBE on ports 5821 and 5822 with its own drafts, assets and key folder under `%TEMP%\3dbe-handbook` |
| `shoot.mjs` | demo assets and demo scene, the pictures, a privacy guard, cleanup |
| `build.mjs` | Markdown to `handbook.html` and `handbook.pdf` (two prints: the first finds the page numbers) |
| `pdf_toc.py` | finds the page of every heading, checks them after the second print, writes the bookmarks |
| `pdf_check.py` | checks the finished PDF and renders pages |
| `handbook.css`, `handbook.js` | look and behaviour of the HTML (the Nebula colours of the app) |
| `print.css` | look of the PDF |

## Rules for the Markdown

`build.mjs` reads a small fixed subset and stops with a message on anything else:

- `#` starts a chapter (a new page in the PDF), `##` a section; both go into the contents. `###` is a smaller heading.
- Tables need a separator line and the same number of cells in every row. A `|` inside a cell breaks the table.
- `- [ ]` lines become a step checklist (ticks are saved in the reader's browser), `- ` a plain list, `1. ` a numbered list.
- `> **Note:** …` becomes a box.
- A picture stands alone on its line: `![Caption](img/name.jpg)`. The caption is shown under it.
- Links are `[text](#anchor)` to a heading or `[text](https://…)`. The anchor of a heading is its text in lower case with dashes. A link to an anchor that does not exist stops the build.

## Privacy of the pictures

The repository is public. Your own names belong in `private.local.txt` next to the scripts; git ignores it. One pattern per line (regular expressions, case ignored):

```
scene: name of a scene of your own
stop: your name
```

`shoot.mjs` hides every scene tile and list entry that matches a `scene:` line, and masks key fragments. Before every picture it reads the text visible in the window: a match of a `scene:` or `stop:` line, an API key, an unmasked key fragment or a Windows path stops the script instead of saving the picture.
