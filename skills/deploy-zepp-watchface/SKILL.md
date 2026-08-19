---
name: deploy-zepp-watchface
description: Deploy a built Zepp OS watchface to a physical Amazfit/Zepp watch and capture a screenshot to verify it, using the interactive `zeus bridge` (fast loop) or a `zeus preview` QR code. Use when you need to get a watchface onto a real device or verify a change on-device.
---

# Deploy a Zepp OS watchface to a device

Target the device explicitly by **display name** (e.g. `Amazfit Active 3 Premium`).

## Prerequisites
- A Zepp OS project (has `app.json` with `appType: "watchface"`).
- `zeus` on PATH and logged in (`zeus status` → `login status: logged`).
- The paired phone's **Zepp app online** (bridge connects via `app-Android`/`app-iOS`).

## Fast loop — bridge (preferred for iteration)
The bridge is an interactive REPL with no non-interactive flags, so drive it with
the driver in `scripts/bridge_driver.js`.

1. Start the driver **detached** (survives across turns):
   ```powershell
   node scripts\bridge_driver.js       # set ZEPP_PROJECT_DIR if not cwd
   ```
2. Connect (report + pause if a phone/QR/"waiting" prompt appears — keep the
   detached bridge alive so it can finish after the human acts):
   ```powershell
   Add-Content .\_investigate\bridge_cmd.txt -Value 'connect'
   ```
   Poll `_investigate\bridge_log.txt` for `successfully connected`.
3. Install (rebuilds from source, so it picks up code changes):
   ```powershell
   Add-Content .\_investigate\bridge_cmd.txt -Value 'install -t "Amazfit Active 3 Premium"'
   ```
   Poll for `Install watchface result: success` (~80s once connected).
4. Screenshot and copy it off the Desktop:
   ```powershell
   Add-Content .\_investigate\bridge_cmd.txt -Value 'screenshot'
   Copy-Item "$env:USERPROFILE\Desktop\screenShot.png" .\_investigate\shot.png -Force
   ```
5. **Reuse the connection** for the next change — just repeat steps 3–4. Don't
   restart/reconnect each time (that's what makes it feel slow).

## One-shot — preview QR (no live bridge)
```powershell
zeus preview -t "Amazfit Active 3 Premium"
```
Prints a QR (block-art) valid ~1 week; the user scans it in the Zepp app. To hand
over a clean QR, convert the block-art to a PNG (see `docs/environment.md`).

## Verify
Open/inspect the screenshot. If it shows a **notification** instead of the face,
wait a bit and re-screenshot.

## Troubleshooting
- `1006: Client already bound` → a stale `zeus bridge` is running; stop it by PID, restart the driver.
- Menu appears / `readline was closed` → you closed stdin or omitted `-t`; use the driver (keeps stdin open) and pass `-t "<Display Name>"`.
- Can't see your `console.log` → it's not in the bridge log; use the `debug-zepp-on-device` skill.

See `docs/deployment.md` and `docs/zeus-bridge.md` for detail.
