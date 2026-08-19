# Zepp OS Agent Knowledge Base

A living collection of **lessons, skills, agent briefs, and scripts** to help AI
agents (and humans) work effectively in the **Zepp OS / Amazfit** ecosystem —
both **watchfaces** and full **apps**. It is distilled from real, verified work
building and deploying with the `zeus` toolchain.

> Status: **living document** — keep appending verified lessons as they are
> learned. Prefer facts you have actually observed on-device/CLI; mark anything
> unverified as such.

## Verified context

These notes were verified on:

- **OS/shell:** Windows + PowerShell
- **Toolchain:** `zeus` CLI (Zepp OS dev tools), Node.js (nvm)
- **Device:** Amazfit **Active 3 Premium** (round, **466 x 466**), Zepp OS 4.x
- **App types:** a **watchface** (`appType: "watchface"`, `WatchFace({...})`) and a
  data-display **app** (`appType: "app"`, `Page({...})` + phone-side service)

Things differ across devices and `zeus`/OS versions — re-verify when the target
changes.

## Contents

### `docs/` — lessons learned
| File | What it covers |
|------|----------------|
| [`docs/app-dev.md`](docs/app-dev.md) | **App** (`appType: "app"`) development: `Page()` + **phone-side service**, ZML request/response, **networking**, **settings page**, vertical **swiper** pages, `GRADKIENT_POLYLINE` chart, lazy-load/cache |
| [`docs/deployment.md`](docs/deployment.md) | `zeus` CLI commands; deploying via **preview QR** and via the **bridge**; build timing; **publishing** an app |
| [`docs/zeus-bridge.md`](docs/zeus-bridge.md) | Automating the **interactive** `zeus bridge` REPL (persistent driver), connect → install → screenshot, gotchas |
| [`docs/watchface-dev.md`](docs/watchface-dev.md) | **Watchface** architecture, layout scaling, **LCD fonts**, **analog hands**, **sensors** (battery/weather), on-device debugging |
| [`docs/environment.md`](docs/environment.md) | Windows env quirks: Python/Node/Git availability, npm registry mirror, GDI+ image recipes |
| [`docs/watchface-bin-format.md`](docs/watchface-bin-format.md) | The older Huami **HMDIAL/BMd** `.bin` watchface format and decoders |

### `skills/` — reusable, task-oriented procedures
| Skill | Use when |
|-------|----------|
| [`skills/build-zepp-app`](skills/build-zepp-app/SKILL.md) | You're building/changing a Zepp OS **app**'s screens or data flow (Page + side service) |
| [`skills/zepp-app-networking-settings`](skills/zepp-app-networking-settings/SKILL.md) | An app needs to call a web API or store per-user config/**secrets** |
| [`skills/deploy-zepp-watchface`](skills/deploy-zepp-watchface/SKILL.md) | You need to get a built watchface **or app** onto a physical watch |
| [`skills/debug-zepp-on-device`](skills/debug-zepp-on-device/SKILL.md) | Device-side JS misbehaves and you can't see its `console.log` |
| [`skills/build-zepp-watchface-ui`](skills/build-zepp-watchface-ui/SKILL.md) | You're laying out/coding a **watchface** UI (fonts, panels, hands) |

### `agents/` — briefs you can hand to a sub-agent
| Agent | Purpose |
|-------|---------|
| [`agents/zepp-bridge-deployer.md`](agents/zepp-bridge-deployer.md) | Drive the interactive bridge to install + screenshot autonomously |
| [`agents/zepp-watchface-builder.md`](agents/zepp-watchface-builder.md) | Implement/iterate a watchface with a fast on-device verify loop |

### `scripts/`
| Script | Purpose |
|--------|---------|
| [`scripts/bridge_driver.js`](scripts/bridge_driver.js) | Node driver that keeps `zeus bridge` alive and lets you send commands via a control file |

## Top lessons at a glance

1. **Deploy loops are fast if you keep the bridge connected.** Driving an
   already-connected `zeus bridge` directly (install → screenshot) is ~80s.
   The "several minutes" people see is a *cold first build* plus agent/reconnect
   overhead, not the steady-state build.
2. **`zeus bridge` is an interactive REPL with no non-interactive flags** — you
   must drive its stdin with a persistent process, and **keep stdin open**
   (EOF crashes readline/inquirer).
3. **Always pass `-t "<Display Device Name>"`** (e.g. `-t "Amazfit Active 3 Premium"`)
   to `preview`/`install` to skip inquirer device menus that break under automation.
4. **Read the `Battery` sensor from a fresh `new Battery().getCurrent()` each
   time** — a cached instance can return invalid data (blank readout).
5. **A rotated `IMG` (analog hand) is clipped to its image box** — use a
   **square** hand image with the pivot at its **center**.
6. **Device `console.log` is NOT visible in the bridge log** (only side-service
   logs are) — debug with **on-screen diagnostic text** instead.
7. **Bake static art into one background PNG**, layer only dynamic widgets on top.

### App-specific (`appType: "app"`)

8. **A Zepp app has three sides:** device `Page(BasePage(...))`, a **phone-side
   service** `AppSideService(BaseSideService(...))`, and an optional **settings
   page** `AppSettingsPage(...)` — glued by **ZML** (`@zeppos/zml`). Wire each in
   `app.json` `module.{page,app-side,setting}`.
9. **Networking happens on the phone, not the watch.** The device calls
   `this.request({method, params})`; the side service does the `fetch(...)` and
   replies with `res(null, payload)`. **No watch-side internet permission** is
   needed. Keep payloads small (they cross BLE).
10. **Put secrets/config on the settings page, never in source.** Settings-page
    `settingsStorage.*` ↔ side-service `settingsLib.getItem` (read at request
    time). Settings components are **injected globals — do not import them**.
11. **The chart widget is `GRADKIENT_POLYLINE`** (SDK misspelling) and its
    **y-origin is the TOP** — map `y = ((hi - v)/span)*h` or the graph renders
    **upside down**.
12. **Vertical swiper of full-screen pages:** `setScrollMode(SCROLL_MODE_SWIPER)`
    + `PAGE_SCROLLBAR`; **`on_page` fires after a flip, not on load** → render
    page 0 in `build()`. Lazy-load per page and cache (refresh only on demand).
