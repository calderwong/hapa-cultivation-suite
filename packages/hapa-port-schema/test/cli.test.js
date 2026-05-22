import test from 'node:test';
import assert from 'node:assert/strict';

import { execFile } from 'node:child_process';
import { mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const ONE_PIXEL_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMB/6X8CwAAAABJRU5ErkJggg==';

test('hapa-port CLI: export -> validate-forge -> forge-to-handoff', async () => {
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'hapa_port_cli_test_'));
  const cliPath = fileURLToPath(new URL('../dist/cli.js', import.meta.url));

  const now = 1_700_000_000_000;
  const items = [
    {
      id: 'item_1',
      kind: 'character',
      title: 'Test Character',
      subtitle: 'CLI Test',
      createdAt: now,
      bundle: {
        version: '1.0',
        kind: 'character',
        createdAt: now,
        inputs: { profileText: 'hello' },
        steps: [
          {
            id: 'step_1',
            name: 'Prompt',
            status: 'success',
            prompt: 'hello world',
            output: { ok: true },
          },
        ],
        assets: [
          {
            id: 'img_1',
            type: 'image',
            mimeType: 'image/png',
            dataUrl: ONE_PIXEL_PNG_DATA_URL,
          },
        ],
        outputs: { analysis: { name: 'Test Character' } },
      },
    },
  ];

  const itemsPath = path.join(tmpDir, 'items.json');
  const forgeZipPath = path.join(tmpDir, 'forge.zip');
  const handoffZipPath = path.join(tmpDir, 'handoff.zip');

  try {
    await writeFile(itemsPath, JSON.stringify(items, null, 2), 'utf8');

    const exportRes = await execFileAsync(
      process.execPath,
      [cliPath, 'export', '--items', itemsPath, '--out', forgeZipPath],
      { maxBuffer: 10 * 1024 * 1024 }
    );

    const exportJson = JSON.parse(exportRes.stdout);
    assert.equal(exportJson.ok, true);
    assert.equal(exportJson.outPath, forgeZipPath);
    assert.ok((await stat(forgeZipPath)).size > 0);

    const validateRes = await execFileAsync(
      process.execPath,
      [cliPath, 'validate-forge', '--in', forgeZipPath],
      { maxBuffer: 10 * 1024 * 1024 }
    );

    const validateJson = JSON.parse(validateRes.stdout);
    assert.equal(validateJson.ok, true);
    assert.ok(Array.isArray(validateJson.validation));
    assert.equal(validateJson.validation.length, 1);
    assert.equal(validateJson.validation[0].status, 'ok');

    const portable = validateJson.portableBundlesById?.item_1;
    assert.ok(portable);

    const img = (portable.assets || []).find((a) => a.type === 'image');
    assert.ok(img);
    assert.ok(typeof img.path === 'string' && img.path.length > 0);
    assert.equal(img.dataUrl, undefined);

    const handoffRes = await execFileAsync(
      process.execPath,
      [cliPath, 'forge-to-handoff', '--in', forgeZipPath, '--out', handoffZipPath],
      { maxBuffer: 10 * 1024 * 1024 }
    );

    const handoffJson = JSON.parse(handoffRes.stdout);
    assert.equal(handoffJson.ok, true);
    assert.equal(handoffJson.outPath, handoffZipPath);

    assert.equal(handoffJson.manifest?.version, '1.0');
    assert.equal(handoffJson.manifest?.source, 'hapa_forge_studio');
    assert.equal(handoffJson.manifest?.embeddedExportRoot, 'hapa_forge_export');
    assert.ok(Array.isArray(handoffJson.manifest?.items) && handoffJson.manifest.items.length === 1);

    assert.ok((await stat(handoffZipPath)).size > 0);
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
});
