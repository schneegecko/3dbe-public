# BUILD-PROMPT: build a new blockout from an idea (10, 15, 20 or 30 seconds)

You are the user's own coding agent (Claude Code or any other). The user typed an idea on the start screen and pressed "Build my video". Your job is to turn that idea into a finished three.js blockout that opens in the editor. Read this file to the end before you write anything. All paths are relative to the repository root (the folder that holds this file); run every command from there.

**The take length** is `seconds` in `projects/<id>/idea.json` (10, 15, 20 or 30; older projects have none and mean 30). The starting page already carries it as `TAKE` in its first lines and fits the take to it. Wherever this file says "30 s" or "the take", read "the take length". Plan the story for that length: a 10 s take has 2 or 3 beats, 15 s has 3 to 5, 20 s has 4 to 6, 30 s has 6 to 9. Do not change `TAKE`.

## 1. The goal and the end result

**The result is one file: `projects/<id>/index.html`.** It is a one-take three.js "blockout" of the take length (see above, 30 s in the examples below): a grey clay world with simple, true-size, true-colour stand-ins for the people, animals and vehicles (the pill method), filmed by one continuous camera that flies from one staged moment to the next. It is not the final video. It is the camera and staging reference that Seedance 2.5 later turns into the real footage, so what matters is **what the camera sees and when**: who is in frame, how big, from what angle, moving how.

It is finished when all of this is true:

1. `projects/<id>/index.html?editor=1&project=<id>` opens in the blockout editor with no console errors, shows your scenes in the Scenes tab, and the camera can be edited there.
2. `PAGE=projects/<id>/index.html node render.mjs stills ...` renders it, also in the flat looks used for Seedance (`NEUTRAL=1`, `SKETCH=1`, `STYLE=sketch`).
3. It tells the user's idea in clear moments (6 to 9 for 30 s, fewer for shorter takes, see above), each with one subject big in the frame, in one take with no cuts, exactly as long as the take length (30.00 s for 30).
4. `node check.mjs projects/<id>/index.html` passes, and you have looked at the stills yourself (section 7).
5. `projects/<id>/project.json` says `"built": true` and there is a `projects/<id>/thumb.png` (section 9). That is what makes the start screen say "Ready, open it".

What you must not do: start any paid service, call Tein or Seedance, render the MP4, push or publish anything, or put a key, an email address or a machine-specific path into a file. This job ends at the blockout. The Seedance prompt and the draft are a different step (`DRAFT-FLOW.md`), started by the user from the editor.

## 2. What you were given

- `projects/<id>/idea.json`: `{ idea, styles, seconds }`. `idea` is the user's own words. `styles` are the chips they picked (section 5.1).
- `projects/<id>/index.html`: **your starting point.** It is an exact copy of the reference project (Street POV, `index.html` in the root) with its paths already pointed two folders up (`../../deps/three.module.js`, `../../editor.js`) and its storage name set to `<id>`. It already opens in the editor and renders. You rewrite its scene; you keep its machinery. If that file is missing, make it: copy `index.html`, then change exactly these four things: the import map to `"../../deps/three.module.js"`, `import('./editor.js?v='` to `import('../../editor.js?v='`, the start-screen branch (`import('./start.js...')`) to `location.replace('../../index.html')`, and the default in `const PRJ = ... : 'street-pov'` to `'<id>'`.
- `index.html` in the root: the reference. **Never edit it.** Read it; that is how you learn the building blocks. Line numbers below are the same in your copy before you start editing.
- `render.mjs` (stills and video through headless Chrome), `check.mjs` (numeric checks), `editor.js` (the editor; do not edit).

Keep a backup before each big step: `cp projects/<id>/index.html projects/<id>/backup-1.html` (then `-2`, `-3`). When a step breaks the page, go back to the last backup instead of patching blind.

## 2a. Report your progress (required)

The user watches a "building" page while you work. It shows only what you write into the project folder, so keep these three things up to date. They are small; do them every time.

**`projects/<id>/progress.json`**: rewrite the whole file when you start a phase, when you finish one, and whenever something worth saying happens (at least every few minutes).

```json
{
  "phase": 3,
  "title": "Build the world",
  "done": ["Read the guide", "Plan the beats"],
  "doing": "Building the farmhouse porch and the field",
  "percent": 35,
  "note": "The porch and the dirt road are in. Next: the field with the crop circle.",
  "started": "2026-01-01T10:00:00.000Z",
  "updated": "2026-01-01T10:12:30.000Z"
}
```

- `phase` is 1 to 7 and `title` is its name, exactly these seven: **1 Read the guide, 2 Plan the beats, 3 Build the world, 4 Add the cast, 5 Stage the actions, 6 Lay the camera, 7 Check the stills.** (Clearing the stage, section 5.2, belongs to phase 3.)
- `percent`: your honest estimate of the whole job, 0 to 99. Rough guide at the start of each phase: 3, 8, 15, 40, 55, 70, 85. Never write 100; "built": true in `project.json` is what says done.
- `note`: one or two plain sentences for a person who does not read code: what now exists and what comes next. No file names, no jargon.
- `started` stays the same from your first write; `updated` is the current time.
- Write it first thing (phase 1), before you read anything else, so the page leaves "waiting".

