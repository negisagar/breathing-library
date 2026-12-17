# Breathing Room

[Open the practice library](https://negisagar.github.io/breathing-library/#practice-library)

Manali Yogashala's breathing library includes six configurable sessions: Circle, Box, Humming Bee, Long Exhale, Alternate Nostril, and Belly Breathing. By default, sessions continue until you select **Stop**.

The library offers all six practices in any order. Choose Dawn or Dusk in the header. Hover over a card or focus it with the keyboard for a silent preview. The mountain scene pauses while setup is open or the landscape is out of view. The library respects the device’s reduced motion preference.

**Circle Breathing** uses a jade orb that grows to the fixed rim on the inhale and recedes on the exhale. The central cue stays in place.

**Box Breathing** follows a firefly clockwise from the lower left. Breathe in going up, hold across the top, breathe out going down and hold across the bottom. Two soft waves of amber light rise and fall with the firefly, flattening on the holds. The grass, pine branches and needles move together as you breathe in and out. All three settle during both holds while the firefly keeps moving. The lit edge follows the rounded path from star to star. Each arrival leaves a brief glimmer. The active edge stays lit and the meadow stays still with reduced motion enabled. The firefly, trail and changing fill are hidden in that mode.

Humming Bee follows the basic Bhramari practice in the [Ministry of Ayush Common Yoga Protocol](https://yoga.ayush.gov.in/uploads/assets/cyp/CYP_Book_English_2026.pdf#page=60). A watercolor bee rises over a twilight valley on the inhale and descends on the hummed exhale. The bee leaves a fading pollen trail and settles on a flower within two seconds of the exhale. Additional time is spent humming on the flower. The flight, wings and flower movement all follow the session clock. The library card shows a frame from the practice. The timings are adjustable and the sound cue is off by default.

- **Long Exhale** follows a moonlit Himalayan lake. The water rises and the moon brightens on the inhale. The water recedes over the full exhale, slowing the ripples, reflection and mist as the lake settles. The moon and its reflection share a position on the screen, even in portrait. Reduced motion keeps the lake still as the instructions change. [NHS practice guide](https://www.asph.nhs.uk/relaxation-breathing-and-mindful-movement)
- **Alternate Nostril** shows the Pranayama mudra only during the opening countdown. The face then mirrors your sides. Follow the lit nostril as soft waves of air drift in or out. With reduced motion, the waves stay still. Each phase defaults to six seconds. The sequence repeats exhale left, inhale left, exhale right, and inhale right. Its palette shifts from lunar blue on the left to solar amber on the right, reflecting the traditional Iḍā and Piṅgalā symbolism. [Common Yoga Protocol](https://yoga.ayush.gov.in/uploads/assets/cyp/CYP_Book_English_2026.pdf#page=56) · [Yoga: Philosophy and Practice](https://col.du.ac.in/v1/dirfolder/UG%20PROGRAMMES/B.A.%20Programme/Semester%201/Paper%20VII%20-%20VAC/Sanskrit%20-%20Yog%20-%20Darshan%20Avam%20Kriyayog/English%20Medium/Unit%201-3.pdf#page=87)
- **Belly Breathing** takes place at sunrise in a mountain cottage. A sleeping kitten rests on an embroidered quilt. Let your belly rise with the quilt on the inhale and soften as it settles on the exhale. With reduced motion enabled, the scene stays still and text cues mark each phase. [Cambridge University Hospitals practice guide](https://www.cuh.nhs.uk/patient-information/introduction-to-relaxation/)

The scene uses new ImageGen artwork for the [window](docs/assets/cottage-dawn.webp), [quilt](docs/assets/embroidered-quilt.webp) and [kitten](docs/assets/sleeping-kitten.webp), with separate [portrait scenery](docs/assets/cottage-portrait.webp) and a [closer view of the quilt](docs/assets/quilt-portrait.webp). The nearest fold moves a little with the quilt. The kitten breathes with you, occasionally twitching an ear or curling a paw. A longer setup preview includes a yawn. During practice the kitten yawns, kneads, stretches and turns around, resting between actions. After ten complete cycles a butterfly visits once. The kitten reaches for it, watches it leave with one eye open and falls asleep again. All movements follow the session clock.

The five [kitten clips](docs/assets/kitten-visits.mp4) were generated once using MiniMax H3 Max Turbo through NanoGPT with the same sleeping pose at both ends. The silent file packs 790 frames at 24 fps. Each frame contains the kitten above its opacity mask, which [the player](docs/scenes/kitten.js) combines on a canvas. The site never contacts an AI service. The optional clip file loads only with motion enabled. Previews shorter than 6.5 seconds defer the download until the session starts. The service worker caches it on request. If video is unavailable, the original breathing and small gestures still work.

## Practice settings

The setup dialog previews one silent cycle whenever you change the rhythm. Use a single slider for equal timings, or uncheck **Keep all timings equal** to adjust each phase. Box holds are 1 to 15 seconds. Older zero holds become one second. Long Exhale keeps the exhale at least one second longer than the inhale.

Choose an open session or a 3-, 5-, or 10-minute timer in setup. Timings, audio preferences, and the Dawn or Dusk view are saved in the current browser. **More settings** contains spoken cues, screen wake lock, timing links, and reset. A timed session finishes the current breathing pattern before showing **Practice complete**.

Copy a timing link from settings to share the pattern, for example `#box?in=4&ex=6&hi=2&ho=2`. Links open the setup dialog. During playback, **Space** pauses or resumes, **M** mutes, and **Esc** returns to the library. Secondary controls fade after three seconds. Tap, move the pointer, or use the keyboard to bring them back. Pause and Stop stay visible.

## Breathing audio

**Circle and Alternate Nostril start with chimes only.** Other practices start silent. Each background has its own switch beside the cue, so you can choose either layer or both. Your browser remembers these choices per practice. The volume starts at 20%.

Opening settings and adjusting timing stay silent. Switch on a sound or replay the preview to hear a cycle. With reduced motion, sound begins in the session. Volume and mute remain available during practice. Leaving the tab pauses sound-enabled sessions.

**More settings** includes independent spoken cues. The browser prefers a local English voice when available. The mix dips briefly under spoken instructions.

| Practice | What to listen for |
| --- | --- |
| Circle | A soft chime at each turn. Optional slow string harmonies leave space between notes. |
| Box | Choose distant evening cicadas, wooden chimes or both. The calls recede during holds. |
| Humming Bee | The hum flutters during descent and settles into a quiet reference pitch. Separate plucked notes and birds leave room for your own voice. |
| Long Exhale | A single stereo recording of lake water plays continuously at a steady level across breaths. |
| Alternate Nostril | Left and right chimes differ in pitch and stereo position. A quiet harmony is optional. |
| Belly | Kitten sounds follow the visible yawn, kneading, stretch and turn. A short purr accompanies settling and kneading. Reduced motion plays only occasional sleeping purrs. Morning notes and birds can play independently. |

The [soundscape player](docs/soundscapes.js) crossfades the ends of the background tracks over 1.2 seconds. Timing changes affect gain without shifting pitch or restarting the recording. The separate kitten effects use the same frame offsets as [the animation](docs/scenes/kitten.js) and never loop. [The Web Audio engine](docs/practice-audio.js) mixes the cues with the chosen background, fades interruptions and releases unused nodes.

### Recording credits

- [Higurashi 06c5856](https://commons.wikimedia.org/wiki/File:Higurashi_06c5856.ogg) by ISAKA Yoji (Cory), [CC BY 2.1 Japan](https://creativecommons.org/licenses/by/2.1/jp/). The evening cicada recording was excerpted, filtered to isolate the calls, levelled and mixed in stereo with a diffuse tail. [Original Ogg](https://upload.wikimedia.org/wikipedia/commons/b/b5/Higurashi_06c5856.ogg)
- *Waterside Soft Lake Lite Waves* by CapaholiczSFX (402561), supplied for this project. The full 86-second recording was levelled, peak limited and encoded in stereo.
- [Purring cat](https://commons.wikimedia.org/wiki/File:Purring_cat.oga) by Mysid, public domain. Short excerpts were raised in pitch, filtered and faded to match the kitten. [Original Ogg](https://upload.wikimedia.org/wikipedia/commons/d/db/Purring_cat.oga)
- The notes, birds, yawn and quilt sounds are original synthesis. The old [CC0 meow by tuberatanka](https://freesound.org/people/tuberatanka/sounds/110010/) remains in the artwork archive only.

The MP3 files are ready for GitHub Pages. To rebuild with NumPy, SciPy and FFmpeg, place the three originals in one directory as `Higurashi_06c5856.ogg`, `capaholiczsfx-waterside-soft-lake-lite-waves-402561.mp3` and `Purring_cat.oga`. Run `python3 scripts/soundscapes.py /path/to/recordings` and then `node scripts/version.cjs`.

[practice.js](docs/practice.js) uses the audio clock for sessions with sound. A timer wakes about 125 ms before the next phase to schedule cues. Pausing lets sounds fade before suspending audio. Silent sessions use the browser's performance clock. If the audio device fails to start, the animation continues and the user can retry. Timing edits during a session take effect at the start of the next cycle. [audio-lab.js](docs/audio-lab.js) powers the internal [Audio Lab](http://localhost:4173/#audio-lab), where you can audition all three presets from 2 to 30 seconds and A/B the baseline against softer fade edges.

Run the automated settings and audio checks with `node --test tests/*.test.cjs`. For native offline render checks, serve the repository root and open `/tests/audio-offline.html` in a Web Audio-capable browser.

Physical testing on iOS and Android, including built-in speakers, headphones, and interruptions, is pending.

## Design preview

The library takes inspiration from MengTo's [Sylva field guide](https://github.com/MengTo/Skills/tree/main/agent-skills/web-design/sylva-field-guide-layout), [Moss Glass Controls](https://github.com/MengTo/Skills/tree/main/agent-skills/ui/moss-glass-controls), and [Animation Systems](https://github.com/MengTo/Skills/tree/main/agent-skills/web-design/animation-systems). The site uses its own CSS and JavaScript for the layouts and motion. The self-hosted fonts are [DM Sans](https://fonts.google.com/specimen/DM+Sans) and [Instrument Serif](https://fonts.google.com/specimen/Instrument+Serif).

The original [dawn illustration](docs/assets/manali-dawn.webp), [dusk variant](docs/assets/manali-dusk.webp), and five practice card backgrounds were created with built-in ImageGen. A [social preview](docs/assets/og-image.jpg) uses the dawn illustration, with a high-quality JPEG sized for WhatsApp and X. The [original PNG](docs/assets/og-image.png) is retained.

<details>
<summary>ImageGen prompt</summary>

Use case: illustration-story. Asset type: original wide website hero illustration, 3:2 landscape, to be cropped as a wide banner and portrait on mobile. A cinematic dawn in the Manali Himalayan foothills above the Kullu valley, seen from a pine-covered hillside. Majestic distant ridges in teal and petrol blue, stacked veils of cool sage mist, soft warm pale apricot sunlight between the peaks near the right third, cedar boughs and wild grass around the edges, still calm atmosphere. High-end contemporary editorial landscape artwork that feels like soft-painted gouache mixed with subtly textured 35mm landscape photography, with faint fine-grain paper texture and beautiful atmospheric perspective. Deep but legible shadows, art-directed muted tones, fine detail without visual noise. The LEFT third should be darker and quiet with hazy valley negative space so that website text laid over it independently will be readable; the scenic peaks and light are in the RIGHT half and near vertical center to survive different crops. Image only, full bleed, no people, no structures, no roads, no text, no labels, no letters, no logos, no frames, no UI. Professional, transporting, grounded, understated.

</details>

## Run locally

Open `docs/index.html` in a browser, or serve the site from the repository root.

```sh
python3 -m http.server 4173 --directory docs
```

Open [http://localhost:4173](http://localhost:4173). The site uses plain HTML, CSS, and JavaScript.

## Add a practice

Add a card to `docs/index.html` and a matching entry in the `practices` catalog in `docs/catalog.js`. Add the renderer in `docs/scenes/` and register it in `docs/practice.js`. Guided practices define their timed phases, defaults, and visual shape. Visual patterns share the session clock and playback controls.

## GitHub Pages

Pages serves the `docs/` folder on `main`. GitHub publishes new commits to that branch. To deploy a separate copy, go to **Settings → Pages**, select **Deploy from a branch**, and choose the branch and `/docs` folder.

On HTTPS or localhost, the service worker downloads the site, illustrations and fonts after a successful visit. Optional soundscapes and the kitten video are cached on first use. The separate media cache survives updates to the layout and code until the media files change. Chimes and the bee hum work offline even before the first background recording is cached. Spoken cues depend on the browser's installed voice. After editing the site, run `node scripts/version.cjs` to regenerate script and stylesheet URLs, the offline file list and the cache revision. Commit the generated changes to `docs/index.html` and `docs/sw.js`. The test suite checks that these are current. The GitHub Actions test workflow runs independently of the existing Pages deployment.
