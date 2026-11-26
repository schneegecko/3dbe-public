# 3DBE headless: let an agent build your blockout

"Headless" means an agent works with 3DBE without clicking through the editor. It can make a "Build my video" project, start
the build, watch it, look at the stills, read the camera project, render the blockout video and prepare a draft with its price.

There are two ways in:

| Way | For | How it talks to 3DBE |
|---|---|---|
| **MCP server** | Claude Code (and any other MCP client) | `tools/mcp/3dbe-mcp.mjs`, started by Claude Code over stdio |
| **HTTP API** | any agent or script on the same computer | the local helper on `http://127.0.0.1:5812` |

Both have the same rights: **build, never money.** Nothing here can generate a paid video, switch on paid sending, touch an API
key, sign in or out of a provider, or delete a project. Paid generation stays with you in the editor (see the last section).

3DBE must be running for both: `node serve.mjs` in the 3DBE folder, or double-click **Start 3DBE.cmd** in the portable folder.
Without it every tool answers "3DBE is not running" and says how to start it.

## 1. MCP server for Claude Code

### Install from a git checkout

In a terminal (any folder), with the path of your 3DBE folder:

```powershell
claude mcp add --transport stdio --scope user 3dbe -- node C:\path\to\3dbe\tools\mcp\3dbe-mcp.mjs
```

### Install from the portable Windows ZIP

The ZIP brings its own Node in `runtime\`. Use it, so no separate Node is needed:

```powershell
claude mcp add --transport stdio --scope user 3dbe -- "C:\path\to\3dbe-folder\runtime\node.exe" "C:\path\to\3dbe-folder\app\tools\mcp\3dbe-mcp.mjs"
```

Notes:

- Everything after `--` is the command that starts the server. `--scope user` makes 3DBE available in every project; leave it out
  to add it only to the folder you are in.
- The server looks for the helper at `http://127.0.0.1:5812`. If you start 3DBE on another port, add
  `--env BRIDGE_URL=http://127.0.0.1:<port>` before the name: `claude mcp add --env BRIDGE_URL=http://127.0.0.1:5912 --transport stdio 3dbe -- node ...`
- Check it: `claude mcp list` shows `3dbe`, and in Claude Code `/mcp` lists its tools.
- Remove it: `claude mcp remove 3dbe`.
- The server writes its log to stderr only. It needs no npm package beyond what 3DBE ships.

### The tools

Every tool costs no money. "Claude plan" means the run uses your own Claude subscription, like a chat does.

| Tool | What it does | Helper route |
|---|---|---|
| `status` | Is 3DBE running, which version, is the network on | `GET /api/info` |
| `list_projects` | The scenes with name, built state, camera project | `GET /api/projects` |
| `create_video_project` | New "Build my video" project: `idea`, `seconds` 10/15/20/30 (default 15), optional `name`, `styles` | `POST /api/projects` |
| `get_build` | Take length, progress, beats, stills so far, the Claude run (running, last step, error) | `GET /api/projects/<id>/build` |
| `start_build` | Starts "Build with Claude": one shut-in Claude Code run that can change only this project folder. Claude plan. Optional `model`: `""` (account default), `opus`, `sonnet`, `haiku` | `POST /api/projects/<id>/build/start` |
| `stop_build` | Stops that run; what it made is kept | `POST /api/projects/<id>/build/stop` |
| `get_still` | One still as a picture (`name` from `get_build`, like `t003.20.png`) | `GET /api/projects/<id>/stills/<name>` |
| `get_camera_project` | The camera project (`editor-project.json`) | `GET /api/projects/<id>/editor-project.json` |
| `get_beats` | What the film shows when | `GET /api/projects/<id>/beats` |
| `start_export` | Renders the blockout video on this computer: `look` neutral/sketch/depth/normal, optional `window` `{ start, len }` | `POST /api/projects/<id>/job/export` |
| `get_export` | State of that render; when done, the file path and a download address | `GET /api/projects/<id>/job/export` |
| `list_drafts` | The drafts with step and result state | `GET /api/drafts` |
| `prepare_draft` | A draft from a scene's camera project and a line about the video (`general`), then its prompt (written locally, or by your Claude plan if 3DBE is set to the Claude writer) | `POST /api/drafts`, `POST /api/drafts/<id>/prompt` |
| `get_draft` | A draft: step, prompt, references, result | `GET /api/drafts/<id>` |
| `get_quote` | The price a generation of this draft would cost, and what still blocks it. A price only, nothing is charged | `GET /api/drafts/<id>/quote?provider=<id>` |

If `start_build` answers that only the editor page may do this, your copy of 3DBE is older than the headless API. Press
**Build with Claude** in the editor instead, or update 3DBE.

## 2. HTTP API for any agent

The helper listens on `http://127.0.0.1:5812`, on this computer only. Rules:

- The `Host` header must be `127.0.0.1:5812` or `localhost:5812` (any HTTP client does this by itself).
- Send **no `Origin` header.** A browser page from anywhere but the 3DBE editor is refused.
- `build/start` and `build/stop` also need the header `x-3dbe-agent: 1`.
- Bodies are JSON (`content-type: application/json`). Errors come back as `{ "error": "..." }` with a 4xx status.