**`projects/<id>/beats.json`**: write it at the end of phase 2 and keep it true if the plan changes.

```json
[
  { "name": "The farmer points at the sky", "time": 2.5, "what": "He walks up to the lens, stops and raises his arm." },
  { "name": "The dog barks at the light", "time": 7.0, "what": "Low beside the dog; a glow passes over the yard." }
]
```

`time` is the playback second where the beat's key moment lands (your plan at first, the real number from `check.mjs` later).

**`projects/<id>/stills/`**: render every still you make into this one folder, so the user sees the picture grow: `PAGE=projects/<id>/index.html node render.mjs stills projects/<id>/stills 12.4` writes `t012.40.png` (seconds with two decimals, padded to six characters: `t${s.toFixed(2).padStart(6,'0')}.png`). Render at least one still at the end of phases 3, 4, 5 and 6 (pick the moment that shows the newest work), not only in the final check. Other looks go to their own folders (`stills-neutral`). Do not delete this folder when you finish.

## 3. A guided tour of the reference file

One file, one `<script type="module">`, about 920 long lines. Everything is a pure function of time: `renderAt(pt)` draws playback second `pt` and must give the same picture every time, in any order. Nothing may carry state from one frame to the next.

Three clocks, do not mix them up:
- **scene time `tl`**: seconds since one staged action started.
- **story time `t`**: seconds on the story timeline (all scenes and the travel between them, at real speed). Ends at `STORY_END`.
- **playback time `pt`**: seconds of the finished clip, 0 to the take length, after slow motion and the fit. `storyOf(pt)` and `playOf(t)` convert.

