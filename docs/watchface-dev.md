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

### Source image dimensions are not necessarily runtime dimensions

With a common round asset set targeting 480/466/454, Zeus 1.9.3 used a 480px
asset design width. A 466px source background became **452px** on the 466px
target, and 24px source glyphs became **23px**. The resizer uses
`floor(imageWidth * targetWidth / designWidth)` for these assets. Confirm the
effective design width and packaged image dimensions; do not assume that a
466px source PNG stays 466px just because the target is 466px.

Widget positions and image pixels are separate coordinate systems. To align
an overlay to a point within a bitmap, scale the point by the **packaged image
size / source image size**, then add the image widget's origin. Use the
packaged glyph canvas for rotation pivots too. Applying only a whole-face
nudge to source pixels produced curved text outside the lower-right LCD even
though source-mask tests passed. Corrected scaling and a fixed-radius arc were
verified with simulator screenshots; the existing background was not reframed.

The converted image header can contain a padded row width (for example 464
for a 452px image); distinguish storage padding from logical image dimensions.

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

### Whole-face centering — measure the *on-device screenshot*, not the source

Two different things make a face look off-centre; diagnose which before you act.

1. **The round-mask illusion.** Curved-region edge crops include the masked
   corner *outside* the display circle, so a perfectly centered face can look
   like it has "extra black on the right/bottom" when that black is just the
   round mask + the design's own dark areas. A wider-than-tall face fills the
   circle's width (tiny L/R margin) but keeps a larger top/bottom margin you
   can't reclaim without clipping edge labels. To judge the *design*, measure at
   the **4 cardinal points** (top/bottom/left/right centre), NOT curved crops.

2. **A real device rendering offset (this actually happens).** On the **Amazfit
   Active 3 Premium**, the watch renders the whole 466×466 framebuffer **shifted
   up-and-left by ~7px** on the physical panel — even though `background.png` is
   perfectly centered. Result: genuinely asymmetric margins (measured left 4 /
   right 15, top 15 / bottom 27) that the user *correctly* sees as the face
   "shifted up-left, too much space bottom-right." This is **not** the illusion
   above and **is** fixable.

**The definitive test:** pull a real **on-device screenshot** (`zeus bridge` →
`screenshot`) — never the simulator or the source PNG — and compute the content
bounding box (pixels brighter than ~45 grey). Compare margins. If left≠right or
top≠bottom by more than a couple px, the device is offsetting the framebuffer.

**Fix — translate the whole face, don't scale, don't re-bake:**

- Shift **everything** down-right by the measured half-difference:
  `DX=(right−left)/2`, `DY=(bottom−top)/2` (here ≈ 6 and 8 after a prior 2px
  nudge — expect ~6–8px).
- Keep **one source of truth**: a `FACE_DX/FACE_DY` pair plus *position* helpers
  `X(v)=(v+FACE_DX)*scaleX`, `Y(v)=(v+FACE_DY)*scaleY`, kept separate from the
  *size* helpers `px/py` (sizes must NOT shift). Convert every `x:`/`y:` to
  `X()/Y()`.
- Shift the background the same way by **drawing the IMG at the offset**
  (`x: X(0), y: Y(0)` instead of `0,0`) — no PNG re-bake needed. The exposed
  top-left black wedge is pushed back off-screen by the very device offset you're
  compensating, so it doesn't show.
- **Do NOT enlarge/zoom** to "fill" the margin — that clips the outer decorative
  labels (CASIO/ILLUMINATOR/WR100M) and is the wrong instinct here. The margins
  were asymmetric (a shift), not too-large (a scale).

Verify by re-measuring a fresh on-device screenshot and iterate (one deploy is
usually enough): the Amazfit fix landed at left 11 / right 9, top 21 / bottom 21.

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

