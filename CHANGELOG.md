# 1659 staging: changelog

## 2026-12-20: slider bottles the same size

- The wine time slider now uses the tightly cropped bottle images (the same ones as the Pick your bottle shelf). The old images had different empty space around each bottle, so the Natural Sweet Rosé showed about 18% shorter than the others. All four now stand the same height on the same baseline, desktop and phone. (`assets/js/slider.js`, `index.html`)

## 2026-12-20: statement line restored in full

- The statement under the bottle shelf now reads "Wine doesn’t need an occasion. Sometimes it is the occasion." on two lines, as on the original site; the first sentence had been left out. (`index.html`)

## 2026-12-20: hero arch back to the still photo

- The Sauvignon Blanc arch video is parked until better clips are found; the arch shows the original still photo again. The clip and its scripts are kept in `~/Documents/Projects/1659-microsite/archive/hero-video-2026-12-20/`. (`index.html`, `assets/css/style.css`, `assets/video/` removed)

## 2026-12-20: hero arch label removed

- The "Taste the fruit +" label that appeared on the Sauvignon Blanc arch in the desktop hero is gone (only one of the four arches had it). The fruit stories still open from the "Taste the fruit" buttons on each wine panel. (`index.html`, `assets/css/style.css`)

## 2026-12-20: polish round (from the site audit)

- **Fruit pop-up loads ahead of time.** The Sauvignon Blanc scene loads quietly a few seconds after the page settles, and any wine loads when its "Taste the fruit" button is hovered, focused or touched, so the pop-up opens on fruit instead of a black wait. Skipped when the phone asks to save data. (`assets/js/fruit.js`)
- **Cookie card restyled as an Instagram DM** from 1659_wines, matching the enquiry form: typing dots, "Quick one before you pour.", the unchanged consent text, Accept all and Reject optional as reply buttons, preferences in the same chat card. It now waits until the visitor scrolls past the hero headline (or 12 seconds) so it no longer covers it. Optional cookies still stay off until people choose. (`index.html`, `assets/css/style.css`, `assets/js/privacy.js`)
- **One primary button style.** Solid red for main actions (Taste the fruit and the hero arch label were lime), white outline for secondary. Lime stays as the Sauvignon Blanc accent only. (`assets/css/style.css`)
- **Wine time slider opens at the visitor's own time of day,** snapped to that time's wine: mornings open on lunch, late nights on Sweet Red. (`assets/js/slider.js`)
- **Phone mood words under the slider:** Lunch, Golden hour, Game night, Late night, each jumps to its wine. Desktop already had time labels. (`assets/js/slider.js`, `assets/css/style.css`)
- **Gold glows removed** behind the age gate and the Pick your bottle section; they showed as a beige spotlight on some monitors. (`assets/css/style.css`)
- Not changed on purpose: the shelf already greys out the picked wine, so the others are not dimmed.
- Known, not changed: "Download tasting note" touches its border at desktop widths around 1200px.