| Lines | What lives there | Names to search for |
|---|---|---|
| 8-24 | Size, renderer, scene, fog, camera, the seeded random (`rnd`, `rr(a, b)`). Never use `Math.random()`. | `rnd`, `rr` |
| 25-30 | Clay materials and two helpers: `box(w, h, d, mat)`, `put(mesh, x, y, z, parent)`. | `clay`, `M`, `box`, `put` |
| 32-64 | Facade and billboard textures, the sky dome, the hemisphere light and the sun. | `facadeTex`, `billboardTex`, `sun` |
| 66-129 | **The avenue**: constants (`AVE`, `WALK`, `ZMIN`, `ZMAX`, `CROSS` = cross streets), ground, sidewalks, lane marks, crosswalks, `building()`, `tree()`, `lamp()`, parked cars, signal poles. | `building`, `tree`, `lamp`, `CROSS` |
| 131-162 | **The valley**: noise (`fbm`), `riverX(z)`, `terrain(x, z)` (the height of the ground anywhere), the terrain mesh, the river ribbon, the forest and rocks as instanced meshes. | `terrain`, `riverX`, `fbm` |
| 163-175 | **The towers**: `crazyTower()`, the ring, sky bridges. | `crazyTower` |
| 176-193 | **Quay and sea**: `QUAY`, the sea surface, the sea floor (`seaY`), rocks, kelp, a boat, the bubbles used under water. | `QUAY`, `seaY`, `bub` |
| 195-213 | `makeCar(hex, taxi, len, cop)` (front is local -z), the looping traffic, the red hero car. | `makeCar`, `traffic` |
| 215-264 | **Cast builders.** `part()` adds one clay piece to a group. `mkPerson(height, hex, {dress, hair})` (head, hair, torso, arms, legs; front is +z), `mkQuad(len, r, hex, {leg, tail, ears, lift})` for any four-legged animal, `mkFish(len, r, hex, {dorsal})`, `bird(hex)` (wings in `userData.w`), `pill(h, r, hex)` (a person when 1.2 m or taller, else a striped capsule), `lying()`, `board()`, `wheelPair()`. `addWalker(root, pos(t))` and `lin()` make background people who walk a line. `gy(x, z)` = ground height for feet. | `mkPerson`, `mkQuad`, `mkFish`, `bird`, `pill`, `addWalker`, `gy` |
| 265-289 | **The cast**: background crowds (hikers, 130 walkers, dog walkers, dancers, cyclists) and the set-piece actors (squirrel, bear, eagle, snowboarder, skater, woman, cat, cars, shark, whale ...). | `sq`, `bear`, `woman`, `cat`, `skater` |
| 291-326 | **Staging helpers.** `frame(O, yaw)` makes a local frame at ground point `O`: `F.L(right, up, forward)` gives a world point, `F.G(right, heightAboveGround, forward)` the same but sitting on the real ground. `faceTo(obj, pos, lookAtPoint)` for +z-front things, `carTo()` for cars, `ballis(p0, velocity, tau)` = real gravity (`G9 = 9.8`). `SET` = every set-piece object (hidden unless its action shows it). | `frame`, `faceTo`, `carTo`, `ballis`, `SET` |
| 327-400 | **`SH`: the staged actions.** One entry per action: `{ d: seconds, name, run(s, tl, F) }`. `run` places the actors for scene time `tl` (`s = tl / d`) inside frame `F` and returns `{ show: [objects to make visible], ... }`. Only `show` and `hide` are used from the return value; the `cam`/`look`/`fov` fields there are leftovers from an older version. | `SH`, `run(s, tl, Fx)` |
| 401-444 | Set dressing built where the camera passes: the alley, the restaurant with the pasta eater, extra forest, the office with the waving man. | `PASTA`, `OFFICE` |
| 445-512 | The **old route** `WP` and its helpers (`routeCurve`, `mono`, `camAt`, `headingAt`). Today it is only used to decide **where each action stands**: `ACTS` puts action `k` at the point and heading the old route had at time `tk`. Then four blocks move some of them by hand (507-511). | `WP`, `ACTS`, `actOf` |
| 514-521 | `placeActors(t)`: hides the whole `SET`, then runs every action whose time window contains `t`. | `placeActors` |
| 524-539 | **`SCN`: how the camera films each action.** `keys: [[scene time, right, height, forward], ...]` are camera positions in the action's own frame; `watch: [[object, height above its origin]]` is what the lens holds (two entries + `sw` = switch from the first to the second at scene time `sw`); `fov`, optional `fovFn(tl)`, optional `watchFn(tl)` for a computed look point; `abs: true` = heights measured from the frame origin, not from the ground. | `SCN`, `watch`, `fovFn` |
| 541-565 | **The timeline.** `ORDER = [[k, gap], ...]` plays the scenes in that order; `gap` is the travel time after scene `k`. `TRAVEL[k] = [[fraction of the gap, x, y, z], ...]` are world points the camera flies through during that gap. `CHASE` is a hand-made camera path for the car scene. The loop at 549-556 gives every scene its start time and collects all camera points into `WP3`, then `WP2`; `STORY_END` is the last one. | `ORDER`, `TRAVEL`, `CHASE`, `WP2`, `STORY_END` |
| 566-577 | `buildRoute(W)`: a centripetal Catmull-Rom curve through the points, measured by arc length, with **monotone cubic timing** so speed is continuous and the camera reaches each point at its time. `R2` is the route. | `buildRoute`, `R2.camAt` |
| 579-589 | `lookTarget(t)`: what the lens aims at. Default: a point further along the route. Near a scene it blends to the scene's subject (weight rises 0.7 s before the first key and falls 0.7 s after the last) and to the scene's lens angle. | `lookTarget` |
| 590-615 | **The bake.** Aim and lens sampled every 0.1 s, smoothed, with a **turn cap** (6 degrees per 0.1 s). Then the final track at **60 Hz**: position, aim, lens, a little banking roll, each **low-pass filtered** (`gauss`), and the position clamped so it is never under the ground (line 608). `bakedAt(t)` reads it. | `LK`, `MAXK`, `gauss`, `SP`, `SD`, `SF`, `SR`, `bakedAt` |
| 616-702 | **Editor layers, do not change:** camera keys (`OVR`, `window.camKeys`), subject tracking (`TRK`, `subjAt`, `subjVis`), base keys / pace / layers (`window.proj`), `poseAt(t)` = the final camera. The one thing here that is yours: **`SUBJ`** (line 639), the table of trackable subjects by name. | `SUBJ`, `poseAt` |
| 703-728 | `updateShots(t)`: places the actors, then sets the real camera. `updateWorld(t)`: everything that moves all the time (walkers, cyclists, traffic, the office man, the pasta arm) and `dodge()`, which pushes background people and cars off the camera's path so the lens never goes through them. | `updateShots`, `updateWorld`, `dodge` |
| 729-734 | **Slow motion.** `SLOWMO = [[story time, how slow 0..1, width s], ...]`; `rateAt` turns it into a speed curve; `STORY`/`PLAY_TOTAL`/`storyAt` stretch the story by it. | `SLOWMO`, `rateAt` |
| 735-759 | The speed layer (editor speed blocks) and the **30 s fit**: whatever the story length, the take is squeezed or stretched to exactly the take length `TAKE` (`window.DUR`). Do not change. | `buildSpeed`, `storyOf`, `playOf` |
| 760-773 | `prepAt(pt)`: one frame = `updateWorld` + `updateShots` + fog, sky, sun and shadow following the camera, and the underwater switch. `renderAt(pt)` draws it. | `prepAt`, `renderAt` |
| 774-812 | **View styles** `STY`: normal, neutral (flat grey, subjects keep their colour: the Seedance look), sketch, depth, plus the editor's map and workspace looks. `keep` (line 778) = the objects that keep their own colours. | `STY`, `keep` |
| 813-817 | **The editor contract**: `window.renderAt`, `window.DUR`, `window.SCNDBG()` (the scenes list), `window.POV` (everything the editor calls), `window.boardReady = true`, and the three ways the page starts (`?t=` one frame for the renderer, `?editor=1` the editor, otherwise the plain player). | `window.POV`, `SCNDBG`, `boardReady` |
| 818-916 | The plain preview player. Do not change. | |

