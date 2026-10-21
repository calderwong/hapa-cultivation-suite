# hapa-cultivation-suite

<!-- HAPA_ECOSYSTEM_CONTEXT_START -->
## Hapa ecosystem context

Unless this repository explicitly declares a narrower, evidence-backed maturity for a particular capability, treat its Hapa-facing work as **First Pass / Prototype Stage**. Interfaces and workflows may change. There is no general promise of stability, compatibility, uptime, production support, or fitness for a particular use. A label such as **Core** describes current ecosystem importance, not production readiness; a declared release, verified state, MVP, scaffold, or archive status applies only to the named surface and supporting evidence.

Use Hapa as an artist kit. Apps and nodes are work surfaces or specialized paints; Cards and Decks are reusable swatches, recipes, constraints, and remembered techniques; agents are paintbrushes that apply and combine them; Hapa protocols keep the canvas attributable, bounded, and reversible. Start from the closest existing app, Card, agent pattern, or protocol as a **jump-off point**, adapt that pre-existing wisdom to the new problem, verify the result, and preserve source ownership, custody, licenses, attribution, and lineage.

Calder welcomes **for-profit and nonprofit teams and organizations** to suggest a clearly attributed ecosystem presence, service integration, public-interest pilot, connector, Card/Deck, agent route, or future decentralized-commerce experiment. This is an open invitation to explore, not a promise of partnership, acceptance, compatibility, decentralization, funding, commerce capability, or commercial outcome. Canonical guidance: `$HAPA_FRONT_DOOR_ROOT/docs/ECOSYSTEM_STAGE_AND_PARTICIPATION.md` ([public copy](https://github.com/calderwong/hapa/blob/main/docs/ECOSYSTEM_STAGE_AND_PARTICIPATION.md)).
<!-- HAPA_ECOSYSTEM_CONTEXT_END -->

A small Node/TypeScript monorepo.

## Prerequisites and local setup

Use npm with workspaces and a Node.js version compatible with the locked Vite
7.3 toolchain (`^20.19.0 || >=22.12.0`). Install from this repository root so
npm links `packages/*`, `apps/*` and `workers/*` together:

```sh
npm ci
npm test
```

`npm ci` uses the committed lockfile and installs dependencies; `npm test`
runs workspace test scripts where configured and compiles their TypeScript.
It is not a UI launch or a service-readiness check. For one UI, choose its
workspace explicitly, for example `npm run dev --workspace @hapa/battle-mrank`.
Starting the parity API or Pulse worker is a separate operation; inspect that
workspace's configuration, output paths and intended work before running it.
The root `build`, capsule and end-to-end scripts create broader outputs and
are not prerequisites for reading the source documentation.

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
- Local source root: `${HAPA_NODE_ROOT}`.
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

- [Hapa AG / Dev Proto](https://github.com/calderwong/hapa-dev-proto-private) — Primary local-first app; many nodes feed it cards, assets, chat, debug, or projection data.
- [Hapa Worldbuilding Wiki](https://github.com/calderwong/hapa-worldbuilding-wiki) — Canonical Markdown graph for lore, nodes, names, cards, systems, and provenance.
- [Overwatch](https://github.com/calderwong/overwatch) — Operations map: inventory, source index, task inbox, protocols, and runbooks.
- [Hapa Telemetry Node](https://github.com/calderwong/hapa-telemetry-node) — Discovery/monitoring hub for node health, capabilities, launchers, and relationships.
- [Hapa Keys Node](https://github.com/calderwong/hapa-keys-node) — Local key vault used by authenticated nodes and tools.
- [Hapa Lore Node](https://github.com/calderwong/hapa-lore-node) — Chronicle/canon service for daily progress, lore, and searchable wisdom.
- [Hapa Anvil Node](https://github.com/calderwong/hapa-anvil-node) — Card standardization/evaluation/forge node for turning raw card ideas into usable artifacts.
- [Hapa Janus World Node](https://github.com/calderwong/hapa-janus-world-node) — World-state truth kernel and event tape for Janus/desktop simulation work.
- [Hapa MLX Station](https://github.com/calderwong/hapa-mlx-station) — Apple Silicon media-generation station that produces visual/audio assets for cards, wiki, and production runs.
- [Hapa Lance Node](https://github.com/calderwong/hapa-lance-node) — Local indexing/projection layer for cards, wiki chunks, embeddings, and multimodal records.

### Operating contract

- Treat generated media, local databases, model weights, dependency folders, build outputs, app bundles, and secrets as runtime artifacts unless this README explicitly says otherwise.
- Prefer loopback/local operation first; expose network services only with explicit auth and operator intent.
- When this node produces artifacts for another node, record enough provenance for the receiving node or wiki page to recover the source path, command, prompt, or API request.
- Keep `README.md`, `LICENSE`, `NOTICE.md` where applicable, and repo-local screenshots current as the node evolves.
