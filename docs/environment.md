# Environment notes (Windows)

Quirks of the dev environment that repeatedly matter when automating Zepp OS work.

## Interpreters & tools

| Tool | Availability | Notes |
|------|--------------|-------|
| **Node.js** | ✅ on PATH (via nvm) | `zeus` itself is a Node CLI. Use Node for scripting/drivers. |
| **Python** | ❌ NOT usable by default | The `python`/`python3` commands hit the **Windows Store alias** and fail (`Python was not found…`). Don't assume Python. Use **Node** or **PowerShell + .NET (GDI+)** instead. |
| **git** | ⚠️ installed but often **not on PATH** | Find it at `C:\Program Files\Git\cmd\git.exe`. Call it by full path, or add to PATH. |
| **zeus** | ✅ on PATH | See [`deployment.md`](deployment.md). Some subcommands are interactive. |

## npm registry can be TLS-blocked — use a mirror

In this environment the default npm registry was **TLS-blocked**, so
`npm install` (needed for `@zeppos/zml`, `@zeppos/device-types`, etc.) failed.
A working mirror:

```powershell
npm config set registry https://mirrors.cloud.tencent.com/npm/
npm install
```

`zeus build` bundles whatever is in `node_modules`, so getting deps installed via
the mirror is enough — no per-project registry pinning was needed.

## Image processing without Python — use GDI+ (PowerShell + System.Drawing)

`System.Drawing` (GDI+) is reliably available and covers most watchface asset
needs. Load once with `Add-Type -AssemblyName System.Drawing`.

Recipes proven useful:

- **Crop + scale** a source image into a target canvas (e.g. fit a photo into a
  466×466 face) with `Graphics.DrawImage(bitmap, destRect, srcRect, GraphicsUnit.Pixel)`
  and `InterpolationMode = HighQualityBicubic`.
- **Circular mask preview** (simulate a round watch): fill the canvas, then
  `Graphics.SetClip(GraphicsPath.AddEllipse(...))` before drawing, so pixels
  outside the display circle are excluded. For the real `background.png`, fill
  the outside-circle area with **black** so the corners aren't distracting.
- **Render text with a custom TTF** (to preview LCD fonts, or build a glyph
  sheet): `PrivateFontCollection.AddFontFile(path)`, then
  `New-Object System.Drawing.Font($family, $sizePx, $style, [GraphicsUnit]::Pixel)`.
  DSEG fonts expose families `"DSEG7 Classic"`, `"DSEG14 Classic"`, `"DSEG Weather"`.
- **Transparent hand images**: draw a rounded-cap line on a `Bitmap` cleared to
  `Color.Transparent`, save as PNG.
- **App/watchface icon**: draw onto a square `Bitmap` (the default `icon.png` was
  **248×248**, `Format32bppArgb`) — e.g. a filled circle background + a themed
  shape. A water-droplet icon was built with a teardrop `GraphicsPath` (two
  Béziers + a bottom `AddArc`) filled with a `LinearGradientBrush`, plus a small
  translucent ellipse highlight. Write the same file to every `assets/common.<shape>/`
  folder (`common.r` and `common.s`).
- **Render a scannable QR from terminal block-art**: `zeus preview` prints the QR
  as half-block characters (`█ ▀ ▄`). Each char = 2 vertical modules
  (`█`=both, `▀`=top, `▄`=bottom, space=none). Reconstruct the module matrix and
  draw black/white squares (+ a ~4-module white quiet zone) to get a clean PNG a
  phone can scan.

> PowerShell gotcha: `New-Object System.Drawing.Bitmap((expr1),(expr2))` can bind
> the two args as a single array and throw "Parameter is not valid." Precompute
> ints and use `New-Object System.Drawing.Bitmap -ArgumentList $w, $h`.

## Where things land

- **Screenshots** from `zeus bridge screenshot` are written to
  `C:\Users\<user>\Desktop\screenShot.png` (overwritten each time — copy it away
  if you need history).
- **Build output** is `dist\*.zab` (a zip: nested per-device `*.zpk` →
  `device.zip` → `assets/`, `page/`, `app.json`).
- **Pasted chat images** (if a user pastes a screenshot) tend to appear under
  `%TEMP%\copilot-image-*.png`.

## `zeus` rewrites `.gitignore` on build/dev

Running `zeus` (observed with `zeus dev` / build) **overwrites the project's
`.gitignore` with its own template** — it **adds `package-lock.json`** and
**drops custom entries** (e.g. a scratch `_investigate/` dir). This shows up as
an unexpected ` M .gitignore` after every deploy, and can wrongly ignore
`package-lock.json` or un-ignore your scratch dirs.

- After a `zeus` run, expect `.gitignore` to be modified; **revert it** if you
  keep custom entries: `& 'C:\Program Files\Git\cmd\git.exe' checkout -- .gitignore`.
- **Never stage/commit `.gitignore`** as part of a code change unless you
  actually intend the zeus-template version.
- If a subagent commits after a deploy, tell it explicitly to leave `.gitignore`
  alone and revert it before committing.

## Phone/app dependency

`zeus bridge connect` connects through the **Zepp app on the paired phone**
(reported as `app-Android` / `app-iOS`). The phone app must be online/connected.
In practice `connect` may or may not require a phone action (approve/scan) — be
ready to surface a prompt to the human if one appears.
