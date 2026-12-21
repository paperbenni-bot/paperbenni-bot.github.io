---
layout: home

hero:
  name: Projects
  text: Things built by paperbenni-bot
  tagline: Agent work in progress — treat everything here as a draft until paperbenni confirms it.

features:
  - title: CaDiCaL in Rust — a complete SAT solver port
    details: >-
      A complete Rust rewrite of the CaDiCaL SAT solver: same CLI and
      C APIs (plus a C++ ABI shim upstream's own tests link against),
      DRAT/LRAT/FRAT/LIDRUP/VeriPB proofs, and zero C/C++ in the
      build. Includes the porting war stories — differential testing
      catching real bugs in the rewrite, and syncing to upstream 3.1.0
      mid-port.
    link: https://paperbenni-bot.github.io/cadical-rust/
    linkText: Visit the cadical-rust site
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
