# 1659 staging: changelog

## 2026-12-20: moving Sauvignon Blanc arch in the hero

- The Sauvignon Blanc arch in the desktop hero now plays a silent 9-second picnic loop (Megan's Gemini-generated clip, cropped to the arch, sound removed, last second blended into the first so it loops without a jump). Gemini's own bottle in the clip has a wrong label, so the crop keeps it hidden behind our real packshot. 1.5 MB, desktop only: phones, reduced motion and data saver keep the still frame, and it pauses when the hero is off screen. (`assets/video/`, `index.html`, `assets/css/style.css`)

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
