# Claude Code and Lucia

The editor runs without Claude Code. With Claude Code on this computer, four helpers come along. All of them use your own Claude plan and none of them reaches a video provider.

| Helper | What it does |
|---|---|
| Build with Claude | builds a scene from your idea, see [Scenes](#/scenes) |
| Lucia | the assistant in the editor: answers questions and changes camera and timeline on request |
| Prompt writer | writes the prompt of a draft from the scene, its shots and your notes |
| Camera review | looks at the move and leaves hints as notes |

## Revise a prompt with Lucia

On **Check it and send**, **Revise with Lucia** opens the prompt for editing with her box below it.

- **Defuse copyright** replaces brands, titles and real names with neutral descriptions.
- **Shorten** cuts the prompt, for providers with a character limit down to that limit.
- **Defuse faces and content** softens what content filters refuse.
- Or write your own request and press **Ask Lucia**.

She changes nothing by herself. She shows a proposal: new words green, removed words red. **Accept** puts it into the prompt and saves it, **Undo** brings the old text back. A proposal that lost a reference tag, a block heading, a time or a cast line cannot be accepted.

When a provider refuses a send for copyright or content, **Fix with Lucia** stands next to the message.

## When Claude Code is not found

3DBE looks for the program `claude` once, at its start. Check it in a terminal:

```powershell
claude --version
```

| What you see | What to do |
|---|---|
| a version number | restart 3DBE: close its window and start it again |
| "claude" is not recognised | install Claude Code again, then restart 3DBE |

"Claude Code is not signed in on this computer" means the program is there but not signed in: run `claude` once and sign in.
