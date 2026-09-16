# Deploying a Zepp OS watchface or app

> The `zeus` build/preview/bridge flow is the **same for a watchface and an app**
> (`appType: "app"`) — the commands, timing, and target-by-display-name rules all
> apply to both. App-only differences (the `app-side.zip` artifact, store
> publishing) are called out below and in [`app-dev.md`](app-dev.md).

## `zeus` CLI at a glance

Run `zeus <command> -h` for options (help is quick and non-interactive).

| Command | Purpose |
|---------|---------|
| `zeus login` / `zeus logout` | Auth to your Zepp developer account |
| `zeus status` | Login + emulator/bridge connection status |
| `zeus build` | Production build → `dist/*.zab` |
| `zeus preview` | Build + emit a **QR code** to install/preview on a device |
| `zeus bridge` | **Interactive** REPL: `connect` / `install` / `screenshot` / `uninstall` |
| `zeus dev` | Development mode (watch/hot-reload) |
| `zeus prune` | Remove intermediate products from build artifacts |
| `zeus config` | Get/set config values |

### Always target the device explicitly

Interactive subcommands fall back to an **inquirer menu** to pick a device, which
**crashes under automation** (no TTY). Pass the **display name** with `-t`:

```
zeus preview -t "Amazfit Active 3 Premium"
zeus install -t "Amazfit Active 3 Premium"   # inside the bridge
```

The target is the **display device name**, not an internal code name
(`install -t cologne` triggered a menu even though `cologne` is the internal key).

## Method 1 — Preview QR (no cable/bridge)

```
zeus preview -t "Amazfit Active 3 Premium"
```

- Builds, then prints a QR (as terminal block-art) and an expiry (~1 week).
- **Scan it with the Zepp app** (scan/＋ in the app) → the Zepp cloud pushes the
  build to the paired watch. The process then exits — the QR is a cloud link, so
  nothing needs to keep running.
- To hand the QR to a human cleanly, convert the block-art to a PNG
  (see [`environment.md`](environment.md) → "Render a scannable QR").

Good for: a one-shot install, or when you don't have a live bridge.

## Method 2 — Bridge (fast iterate/verify loop)

The bridge gives `connect → install → screenshot`, ideal for automated verify.
Because it's an interactive REPL, drive it with the persistent driver — see
[`zeus-bridge.md`](zeus-bridge.md). Once connected, a single
`install → screenshot` cycle is ~**80 seconds**.

Good for: tight code→deploy→screenshot loops.

## Build timing (set expectations)

- **First build is slow** (~8 min): cold cache + font processing across all
  declared device sources.
- **Subsequent builds are ~80s** (cache warm). `install` inside the bridge
  rebuilds from source, so it picks up code changes automatically.
- Trimming `app.json` `platforms` to a single size did **not** reduce build time
  in practice (it still built 4 device sources) — don't bother; keep full
  multi-size support.
- Most of a steady-state cycle is packaging + **BLE transfer** to the watch, not
  JS/asset processing (which is sub-second).

## The build artifact

`dist/<appId>-<name>-<ver>-<ts>.zab` is a zip containing:

```
<hash>.zpk (one per device source) → app-side.zip + device.zip
device.zip → app.bin, app.json, page/index.bin, assets/ (background.png,
             hour.png, minute.png, fonts/*.ttf, worldmap.png, raw/…)
```

Custom `.ttf` fonts are bundled as-is under `assets/fonts/`.

- **Watchface vs app:** a **watchface** `.zpk` has essentially just the
  `device.zip`. An **app** (`appType: "app"`) additionally contains an
  **`app-side.zip`** — the compiled **phone-side service** that does the app's
  networking (see [`app-dev.md`](app-dev.md)).

## Publishing an app (not just side-loading)

The `.zab` from `zeus build` **is the production package**, not a debug build.
There are two ways to get it onto a device:

- **Developer mode (what bridge/preview do):** `zeus dev` / bridge `install` /
  `preview` QR push the build to *your* paired watch for testing. Requires the
  watch to stay in developer mode.
