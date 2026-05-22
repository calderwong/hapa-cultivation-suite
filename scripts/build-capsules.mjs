import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, readdir, stat, writeFile, mkdir } from 'node:fs/promises';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

import { strToU8, unzipSync, zipSync } from 'fflate';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');

const APPS = [
  {
    workspace: '@hapa/mimis-garden',
    appId: 'mimis-garden',
    displayName: "Mimi's Garden",
    description: 'Cultivation deck minting + orchestration UI capsule (offline prototype).',
    requestFramePermissions: [],
  },
  {
    workspace: '@hapa/battle-mrank',
    appId: 'battle-mrank',
    displayName: 'Battle m-Rank Arena',
    description: 'Deck-vs-deck arena scaffold + manual import pipeline capsule (offline prototype).',
    requestFramePermissions: [],
  },
];

const toPosixPath = (p) => p.split(path.sep).join('/');

const parseArgs = (argv) => {
  const args = {};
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

const run = (cmd, cmdArgs, cwd) => {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, cmdArgs, {
      cwd,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: process.env,
    });

    let stdout = '';
    let stderr = '';

    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');

    child.stdout.on('data', (d) => {
      stdout += d;
    });
    child.stderr.on('data', (d) => {
      stderr += d;
    });

    child.on('error', reject);
    child.on('close', (code) => {
      resolve({ code: code ?? 0, stdout, stderr });
    });
  });
};

const readJson = async (filePath) => {
  const raw = await readFile(filePath, 'utf8');
  return JSON.parse(raw);
};

const listFilesRecursive = async (rootDir) => {
  const out = [];

  const walk = async (dir) => {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const ent of entries) {
      const abs = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        await walk(abs);
      } else if (ent.isFile()) {
        out.push(abs);
      }
    }
  };

  await walk(rootDir);
  out.sort((a, b) => a.localeCompare(b));
  return out;
};

const sha256Hex = (bytes) => {
  return createHash('sha256').update(bytes).digest('hex');
};

const buildHashManifest = (files) => {
  const paths = Object.keys(files).sort((a, b) => a.localeCompare(b));
  const entries = paths.map((p) => {
    const b = files[p];
    return { path: p, bytes: b.length, sha256: sha256Hex(b) };
  });

  const manifest = {
    version: '1.0',
    algorithm: 'sha256',
    files: entries,
  };

  const manifestBytes = strToU8(JSON.stringify(manifest, null, 2) + '\n');
  const fingerprint = sha256Hex(manifestBytes);
  return { manifestBytes, fingerprint };
};

const safeJsonParse = (text) => {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
};

