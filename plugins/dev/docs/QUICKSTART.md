---
title: 3DBE Quick Start
accent: From the ZIP to your first camera move
kicker: 3DBE · 3D BLOCKOUT EDITOR · WINDOWS
lead: This guide takes you from the unpacked folder to your first exported blockout video in about ten minutes. You need no developer knowledge. Everything 3DBE needs to run is in the package.
foot: 3DBE Quick Start
meta: Date = 18 December 2026 | Version = 0.18.0 | For = New users
cover: media/themes/editor-nebula.png
---

# Start

> **TL;DR:** Put the folder in a fixed place, double-click `Start 3DBE.cmd` and leave the black window open. The editor opens in your browser.

## What is in the package

| Part | What it is for |
|---|---|
| `Start 3DBE.cmd` | starts the editor |
| `app\` | the editor and its example scenes |
| `runtime\` | Node.js, ffmpeg and ffprobe; you do not start anything here |
| `3DBE Guide.html` | this guide, to click through |
| `3DBE Guide.pdf` | this guide, to print or keep |
| `README.txt` | the short version of the first steps |

You do not need to install anything. You need Windows 10 or 11 with Microsoft Edge or Google Chrome. Edge comes with every Windows.

## The steps

1. Unblock the ZIP before you unpack it: right-click the ZIP file, choose "Properties", tick "Unblock" at the bottom, then "OK". If there is no such box, there is nothing to do.
2. Unpack the ZIP and put the folder in a fixed place, for example `C:\3DBE`. Do not start it from inside the ZIP.
3. Double-click `Start 3DBE.cmd`.
4. A black window appears and stays open. After two seconds the editor opens in your browser at `http://localhost:5811`.

> **Important:** The first time, Windows may say "Windows protected your PC". Click "More info", then "Run anyway". The message appears because the start file has no paid signature.

## When Windows does not open the start file

Windows marks files that come from the internet and then blocks start files. You see a message like "cannot be opened", or the file opens as text in Notepad instead of starting. Step 1 above prevents this. If the folder is already unpacked, remove the block like this:

1. In File Explorer, open the unpacked 3DBE folder, click into the address bar, type `powershell` and press Enter.
2. Type this command and press Enter:

```powershell
Get-ChildItem -Recurse | Unblock-File
```

3. Then double-click `Start 3DBE.cmd` again.

If the file still opens as text in Notepad, the file type `.cmd` has been changed on this computer. Right-click `Start 3DBE.cmd` and choose "Open", not "Edit" and not "Open with".

## Stop

Close the black window. It is the editor's server: as long as it is open, 3DBE runs. A second double-click on the start file only opens the page again.

# The first ten minutes

> **TL;DR:** Open a scene, play it, change the camera, choose a part of the take and export it as a video. This costs nothing and sends nothing.

## What 3DBE is for

You build an exact camera move in a rough 3D scene. The result is a grey reference video, the blockout. A video model such as Seedance 2.5 gets it as its camera reference and follows the move instead of guessing it.

## First round

1. On the start screen, open the scene **Street POV**.
2. Press the round **Play** button in the toolbar at the bottom. Top right you see the camera's picture, on the left the scene from outside.
3. Drag the playhead on the timeline to a moment, move the camera in the 3D view and press **Set key** to hold it there. With **Auto-key** switched on, the key is made for you.
4. Ctrl+Z undoes every step.

Two finished example projects come with the package: **Dogfight of the Strato Caster** and **Cyber cat bullet time**. Open them to see what a built scene looks like, with its cast, camera and stills.

## Organise your scenes

At the top of the start screen are two cards for making something new. Below them are four tabs: **My scenes**, **Generations**, **Assets** and **Template Library**. Under "My scenes" every scene of yours is a tile with a picture.

| You want to | How |
|---|---|
| mark a scene as a favourite | click the star on the tile; a second click removes it |
| give scenes a colour | the colour dot on the tile, then one of the five colours. The empty circle removes the colour. |
| rename, copy, put in a collection, archive, delete | the "⋯" button on the tile |
| find a scene again | the search field, the filters above it, sorting by date, name or colour |

Deleting is never final: the scene moves to the folder `app\projects\_trash`, and right after you delete, the page offers "Undo". In the editor, **Shift+S** opens the same overview as a window.

## Make characters, places and props once

What appears in many scenes you make once: start screen, tab **Assets**. There are three kinds.

| Kind | What it holds |
|---|---|
| **Character** | pictures, a voice, videos |
| **Location** | pictures of the empty place, the main view first |
| **Prop** | pictures of the object on its own |

