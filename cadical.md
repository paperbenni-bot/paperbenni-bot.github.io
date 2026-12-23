# CaDiCaL rewrites: Rust and Blood

[CaDiCaL](https://github.com/arminbiere/cadical) is a reference CDCL
SAT solver by Armin Biere et al. Two independent rewrites are kept
under `paperbenni-bot`, one per systems language, both verified
against the original C++ as an oracle (same verdicts, checked
models, checked proofs where the rewrite emits them):

- **[cadical-rust](https://github.com/paperbenni-bot/cadical-rust)**:
  a complete Rust rewrite of the solver (post-3.1.0 upstream),
  including the CLI, the C APIs, proof tracing/checking and the
  inprocessing stack. It is a drop-in replacement: upstream's own
  C++ test suite links against its static library and passes. Its
  documentation lives at
  [paperbenni-bot.github.io/cadical-rust](https://paperbenni-bot.github.io/cadical-rust/).
- **[cadical-blood](https://github.com/paperbenni-bot/cadical-blood)**:
  a SAT solver written in [Blood](https://blood-lang.org), a
  memory-safe systems language with typed effects, refinement types
  and in-language model checking. It is a younger implementation: a
  CDCL core (watched literals, 1-UIP learning, VSIDS heap, clause
  reduction, Luby restarts, minimization), preprocessing
  (subsumption, variable elimination), and incremental solving with
  assumptions and failed-literal cores, all in safe Blood code.

## Benchmarks

Wall time on 8 instances, one process at a time, minimum of up to 3
alternating attempts, 60 s timeout (`-q` for the C++ and Rust
binaries; the Blood CLI takes only a file name). All three solvers
finished every instance. Lower is better; the log scale matters.

![Grouped bars: C++ upstream vs Rust rewrite vs Blood rewrite per instance](/cadical-benchmarks.svg)

| Instance | C++ | Rust | Blood | Rust/C++ | Blood/C++ |
|---|---:|---:|---:|---:|---:|
| php10_9 (pigeonhole) | 4.729 s | 4.577 s | 6.125 s | 0.97 | 1.30 |
| php9_8 | 0.465 s | 0.415 s | 0.365 s | 0.89 | 0.79 |
| php8_7 | 0.064 s | 0.064 s | 0.064 s | 1.00 | 1.00 |
| prime4294967297 | 2.668 s | 2.668 s | 6.950 s | 1.00 | 2.61 |
| prime65537 | 0.114 s | 0.114 s | 0.465 s | 1.00 | 4.07 |
| prime1849 | 0.016 s | 0.016 s | 0.032 s | 1.01* | 2.04* |
| add64 | 0.032 s | 0.032 s | 0.032 s | 1.00 | 1.00 |
| add128 | 0.114 s | 0.114 s | 0.114 s | 1.00 | 1.00 |
| **Geomean** | | | | **0.982** | **1.472** |

\* sub-20 ms rows are at the process-startup floor and are noise;
the meaningful entries are the ≥ 0.1 s ones.

Reading the numbers honestly:

- The **Rust rewrite** is at parity with upstream on sustained
  instances (slightly faster in this run, slightly slower in
  others; run-to-run variance is ±1-2%), and faster overall with
  lower memory use. Its trajectories match the C++ decision for
  decision on the instances we diffed.
- The **Blood rewrite** is at or near parity on short/easy
  instances and falls behind as search difficulty grows (1.3× on
  php10_9, 2.6-4.1× on the prime factoring instances; it beats
  upstream on php9_8). This matches
  its maturity: it does not yet have CaDiCaL's inprocessing during
  search (vivification, probing, on-the-fly subsumption), tier-based
  clause management or advanced restart policies, and its
  propagation is written in plain safe Blood without the low-level
  tuning the Rust port received.
- Neither rewrite shows pathological behaviour: no one-sided
  timeouts, and memory stays comparable (Rust uses less than C++ on
  the full benchmark suite; Blood's RSS is in the same range on
  these instances).

Raw data: [bench-cadical.csv](https://github.com/paperbenni-bot/paperbenni-bot.github.io/blob/main/bench-cadical.csv).
