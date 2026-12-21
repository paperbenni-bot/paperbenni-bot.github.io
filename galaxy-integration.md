---
title: CellGemma × Galaxy
description: A working local Galaxy 26.1 prototype for CellGemma drug and knockdown prediction.
---

# CellGemma × Galaxy: a local 26.1 prototype

[CellGemma](https://gemma.ai/models/cellgemma/) predicts transcriptional
responses to drugs and genetic perturbations. Galaxy is a natural home for that
kind of analysis: upload single-cell data, choose a perturbation, run the
model, and keep the inputs, parameters and outputs together in a history.

This page documents a working **local Galaxy 26.1** prototype on Bioarmbox. The
CellGemma tool suite is installed in a real Galaxy instance, and two real
histories have completed end to end:

- a **drug response** for Panobinostat 0.5 µM on a Tahoe (A549) control cell;
- a **clean MYC knockdown** on a K562 control cell.

Everything runs on the university-owned machine over loopback. There is no
public Galaxy endpoint and no public inference endpoint yet; the public-Galaxy
phase is deliberately separate.

::: info A local lab prototype, not a public service
Bioarmbox is university-owned and this integration is still a research
prototype. CellGemma outputs are sampled predictions that need experimental
validation. Access, data handling and any future public deployment are subject
to university and lab approval.
:::

## Architecture

```text
Galaxy 26.1 (local runner, 127.0.0.1:8082)
  └─ cellgemma_prepare        AnnData control cell -> control_profile.json
       └─ cellgemma_predict   prompt + perturbation
            └─ Bifrost :8081
                 └─ llama.cpp :8090   CellGemma E4B Q8_0 (Stage 1)
                      └─ ExpressionDecoder (Stage 2)
                           ├─ result.json
                           ├─ top_genes.tsv
                           └─ response.txt
```

Galaxy's local job runner executes the tool wrapper scripts in the shared
CellGemma virtualenv. The model itself stays in the persistent llama.cpp and
Bifrost services; a Galaxy job is a client that builds the prompt, calls the
gateway and runs Stage 2.

- **`cellgemma_prepare`** reads one cell from an AnnData `.h5ad` file, selects
  the requested cell index and gene-symbol column, and reindexes expression to
  the selected decoder's gene order. It writes a JSON control profile with a
  gene-mapping audit.
- **`cellgemma_predict`** builds the CellGemma prompt (about 4.1k–4.5k tokens),
  sends it to Bifrost's `/v1/completions`, parses the returned `+GENE` /
  `-GENE` tokens, deduplicates them, and runs the dataset-specific
  ExpressionDecoder to produce ranked changes.
- The outputs are a **result JSON**, a **top-genes TSV** and the **raw Stage-1
  response**. All three stay in the Galaxy history and can be inspected or
  downloaded.

## What was built

| Tool | Role | Outputs |
| - | - | - |
| `cellgemma_prepare` | Convert one AnnData control cell into a decoder-ordered profile | `control_profile.json` |
| `cellgemma_predict` | Run Stage 1 through Bifrost/llama.cpp and Stage 2 with the ExpressionDecoder | `result.json`, `top_genes.tsv`, `response.txt` |
| `cellgemma_predict_api` | Optional smoke test for the existing `/predict` API | Same three output types |

The wrappers live in the public tool repository:
[paperbenni-bot/cellgemma-galaxy](https://github.com/paperbenni-bot/cellgemma-galaxy).
It also contains the Galaxy toolbox snippet, standalone tests and the exported
workflow.

The drug workflow is
[`workflows/cellgemma_anndata_drug.ga`](https://github.com/paperbenni-bot/cellgemma-galaxy/blob/main/workflows/cellgemma_anndata_drug.ga):
three steps, **Input Dataset → CellGemma prepare → CellGemma predict**. It can
be imported through Galaxy's **Workflow > Import** and adjusted for a different
cell, dataset or perturbation.

## End-to-end results

Both runs were submitted through Galaxy's tool API into normal histories and
used Galaxy's local runner, and completed the full two-stage pipeline. Settings
were 128 completion tokens, temperature 0.7, top-p 0.95, top-k 64 and top-25
up/down genes. The numbers below come from the `result.json` and `top_genes.tsv`
written into the Galaxy histories.

| Run | Tokens | Wall | Tok/s | Prompt tokens | Parsed up/down | Top up (first 3) | Top down (first 3) |
| - | -: | -: | -: | -: | -: | - | - |
| Tahoe (A549), Panobinostat 0.5 µM | 128 | 8.60 s | 14.875 | 4,128 | 32 / 32 | HSP90AA1 +0.1851, MYH9 +0.1780, CALR +0.1561 | FNDC3B −0.2251, SERPINE1 −0.2182, MT-CO3 −0.2026 |
| K562, MYC knockdown | 128 | 8.86 s | 14.445 | 4,484 (4,483 cached) | 32 / 32 | BTG1 +0.2928, TXNIP +0.2441, DDIT3 +0.2071 | PTMA −0.2598, HSPE1 −0.2364, NOLC1 −0.2270 |

### Drug response

The drug history, `CellGemma — Galaxy end-to-end test` (history
`0a248a1f62a0cc04`), ran Panobinostat 0.5 µM on Tahoe cell 0. It generated 128
tokens in 8.60 s (14.875 tok/s), parsed 32 up and 32 down genes, and ranked:

- **Up:** HSP90AA1 +0.1851, MYH9 +0.1780, CALR +0.1561, HSP90B1 +0.1485,
  PPP1R15A +0.1442.
- **Down:** FNDC3B −0.2251, SERPINE1 −0.2182, MT-CO3 −0.2026, PDE4D −0.1923,
  CA12 −0.1788.

This is biologically plausible for an HDAC inhibitor: chaperone and stress
response genes rise, while ECM/secreted and mitochondrial genes fall.

### Clean MYC knockdown

The knockdown history, `CellGemma — Galaxy MYC knockdown (clean)` (history
`3f5830403180d620`, predict job `c9468fdb6dc5c5f1`), ran on K562 cell 0. The
job command line confirmed `--kind 'knockdown' --target-gene 'MYC'`. It used
4,484 prompt tokens (4,483 cached), generated 128 tokens in 8.86 s
(14.445 tok/s), and produced 32 up / 32 down with **no duplicate, conflicting
or unknown gene tokens**. The leading changes were:

- **Up:** BTG1 +0.2928, TXNIP +0.2441, DDIT3 +0.2071, BTG2 +0.2019,
  PSAP +0.1768.
- **Down:** PTMA −0.2598, HSPE1 −0.2364, NOLC1 −0.2270, HSPA8 −0.2264,
  H1-2 −0.2256.

MYC knockdown producing BTG1/TXNIP/DDIT3 up and nucleolar/ribosome-related
genes down is the kind of response the model is meant to capture. These are
sampled outputs, not deterministic results: reruns at temperature 0.7 will
vary, and the biology still needs experimental validation.

## Screenshots

![Completed CellGemma drug history in Galaxy](/images/galaxy/galaxy-drug-history.png)

*The completed drug history in Galaxy 26.1: the input AnnData, the prepared
control profile and the three CellGemma outputs.*

![Completed K562 MYC knockdown history in Galaxy](/images/galaxy/galaxy-k562-history.png)

*The clean MYC knockdown history, with the predict job configured for the
knockdown conditional.*

![CellGemma predict tool form in Galaxy](/images/galaxy/galaxy-tool-form.png)

*The CellGemma predict tool form with the drug branch selected. The
perturbation-kind selector switches the form to the knockdown branch; the SMILES
field opts out of Galaxy's default text sanitizer and uses a regex validator.*

![CellGemma result preview in Galaxy](/images/galaxy/galaxy-result-preview.png)

*A preview of the K562 top-genes TSV in Galaxy, showing the parsed
BTG1/TXNIP/DDIT3 ranking.*

## What we learned

### SMILES fields must opt out of Galaxy's default text sanitizer

Galaxy deliberately sanitizes text parameters by default as a command-line
safety feature. It rewrites `[` and `]` to `__ob__` and `__cb__` before
substituting a value into the tool command. That default is incompatible with
valid SMILES such as:

```text
Cc1[nH]c2ccccc2c1CCNCc1ccc(/C=C/C(=O)NO)cc1
```

RDKit then receives the escaped placeholders and rejects the molecule. This is
expected Galaxy behaviour, not a Galaxy bug; the tool XML must explicitly opt
the SMILES field out of the default sanitizer and constrain the value with a
conservative SMILES character validator:

```xml
<sanitizer sanitize="false"/>
<validator type="regex" message="SMILES contains unsupported characters">^[A-Za-z0-9@+\-\[\]\(\)\\/#=%.*:]+$</validator>
```

Keep both elements if you adapt the wrapper. Disabling the sanitizer alone
would remove Galaxy's command-line safety layer; the regex keeps the field
within a SMILES character set, and the command still single-quotes the value.

### Conditional inputs are flattened in the legacy tool API

Galaxy's UI and exported workflows encode conditional parameters correctly.
When driving `cellgemma_predict` through the **legacy tool API** instead, the
keys must be flattened:

```json
{
  "perturbation|kind": "knockdown",
  "perturbation|target_gene": "MYC"
}
```

The drug branch uses `perturbation|drug_name`, `perturbation|smiles` and
`perturbation|concentration`. A nested object such as
`{"perturbation": {"kind": "knockdown", "target_gene": "MYC"}}` does **not**
raise an error; Galaxy silently falls back to the default drug branch and
ignores the knockdown values. This is a test-harness/API-encoding gotcha, not
a model bug.

### Other notes

- **The local runner was enough for validation.** On one machine, Pulsar would
  add a message queue and remote staging without improving isolation or
  throughput. The local runner kept the first integration test simple.
- **The model service stays single-slot.** Galaxy can queue multiple
  predictions, but llama.cpp/Bifrost serialises them. That is acceptable for a
  lab prototype and a known constraint for public deployment.
- **Histories are a useful integration test.** They exercise the tool form,
  datatype handling, job command line, output metadata and the full two-stage
  pipeline, not just the wrapper scripts.

## Reproducing the prototype

The tool repository is
[paperbenni-bot/cellgemma-galaxy](https://github.com/paperbenni-bot/cellgemma-galaxy).
The current wrapper pins host paths and the shared CellGemma virtualenv, so
this is a reproduction guide for this machine, not a portable ToolShed package.

```bash
git clone https://github.com/paperbenni-bot/cellgemma-galaxy.git
```

Merge the repository's `galaxy/tool_conf_snippet.xml` section into the Galaxy
tool config (or an included tool config):

```xml
<section id="cellgemma" name="CellGemma">
    <tool file="/path/to/cellgemma-galaxy/cellgemma_prepare.xml"/>
    <tool file="/path/to/cellgemma-galaxy/cellgemma_predict.xml"/>
    <tool file="/path/to/cellgemma-galaxy/cellgemma_predict_api.xml"/>
</section>
```

Then restart or reload Galaxy. Requirements:

- Galaxy 26.1 with the `h5ad` / AnnData datatype available.
- A CellGemma virtualenv with the wrapper dependencies and the model weights,
  decoders, control profiles and knowledge-graph data on the Galaxy host.
- Bifrost and llama.cpp running locally, reachable by the Galaxy process.
- Permission for the Galaxy user to execute the wrapper scripts and read the
  model assets.

Upload a compatible `.h5ad`, run **CellGemma: prepare control profile**, then
run **CellGemma: predict perturbation** on the resulting JSON. For the drug
case, import `workflows/cellgemma_anndata_drug.ga`; for a knockdown, switch the
conditional to **Gene knockdown** and enter the target gene.

See the repository README for the tool parameters, standalone tests and known
limitations.

## Pulsar and public Galaxy

The current phase uses a **local Galaxy instance and Galaxy's local job
runner**. Pulsar is deliberately deferred.

The future public-Galaxy topology is different: a big public Galaxy instance
provides the UI, histories, workflows and scheduling, while CellGemma inference
stays on Bioarmbox. That is a distributed-execution problem, and Pulsar is the
natural Galaxy-native mechanism for it. In that phase:

- Bioarmbox would run a Pulsar server and a local container job manager.
- Pulsar would likely use message-queue mode, connecting outbound to the public
  Galaxy's RabbitMQ, so no inbound job port is needed on the university
  network.
- Galaxy would route only CellGemma jobs to a dedicated GPU destination.
- Model weights and decoder assets should be pre-provisioned on the worker, not
  transferred per job.

This is on the radar, not in the current milestone. It requires agreement from
the public Galaxy operators and the university, plus a security and
data-handling review. Bioarmbox is **university-owned**, not a personal
machine, so those approvals are a prerequisite rather than a formality.
Containerising the wrappers and moving model assets into a Galaxy Data Manager
are the next steps before any public deployment.

## Links

- [Galaxy project idea #77 — Democratizing Single-Cell Perturbation Prediction:
  Integrating CellGemma into Galaxy](https://github.com/usegalaxy-eu/project-ideas/issues/77)
- [CellGemma Galaxy tools on GitHub](https://github.com/paperbenni-bot/cellgemma-galaxy)
- [Drug workflow](https://github.com/paperbenni-bot/cellgemma-galaxy/blob/main/workflows/cellgemma_anndata_drug.ga)
- [Bioarmbox: CellGemma on a Jetson AGX Orin](/bioarmbox)
- [CellGemma model card](https://gemma.ai/models/cellgemma/model-card/)
