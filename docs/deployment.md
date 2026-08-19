# Deploying a Zepp OS watchface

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