const validateCapsuleZipBytes = (zipBytes) => {
  const files = unzipSync(zipBytes);
  const keys = Object.keys(files);

  const missing = [];
  const required = ['metadata.json', 'manifest.json', 'INSTALL.md', 'VALIDATE.md', 'ROLLBACK.md'];
  for (const k of required) {
    if (!files[k]) missing.push(k);
  }
  if (!keys.some((k) => k.startsWith('dist/'))) missing.push('dist/');

  let entrypoint = null;
  const manifestBytes = files['manifest.json'];
  if (manifestBytes) {
    const parsed = safeJsonParse(Buffer.from(manifestBytes).toString('utf8'));
    if (parsed.ok && typeof parsed.value?.entrypoint === 'string' && parsed.value.entrypoint.length > 0) {
      entrypoint = parsed.value.entrypoint;
      if (!files[entrypoint]) missing.push(entrypoint);
    }
  }

  const hashManifestBytes = files['hash_manifest.json'];
  let fingerprint = null;
  let hashManifestOk = null;
  const hashManifestErrors = [];

  if (hashManifestBytes) {
    fingerprint = sha256Hex(hashManifestBytes);

    const parsed = safeJsonParse(Buffer.from(hashManifestBytes).toString('utf8'));
    if (!parsed.ok) {
      hashManifestOk = false;
      hashManifestErrors.push(`Malformed hash_manifest.json: ${parsed.error}`);
    } else {
      const v = parsed.value;
      if (!v || typeof v !== 'object' || v.version !== '1.0' || v.algorithm !== 'sha256' || !Array.isArray(v.files)) {
        hashManifestOk = false;
        hashManifestErrors.push('hash_manifest.json is not a valid capsule hash manifest');
      } else {
        hashManifestOk = true;
        const seen = new Set();
        for (const row of v.files) {
          const p = row?.path;
          const expected = row?.sha256;
          if (typeof p !== 'string' || p.length === 0) {
            hashManifestOk = false;
            hashManifestErrors.push('hash manifest contains a row with invalid path');
            continue;
          }
          if (p === 'hash_manifest.json') {
            hashManifestOk = false;
            hashManifestErrors.push('hash manifest must not include hash_manifest.json');
            continue;
          }
          if (seen.has(p)) {
            hashManifestOk = false;
            hashManifestErrors.push(`hash manifest contains duplicate path: ${p}`);
            continue;
          }
          seen.add(p);
          const fileBytes = files[p];
          if (!fileBytes) {
            hashManifestOk = false;
            hashManifestErrors.push(`hash manifest references missing file: ${p}`);
            continue;
          }
          const actual = sha256Hex(fileBytes);
          if (typeof expected !== 'string' || expected.length === 0 || actual !== expected) {
            hashManifestOk = false;
            hashManifestErrors.push(`hash mismatch: ${p}`);
          }
        }
      }
    }
  }

  if (!fingerprint) {
    const withoutHashManifest = { ...files };
    delete withoutHashManifest['hash_manifest.json'];
    fingerprint = buildHashManifest(withoutHashManifest).fingerprint;
  }

  const zipSha256 = sha256Hex(zipBytes);
  const ok = missing.length === 0 && hashManifestOk !== false;

  return {
    ok,
    missing,
    entrypoint,
    fileCount: keys.length,
    fingerprint,
    zipSha256,
    hashManifestOk,
    hashManifestErrors,
  };
};

const buildMetadataJson = (app, version) => {
  return {
    formatVersion: '1.0',
    id: app.appId,
    name: app.displayName,
    version,
    description: app.description,
    requestFramePermissions: app.requestFramePermissions,
  };
};

const buildManifestJson = (app, version) => {
  return {
    manifestVersion: '1.0',
    id: app.appId,
    name: app.displayName,
    version,
    type: 'web',
    entrypoint: 'dist/index.html',
    routing: {
      mode: 'hash',
    },
    build: {
      tool: 'vite',
      base: './',
    },
  };
};

const buildInstallMd = (app) => {
  return [
    `# Install — ${app.displayName}`,
    '',
    'This capsule is a **file:// compatible** static web app bundle.',
    '',
    '## Run (standalone)',
    '',
    '1) Unzip this capsule into a folder.',
    '2) Open `dist/index.html` in a browser.',
    '',
    '## Notes',
    '',
    '- Routing uses hash URLs (e.g. `#/queue`) so it works under `file://`.',
    '- This prototype runs fully offline.',
    '',
  ].join('\n');
};

const buildValidateMd = (app) => {
  return [
    `# Validate — ${app.displayName}`,
    '',
    '## Minimal checks',
    '',
    '- Confirm the zip contains:',
    '  - `dist/`',
    '  - `metadata.json`',
    '  - `manifest.json`',
    '  - `INSTALL.md`',
    '  - `VALIDATE.md`',
    '  - `ROLLBACK.md`',
    '',
    '- Open `dist/index.html` in a browser and confirm it loads.',
    '',
  ].join('\n');
};

const buildRollbackMd = (app) => {
  return [
    `# Rollback — ${app.displayName}`,
    '',
    'This capsule is a standalone zip bundle.',
    '',
    '## Rollback procedure',
    '',
    '1) Close any tabs/windows using the capsule.',
    '2) Delete the extracted folder.',
    '',
  ].join('\n');
};

