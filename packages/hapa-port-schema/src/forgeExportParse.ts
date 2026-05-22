import { strFromU8, unzipSync } from 'fflate';

import type { HapaBundle } from './hapaBundle';
import type { HapaForgeExportManifest, HapaForgeExportManifestItem } from './hapaZip';
import {
  detectZipPrefixForEmbeddedExport,
  resolveBundleAbsZipPath,
  resolveExportAssetAbsZipPath,
  type ResolveRoots,
} from './pathResolve.js';

export type ForgeExportContext = {
  wrapPrefix: string;
  exportFiles: Record<string, Uint8Array>;
  exportManifest: HapaForgeExportManifest;
};

export type ValidationRow = {
  id: string;
  kind: 'character' | 'ship' | 'media';
  title: string;
  status: 'ok' | 'missing-bundle' | 'invalid-bundle' | 'missing-images';
  missing: string[];
  portableBundlePath?: string;
};

const safeJsonParse = <T,>(text: string): { ok: true; value: T } | { ok: false; error: string } => {
  try {
    return { ok: true, value: JSON.parse(text) as T };
  } catch (e: any) {
    return { ok: false, error: e?.message || String(e) };
  }
};

const isForgeExportManifest = (v: any): v is HapaForgeExportManifest => {
  return (
    v &&
    typeof v === 'object' &&
    v.exportVersion === '1.0' &&
    v.app?.format === 'hapa_forge_export' &&
    Array.isArray(v.items)
  );
};

const isNonEmptyString = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;

export const parsePortableBundle = (text: string): HapaBundle | null => {
  const res = safeJsonParse<any>(text);
  if (!res.ok) return null;
  const b = res.value;
  if (!b || typeof b !== 'object') return null;
  if (b.version !== '1.0') return null;
  if (b.kind !== 'character' && b.kind !== 'ship' && b.kind !== 'media') return null;
  if (!Array.isArray(b.steps)) b.steps = [];
  if (!Array.isArray(b.assets)) b.assets = [];
  if (!b.inputs || typeof b.inputs !== 'object') b.inputs = {};
  if (!b.outputs || typeof b.outputs !== 'object') b.outputs = {};
  return b as HapaBundle;
};

export const prepareForgeExportContextFromZipBytes = (bytes: Uint8Array): ForgeExportContext => {
  const exportFiles = unzipSync(bytes);

  const wrapPrefix = detectZipPrefixForEmbeddedExport(Object.keys(exportFiles), 'hapa_forge_export');
  if (wrapPrefix === null) {
    throw new Error('Zip does not contain hapa_forge_export/manifest.json');
  }

  const manifestKey = `${wrapPrefix}hapa_forge_export/manifest.json`;
  const mfBytes = exportFiles[manifestKey];
  if (!mfBytes) {
    throw new Error('Missing manifest.json in export');
  }

  const mfRes = safeJsonParse<any>(strFromU8(mfBytes));
  if (mfRes.ok === false) {
    throw new Error(`Malformed manifest.json: ${mfRes.error}`);
  }
  if (!isForgeExportManifest(mfRes.value)) {
    throw new Error('manifest.json is not a valid Hapa Forge export manifest');
  }

  return {
    wrapPrefix,
    exportFiles,
    exportManifest: mfRes.value,
  };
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

export const validateForgeExportContext = async (context: ForgeExportContext): Promise<{
  portableBundlesById: Record<string, HapaBundle | undefined>;
  validation: ValidationRow[];
}> => {
  const wrapPrefix = context.wrapPrefix;
  const files = context.exportFiles;
  const manifest = context.exportManifest;

  const roots: ResolveRoots = {
    zipPrefix: wrapPrefix,
    handoffDir: '',
    embeddedExportRoot: 'hapa_forge_export',
  };

  const bundlesById: Record<string, HapaBundle | undefined> = {};
  const rows: ValidationRow[] = [];

  for (let idx = 0; idx < manifest.items.length; idx++) {
    const mi = manifest.items[idx] as HapaForgeExportManifestItem;
    if (idx > 0) await yieldToBrowser();

    const portableKey = resolveBundleAbsZipPath(mi.portableBundlePath, roots);
    const canonicalKey = resolveBundleAbsZipPath(mi.bundlePath, roots);

    const bundleBytes = files[portableKey] || files[canonicalKey];
    if (!bundleBytes) {
      rows.push({
        id: mi.id,
        kind: mi.kind,
        title: mi.title,
        status: 'missing-bundle',
        missing: ['bundle.portable.json (or bundle.json)'],
        portableBundlePath: mi.portableBundlePath,
      });
      continue;
    }

    const parsed = parsePortableBundle(strFromU8(bundleBytes));
    if (!parsed) {
      rows.push({
        id: mi.id,
        kind: mi.kind,
        title: mi.title,
        status: 'invalid-bundle',
        missing: [],
        portableBundlePath: mi.portableBundlePath,
      });
      continue;
    }

    bundlesById[mi.id] = parsed;

    const missing: string[] = [];
    for (const asset of parsed.assets || []) {
      if (asset?.type === 'image' && !asset.dataUrl && isNonEmptyString(asset.path)) {
        const relPath = asset.path;
        const imgKey = resolveExportAssetAbsZipPath(relPath, roots);
        if (!files[imgKey]) {
          missing.push(relPath);
        }
      }
    }

    rows.push({
      id: mi.id,
      kind: mi.kind,
      title: mi.title,
      status: missing.length ? 'missing-images' : 'ok',
      missing,
      portableBundlePath: mi.portableBundlePath,
    });
  }

  return { portableBundlesById: bundlesById, validation: rows };
};
