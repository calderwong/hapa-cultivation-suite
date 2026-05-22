export type ResolveRoots = {
  zipPrefix?: string;
  handoffDir?: string;
  embeddedExportRoot: string;
};

export function normalizeZipPath(input: string): string {
  return input
    .replace(/\\/g, '/')
    .replace(/\/+/g, '/')
    .replace(/^\.\//, '')
    .replace(/^\/+/, '');
}

export function assertSafeZipRelativePath(input: string): string {
  const raw = String(input);
  const rawSlashes = raw.replace(/\\/g, '/');
  if (rawSlashes.startsWith('/') || /^[A-Za-z]:\//.test(rawSlashes) || rawSlashes.includes('\0')) {
    throw new Error(`Unsafe path (absolute/null): "${input}"`);
  }

  const p = normalizeZipPath(rawSlashes);
  const parts = p.split('/');
  if (parts.includes('..')) {
    throw new Error(`Unsafe path (traversal): "${input}"`);
  }
  return p;
}

export function detectZipPrefixForEmbeddedExport(
  zipEntryPaths: string[],
  embeddedExportRoot: string
): string | null {
  const exportRoot = normalizeZipPath(embeddedExportRoot);
  const needle = exportRoot + '/manifest.json';

  for (const p of zipEntryPaths) {
    const norm = normalizeZipPath(p);
    if (norm.endsWith(needle)) {
      return norm.slice(0, norm.length - needle.length);
    }
  }
  return null;
}

export function detectZipPrefixForHandoffManifest(
  zipEntryPaths: string[],
  handoffDir = 'hapa_handoff'
): string | null {
  const handoff = normalizeZipPath(handoffDir);
  const needle = handoff + '/hapa_import_manifest.json';

  for (const p of zipEntryPaths) {
    const norm = normalizeZipPath(p);
    if (norm.endsWith(needle)) {
      return norm.slice(0, norm.length - needle.length);
    }
  }
  return null;
}

export function resolveBundleAbsZipPath(bundlePath: string, roots: ResolveRoots): string {
  const zipPrefix = normalizeZipPath(roots.zipPrefix ?? '');
  const handoffDir = normalizeZipPath(roots.handoffDir ?? 'hapa_handoff');
  const exportRoot = normalizeZipPath(roots.embeddedExportRoot);

  const raw = assertSafeZipRelativePath(bundlePath);

  const handoffRoot = [zipPrefix, handoffDir].filter(Boolean).join('/') + '/';
  const exportRootAbs = handoffRoot + exportRoot + '/';

  if (raw === exportRoot || raw.startsWith(exportRoot + '/')) {
    return normalizeZipPath(handoffRoot + raw);
  }

  return normalizeZipPath(exportRootAbs + raw);
}

export function resolveExportAssetAbsZipPath(assetPath: string, roots: ResolveRoots): string {
  return resolveBundleAbsZipPath(assetPath, roots);
}

export const detectZipPrefixForExportRoot = detectZipPrefixForEmbeddedExport;

export const normalizeBundlePathForZipLookup = (bundlePath: string, embeddedExportRoot: string): string => {
  const exportRoot = normalizeZipPath(embeddedExportRoot);
  const raw = assertSafeZipRelativePath(bundlePath);

  if (raw === exportRoot) return '';
  if (raw.startsWith(exportRoot + '/')) {
    return normalizeZipPath(raw.slice((exportRoot + '/').length));
  }
  return normalizeZipPath(raw);
};

export const toZipAbsPathForExportFile = (
  zipPrefix: string,
  embeddedExportRoot: string,
  relUnderExportRoot: string
): string => {
  const prefix = normalizeZipPath(zipPrefix || '');
  const exportRoot = normalizeZipPath(embeddedExportRoot);
  const rel = assertSafeZipRelativePath(relUnderExportRoot);
  return normalizeZipPath([prefix, exportRoot, rel].filter(Boolean).join('/'));
};

export const resolveBundleZipKey = (args: {
  bundlePath: string;
  embeddedExportRoot: string;
  zipPrefix: string;
}): string => {
  return resolveBundleAbsZipPath(args.bundlePath, {
    zipPrefix: args.zipPrefix,
    handoffDir: '',
    embeddedExportRoot: args.embeddedExportRoot,
  });
};

export const resolveExportAssetZipKey = (args: {
  assetPath: string;
  embeddedExportRoot: string;
  zipPrefix: string;
}): string => {
  return resolveExportAssetAbsZipPath(args.assetPath, {
    zipPrefix: args.zipPrefix,
    handoffDir: '',
    embeddedExportRoot: args.embeddedExportRoot,
  });
};
