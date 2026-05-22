# @hapa/hapa-parity-api

Minimal Node HTTP server exposing a small API surface that matches the repo’s core library/CLI behavior.

This is used to enforce **parity** across:

- `@hapa/spine-protocol` (library + `hapa-spine` CLI)
- `@hapa/hapa-port-schema` (library + `hapa-port` CLI)
- `@hapa/hapa-parity-api` (HTTP API)

## Trail Map (where to start reading)

- **HTTP endpoints (authoritative routing + error shapes)**
  - `src/server.ts`

- **Server bootstrap**
  - `src/index.ts`
  - `src/cli.ts`

- **Tests (parity + contracts)**
  - Library vs HTTP:
    - `test/spineApi.test.js`
    - `test/hapaPortApi.test.js`
  - CLI vs HTTP:
    - `test/spineCliParity.test.js`
    - `test/hapaPortCliParity.test.js`
  - HTTP contract / negative paths:
    - `test/apiContract.test.js`

## Run

From repo root:

- Build:
  - `npm --workspace @hapa/hapa-parity-api run build`

- Start:
  - `npm --workspace @hapa/hapa-parity-api run start`

Or run the CLI directly after build:

- `node workers/hapa-parity-api/dist/cli.js --host 127.0.0.1 --port 8787`

The CLI prints JSON:

- `{ ok: true, url }`

## API

- `GET /health`

### Hapa Port

- `POST /v1/hapa-port/export`
  - body: `{ items: LibraryItem[] }`
  - returns: `{ ok: true, forgeZipBase64, wrapPrefix, exportManifest }`

- `POST /v1/hapa-port/validate-forge`
  - body: `{ forgeZipBase64 }`
  - returns: `{ ok: true, wrapPrefix, exportManifest, validation, portableBundlesById }`

- `POST /v1/hapa-port/forge-to-handoff`
  - body: `{ forgeZipBase64, computeSha256?: boolean }`
  - returns: `{ ok: true, validation, manifest, handoffZipBase64 }`

### Spine

Spine endpoints support two store modes:

- **File store**: pass `storePath` (uses `JsonFileSpineStore`)
- **In-memory store**: pass `storeId` (defaults to `default`)

Endpoints:

- `POST /v1/spine/store-reset`
- `POST /v1/spine/job-create`
- `POST /v1/spine/job-claim`
- `POST /v1/spine/job-heartbeat`
- `POST /v1/spine/job-progress`
- `POST /v1/spine/job-complete`
- `POST /v1/spine/job-fail`
- `POST /v1/spine/job-pause`
- `POST /v1/spine/job-resume`
- `POST /v1/spine/job-cancel`
- `POST /v1/spine/job-replay`
- `POST /v1/spine/job-redirect`
- `POST /v1/spine/job-replace-output`
- `POST /v1/spine/job-state`
- `POST /v1/spine/job-events`

## Tests

- `npm --workspace @hapa/hapa-parity-api test`

This worker’s `test` script builds the dependent package CLIs first (`@hapa/spine-protocol` and `@hapa/hapa-port-schema`) so CLI-vs-HTTP parity tests can execute the built `dist/cli.js` entrypoints.
