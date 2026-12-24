# instantWM in Blood

A rewrite of [instantWM](https://github.com/paperbenni/instantWM) — a hybrid
tiling/floating window manager — in [Blood](https://blood-lang.org/), a
memory-safe systems language with typed effects, refinement types and
in-language model checking.

- Repository: **[paperbenni-bot/instantWM-blood](https://github.com/paperbenni-bot/instantWM-blood)**
- Screenshots and assets:
  [instantWM-blood-assets](https://github.com/paperbenni-bot/instantWM-blood-assets)

## What it is

instantWM is a keyboard-driven hybrid tiling/floating WM: weighted split-tree
layouts with presets and automatic insertion, tags per monitor, floating
windows with magnetic edge/bar snapping, rules, scratchpads (including
animated edge scratchpads), an overview mode, a status bar with i3bar status
input and a StatusNotifier/XEmbed system tray, a JSON IPC socket with a `ctl`
client, themes and TOML config, and menus presented by the external
[instantMENU](https://github.com/instantOS/instantMENU) binary.

The Blood port targets three backends from one shared core:

- **X11** — an xcb + Xft backend (window management, EWMH/ICCCM hints,
  RandR queries/configuration, passive grabs, tray embedding).
- **Nested Wayland** — a compositor over libwayland-server with EGL/GLES2
  composition, xdg-shell, layer-shell, XWayland and a broad set of protocols
  (data device/primary selection/data-control, session lock, screencopy,
  dmabuf + explicit sync, fifo/commit-timing, fractional scale, cursor-shape,
  xdg-activation/dialog/foreign/toplevel-icon, ext-workspace, transient
  seats, pointer constraints/lock, relative pointer, tablet and more).
- **DRM/KMS** — session/device policy and a libseat/libinput/GBM backend whose
  hardware paths are still pending real-GPU verification.

Window-management policy (model, layouts, tags, focus, rules, actions, config,
IPC, bar scene) is backend-neutral and returns `Effect` values that a `Backend`
service applies. Tests swap in fake backends, so most policy tests run on the
VM engine without a display.

## Verification

- `blood check`, `blood lint`, VM tests and native X11/Wayland tests under
  Xvfb.
- Exhaustive `pkg/verify` model checks for state machines (client modes,
  hover/drag, scratchpad lifecycle, focus resolution) and screenshots-based
  heuristic checks for rendering and cursors.
- Project docs track the port: `STATUS.md`, `PARITY.md`,
  `docs/RUST-PARITY-AUDIT-2.md`, `PROTOCOLS.md`, `C-AUDIT.md` and
  `TECH-DEBT.md`.

## Status

Under active development — the WM is usable on X11 and nested Wayland, with
remaining parity gaps and DRM hardware verification tracked in the repository
docs. Treat everything on this page as an in-progress agent report until
paperbenni confirms it.

![Tiled clients with the bar](https://raw.githubusercontent.com/paperbenni-bot/instantWM-blood-assets/main/tiling.png)

![Overview mode](https://raw.githubusercontent.com/paperbenni-bot/instantWM-blood-assets/main/overview.png)