`render.mjs`: `node render.mjs stills OUTDIR 0 5 10` writes `t000.00.png`, `t005.00.png` ... and prints the camera for each; `node render.mjs video OUT.mp4 24` renders the clip (not part of this job). `PAGE=projects/<id>/index.html` picks your page; with it, the camera project is `projects/<id>/editor-project.json` (if the user has made one), never Street POV's.

## 4. The rules, and why each one exists

These come from the owner's feedback on this project. Every one was learned from a version that failed. Check each before you call it done.

| # | Rule | Why |
|---|---|---|
| 1 | **One continuous take. No cuts, no teleporting camera.** | The blockout is one reference video; the editor and Seedance both treat it as one camera move. A cut cannot be edited as a move. |
| 2 | **Each key moment has one subject, big, near the centre, in focus.** A person should fill at least a third of the frame height at their moment; the lens passes within 1 to 4 m. | The first versions were a fly-through with tiny subjects: "we need KEY actions that the camera focuses on". If you cannot say what a still shows in five words, it failed. |
| 3 | **Low, ultra-wide angles** (lens 90 to 120 degrees, camera 0.2 to 1.2 m above the ground, looking slightly up), then tighten (40 to 70) for a detail. | The look being matched: a handheld wide lens near the ground, things passing right over it. "crazy camera angles and camera width like wide angle; the lens can be wide, then zoom in, then dolly". |
| 4 | **The camera follows the subject.** It looks at the action before it starts, holds it through the key moment, then lets go. | "the camera is not good": it looked along its path while the action happened beside it. |
| 5 | **Something happens every few seconds.** Between two key moments (never more than about 4 s apart) the lens passes background life: people, traffic, animals, things in windows. | "things need to happen in every frame; contextual, random everyday action". Dead travel reads as a loading screen. |
| 6 | **Real physics.** Anything in the air follows `ballis()` with `g = 9.8`. Feet and wheels touch the ground (`gy`), nothing sinks or hovers. Speeds in m/s: walking 1.3, jogging 3, bike or skateboard 6 to 9, car 8 to 25. Movers face the way they move. | "it is defying physics and glitches a lot". |
| 7 | **Nothing passes through anything.** Not people through people, not cars through cars, not the camera through a wall, a tree, a person or the ground (0.3 m clearance). | Same feedback. Seedance copies interpenetration as melting. |
| 8 | **No popping.** Actors enter from out of frame or from behind something, already moving; they leave the same way. | A subject that appears from nothing in view is the most visible glitch there is. |
| 9 | **Smooth camera.** No turn faster than 4 degrees per frame at 24 fps, no jitter, no sudden speed change. A whip is allowed only as a designed transition between two places. | Jitter survives into the generated video and cannot be edited out. |
| 10 | **Slow motion on the key moments** (2 to 5 of them), real speed between. | That is what makes a key moment readable in a 30 s take. |
| 11 | **Stylised but contextual shapes, true colours.** People have a head, hair, arms and legs; animals look like the animal; a car is a car. The world is grey clay; subjects carry the colour (the red dress, the yellow taxi). | Plain capsules did not read: the model could not tell a cat from a child. Colour is how Seedance keeps subjects apart. |
| 12 | **No grid, no helper lines, no text, no labels in the picture.** | The picture is the reference video. |
| 13 | **A route through different places.** Turn corners, change height, go inside, come out. Do not fly a straight line. | "you need to navigate through different streets, don't just go straight". |
| 14 | **Realistic scale.** Door 2.1 m, storey 3.3 m, car 4.6 m long, adult 1.6 to 1.9 m, table 0.75 m, street lane 3.5 m. | The camera heights and lens angles only mean something at true scale. |
| 15 | **Deterministic.** Use `rnd()`/`rr()`, never `Math.random()` or `Date`. Position everything from `t`. | The renderer draws frames one by one; the editor scrubs. |

## 5. The method

Work in this order. After every step: reload the page (or run one still) and fix errors before going on. Small steps that always run beat one big rewrite.

### 5.1 Plan on paper first: 6 to 9 beats

Write the plan into `projects/<id>/PLAN.md` before any code. When it is settled, write the same beats to `beats.json` (section 2a). One line per beat:

`# | story time | place | the ONE action | who (shape, colour, size) | camera (height, lens, how it moves) | slow motion?`

- Turn the idea into things a camera can see. "Someone talking about aliens" is not a talking head for 30 s: it is a man on a porch pointing up, a neighbour's dog barking at the sky, a hand-drawn sign, a satellite dish turning, lights passing over a field, a crowd looking up, and the thing itself for one second at the end. Each beat shows the idea from a new side.
- Give every beat a different place or a different angle on it, and plan how the camera travels from one to the next (around a corner, over a fence, through a window, up and over a roof).
- Budget the time: about 2 to 3 s per beat and 0.5 to 2 s of travel between. The story should total **0.8 to 1.07 times the take length** including the slow motion (section 5.7), for 30 s that is 24 to 32 s, for 15 s 12 to 16 s; the page then fits it to the take length.
- Read the style chips as direction:

