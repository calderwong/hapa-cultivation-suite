# hapa-cultivation-suite

A small Node/TypeScript monorepo.

## Workspaces

- **packages/hapa-port-schema**
  - Library + CLI for Hapa Forge export zips and Hapa handoff zips.
  - CLI: `hapa-port` (see `packages/hapa-port-schema/src/cli.ts`).

- **packages/spine-protocol**
  - Library + CLI for event-sourced job lifecycle state (create/claim/progress/complete/etc).
  - CLI: `hapa-spine` (see `packages/spine-protocol/src/cli.ts`).

- **workers/hapa-parity-api**
  - Minimal HTTP server exposing the same operations as the CLIs/libraries.
  - CLI: `hapa-parity-api` (see `workers/hapa-parity-api/src/cli.ts`).

## Trail Map (where to start reading)

- **HTTP API surface (contract)**
  - `workers/hapa-parity-api/src/server.ts`

- **Parity tests (what we assert stays aligned)**
  - Library vs HTTP:
    - `workers/hapa-parity-api/test/hapaPortApi.test.js`
    - `workers/hapa-parity-api/test/spineApi.test.js`
  - CLI vs HTTP:
    - `workers/hapa-parity-api/test/hapaPortCliParity.test.js`
    - `workers/hapa-parity-api/test/spineCliParity.test.js`
  - HTTP contract / negative paths:
    - `workers/hapa-parity-api/test/apiContract.test.js`

- **Canonical Spine logic (job lifecycle)**
  - `packages/spine-protocol/src/jobHelpers.ts` (append events)
  - `packages/spine-protocol/src/jobState.ts` (reduce events to state)
  - `packages/spine-protocol/src/jsonFileSpineStore.ts` (Node-only file store)

- **Canonical Hapa Port logic (zip export/handoff)**
  - `packages/hapa-port-schema/src/hapaZip.ts` (forge export zip)
  - `packages/hapa-port-schema/src/forgeExportParse.ts` (parse + validate)
  - `packages/hapa-port-schema/src/hapaZipHandoff.ts` (handoff zip)

## Running tests

- `npm test`

<!-- HAPA-REPO-NORMALIZATION-2026-05-22 -->

## Hapa repo normalization status

- Classification: source repo.
- Purpose in ecosystem: Protocol/tooling R&D workspace inside pulse-node-proto-dev, with TypeScript packages, apps, workers, capsules, and cultivation task tooling.
- License target: MIT under Hapa.ai / Calder Wong (`LICENSE`).
- Local-data policy: generated artifacts, dependencies, caches, databases, model weights, media exports, and secrets should stay out of git via `.gitignore`.
- Verification command to prefer: `npm test where configured`.
- README screenshots: not yet captured for this repo; capture a runtime screenshot when the UI can be launched safely and embed it under `docs/assets/screenshots/`.


<!-- HAPA-README-QUALITY-PASS-2026-05-22 -->

## Hapa ecosystem context

### Purpose

Pulse/cultivation TypeScript monorepo for protocol tooling, capsule apps, workers, and experimental Hapa growth mechanics.

### Current status

- Status: **prototype protocol tooling monorepo**.
- Local source root: `/Users/calderwong/Desktop/pulse-node-proto-dev/hapa-cultivation-suite`.
- This README is intended to be useful to both human operators and future agents: it should explain what the node is for, what it consumes, what it emits, how it connects to other Hapa nodes, and what should stay out of git.

### Inputs

- Protocol specs, task/capsule definitions, app interactions, worker events

### Outputs

- Capsule builds, app/workflow artifacts, protocol test outputs, and worker results

### Interfaces

- npm workspaces
- apps/* UIs
- workers/* services
- scripts/build-capsules.mjs

### Related Hapa nodes

- [Hapa AG / Dev Proto](file:///Users/calderwong/Desktop/hapa-dev-proto) — Primary local-first app; many nodes feed it cards, assets, chat, debug, or projection data.
- [Hapa Worldbuilding Wiki](file:///Users/calderwong/Desktop/Hapa_Worldbuilding_Wiki) — Canonical Markdown graph for lore, nodes, names, cards, systems, and provenance.
- [Overwatch](file:///Users/calderwong/Desktop/.Overwatch) — Operations map: inventory, source index, task inbox, protocols, and runbooks.
- [Hapa Telemetry Node](file:///Users/calderwong/Desktop/hapa-telemetry-node) — Discovery/monitoring hub for node health, capabilities, launchers, and relationships.
- [Hapa Keys Node](file:///Users/calderwong/Desktop/hapa-keys-node) — Local key vault used by authenticated nodes and tools.
- [Hapa Lore Node](file:///Users/calderwong/Desktop/hapa-lore-node) — Chronicle/canon service for daily progress, lore, and searchable wisdom.
- [Hapa Anvil Node](file:///Users/calderwong/Desktop/hapa-anvil-node) — Card standardization/evaluation/forge node for turning raw card ideas into usable artifacts.
- [Hapa Janus World Node](file:///Users/calderwong/Desktop/hapa-janus-world-node) — World-state truth kernel and event tape for Janus/desktop simulation work.
- [Hapa MLX Station](file:///Users/calderwong/hapa-mlx-station) — Apple Silicon media-generation station that produces visual/audio assets for cards, wiki, and production runs.
- [Hapa Lance Node](file:///Users/calderwong/Desktop/hapa-lance-node) — Local indexing/projection layer for cards, wiki chunks, embeddings, and multimodal records.

### Operating contract

- Treat generated media, local databases, model weights, dependency folders, build outputs, app bundles, and secrets as runtime artifacts unless this README explicitly says otherwise.
- Prefer loopback/local operation first; expose network services only with explicit auth and operator intent.
- When this node produces artifacts for another node, record enough provenance for the receiving node or wiki page to recover the source path, command, prompt, or API request.
- Keep `README.md`, `LICENSE`, `NOTICE.md` where applicable, and repo-local screenshots current as the node evolves.
