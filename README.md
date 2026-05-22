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
- README screenshots: not yet captured in this normalization pass unless an existing screenshot section above says otherwise.