| Chip | Camera | Staging |
|---|---|---|
| Handheld POV | chest or ground height, 100 to 120 degree lens, a little sway, things pass close | everyday action coming at the lens |
| Cinematic | slower, lower turn rate, lens 35 to 60 for the key moments, one dolly-zoom at most | fewer beats (6), longer holds |
| Documentary | eye height 1.5 m, lens 60 to 80, holds on a person, slow push-ins, looks at hands and objects | people doing ordinary things, one talking to the lens |
| Action | fast travel, low, 110 to 120, roll in the turns, 3 or more slow-motion moments | jumps, crashes, chases with real ballistics |
| Calm | slow glide, long holds, no roll, at most one slow-motion moment | few movers, wide places |
| Night | dark sky and fog colour, weak sun, lit windows and lamps (emissive materials, a few `PointLight`s) | silhouettes against light |

### 5.2 Clear the stage (keep the machinery)

Your copy still contains the whole Street POV scene. Remove the scene, keep the system. Do it in this order and reload after each number; the list is in the order that keeps the page running.

1. **Worlds you do not need** (lines 66-193, 401-444): delete what the idea does not use. Keep `smooth`, `hash2`, `noise2`, `fbm`, `gy` and a ground function. If you delete the valley, replace `terrain` with your own ground height (flat: `const terrain = () => 0;`) because `gy`, `frame().G` and the camera clamp call it. If you delete the sea, keep `bub`, `QUAY` (set it far away: `const QUAY = -1e6;`) and `seaMat` or remove their uses in `prepAt` and `STY` too.
2. **The cast** (265-289, 302-310): delete the actors you do not need and their entries in `SET`. Keep `SET`, `walkers`, `cyc`, `traffic` as arrays (empty is fine): `placeActors`, `updateWorld` and `STY` loop over them.
3. **Actions**: empty `SH` down to your own entries (5.4). Remove the props tied to old actions (`run3`, `dump9`, `ramp`, `donut`, `corner`, lines 311-321).
4. **Where actions stand**: replace the old route (`WP` ... `TOTAL`, 448-502) and `ACTS` with its four fix-up blocks (504-512) by the explicit form in 5.4. Keep `actOf`.
5. **Scene-specific leftovers. Each of these will throw or misbehave if you forget it:**
   - `placeActors` (516-521): remove `chute.visible`, the `k === 1 ? 2.0 : 0.5` special case and the two extra calls `run(7, ...)`, `run(9, ...)`.
   - the timeline loop (549-562): remove the `k === 9` and `k === 7` branches, the `pasta` and `office` blocks (560-561) and the line that extends the path after scene 10 (562); in its place extend after **your last** scene.
   - `lookTarget` (579-589): remove `'impact'`, the `near` special case for scenes 4 and 6 (use `near = 1`), and the two lines that only apply on the old avenue (`cam.z < 336 && cam.z > QUAY + 4`).
   - the turn cap (596): it looks up scene `k === 4` and crashes without it. Replace the lookup with a flag: `const cap = SCN.some((q) => q.whip && tk > q.wa + 0.7 && tk < q.wb + 0.2) ? THREE.MathUtils.degToRad(28) : MAXK;` and put `whip: true` only on a scene where the subject passes right over the lens.
   - the ground clamp (608): make it `p.y = Math.max(p.y, gy(p.x, p.z) + 0.25)` for your ground.
   - `SUBJ` (639): your subjects (5.3).
   - `updateShots` (703-713): remove the donut block and the last block that glues `fishEnd` to the camera; remove the `REL0`/`FOV0` line (728) but keep `updateWorld(0); updateShots(0);` there.
   - `updateWorld` (716-726): remove the office man and the pasta arm; keep the loops and `dodge`.
   - `SLOWMO` (730): your own entries (5.7).
   - `prepAt` (762-772): if there is no sea, `const under = false;`.
   - `STY` `keep` (778): keep `SET`, walkers, cyclists, traffic; remove `redCar`, `bus` if you deleted them.
   - `window.SCNDBG` (813): see 5.8.
6. Run `node check.mjs projects/<id>/index.html` now. It must load without page errors before you add your own scene. A page that never becomes ready almost always means a name from the list above is still used somewhere: search for it.

### 5.3 Build the places and the cast

