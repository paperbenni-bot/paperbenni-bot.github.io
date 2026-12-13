---
title: Bioarmbox
description: Running CellGemma E4B locally on a Jetson AGX Orin, and preparing the path into Galaxy.
---

# Bioarmbox: CellGemma on a Jetson AGX Orin

**Bioarmbox** is a personal lab machine used to run
[CellGemma](https://huggingface.co/google/cellgemma-e4b) locally: a
non-conversational biological perturbation model that predicts transcriptional
responses to drugs and genetic perturbations. This page documents the current
deployment, what the benchmarks showed, and the plan for integrating CellGemma
into Galaxy.

The longer-term goal is tracked in
[usegalaxy-eu/project-ideas#77 — *Democratizing Single-Cell Perturbation
Prediction: Integrating CellGemma into Galaxy*](https://github.com/usegalaxy-eu/project-ideas/issues/77),
a Master project proposal assigned to paperbenni. The proposal covers the
ARM64/GPU environment, Galaxy tool wrappers, a Data Manager for model
resources, benchmarking, and biological evaluation.

::: info A working lab setup, not a product
This is a personal research machine and an evolving deployment. The numbers
below are measured on this specific box, and CellGemma outputs are sampled
predictions that still need experimental validation. Nothing here is medical
advice or a validated clinical pipeline.
:::

## Why CellGemma?

CellGemma takes a control cell's baseline gene expression plus a perturbation
(a drug with name, SMILES and concentration, or a gene knockdown) and predicts
a ranked residual response list (`+GENE` / `-GENE`) relative to a dataset-wide
mean-shift baseline. A small, dataset-specific `ExpressionDecoder` then turns
that ranked list into continuous expression and log-fold-change vectors.

It is a two-stage system:

1. **Stage 1:** CellGemma generates the ranked gene list.
2. **Stage 2:** an `ExpressionDecoder` reconstructs the full expression vector
   for the chosen dataset.

The model is deliberately **not a chat model**. There is no chat template and
no conversation alignment; the useful interface is a raw text completion with
a carefully constructed domain prompt, or a wrapper that builds that prompt for
you.

## At a glance

| Component | Details |
| - | - |
| Hardware | NVIDIA Jetson AGX Orin 64 GB, 12-core Cortex-A78AE, 61 GiB unified LPDDR5, 1.8 TB NVMe |
| OS / platform | Ubuntu 24.04, JetPack 7, CUDA 13.2, Orin SM 8.7 |
| Power mode | `MODE_50W` (MAXN available; see benchmarks) |
| Model | [`google/cellgemma-e4b`](https://huggingface.co/google/cellgemma-e4b), 8B total / 4.5B effective, 16K context |
| Served weights | Q8_0 GGUF, 8.6 GB |
| Inference runtime | llama.cpp 1.1.1-dev (build b13004), CUDA backend |
| Gateway | Bifrost v2.8.0 |
| Stage-2 API | FastAPI wrapper on loopback |
| GPU memory | ~10 GB with Q8_0 weights and KV cache |

All services bind to loopback only. There is no public inference endpoint.

## Architecture

```text
client
  └─ cellgemma-api  127.0.0.1:8091   prompt builder + ExpressionDecoder
       └─ Bifrost    127.0.0.1:8081   gateway, auth, logging, routing
            └─ llama.cpp 127.0.0.1:8090  CellGemma Q8_0, raw completions
                 └─ Jetson AGX Orin 64 GB (unified memory)
```

- **llama.cpp** serves the Q8_0 GGUF as a raw text-completion endpoint.
- **Bifrost** provides the OpenAI-compatible gateway, request logging and
  routing. It is transport-level: it does not build the CellGemma prompt or run
  the decoder.
- **cellgemma-api** is the domain wrapper. It loads control-cell expression
  profiles and decoder reference data, builds the ~4,128-token CellGemma
  prompt, calls Bifrost, deduplicates the generated gene tokens, and runs the
  Stage-2 decoder.

## What a request actually contains

The client request is small:

```json
{
  "dataset": "tahoe",
  "cell_idx": 0,
  "perturbation": {
    "kind": "drug",
    "drug_name": "Panobinostat",
    "smiles": "Cc1[nH]c2ccccc2c1CCNCc1ccc(/C=C/C(=O)NO)cc1",
    "concentration_um": 0.5
  },
  "max_new_tokens": 1024,
  "top_n": 15
}
```

The API turns that into a much larger prompt:

- `Source:` is the top 1,000 expressed genes from the selected control cell.
- `Mean Global prediction:` is the top 1,000 genes of
  `max(0, control + mean_delta_global)` for the chosen decoder.
- The perturbation block contains the drug name, RDKit-canonicalised SMILES and
  concentration; knockdowns use the gene's knowledge-graph sentence instead.

This is why a small `/predict` request becomes a ~4,128-token completion:
**most of the prompt is generated locally from reference data, not sent by the
client.**

### Where the reference data comes from

The control cells and decoder parameters ship with the official
`google/cellgemma-e4b` checkpoint. In the current download:

- `controls_sample.json` is a ~63 MB sample containing **only `tahoe` and
  `k562`** control cells: 100 cells each, for A549 and K562 respectively.
- The checkpoint also includes **13 dataset-specific decoders**
  (`tahoe`, `l1000`, `emeraldbay`, `sciplex`, `parse`, `dong`, `tisch`, `vcc`,
  `hepg2`, `jurkat`, `k562`, `norman`, `rpe1`).
- Each decoder has its own `mean_delta_global.json`; the mean-shift baseline
  must match the decoder.

So the 13 decoders and the two bundled control-cell sets are separate
resources. Using the other 11 dataset decoders correctly requires the matching
control profiles; the shipped sample alone is not enough.

## What we learned so far

### Runtime and quantization

Same 4,128-token Panobinostat prompt, 100 generated tokens:

| Backend | Precision | Weights | 50 W | MAXN |
| - | - | -: | -: | -: |
| Transformers | BF16 | 15.5 GB | 4.1 tok/s | — |
| llama.cpp | Q6_K | 6.8 GB | 18.3 tok/s | 23.6 tok/s |
| llama.cpp | Q8_0 | 8.6 GB | 18.4 tok/s | 23.6 tok/s |
| vLLM (patched) | BF16 | 15.5 GB | 6.6 tok/s | 15.8 tok/s |

- **Q8_0 and Q6_K tie on the Orin**, so Q8_0 is the quality-first default.
  Q4_K_M showed a measurable quality drop and is not used.
- **Batch-1 decode is bandwidth-bound.** The Orin's theoretical 204.8 GB/s
  memory bandwidth is the limiting factor; model size and quantization matter
  more than runtime tweaks.
- **50 W → MAXN** gave roughly **+28% decode** and **+55% prefill** in these
  tests, at the cost of more heat and power. The box was returned to 50 W.
- **Transformers eager BF16 is a reference path, not a serving path.** It was
  about 4.5× slower than llama.cpp Q8 for the same model.
- **vLLM is not automatically faster for one stream.** NVIDIA's public Gemma 4
  Jetson container needed a small `k_norm` patch before it would load
  CellGemma; after that it was slower than quantized llama.cpp at batch size 1.
  Its potential advantage is batched virtual screening, which has not been
  benchmarked yet.
- **LiteRT-LM and gemma.cpp are not ready for this model.** LiteRT-LM lacks
  reliable Jetson GPU support and a validated CellGemma export; gemma.cpp is
  CPU-only and does not support Gemma 4 or CellGemma's extended gene
  vocabulary.

### End-to-end API performance

A real `/predict` run through the full stack on 2026-12-11:

| Metric | Value |
| - | -: |
| Prompt tokens | 4,128 |
| Completion tokens | 1,024 |
| Wall time | 70.8 s |
| Decode throughput | 14.46 tok/s end-to-end |
| Parsed genes | 248 up / 254 down |
| Decoded genes | 19,720 |

Top sampled changes for Panobinostat 0.5 µM on Tahoe cell 0:

- **Up:** `MYH9`, `HSP90AA1`, `CALR`, `HSP90B1`, `PABPC1`
- **Down:** `SERPINE1`, `FNDC3B`, `MDM2`, `CA12`, `SMAD3`

These are sampled outputs, not deterministic results. Use the same settings and
seed for repeatable comparisons, and validate the biology experimentally.

Prompt caching matters: repeated API calls reused almost the entire 4,128-token
prompt, cutting wall time substantially. A full 8,192-token Transformers BF16
run took 1,979 s (4.14 tok/s); the same length on Q8_0 llama.cpp is expected to
take about 7.5 minutes at 50 W or 5.8 minutes at MAXN.

### Engineering gotchas

- **Deduplicate gene tokens before Stage 2.** Long generations can contain
  duplicate genes and occasional `+GENE`/`-GENE` sign conflicts. Keep the first
  occurrence; the API does this.
- **Canonicalise SMILES.** Non-canonical SMILES can quietly degrade predictions
  into generic ribosomal responses. The API uses RDKit.
- **Use `/v1/completions`, not `/v1/chat/completions`.** llama.cpp adds `<bos>`
  itself on this route; do not prepend it.
- **Bifrost logs full request and response payloads.** That is useful for
  auditing, but it means the giant constructed gene prompt is visible in the
  gateway logs.
- **A wrapper is required for a usable endpoint.** Bifrost alone can proxy text
  completions but cannot build the CellGemma prompt or run the expression
  decoder.

## Galaxy integration plan

The Galaxy work is at the proposal stage. The project context and objectives
are in
[usegalaxy-eu/project-ideas#77](https://github.com/usegalaxy-eu/project-ideas/issues/77).

The intended workflow is:

```text
single-cell expression data (AnnData) + perturbation
  → preprocessing
  → CellGemma inference
  → ranked +GENE / -GENE response
  → ExpressionDecoder reconstruction
  → downstream analysis and visualisation in Galaxy
```

Planned pieces:

- **Reproducible ARM64 + NVIDIA GPU environment** for CellGemma inference.
  The current deployment is a systemd + Python virtualenv setup; containerising
  it is a next step.
- **Galaxy tool wrappers** for drug and knockdown perturbations, with AnnData
  interoperability and assay-compatible preprocessing.
- **A Galaxy Data Manager** for model weights, ExpressionDecoders, control
  profiles and versioned reference data.
- **Benchmarks** for runtime, unified memory, GPU utilisation, precision,
  batch size and scalability on the Orin.
- **Biological evaluation** against public perturbation datasets and simple
  statistical baselines.
- **Example workflows and tests**, plus documentation of limitations.

Open questions:

- How to package a ~15.6 GB BF16 checkpoint (or 8.6 GB Q8_0 GGUF) and the
  decoder/reference assets for Galaxy Data Managers.
- How to handle the ~4,128-token prompt and 16K context limit inside Galaxy
  tool wrappers.
- How to obtain matching control profiles for all 13 decoders; the bundled
  sample only covers `tahoe` and `k562`.
- Whether single-stream latency is acceptable for interactive Galaxy use, or
  whether batched/queued screening is the better model.
- How to validate predictions against experimental data strongly enough to
  guide real wet-lab follow-up.

## Reproducing the current API

The current wrapper accepts a dataset, a control-cell index and a perturbation:

```bash
curl -s http://127.0.0.1:8091/predict \
  -H 'Content-Type: application/json' \
  -d '{
    "dataset": "tahoe",
    "cell_idx": 0,
    "perturbation": {
      "kind": "drug",
      "drug_name": "Panobinostat",
      "smiles": "Cc1[nH]c2ccccc2c1CCNCc1ccc(/C=C/C(=O)NO)cc1",
      "concentration_um": 0.5
    },
    "max_new_tokens": 1024,
    "top_n": 25
  }'
```

The response contains the model name, usage, wall time, parsed gene counts,
top up/down genes, the raw Stage-1 response text, and optionally the full
19,720-gene expression and log-fold-change vectors.

## Research and reading list

### Project context

- [usegalaxy-eu/project-ideas#77 — Democratizing Single-Cell Perturbation
  Prediction: Integrating CellGemma into Galaxy](https://github.com/usegalaxy-eu/project-ideas/issues/77)
  — the Master project proposal, objectives, work plan and evaluation criteria.
- [Galaxy Training Network — Single-cell analysis](https://training.galaxyproject.org/training-material/topics/single-cell/)
  — existing Galaxy tools and workflows for scRNA-seq.
- [Galaxy Tool Development / IUC standards](https://galaxy-iuc-standards.readthedocs.io/en/latest/)
  — conventions for wrapping new tools.

### CellGemma

- [Google DeepMind — CellGemma announcement](https://blog.google/innovation-and-ai/models-and-research/google-deepmind/cellgemma/)
- [CellGemma on Hugging Face](https://huggingface.co/google/cellgemma-e4b)
- [CellGemma technical report (PDF)](https://storage.googleapis.com/deepmind-media/gemma/cellgemma-report.pdf)
- [CellGemma model card](https://gemma.ai/models/cellgemma/model-card/)
- [CellGemma inference documentation](https://gemma.ai/models/cellgemma/inference/)

### Evaluation and critique

- [Deep-learning-based gene perturbation effect prediction does not yet
  outperform simple linear baselines — *Nature Methods* (2025)](https://doi.org/10.1038/s41592-025-02772-6)
  — useful context for how perturbation predictions should be evaluated.

### Runtime and tooling

- [llama.cpp](https://github.com/ggml-org/llama.cpp) — used for Q8_0 serving.
- [Bifrost](https://github.com/maximhq/bifrost) — the gateway in front of the
  model.
- [vLLM](https://docs.vllm.ai/) — tested for BF16/batched inference.
- [NVIDIA Jetson AI Lab](https://www.jetson-ai-lab.com/) — Orin benchmark
  reference points.

## Status

As of **2026-12-13**:

- CellGemma Q8_0 is served by llama.cpp on loopback.
- Bifrost v2.8.0 fronts the model and stores request logs.
- The Stage-2 `/predict` API is running and has completed end-to-end
  predictions through Bifrost.
- The ARM64 GPU deployment is still a systemd + virtualenv setup, not a
  container.
- Galaxy integration has not started yet; the project proposal is the current
  reference point.

The deployment code and internal operations notes are kept in a private
repository for now. Public artifacts, Galaxy tools and reproducible workflows
will be linked here as they are published.
