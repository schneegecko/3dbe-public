# Send and prices

3DBE sends only with your own accounts, and only when you switch paid sending on yourself.

## Connect a provider

Open **Settings**, then **Video platforms**. Every provider has its own setup there: paste a key or sign in, then press **Check**. "Check" only asks the provider whether the connection stands. It costs nothing.

Your keys are kept encrypted in your Windows user profile, never in the folder of 3DBE. [Providers and connections](#/connections) shows what is connected right now.

## The way of one send

1. In the editor, press **Generate**. A draft is made: prompt, references and the chosen window.
2. On the draft page, open **Check it and send**.
3. Choose the provider and read the price. It is worked out for the length of the window.
4. Switch **Paid sending** on, next to the send button. Only then the button can be clicked.
5. Send and confirm the price.

The switch is off at every start and jumps back to off after every send. One push is exactly one paid send.

## What the price is made of

| Provider | Unit | What is billed |
|---|---|---|
| Tein | US dollars | the seconds of the blockout, of every reference video and of the result |
| Higgsfield | plan credits | the seconds of the result; with reference videos the price is asked again after the upload |
| Magnific | credits | every second that goes up and the result |
| Topview | API credits | the seconds of the result, 720p at most |
| ComfyUI | nothing | runs on your own graphics card |

The page shows an estimate before the send. The real cost is on the job afterwards.

## What stops a send, without a charge

- The prompt, a reference or the project changed after the price was shown: look at the price again.
- A reference is too large, too long or of a format the provider does not take.
- The prompt names a reference that is not there, or does not name one that is.
- Another helper of 3DBE uses the same drafts folder.
- Higgsfield names a higher price after the upload than the page showed.

Every send is one **attempt** with its own folder under the draft (`attempts\`): the files that went up, the request and a journal. A send that was accepted is never sent a second time.

## Draft first, then finalize

A draft is 480p. When you like it, **Finalize** renders the same take at 1080p or 4K where the provider offers it. Topview cannot finalize: a sharper version there is a new 720p take.
