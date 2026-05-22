import test from 'node:test';
import assert from 'node:assert/strict';

import { Buffer } from 'node:buffer';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { prepareForgeExportContextFromZipBytes } from '@hapa/hapa-port-schema';

import { startServer } from '../dist/index.js';

const execFileAsync = promisify(execFile);

const HAPA_PORT_CLI_PATH = fileURLToPath(
  new URL('../../../packages/hapa-port-schema/dist/cli.js', import.meta.url)
);

const ONE_PIXEL_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMB/6X8CwAAAABJRU5ErkJggg==';

async function postJson(url, pathname, body) {
  const res = await fetch(`${url}${pathname}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  });
  const text = await res.text();
  const json = text.length ? JSON.parse(text) : null;
  return { status: res.status, json };
}

test('hapa-parity-api: hapa-port CLI output matches HTTP output (normalized)', async () => {
  const instance = await startServer({ host: '127.0.0.1', port: 0 });
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'hapa_port_cli_parity_'));

  const itemsPath = path.join(tmpDir, 'items.json');
  const forgeZipPath = path.join(tmpDir, 'forge.zip');
  const handoffZipPath = path.join(tmpDir, 'handoff.zip');

  const now = 1_700_000_000_000;
  const items = [
    {
      id: 'item_1',
      kind: 'character',
      title: 'Test Character',
      subtitle: 'CLI Parity',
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

  try {
    await writeFile(itemsPath, JSON.stringify(items, null, 2), 'utf8');

    const exportRes = await execFileAsync(
      process.execPath,
      [HAPA_PORT_CLI_PATH, 'export', '--items', itemsPath, '--out', forgeZipPath],
      { maxBuffer: 10 * 1024 * 1024 }
    );
    const exportJson = JSON.parse(exportRes.stdout);
    assert.equal(exportJson.ok, true);
    assert.equal(exportJson.outPath, forgeZipPath);
    assert.ok((await stat(forgeZipPath)).size > 0);

    const forgeBytesCli = await readFile(forgeZipPath);
    const forgeB64 = forgeBytesCli.toString('base64');

    const httpExport = await postJson(instance.url, '/v1/hapa-port/export', { items });
    assert.equal(httpExport.status, 200);
    assert.equal(httpExport.json?.ok, true);

    const forgeBytesHttp = Buffer.from(httpExport.json?.forgeZipBase64, 'base64');

    const ctxCli = prepareForgeExportContextFromZipBytes(forgeBytesCli);
    const ctxHttp = prepareForgeExportContextFromZipBytes(forgeBytesHttp);

    assert.equal(ctxCli.wrapPrefix, ctxHttp.wrapPrefix);

    const mfCli = JSON.parse(JSON.stringify(ctxCli.exportManifest));
    const mfHttp = JSON.parse(JSON.stringify(ctxHttp.exportManifest));
    delete mfCli.createdAt;
    delete mfHttp.createdAt;
    assert.deepEqual(mfCli, mfHttp);

    const manifestKey = `${ctxCli.wrapPrefix}hapa_forge_export/manifest.json`;

    const filesCli = { ...ctxCli.exportFiles };
    const filesHttp = { ...ctxHttp.exportFiles };
    delete filesCli[manifestKey];
    delete filesHttp[manifestKey];

    assert.deepEqual(Object.keys(filesCli).sort(), Object.keys(filesHttp).sort());
    for (const k of Object.keys(filesCli)) {
      assert.deepEqual(filesCli[k], filesHttp[k]);
    }

    const cliValidateRes = await execFileAsync(
      process.execPath,
      [HAPA_PORT_CLI_PATH, 'validate-forge', '--in', forgeZipPath],
      { maxBuffer: 10 * 1024 * 1024 }
    );
    const cliValidate = JSON.parse(cliValidateRes.stdout);

    const httpValidate = await postJson(instance.url, '/v1/hapa-port/validate-forge', {
      forgeZipBase64: forgeB64,
    });

    assert.equal(httpValidate.status, 200);
    assert.deepEqual(httpValidate.json, cliValidate);

    const cliHandoffRes = await execFileAsync(
      process.execPath,
      [HAPA_PORT_CLI_PATH, 'forge-to-handoff', '--in', forgeZipPath, '--out', handoffZipPath],
      { maxBuffer: 10 * 1024 * 1024 }
    );
    const cliHandoff = JSON.parse(cliHandoffRes.stdout);
    assert.equal(cliHandoff.ok, true);
    assert.equal(cliHandoff.outPath, handoffZipPath);
    assert.ok((await stat(handoffZipPath)).size > 0);

    const httpHandoff = await postJson(instance.url, '/v1/hapa-port/forge-to-handoff', {
      forgeZipBase64: forgeB64,
      computeSha256: false,
    });

    assert.equal(httpHandoff.status, 200);
    assert.equal(httpHandoff.json?.ok, true);

    assert.deepEqual(httpHandoff.json?.validation, cliHandoff.validation);

    const mfCliHandoff = JSON.parse(JSON.stringify(cliHandoff.manifest));
    const mfHttpHandoff = JSON.parse(JSON.stringify(httpHandoff.json?.manifest));
    delete mfCliHandoff.createdAt;
    delete mfHttpHandoff.createdAt;

    assert.deepEqual(mfHttpHandoff, mfCliHandoff);

    const handoffZipBase64 = httpHandoff.json?.handoffZipBase64;
    assert.ok(typeof handoffZipBase64 === 'string' && handoffZipBase64.length > 0);
    const handoffBytesHttp = Buffer.from(handoffZipBase64, 'base64');
    assert.ok(handoffBytesHttp.length > 0);
  } finally {
    await instance.close();
    await rm(tmpDir, { recursive: true, force: true });
  }
});
