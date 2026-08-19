# Contributing / keeping this current

This is a **living knowledge base** for agents working in the Zepp OS ecosystem.
The value is in facts that are **actually verified**, so keep the bar high.

## When you learn something new

1. **Verify it** (ran the command, saw it on-device/CLI) before writing it as
   fact. Mark anything unconfirmed as *unverified / hypothesis*.
2. Put it in the **right place**:
   - A CLI/deploy behavior → `docs/deployment.md` or `docs/zeus-bridge.md`
   - **Watchface** device-code/API/UI behavior → `docs/watchface-dev.md`
   - **App** (`appType: "app"`) device-code/API/UI, networking, or settings →
     `docs/app-dev.md`
   - Env/tooling quirk → `docs/environment.md`
   - A repeatable procedure → a `skills/<name>/SKILL.md`
   - A reusable sub-agent job → an `agents/<name>.md`
3. **Update the README index** if you add a file, and refresh "Top lessons" if
   it's a big one.
4. **Prefer small, concrete facts** with the *why* and any gotcha, over prose.
5. **Correct** stale entries rather than piling on — note the device/`zeus`/OS
   version something was seen on, since behavior varies.

## Style
- One idea per bullet; include the exact command/API and the observed result.
- Keep skills action-oriented (when to use → steps → verify → troubleshoot).
- Keep agent briefs parameterized with `{{PLACEHOLDERS}}`.

## Provenance
Initial content distilled from building and deploying a Casio-style world-time
**watchface** on an **Amazfit Active 3 Premium** (Zepp OS 4.x, 466×466) with the
`zeus` toolchain on Windows. The **app** notes (`docs/app-dev.md`, the
`build-zepp-app` and `zepp-app-networking-settings` skills) were added from
building and deploying the "Water Monitor" data-display **app** (`appType: "app"`)
on the same device — a `Page()` UI with a phone-side networking service, a Zepp-app
settings page for credentials, a vertical swiper of `GRADKIENT_POLYLINE` charts,
and lazy-load/caching.
