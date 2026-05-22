import test from 'node:test';
import assert from 'node:assert/strict';

import { execFile } from 'node:child_process';
import { mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { prepareForgeExportContextFromZipBytes, validateForgeExportContext } from '@hapa/hapa-port-schema';

const execFileAsync = promisify(execFile);

test('pulse worker writes artifact json and prints output path', async () => {
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'hapa_pulse_test_'));
  const distIndex = fileURLToPath(new URL('../dist/index.js', import.meta.url));
  const filename = 'pulse_artifact_test.json';

  try {
    const { stdout } = await execFileAsync(process.execPath, [
      distIndex,
      '--outDir',
      tmpDir,
      '--file',
      filename,
    ]);

    const outPath = stdout.trim();
    assert.equal(outPath, path.join(tmpDir, filename));

    const raw = await readFile(outPath, 'utf8');
    const artifact = JSON.parse(raw);

    assert.equal(artifact.version, '1.0');
    assert.equal(typeof artifact.createdAt, 'number');
    assert.ok(artifact.createdAt > 0);

    assert.ok(artifact.host);
    assert.equal(typeof artifact.host.hostname, 'string');
    assert.equal(typeof artifact.host.platform, 'string');
    assert.equal(typeof artifact.host.arch, 'string');
    assert.equal(typeof artifact.host.release, 'string');

    assert.ok(Array.isArray(artifact.argv));
    assert.deepEqual(artifact.argv, ['--outDir', tmpDir, '--file', filename]);
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
});

test('pulse worker --once emits digest + run spine + export zip (+ optional handoff)', async () => {
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'hapa_pulse_test_'));
  const distIndex = fileURLToPath(new URL('../dist/index.js', import.meta.url));
  const date = '2026-01-01';
  const configFilename = 'pulse.config.json';

  try {
    await writeFile(
      path.join(tmpDir, configFilename),
      JSON.stringify(
        {
          visibility: 'local',
          allowDomains: ['example.com'],
          sources: {
            urls: ['https://example.com/pulse-test'],
          },
          selection: {
            maxItemsPerRun: 3,
            maxDistilledItems: 2,
          },
        },
        null,
        2
      ),
      'utf8'
    );

    const { stdout } = await execFileAsync(
      process.execPath,
      [distIndex, '--once', '--date', date, '--handoff', '--config', configFilename],
      { cwd: tmpDir }
    );

    const runDir = stdout.trim();
    assert.equal(await realpath(runDir), await realpath(path.join(tmpDir, 'pulse_out', date)));

    const runSpinePath = path.join(runDir, 'run.spine.jsonl');
    const digestMdPath = path.join(runDir, 'pulse_digest.md');
    const digestJsonPath = path.join(runDir, 'pulse_digest.json');
    const exportZipPath = path.join(runDir, 'pulse_forge_export.zip');
    const handoffZipPath = path.join(runDir, 'pulse_handoff.zip');

    const spineRaw = await readFile(runSpinePath, 'utf8');
    const events = spineRaw
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => JSON.parse(l));

    assert.ok(events.some((e) => e.type === 'PULSE/RUN_STARTED'));
    assert.ok(events.some((e) => e.type === 'PULSE/RUN_COMPLETED'));

    const md = await readFile(digestMdPath, 'utf8');
    assert.ok(md.includes(`# Pulse Digest — ${date}`));

    const digestJson = JSON.parse(await readFile(digestJsonPath, 'utf8'));
    assert.equal(digestJson.version, '1.0');
    assert.equal(digestJson.date, date);
    assert.ok(Array.isArray(digestJson.items));

    const exportBytes = new Uint8Array(await readFile(exportZipPath));
    const ctx = prepareForgeExportContextFromZipBytes(exportBytes);
    const { validation } = await validateForgeExportContext(ctx);
    assert.ok(validation.length > 0);
    assert.ok(validation.every((row) => row.status === 'ok'));

    const handoffBytes = new Uint8Array(await readFile(handoffZipPath));
    const handoffCtx = prepareForgeExportContextFromZipBytes(handoffBytes);
    assert.ok(handoffCtx.exportFiles['hapa_handoff/hapa_import_manifest.json']);
    assert.ok(handoffCtx.exportFiles['hapa_handoff/hapa_forge_export/manifest.json']);
    const handoffValidation = await validateForgeExportContext(handoffCtx);
    assert.ok(handoffValidation.validation.every((row) => row.status === 'ok'));
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
});
