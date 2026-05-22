#!/usr/bin/env node
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import * as path from 'node:path';

import {
  buildHapaHandoffZip,
  exportLibraryItemsToHapaZip,
  prepareForgeExportContextFromZipBytes,
  validateForgeExportContext,
  type LibraryItem,
} from './index.js';

type Args = Record<string, string | boolean>;

const parseArgs = (argv: string[]): Args => {
  const args: Args = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a) continue;
    if (!a.startsWith('--')) continue;

    const [k, rawV] = a.slice(2).split('=', 2);
    if (!k) continue;

    if (rawV !== undefined) {
      args[k] = rawV;
      continue;
    }

    const next = argv[i + 1];
    if (next && !next.startsWith('--')) {
      args[k] = next;
      i++;
      continue;
    }

    args[k] = true;
  }
  return args;
};

const requireString = (args: Args, key: string): string => {
  const v = args[key];
  if (typeof v !== 'string' || v.length === 0) {
    throw new Error(`Missing required --${key}`);
  }
  return v;
};

const readZipBytes = async (inPath: string): Promise<Uint8Array> => {
  const buf = await readFile(inPath);
  return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
};

const writeBlobToFile = async (blob: Blob, outPath: string): Promise<void> => {
  await mkdir(path.dirname(outPath), { recursive: true });
  const bytes = new Uint8Array(await blob.arrayBuffer());
  await writeFile(outPath, bytes);
};

export async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const cmd = argv[0] || '';
  const args = parseArgs(argv.slice(1));

  if (args.help === true || cmd === '' || cmd === 'help') {
    process.stdout.write(
      [
        'hapa-port (hapa-port-schema)',
        '',
        'Commands:',
        '  export --items <items.json> --out <forge.zip>',
        '  validate-forge --in <forge.zip>',
        '  forge-to-handoff --in <forge.zip> --out <handoff.zip> [--computeSha256]',
        '',
      ].join('\n')
    );
    return;
  }

  if (cmd === 'export') {
    const itemsPath = requireString(args, 'items');
    const outPath = requireString(args, 'out');

    const raw = await readFile(itemsPath, 'utf8');
    const items = JSON.parse(raw) as LibraryItem[];

    const forgeBlob = await exportLibraryItemsToHapaZip(items);
    await writeBlobToFile(forgeBlob, outPath);

    process.stdout.write(JSON.stringify({ ok: true, outPath }, null, 2) + '\n');
    return;
  }

  if (cmd === 'validate-forge') {
    const inPath = requireString(args, 'in');

    const forgeBytes = await readZipBytes(inPath);
    const ctx = prepareForgeExportContextFromZipBytes(forgeBytes);
    const { portableBundlesById, validation } = await validateForgeExportContext(ctx);

    process.stdout.write(
      JSON.stringify(
        {
          ok: true,
          wrapPrefix: ctx.wrapPrefix,
          exportManifest: ctx.exportManifest,
          validation,
          portableBundlesById,
        },
        null,
        2
      ) + '\n'
    );
    return;
  }

  if (cmd === 'forge-to-handoff') {
    const inPath = requireString(args, 'in');
    const outPath = requireString(args, 'out');
    const computeSha256 = args.computeSha256 === true || args.computeSha256 === 'true';

    const forgeBytes = await readZipBytes(inPath);
    const ctx = prepareForgeExportContextFromZipBytes(forgeBytes);
    const { portableBundlesById, validation } = await validateForgeExportContext(ctx);

    const handoff = await buildHapaHandoffZip({
      exportFiles: ctx.exportFiles,
      exportWrapPrefix: ctx.wrapPrefix,
      exportManifest: ctx.exportManifest,
      portableBundlesById,
      computeSha256,
    });

    await writeBlobToFile(handoff.blob, outPath);

    process.stdout.write(
      JSON.stringify({ ok: true, outPath, validation, manifest: handoff.manifest }, null, 2) + '\n'
    );
    return;
  }

  throw new Error(`Unknown command: ${cmd}`);
}

await main();