- Build only what the camera will see, where it will see it. A street needs the two facades the route passes, not a city. Give each beat a recognisable place made of a few true-size pieces (`box`, `put`, `building`, `tree`, `lamp`, cylinders, a `PointLight` for a lit room).
- Keep the world grey (`M.*`, `clay('#b4b5b9')`). Colour goes on subjects and on the one or two things a beat is about.
- Cast: `mkPerson(1.72, '#e3261f', { dress: true, hair: '#d9c08a' })`, `mkQuad(0.6, 0.13, '#f1f1ef', { leg: 0.2, tail: 'long', ears: 'point' })` (a cat), `mkFish`, `bird`, `makeCar`. Build anything else from `part()` pieces the same way those functions do: a few spheres, capsules and boxes that give the right silhouette. Give people what the beat needs (an arm group you can rotate to point or wave, a hat, a sign in the hand).
- Add each actor to the scene (`scene.add`) and to `SET`. List every subject the user might want to follow in `SUBJ` with a plain name: `const SUBJ = { 'Farmer': farmer, 'Dog': dog, 'Saucer': saucer };`. Those names appear in the editor.
- Background life (rule 5): `addWalker(pill(rr(1.55, 1.9), 0.2, COL.x[i % 7]), lin(x, z, vx, vz))` for people walking a line; `updateWorld` moves them and `dodge` keeps them off the lens.

### 5.4 Stage each action in its own local frame

An action is staged where it happens, in metres and seconds, as if the camera did not exist. That is what makes the physics read right.

```js
// where each action stands: origin on the ground + which way "forward" points (yaw 0 = toward -z)
const mkAct = (k, x, z, yaw = 0) => { const O = [x, gy(x, z), z], F = frame(O, yaw); return { k, O, yaw, F, FA: F, t0: 0, tk: 0 }; };
const ACTS = [mkAct(0, 4, -12, 0.4), mkAct(1, -20, -40, Math.PI / 2) /* one per SH entry, k = its index in SH */];
```

In a frame, `F.G(right, height, forward)` is a point on the real ground. Write each `SH[k].run(s, tl, Fx)` with `const F = Fx;` and:
- positions as functions of `tl` only: walking `forward = f0 - 1.3 * tl`; a jump `ballis(p0, v, tau)`; a fall `h = h0 - 4.9 * tau * tau`;
- `faceTo(obj, pos, pointAhead)` so it faces where it goes;
- `return { show: [the objects of this action] }`.

The action's window is `tl` from -1.3 to `d + 0.5` (see `placeActors`), so make the first and last positions sit out of frame or behind something (rule 8).

**Worked example: one beat of the reference, and the same beat re-made.** In Street POV, beat 7 is "a woman strides over the lens". Four small pieces make it:

```js
// 1) the actor (line 280)
woman = mkPerson(1.72, '#f4f4f2', { dress: true, hair: '#d9c08a' })

// 2) the action, SH[6] (line 369): she walks 1.5 m/s toward the origin, 0.42 m to the right of it, feet on the ground, a 4 cm bob
{ d: 2.4, name: 'a woman strides over the lens', run(s, tl, Fx) { const F = Fx, f = 3.0 - 1.5 * tl;
    const p = F.G(0.42, Math.abs(Math.sin(tl * 5.6)) * 0.04, f); faceTo(woman, p, F.G(0.42, 0, f - 1));
    return { show: [woman] }; } },

// 3) how the camera films it, in SCN (line 530): the lens sits 22 cm above the ground, slides 6 m along her path while she comes the other way, and holds her at chest height (1.45 m) with a 108 degree lens
{ k: 6, keys: [[0.0, 0.1, 0.22, -4], [2.0, 0.1, 0.22, 2.0], [2.6, 0.1, 0.3, 4]], watch: [[woman, 1.45]], fov: 108 },

// 4) the key moment in slow motion (line 730): 1.2 s into the scene, time runs at 22 % for about half a second
[actOf(6).t0 + 1.2, 0.78, 0.5]
```

The same beat re-made for "someone talking about aliens": a farmer walks up to the lens, stops and points at the sky. Same four pieces, new content:

```js
// 1) the actor: a person with one arm you can raise
const farmer = mkPerson(1.8, '#8a5a2b', { hair: '#c9c9c9' }); const farmerArm = new THREE.Group(); farmerArm.position.set(0.31, 1.33, 0);
part(farmerArm, 'cap', '#8a5a2b', 0.06, 0.2, 0.06, 0, 0.3, 0); part(farmerArm, 'sph', SKIN, 0.07, 0.07, 0.07, 0, 0.6, 0); farmer.add(farmerArm); scene.add(farmer); SET.push(farmer);

// 2) the action: he walks 3 m at 1.3 m/s (2.3 s), stops 1.2 m in front of the origin, then raises the arm over 0.6 s. Nothing teleports: position and arm angle are continuous in tl.
{ d: 4.2, name: 'the farmer points at the sky', run(s, tl, Fx) { const F = Fx, walk = cl(tl / 2.3), f = 4.2 - 3.0 * walk, moving = tl > 0 && tl < 2.3;
    const p = F.G(0.3, moving ? Math.abs(Math.sin(tl * 5.6)) * 0.04 : 0, f); faceTo(farmer, p, F.G(0.3, 0, f - 1));
    farmerArm.rotation.x = -2.6 * smoothstep((tl - 2.5) / 0.6);            // down at his side, then up and slightly forward
    return { show: [farmer] }; } },

// 3) the camera: starts low and to the side while he walks, ends close at 0.9 m looking up at his face and the raised arm; the lens tightens from 100 to 62 as he stops (Documentary: a slow push-in)
{ k: 0, keys: [[0.0, -1.6, 0.5, -2.5], [2.3, -0.5, 0.8, -0.3], [4.0, -0.2, 0.9, 0.2]], watch: [[farmer, 1.55]], fov: 100, fovFn: (tl) => 100 - 38 * smoothstep((tl - 1.6) / 1.4) },

// 4) slow motion on the moment the arm reaches the top
[actOf(0).t0 + 3.0, 0.6, 0.5]
```