- **System time format:** import `getTimeFormat` and `TIME_FORMAT_24` from
  `@zos/settings` (API level 2.1+) to follow the watch's **Watch Face and
  Time** 12/24-hour preference. `getTimeFormat()` returns the numeric hour
  format constant; it is preferable to duplicating a phone-app setting in a
  watchface. The documented reference is
  [`getTimeFormat`](https://docs.zepp.com/docs/reference/device-app-api/newAPI/settings/getTimeFormat/).

- **World Clock (documented API 3.0+):**
  [`WorldClock`](https://docs.zepp.com/docs/reference/device-app-api/newAPI/sensor/WorldClock/)
  exposes `getCount()`, `getInfo(index)` and `destroy()`. Each city's record
  includes `city`, `cityCode`, `hour`, `minute`, `timeZoneHour` and
  `timeZoneMinute`. Prefer reported hours/minutes instead of deriving offsets
  or DST yourself; destroy the sensor when the face is destroyed. The reference
  page lists no permission code.
  - **Configured clocks are not the selectable-city catalogue.** The official
    [API source](https://github.com/zepp-health/zeppos-docs/blob/c08725b2cfa3398d9e4da9379a2d83abaf3475a6/docs/reference/device-app-api/newAPI/sensor/WorldClock.mdx#L12-L37)
    explicitly limits both reads to configured clocks and gives San Francisco
    / `SFO` as an example, not a complete code list or an IATA-code guarantee.
    Public-source research on 2026-09-17 found no verified complete stock Zepp
    picker catalogue for Active 3 Premium. This is a search limitation, not
    proof that no such source exists.
    Gadgetbridge's public
    [Zepp OS synchronization implementation](https://codeberg.org/Freeyourgadget/Gadgetbridge/src/commit/d76fd6916f72b93f01570a51de45a0d39072d60a/app/src/main/java/nodomain/freeyourgadget/gadgetbridge/service/devices/huami/zeppos/services/ZeppOsWorldClocksService.java#L102-L125)
    sends phone-provided code and label separately. Its
    [editor](https://codeberg.org/Freeyourgadget/Gadgetbridge/src/commit/d76fd6916f72b93f01570a51de45a0d39072d60a/app/src/main/java/nodomain/freeyourgadget/gadgetbridge/activities/WorldClockDetails.java#L87-L100)
    uses Java timezone IDs, not an extracted stock Zepp city list; do not use
    it to claim complete stock-picker coverage or arbitrary-code support on a
    particular watch. For a compact catalogue-based lookup, obtain a lawfully
    sourced picker inventory and actual code/name pairs, pin app version,
    platform, locale/region and firmware, verify its loading path and
    redistribution rights, then test every row. Version/locale stability and a
    firmware whitelist remain unverified. Configured-clock batches alone
    cannot establish a complete inventory.
  - Active 3 Premium hardware observation (2026-09-16; firmware version not
    captured): construction and `getCount()` work (six configured cities),
    but `getInfo(0)` throws `TypeError: not a function`. On-device function
    introspection showed `getInfo(e=0){return
    this.instance.getWorldClockCountInfo(e)}`. The underlying `instance`
    exposes `getWorldClockInfo`, while `getWorldClockCountInfo` is undefined.
    Calling `instance.getWorldClockInfo(0)` returned a valid record:
    `{"city":"Vancouver","timeZoneHour":-7,"timeZoneMinute":0,"hour":15,"minute":23,"cityCode":"YVR"}`.
    The [legacy WORLD_CLOCK documentation](https://docs.zepp.com/docs/watchface/api/hmSensor/sensorId/WORLD_CLOCK/)
    has the same naming inconsistency: its heading says
    `getWorldClockCountInfo`, but its example calls `getWorldClockInfo`.
    A narrowly detected workaround can call `sensor.instance.getWorldClockInfo(index)`
    when that function exists and `getWorldClockCountInfo` does not; otherwise
    keep the public `sensor.getInfo(index)` path. `instance` is an implementation
    detail, so feature-detect it, preserve the native receiver, and validate
    returned data. Do not catch arbitrary errors and turn them into empty lists.
    Keep the wrapper's normal `getCount()` and `destroy()` lifecycle.
    The production workaround was then verified on the watch: tapping cycled
    cities, the user confirmed times against the World Clock app, and screenshots
    showed New York and London with different analog hours while local digital
    seconds advanced. DST transitions were not tested.
  - Simulator observation (2.1.2, T-Rex 3 Pro 44mm profile v1.0.0):
    `new WorldClock()` throws `Error: sensor[29] create error`. Its Sensor tab
    exposes heart rate, calories and steps, not a World Clock editor. This
    does **not** establish real-watch availability or behavior. Validate city
    synchronization on hardware; simulated records can test rendering/selection
    but must remain outside the production runtime.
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

- **WatchFace callback state:** in the T-Rex 3 Pro 44mm simulator, assigning
  a new object to a top-level field in `onInit` left that field at its declared
  `null` value inside a later method. Mutating a shared nested state object
  instead preserved selection and label updates across callbacks. Keep
  callback-shared state in such an object, like the usual `w: {}` widget map;
  reset its contents in the lifecycle and test with separate callback receivers.
  This is a simulator observation, not a claim about every firmware's internals.
- **Scrolling text (documented):** `hmUI.text_style.NONE` scrolls overflow;
  avoid setting the same text each second, which can restart scrolling. Use
  the system font for localized city names rather than a digits-only font.
  See the [TEXT reference](https://docs.zepp.com/docs/reference/device-app-api/newAPI/ui/widget/TEXT/).
- **Invisible touch target (simulator-verified):** a `BUTTON` with the same
  fully transparent PNG for both `normal_src` and `press_src` leaves underlying
  hands/text visible and receives ordinary clicks in a watchface. The T-Rex 3 Pro
  44mm profile was manually tested through a three-city cycle. Both image
  properties must be provided together per the
  [BUTTON reference](https://docs.zepp.com/docs/reference/device-app-api/newAPI/ui/widget/BUTTON/).
- **Curved lettering:** the TEXT reference documents `start_angle`,
  `end_angle`, `radius` and `mode`. In simulator 2.1.2 with the T-Rex 3 Pro
  44mm profile, a TEXT with a circular bounding box, `start_angle: 0`,
  `end_angle: 180`, `radius: 66` and `mode: 1` still rendered straight.
  Do not assume those documented parameters work on that firmware. Individual
  square glyph PNGs in IMG widgets, positioned and rotated using `prop.MORE`,
  did render a curved, changing label correctly. Keep ink within a circle
  inside each square canvas to avoid the same rotation clipping as hands.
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
