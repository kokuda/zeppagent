# Zepp OS Agent Knowledge Base

A living collection of **lessons, skills, agent briefs, and scripts** to help AI
agents (and humans) work effectively in the **Zepp OS / Amazfit watchface**
ecosystem. It is distilled from real, verified work building and deploying a
watchface with the `zeus` toolchain.

> Status: **living document** — keep appending verified lessons as they are
> learned. Prefer facts you have actually observed on-device/CLI; mark anything
> unverified as such.

## Verified context

These notes were verified on:

- **OS/shell:** Windows + PowerShell
- **Toolchain:** `zeus` CLI (Zepp OS dev tools), Node.js (nvm)
- **Device:** Amazfit **Active 3 Premium** (round, **466 x 466**), Zepp OS 4.x
- **App type:** watchface (`appType: "watchface"`, `WatchFace({...})`)

Things differ across devices and `zeus`/OS versions — re-verify when the target
changes.

## Contents

### `docs/` — lessons learned
| File | What it covers |
|------|----------------|
| [`docs/deployment.md`](docs/deployment.md) | `zeus` CLI commands; deploying via **preview QR** and via the **bridge**; build timing |
| [`docs/zeus-bridge.md`](docs/zeus-bridge.md) | Automating the **interactive** `zeus bridge` REPL (persistent driver), connect → install → screenshot, gotchas |
| [`docs/watchface-dev.md`](docs/watchface-dev.md) | Watchface architecture, layout scaling, **LCD fonts**, **analog hands**, **sensors** (battery/weather), on-device debugging |
| [`docs/environment.md`](docs/environment.md) | Windows env quirks: Python/Node/Git availability, GDI+ image recipes |
| [`docs/watchface-bin-format.md`](docs/watchface-bin-format.md) | The older Huami **HMDIAL/BMd** `.bin` watchface format and decoders |

### `skills/` — reusable, task-oriented procedures
| Skill | Use when |
|-------|----------|
| [`skills/deploy-zepp-watchface`](skills/deploy-zepp-watchface/SKILL.md) | You need to get a built watchface onto a physical watch |
| [`skills/debug-zepp-on-device`](skills/debug-zepp-on-device/SKILL.md) | Device-side JS misbehaves and you can't see its `console.log` |
| [`skills/build-zepp-watchface-ui`](skills/build-zepp-watchface-ui/SKILL.md) | You're laying out/coding a watchface UI (fonts, panels, hands) |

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