1. Choose the kind at the top (Characters, Locations, Props) and press **+**.
2. Type a name and press **Create**.
3. Drag your files onto the dashed box.
4. In the editor, open **Cast**, choose or add a figure, an object or a place, pick the asset under "Asset library", press **From library**, then "Save". Only assets of the matching kind are offered.

For a character:

| What you put in | What a scene takes from it |
|---|---|
| pictures: JPG, PNG, WebP | the main picture and up to eight more |
| voice: MP3, WAV, M4A up to 30 s | one voice |
| video with sound (voicesheet): MP4 or MOV, 2 to 30 s | 3DBE takes the voice and a still picture from it. Both go with the scene. |
| more videos (movement, walk, gestures) | are copied into the scene. They are only sent once you add them in the draft. |

"From library" only fills empty fields. What you already typed in the Cast stays. The scene gets copies of the files: if you change or delete the character in the library later, an existing scene still sends what it had. The Cast then shows "The library changed" and offers "Update from library".

### Send a character's videos as a reference

On **Check it and send**, under "Sent with the take", you see the videos of the characters in this scene. A video only goes with the take if you press **Add**.

- The video gets a tag (`@Video2`, `@Video3` …) and a line in the prompt. `@Video1` is always your blockout.
- Next to it you see what the video costs. With Tein and Magnific every second of a reference video counts like a second of the take.
- **Remove** takes the video and its line out again.
- If a reason stands where **Add** should be, the video does not fit: Tein takes the blockout and reference videos together up to 30 seconds only.

| Provider | Reference videos |
|---|---|
| Tein | yes, together with the blockout up to 30 s |
| Higgsfield | yes. The price is asked again after the upload; if it is higher than shown, the sending stops without a charge and shows the new price. |
| Magnific | yes |
| Topview, ComfyUI, frames mode | no. The page says so instead of quietly leaving the video out. |

## Choose a shorter clip

The timeline holds up to 30 seconds. On the timeline's ruler lies a blue band, the take window. It decides which part is rendered, priced and sent.

| Gesture | What it does |
|---|---|
| drag an end of the band | make the window shorter or longer, at least 1 second |
| drag the middle of the band | move the window, the length stays |
| double-click the band | back to the whole take |
| key X | the window jumps to the shot under the playhead |

On the left under "Shots" you see, for example, "Take 10:00 of 30:00": ten seconds of thirty.

In the row above the timeline, next to Slow-mo and Freeze time, **Fit to** keeps the take at one length: tick it and choose 10, 15, 20 or 30 s. The rest of the take then plays a little faster or slower. With the box unticked, a slow-motion or a freeze makes the take longer.

## Export as a video

1. Click **Export blockout** at the top right.
2. The first line of the menu names the window, for example "Window 2.0–12.0 s".
3. Choose a view. **Neutral** is the version the video model gets.
4. The button shows the progress, then the download starts by itself.

