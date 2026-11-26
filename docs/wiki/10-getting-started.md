# Getting started

3DBE is a 3D blockout editor. You direct an exact camera move in a rough 3D scene. The result is a grey reference video, the blockout. A video model such as Seedance 2.5 gets it as the camera reference and follows the move instead of guessing it.

This copy is the **vio edition**, a fork of the Seedance 3D Blockout Editor by Sirio Berati (built by Tein).

## Start and stop

| You want to | Do this |
|---|---|
| start 3DBE (Windows package) | double-click `Start 3DBE.cmd` and leave the black window open |
| start 3DBE (from the repository) | `node serve.mjs`, then open `http://localhost:5811` |
| stop 3DBE | close the black window; it is the server of the editor |

Two local servers run: the pages on port 5811 and the helper on port 5812. The helper holds your keys, talks to the providers and reads the files of this copy. Nothing runs in the cloud.

## The first ten minutes

1. On the start screen, open the scene **Street POV**.
2. Press the round **Play** button in the tool row. The camera's picture is at the top right, the scene from outside on the left.
3. Drag the playhead in the timeline, move the camera in the 3D view and press **Set key**. With **Auto-key** on, the key is made for you.
4. Ctrl+Z takes back every step.
5. Press **Export blockout** at the top right and choose **Neutral**. That is the video a model gets.

Nothing in these steps costs money and nothing is sent.

## The pages of 3DBE

| Page | What it is for |
|---|---|
| Start screen | make a scene, open one, manage scenes, assets and templates |
| Editor | camera, timeline, take window, cast, export |
| Check it and send | the draft of one take: prompt, references, price, send |
| Generations | every video you generated, by draft |
| Build | watch Claude build a scene |
| Docs | this page: the wiki, the changelog, what is connected |

The foot of every page shows the version of this copy on the left. Click it to see what changed.

## Where your work lives

| Folder | Content |
|---|---|
| `projects\` | your scenes with camera and timeline |
| `drafts\` | your drafts with prompts, references and result videos |
| `characters\` | your assets: characters, locations and props with their files |

For an update, unpack the new version into a new folder and copy these three folders over. Your keys and sign-ins stay: they are kept in your user profile, never in the folder of 3DBE.