- **Zepp store (official install for anyone):** submit the `.zab` in the **Zepp
  Developer Console** (`console.zepp.com`) → fill in country, category, supported
  devices (auto-detected from the `.zab`), icon, description, **privacy policy**,
  and permissions → submit for review. After approval it installs from the store
  with no developer mode. **Bump `app.json` `version.code`/`name` before each
  submission** (duplicate versions are rejected). *(Per Zepp docs
  <https://docs.zepp.com/docs/distribute/> — the console/review flow was read from
  the docs, not personally exercised here.)*

## Method 3 — Simulator (`zeus dev`)

### Host-only JavaScript in the project tree

The portable CLI at `C:\dev\tools\zeus` was observed scanning host-only
`tools\*.test.js` while building a watchface (2026-09-16). A root build failed
with Rollup `Could not resolve "./measure-background"` from a Node test even
though that test was not imported by any watchface module. The assembler's
file collection uses broad globs; `.gitignore` is not a packaging exclusion.

For validation, create a runtime-only staging directory inside the project,
copy `app.js`, `app.json`, package files and the runtime directories
(`assets`, `page`, `setting`, `utils`, installed `node_modules`, plus any other
runtime modules the project uses), and run `zeus build` / `zeus dev` there.
Byte-compare staged inputs against the final sources before relying on the
result. Do not delete development tools or change runtime imports to avoid
the bundler. Keep staging outputs out of git. This also isolates build/dev
artifacts from unrelated work.

### Connecting and selecting a profile

`zeus dev -t "<Display Device Name>"` connects to the **running Zepp OS
simulator** (`http://127.0.0.1:7650`), builds, side-loads, and then **watches**
for source changes and hot-reloads. Check `zeus status` first — it prints
`simulator connect status: connected` and the host/port when a simulator is up.

Gotchas learned here (Windows, Zepp OS 4.x sim, Active 3 Premium project):

- **The simulator loads your build only when the `-t` target's device source
  matches the device the simulator is emulating.** `-t` picks which per-device
  `.zpk` is built (the log prints `device sources: …`). If those sources don't
  match the simulator's selected device, the simulator **silently shows its own
  stock/default watchface** (the Biocharge/HRV face) — **no error** is printed;
  `zeus dev` still says `refreshing simulator`. Fix: pass the `-t` name of the
  device the simulator is actually emulating (e.g. `-t "Amazfit T-Rex 3 Pro (44mm)"`
  built sources `10682624/…25/…27`, which that profile then loaded).
- **The simulator's device *label* can misreport its runtime profile.** A
  simulator whose UI claimed **"Amazfit Active 3 Premium"** actually returned
  `getDeviceInfo()` = **width 480, height 480, deviceSource 10813699,
  deviceName "Amazfit Active Max"**. Since a watchface scales off
  `getDeviceInfo()` width/height, a wrong profile silently yields the wrong
  layout. **Trust `getDeviceInfo()`, not the label** — confirm with a temporary
  on-screen overlay printing `width/height/deviceSource/deviceName` +
  `screenshot` (see [`../skills/debug-zepp-on-device`](../skills/debug-zepp-on-device/SKILL.md)),
  not the simulator's device menu.
- **466×466 round stand-in.** For a 466×466 device (e.g. Active 3 Premium,
  sources `10944768/…`), the **T-Rex 3 Pro (44mm)** profile (`10682624`) reports
  a genuine **466×466** and reproduces the layout faithfully — a usable
  substitute when the intended profile misreports its size. Any real 466×466
  round profile works; only `getDeviceInfo()` width/height + round shape matter
  to the layout, not the model/keyNumber.
- **Simulator is not authoritative for the on-hardware panel offset.** It renders
  the framebuffer honestly, so a face that applies a real-device centring nudge
  will look *shifted* in the sim even when the device is correct. Judge centring
  from a real-watch screenshot; use the sim for logic/content and layout *scale*.
