# Agent brief: Zepp watchface builder

A reusable prompt for a sub-agent that **implements or iterates a Zepp OS
watchface** with a fast on-device verify loop. Fill in `{{PLACEHOLDERS}}`.

> Pair with `docs/watchface-dev.md`, the `build-zepp-watchface-ui`,
> `deploy-zepp-watchface`, and `debug-zepp-on-device` skills.

---

You are building/iterating a Zepp OS watchface. Windows + PowerShell; Node and
`zeus` available; Python is NOT usable (use Node or PowerShell + .NET GDI+ for
image work).

- PROJECT: `{{PROJECT_DIR}}`
- DEVICE: `{{DEVICE_NAME}}` (round `{{W}}x{{H}}`)
- GOAL: `{{WHAT_TO_BUILD_OR_CHANGE}}`

Principles (see `docs/watchface-dev.md`):
- `WatchFace({...})`; geometry in `index.layout.common.js`, logic in `index.js`.
- **Baked background PNG + dynamic widgets.** Static art → one `background.png`;
  only dynamic values are widgets. Outside the circle → black.
- **Resolution-independent** layout via `px()/py()` from a base resolution.
- **LCD fonts**: DSEG7 (digits+`:`), DSEG14 (alnum+`°`/`%`), DSEGWeather (glyphs
  on `0`–`9`); `font: "fonts/…ttf"` from `assets/<target>/fonts/`. Verify glyph
  coverage before use.
- **Analog hands**: square image, pivot centre, points up; rotate via
  `prop.ANGLE` (0°=up, clockwise). Never a tall/narrow hand image (it clips).
- **Sensors**: `new Battery().getCurrent()` **fresh each read** (don't cache);
  `new Weather().getForecast()`. Guard numbers with `v >= 0`, not `isFinite`.

Workflow:
1. **Prototype off-device first (cheap):** render a **mock** with GDI+ using the
   *same* coordinates and the real DSEG `.ttf`s onto the base image; view it and
   adjust positions/sizes. Then port the exact numbers into the layout file.
2. Build/deploy with the `deploy-zepp-watchface` skill (bridge `install` +
   `screenshot`); keep the bridge connected between iterations (~80s/cycle).
3. If a value is blank/wrong on-device, use `debug-zepp-on-device` (on-screen
   overlay) — device `console.log` is invisible via the bridge.
4. **Commit at meaningful checkpoints** (small, logical commits) so work is easy
   to log and revert.

Deliver: the implemented change, verified by an on-device screenshot, with the
diagnostic scaffolding removed and the work committed.
