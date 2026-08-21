# Automating the `zeus bridge` interactive REPL

`zeus bridge` connects to the Zepp app/simulator and exposes a REPL for
installing and screenshotting on a real device. It is the fastest verify loop,
but it is **interactive** — there are **no non-interactive flags**
(`zeus bridge --help` shows only `-h/-v`), so you must drive its stdin.

## Inner commands

The `bridge$` prompt accepts:

```
help                 List commands
connect [options]    Connect an online App/Simulator debug client
install [options]    Install app/watchface   (-t "<target>", --resize, --png2vg)
uninstall [appid]    Uninstall
screenshot           Screenshot current watch (OS 2.0+)
exit                 Quit
```

- `connect` selects from **online debug clients** the Zepp app reports (e.g.
  `app-Android`). If only one is online, no chooser appears.
- `install -t "Amazfit Active 3 Premium"` — target is the **display name**.
  `install` **rebuilds from source**, so it picks up your latest code.
- `screenshot` writes to `C:\Users\<user>\Desktop\screenShot.png` (overwritten).

### The bridge also drives the **simulator**

`connect` will pick a running **simulator** as its debug client
(`[ℹ] successfully connected to Simulator.`), and `screenshot` then captures the
**simulator** framebuffer to the same `Desktop\screenShot.png`. This is the
reliable way to read a simulator's on-screen state from automation. Caveats
observed (Windows, Zepp OS 4.x):

- **`zeus dev` and the bridge both want the simulator connection** — stop the
  `zeus dev` watcher before `connect`, or the bridge can't attach. Typical loop:
  `zeus dev -t "<Device>"` to load the sim → kill it → bridge `connect` +
  `screenshot`.
- **Bridge `install` to the simulator FAILED here** (`[ℹ] install failed`) — load
  the sim with `zeus dev` instead, then use the bridge only to `screenshot`.
- **Device-side `console.log` is NOT in the bridge log for the simulator
  either** (same as real devices — only side-service logs appear). To read
  device values from the sim, use an **on-screen overlay + screenshot**, not
  logs.

## Driving it: persistent driver + control file + log file

There is no tool to write to a running process's stdin, so run a small **Node
driver** that keeps the bridge alive and bridges files ↔ stdin/stdout. See
[`../scripts/bridge_driver.js`](../scripts/bridge_driver.js).

```powershell
# 1) start the driver DETACHED (async + detach) so it survives across turns
node scripts\bridge_driver.js        # honors ZEPP_PROJECT_DIR / ZEPP_BRIDGE_IO

# 2) send commands by appending lines to the control file
Add-Content .\_investigate\bridge_cmd.txt -Value 'connect'
Add-Content .\_investigate\bridge_cmd.txt -Value 'install -t "Amazfit Active 3 Premium"'
Add-Content .\_investigate\bridge_cmd.txt -Value 'screenshot'

# 3) read output
Get-Content .\_investigate\bridge_log.txt -Tail 40

# 4) finish
Add-Content .\_investigate\bridge_cmd.txt -Value '__EXIT__'
```

### Success markers to poll for

```
[ℹ] successfully connected to app-Android.
[ℹ] Install watchface result: success
[✔] screenShot path:C:\Users\<user>/desktop/screenShot.png
```

## The phone step

`connect` *may* require a human action on the phone (approve/scan/enable
bridge). In observed runs with the Zepp app already connected, **no** phone step
appeared. If a QR / code / "waiting" prompt shows up:

- **Do not hang.** Report the raw prompt (copy any QR block-art verbatim) so a
  human can act, and **leave the detached bridge running** so the connection can
  complete. Resume with `install` afterward.

## Gotchas (learned the hard way)

- **Keep stdin open.** Feeding a finite piped command list closes stdin (EOF) and
  crashes zeus's readline/inquirer (`ERR_USE_AFTER_CLOSE: readline was closed`).
  The driver never sends EOF until `__EXIT__`.
- **Stale bridge = `1006: Client already bound`.** If a previous `zeus bridge`
  process is still bound, stop it (by PID) and restart the driver.
- **`设备重复` spam.** `install` prints many `设备重复` ("device duplicate") lines
  before succeeding — noisy but harmless; filter them when reading the log.
- **Inner-command echo.** The driver's stdin write echoes char-by-char in the log
  (`bridge$ i…bridge$ in…`); ignore it and look for the `[ℹ]`/`[✔]` result lines.
- **Device `console.log` is NOT in the bridge log.** Only **side-service** logs
  appear (scope `side-…`, module `main.console.out`). To see device-app values,
  use an **on-screen diagnostic** (see [`debug-zepp-on-device`](../skills/debug-zepp-on-device/SKILL.md)).
- **Notifications can cover the face.** A watch notification (e.g. a meeting
  reminder) may appear in a screenshot instead of the watchface — wait for it to
  clear and re-screenshot.
- **Menu fallback.** If an inquirer menu does appear, you can submit the
  highlighted item by writing an escape sequence to the control file
  (`\u001b[B` = Down, then a newline), but prefer `-t "<Display Name>"` to avoid
  the menu entirely.

## Connection stability (the flaky parts)

- **Keep the watch AWAKE during `install`.** The package transfers over BLE; if
  the watch sleeps mid-transfer the install **hangs indefinitely** at
  `Start install watchface` (the device goes silent, sometimes with
  `close error not find <appId>`). Wake the watch and keep it active for the
  ~90s transfer.
- **The Zepp app disconnects after idle.** After a gap, `connect` reports
  `No connectable online App or Simulator`. A human must reopen the Zepp app /
  re-enable its bridge connection, then `connect` again. A **stalled install can
  itself drop** the app connection.
- **A build error can crash the whole bridge.** e.g. `ENOTEMPTY` while removing
  `dist\<target>-ZPS-…` → `Build package error, the package name is undefined` →
  `[bridge exited code=1]`. Recover: stop the driver **and** bridge `node`
  processes by PID, delete `dist\*` (a stale/locked build dir is the cause),
  restart the driver, `connect`, and re-`install`.
- **When the bridge gets flaky, fall back to the QR:** `zeus preview -t "<Device>"`
  pushes through the Zepp **cloud** — no live BLE bridge to babysit.
