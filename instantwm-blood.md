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

## Benchmarks

Re-measured 2026-12-24 on a clean snapshot of `bf6adb3` with Blood 0.0.22
(73,839 `.blood` lines, 1124 picked tests). The Rust build numbers are the
unchanged 2026-12-23 run of `dc30735`. Both projects were built from
`git archive HEAD` snapshots on the same class of machine (32-vCPU
AMD EPYC-Rome, 62 GiB, Ubuntu 24.04, clang 19.1.1). The Blood run shared the
machine with concurrent agent test rigs (load average 11-27), so its timings
are an upper bound; treat differences under ~20 % as noise.

![Grouped bars: Rust vs Blood build times per scenario](/instantwm-benchmarks.svg)

| Scenario | Blood | Rust | Rust / Blood |
|---|---:|---:|---:|
| Cold build, debug | 12.9 s | 80.8 s | 6.3x |
| Cold build, release | 13.7 s | 318.3 s | 23x |
| Warm build, one file touched | 2.3 s | 8.6 s | 3.7x |
| Warm build, one file touched, release | 2.8 s | 276.3 s | 100x |
| No-op rebuild | 2.4 s | 0.2 s | 0.08x |
| No-op rebuild, release | 2.2 s | 0.2 s | 0.09x |

The no-op rows are the one place Rust wins: `blood build` re-links even when
nothing changed (floor ~2.2-2.4 s), while cargo's is ~0.2 s.

### Test suite

![Grouped bars: Blood test suite wall time, previous vs current](/instantwm-tests.svg)

| Lane | Previous (0.0.19, 590/735 tests) | Current (0.0.22, 779/1112 tests) |
|---|---:|---:|
| `blood test --engine vm` | 65.2 s | 128.6 s (1124 picked, 345 refused) |
| `blood test --release --engine native` (Xvfb) | 27.7 s | 51.8 s (1124 picked, 12 refused) |

Wall time grew 1.97x for VM (110 → 165 ms per executed test) and 1.87x for
native (37.7 → 46.6 ms per executed test); the rest is the larger suite. The
full native suite exits with status 2 because 12 VM-only tests are refused;
0 tests fail. Details and reproducibility commands live in the repository's
`README.md` and `docs/ITERATION.md`.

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
