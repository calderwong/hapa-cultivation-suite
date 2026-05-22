import test from 'node:test';
import assert from 'node:assert/strict';

import { Buffer } from 'node:buffer';

import {
  buildHapaHandoffZip,
  prepareForgeExportContextFromZipBytes,
  validateForgeExportContext,
} from '@hapa/hapa-port-schema';

import { startServer } from '../dist/index.js';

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

test('hapa-parity-api: hapa-port endpoints match direct library results', async () => {
  const instance = await startServer({ host: '127.0.0.1', port: 0 });

  const now = 1_700_000_000_000;
  const items = [
    {
      id: 'item_1',
      kind: 'character',
      title: 'Test Character',
      subtitle: 'API Test',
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
    const exportRes = await postJson(instance.url, '/v1/hapa-port/export', { items });
    assert.equal(exportRes.status, 200);
    assert.equal(exportRes.json?.ok, true);

    const forgeZipBase64 = exportRes.json?.forgeZipBase64;
    assert.ok(typeof forgeZipBase64 === 'string' && forgeZipBase64.length > 0);

    const forgeBytes = Buffer.from(forgeZipBase64, 'base64');
    assert.ok(forgeBytes.length > 0);

    const ctx = prepareForgeExportContextFromZipBytes(forgeBytes);
    assert.deepEqual(exportRes.json?.exportManifest, ctx.exportManifest);
    assert.equal(exportRes.json?.wrapPrefix, ctx.wrapPrefix);

    const validateRes = await postJson(instance.url, '/v1/hapa-port/validate-forge', { forgeZipBase64 });
    assert.equal(validateRes.status, 200);
    assert.equal(validateRes.json?.ok, true);

    const libValidation = await validateForgeExportContext(ctx);
    assert.deepEqual(validateRes.json?.wrapPrefix, ctx.wrapPrefix);
    assert.deepEqual(validateRes.json?.exportManifest, ctx.exportManifest);
    assert.deepEqual(validateRes.json?.validation, libValidation.validation);
    assert.deepEqual(validateRes.json?.portableBundlesById, libValidation.portableBundlesById);

    const handoffRes = await postJson(instance.url, '/v1/hapa-port/forge-to-handoff', {
      forgeZipBase64,
      computeSha256: false,
    });
    assert.equal(handoffRes.status, 200);
    assert.equal(handoffRes.json?.ok, true);

    const libHandoff = await buildHapaHandoffZip({
      exportFiles: ctx.exportFiles,
      exportWrapPrefix: ctx.wrapPrefix,
      exportManifest: ctx.exportManifest,
      portableBundlesById: libValidation.portableBundlesById,
      computeSha256: false,
    });

    assert.deepEqual(handoffRes.json?.validation, libValidation.validation);

    const actualManifestRaw = handoffRes.json?.manifest;
    assert.ok(actualManifestRaw && typeof actualManifestRaw === 'object');
    assert.ok(typeof actualManifestRaw.createdAt === 'number');

    const actualManifest = JSON.parse(JSON.stringify(actualManifestRaw));
    const expectedManifest = JSON.parse(JSON.stringify(libHandoff.manifest));

    delete actualManifest.createdAt;
    delete expectedManifest.createdAt;

    assert.deepEqual(actualManifest, expectedManifest);

    const handoffZipBase64 = handoffRes.json?.handoffZipBase64;
    assert.ok(typeof handoffZipBase64 === 'string' && handoffZipBase64.length > 0);
    const handoffBytes = Buffer.from(handoffZipBase64, 'base64');
    assert.ok(handoffBytes.length > 0);
  } finally {
    await instance.close();
  }
});
