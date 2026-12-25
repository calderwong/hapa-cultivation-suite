# hapa-cultivation-suite

<!-- HAPA_ECOSYSTEM_CONTEXT_START -->
## Hapa ecosystem context

Unless this repository explicitly declares a narrower, evidence-backed maturity for a particular capability, treat its Hapa-facing work as **First Pass / Prototype Stage**. Interfaces and workflows may change. There is no general promise of stability, compatibility, uptime, production support, or fitness for a particular use. A label such as **Core** describes current ecosystem importance, not production readiness; a declared release, verified state, MVP, scaffold, or archive status applies only to the named surface and supporting evidence.

Use Hapa as an artist kit. Apps and nodes are work surfaces or specialized paints; Cards and Decks are reusable swatches, recipes, constraints, and remembered techniques; agents are paintbrushes that apply and combine them; Hapa protocols keep the canvas attributable, bounded, and reversible. Start from the closest existing app, Card, agent pattern, or protocol as a **jump-off point**, adapt that pre-existing wisdom to the new problem, verify the result, and preserve source ownership, custody, licenses, attribution, and lineage.

Calder welcomes **for-profit and nonprofit teams and organizations** to suggest a clearly attributed ecosystem presence, service integration, public-interest pilot, connector, Card/Deck, agent route, or future decentralized-commerce experiment. This is an open invitation to explore, not a promise of partnership, acceptance, compatibility, decentralization, funding, commerce capability, or commercial outcome. Canonical guidance: `$HAPA_FRONT_DOOR_ROOT/docs/ECOSYSTEM_STAGE_AND_PARTICIPATION.md` ([public copy](https://github.com/calderwong/hapa/blob/main/docs/ECOSYSTEM_STAGE_AND_PARTICIPATION.md)).
<!-- HAPA_ECOSYSTEM_CONTEXT_END -->

A small Node/TypeScript monorepo.

A Node/TypeScript workspace for protocol tools, workers and two prototype apps. See the [feature parity matrix](docs/FEATURE_PARITY.md), [node manifest](hapa-node.json) and [agent guide](AGENTS.md).

## Setup and prerequisites

Use a Node/npm workspace toolchain compatible with the lockfile. The locked
Vite 7.3.0 and React plugin declare Node `^20.19.0 || >=22.12.0`; an older Node
installation is insufficient for the app toolchain. See [root scripts](package.json)
and [the dependency lock](package-lock.json).

From this repository root, prepare dependencies in the chosen development
environment, then build or test the intended workspaces:

```bash
npm ci
npm run validate
npm test
# Optional all-workspace production build:
npm run build
# Optional app development server:
npm run dev --workspace @hapa/battle-mrank
```

Dependency installation may use the network and writes `node_modules`; it is
separate from source/documentation review. The root test script runs only
workspaces that declare tests. Port/schema and Spine tests compile their own
packages; the parity API tests also build both libraries. A passing package
suite does not qualify every app, worker, screenshot or end-to-end workflow.
`npm run e2e` additionally needs the separately prepared Playwright environment.

Run validation from the root so npm first builds the Port and Spine libraries.
Their package exports point at compiled files in `dist/`. Worker type checks
need those declarations even when the workers themselves run with `--noEmit`.
The root `prevalidate` script prepares both dependencies on a fresh checkout.

Starting a parity API or pulse worker is a distinct operating action. Read the
chosen workspace's source/configuration and preserve local job stores, private
capsules and generated outputs; dependency setup does not authorize worker
execution or public network exposure.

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

<p>
  <img src="docs/assets/hapa-ecosystem-context/overview.jpg" alt="Hapa ecosystem context visual showing modular nodes, human and AI-agent interfaces, Hapa Cards, avatar-agents, Second Brain, and wiki enrichment loop" width="100%">
</p>

### Shared ecosystem pattern

Hapa is built as a constellation of modular nodes. Each node owns a focused capability, but participates in a shared protocol for provenance, handoff, cards, memory, and operations.

Every node is designed for both human operators and AI agents. The target contract is three surfaces: a UI for direct human review/control, an API for node-to-node and agent calls, and a CLI for scripted runs, audits, and handoffs. Individual repos may be at different maturity levels, but the public contract is that humans and agents can inspect, operate, and verify the node.

Hapa nodes power AI agents and avatar-agents that build new nodes and enhance existing ones. As work moves through the ecosystem, it is mined for utility, wisdom, and repeatable logic, then distilled into Hapa Cards: portable packets of skills, context, memories, and operational patterns.

Humans and AIs use Hapa Cards to discuss, ideate, prototype, and deploy increasingly complex workflows through a playable, card-collecting mechanic. Collaboration history, skills, work artifacts, and canonical decisions are stored in [hapa-second-brain](https://github.com/calderwong/hapa-second-brain), enriched into [Hapa Worldbuilding Wiki](https://github.com/calderwong/hapa-worldbuilding-wiki) entries, and converted back into cards. Avatar-agents can also be combined or specialized into purpose-built identities with their own storage, lore, canon, card decks, skills, and protocols.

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

<!-- HAPA_NODE_ATLAS_DEMO:START -->
## See It In Action

<a href="https://calderwong.github.io/hapa-node-atlas/">
  <img src="https://calderwong.github.io/hapa-node-atlas/assets/atalas-hero-loop-poster.jpg" alt="Hapa Node Atlas live demo" width="360">
</a>

[Open the Hapa Node Atlas demo](https://calderwong.github.io/hapa-node-atlas/)
<!-- HAPA_NODE_ATLAS_DEMO:END -->
