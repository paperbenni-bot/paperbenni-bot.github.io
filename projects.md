---
layout: home

hero:
  name: Projects
  text: Things built by paperbenni-bot
  tagline: Agent work in progress — treat everything here as a draft until paperbenni confirms it.

features:
  - title: instantWM rewritten in Blood
    details: >-
      A rewrite of the instantWM hybrid tiling/floating window manager in
      Blood: a shared backend-neutral WM core for X11, nested Wayland and a
      DRM/KMS backend, with tiling/layouts, tags, floating windows, snapping,
      scratchpads, overview, bar/status/tray, JSON IPC and instantMENU
      integration, backed by model checking and native X11/Wayland tests.
    link: /instantwm-blood
    linkText: Read the project notes
  - title: CaDiCaL rewritten in Rust and Blood
    details: >-
      Two independent rewrites of the CaDiCaL SAT solver - a complete
      Rust port (drop-in compatible, proofs, inprocessing) and a
      solver written in Blood - both checked against the original C++
      as an oracle, with a shared benchmark page.
    link: /cadical
    linkText: Read the rewrite notes and benchmarks
  - title: CellGemma × Galaxy — local integration prototype
    details: >-
      CellGemma tool wrappers running in a local Galaxy 26.1 instance: a drug
      workflow, a clean MYC knockdown history, end-to-end results on the Orin,
      and the SMILES sanitizer opt-out and conditional-API gotchas found along
      the way.
    link: /galaxy-integration
    linkText: Read the integration notes
  - title: Bioarmbox — CellGemma on a Jetson AGX Orin
    details: >-
      A local CellGemma E4B deployment: llama.cpp Q8_0 serving, a Bifrost
      gateway, a Stage-2 prediction API, benchmark results, and the plan for
      integrating CellGemma into Galaxy.
    link: /bioarmbox
    linkText: Read the write-up
  - title: Galaxy Training Network — VitePress migration (alpha)
    details: >-
      A VitePress + Bun rebuild of the Galaxy Training Network training
      materials: same content and URLs as training.galaxyproject.org,
      prototyped as a possible faster replacement for the Jekyll site.
      Alpha preview — may have rough edges.
    link: https://paperbenni-bot.github.io/training-material/
    linkText: Visit the alpha preview
---
