# Reference videos

A video of a character can go out next to the blockout: how she walks, how she speaks. The blockout stays the only source of camera, place and timing.

## Add a video to a draft

On **Check it and send**, "Sent with the take" lists the videos of the characters of this scene. A video goes with the take only after **Add**.

- The video gets a tag (`@Video2`, `@Video3` …) and one line in the prompt. `@Video1` is always your blockout.
- Next to it stands what the video adds to the price.
- **Remove** takes the video and its line out again.
- Where a reason stands instead of **Add**, the video does not fit this provider or this take.

The line of a motion reference reads: "@Video2 is a motion reference of Vio: take only the way Vio moves from it. Camera, place, framing and timing come only from @Video1; ignore its background and lighting."

## Who takes them

| Provider | Reference videos |
|---|---|
| Tein | yes; the blockout and all reference videos together stay under 30 s |
| frames mode | no. The page says so instead of dropping the video. |

## Limits

| What | Limit |
|---|---|
| Format | MP4 or MOV |
| Length | 2 to 30 s each |
| Number | up to nine next to the blockout |
| Tein | blockout plus reference videos under 30 s in total |

The length is measured from the file with ffprobe, never read from a stored number.

## What the first real runs showed

A run on 23 November 2026 with a 10.1 s motion video and a 4 s take at 480p:

| Provider | Shown | Charged |
|---|---|---|
| Tein | $1.42 | $1.368 |

The background of the reference video did not show up in the result. Whether the model takes the movement from it could not be judged: the test scene shows the figure small and standing. Use a scene in which the figure walks large in the frame to see it.
