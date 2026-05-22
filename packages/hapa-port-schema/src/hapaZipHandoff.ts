import { strToU8, zipSync } from 'fflate';

import type { HapaBundle } from './hapaBundle';
import type { HapaForgeExportManifest } from './hapaZip';
import { buildHapaImportManifest, type HapaImportManifest } from './hapaGraph.js';

export type HapaHandoffProgress = {
  phase: 'graph' | 'hash' | 'zip';
  current: number;
  total: number;
  itemId?: string;
  title?: string;
};

const yieldToBrowser = async () => {
  await new Promise<void>((resolve) => {
    if (typeof requestAnimationFrame !== 'undefined') {
      requestAnimationFrame(() => resolve());
      return;
    }
    setTimeout(() => resolve(), 0);
  });
};

const bytesToHex = (bytes: Uint8Array): string => {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
};

const sha256Hex = async (bytes: Uint8Array): Promise<string> => {
  if (!(globalThis.crypto as any)?.subtle) {
    throw new Error('WebCrypto SubtleCrypto not available');
  }
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', copy);
  return bytesToHex(new Uint8Array(digest));
};

const isNonEmptyString = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;

export const buildHapaHandoffZip = async (args: {
  exportFiles: Record<string, Uint8Array>;
  exportWrapPrefix: string;
  exportManifest: HapaForgeExportManifest;
  portableBundlesById: Record<string, HapaBundle | undefined>;
  computeSha256?: boolean;
  onProgress?: (p: HapaHandoffProgress) => void;
}): Promise<{ blob: Blob; manifest: HapaImportManifest }> => {
  const total = (args.exportManifest.items || []).length;
  args.onProgress?.({ phase: 'graph', current: 0, total });
  await yieldToBrowser();

  const manifest = buildHapaImportManifest({
    exportManifest: args.exportManifest,
    portableBundlesById: args.portableBundlesById,
  });

  if (args.computeSha256) {
    const cache = new Map<string, string>();
    let seen = 0;

    const imageAssets: Array<{ path: string; itemId: string; title?: string }> = [];
    for (const item of manifest.items) {
      for (const node of item.nodes) {
        for (const a of node.assets || []) {
          if (a.kind === 'image' && isNonEmptyString(a.path)) {
            imageAssets.push({ path: a.path, itemId: item.id, title: item.title });
          }
        }
      }
    }

    const totalImgs = imageAssets.length || 1;
    for (const entry of imageAssets) {
      seen++;
      args.onProgress?.({
        phase: 'hash',
        current: seen,
        total: totalImgs,
        itemId: entry.itemId,
        title: entry.title,
      });

      if (cache.has(entry.path)) {
        await yieldToBrowser();
        continue;
      }

      const key = `${args.exportWrapPrefix}hapa_forge_export/${entry.path}`;
      const bytes = args.exportFiles[key];
      if (!bytes) {
        cache.set(entry.path, '');
        await yieldToBrowser();
        continue;
      }
      try {
        const hex = await sha256Hex(bytes);
        cache.set(entry.path, hex);
      } catch {
        cache.set(entry.path, '');
      }
      await yieldToBrowser();
    }

    for (const item of manifest.items) {
      for (const node of item.nodes) {
        for (const a of node.assets || []) {
          if (a.kind === 'image' && isNonEmptyString(a.path)) {
            const h = cache.get(a.path);
            if (h) a.sha256 = h;
          }
        }
      }
    }
  }

  args.onProgress?.({ phase: 'zip', current: 0, total: 1 });
  await yieldToBrowser();

  const outFiles: Record<string, Uint8Array> = {};

  outFiles['hapa_handoff/hapa_import_manifest.json'] = strToU8(JSON.stringify(manifest, null, 2));

  const prefix = `${args.exportWrapPrefix}hapa_forge_export/`;
  for (const [k, v] of Object.entries(args.exportFiles)) {
    if (!k.startsWith(prefix)) continue;
    const relative = k.slice(args.exportWrapPrefix.length);
    outFiles[`hapa_handoff/${relative}`] = v;
  }

  const zipped = zipSync(outFiles, { level: 6 });
  args.onProgress?.({ phase: 'zip', current: 1, total: 1 });

  const copy = new Uint8Array(zipped.byteLength);
  copy.set(zipped);

  return {
    blob: new Blob([copy.buffer], { type: 'application/zip' }),
    manifest,
  };
};
