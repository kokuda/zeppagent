# Zepp OS watchface development

Verified patterns for building a watchface (Zepp OS 4.x, round 466×466).

## Project shape

```
app.json                 manifest: appId, appType "watchface", targets/platforms
app.js
page/
  index.js               the WatchFace({...}) logic
  index.layout.common.js exported geometry/positions (imported by index.js)
  index.[pf].layout.js   per-shape layout (e.g. index.r.layout.js re-exports common)
utils/config/…           constants (colors, fonts, cities, …), device dims
assets/<target>.<shape>/ e.g. assets/common.r/  → background.png, fonts/, icon.png, …
setting/                 companion app-side settings page (optional)
```

- A watchface uses the top-level **`WatchFace({ onInit, build, onDestroy, … })`**
  constructor (NOT `Page()`); `module.watchface.path` in `app.json` points at it.
- Lifecycle: `onInit()` (read settings) → `build()` (create widgets, start a
  1s timer) → `onDestroy()` (stop timers).

## Architecture: baked background + dynamic widgets

Bake **all static art** (case, panels, tick ring, printed labels, world map)
into a **single background PNG** at the face resolution, and layer only the
**dynamic** values on top as `hmUI` widgets. This keeps the art from drifting out
of sync with the widgets and keeps the widget code small.

- To turn a busy reference face into a clean base, **mask out the "lit"/dynamic
  regions** (fill each panel with its solid lit colour, removing baked text) and
  redraw those values as widgets. Regions are often **non-rectangular** — detect
  the lit pixels and fill the panel shape.
- Fill the area **outside the display circle with black** so corners don't
  distract (the watch masks to a circle anyway).

## Layout scaling

Measure every coordinate in a **base resolution** (e.g. 466) and scale to the
actual device via `getDeviceInfo()`:

```js
import { getDeviceInfo } from "@zos/device";
const { width: W, height: H } = getDeviceInfo();
const BASE = 466, sx = W / BASE, sy = H / BASE;
const px = (v) => Math.round(v * sx);   // positions AND text_size
const py = (v) => Math.round(v * sy);
```

### Mind the curved / cut panel edges

On a round face, the LCD panels have **rounded corners and diagonal cuts**, so
text whose *bounding box* fits can still be **clipped by the panel outline** —
typically at the **bottom corners** and a **diagonal top-left cut**. Symptoms
seen on-device: the left of a bottom-left label sliced off, a right-side readout
clipped at the curved bottom-right, or content looking "not centered" because a
diagonal cut eats one side.

Fix: don't trust the panel's bounding rectangle — **measure the lit panel's
left/right extent per row** (scan `background.png` for the panel colour at the
element's y) and inset content a few px from the *measured* edge. Center text on
the panel's overall centre (accounting for the cut), not the raw box centre.

To judge whether the **whole face** is centered in the round screen, measure its
content extent at the **4 cardinal points** (top/bottom/left/right centre, where
the circle is full width/height) — NOT edge crops in the curved regions. Those
curved-region crops include the masked corner *outside* the display circle, so a
perfectly centered face can look like it has "extra black on the right/bottom"
when that black is just the round mask + the design's own dark areas. A
wider-than-tall face fills the circle's width (tiny L/R margin) but keeps a
larger top/bottom margin that you can't reclaim without clipping edge labels.

## LCD fonts (authentic Casio/digital look)

Use the **DSEG** family (SIL OFL, free): `DSEG7` = 7-segment **digits**,
`DSEG14` = 14-segment **alphanumeric**, `DSEGWeather` = weather glyphs.

- Drop `.ttf`s in `assets/<target>/fonts/` and reference them **relative to the
  asset root** in a `TEXT` widget: `font: "fonts/DSEG7Classic-Bold.ttf"`.
- **Glyph coverage matters:** DSEG7 is digits + `:` only (no letters) — use it
  for the big time/seconds; DSEG14 has A–Z, 0–9, and `°`, `%` — use it for
  date/day/labels/battery.
- **DSEGWeather** icons live on chars `0`–`9` (1=sun, 2/8=cloud, 3–7=rain, 0=storm).
  Map the Weather sensor `index` → a glyph char.
- **Ghost segments** (authentic Casio look): draw a faint `"88:88"` in a colour
  slightly darker than the panel *behind* the real time.

## Analog hands — the clipping trap

`IMG` supports rotation (`angle`, `center_x`, `center_y`; update with
`setProperty(hmUI.prop.ANGLE, deg)`), but **a rotated `IMG` is clipped to its
original image rectangle**. A tall/narrow hand image gets sliced off as it
rotates toward horizontal.

**Fix:** make each hand image a **square** whose half-size ≥ the hand length,
with the **pivot at the image centre**, and the hand drawn pointing up. Then the
hand sweeps within the box at every angle. Place it so the image centre maps to
the dial centre:

```js
// hand.png is 116×116, pivot (58,58), hand points up from centre
HOUR_HAND = { x: px(dialCx-58), y: py(dialCy-58), center_x: 58, center_y: 58,
              angle: 0, src: "hour.png" };
// in the 1s tick (0° = up, clockwise):
hourHand.setProperty(hmUI.prop.ANGLE, (h % 12) * 30 + m * 0.5);
minuteHand.setProperty(hmUI.prop.ANGLE, m * 6);
```

(Direction was clockwise-positive as expected. `IMG_POINTER` is the built-in
alternative if you'd rather the OS drive the hands from system time.)

## Sensors

- **Weather:** `import { Weather } from "@zos/sensor"` →
  `new Weather().getForecast().forecastData.data[0]` has `.high`, `.low`, `.index`.
- **Battery:** `import { Battery } from "@zos/sensor"` →
  **`new Battery().getCurrent()`** returns 0–100. No permission needed for a
  watchface.
  - ⚠️ **Read from a FRESH instance each update — do not cache.** On-device, a
    `Battery` instance created/held right after a `Weather` sensor returned
    invalid data (battery cell blank); a fresh `new Battery()` per read reported
    the level correctly.
- Getting battery from `getDeviceInfo()` is **not** possible — it has no battery
  field (only width/height/screenShape/deviceName/keys/source/uuid).

## Runtime caveats (QuickJS)

- Template literals, `Math`, `Date`, `isNaN` are available and work on-device.
- Be cautious with less-common globals; guard numeric validity with `v >= 0`
  (also excludes `NaN`) rather than reaching for `isFinite`.

## On-device debugging

Device-side `console.log` is **not** surfaced by the bridge. To inspect a value
or an error, render it to a **temporary on-screen `TEXT` widget** (use the
**system font** — omit `font` — so it renders lowercase and punctuation, unlike
DSEG), deploy, and screenshot. Encode probes compactly, e.g.
`"tB=" + typeof Battery + " gc=" + String(v) + ":" + typeof v`. Remove the
diagnostic once fixed. This is how the battery caching bug above was pinned down.

## Deploy & verify

See [`deployment.md`](deployment.md) and [`zeus-bridge.md`](zeus-bridge.md).
Fast loop: keep the bridge connected, then per change → `install -t "…"` →
`screenshot` → read (~80s).
