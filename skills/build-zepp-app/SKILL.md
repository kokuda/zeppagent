---
name: build-zepp-app
description: Build or iterate a Zepp OS **app** (appType "app", not a watchface) — the device Page() UI, a phone-side service for networking, an optional settings page, plus app patterns like a full-screen vertical swiper of pages, a GRADKIENT_POLYLINE chart, and lazy-load/caching. Use when creating or changing a Zepp OS app's screens or data flow (for a watchface, use build-zepp-watchface-ui instead).
---

# Build a Zepp OS app

Full detail in `docs/app-dev.md`; this is the checklist. An **app** differs from a
watchface: it uses `Page()` (not `WatchFace()`), has a **phone-side service** for
networking, and can have a **settings page**.

## 1. Wire the three sides in `app.json`
```jsonc
"module": {
  "page":     { "pages": ["page/index"] },
  "app-side": { "path": "app-side/index" },   // phone-side service (networking)
  "setting":  { "path": "setting/index" }      // Zepp-app settings (optional)
}
```
- `appType: "app"`. No watch-side internet permission needed — `fetch` runs on the phone.

## 2. Device page — `Page(BasePage({…}))`
- `import { BasePage } from "@zeppos/zml/base-page";` then `Page(BasePage({ state, build }))`.
- Get data from the phone with **`this.request({ method, params })`** → returns a
  Promise resolving to the side service's `res(null, data)` payload.
- Keep geometry in `page/index.layout.common.js`; `index.[pf].layout.js` re-exports it.

## 3. Phone-side service — networking
- `import { BaseSideService, settingsLib } from "@zeppos/zml/base-side";`
- `AppSideService(BaseSideService({ onRequest(req, res){ … res(null, payload); } }))`.
- **`fetch({ url, method, headers })`** is a Promise; **`response.body` may be a
  string or object** (guard `typeof … === "string" ? JSON.parse : …`).
- **Keep payloads small** (they cross BLE): round numbers, compact arrays, aggregate server-side.

## 4. Settings page (if you need user config / secrets)
- Components are **injected globals — don't import**: `AppSettingsPage`, `Section`,
  `Text`, `Button`, `TextInput`.
- `props.settingsStorage.getItem/setItem/removeItem`; side reads via
  `settingsLib.getItem(key)` **at request time**.
- **Put secrets here, not in source** (see `zepp-app-networking-settings` skill).

## 5. App UI patterns
- **Full-screen vertical swiper**: `setScrollMode({ mode: SCROLL_MODE_SWIPER,
  options:{ height: DEVICE_HEIGHT, count:N, modeParams:{ crown_enable:true,
  on_page:(i)=>… }}})` from `@zos/page`; add `hmUI.widget.PAGE_SCROLLBAR`.
  Stack pages by offsetting each page's widgets `y += i*DEVICE_HEIGHT`.
  **`on_page` fires after a flip, not on load → render page 0 in `build()`.**
- **Line chart**: `hmUI.widget.GRADKIENT_POLYLINE` (SDK misspelling — real name).
  **Y-origin is the TOP**: map `y = ((hi - v)/span)*chartH` or the graph is
  **upside down**. `.clear()` then `.addLine({ data, count, color_from, color_to,
  curve_style:true })`. Put a `FILL_RECT` (radius) behind it.
- **Lazy-load + cache**: per page `{loaded, loading}`; skip fetch when
  `loaded && !force`; Refresh button forces (`force=true`); failed loads don't set
  `loaded` so revisits retry.
- **Responsive layout**: express geometry as **fractions of `getDeviceInfo()`
  width/height** (`pw(f)/ph(f)`, margin `pw(0.1)`) so one layout fills 480/466/454
  round and 390 square. Use `pw()` for text_size too.

## 6. Verify on-device
Deploy with `deploy-zepp-watchface` (same bridge/preview flow works for apps). If a
value is blank/wrong, use `debug-zepp-on-device` — device `console.log` is invisible
via the bridge.

## Troubleshooting
- **Graph upside down** → you used `((v-lo)/span)*h`; the polyline y-origin is the
  top, use `((hi-v)/span)*h`.
- **First page blank until you scroll** → `on_page` didn't fire on load; call your
  loader for page 0 in `build()`.
- **Widget name error** → it's `GRADKIENT_POLYLINE`, not `GRADIENT_POLYLINE`.
- **Data never arrives** → make sure the **side service** does the `fetch`; the
  device page can't reach the network directly. Confirm `app-side` is wired in `app.json`.
