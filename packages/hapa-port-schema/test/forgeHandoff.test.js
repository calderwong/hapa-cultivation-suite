import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildHapaHandoffZip,
  exportLibraryItemsToHapaZip,
  prepareForgeExportContextFromZipBytes,
  validateForgeExportContext,
} from '../dist/index.js';

const ONE_PIXEL_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMB/6X8CwAAAABJRU5ErkJggg==';

test('forge export zip -> validate -> handoff zip', async () => {
  const now = 1_700_000_000_000;

  const item = {
    id: 'item_1',
    kind: 'character',
    title: 'Test Character',
    subtitle: 'Unit Test',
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
  };

  const forgeBlob = await exportLibraryItemsToHapaZip([item]);
  const forgeBytes = new Uint8Array(await forgeBlob.arrayBuffer());

  const ctx = prepareForgeExportContextFromZipBytes(forgeBytes);
  const { portableBundlesById, validation } = await validateForgeExportContext(ctx);

  assert.equal(validation.length, 1);
  assert.equal(validation[0].status, 'ok');
  assert.deepEqual(validation[0].missing, []);

  const portable = portableBundlesById[item.id];
  assert.ok(portable);

  const img = (portable.assets || []).find((a) => a.type === 'image');
  assert.ok(img);
  assert.ok(typeof img.path === 'string' && img.path.length > 0);
  assert.equal(img.dataUrl, undefined);

  const expectedZipKey = `${ctx.wrapPrefix}hapa_forge_export/${img.path}`;
  assert.ok(ctx.exportFiles[expectedZipKey]);

  const handoff = await buildHapaHandoffZip({
    exportFiles: ctx.exportFiles,
    exportWrapPrefix: ctx.wrapPrefix,
    exportManifest: ctx.exportManifest,
    portableBundlesById,
    computeSha256: false,
  });

  assert.equal(handoff.manifest.version, '1.0');
  assert.equal(handoff.manifest.source, 'hapa_forge_studio');
  assert.equal(handoff.manifest.embeddedExportRoot, 'hapa_forge_export');
  assert.equal(handoff.manifest.items.length, 1);

  const gItem = handoff.manifest.items[0];
  assert.equal(gItem.id, item.id);
  assert.equal(gItem.kind, 'character');
  assert.ok(Array.isArray(gItem.nodes) && gItem.nodes.length >= 2);
  assert.ok(Array.isArray(gItem.edges) && gItem.edges.length >= 1);

  const inputNode = gItem.nodes.find((n) => n.type === 'input');
  assert.ok(inputNode);
  assert.ok(inputNode.assets && inputNode.assets.length >= 1);

  assert.ok(handoff.blob.size > 0);
});