and one line each in `ACTS` (`mkAct(0, x, z, yaw)`), `ORDER` (`[0, 1.4]`) and `SUBJ` (`'Farmer': farmer`). Every beat is these same pieces.

### 5.5 Film each action: scene keys and watch targets

For each action add one `SCN` entry (fields in the tour, lines 524-539).
- **Keys** are camera positions in the action's frame `[scene time, right, height, forward]`. Two to four keys. The first key is where the camera arrives, the last where it leaves, so place them on the side the camera comes from and goes to. Forward is where the frame points; a subject walking toward the origin from `forward = +4` is met by a camera at negative or small forward values looking up the frame.
- **Watch** is the subject and the height on it to aim at (a face 1.5, a dog 0.3, a car 0.8). For two subjects in one scene give two entries and `sw`.
- **Lens**: wide (95 to 120) when something passes close or the place matters; 40 to 70 to isolate a face or an object. Change it inside a scene with `fovFn(tl)`.
- Keep the camera 1 to 4 m from the subject at the key moment (rule 2) and out of its path unless it is meant to pass over the lens (then set `whip: true`).

### 5.6 Lay the route through the scenes

`ORDER = [[k, gap], ...]` lists the scenes in story order with the travel time after each. `TRAVEL[k]` gives the world points to fly through during that gap as `[fraction, x, y, z]`: use them to go **around** things (rule 7) and to make the journey itself worth watching (rule 13): rise over a roof, drop to the ground, pass through a doorway, skim a table.
- Travel speed: under about 12 m/s near the ground and near people, faster only high up or on a designed whip. `gap` = distance / speed.
- Leave a scene in the direction its last key was moving and arrive at the next from the side its first key expects; a hairpin between two keys is what makes the camera swing.
- After the last scene, extend the path a little in the same direction so the take ends moving, not frozen.

### 5.7 Slow motion and the fit to the take length

- `SLOWMO = [[actOf(k).t0 + keyMomentSceneTime, amount, width], ...]`: `amount` 0.5 to 0.8 (0.8 = time runs at 20 %), `width` 0.35 to 0.6 s. Two to five entries, on the frames you would pick as the poster of each beat.
- The page fits the whole story to the take length (`TAKE`). `check.mjs` prints the story length, the length with slow motion and the resulting base speed. Aim for a base speed between **0.85x and 1.2x**: above that, walking people look hurried (rule 6); below it, everything drags. Fix it with the gaps in `ORDER` or by dropping a beat, not by changing the fit.

### 5.8 Keep the editor contract

- `window.SCNDBG` must return your scenes with a subject name from `SUBJ` each: `window.SCNDBG = () => SCN.filter((q) => q.wa > -50).map((q) => ({ name: q.name || SH[q.k].name, from: q.wa, to: q.wb, subj: q.subj || null }));` and give each `SCN` entry `subj: 'Farmer'`. The editor shows these in the Scenes tab with Go to and Track.
- Do not rename or remove anything in `window.POV`, `window.renderAt`, `window.DUR`, `window.camKeys`, `window.speedKeys`, `window.trackKeys`, `window.proj`, `window.loadProject`, `window.viewStyle`, `window.boardReady`.
- Everything that should keep its colour in the neutral look must be in `SET` (or the walkers / cyclists / traffic lists).

## 6. What not to do (lessons from this project)

- **A fly-through with tiny subjects.** The first build flew one long path past everything; nothing was big enough to matter. Stage the moment first, then bring the camera to it.
- **The camera chasing everything.** Actors glued to the camera, or a camera that whips to every passer-by, both read as fake. Actors follow their own paths; the camera has 6 to 9 things it looks at and looks ahead in between.
- **Hardcoded clutter.** Hundreds of random objects scattered "for richness" hide the subject and slow the page. Dress the places the route passes, at the moments it passes.
- **Copying Street POV's story.** It is the reference for how, not what. No bear, taxi crash or shark unless the idea asks for it.
- **Fixing a bad shot with the camera only.** If the subject is small, move the action closer to where the camera can be; do not just zoom.
- **Polishing the look.** No textures, reflections, particles or post effects. Seedance makes the picture; the blockout must only be unambiguous. The same goes for words: this job writes no Seedance prompt, and a later prompt should describe real footage, never "3D render" or "CGI".
- **Declaring it done from the code.** Only the stills and the numbers show what the camera sees.

## 7. Verify (repeat until clean)

Run from the repository root. Needs `npm install` once and Google Chrome (or `CHROME_PATH`).

