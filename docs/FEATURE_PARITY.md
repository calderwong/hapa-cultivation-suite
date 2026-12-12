# Cultivation Suite feature parity

This repository combines two protocol libraries, two workers and two prototype browser apps. Each has its own operating boundary. The parity API accepts local requests without a bearer check. Keep it on loopback and use a disposable job store for tests.

| Capability | API | CLI | UI | Data source | Auth | Verification | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Forge export and handoff | `POST /v1/hapa-port/export`, `/v1/hapa-port/validate-forge`, `/v1/hapa-port/forge-to-handoff` | `hapa-port` | Battle m-Rank exposes manual ZIP import | Caller-supplied ZIP and schema | Local process or loopback | `workers/hapa-parity-api/test/hapaPortCliParity.test.js` | Partial, CLI and HTTP checked |
| Spine lifecycle | `POST /v1/spine/job-create`, `/v1/spine/job-claim`, `/v1/spine/job-events` | `hapa-spine` | Mimi's Garden has queue controls | Job event store | Local process or loopback | `workers/hapa-parity-api/test/spineCliParity.test.js` | Partial, CLI and HTTP checked |
| Pulse artifacts | No dedicated HTTP route confirmed | Pulse worker with `--once` | No dedicated UI confirmed | Task inputs and output files | Local filesystem permissions | `workers/hapa-pulse-worker/test/pulseWorker.test.js` | Partial |
| Readiness | `GET /health` on parity API | `npm run validate` and `npm test` check the source | Two Playwright smoke tests | Package outputs and preview servers | Local process or loopback | `npm run e2e` tests both apps | Partial, no aggregate readiness endpoint |

For [setup](../README.md), run the root scripts with the repository lockfile. The unit suite uses Node's built-in discovery to cover each workspace's test directory on Node 20 and newer. UI smoke tests cover navigation and visible controls only.
