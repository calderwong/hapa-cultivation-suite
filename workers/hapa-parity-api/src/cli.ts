#!/usr/bin/env node
import { startServer } from './index.js';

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

const optionalNumber = (args: Args, key: string): number | undefined => {
  const v = args[key];
  if (v === undefined) return undefined;
  if (typeof v !== 'string' || v.length === 0) {
    throw new Error(`Invalid --${key}`);
  }
  const n = Number(v);
  if (!Number.isFinite(n)) {
    throw new Error(`Invalid --${key}`);
  }
  return n;
};

const writeJson = (value: unknown): void => {
  process.stdout.write(JSON.stringify(value, null, 2) + '\n');
};

export async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const args = parseArgs(argv);

  if (args.help === true) {
    process.stdout.write(
      [
        'hapa-parity-api',
        '',
        'Usage:',
        '  hapa-parity-api [--host <host>] [--port <port>]',
        '',
      ].join('\n')
    );
    return;
  }

  const host = typeof args.host === 'string' && args.host.length > 0 ? args.host : '127.0.0.1';
  const port = optionalNumber(args, 'port') ?? 8787;

  const instance = await startServer({ host, port });

  const onSignal = async () => {
    try {
      await instance.close();
    } finally {
      process.exit(0);
    }
  };

  process.on('SIGINT', onSignal);
  process.on('SIGTERM', onSignal);

  writeJson({ ok: true, url: instance.url });
}

try {
  await main();
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  writeJson({ ok: false, error: message });
  process.exitCode = 1;
}