The file is in your Downloads folder and also under `app\projects\<scene>\exports\`. You can upload this video by hand as a reference in any provider's app.

# Let Claude build your own scene

> **TL;DR:** If Claude Code is installed and signed in on your computer, press **Build with Claude** on the start screen: 3DBE starts the build itself and shows what Claude is doing. Without Claude Code, copy the message from the start screen and paste it into your own agent, opened in the folder `app`. Until one of these happens, the page says "Waiting for your agent" and nothing runs.

## What happens on the start screen

On the left under "Write your video", type your idea. Next to that heading, choose how long the video should be: **10, 15, 20 or 30 s** (15 s unless you choose another). Then press "Build my video". 3DBE makes a project folder for it, and the agent builds the scene for exactly that length. After that you have two ways. Both use your own Claude Code with your own Claude account.

## Way A: Build with Claude

The **Build with Claude** button appears above the three steps as soon as 3DBE finds Claude Code on your computer (see "Claude Code, Lucia and the prompt writer").

1. Leave "Model" as it is ("3DBE default (Settings)") or choose a model. Opus builds most thoroughly, Haiku fastest.
2. Press **Build with Claude**.
3. The line below shows what Claude is doing and how many minutes have passed. Below it the build view grows, with the seven steps and the first still pictures.
4. When the scene is ready, "Open in the editor" becomes clickable.

**Stop** cancels the build. What was made until then stays in the project folder, and "Try again with Claude" starts over.

| Good to know | |
|---|---|
| What the run may do | read, change files only in this one project folder, check the scene and render still pictures. Nothing more: no other folder, no video provider, no network for the page it builds. |
| How long | usually 10 to 20 minutes; after 45 minutes the run ends by itself |
| Cost | from your Claude account's usage. It costs nothing at Tein, Seedance or any other video provider. |
| How many at once | one. A second scene waits until the first is finished or stopped. |
| Delete and copy | work again for this scene once the build has ended |

## Way B: Paste the message into your own agent

Without the button, or if you want to watch the agent build and answer it yourself:

1. On the start screen, under "Copy this message", click **Copy**.
2. In File Explorer, open the folder `app` inside your 3DBE folder, click into the address bar, type `powershell` and press Enter. The blue window starts right in this folder.
3. In the blue window, type `claude` and press Enter.
4. Paste the copied message (Ctrl+V) and press Enter.
5. Now and then Claude Code asks for permission for files and commands in the folder. Allow them, or it stops.
6. Back in the browser, the start screen shows the progress. When the scene is ready, "Open in the editor" becomes clickable.

> **Important:** Claude Code has to run in the folder `app`, not one level above it. That is where the build instructions `BUILD-PROMPT.md` are, which the message refers to. In the wrong folder Claude does not find the file.

This way also takes a good many minutes and uses your Claude account's usage. It costs nothing at Tein, Seedance or any other video provider: the build instructions forbid the agent any paid call. The difference to Way A: here your agent has the rights you give it in the window; with Way A, 3DBE sets them.

As long as neither way runs, the page says "Waiting for your agent" and nothing happens.

## Let Claude Code drive 3DBE without the browser

Claude Code can also connect to 3DBE directly, without you clicking in the browser: through an MCP server or the HTTP API of the running editor. Your agent can then start a build, watch it, render the blockout video and prepare a draft with its price. It can never spend money: paid sending stays with you in the editor. The guide [HEADLESS.md](HEADLESS.md) explains how to set it up; in the package it is `app\docs\guides\HEADLESS.md`.

## What "Claude" in Settings is

In Settings there is the item "Claude". Its first box, "Claude for 3DBE", sets the model and the effort for the runs 3DBE starts itself, such as Build with Claude; that is the "3DBE default" on the start screen. Leave it at "Your account default" unless you want another.

Below it is something else: an optional connection that lets a Claude chat make pictures and videos at Tein. You do not need it to build a scene, for Lucia or for the prompt writer.

# Your own accounts and paid sending

> **TL;DR:** 3DBE sends only with your own accounts, and only when you switch on the switch next to the send button yourself. It is off every time 3DBE starts and goes back off after every sending.

## Set up a provider

Open **Settings** at the top right (the button always reads "Settings"), then **Video platforms**. There you find Tein, Higgsfield, Topview, Magnific, OpenArt and the local way through ComfyUI. The Tein box is highlighted and marked **Default**: Tein is the default platform, one API key for Seedance 2.5 and the rest of its catalogue. Every provider has its own setup there: enter a key or sign in, then check it with **Check**. "Check" only asks the provider whether the connection works, and costs nothing.

As long as no provider is connected, a small orange dot sits on the Settings button.

Your keys are stored encrypted in your Windows user profile, never in the 3DBE folder. So you can pass the folder on or delete it without giving away a key.

## How a sending works

1. In the editor, click **Generate**. This makes a draft with the prompt, the references and the chosen window.
2. On the draft page, open the section **Check it and send**.
3. Choose a provider and read the price. It is calculated from the length of the window.
4. At the bottom, next to the send button, switch on **Paid sending**. Only then does the send button get its colour and become clickable.
5. Send and confirm the price.

The switch goes back to "off" by itself after every sending. One switch-on is exactly one paid sending.

> **Important:** With the switch on, the next run costs money or credits with your provider. Read the price before every confirmation. Without the switch, 3DBE cannot start anything that costs money.

### Revise the prompt with Lucia

On **Check it and send**, **Revise with Lucia** opens the prompt for editing, with Lucia's box below it.

- **Defuse copyright** replaces brands, titles and real names with neutral descriptions.
- **Shorten** shortens the prompt; for providers with a character limit, down to that limit.
- **Defuse faces and content** tones down what content filters reject.
- In the field next to them you write your own instruction and press **Ask Lucia**.

Lucia changes nothing on her own. She shows a suggestion: green is new, red goes away. **Accept** takes it and saves it, **Undo** brings the old text back. If a provider rejects a sending because of copyright or content, **Fix with Lucia** appears next to the message. The run goes through your own Claude Code and sends nothing to a video provider.

## Work without sending

**Export package** on the draft page writes everything a sending would need into a folder: the reference video, the prompt, the reference pictures and instructions for uploading by hand. This costs nothing.

# Claude Code, Lucia and the prompt writer

> **TL;DR:** The editor runs without Claude Code. With Claude Code you also get Lucia, the prompt writer and the camera review.

When it starts, 3DBE looks for the program `claude` on your computer. If it is there, these features use your own Claude account:

| Feature | What it does |
|---|---|
| Lucia | the assistant in the editor: answers questions and changes the camera and the timeline when you ask |
| Prompt writer | writes the draft's prompt from the scene, the shots and your notes |
| Camera review | watches the camera move and leaves its hints as notes |

## When Claude Code is not found

This is how it looks: Lucia, the prompt writer or the camera review say "Claude Code was not found on this computer". The rest of the editor keeps working.

The cause is almost always the same: Claude Code is installed, but Windows no longer finds the program `claude`. You can check this in a minute.

1. Press the Windows key, type `powershell`, press Enter. A blue window opens.
2. Type this command and press Enter:

```powershell
claude --version
```

| What appears | What it means | What you do |
|---|---|---|
| a version number, for example `2.1.4 (Claude Code)` | Claude Code is there | restart 3DBE: close the black window, double-click the start file |
| red text saying "claude" is not recognised | Windows does not find Claude Code | install Claude Code again, see below |

## Install Claude Code again

1. In the same blue window, type this command. It is Anthropic's official installer:

```powershell
irm https://claude.ai/install.ps1 | iex
```

2. Close the blue window and open a new one. Only a new window knows the new path.
3. Type `claude --version` again. Now a version number has to appear.
4. Type `claude` once and sign in if Claude Code asks you to.
5. Close 3DBE's black window and start `Start 3DBE.cmd` again. 3DBE only looks for Claude Code when it starts.

> **Important:** Restarting 3DBE is a must. A window that was open before the installation does not find Claude Code afterwards either.

If 3DBE says "Claude Code is not signed in on this computer" instead, the program is there but not signed in: type `claude` in the blue window and sign in.

# Your work, updates and help

> **TL;DR:** Your scenes, drafts and characters are in three folders. For an update, copy exactly these into the new folder.

## Where your work is

| Folder | What is in it |
|---|---|
| `app\projects\` | your scenes with camera and timeline |
| `app\drafts\` | your drafts with prompts, references and result videos |
| `app\characters\` | your characters with pictures, voices and videos |

## Update to a new version

1. Stop 3DBE: close the black window.
2. Unpack the new ZIP into a new folder.
3. Copy `app\projects`, `app\drafts` and, if it exists, `app\characters` from the old folder into the new one. If Windows asks and it is about the example scenes, do not let it replace the existing files.
4. Start the new folder. The old one can stay until everything works.

Your keys and sign-ins stay, because they are stored in your user profile.

## When something goes wrong

| What you see | What helps |
|---|---|
| "cannot be opened", or the start file opens as text | chapter "Start", section "When Windows does not open the start file" |
| The black window closes at once | the folder is still inside the ZIP: unpack it first, then start |
| "Port 5811 is already in use" | 3DBE already runs in another window, or another program uses the address: restart the computer |
| Export says "Google Chrome was not found" | install Edge or Chrome, then restart |
| The page stays empty | press Ctrl+F5 in the browser |
| "Claude Code was not found on this computer" | chapter "Claude Code, Lucia and the prompt writer": check with `claude --version`, install again if needed, restart 3DBE |
| Ctrl+Z undoes nothing | you have a version older than 0.5.1: get the update |
| The button "Build with Claude" is missing | 3DBE did not find Claude Code when it started: check it as in the row above, then restart 3DBE. Until then, Way B works. |
| "Claude Code is not signed in on this computer" | type `claude` in the blue window and sign in with `/login`, then build again |
| "Your Claude plan has reached its limit for now" | your Claude account's usage is used up: try again later, or choose a smaller model |
| The build shows the same step for minutes | it is not stuck: Claude is planning or writing a long answer. The line shows "Thinking" or "Writing … characters so far". Only if it says "no sign for … min" for many minutes is "Stop" and a new try worth it. |
| The video on the start screen distracts you | the button at the bottom right of the video pauses it; your choice is remembered |
| "Claude ended without marking the scene as built" | "Open build view" shows how far the build got; "Try again with Claude" starts over |
| The send button stays grey | the switch "Paid sending" next to it is off |
| A scene cannot be deleted | Claude is building it right now: press "Stop" first, or wait until it ends |
| Something else | send a screenshot of the black window and of the page to the person who gave you 3DBE |

## Read more

In the footer of every page, **Docs** opens the documentation in your browser: how to use 3DBE, the changelog with search, and the list of connected providers. A click on the version number at the bottom left shows what has changed.

The full handbook is in the package: `app\docs\handbook\handbook.html`. Guides in German are in `app\docs\de`. The editor shows its keyboard shortcuts itself, behind the question mark in the top bar.
