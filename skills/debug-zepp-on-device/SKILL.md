---
name: debug-zepp-on-device
description: Diagnose misbehaving Zepp OS device-side JavaScript when you cannot see its console output. Renders probe values/errors to a temporary on-screen text overlay, deploys, and reads them from a screenshot. Use when a widget shows nothing/"--", a sensor seems to fail, or behavior differs from expectation on the real watch.
---

# Debug Zepp OS device code with an on-screen overlay

**Why:** device-app `console.log`/logger output is **not** surfaced by
`zeus bridge` (only side-service logs are). The reliable way to see a value or
an exception is to draw it on the watch face and screenshot it.

## Technique

1. Add a **temporary diagnostic `TEXT` widget** over a readable spot. Use the
   **system font** (omit the `font` property) so it renders lowercase and
   punctuation — DSEG fonts can't:
   ```js
   w.diag = hmUI.createWidget(hmUI.widget.TEXT, {
     x: 0, y: 224, w: 466, h: 26, text_size: 14,
     align_h: hmUI.align.CENTER_H, align_v: hmUI.align.CENTER_V,
     color: 0x00ffff, text: "diag",
   });
   ```
2. **Probe the suspect code and write the result to `w.diag`.** Separate each
   step so you can tell *where* it fails, and compare hypotheses in one deploy.
   Example that cracked a battery bug (cached vs. fresh sensor instance):
   ```js
   let dbg = "tB=" + (typeof Battery);
   try {
     const early = this.battery ? this.battery.getCurrent() : "noinst";
     dbg += " E=" + String(early);
     const v = new Battery().getCurrent();          // fresh instance
     dbg += " F=" + String(v) + ":" + typeof v;
   } catch (e) { dbg += " ERR:" + (e && e.message ? e.message : String(e)); }
   w.diag.setProperty(hmUI.prop.TEXT, dbg);
   ```
   Reading `E=noinst F=77:number` revealed: a **fresh** `Battery` works while a
   cached one doesn't.
3. **Deploy fast** with the `deploy-zepp-watchface` skill (bridge `install` +
   `screenshot`), then **zoom the screenshot** to read the cyan text
   (GDI+ nearest-neighbour crop — see `docs/environment.md`).
4. Apply the real fix, then **remove the diagnostic widget and code**.

## Tips
- Keep probe strings short; small text boxes truncate.
- To distinguish "threw" vs "returned bad value", show both `String(v)` and
  `typeof v`, and catch separately around each risky call.
- A notification can cover the face at screenshot time — re-screenshot.
- Watch out for **swallowed exceptions**: a `try/catch` that logs (invisibly)
  then falls back can hide the real cause — surface the caught error on-screen.
