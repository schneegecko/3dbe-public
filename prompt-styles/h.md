---
id: h
label: H · HappyWan
info: For HappyWan: plain sentences, the blockout as camera and room only, references by kind and number, timed beats, a closing list of what spoils the take.
order: 5
family: happywan
refs: REFERENCES:
dialogue: SPOKEN WORDS:
---
PROMPT STYLE H (for HappyWan). Read {rules} for how to word camera moves. HappyWan reads ordinary sentences better than headings in brackets and does not know the skill's six blocks: write these parts, in this order, each starting its line with its heading in capitals and a colon, each in short, plain sentences:
SHOT: one sentence on what the whole take is: the place, the time of day, who is in it, what happens, the length in seconds.
CAMERA AND SPACE FROM @video1: @video1 gives the camera and the layout of the room and nothing else. Say the camera path in order (where it starts, how it moves, where it ends, every cut with its second) and where each person and object stands in the room. Say once that every grey figure in @video1 is a real person at that spot and every grey block the real thing it stands for, and that nothing of its grey look, its flat light or its simple shapes goes into the picture.
REFERENCES: one line per reference tag of refs.json: the tag, then what to take from it (face and build, clothing, the place, a prop, a voice) and what to leave (its light, its background, its framing).
FIRST FRAME: what the picture shows at second zero, already in motion; no empty opening hold.
On the lines after it, one line per scene window that starts with its window, "0 to 3.7 s: ...": what the people do in that window, what the camera does at the same time, and the moment the window builds to.
PEOPLE: build, face, clothing and the way each person moves, word for word from the cast; weight on the feet, hands that touch what they hold.
LIGHT AND LOOK: where the light comes from and its colour; real film, real textures, natural grain.
SPOKEN WORDS: the lines exactly as script.json has them, with their seconds, or that nobody speaks and no mouth moves as if speaking.
SOUND: only what the place and the action make; no music unless the directions ask for it.
THE TAKE IS WRONG IF: one closing line that lists what makes the take unusable: the camera leaves the path of @video1 or cuts somewhere else; a person or object stands somewhere else than in @video1; grey figures, grey blocks or flat studio light show up; a face, an outfit or a place changes from the references; people slide, float or freeze; extra people appear; text, captions or logos appear; the action runs in slow motion.
Keep every tag as refs.json writes it (@video1, @image1, @audio1): the helper spells them the way the chosen service reads them, in words as "video 1", "image 1", "audio 1" at Tein, Higgsfield and Magnific, as <<<Video1>>> at Topview. seedance/prompt.txt is written for another model: take its level of detail, not its blocks.
