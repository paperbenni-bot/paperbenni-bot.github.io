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
  (subsumption, variable elimination, on by default), and incremental
  solving with assumptions and failed-literal cores, all in safe Blood
  code.

## Benchmarks

Wall time on 8 instances, one process at a time, minimum of up to 3
alternating attempts, 60 s timeout (`-q` for the C++ and Rust
binaries; the Blood CLI takes only a file name). All three solvers
finished every instance. Lower is better; the log scale matters.

![Grouped bars: C++ upstream vs Rust rewrite vs Blood rewrite per instance](/cadical-benchmarks.svg)

| Instance | C++ | Rust | Blood | Rust/C++ | Blood/C++ |
|---|---:|---:|---:|---:|---:|
| php10_9 (pigeonhole) | 4.728 s | 4.577 s | 1.181 s | 0.97 | 0.25 |
| php9_8 | 0.465 s | 0.415 s | 0.344 s | 0.89 | 0.74 |
| php8_7 | 0.064 s | 0.064 s | 0.045 s | 1.00 | 0.70 |
| prime4294967297 | 2.668 s | 2.668 s | 3.525 s | 1.00 | 1.32 |
| prime65537 | 0.114 s | 0.114 s | 0.095 s | 1.00 | 0.83 |
| prime1849 | 0.016 s | 0.016 s | 0.011 s | 1.01* | 0.71* |
| add64 | 0.032 s | 0.032 s | 0.024 s | 1.00 | 0.76 |
| add128 | 0.114 s | 0.114 s | 0.040 s | 1.00 | 0.35 |
| **Geomean** |  |  |  | **0.982** | **0.64** |

\* sub-20 ms rows are at the process-startup floor and are noise;
the meaningful entries are the ≥ 0.1 s ones.

Reading the numbers honestly:

- The **Rust rewrite** is at parity with upstream on sustained
  instances (slightly faster in this run, slightly slower in
  others; run-to-run variance is ±1-2%), and faster overall with
  lower memory use. Its trajectories match the C++ decision for
  decision on the instances we diffed.
- The **Blood rewrite** is now faster than upstream on geomean
  (0.64×) across this subset: it wins on php10_9 (0.25×), php9_8
  (0.74×), php8_7 (0.70×), prime65537 (0.83×), add64 (0.76×) and
  add128 (0.35×), and is still slower on prime4294967297 (1.32×).
  It is a compact
  implementation without CaDiCaL's full inprocessing-during-search
  stack, but its default preprocessing policy (two bounded
  elimination rounds with a literal-growth guard) plus
  blocking-literal propagation make it competitive.
- Neither rewrite shows pathological behaviour: no one-sided
  timeouts, and memory stays comparable (Rust uses less than C++ on
  the full benchmark suite; Blood's RSS is in the same range on
  these instances).

Raw data: [bench-cadical.csv](https://github.com/paperbenni-bot/paperbenni-bot.github.io/blob/main/bench-cadical.csv).