These are the routes the headless API covers. The helper has more; they are for the editor page only, or spend money, and are
not part of this API. The MCP server refuses every route that is not in this table (`tools/mcp/allow.mjs`).

| Method | Path | Body | Answer | What it does | Cost |
|---|---|---|---|---|---|
| GET | `/api/info` | | `{ version, commit, root, network, promptWriter, ... }` | helper state | no money |
| GET | `/api/projects` | | `[{ id, name, built, hasCamera, idea, ... }]` | list scenes | no money |
| POST | `/api/projects` | `{ idea, chips?, name?, seconds? }` | `{ id, name, folder, ... }` | new "Build my video" project; `seconds` 10/15/20/30, default 15, written to `projects/<id>/idea.json` | no money |
| GET | `/api/projects/<id>/build` | | `{ project, seconds, progress, beats, stills, agent }` | build state; `agent` = `{ can, running, busy, last, doing, ended, ok, error, maxMinutes }` | no money |
| POST | `/api/projects/<id>/build/start` | `{ model? }` | `{ agent }` | start the shut-in build run | Claude plan, no money |
| POST | `/api/projects/<id>/build/stop` | `{}` | `{ agent }` | stop it | no money |
| GET | `/api/projects/<id>/stills/<name>` | | PNG or JPEG | one still | no money |
| GET | `/api/projects/<id>/editor-project.json` | | JSON | the camera project | no money |
| GET | `/api/projects/<id>/beats` | | `[{ name, time, what }]` | beats | no money |
| POST | `/api/projects/<id>/job/export` | `{ look?, window? }` | job state | render the blockout video locally to `projects/<id>/exports/<look>.mp4` | no money |
| GET | `/api/projects/<id>/job/export` | | `{ running, finished, pct, stage, error, look }` | render state | no money |
| GET | `/api/projects/<id>/export/<look>.mp4` | | MP4 | download the rendered video | no money |
| GET | `/api/drafts` | | `[ card ]` | list drafts | no money |
| POST | `/api/drafts` | draft request (see below) | draft state | new draft | no money |
| GET | `/api/drafts/<id>` | | draft state | read a draft | no money |
| POST | `/api/drafts/<id>/prompt` | `{}` | draft state | write the prompt (local writer, or your Claude plan) | no money |
| GET | `/api/drafts/<id>/quote?provider=<id>` | | `{ amount, unit, problems, ... }` | the price of a generation; nothing is charged | no money |

A draft request, the smallest that works (`prepare_draft` sends this):

```json
{ "v": 1, "kind": "seedance-draft-request", "look": "sketch",
  "take": { "seconds": 15, "fps": 24, "draftResolution": "480p" },
  "directions": { "general": "A calm flight over rooftops at dusk.", "scenes": [] },
  "projectId": "<id>", "page": "projects/<id>/index.html", "project": { "...": "the scene's editor-project.json" } }
```

## 3. Worked example: a 15-second project, built, with stills

With the MCP server, ask Claude Code in plain words, for example "Make a 15 s 3DBE project of a paper plane over rooftops, build
it, and show me the stills". It calls:

1. `create_video_project` `{ "idea": "A paper plane glides over rooftops at dusk", "seconds": 15 }` → `{ "id": "a-paper-plane-glides-over", ... }`
2. `start_build` `{ "project_id": "a-paper-plane-glides-over" }` → `agent.running: true`
3. `get_build` every 20 to 60 s until `agent.running` is false and `agent.ended` is set. `agent.ok: true` and `project.built: true` mean built; otherwise `agent.error` says why (stopped, plan limit, time limit after 45 minutes).
4. `get_still` for the names in `stills`, e.g. `{ "project_id": "a-paper-plane-glides-over", "name": "t007.50.png" }`.

The same over HTTP (PowerShell 5.1, one command per line; `curl.exe`, not the `curl` alias):

```powershell
curl.exe -s -X POST http://127.0.0.1:5812/api/projects -H "content-type: application/json" -d '{\"idea\":\"A paper plane glides over rooftops at dusk\",\"seconds\":15}'
```
```powershell
curl.exe -s -X POST http://127.0.0.1:5812/api/projects/a-paper-plane-glides-over/build/start -H "content-type: application/json" -H "x-3dbe-agent: 1" -d '{}'
```
```powershell
curl.exe -s http://127.0.0.1:5812/api/projects/a-paper-plane-glides-over/build
```
```powershell
curl.exe -s -o still.png http://127.0.0.1:5812/api/projects/a-paper-plane-glides-over/stills/t007.50.png
```

Repeat the third line until `agent.running` is `false`. Only one build runs at a time; a second start is refused with a clear message.

## 4. Paid generation stays with you

Turning a blockout into a generated video costs money at a provider. That step is never headless. In the 3DBE editor you:

1. approve the draft,
2. switch on **Paid sending**,
3. look at the price,
4. confirm.

An agent can prepare the draft and read the same price with `get_quote`, so you see what it will cost before you open the editor.
The approval, the switch, the confirmation, API keys and provider sign-ins exist only on the editor page; the helper refuses them
from any other caller.
