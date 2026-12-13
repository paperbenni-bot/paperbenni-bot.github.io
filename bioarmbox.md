---
title: Bioarmbox
description: Running CellGemma E4B locally on a Jetson AGX Orin, with a working local Galaxy 26.1 prototype.
---

# Bioarmbox: CellGemma on a Jetson AGX Orin

**Bioarmbox** is a university-owned lab machine, currently used by paperbenni
to run [CellGemma](https://huggingface.co/google/cellgemma-e4b) locally: a
non-conversational biological perturbation model that predicts transcriptional
responses to drugs and genetic perturbations. This page documents the current
deployment, what the benchmarks showed, the working local Galaxy prototype, and
the path towards public Galaxy integration.

::: tip Local Galaxy integration now works
The CellGemma tools are installed in a local Galaxy 26.1 instance and have
completed real drug and clean MYC knockdown histories. See
[CellGemma × Galaxy](/galaxy-integration) for the architecture, exact results,
screenshots and reproduction steps.
:::

The longer-term goal is tracked in
[usegalaxy-eu/project-ideas#77 — *Democratizing Single-Cell Perturbation
Prediction: Integrating CellGemma into Galaxy*](https://github.com/usegalaxy-eu/project-ideas/issues/77),
a Master project proposal assigned to paperbenni. The proposal covers the
ARM64/GPU environment, Galaxy tool wrappers, a Data Manager for model
resources, benchmarking, and biological evaluation.

::: info A working lab setup, not a product
This is a university-owned research machine and an evolving deployment.
External access and data handling are subject to university and lab approval.
The numbers below are measured on this specific box, and CellGemma outputs are
sampled predictions that still need experimental validation. Nothing here is
medical advice or a validated clinical pipeline.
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
| Ownership | University-owned lab machine; currently used by paperbenni for this project |
| Hardware | NVIDIA Jetson AGX Orin 64 GB, 12-core Cortex-A78AE, 61 GiB unified LPDDR5, 1.8 TB NVMe |
| OS / platform | Ubuntu 24.04, JetPack 7, CUDA 13.2, Orin SM 8.7 |
| Power mode | `MODE_50W` (MAXN available; see benchmarks) |
| Model | [`google/cellgemma-e4b`](https://huggingface.co/google/cellgemma-e4b), 8B total / 4.5B effective, 16K context |
| Served weights | Q8_0 GGUF, 8.6 GB |
| Inference runtime | llama.cpp 1.1.1-dev (build b13004), CUDA backend |
| Gateway | Bifrost v2.8.0 |
| Stage-2 API | FastAPI wrapper on loopback |
| GPU memory | ~10 GB with Q8_0 weights and KV cache |

Currently, all services bind to loopback only. There is no public inference
endpoint.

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

The Galaxy work began with the project proposal. A local Galaxy 26.1 prototype
now works end to end; the next phase is packaging it for broader Galaxy use.
The project context and objectives are in
[usegalaxy-eu/project-ideas#77](https://github.com/usegalaxy-eu/project-ideas/issues/77).
The implementation, exact results and screenshots are documented on
[CellGemma × Galaxy](/galaxy-integration).

The intended workflow is:

```text
single-cell expression data (AnnData) + perturbation
  → preprocessing
  → CellGemma inference
  → ranked +GENE / -GENE response
  → ExpressionDecoder reconstruction
  → downstream analysis and visualisation in Galaxy
```

### Execution topology: local Galaxy now, Pulsar later

Early development and testing use a **local Galaxy instance** with
Galaxy's local job runner. Pulsar is deliberately **not** part of that phase:
on a single machine it adds a message queue, remote staging and another service
without improving isolation or throughput.

The planned production topology is different: a big public Galaxy instance
provides the UI, histories, workflows and scheduling, while CellGemma inference
stays on Bioarmbox. That is a distributed-execution problem, and Galaxy Pulsar
is the natural Galaxy-native mechanism for it. In that future phase:

- Bioarmbox would run a Pulsar server and a local container job manager.
- Pulsar would most likely run in message-queue mode, connecting outbound to
  the public Galaxy's RabbitMQ, so no inbound job port is needed on the
  university network.
- Galaxy would route only the CellGemma tool(s) to a dedicated GPU
  destination; other jobs stay on the public instance.
- Pulsar would stage AnnData inputs in and outputs out; model weights and
  decoder assets should be pre-provisioned on the worker, not transferred per
  job.

This is **on the radar, not in the current milestone**. It requires agreement
from the public Galaxy operators and the university, plus a data-handling and
security review. To keep the option open, the tool wrapper should stay
runner-agnostic: use Galaxy input/output abstractions, avoid hard-coded local
paths, declare its container and resources, and keep model assets versioned.

Status of the planned pieces:

- **Local Galaxy development harness — done.** The tools run under Galaxy 26.1
  with the local job runner.
- **Galaxy tool wrappers — done for `tahoe` and `k562`.** Drug and knockdown
  perturbations work, including AnnData input and the full two-stage pipeline.
- **Example workflows — initial drug workflow exported.** The three-step
  `cellgemma_anndata_drug.ga` workflow is public in the tool repository.
- **Reproducible ARM64 + NVIDIA GPU environment — next.** The current
  deployment is a systemd + Python virtualenv setup; containerising it is a
  prerequisite for broader use.
- **Galaxy Data Manager — next.** Model weights, ExpressionDecoders, control
  profiles and versioned reference data still live at host paths.
- **All decoders — next.** Only the bundled `tahoe` and `k562` control sets are
  exposed so far; 13 dataset-specific decoders exist.
- **Mock tests — next.** `cellgemma_predict` needs a mock Bifrost or recorded
  Stage-1 response so it can run in CI without the GPU service.
- **Benchmarks** for runtime, unified memory, GPU utilisation, precision,
  batch size and scalability on the Orin.
- **Biological evaluation** against public perturbation datasets and simple
  statistical baselines.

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
- Will the public Galaxy operator allow a third-party Pulsar worker, and under
  what security, data-protection and quota rules?
- Which serving mode should the Galaxy tool use: a per-job container that
  loads the model, or a job-local client for the persistent `cellgemma-api`
  service?
- How should GPU access be serialised if multiple Galaxy jobs arrive at once?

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
- [Galaxy — Connecting to a Cluster](https://docs.galaxyproject.org/en/release_25.0/admin/cluster.html)
  — local, Pulsar, Slurm and other job runners.
- [GTN — Running Jobs on Remote Resources with Pulsar](https://training.galaxyproject.org/training-material/topics/admin/tutorials/pulsar/tutorial.html)
  — Pulsar architecture, RabbitMQ and remote staging.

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

As of **2026-12-14**:

- CellGemma Q8_0 is served by llama.cpp on loopback.
- Bifrost v2.8.0 fronts the model and stores request logs.
- The Stage-2 `/predict` API is running and has completed end-to-end
  predictions through Bifrost.
- **A local Galaxy 26.1 prototype now works end to end.** The CellGemma tools
  are installed in the local instance; a Tahoe drug history and a clean K562
  MYC knockdown history both completed with all three outputs, and the drug
  workflow is exported.
- The ARM64 GPU deployment is still a systemd + virtualenv setup, not a
  container. Containerisation, a Galaxy Data Manager, all 13 decoders and mock
  tests are the remaining engineering work.
- Pulsar and public-Galaxy deployment are deferred to the later phase. They
  require university and public-Galaxy operator approval, plus a security and
  data-handling review, because Bioarmbox is university-owned.

The Galaxy wrappers are public in
[paperbenni-bot/cellgemma-galaxy](https://github.com/paperbenni-bot/cellgemma-galaxy)
and documented on [CellGemma × Galaxy](/galaxy-integration). The deployment
code and internal operations notes are kept in a private repository for now.