1. **Numbers:** `node check.mjs projects/<id>/index.html`
   It must end with "All hard checks passed". It fails on: a page error or missing file, a take that is not 30.00 s, any camera turn over 4 degrees per frame, an empty scenes list, a scene whose subject is never in the frame. Read the warnings too: a subject far from the centre or small in frame (rule 2), base speed outside 0.75x to 1.3x (rule 6), the lowest camera height, and the biggest camera jumps with their times (a jump in "change of camera move between frames" is a teleport: rule 1).
2. **Pictures, 8 stills:** take the middle of each scene from the check output (the `from`-`to` playback seconds it prints) plus second 0 and second 29.5:
   `PAGE=projects/<id>/index.html node render.mjs stills projects/<id>/stills 0 3.2 7.5 11 15 19 23.5 29.5`
   Open every PNG and look at it. For each one answer: what is the subject, is it at least a third of the frame height, is it near the centre, does the place read, is anything passing through anything, is anything floating or sunk, is the horizon sensible. Write one line per still into `projects/<id>/PLAN.md` under "Checked".
3. **Around each key moment:** three more stills at -0.4 s, 0 and +0.4 s of every slow-motion moment. The subject must move a believable distance between them and must not pop in or out.
4. **The Seedance look:** `PAGE=projects/<id>/index.html NEUTRAL=1 node render.mjs stills projects/<id>/stills-neutral 3.2 15 23.5`. Subjects must still stand out in colour against the grey world.
5. **In the editor:** open `http://localhost:5811/projects/<id>/index.html?editor=1&project=<id>` (with `npm start` running), press Play once, read the console: no errors; the Scenes tab lists your beats and "Go to" lands on each.
6. Fix what you found, back up, and run 1 to 5 again. Do not stop at the first clean check: the stills decide.

## 8. If something breaks

- **Black page / never ready:** open the page in a browser and read the first console error; it names the line. Most often: a deleted name still used (section 5.2), or an `SCN` entry whose `k` has no entry in `ACTS` or `ORDER`.
- **Camera spins or snaps:** two camera keys too close in time and far apart in space, a look target at the camera's own position, or a scene key behind the previous scene's exit. Space the keys, add a `TRAVEL` point.
- **Camera under the ground or inside a wall:** raise the key heights, add a `TRAVEL` point around the obstacle; the clamp only knows the ground, not walls.
- **Subject out of frame at its moment:** the camera keys are on the wrong side of the frame (check the sign of `forward`), or the scene starts before the actor has arrived.
- **Everything looks fast or slow:** base speed (5.7).

## 9. Output contract

When, and only when, section 7 is clean:

1. `projects/<id>/index.html`: the finished page (the only file the app needs).
2. `projects/<id>/thumb.png`: copy your best still (a key moment with the subject big): `cp projects/<id>/stills/t015.00.png projects/<id>/thumb.png`.
3. `projects/<id>/project.json`: keep every field that is there and set `"built": true`; you may improve `"name"` (2 to 4 words, the user sees it in Recent projects). Example: `{ "v": 1, "id": "<id>", "name": "Aliens over the farm", "scene": "own", "page": "index.html", "built": true, "created": "...", "pageCreated": "..." }`.
4. `projects/<id>/PLAN.md`: the beat plan and the "Checked" lines.
5. `projects/<id>/cast.json`: one entry per subject, with exactly the names the editor shows (the `subj` of each scene), so the draft page can fill in each character's description and draw a picture of it: `[{ "name": "Farmer", "kind": "person", "look": "man in his sixties, lean, grey stubble, faded blue overalls, straw hat" }, { "name": "Dog", "kind": "animal", "look": "border collie, black and white" }, { "name": "UFO", "kind": "object", "look": "silver disc, brushed metal, ring of white lights" }]`. `kind` is `person`, `animal` or `object`; `look` is one line of plain words (people: age, build, hair, clothes, colours; animals: species, colour; objects: what it is, colour, material). No names of real people.
6. Leave `idea.json` as it is. Do not create `editor-project.json`: that file belongs to the user's camera edits in the editor. Keep `progress.json`, `beats.json` and the `stills` folder (the building page shows them); set the last `progress.json` to phase 7 with a closing note. You may delete your `backup-*.html` files.

The start screen polls the local helper; as soon as `"built": true` is saved the user sees "Ready, open it" and the project in Recent projects with your thumbnail.

Then tell the user, in plain words: the beats you built (one line each with its time), what you checked (the check result and which stills you looked at), anything that is not as good as it should be, and that they can now open it in the editor to direct the camera.

## Characters are pills (default) — write every gesture
The blockout draws people and animals as plain pills (no arms, hands or face), because Seedance copies whatever figure it sees. So in beats.json, each beat's "what" must spell out the body action in words, with sides and timing: e.g. "raises both hands to chest height and draws a round disc in the air", "taps the blue photo twice with his right index finger", "lifts the cap off with his right hand and sets it on the dog's head". These lines go straight into the Seedance prompt. Give each person and animal a distinct pill colour and say which colour is who in cast.json.
