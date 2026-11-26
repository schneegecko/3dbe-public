# Troubleshooting

Find the message you see, then the cause and what helps. Still stuck? See [Send a report](#send-a-report) at the end.

## Download and start

| What you see | Why | What helps |
|---|---|---|
| "Windows protected your PC" (SmartScreen) | 3DBE is free and not signed with a paid certificate, so Windows does not know the publisher yet | click **More info**, then **Run anyway**. To be sure the file is the real one, compare its SHA-256 with `SHA256SUMS.txt` on the release page: `Get-FileHash 3dbe-windows.zip` in PowerShell |
| The start file opens as text, or "cannot be opened" | Windows blocked files from the internet | right-click the ZIP, **Properties**, tick **Unblock**, unpack again. Already unpacked: open PowerShell in the folder and type `Get-ChildItem -Recurse \| Unblock-File` |
| A virus scanner reports or removes `node.exe` or `ffmpeg.exe` | the scanner does not know the files of a portable package | check the SHA-256 of the ZIP (see above), allow the 3DBE folder in the scanner, unpack again |
| The black window closes at once | the folder is still inside the ZIP, or not fully unpacked | unpack the whole ZIP into a fixed folder such as `C:\3DBE` and start from there |
| "The 3DBE folder is incomplete" | a file is missing after unpacking | unpack the ZIP again completely; a scanner may have removed a file |
| Odd errors in a folder under OneDrive or Dropbox, or with a very long path | sync tools lock or move files while 3DBE writes them | move the folder to `C:\3DBE` |
| "Port 5811 is already in use: by another 3DBE …" | another copy of 3DBE, or another program, uses the port | close the black window of the other 3DBE and start again. Advanced: set the variable `PORT` to a free port before you start |
| "3DBE … is already running. Opening the page" | this copy runs already | nothing to do: the page opens |
| The browser does not open | the default browser was not found | open `http://localhost:5811` by hand |
| A firewall dialog at the first start | Node opens a local port | 3DBE listens on `127.0.0.1` only; you may cancel the dialog |
| The page stays empty | an old copy of the page is cached | press Ctrl+F5 |
| New parts of a version do not show | the helper still runs the old version | close its window and start 3DBE again |

## Editor

| What you see | Why | What helps |
|---|---|---|
| The scene stutters while playing | a large scene, or the browser draws without the graphics card | close other heavy tabs; in the browser settings switch on "Use graphics acceleration when available" |
| The 3D view stays black or empty | WebGL is off in the browser | switch on graphics acceleration, update the graphics driver, try Edge or Chrome |
| A scene tile shows a letter, no picture | the scene was never built far enough to have a still | nothing is broken; the tile gets a picture once the scene has one |
| A scene cannot be deleted | Claude is building it | press **Stop** or wait |
| A scene seems gone | it may be archived or in the trash | look in the tabs **Archive** and **Trash** on the start screen; scenes live in `projects\` |

## Render and export

| What you see | Why | What helps |
|---|---|---|
| Export says "Google Chrome was not found" | rendering needs Edge or Chrome | install Edge or Chrome, then start 3DBE again |
| "the prompt cannot be cut to the window" | the prompt names a length or a time outside the take window; the message quotes the sentence | rewrite it as a beat, or remove it |

## Send to Seedance (Tein)

| What you see | Why | What helps |
|---|---|---|
| The send button stays grey | the switch **Paid sending** next to it is off. It is off at every start, on purpose | switch it on when you mean to pay |
| The key is refused | the key is wrong or was revoked | make a new inference key in your Tein dashboard and paste it under **Settings** |
| The price is higher than expected | the price depends on length, resolution and references | read the price on the button before you send; shorten the take window or drop a reference |
| "Another helper of 3DBE uses this drafts folder" | two copies of 3DBE run on the same folder | send from the other one, or stop it |
| "takes only the blockout as video" | this provider takes no reference video | remove it from the draft, or choose another provider |
| The result ignores the camera | the prompt or the references pull against the blockout | let Lucia check the prompt (**Revise with Lucia**); keep the camera words in the prompt short |
| The result never arrives | the service is slow, or the window was closed | open **Generations**: every send is kept with its draft |

## Claude Code and Lucia

| What you see | Why | What helps |
|---|---|---|
| "Claude Code was not found on this computer" | Claude Code is not installed, or not on the path | see [Claude and Lucia](70-claude-and-lucia.md) |
| The button "Build with Claude" is missing | 3DBE did not find Claude Code at its start | check Claude Code, then restart 3DBE |
| "Your Claude plan has reached its limit for now" | the quota of your Claude plan is used up | try later, or choose a smaller model |
| The same build step for minutes | Claude is planning or writing a long answer | only "no sign for … min" over many minutes is a reason for **Stop** |
| "Claude ended without marking the scene as built" | the build stopped early | **Open build view** shows how far it came; **Try again with Claude** starts over |

## Update and uninstall

- **Update:** unpack the new version into a new folder, then copy `projects\`, `drafts\` and `characters\` from the old folder into the new one. Your keys and sign-ins stay: they are kept in your Windows user profile, never in the folder of 3DBE.
- **Uninstall:** delete the folder. The keys are under `%USERPROFILE%\.config\street-pov`; delete that folder too if you want them gone.

## Send a report

Open an [issue](https://github.com/schneegecko/3dbe-public/issues) with:

- a screenshot of the black window and of the page,
- the version and commit from the foot of any page,
- what you did just before.

**Never** include a key, a token or the folder `%USERPROFILE%\.config\street-pov`.
