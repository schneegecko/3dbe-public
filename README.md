<h1 align="center">3DBE · 3D Blockout Editor</h1>

<p align="center"><b>Direct the camera in a rough 3D scene. Let Seedance 2.5 make the shot.</b><br>
A free, local editor for AI filmmakers: you plan the camera, the cuts and the timing; the video model makes the pictures.<br>
Send through <b>Tein, Higgsfield, Topview or Magnific</b>, hand the package to <b>OpenArt</b> or any other service, or render on your own GPU with <b>ComfyUI</b>.</p>

<p align="center">
  <a href="https://github.com/schneegecko/3dbe-public/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/schneegecko/3dbe-public?label=release"></a>
  <a href="https://github.com/schneegecko/3dbe-public/releases"><img alt="Downloads" src="https://img.shields.io/github/downloads/schneegecko/3dbe-public/total"></a>
  <a href="LICENSE"><img alt="License: Apache-2.0" src="https://img.shields.io/badge/license-Apache--2.0-blue"></a>
  <img alt="Windows 10 and 11" src="https://img.shields.io/badge/Windows-10%20%7C%2011-0078D6">
</p>

<p align="center"><a href="https://youtu.be/FXjqFfzw9Yo"><img src="docs/media/walkthrough-thumbnail.jpg" alt="Watch the full walkthrough on YouTube (9 minutes)" width="720"></a><br>
<sub>▶ <a href="https://youtu.be/FXjqFfzw9Yo">Watch the full walkthrough on YouTube</a> (9 min): from one sentence to a bullet-time film.</sub></p>

<p align="center"><a href="https://github.com/schneegecko/3dbe-public/releases/latest/download/3dbe-windows.zip"><img alt="Download 3DBE for Windows" src="https://img.shields.io/badge/Download-3DBE%20for%20Windows-2ea44f?style=for-the-badge&logo=windows"></a><br>
<sub>Portable ZIP, about 210 MB · nothing to install · Windows 10/11 64-bit · <a href="https://github.com/schneegecko/3dbe-public/releases/latest">checksums and older versions</a></sub></p>

<p align="center"><a href="#how-it-works">How it works</a> · <a href="#features">Features</a> · <a href="#quick-start">Quick start</a> · <a href="docs/tutorials/">Tutorials</a> · <a href="docs/wiki/80-troubleshooting.md">Troubleshooting</a> · <a href="#credits">Credits</a> · <a href="#support">Support</a></p>

---

## How it works

| ① Block it out | ② Render the reference | ③ Make the shot |
|---|---|---|
| Build the scene from simple shapes and stand-in figures. Set camera keys on a timeline, add cuts and slow motion. | 3DBE renders a grey blockout video of exactly your camera move, for a take of 10 to 30 seconds. | Send it with a prompt to Seedance 2.5 or HappyWan through the service of your choice (price shown first), or export a neutral package for any other service. |

<p align="center"><img src="docs/media/chase-before-after.gif" alt="Left: the blockout sketch the editor sends. Right: the Seedance video made from it, a night chase with several cameras." width="900"><br>
<sub>Left: the blockout 3DBE sends. Right: the Seedance video made from it. <a href="docs/media/chase-blockout-vs-seedance.mp4">Full quality (MP4)</a></sub></p>

The model keeps the camera, the framing and the timing, and replaces the placeholders with real people, vehicles and places.

## See it

| | |
|---|---|
| <img src="docs/media/editor-playing.gif" alt="The editor playing a chase: final-shot view, plan view with the camera path, timeline" width="440"> | <img src="docs/media/before-after-pose.gif" alt="Stand-in figures in the blockout on the left, real people in the Seedance result on the right" width="440"> |
| **The editor.** 3D view, floor plan, the final shot and a timeline of shots, notes and speed. | **Stand-ins become people.** A grey figure in the blockout becomes the person you describe. |
| <img src="docs/media/before-after-seedance.gif" alt="Three reference looks (grey blockout, sketch, depth) above the Seedance videos made from them" width="440"> | <img src="docs/media/editor-3d-plan.gif" alt="3D view, final shot and floor plan moving together while the timeline plays" width="440"> |
| **Three reference looks.** Grey, sketch or depth: pick what the model reads best. | **One move, three views.** Drag a key in the plan, see it in 3D and in the final shot. |

