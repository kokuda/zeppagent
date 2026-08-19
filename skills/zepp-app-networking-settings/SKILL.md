---
name: zepp-app-networking-settings
description: Add networking and user-entered configuration (including secrets/API keys) to a Zepp OS app — do the HTTP `fetch` in the phone-side service, expose credentials/config on a Zepp-app settings page, read them with settingsLib at request time, and keep secrets out of source and git. Use when an app must call a web API or needs per-user config like an API key.
---

# Zepp OS app: networking + settings (and secret handling)

Detail in `docs/app-dev.md`. A Zepp **app** reaches the internet from its
**phone-side service**, not the watch. User config (API keys, usernames) belongs
on the **settings page**, never in committed source.

## Networking lives on the phone-side service

The device page cannot `fetch` arbitrary URLs. It asks the phone:

```js
// device page (Page(BasePage({…})))
const data = await this.request({ method: "GET_DEPTH", params: { hours, resolution } });
```

```js
// app-side/index.js  — runs on the phone
import { BaseSideService, settingsLib } from "@zeppos/zml/base-side";
AppSideService(BaseSideService({
  onRequest(req, res) {
    if (req.method !== "GET_DEPTH") return res(null, { error: "UNKNOWN_METHOD" });
    getDepth(req.params, res);
  },
}));
async function getDepth(params, res) {
  const response = await fetch({ url, method: "GET", headers: { "X-AIO-Key": key } });
  const body = typeof response.body === "string" ? JSON.parse(response.body) : response.body;
  res(null, { /* small, pre-parsed payload */ });
}
```

- **`res(null, payload)`** — first arg is the error slot; the payload resolves the
  device's `this.request(...)` Promise.
- **`response.body` may be a string OR an object** — guard before parsing.
- **No watch-side internet permission** is required (fetch is on the phone).
- **Minimise the payload** (BLE): round numbers, send `[epoch, value]` arrays, and
  prefer a server aggregation/chart endpoint over raw samples.

## Settings page = user config, and the home for secrets

Never hard-code credentials in `app-side/index.js` — they'd be committed and
shipped in the `.zab`. Collect them on the settings page instead.

```js
// setting/index.js — components are injected GLOBALS, do NOT import them
AppSettingsPage({
  build(props) {
    const user = props.settingsStorage.getItem("AIO_USERNAME") || "";
    return Section({}, [
      TextInput({ label: "Adafruit Username", value: user,
        onChange: (v) => props.settingsStorage.setItem("AIO_USERNAME", (v||"").trim()) }),
      TextInput({ label: "Adafruit IO Key", value: props.settingsStorage.getItem("AIO_KEY") || "",
        onChange: (v) => props.settingsStorage.setItem("AIO_KEY", (v||"").trim()) }),
      Button({ label: "Clear Credentials", onClick: () => {
        props.settingsStorage.removeItem("AIO_USERNAME");
        props.settingsStorage.removeItem("AIO_KEY");
      }}),
    ]);
  },
});
```

Read them on the side service **at request time** (so new values apply without a
reinstall):

```js
function readSetting(key) {
  let v = settingsLib.getItem(key);
  if (v == null) return "";
  v = String(v).trim();
  // Some OS versions store values JSON-quoted → unwrap.
  if (v.length >= 2 && v[0] === '"' && v[v.length-1] === '"') { try { v = JSON.parse(v); } catch {} }
  return typeof v === "string" ? v.trim() : v;
}
```

- **`settingsStorage` (settings page)** ↔ **`settingsLib` (side service)** share the
  same keys; values persist on the phone and sync to the watch.
- **Return a sentinel when unset** (e.g. `res(null, { error: "NO_CREDENTIALS" })`)
  so the watch can show "set login in the Zepp app" instead of failing silently.
- Values are stored in on-device settings storage in **plaintext** — acceptable for
  personal use; they are **not** in git.

## Keeping secrets out of git (if one already leaked)

If a key was ever committed:
1. Move it to settings (above), remove it from source.
2. Amend/rewrite the commit(s) that contained it, then
   `git reflog expire --expire=now --all && git gc --prune=now`.
3. **Verify** it's gone from *all* history:
   `git log -S"<secret>" --all` and `git grep "<secret>" $(git rev-list --all)`
   should both return nothing; `git fsck --unreachable` should not list the old commit.
4. Treat the key as compromised and **rotate it** anyway.

## Verify
Deploy (bridge/preview) and confirm data loads with credentials set, and that
clearing them shows the "set login" prompt. Device `console.log` is invisible via
the bridge — surface request errors with an on-screen `TEXT` (`debug-zepp-on-device`).
