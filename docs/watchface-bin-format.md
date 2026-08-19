# Older Huami/Amazfit `.bin` watchface format (HMDIAL / BMd)

Context: watchfaces downloaded for **older, firmware-flashed** Amazfit watches
(Bip/GTS/GTR/Verge/T-Rex-era) are **not** Zepp OS mini-programs. Useful to know
when someone hands you a `.bin` "watchface" as a reference.

## What it is

- Header signature **`HMDIAL`** (Huami). **Not** a ZIP — there is no `PK\x03\x04`,
  no `app.json`, no JS. `System.IO.Compression`/`Expand-Archive` fail.
- Contains many embedded bitmaps tagged **`BMd`** plus a parameters table
  describing element groups (Background, Time, Activity, Date, Weather, Status,
  Battery, AnalogDial) and their X/Y positions.
- Assets tend to be **small and monochrome** (e.g. a 176×176 base, digit glyph
  strips like 24×38 / 16×25, 25×25 icons) — a firmware-era LCD-segment look, not
  a single rich photographic background. Low-res; **not** directly reusable for a
  modern 466×466 face.

## Decoding it

Community decoders exist (verify licensing before reusing any extracted art):

- **amazfitutils** (EXOMODE, .NET) — robust, but targets **.NET Framework 4.5.2**
  and needs the 4.5.2 **Developer Pack / reference assemblies** to build
  (installing just the .NET 8 SDK is not enough).
- **py_amazfit_tools** (Python) — reads the container; its BMd bitmap decode was
  unreliable for the sample tried.

## Takeaway

Treat these as **layout/composition inspiration** at most. The modern approach —
one baked background PNG + dynamic `hmUI` widgets (see
[`watchface-dev.md`](watchface-dev.md)) — is unrelated to this format and is the
right target for current devices.
