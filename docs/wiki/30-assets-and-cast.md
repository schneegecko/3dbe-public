# Assets and cast

An asset is something you make once and use in many scenes. The start screen keeps them under **Assets**. The cast of a scene says who the capsules and grey shapes of its blockout are.

## The three sorts of assets

| Sort | What it holds | In a scene it becomes |
|---|---|---|
| Character | pictures (sheet, face, outfit, more), one voice, videos | a person of the cast |
| Location | pictures of the empty place, the main view first | a place of the cast |
| Prop | pictures of the object alone | an object of the cast |

## Make an asset

1. Start screen, tab **Assets**. Choose **Characters**, **Locations** or **Props**, or stay on **All**.
2. Press **+**, type a name, choose the sort and press **Create**.
3. Describe it in one or two lines. The fields grow while you type.
4. Drop its files on the dashed field.

| File | Limits |
|---|---|
| Picture | JPG, PNG or WebP, up to 10 MB, 300 to 8192 px on each side |
| Voice (characters only) | MP3, WAV or M4A, up to 30 s |
| Video (characters only) | MP4 or MOV, H.264 or HEVC, 2 to 30 s, 24 to 60 frames per second |

A video with sound becomes the **voicesheet** of a character: 3DBE takes its voice and one still from it, on this computer, with ffmpeg. Other videos are **motion** references: walk, gesture, the way the character moves.

**Delete** (orange, top right) moves the asset to `characters\_trash`. The page offers "Undo" right after. Scenes that use the asset keep their copies.

## The cast of a scene

In the editor, **Cast** lists the people, the objects and the places of the scene.

| Field | What it does |
|---|---|
| Name | how the prompt calls the figure |
| Found in the blockout by | where the capsule stands, where it faces or what it carries. Never a colour. |
| Look, Clothing | what the model should show. Clothing is required for people. |
| Pill | the colour of the capsule in the editor. It never reaches a prompt. |
| Picture | one reference picture of the figure |

## From library

Choose a figure of the cast, pick an asset of the same sort under "Asset library" and press **From library**, then **Save**.

- It fills only empty fields. What you typed stays.
- The scene gets **copies** of the files. Change or delete the asset later and an existing scene still sends what it had.
- When the asset changed, the cast says "The library changed" and offers **Update from library**.

| The asset brings | A draft of the scene takes |
|---|---|
| the main picture and up to eight more | all of them, as reference pictures |
| one voice (characters) | the voice, as a sound reference |
| videos (characters) | none by itself; you add one per draft, see [Reference videos](#/reference-videos) |

A location's pictures go along as references of the place: architecture, materials and light are taken from them, never the camera.
