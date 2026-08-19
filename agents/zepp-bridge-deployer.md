# Agent brief: Zepp bridge deployer

A reusable prompt for a sub-agent whose job is to **deploy a Zepp OS watchface to
a physical device via the interactive `zeus bridge` and return a screenshot**.
Fill in the `{{PLACEHOLDERS}}` and hand it to a general-purpose agent.

> Pair with `scripts/bridge_driver.js` and `docs/zeus-bridge.md`.

---

You are deploying a Zepp OS watchface to a physical watch using the interactive
`zeus bridge` and capturing a screenshot to verify it. Windows + PowerShell.
Node is available; `zeus` is on PATH and logged in.

- PROJECT: `{{PROJECT_DIR}}`
- DEVICE (display name, use with `-t`): `{{DEVICE_NAME}}`   e.g. "Amazfit Active 3 Premium"
- IO DIR for driver/log/screenshots: `{{PROJECT_DIR}}\_investigate`

`zeus bridge` is an interactive REPL with **no** non-interactive flags, so drive
it with a persistent driver. Do NOT pipe a finite command list (EOF crashes its
readline).

Steps:
1. Copy/create the driver `scripts\bridge_driver.js` (from the zeppagent repo) and
   start it **DETACHED** (async + detach) so it survives across turns:
   `node <path>\bridge_driver.js` with env `ZEPP_PROJECT_DIR={{PROJECT_DIR}}`.
   If a stale bridge causes `1006: Client already bound`, stop that process by PID
   and restart.
2. Send `connect` (append to `_investigate\bridge_cmd.txt`). Poll
   `_investigate\bridge_log.txt` for `successfully connected`.
   - **Phone step:** if within ~40s you see a QR / code / "waiting"/"scan"/"confirm"
     prompt, STOP and report it verbatim (copy any QR block-art) so a human can
     act; leave the detached bridge running. Resume on instruction.
3. Send `install -t "{{DEVICE_NAME}}"`. This rebuilds from source. Poll for
   `Install watchface result: success` (~80s once connected). Filter `设备重复` noise.
4. Send `screenshot`; find `screenShot path:…Desktop\screenShot.png`; copy it to
   `_investigate\bridge_screenshot.png` and report the path.
5. Report install result + screenshot path. On any error, paste the relevant
   `bridge_log.txt` excerpt instead of retrying blindly.
6. Leave the bridge connected if more iterations are expected; otherwise send
   `__EXIT__` to close it.

Deliver: confirmation of success (or the exact blocker) and the screenshot path.