const buildCapsuleZip = async ({ app, outDir }) => {
  const appDir = path.join(repoRoot, 'apps', app.appId);
  const pkg = await readJson(path.join(appDir, 'package.json'));
  const version = typeof pkg?.version === 'string' && pkg.version.length > 0 ? pkg.version : '0.0.0';

  const distDir = path.join(appDir, 'dist');
  const st = await stat(distDir).catch(() => null);
  if (!st || !st.isDirectory()) {
    throw new Error(`Missing dist directory for ${app.appId}; run build first.`);
  }

  const files = {};

  files['metadata.json'] = strToU8(JSON.stringify(buildMetadataJson(app, version), null, 2) + '\n');
  files['manifest.json'] = strToU8(JSON.stringify(buildManifestJson(app, version), null, 2) + '\n');
  files['INSTALL.md'] = strToU8(buildInstallMd(app));
  files['VALIDATE.md'] = strToU8(buildValidateMd(app));
  files['ROLLBACK.md'] = strToU8(buildRollbackMd(app));

  const distFiles = await listFilesRecursive(distDir);
  for (const abs of distFiles) {
    const rel = path.relative(appDir, abs);
    const zipPath = toPosixPath(rel);
    const buf = await readFile(abs);
    files[zipPath] = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }

  const { manifestBytes, fingerprint } = buildHashManifest(files);
  files['hash_manifest.json'] = manifestBytes;

  const zipped = zipSync(files, { level: 0, mtime: 0 });
  const zipSha256 = sha256Hex(zipped);

  await mkdir(outDir, { recursive: true });
  const outPath = path.join(outDir, `${app.appId}__${version}__capsule.zip`);
  await writeFile(outPath, zipped);

  return {
    appId: app.appId,
    version,
    outPath,
    fileCount: Object.keys(files).length,
    fingerprint,
    zipSha256,
  };
};

export async function main() {
  const argv = process.argv.slice(2);
  const cmd = argv[0] && !argv[0].startsWith('--') ? argv[0] : 'build';
  const args = parseArgs(cmd === 'build' ? argv : argv.slice(1));
  const outDir = path.resolve(repoRoot, typeof args.outDir === 'string' ? args.outDir : 'capsules');
  const skipBuild = args.skipBuild === true || args['skip-build'] === true || args.noBuild === true || args['no-build'] === true;

  if (cmd === 'validate') {
    const inPath = typeof args.in === 'string' ? args.in : null;
    const inDir = typeof args.inDir === 'string' ? args.inDir : typeof args['in-dir'] === 'string' ? args['in-dir'] : null;

    const results = [];
    if (inPath) {
      const abs = path.resolve(repoRoot, inPath);
      const buf = await readFile(abs);
      results.push({ inPath: toPosixPath(path.relative(repoRoot, abs)), ...validateCapsuleZipBytes(buf) });
    } else if (inDir) {
      const absDir = path.resolve(repoRoot, inDir);
      const entries = await readdir(absDir, { withFileTypes: true });
      for (const ent of entries) {
        if (!ent.isFile()) continue;
        if (!ent.name.endsWith('.zip')) continue;
        const abs = path.join(absDir, ent.name);
        const buf = await readFile(abs);
        results.push({ inPath: toPosixPath(path.relative(repoRoot, abs)), ...validateCapsuleZipBytes(buf) });
      }
    } else {
      throw new Error('validate requires --in <zip> or --inDir <dir>');
    }

    process.stdout.write(JSON.stringify({ ok: results.every((r) => r.ok), results }, null, 2) + '\n');
    return;
  }

  if (!skipBuild) {
    for (const app of APPS) {
      const res = await run('npm', ['--workspace', app.workspace, 'run', 'build'], repoRoot);
      if (res.code !== 0) {
        const message = [
          `Build failed for ${app.workspace}`,
          '',
          res.stdout.trim(),
          res.stderr.trim(),
        ]
          .filter(Boolean)
          .join('\n');
        throw new Error(message);
      }
    }
  }

  const capsules = [];
  for (const app of APPS) {
    capsules.push(await buildCapsuleZip({ app, outDir }));
  }

  process.stdout.write(
    JSON.stringify(
      {
        ok: true,
        outDir: toPosixPath(path.relative(repoRoot, outDir) || '.'),
        capsules,
      },
      null,
      2
    ) + '\n'
  );
}

try {
  await main();
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  process.stdout.write(JSON.stringify({ ok: false, error: message }, null, 2) + '\n');
  process.exitCode = 1;
}