More examples: [Street POV](docs/media/city-blockout-vs-seedance.mp4) (first person down a skyscraper) · [Farm](docs/media/farm-example.mp4).

## Features

| Feature | What it does | Learn it |
|---|---|---|
| **Camera and timeline** | Camera keys you can drag in 3D or on the floor plan, hard cuts, slow motion and speed ramps, 21 camera presets. | [Tutorial](docs/tutorials/02-camera-and-timeline.md) |
| **Take window** | Pick the 10 to 30 seconds that go to the model and export the blockout in four looks. | [Tutorial](docs/tutorials/04-take-window-and-export.md) |
| **Cast and assets** | Characters, locations and props with reference pictures and videos, reused across scenes. | [Tutorial](docs/tutorials/05-cast-and-assets.md) |
| **Check it and send** | The draft of one take: prompt, references, the price before you pay. Paid sending is off at every start. | [Tutorial](docs/tutorials/07-check-and-send.md) |
| **Export package** | Everything a send would use, as files, for any video service. | [Tutorial](docs/tutorials/08-export-package.md) |
| **Build with Claude** | Describe your video in one sentence; Claude Code builds the scene, the cast and the camera. | [Tutorial](docs/tutorials/09-build-with-claude.md) |
| **Lucia** | Notes on any seconds of the film; Lucia fixes the camera, reviews your shots and checks the prompt, with undo. | [Tutorial](docs/tutorials/10-lucia.md) |
| **Templates** | 28 ready-made shots (camera moves, angles, speed ramps) to start from. | [Tutorial](docs/tutorials/11-templates.md) |
| **Scene manager** | Favourites, colour tags, collections, archive and trash. | [Tutorial](docs/tutorials/03-scenes.md) |

All tutorials: [docs/tutorials](docs/tutorials/). The same help is built into the app under **Docs**.

## Video services

Pick the service in the draft, and the model next to it. The price is shown before every send; paid sending is off at every start.

