# Zepp OS **app** development (vs watchface)

Verified building and deploying a data-display **app** (`appType: "app"`) on an
Amazfit **Active 3 Premium** (round 466×466, Zepp OS 4.x, `zeus` on Windows). An
app is a very different beast from a watchface — it has a **phone-side service**,
does **networking**, has a **settings page**, and uses **`Page()`** (not
`WatchFace()`). Most of the watchface notes (`watchface-dev.md`) do **not** apply.

Reference implementation: the "Water Monitor" app (reads an Adafruit IO feed and
draws depth graphs).

## The three sides of an app

| Side | Runs on | Entry | Job |
|------|---------|-------|-----|
| **device page** | the watch | `Page(BasePage({…}))` | UI + user interaction |
| **app-side service** | the paired **phone** | `AppSideService(BaseSideService({…}))` | networking, heavy work |
| **settings page** | the **Zepp phone app** | `AppSettingsPage({…})` | user-entered config (optional) |

They are glued together by **ZML** (`@zeppos/zml`, here `^0.0.9`) which provides
the `BasePage` / `BaseSideService` / settings plumbing and a simple request/response
message bus between the watch and the phone.

### `app.json` wiring (configVersion v3)

```jsonc
"targets": { "common": { "module": {
  "page":     { "pages": ["page/index"] },
  "app-side": { "path": "app-side/index" },   // phone-side service
  "setting":  { "path": "setting/index" }      // Zepp-app settings page
}}}
```

