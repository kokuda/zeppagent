---
name: build-zepp-watchface-ui
description: Lay out and code a Zepp OS watchface UI — baked background + dynamic widgets, resolution-independent layout, LCD (DSEG) fonts, digital readouts, and non-clipping analog hands. Use when creating or restyling a watchface's on-screen elements.
---

# Build a Zepp OS watchface UI

Full detail in `docs/watchface-dev.md`; this is the checklist.

## 1. Structure
- Use `WatchFace({ onInit, build, onDestroy })` (not `Page()`).
- Keep geometry in `page/index.layout.common.js` (exported consts) and logic in
  `page/index.js`. `index.r.layout.js` can just `export * from "./index.layout.common"`.

## 2. Bake the background, layer the rest
- Put all **static** art in one `background.png` at face resolution; create it as
  an `IMG` filling the screen.
- Draw only **dynamic** values as widgets on top. Fill outside the display circle
  with **black**.
- If starting from a busy reference face, **mask the lit/dynamic panels** to a
  solid colour (they're often non-rectangular) and redraw those values.

## 3. Resolution-independent layout
```js
const BASE = 466, sx = W/BASE, sy = H/BASE;
const px = v => Math.round(v*sx), py = v => Math.round(v*sy);
```
Use `px`/`py` for x/y/w/h **and** `text_size`.

## 4. LCD fonts (DSEG, SIL OFL)
- Place `.ttf` in `assets/<target>/fonts/`; reference `font: "fonts/DSEG7Classic-Bold.ttf"`.
- DSEG7 = digits + `:` (big time/seconds). DSEG14 = A–Z/0–9/`°`/`%` (date/labels/battery).
  DSEGWeather = weather glyphs on chars `0`–`9`.
- Add a faint `"88:88"` **ghost** layer behind the time for the LCD look.
- **Check glyph coverage** with a quick GDI+ render before relying on a char.

## 5. Analog hands without clipping
- A rotated `IMG` is **clipped to its image box** → use a **square** hand image,
  **pivot at centre**, hand pointing up; half-size ≥ hand length.
- Position so the image centre = dial centre; rotate in the 1s tick:
  `angle = (h%12)*30 + m*0.5` (hour), `m*6` (minute) — 0° = up, clockwise.

## 6. Live data
- 1s `createTimer` drives time/seconds/date/hands.
- Battery: **fresh `new Battery().getCurrent()` every read** (never cache).
- Weather: `new Weather().getForecast().forecastData.data[0]` (`.high/.low/.index`).
- Guard numbers with `v >= 0` (excludes NaN) rather than `isFinite`.

## 7. Verify on-device
Deploy with `deploy-zepp-watchface`; if something's blank, use
`debug-zepp-on-device`. Iterate a mock render (GDI+, same coords/fonts) off-device
first to nail positions cheaply, then port the exact numbers into the layout.
