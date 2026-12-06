# Breathing Room

[Open the practice library](https://negisagar.github.io/breathing-library/)

Manali Yogashala's breathing library includes six configurable sessions: Circle, Box, Humming Bee, Long Exhale, Alternate Nostril, and Belly Breathing. Each practice shows short cues during playback and continues until you select **Stop**.

Humming Bee follows the basic Bhramari practice in the [Ministry of Ayush Common Yoga Protocol](https://yoga.ayush.gov.in/uploads/assets/cyp/CYP_Book_English_2026.pdf#page=60). The bee rises on the inhale and descends on the hummed exhale. The timings are adjustable and the sound cue is off by default.

- **Long Exhale** uses a moving tide to cue a shorter inhale and longer exhale. [NHS practice guide](https://www.asph.nhs.uk/relaxation-breathing-and-mindful-movement)
- **Alternate Nostril** repeats inhale left, exhale right, inhale right, and exhale left. [Ministry of Ayush Common Yoga Protocol](https://yoga.ayush.gov.in/uploads/assets/cyp/CYP_Book_English_2026.pdf#page=56)
- **Belly Breathing** starts in self-paced mode. Select **Follow the kitten** to raise the near hill on the inhale and watch the kitten hop across the pond on the exhale. [Cambridge University Hospitals practice guide](https://www.cuh.nhs.uk/patient-information/introduction-to-relaxation/)

The kitten uses [Tiny Kitten Game Sprite by Segel](https://opengameart.org/content/tiny-kitten-game-sprite), released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The selected idle, run, jump, and falling frames were resized, mirrored, and combined into a sprite sheet for the site.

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