- `runtime.apiVersion` was `{ compatible/target/minVersion: "3.0" }`.
- **Networking needs NO device permission.** `permissions` was just
  `["data:os.device.info"]` — the `fetch` happens on the **phone**, so there is no
  watch-side internet permission to declare. (Don't waste time hunting for one.)

## Device page — `Page()` + ZML

```js
import { BasePage } from "@zeppos/zml/base-page";
import * as hmUI from "@zos/ui";

Page(BasePage({
  state: { /* your cache */ },
  build() { /* create widgets; kick off first load */ },
}));
```

- **`this.request({ method, params })` returns a Promise** that resolves with
  whatever the phone-side `res(null, data)` sent. This is the whole watch→phone
  call. (No manual message wiring — ZML does it.)
- Device-side you generally do **not** `fetch` — you ask the phone to.

## App-side service — networking on the phone

```js
import { BaseSideService, settingsLib } from "@zeppos/zml/base-side";

AppSideService(BaseSideService({
  onRequest(req, res) {
    if (req.method === "GET_DEPTH") { getDepth(req.params, res); }
    else { res(null, { error: "UNKNOWN_METHOD" }); }
  },
}));

async function getDepth(params, res) {
  const response = await fetch({ url, method: "GET", headers: { "X-AIO-Key": key } });
  const body = typeof response.body === "string"
    ? JSON.parse(response.body) : response.body;   // body can be string OR object
  res(null, { points, vMin, vMax /* … */ });
}
```

- **`fetch({ url, method, headers })`** on the side service is a Promise. It runs
  on the phone with the phone's connectivity — this is how a Zepp app reaches the
  internet.
- **`response.body` may be a string or an already-parsed object** — guard with
  `typeof … === "string" ? JSON.parse(...) : ...` before using it.
- **Respond with `res(null, payload)`** (first arg is an error slot; ZML delivers
  the payload to the device's `request().then(...)`).
- **The payload crosses BLE — keep it small.** Round numbers, send compact arrays
  (`[epoch, value]`) not verbose objects, pre-aggregate server-side (e.g. request a
  chart/resolution endpoint rather than raw samples).

## Settings page — user config in the Zepp app

The settings page is a tiny React-like description rendered **inside the Zepp
phone app**. Its components are **injected globals — do NOT import them**:
`AppSettingsPage`, `Section`, `View`, `Text`, `Button`, `TextInput`.

```js
AppSettingsPage({
  build(props) {
    const user = props.settingsStorage.getItem("AIO_USERNAME") || "";
    return Section({}, [
      TextInput({ label: "Adafruit Username", value: user,
        onChange: (v) => props.settingsStorage.setItem("AIO_USERNAME", (v||"").trim()) }),
      Button({ label: "Clear Credentials",
        onClick: () => { props.settingsStorage.removeItem("AIO_USERNAME"); } }),
    ]);
  },
});
```

- **`props.settingsStorage.getItem / setItem / removeItem`** persist values on the
  phone and sync them to the watch's side service.
- The **side service reads the same keys** with **`settingsLib.getItem(key)`** at
  request time (not cached at boot — read on each request so newly-entered values
  take effect without a reinstall).
- **Value quirk:** some OS versions store the value **JSON-quoted** (`"kokuda"`
  with the quotes). When reading on the side, defensively strip surrounding quotes
  / `JSON.parse` so both raw and quoted forms work.

### Settings = the place for secrets

Keeping API keys/credentials in `app-side/index.js` **bakes them into the
committed source and the `.zab`.** Instead: collect them on the settings page,
read them via `settingsLib.getItem` at request time, and have the side return a
sentinel (e.g. `{ error: "NO_CREDENTIALS" }`) when unset so the watch can prompt
"set login in the Zepp app". They live in on-device settings storage (plaintext —
fine for personal use) and **never touch git**. This is exactly how Water Monitor
moved its Adafruit key out of source.

## UI patterns learned

### Vertical swiper of full-screen pages + scrollbar

`@zos/page` `setScrollMode` turns the page into a snapping pager:

```js
import { setScrollMode, SCROLL_MODE_SWIPER } from "@zos/page";
setScrollMode({
  mode: SCROLL_MODE_SWIPER,
  options: {
    height: DEVICE_HEIGHT, count: N,
    modeParams: { crown_enable: true, on_page: (i) => this.onPage(i) },
  },
});
hmUI.createWidget(hmUI.widget.PAGE_SCROLLBAR, {});   // side position indicator
```

- Build **all N pages up front**, each page's widgets offset in **y by
  `i * DEVICE_HEIGHT`** (a `at(cfg, dy) => ({...cfg, y: cfg.y + dy})` helper).
- **`on_page` fires AFTER a flip, not on initial load** → explicitly load/render
  **page 0 in `build()`**, or it starts blank.
- `crown_enable: true` lets the rotating crown drive paging too.

### Line chart — `GRADKIENT_POLYLINE` (note the SDK misspelling)

```js
const pl = hmUI.createWidget(hmUI.widget.GRADKIENT_POLYLINE, {
  x, y, w, h, line_color: 0x00a6ff, line_width: px(3),
});
pl.clear();
pl.addLine({ data: [{x,y}, …], count, color_from, color_to, curve_style: true });
```

- The widget name is literally **`GRADKIENT_POLYLINE`** (misspelled in the SDK) —
  `GRADIENT_POLYLINE` does not exist.
- **Y-origin is the TOP of the widget: larger value → smaller y.** To draw data
  right-side up, map `y = ((hi - v) / span) * chartH` (NOT `((v - lo)/span)*h`).
  Getting this backwards renders the whole graph **upside down** — a real bug we
  hit; the labels looked right but the line was flipped.
- Point coords are **relative to the widget's own x/y**, so offsetting the whole
  widget per swiper page does **not** change the axis mapping — the same
  `renderChart` works for every page.
- Draw a rounded `hmUI.widget.FILL_RECT` (`radius`) behind it as the plot area.

### Lazy-load + in-memory cache

For "load when shown, refresh only on demand" (don't refetch on every scroll):

- Per page keep `{ loaded, loading }`. `loadRange(i, force)` **returns early when
  `loaded && !force`** (and when `loading`).
- `on_page(i)` calls `loadRange(i)` (first view loads once); a per-page **Refresh
  `BUTTON`** calls `loadRange(i, true)` to force.
- **Failed loads don't set `loaded`** → revisiting retries automatically.
- The rendered widgets themselves are the cache — no separate data store needed.

### Fraction-based responsive layout (fills any screen/shape)

Watchfaces scale from a fixed 466 base (`px()/py()`, see `watchface-dev.md`). For
an **app** that should fill whatever screen it lands on, express geometry as
**fractions of the actual device size** instead:

```js
import { getDeviceInfo } from "@zos/device";
const { width: W, height: H } = getDeviceInfo();
const pw = f => Math.round(W * f), ph = f => Math.round(H * f);
const MARGIN_X = pw(0.1);                 // stay inside the round bezel
export const CHART = { x: MARGIN_X, y: ph(0.4), w: W - 2*MARGIN_X, h: ph(0.3) };
```

Use `pw()` for x/width **and text_size**, `ph()` for y/height. This adapts to a
screen size you didn't hard-code (480/466/454 round, 390 square all worked from
one layout) — no per-size layout files needed beyond
`index.[pf].layout.js` re-exporting a common module.

### Buttons

```js
hmUI.createWidget(hmUI.widget.BUTTON, {
  x, y, w, h, radius, normal_color, press_color, text, text_size, color,
  click_func: () => { /* handler */ },
});
```

## On-device debugging (same as watchface)

Device `console.log` / `@zos/utils` `log.getLogger()` output is **not** visible
via the bridge. To inspect a value or a failed request, render it to a temporary
on-screen `TEXT` widget (system font). See `skills/debug-zepp-on-device`.

## Deploy & publish

An app deploys with the **same** `zeus` toolchain as a watchface (bridge
`install` / `preview` QR — see `deployment.md`). The app `.zab` additionally
contains an **`app-side.zip`** (the phone-side service) inside each per-device
`.zpk`. The `.zab` is the **production** package; publishing to the Zepp store is
a separate Developer-Console step (see `deployment.md` → "Publishing an app").