| Service | Models | How you connect | Sign up |
|---|---|---|---|
| **Tein** (default) | Seedance 2.5, HappyWan Standard, HappyWan Prime | API key | [tein.ai](https://tein.ai/r/ukmp9bwe) · affiliate link |
| **Higgsfield** | Seedance 2.5, Happy Wan, Happy Wan Prime | sign in, plan credits | [higgsfield.ai](https://higgsfield.ai/?fpr=christian-d53bf8) · affiliate link |
| **Topview** | Seedance 2.5, HappyWan, HappyWan Prime | user ID and API key | [topview.ai](https://www.topview.ai/refer/d69318d69097) · affiliate link |
| **Magnific** | Seedance 2.5, HappyWan, HappyWan Prime | sign in, account credits | [magnific.com](https://referral.magnific.com/mzZHm8G) · affiliate link |
| **OpenArt** | Seedance 2.5 | sign in; you upload the export package yourself | [openart.ai](https://openart.ai) |
| **ComfyUI** | MiniMax H3, on your own GPU | local address | free; the setup builds on [SECourses](https://www.youtube.com/@SECourses) and [Aitrepreneur](https://www.youtube.com/@Aitrepreneur) |
| **Export package** | any | files on disk | |

Models marked *untested* in the editor have not had a real blockout run yet. Missing a platform? [Open an issue](https://github.com/schneegecko/3dbe-public/issues): more platforms can be added on request (Short Pulse, for example).

## Quick start

1. **Download** [3dbe-windows.zip](https://github.com/schneegecko/3dbe-public/releases/latest/download/3dbe-windows.zip) and unpack it into a fixed folder, for example `C:\3DBE` (not inside OneDrive or Dropbox, not started from inside the ZIP).
2. **Double-click `Start 3DBE.cmd`.** A black window opens and stays open: it is the server. If Windows says *"Windows protected your PC"*, click **More info**, then **Run anyway** ([why?](docs/wiki/80-troubleshooting.md#download-and-start)).
3. **The editor opens in your browser.** Open the scene *Street POV* and press Play. To send, connect a video service under **Settings, Video platforms** (a Tein key, or a sign-in at Higgsfield or Magnific); to try everything for free, build and export without one.

To stop 3DBE, close the black window. Your scenes stay in the folder; your keys stay in your Windows user profile, never in the folder.

<details><summary>Run it from source (developers, Windows, macOS, Linux)</summary>

You need Node 20+, Chrome, Chromium or Edge (for rendering) and ffmpeg.

```bash
git clone https://github.com/schneegecko/3dbe-public.git
cd 3dbe-public
npm install
npm start            # the editor on http://localhost:5811, the helper on :5812
```

Both servers listen on `127.0.0.1` only. `TEIN_SEND=0 npm start` refuses every paid call. `PORT=5900 BRIDGE_PORT=5901 npm start` moves the ports.
</details>

## Requirements

| | |
|---|---|
| System | Windows 10 or 11, 64-bit (the ZIP brings its own Node and ffmpeg) |
| Browser | Edge or Chrome (Edge is on every Windows) |
| Disk | about 500 MB for the app, plus your scenes and videos |
| Internet | only to send to a video service |
| Video model | an account at one of the [video services](#video-services); you pay the service per video, and 3DBE shows the price before each send |
| Optional | [Claude Code](https://claude.com/claude-code), signed in, for Build with Claude and Lucia |

## Help

| | |
|---|---|
| [Walkthrough video](https://youtu.be/FXjqFfzw9Yo) | from one sentence to a bullet-time film, 9 minutes on YouTube |
| [Getting started](docs/wiki/10-getting-started.md) | start, stop, the first ten minutes, where your work lives |
| [Tutorials](docs/tutorials/) | one page per feature, step by step |
| [Troubleshooting](docs/wiki/80-troubleshooting.md) | the message you see, the cause, what helps |
| [Handbook](docs/handbook/) | the whole editor in one document |
| [Changelog](CHANGELOG.md) | what changed in each version |
| [Issues](https://github.com/schneegecko/3dbe-public/issues) | report a bug or ask for a feature |

## Your data stays yours

Scenes, drafts, generated videos and notes are written to folders of your copy (`projects\`, `drafts\`, `characters\`). Keys are stored encrypted in your user profile. Nothing is sent anywhere until you switch on paid sending and press Send.

## Credits

3DBE is a fork of the **Seedance 3D Blockout Editor** by **[Sirio Berati](https://github.com/sirioberati)** (Apache-2.0). His original keeps its name and credit; the camera method behind it is his. 3DBE adds the scene manager, cast and assets, the take window, the export package, Build with Claude, Lucia and the Windows package.

Seedance is a trademark of ByteDance. Tein, Higgsfield, Topview, Magnific, OpenArt and ComfyUI and their logos are trademarks of their owners. Third-party software and its licences are listed in [`NOTICE`](NOTICE).

## Support

3DBE is free. The video services it sends to are not.

- The sign-up links of Tein, Higgsfield, Topview and Magnific on this page and in the app are **affiliate links**: signing up through one supports this project at no extra cost to you.
- Want to give something back directly? [ko-fi.com/schneegecko](https://ko-fi.com/schneegecko)
- Questions, or want to show your work? [Join the community](https://www.skool.com/publicai).

## License

Apache License 2.0. Original copyright 2026 Sirio Berati, modifications copyright 2026 schneegecko. See [`LICENSE`](LICENSE) and [`NOTICE`](NOTICE).
