# Breathing Room

[Open the practice library](https://negisagar.github.io/breathing-library/#practice-library)

Manali Yogashala's breathing library includes six configurable sessions: Circle, Box, Humming Bee, Long Exhale, Alternate Nostril, and Belly Breathing. Each practice shows short cues during playback and continues until you select **Stop**.

Humming Bee follows the basic Bhramari practice in the [Ministry of Ayush Common Yoga Protocol](https://yoga.ayush.gov.in/uploads/assets/cyp/CYP_Book_English_2026.pdf#page=60). The bee rises on the inhale and descends on the hummed exhale. The timings are adjustable and the sound cue is off by default.

- **Long Exhale** uses a moving tide to cue a shorter inhale and longer exhale. [NHS practice guide](https://www.asph.nhs.uk/relaxation-breathing-and-mindful-movement)
- **Alternate Nostril** repeats inhale left, exhale right, inhale right, and exhale left. Its palette shifts from lunar blue on the left to solar amber on the right, reflecting the traditional Iḍā and Piṅgalā symbolism. [Common Yoga Protocol](https://yoga.ayush.gov.in/uploads/assets/cyp/CYP_Book_English_2026.pdf#page=56) · [Yoga: Philosophy and Practice](https://col.du.ac.in/v1/dirfolder/UG%20PROGRAMMES/B.A.%20Programme/Semester%201/Paper%20VII%20-%20VAC/Sanskrit%20-%20Yog%20-%20Darshan%20Avam%20Kriyayog/English%20Medium/Unit%201-3.pdf#page=87)
- **Belly Breathing** opens with adjustable inhale and exhale times when selected from the library. The near hill rises on the inhale and the kitten hops across the pond on the exhale. [Cambridge University Hospitals practice guide](https://www.cuh.nhs.uk/patient-information/introduction-to-relaxation/)

The kitten uses [Tiny Kitten Game Sprite by Segel](https://opengameart.org/content/tiny-kitten-game-sprite), released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The selected idle, run, jump, and falling frames were resized, mirrored, and combined into a sprite sheet for the site.

## Breathing audio

Humming Bee, Long Exhale, and Belly Breathing offer optional sound in their settings. Volume starts at 20 percent, with a volume slider and mute button during playback. Volume and mute are remembered per practice until reload. Leaving the tab pauses sound-enabled sessions so playback resumes only when you select **Resume**.

- **Bee hum** uses sine waves at 130, 260, and 390 Hz, with relative gains of 0.80, 0.19, and 0.045. The phase envelope has a peak multiplier of 0.22.
- **Rising and falling tide** use one cached mono brown-noise buffer at normal playback speed. The low-pass filter moves from 320 to 900 Hz on inhale and from 900 to 260 Hz on exhale, with Q 0.2 and an envelope peak multiplier of 0.85.
- **Kitten meow** is the existing optional cue at takeoff, from [cat meow II by tuberatanka](https://freesound.org/people/tuberatanka/sounds/110010/), released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

[practice-audio.js](docs/practice-audio.js) exposes `unlock`, `playPhase`, `setVolume`, `setMuted`, `stop`, and `dispose`. Set the options in `humHarmonics`, `tideCutoffs`, and `buildBreathEnvelope` to tune character independently of duration. `playPhase` accepts a sound, duration, audio-clock start time, optional phase offset, and envelope preset. A per-voice gate fades stops separately from the 256-point phase envelope. [Web Audio scheduling and automation](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Advanced_techniques)

[practice.js](docs/practice.js) schedules sound 125 ms ahead with a 25 ms polling interval and uses the audio clock to render opted-in sessions. Silent sessions use the browser's performance clock. Timing edits during a session take effect at the start of the next cycle. [audio-lab.js](docs/audio-lab.js) powers the internal [Audio Lab](http://localhost:4173/#audio-lab), where you can audition all three presets from 2 to 30 seconds and A/B the baseline against softer fade edges.

Run the automated engine checks with `node --test tests/audio.test.cjs`. For native offline render checks, serve the repository root and open `/tests/audio-offline.html` in a Web Audio-capable browser.

The Chromium run passed all 18 renders from 2 to 30 seconds. It measured a 130 Hz hum fundamental and a maximum peak of −9.9 dBFS at the default volume. A 100-voice sequence released every voice. The live preview checks covered mute, pause and resume, next-cycle timing edits, A/B auditioning, and the kitten cue. Safari, iOS, Android, and physical speaker and headphone listening are pending.

## Design preview

The library takes inspiration from MengTo's [Sylva field guide](https://github.com/MengTo/Skills/tree/main/agent-skills/web-design/sylva-field-guide-layout), [Moss Glass Controls](https://github.com/MengTo/Skills/tree/main/agent-skills/ui/moss-glass-controls), and [Animation Systems](https://github.com/MengTo/Skills/tree/main/agent-skills/web-design/animation-systems). The site uses its own CSS and JavaScript for the layouts and motion. The self-hosted fonts are [DM Sans](https://fonts.google.com/specimen/DM+Sans) and [Instrument Serif](https://fonts.google.com/specimen/Instrument+Serif).

The original dawn illustration was created with the built-in ImageGen tool and exported as [desktop](docs/assets/manali-dawn.webp) and [mobile](docs/assets/manali-dawn-mobile.webp) WebP files.

<details>
<summary>ImageGen prompt</summary>

Use case: illustration-story. Asset type: original wide website hero illustration, 3:2 landscape, to be cropped as a wide banner and portrait on mobile. A cinematic dawn in the Manali Himalayan foothills above the Kullu valley, seen from a pine-covered hillside. Majestic distant ridges in teal and petrol blue, stacked veils of cool sage mist, soft warm pale apricot sunlight between the peaks near the right third, cedar boughs and wild grass around the edges, still calm atmosphere. High-end contemporary editorial landscape artwork that feels like soft-painted gouache mixed with subtly textured 35mm landscape photography, with faint fine-grain paper texture and beautiful atmospheric perspective. Deep but legible shadows, art-directed muted tones, fine detail without visual noise. The LEFT third should be darker and quiet with hazy valley negative space so that website text laid over it independently will be readable; the scenic peaks and light are in the RIGHT half and near vertical center to survive different crops. Image only, full bleed, no people, no structures, no roads, no text, no labels, no letters, no logos, no frames, no UI. Professional, transporting, grounded, understated.

</details>

## Run locally

Open `docs/index.html` in a browser, or serve the site from the repository root.

```sh
python3 -m http.server 4173 --directory docs
```

Open [http://localhost:4173](http://localhost:4173). The site uses plain HTML, CSS, and JavaScript. Settings are remembered until the page reloads.

## Add a practice

Add a card to `docs/index.html` and a matching entry in the `practices` catalog in `docs/practice.js`. Guided practices define their timed phases, defaults, and visual shape. Visual patterns share the session clock and playback controls.

## GitHub Pages

Pages serves the `docs/` folder on `main`. GitHub publishes new commits to that branch. To deploy a separate copy, go to **Settings → Pages**, select **Deploy from a branch**, and choose the branch and `/docs` folder.
