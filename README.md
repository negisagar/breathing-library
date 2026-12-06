# Breathing Room

[Open the practice library](https://negisagar.github.io/breathing-library/)

Manali Yogashala's breathing library pairs a six-card grid with configurable Circle, Box, and Humming Bee sessions. The library includes short guides for Long Exhale, Alternate Nostril, and Belly Breathing.

Humming Bee follows the basic Bhramari practice in the [Ministry of Ayush Common Yoga Protocol](https://yoga.ayush.gov.in/uploads/assets/cyp/CYP_Book_English_2026.pdf#page=60). The bee rises on the inhale and descends on the hummed exhale. The timings are adjustable and the sound cue is off by default.

## Run locally

Open `docs/index.html` in a browser, or serve the site from the repository root.

```sh
python3 -m http.server 4173 --directory docs
```

Open [http://localhost:4173](http://localhost:4173). The site uses plain HTML, CSS, and JavaScript. Settings are remembered until the page reloads.

## Add a practice

Add a card to `docs/index.html` and a matching entry in the `practices` or `guides` catalog in `docs/practice.js`. Guided practices define their timed phases, defaults, and visual shape. Visual patterns share the session clock, progress display, and controls.

## GitHub Pages

Pages serves the `docs/` folder on `main`. GitHub publishes new commits to that branch. To deploy a separate copy, go to **Settings → Pages**, select **Deploy from a branch**, and choose the branch and `/docs` folder.
