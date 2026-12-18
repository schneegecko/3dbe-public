---
title: 3DBE Handbook
subtitle: 3D Blockout Editor · vio edition
version: 0.12.0
date: 23 November 2026
---

# About this handbook

3DBE is a 3D blockout editor. You direct an exact camera move in a rough 3D scene. The editor turns it into a grey reference video, the **blockout**. A video model such as Seedance 2.5 gets the blockout as its camera reference and follows the move instead of guessing it.

This handbook covers version **0.12.0** of the vio edition. It was checked against the running app and its code on 23 November 2026. Every picture comes from that version.

| You want to | Read |
|---|---|
| start 3DBE for the first time | [Install and start](#install-and-start) |
| make your first blockout video | [The editor](#the-editor) and [Export](#export) |
| send a take to a video model | [Check it and send](#check-it-and-send) and [Providers](#providers) |
| fix a problem | [Troubleshooting](#troubleshooting) |

> **Note:** Nothing in 3DBE costs money until you switch **Paid sending** on yourself, read the price and confirm it. Editing, exporting and the export package are free.

## How 3DBE works in one picture

1. You place a camera in a 3D scene of simple shapes. People are smooth capsules ("pills"), cars and props are grey blocks.
2. You set camera keys on a timeline of up to 30 seconds and choose the part you want to send, the **take window**.
3. 3DBE renders that part as a grey video: the blockout.
4. 3DBE sends the blockout, a written prompt and your reference pictures to a video model with your own account. The model keeps the camera, the framing and the timing, and replaces the shapes with real people, places and things.

The blockout stays rough on purpose. A video model copies what it sees. A capsule has no walk or face the model could copy, and a grey wall has no texture. What the world looks like comes from the prompt and from your reference pictures.

# Install and start

3DBE runs on your own computer. Two small local servers run while you use it: the pages on port 5811 and the **helper** on port 5812. The helper keeps your keys, renders the blockout, talks to the providers and reads the files of this copy. Both listen on `127.0.0.1` only, so no other computer can reach them.

## Option A: the portable Windows package

The portable package is a ZIP named `3dbe-v0.12.0-windows.zip`. It holds the app, the Node program that runs it, ffmpeg and ffprobe, and one start file. You do not install anything else.

- [ ] Before you unpack: right-click the ZIP, choose **Properties**, tick **Unblock**, press **OK**. Otherwise Windows blocks the start file.
- [ ] Unpack the ZIP to a fixed place, for example `C:\3DBE`. Never start 3DBE from inside the ZIP.
- [ ] Double-click **Start 3DBE.cmd**. A black window opens and stays open. The editor opens in your browser after two seconds.
- [ ] If Windows says "Windows protected your PC": choose **More info**, then **Run anyway**.

Already unpacked without unblocking? Open PowerShell in the unpacked folder and run:

```powershell
Get-ChildItem -Recurse | Unblock-File
```

> **Note:** The black window is the server of the editor. Leave it open while you work. Closing it stops 3DBE.

## Option B: from the repository

You need **Node 20 or newer**, **Google Chrome, Chromium or Microsoft Edge** (3DBE renders the blockout in it) and **ffmpeg** with ffprobe on your path.

```bash
npm install
```

```bash
npm start
```

Then open:

```text
http://localhost:5811
```

`npm install` fetches the one dependency, `puppeteer-core`. It downloads no browser: 3DBE uses the Chrome or Edge that is already on your computer. If yours is somewhere unusual, set `CHROME_PATH` to the program file.

## Other ports

When 5811 or 5812 are taken, start with other ports. In PowerShell, in the folder of 3DBE:

```powershell
$env:PORT = "5900"
```

```powershell
$env:BRIDGE_PORT = "5902"
```

```powershell
npm start
```

The page is then at `http://localhost:5900`. The variables hold only in this PowerShell window.

## The first start

On the first start the welcome window asks for a Tein key. You can paste one, or press **Skip for now**: you can edit, export and use every other provider without it. You find the same field later under **Settings**.

![The welcome window on the first start. "Skip for now" opens the editor without a key.](img/welcome.jpg)

## Stop 3DBE

Close the black window, or press `Ctrl+C` in it. The pages and the helper stop together. The switch **Paid sending** is off again at the next start; it is never saved.

## Where your work lives

| Folder | What it holds |
|---|---|
| `projects\` | your scenes: the set, the camera, the timeline |
| `drafts\` | your drafts: prompts, references, the blockout that went out and the result videos |
| `characters\` | your assets: characters, locations and props with their files |

In the portable package these folders are inside `app\`.

Your keys and sign-ins are **not** in these folders. They are kept encrypted in your user profile (on Windows under `%USERPROFILE%\.config\street-pov\`, on a Mac in the Keychain), never in the folder of 3DBE.

## Update to a new version

- [ ] Unpack the new version into a **new** folder.
- [ ] Copy `projects\`, `drafts\` and `characters\` from the old folder into the new one.
- [ ] Start the new version. Your keys and sign-ins are still there, because they live in your user profile.

The foot of every page shows the version of the copy that runs. Click it to see what changed.

# The start screen

The start screen is the first page. On top there are two cards, below them four tabs.

![The start screen. Left: describe a video and let Claude build it. Right: open a scene. The foot shows the version.](img/start.jpg)

| Part | What it is for |
|---|---|
| **Write your video** (10, 15, 20 or 30 s) | describe a video in words; **Build my video** lets Claude build the scene, see [Build with Claude](#build-with-claude) |
| **Edit your three.js video** | open the scene you used last, **New project** (an empty project on the Street POV set) or **Open a file…** (a project file or a ZIP) |
| **Settings** (top right) | your provider connections and editor options, see [Providers](#providers) |
| the four tabs | **My scenes**, **Generations**, **Assets**, **Template Library** |
| the foot | the version of this copy on the left; **Docs**, **Changelog** and the Tein credit on the right |

## The four tabs

| Tab | What it shows |
|---|---|
| **My scenes** | every scene as a tile with picture, search, filters and sorting, see [Manage your scenes](#manage-your-scenes) |
| **Generations** | your newest generated videos; the full gallery is its own page |
| **Assets** | your characters, locations and props, see [Assets](#assets) |
| **Template Library** | ready camera moves, camera angles and speed ramps, camera paths, shot sheet presets, placeholder props and stories to start from |

![The Template Library. Every template is a 4-second shot that opens as a new copy of its example scene.](img/templates.jpg)

The Template Library holds 28 templates in three rows: **Camera moves** (12), **Camera angles** (10) and **Speed ramps** (6). **Use template** makes a new scene from the template's example scene, with the camera and the speed of the shot already set and the take window on that shot.

## The Docs page

**Docs** in the foot opens the built-in docs: a short wiki, the changelog with filters, the providers that are connected right now (read live from the helper) and the developer papers. One search field searches all of it.

![The Docs page: wiki, changelog, provider status and one search over all of it.](img/docs.jpg)

# Manage your scenes

A scene is one project: a 3D set, a camera move of up to 30 seconds and a timeline. The tab **My scenes** lists every scene.

![My scenes: tiles with star, colour dot and the menu "⋯", filters on top.](img/scenes.jpg)

## Make a scene

| Way | When |
|---|---|
| **Open Street POV** | try the camera at once; the scene ships with 3DBE |
| **New project** | an empty project on the Street POV set |
| **Use template** in the Template Library | a ready camera move as a new copy of its example scene |
| **Build my video** | you describe the video in words and Claude builds the set, the figures and the camera |
| **Open a file…** | a project file (`editor-project.json`) or a ZIP you exported before |

## Keep scenes in order

| You want to | Do this |
|---|---|
| keep a scene at the top | click the **star** on its tile; the filter **★ Favourites** shows only those |
| mark scenes by colour | click the **colour dot**, then one of five colours; the dots above the grid filter by colour |
| rename, copy, put into a collection, archive, delete | the menu **⋯** on the tile |
| find a scene | the search field, the filters, sorting by date, name or colour |

**Delete** is never final. The scene moves to `projects\_trash\`, and the page offers **Undo** right after. To delete for good, remove the folder in `projects\_trash\` yourself. The open scene and Street POV cannot be deleted.

In the editor, **Shift+S** opens the same overview as a window.

## The picture on a tile

A tile shows the picture `thumb.png` of the scene. A build writes it at its end. A scene whose build was stopped shows one of the stills the build made. A scene with neither shows its first letter.

# The editor

The editor is where you direct the camera. Open a scene from the start screen.

![The editor with the Hero arc template: scene list (left), 3D view (centre), the final shot and the plan (right), the inspector (far right) and the timeline (bottom).](img/editor.jpg)

| Part | What it does |
|---|---|
| top bar | back, undo and redo, the file menu, the main view (**3D**, **Plan**, **Camera**), the layout, Cast, Generations, Inspector, Shortcuts, Theme, **Export blockout**, **Generate**, Settings |
| scene panel (left, key **S**) | the open scene, your favourites and the newest scenes; **All** opens the overview |
| 3D view | the set, the camera, its view cone and its path; drag to move the camera |
| **Final shot** | exactly the picture that is rendered |
| **Plan** | the set from above with the camera path; drag a key to move the camera |
| inspector (right, key **I**) | Position (X, Height, Z), Aim (Pan, Tilt, Roll), Lens (Angle), Focus and depth of field |
| timeline (bottom) | shots and cuts, camera keys, camera pace, speed, tracking, notes |

The four layout buttons in the top bar choose how the three views share the window: **Editor**, **Focus**, **Player** and **Side by side**. Keys **1**, **2** and **3** make the 3D view, the plan or the camera view the main view.

## Set camera keys

- [ ] Put the playhead on a second of the timeline.
- [ ] Move the camera: drag it in the 3D view, or type values in the inspector.
- [ ] Press **K** (or the key button in the tool row). The key shows on the track **Camera**.
- [ ] Go to the next second and set the next key. Between two keys the editor works out the move.

With **Auto-key** on (key **A**), every change writes a key at the playhead. **Ctrl+Z** takes back every step.

Other camera tools in the tool row: **Animate** (off: dragging places the camera for the whole shot; on: dragging writes a key), **Smooth** (even out jerky keys, with a preview), **Simplify** (remove keys the move does not need, with a preview), **Look at the subject** (**L**), **Level** (no roll, no tilt) and **Reset camera** (**0**).

## Camera moves

**Camera moves** (key **M**) saves a move once and applies it to any shot. Eleven moves are built in: Push-in, Pull-back, Orbit, Low arc up, Crane up, Whip pan, Dolly zoom, Crash zoom, Aerial spiral, Aerial pull-back and Truck right. Each is 1.2 to 5 seconds long.

**Track a subject** (key **T**): press it, then click a subject in any view. The camera keeps that subject in frame from the playhead on.

## The timeline

![The timeline. The blue band on the ruler is the take window, here 21 to 30 s of a 38.6 s scene.](img/timeline.jpg)

| Track | What it holds |
|---|---|
| **Shots** | the cuts; **+ Cut** (key **C**) adds one at the playhead |
| **Camera** | your camera keys |
| **Camera pace** | how fast the camera travels along its path |
| **Speed** | slow motion, freezes and fast forward of the whole scene ("Slow 0.16x") |
| **Tracking** | where the camera follows a subject |
| **Notes** | three kinds: **Camera fixes**, **What happens**, **Camera description** |

**Speed / timing** adds slow motion, a freeze, a camera hold, a ramp or fast forward at the playhead. **Fit to 30 s** (at the foot of the timeline) keeps the take at 30 seconds when speed blocks would make it longer: the rest plays a little faster.

## Notes

Notes are words on seconds of the film. Drag across seconds in the track **Notes**, or press **N** for a note at the playhead.

| Kind | What it is for |
|---|---|
| **Camera fixes** | what to change in the camera ("closer", "lower", "stay on him"); Lucia or the camera review changes the keys for you |
| **What happens** | what must happen in the video; it goes into the prompt |
| **Camera description** | lens, angle, height and movement of each shot, made from the camera; it goes into the prompt |

## The take window

A scene is up to 30 seconds long. Most takes you send are shorter. The **take window**, the blue band on the ruler, decides which part is rendered, priced and sent.

| Gesture | Effect |
|---|---|
| drag an end of the band | shorten or lengthen the window, at least 1 second |
| drag the band in the middle | move the window; the length stays |
| double-click the band | the whole take again |
| key **X** | the window on the shot under the playhead |
| **Shift+I**, **Shift+O** | window in or out at the playhead |
| **Alt+X** | the whole take, no window |

Under "Shots" it says, for example, "Take 9:00 of 38:16": nine seconds of thirty-eight.

> **Note:** A prompt that is cut to a window names its times as beats ("7 to 10 s: …"). A sentence like "a take of 4 seconds" cannot be placed in a window; the price check names that sentence and stops.

## Lucia and the helpers

**Lucia** in the tool row opens her panel. It holds the helpers and a chat that changes the scene for you; every answer of hers is one undo step.

![Lucia's panel: helpers on the left, the chat on the right.](img/lucia.jpg)

| Helper | What it does |
|---|---|
| **Review my shots** | Claude looks at a picture of every shot and adds camera fixes for problems it finds |
| **Write what happens** | writes a "What happens" note for every shot that has none |
| **Preview the prompt** | shows everything that goes into the prompt and checks it for conflicts |
| **Check pacing** | finds shots that are too short or too long |
| **Take the tour** | the one-minute tour of the editor |
| **Export frames sheet** | one picture with a key frame of every shot |
| **Fix history** | every fix with its before and after stills; undo puts the camera back |

Lucia and the helpers run your own Claude Code with your own Claude plan. They never reach a video provider. Without Claude Code the editor works, but these helpers do not.

# Assets

An asset is something you make once and use in many scenes. The start screen keeps them in the tab **Assets**.

![The tab Assets with one character, one location and one prop. The chips on top filter by sort.](img/assets.jpg)

## The three sorts

| Sort | What it holds | In a scene it becomes |
|---|---|---|
| **Character** (a person or an animal) | pictures (sheet, face, outfit and more), one voice, videos | a person of the cast |
| **Location** | pictures of the empty place, the main view first | a place of the cast |
| **Prop** | pictures of the object alone | an object of the cast |

## Make an asset

- [ ] Start screen, tab **Assets**. Choose **Characters**, **Locations** or **Props**, or stay on **All**.
- [ ] Press **+**, type a name, choose the sort and press **Create**.
- [ ] Describe it in one or two lines. Characters also have a field for clothing. The fields grow while you type.
- [ ] Drop its files on the dashed field, or click it to choose files.

![An open character: name, look, clothing, the drop field and its picture with its role.](img/asset-open.jpg)

| File | Limits |
|---|---|
| Picture | JPG, PNG or WebP, up to 10 MB, 300 to 8192 px on each side |
| Voice (characters only) | MP3, WAV or M4A, up to 30 s |
| Video (characters only) | MP4 or MOV, H.264 or HEVC, 2 to 30 s, 24 to 60 frames per second |

Every picture has a role (for a character for example **Character sheet**) and one picture is the **main picture**. A video with sound can become the **voicesheet** of a character: 3DBE takes its voice and one still from it, on this computer, with ffmpeg. Other videos are **motion** references: the walk, a gesture, the way the character moves.

**Delete** (orange, top right) moves the asset to `characters\_trash\`. The page offers **Undo** right after. Scenes that use the asset keep their own copies.

# The cast

The cast of a scene says who the capsules and grey shapes of the blockout are. In the editor, **Cast** in the top bar opens it. It lists **People**, **Objects** and **Places**.

![The Cast window. Left: people, objects and places. Right: the fields of one figure and the asset library.](img/cast.jpg)

| Field | What it does |
|---|---|
| **Name** | how the prompt calls the figure |
| **Kind** | Person, Object or Place |
| **Pill** | the colour of the capsule in the editor; it never reaches a prompt |
| **Found in the blockout by** | where the capsule stands, where it faces or what it carries. Never a colour: the prompt says "the capsule … is Office man". |
| **Look** | face, hair, age, build |
| **Clothing** | colours and cut in plain words; required for people |
| **Pose** | written for pictures; edit it to use it as the starting pose |
| **Picture** | one reference picture: face, hair and clothing are taken from it, not the background or the light |
| **What the prompt says** | a preview of the lines this figure adds to the prompt, per provider |

A yellow line on top warns when something is missing, for example a person without clothing. **Save** writes the cast into the scene (`cast.json`); the prompt writer reads it for every provider.

## From library

- [ ] Choose a figure of the cast.
- [ ] Under **Asset library**, pick an asset of the same sort.
- [ ] Press **From library**, then **Save**.

What it does:

- It fills only empty fields. What you typed stays.
- The scene gets **copies** of the asset's files. Change or delete the asset later, and an existing scene still sends what it had.
- When the asset changed, the cast says "The library changed" and offers **Update from library**.

| The asset brings | A draft of the scene takes |
|---|---|
| the main picture and up to eight more | all of them, as reference pictures |
| one voice (characters) | the voice, as a sound reference |
| videos (characters) | none by itself; you add one per draft, see [Reference pictures and videos](#reference-pictures-and-videos) |

A location's pictures go along as references of the place: architecture, materials and light are taken from them, never the camera.

# Build with Claude

Instead of building a scene by hand, describe it and let Claude build it.

- [ ] On the start screen, pick a length and type your idea under **Write your video**. The style buttons (Handheld POV, Cinematic, Documentary, Action, Calm, Night) add a line.
- [ ] Press **Build my video**. 3DBE makes a project folder for it.
- [ ] Leave **Model** on "Your default" or choose Fable, Opus, Sonnet or Haiku. Opus builds most carefully, Haiku fastest.
- [ ] Press **Build with Claude**. The line below shows what Claude is doing and how many minutes it has taken.
- [ ] When the scene is ready, **Open in the editor** can be clicked.

| Good to know | |
|---|---|
| What the run may do | read and change files in this one project folder, check the scene, render stills. No other folder, no video provider. |
| How long | usually 10 to 20 minutes; a run is stopped after 45 minutes, and what it made is kept |
| What it costs | the quota of your Claude plan; nothing at a video provider |
| How many at once | one; a second build waits |

**Build with Claude** shows only when 3DBE found Claude Code on this computer at its start. Without it, press **Copy** next to "Copy this message" and paste the message into your own agent, opened in the folder of 3DBE. The message points the agent at `BUILD-PROMPT.md`.

# Check it and send

Sending turns your blockout into a real video at a provider. It is the only part of 3DBE that can cost money, and it has three locks.

## The steps of a draft

In the editor, press **Generate**. The draft page has five steps: **Directions → Prompt → Check → Send → Review**.

| Step | What happens |
|---|---|
| **1 Directions** | describe the video; add notes to scenes; characters, script lines, look and sound (all optional) |
| **2 Prompt** | your own Claude reads the directions and the camera and writes the prompt, usually in one to three minutes; or **Ask Claude in chat instead** |
| **3 Check** | the page **Check it and send**: provider, price, window, prompt, what goes out |
| **4 Send** | the helper renders the blockout, uploads, starts the job and waits |
| **5 Review** | the result next to the blockout |

The Directions step has four parts:

| Part | What it holds |
|---|---|
| **Scenes** | the moments of your blockout; click one to add a note for that moment |
| **Characters** | one picture per character, so the model matches the look (see [Reference pictures and videos](#reference-pictures-and-videos)) |
| **Script** | spoken lines, word for word, at a time; about 2.5 words per second |
| **Look & sound** | how the blockout is drawn (**Neutral**, **Sketch**, **Depth mask**), how figures are drawn (**Skeleton**, **Pill**, **Full figure**), whether the model gets the blockout video or a frames sheet, a style or place picture, a sound or ambience |

A take of more than 30 seconds cannot be sent: the page says so and offers **Fit the take to 30 s**.

## The page "Check it and send"

![Check it and send. Provider and price on top, the window below it, the switch "Paid sending" next to the send button at the bottom.](img/check.jpg)

| Part | What it shows |
|---|---|
| **Provider** | where the take goes; the line below it names the model, the draft quality and whether the draft can be finalized |
| price | the price of this take with its unit, and where it comes from: read live from the provider, or a saved rate ("Not a live price") |
| **Window** | which part of the take goes out; quick lengths 5, 8, 10, 12 and 15 s, or the whole take; **Preview the window** plays it |
| **Prompt** | the prompt with its word count; **Edit** and **Revise with Lucia** |
| **Sent with the take** | the blockout, reference pictures, sounds and reference videos |
| **Exactly what is sent** | the real request, read from your draft: where it goes, the model, the length, the files. Keys and sign-ins are never shown. |
| bottom row | **Export package**, the switch **Paid sending** and the send button with the price |

## The three locks

1. **Paid sending.** The switch next to the send button. While it is off, the send button stays grey and sends nothing. It is off at every start and jumps back to off after every send and every finalize. One push is exactly one paid send.
2. **The price.** The page reads the price for this draft, this provider and this window. The helper refuses a send whose price you have not seen.
3. **The confirmation.** After the send button, the page asks once more, with the price.

The helper checks all three itself, not only the page.

## The way of one send

- [ ] In the editor, set the take window and press **Generate**.
- [ ] Fill in the directions and let the prompt be written.
- [ ] On **Check it and send**, choose the provider and read the price.
- [ ] Look over **Exactly what is sent**.
- [ ] Switch **Paid sending** on.
- [ ] Press the send button and confirm the price.

## What stops a send, without a charge

- The prompt, a reference or the scene changed after the price was shown: look at the price again.
- A reference is too large, too long or in a format the provider does not take.
- The prompt names a reference that is not there, or does not name one that is.
- The prompt names a length or time outside the take window.
- Another copy of 3DBE uses the same drafts folder.
- Higgsfield names a higher price after the upload than the page showed.

Every send is one **attempt** with its own folder under the draft (`attempts\`): the files that went up, the request and a journal. A send that the provider accepted is never sent a second time.

## Draft first, then finalize

A draft is 480p. When you like it, **Finalize** renders the same take at 1080p or 4K, where the provider offers it (Tein and Higgsfield). Finalize asks twice and costs more than the draft. Topview, Magnific and ComfyUI cannot finalize from 3DBE.

## Generations

The page **Generations** (button in the top bar of the editor, or the tab on the start screen) lists every video you generated, by draft. From there you can **Finalize**, **Generate again**, **Open in the editor** and **Reveal file**.

# Reference pictures and videos

Next to the blockout, a send can carry pictures, sounds and videos. The blockout stays the only source of the camera, the place and the timing.

## Reference pictures

| Where they come from | What they do |
|---|---|
| the **Picture** of a cast figure, or the pictures of an asset brought in **From library** | the look of that figure, object or place |
| **Characters** in the Directions step | one picture per character; you can add one or generate one |
| **Style / place picture** in Look & sound | the look of the whole video |

**Generate** next to a character makes a reference picture with Seedream 5.5 on your **Tein** account (the page shows the price, about $0.02 per picture), with the blockout as the guide. It needs a Tein key.

In the prompt, pictures are named by tags such as `@Image1`. You write the prompt with the editor's tags; the helper spells them the way the chosen provider wants just before it sends.

## Reference videos

A video of a character can go out next to the blockout: how she walks, how she speaks. On **Check it and send**, "Sent with the take" lists the videos of the characters of this scene. A video goes with the take only after **Add**.

- The video gets a tag (`@Video2`, `@Video3` …) and one line in the prompt. `@Video1` is always your blockout.
- Next to it stands what the video adds to the price.
- **Remove** takes the video and its line out again.
- Where a reason stands instead of **Add**, the video does not fit this provider or this take.

A motion video becomes a **motion reference**, a voicesheet a **speaking reference**. For a figure called Farmer the line of a motion reference reads: "@Video2 is a motion reference of Farmer: take only the way Farmer moves from it. Camera, place, framing and timing come only from @Video1; ignore its background and lighting."

| Limit | Value |
|---|---|
| format | MP4 or MOV |
| length | 2 to 30 s each; measured from the file with ffprobe |
| number | up to nine next to the blockout |
| Tein | the blockout and all reference videos together under 30 s |

| Provider | Takes reference videos |
|---|---|
| Tein | yes; every second of a reference video is billed |
| Higgsfield | yes; the price is asked again after the upload |
| Magnific | yes; every second of a reference video is billed |
| Topview, ComfyUI, frames mode | no; the page says so instead of dropping the video |

> **Note:** Two test runs on 23 November 2026 (a 10.1 s motion video, a 4 s take at 480p) cost $1.42 shown and $1.368 charged on Tein, and 12 credits shown and charged on Higgsfield. The background of the reference video did not show in either result. Whether the model takes the movement from it was not yet judged.

# Providers

3DBE sends only with **your own accounts**. Connect them under **Settings → Video platforms**. Every provider has its own setup there: paste a key or sign in, then press **Check**. "Check" only asks the provider whether the connection stands; it costs nothing.

![Settings, Video platforms: Tein with a key field, Higgsfield with a sign-in, Topview with its key.](img/settings.jpg)

## What each provider can do

| | Tein | Higgsfield | Magnific | Topview | ComfyUI (local) |
|---|---|---|---|---|---|
| models | Seedance 2.5, HappyWan Standard, HappyWan Prime | Seedance 2.5, Happy Wan, Happy Wan Prime | Seedance 2.5, HappyWan, HappyWan Prime | Seedance 2.5, HappyWan, HappyWan Prime | MiniMax H3, on your own graphics card |
| how you connect | API key | sign-in in the browser | sign-in in the browser | user ID and API key | address of your ComfyUI |
| unit of the price | US dollars | plan credits | account credits | API credits | none (your own computer) |
| draft | 480p | 480p | 480p | 480p | 480p |
| finalize | 1080p, 4K | 1080p, 4K | no | no (720p at most) | no |
| take length | 4 to 30 s | 4 to 30 s | 4 to 30 s | 4 to 30 s | 3 to 30 s |
| reference pictures | up to 30 | up to 30 | up to 30 | up to 30 | up to 9 |
| reference videos | up to 10 videos (the blockout counts), under 30 s together | up to 10 | up to 10 | the blockout only | the blockout only |
| sound references | up to 10, 30 s each | up to 10 | up to 10, 30 s each | none | none |
| prompt length | no limit set | no limit set | 30,000 characters | about 5,000 characters | no limit set |

**HappyWan** (Tein, Higgsfield, Magnific and Topview): 4 to 45 s, up to 10 reference videos with 45 s in all, references named in words ("video 1"), no draft and no finalize: its 480p run is the result. The price is only taken live at Higgsfield, Magnific and Topview (Topview's own credit estimate); without it nothing is sent. At Topview the blockout is the only reference video and the tags stay <<<Video1>>>. The model field on the draft page picks it; models without a real blockout run are marked *untested*.

A sixth entry, **OpenArt**, can be signed in, but sending to it still goes by [export package](#export): you upload the files in OpenArt yourself.

## Tein

Seedance 2.5 through the Tein API. Paste an API key (Tein dashboard, API keys; create an **inference key with a spending limit**) and press **Connect Tein**. Tein bills in US dollars per billed second. With a video reference, the billed seconds are the larger of "reference seconds plus output seconds" and "output seconds plus two thirds of them". Every second of a reference video counts. The page reads Tein's public price list live and names the date of the list.

Example from the code: a 12 s draft with a 12 s blockout is billed as 24 seconds.

## Higgsfield

Seedance 2.5 with the plan credits of your Higgsfield subscription. Press **Sign in**; you sign in on higgsfield.ai in your browser. 3DBE keeps only the sign-in token, outside the project folder, and never uses the dollar balance of the Higgsfield API. Signed in, the page reads the live price. Not signed in, it shows a saved rate (draft about 3 credits per second, a 1080p take about 16 credits per second, read on 19 November 2026) and says "Not a live price". With reference videos the helper asks the price again after the upload and stops without a charge if it is higher than shown.

## Magnific

Seedance 2.5 with the credits of your Magnific account. Press **Sign in**; you sign in on magnific.com. No API key. Saved rate (read on 22 November 2026): with the blockout as video reference 120 credits per billed second, billed are the output seconds plus the seconds of the blockout; a 12 s draft costs 2,880 credits. A Magnific draft cannot be finalized from 3DBE.

## Topview

Seedance 2.5 through the Topview API, 720p at most. Enter your user ID and API key (Topview, API settings) or let 3DBE read the sign-in of the Topview skill on this computer. Topview bills the API credit wallet, not the credits of the Topview app. It takes no sound references and only the blockout as video. A draft cannot be finalized: a sharper version is a new 720p take. Saved rate: 0.68 credits per second (measured 22 October 2026); the Topview API has no price query.

## ComfyUI (local)

MiniMax H3 through your own ComfyUI, on your own graphics card. It costs nothing at a provider. Under **Settings → Video platforms → Local** you set the address of your ComfyUI, the workflow, the start folder and how much graphics memory stays free. **Check** tests the custom nodes and model files the workflow needs. 3DBE starts ComfyUI when nothing answers at the address, and **Stop ComfyUI** ends only a ComfyUI that 3DBE started. This path needs a strong graphics card and the MiniMax H3 models; setting those up is outside this handbook.

## What the price is made of

| Provider | Unit | What is billed |
|---|---|---|
| Tein | US dollars | the seconds of the blockout, of every reference video and of the result |
| Higgsfield | plan credits | the seconds of the result; with reference videos the price is asked again after the upload |
| Magnific | credits | every second that goes up and the result |
| Topview | API credits | the seconds of the result |
| ComfyUI | nothing | runs on your own graphics card |

The page shows an estimate before the send. The real cost is on the job afterwards. Prices of providers change; the rates in this handbook are the saved rates of version 0.12.0 and only show the order of size.

# Export

## Export the blockout

- [ ] Press **Export blockout** in the top bar of the editor.
- [ ] The first line of the menu names the window, for example "Window 21.0–30.0 s".
- [ ] Choose a look: **Neutral** (grey world, subjects in colour; this is what a video model gets), **Sketch** (ink lines on paper), **Depth** (near is white, far is black) or **Normal** (the coloured view of the editor).
- [ ] The button shows the progress; then the download starts.

![The menu of Export blockout with the take window in its first line and the four looks.](img/export.jpg)

The file lands in your download folder and in `projects\<scene>\exports\`. It is 1280 × 720 at 24 frames per second. Nothing is sent, nothing costs money, and the switch Paid sending plays no role. You can upload the file by hand in any provider's app.

## Export package

On **Check it and send**, **Export package** writes everything a send would need into a folder of the draft, and sends nothing:

| File | Content |
|---|---|
| `blockout.mp4` | the blockout |
| `prompt.txt` | the prompt, spelled for the chosen provider |
| `refs\` | the reference pictures in upload order |
| `request.json` | the full request, with keys blacked out |
| `README.txt` | how to upload it all by hand |

It costs nothing. It refuses, with the reason, when the draft carries something the chosen provider cannot take. For OpenArt it is the only way.

# Revise with Lucia

On **Check it and send**, **Revise with Lucia** opens the prompt for editing with Lucia's box below it.

![Revise with Lucia: three quick buttons and a field for your own request, under the prompt.](img/revise.jpg)

| Button | What it does |
|---|---|
| **Defuse copyright** | replaces brands, product names, titles, real names and protected figures with neutral descriptions |
| **Shorten** | cuts the prompt; for providers with a character limit down to that limit |
| **Defuse faces and content** | softens what content filters refuse |
| your own request + **Ask Lucia** | for example "remove the brand names" |

She changes nothing by herself. She shows a proposal: new words green, removed words red. **Accept** puts it into the prompt and saves it, **Undo** brings the old text back, **Discard** drops the proposal. A further request refines her open proposal.

A proposal that lost a reference tag, a block heading, the time of a timed block or a cast line cannot be accepted; **Ask her to repair it** sends it back to her.

When a provider refuses a send for copyright or content, **Fix with Lucia** stands next to the message. It opens the box with the refusal as the request; nothing runs before **Ask Lucia**.

Lucia runs on your own Claude Code and sends nothing to a video provider. An accepted proposal changes the prompt, so the price must be confirmed again before a send. Prompts over 24,000 characters are too long for her.

# Themes

The theme button in the top bar of the editor (or **Shift+D** for the next theme) changes the look of 3DBE: **Nebula** (the default), **Resolve**, **Black**, **Light** and **Sepia**. The theme changes only the editor, never the blockout or what is sent.

![The theme list in the editor.](img/theme.jpg)

# Troubleshooting

| What you see | What helps |
|---|---|
| The start file opens as text or "cannot be opened" | Windows blocked files from the internet: right-click the ZIP, Properties, tick Unblock, unpack again |
| The black window closes at once | the folder is still inside the ZIP: unpack it first |
| "Port 5811 is already in use" | 3DBE runs in another window already, or start with [other ports](#other-ports) |
| "The local helper stopped (code 1). Is port 5812 already in use?" | the helper's port is taken: close the other copy or set `BRIDGE_PORT` |
| The page stays empty | press **Ctrl+F5** in the browser |
| Export says "Google Chrome was not found" | install Chrome or Edge, or set `CHROME_PATH`, then start again |
| "Claude Code was not found on this computer" | install Claude Code, run `claude` once to sign in, then restart 3DBE |
| The button "Build with Claude" is missing | 3DBE did not find Claude Code at its start: check it, then restart 3DBE |
| "Your Claude plan has reached its limit for now" | the quota of your Claude plan is used up: try later or choose a smaller model |
| The same build step for minutes | Claude is planning or writing a long answer; only "no sign for … min" over many minutes is a reason for **Stop** |
| "Claude ended without marking the scene as built" | **Open build view** shows how far it came; **Try again with Claude** starts over |
| A scene tile shows a letter, no picture | the scene was never built far enough to have a still |
| The send button stays grey | the switch **Paid sending** next to it is off |
| "Another helper of 3DBE uses this drafts folder" | two copies of 3DBE run on the same folder: send from the other one, or stop it |
| "the prompt cannot be cut to the window" | the prompt names a length or a time outside the take window; the message quotes the sentence: rewrite it as a beat or remove it |
| "takes only the blockout as video" | this provider takes no reference video: remove it from the draft or choose another provider |
| "This take is … s. Seedance 2.5 makes videos of 4 to 30 s" | set a take window, or press **Fit the take to 30 s** |
| A scene cannot be deleted | Claude is building it: press **Stop** or wait |
| New parts of a version do not show | the helper still runs the old version: close its window and start 3DBE again |

To check whether Claude Code is there, run in a terminal:

```powershell
claude --version
```

A version number means it is there: restart 3DBE. "claude is not recognised" means it is missing: install it, then restart 3DBE.

## Send a report

For anything else, take a screenshot of the black window and of the page. The foot of every page shows the version and the commit of your copy; include both.

# Glossary

| Word | Meaning |
|---|---|
| **asset** | a character, location or prop you make once and bring into many scenes |
| **attempt** | one send of a draft, with its own folder of the files, the request and a journal |
| **blockout** | the grey reference video of your camera move; what a video model gets |
| **cast** | who the capsules and grey shapes of a scene are |
| **draft** | one take prepared for sending: directions, prompt, references, window; also the 480p result |
| **export package** | a folder with everything a send would need, for uploading by hand |
| **finalize** | render a draft again at 1080p or 4K |
| **frames sheet** | one picture with a key frame of every shot, sent instead of the blockout video |
| **helper** | the local server on port 5812; it keeps keys, renders and talks to the providers |
| **key** | a saved camera position at one moment of the timeline |
| **Lucia** | the assistant in the editor; runs on your own Claude Code |
| **Paid sending** | the switch next to the send button; off at every start and after every send |
| **pill** | the smooth capsule that stands for a person in the blockout |
| **provider** | the service that makes the video: Tein, Higgsfield, Magnific, Topview, or ComfyUI on your computer |
| **take** | the film of up to 30 seconds in a scene |
| **take window** | the part of the take that is rendered, priced and sent; the blue band on the ruler |
| **voicesheet** | a video of a character with sound; 3DBE takes the voice and a still from it |

# License and origin

3DBE is a fork of the **Seedance 3D Blockout Editor** by **Sirio Berati** (built by Tein), licensed under the **Apache License, Version 2.0**. The original keeps its name and its credit. This copy started from the original's version 0.1.5, imported unchanged as the first commit, and is called the **vio edition**.

The changes of the fork are listed in `CHANGELOG.md`: among them the provider layer (Tein, Higgsfield, Magnific, Topview, ComfyUI), the export package, the switch Paid sending with price confirmation, the take window, the cast and the asset library, Build with Claude, Lucia, and fixes for Windows and security.

The files `LICENSE` and `NOTICE` in the folder of 3DBE hold the license text and the notice of the original author. The portable package also carries Node.js (MIT license) and an ffmpeg build (GNU General Public License version 3 or later); their notes are in the folder `runtime\`.

3DBE talks to the services of other companies only with your own accounts and keys. Their terms and prices apply to what you send there.

# Appendix: keyboard shortcuts

Press **?** or **H** in the editor for this list.

## Views

| Key | What it does |
|---|---|
| 1, 2, 3 | 3D view, plan or camera view as the main view |
| Tab | next main view |
| F | frame the camera in the 3D view |
| Home | the 3D view shows the whole route |
| 7 | 3D view from the top |
| I | show or hide the right-hand panel |
| S | show or hide the scene panel |
| Shift+S | all scenes as a grid |

## Camera

| Key | What it does |
|---|---|
| E or R | rotate the camera (pan, tilt, roll) |
| W or G | move the camera along its axes |
| A | Auto-key on or off |
| K | set a camera key at the playhead |
| Delete, Backspace | delete the selected key, block, cut or tracking |
| L | look at the subject |
| 0 | back to the original camera here |
| T | track a subject, then click it in any view |
| M | camera moves: save and apply |

## Timeline

| Key | What it does |
|---|---|
| Space | play or pause |
| ← → | one frame back or forward |
| Shift+← Shift+→ | one second back or forward |
| [ ] | previous or next key |
| C | add a cut at the playhead |
| N | add a note at the playhead |
| Ctrl+B | split the selected block at the playhead; nothing selected: add a cut |
| , . | nudge the selected block or cut one frame (with Shift: five frames) |
| Shift+[ Shift+] | trim the start or the end of the selected block to the playhead |
| ↑ ↓ | previous or next edit point |
| X | take window on the shot under the playhead |
| Alt+X | the whole take again, no window |
| Shift+I Shift+O | take window in or out at the playhead |
| Shift+Z | fit the whole take into the timeline |
| Ctrl+= Ctrl+- | zoom the timeline in or out |

## General

| Key | What it does |
|---|---|
| Ctrl+Z | undo (Cmd on a Mac) |
| Ctrl+Shift+Z, Ctrl+Y | redo |
| ? or H | show or hide the shortcut help |
| Esc | close menus and help, stop picking, drop the edit |
| Shift+D | next theme |
