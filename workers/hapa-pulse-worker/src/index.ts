import { Buffer } from 'node:buffer';
import { appendFile, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';

import {
  buildHapaHandoffZip,
  exportLibraryItemsToHapaZip,
  prepareForgeExportContextFromZipBytes,
  validateForgeExportContext,
  type HapaBundle,
  type LibraryItem,
} from '@hapa/hapa-port-schema';

export type PulseArtifact = {
  version: '1.0';
  createdAt: number;
  host: {
    hostname: string;
    platform: string;
    arch: string;
    release: string;
  };
  argv: string[];
};

const parseArgs = (argv: string[]) => {
  const args: Record<string, string | boolean> = {};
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

type PulseVisibility = 'local' | 'lan' | 'remote';

type PulseConfig = {
  visibility?: PulseVisibility;
  allowDomains?: string[];
  sources?: {
    urls?: string[];
  };
  selection?: {
    maxItemsPerRun?: number;
    maxDistilledItems?: number;
  };
  emit?: {
    exportZip?: boolean;
    handoffZip?: boolean;
  };
};

type PulseCandidateItem = {
  id: string;
  sourceId: string;
  url: string;
  title: string;
  publishedAt?: number;
  score: number;
  rejectedReason?: string;
};

type PulseDistilledItem = {
  id: string;
  url: string;
  title: string;
  score: number;
  bullets: string[];
  whyItMatters: string;
  nextSteps: string;
  stance: 'solo' | 'hapa' | 'both';
};

type PulseDigestJson = {
  version: '1.0';
  runId: string;
  date: string;
  createdAt: number;
  configPath: string | null;
  stats: {
    candidates: number;
    rejected: number;
    selected: number;
  };
  items: PulseDistilledItem[];
};

const ONE_PIXEL_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMB/6X8CwAAAABJRU5ErkJggg==';

const DEFAULT_ALLOW_DOMAINS = ['github.com', 'npmjs.com', 'electronjs.org', 'arxiv.org', 'docs.*'];

const isNonEmptyString = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;

const safeJsonParse = (text: string): unknown => {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
};

const loadPulseConfig = async (
  explicitPath?: string
): Promise<{ config: PulseConfig; pathUsed: string | null }> => {
  const cwd = process.cwd();
  const candidates = [
    ...(isNonEmptyString(explicitPath) ? [path.resolve(cwd, explicitPath)] : []),
    path.resolve(cwd, 'pulse.config.json'),
  ];

  for (const p of candidates) {
    try {
      const raw = await readFile(p, 'utf8');
      const parsed = safeJsonParse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return { config: parsed as PulseConfig, pathUsed: p };
      }
    } catch {
    }
  }

  return {
    config: {
      visibility: 'local',
      allowDomains: DEFAULT_ALLOW_DOMAINS,
      sources: { urls: [] },
      selection: { maxItemsPerRun: 12, maxDistilledItems: 6 },
      emit: { exportZip: true, handoffZip: false },
    },
    pathUsed: null,
  };
};

const asVisibility = (v: unknown): PulseVisibility => {
  if (v === 'lan' || v === 'remote') return v;
  return 'local';
};

const nowDateStringLocal = (nowMs: number): string => {
  const d = new Date(nowMs);
  const yyyy = String(d.getFullYear());
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

const assertValidDateString = (date: string): string => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error(`Invalid --date (expected YYYY-MM-DD): ${date}`);
  }
  return date;
};

const sleep = async (ms: number): Promise<void> => {
  await new Promise((resolve) => setTimeout(resolve, ms));
};

const domainMatchesAllowPattern = (hostname: string, pattern: string): boolean => {
  const host = hostname.toLowerCase();
  const pat = pattern.toLowerCase();

  if (!host || !pat) return false;
  if (host === pat) return true;
  if (host.endsWith(`.${pat}`)) return true;
  if (pat.startsWith('*.')) {
    const suffix = pat.slice(1);
    return host.endsWith(suffix);
  }
  if (pat.endsWith('.*')) {
    const prefix = pat.slice(0, -2);
    return host.startsWith(`${prefix}.`);
  }
  return false;
};

const isUrlAllowed = (
  url: string,
  allowDomains: string[]
): { ok: true; hostname: string } | { ok: false; reason: string } => {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return { ok: false, reason: 'invalid_url' };
  }

  if (u.protocol !== 'http:' && u.protocol !== 'https:') {
    return { ok: false, reason: `unsupported_protocol:${u.protocol}` };
  }

  const host = u.hostname.toLowerCase();
  if (!host) return { ok: false, reason: 'missing_hostname' };

  for (const pat of allowDomains) {
    if (domainMatchesAllowPattern(host, pat)) {
      return { ok: true, hostname: host };
    }
  }

  return { ok: false, reason: `domain_not_allowed:${host}` };
};

const DEFAULT_KEYWORDS = [
  'hypercore',
  'electron',
  'tarot',
  'astrology',
  'genai',
  'queue',
  'queues',
  'job',
  'jobs',
  'worker',
  'manifest',
  'sandbox',
  'veo',
];

const scoreUrl = (url: string): number => {
  const lower = url.toLowerCase();
  let score = 0;

  for (const kw of DEFAULT_KEYWORDS) {
    if (lower.includes(kw)) score += 2;
  }

  try {
    const host = new URL(url).hostname.toLowerCase();
    if (host.includes('github.com')) score += 3;
    if (host.includes('arxiv.org')) score += 3;
    if (host.includes('electronjs.org')) score += 2;
    if (host.includes('npmjs.com')) score += 2;
  } catch {
  }

  return score;
};

const titleFromUrl = (url: string): string => {
  try {
    const u = new URL(url);
    const pathParts = u.pathname.split('/').filter(Boolean);
    const tail = pathParts[pathParts.length - 1] || '';
    const cleaned = tail
      .replace(/[-_]+/g, ' ')
      .replace(/\.[a-z0-9]{1,6}$/i, '')
      .trim();
    const base = cleaned.length ? cleaned : u.hostname;
    return base.slice(0, 120);
  } catch {
    return url.slice(0, 120);
  }
};

const ingestCandidatesFromConfig = (config: PulseConfig): PulseCandidateItem[] => {
  const urls = config.sources?.urls || [];
  const max = config.selection?.maxItemsPerRun ?? 12;
  const out: PulseCandidateItem[] = [];

  for (let i = 0; i < urls.length && out.length < max; i++) {
    const url = urls[i];
    if (!isNonEmptyString(url)) continue;
    out.push({
      id: `url_${i + 1}`,
      sourceId: 'urls',
      url,
      title: titleFromUrl(url),
      score: scoreUrl(url),
    });
  }

  return out;
};

const distillItemHeuristic = (item: PulseCandidateItem): PulseDistilledItem => {
  let host = '';
  let pathname = '';
  try {
    const u = new URL(item.url);
    host = u.hostname;
    pathname = u.pathname;
  } catch {
  }

  const bullets = [
    host ? `Source: ${host}` : 'Source: unknown',
    pathname ? `Path: ${pathname}` : 'Path: /',
    'Why now: candidate surfaced by Pulse selection heuristics.',
  ];

  return {
    id: item.id,
    url: item.url,
    title: item.title,
    score: item.score,
    bullets,
    whyItMatters: 'Potentially relevant to Hapa: review, extract any reusable mechanics, and decide whether to integrate.',
    nextSteps: 'Open the source, capture 3 key insights, and add one concrete patch or experiment to the backlog.',
    stance: 'both',
  };
};

const toMarkdownDigest = (digest: PulseDigestJson): string => {
  const lines: string[] = [];
  lines.push(`# Pulse Digest — ${digest.date}`);
  lines.push('');
  lines.push(`Run: ${digest.runId}`);
  lines.push('');
  lines.push(`Selected: ${digest.stats.selected} / Candidates: ${digest.stats.candidates}`);
  lines.push('');

  for (const item of digest.items) {
    lines.push(`## ${item.title}`);
    lines.push('');
    lines.push(item.url);
    lines.push('');
    for (const b of item.bullets) {
      lines.push(`- ${b}`);
    }
    lines.push('');
    lines.push(`Why it matters: ${item.whyItMatters}`);
    lines.push('');
    lines.push(`Next steps: ${item.nextSteps}`);
    lines.push('');
  }

  return lines.join('\n');
};

const buildLibraryItemsForDigest = (digest: PulseDigestJson, visibility: PulseVisibility): LibraryItem[] => {
  const createdAt = digest.createdAt;
  const items: LibraryItem[] = [];

  for (const entry of digest.items) {
    const bundle: HapaBundle = {
      version: '1.0',
      kind: 'media',
      createdAt,
      inputs: {
        visibility,
        runId: digest.runId,
        date: digest.date,
        url: entry.url,
        title: entry.title,
      },
      steps: [
        {
          id: 'ingest',
          name: 'Ingest',
          status: 'success',
          output: {
            url: entry.url,
          },
        },
        {
          id: 'distill',
          name: 'Distill',
          status: 'success',
          output: {
            score: entry.score,
            bullets: entry.bullets,
            whyItMatters: entry.whyItMatters,
            nextSteps: entry.nextSteps,
            stance: entry.stance,
          },
        },
      ],
      assets: [
        {
          id: 'thumb',
          type: 'image',
          mimeType: 'image/png',
          dataUrl: ONE_PIXEL_PNG_DATA_URL,
        },
      ],
      outputs: {
        url: entry.url,
        score: entry.score,
        bullets: entry.bullets,
        whyItMatters: entry.whyItMatters,
        nextSteps: entry.nextSteps,
        stance: entry.stance,
      },
    };

    items.push({
      id: entry.id,
      kind: 'media',
      title: entry.title,
      subtitle: digest.date,
      createdAt,
      bundle,
    });
  }

  if (items.length === 0) {
    const bundle: HapaBundle = {
      version: '1.0',
      kind: 'media',
      createdAt,
      inputs: {
        visibility,
        runId: digest.runId,
        date: digest.date,
        title: 'Pulse Digest (empty)',
      },
      steps: [
        {
          id: 'emit',
          name: 'Emit',
          status: 'success',
          output: {
            empty: true,
          },
        },
      ],
      assets: [
        {
          id: 'thumb',
          type: 'image',
          mimeType: 'image/png',
          dataUrl: ONE_PIXEL_PNG_DATA_URL,
        },
      ],
      outputs: {
        empty: true,
      },
    };
    items.push({
      id: 'pulse_digest_empty',
      kind: 'media',
      title: `Pulse Digest — ${digest.date}`,
      subtitle: 'No selected items',
      createdAt,
      bundle,
    });
  }

  return items;
};

type PulseRunEvent = {
  type:
    | 'PULSE/RUN_STARTED'
    | 'PULSE/SOURCE_INGESTED'
    | 'PULSE/ITEM_FETCHED'
    | 'PULSE/ITEM_REJECTED'
    | 'PULSE/ITEM_SELECTED'
    | 'PULSE/DISTILLED'
    | 'PULSE/DIFF_COMPUTED'
    | 'PULSE/DIGEST_WRITTEN'
    | 'PULSE/EXPORT_BUILT'
    | 'PULSE/RUN_COMPLETED'
    | 'PULSE/RUN_FAILED';
  ts: number;
  data?: unknown;
};

const appendRunEvent = async (runSpinePath: string, event: PulseRunEvent): Promise<void> => {
  await appendFile(runSpinePath, JSON.stringify(event) + '\n', 'utf8');
};

const pathExists = async (p: string): Promise<boolean> => {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
};

const pickRunDir = async (baseOutDir: string, date: string): Promise<{ runDir: string; runId: string }> => {
  for (let n = 1; n < 100; n++) {
    const suffix = n === 1 ? '' : `-r${n}`;
    const runId = `${date}${suffix}`;
    const dir = path.join(baseOutDir, runId);
    if (!(await pathExists(dir))) {
      return { runDir: dir, runId };
    }
  }
  throw new Error(`Unable to choose run directory for ${date}`);
};

const isFlagTrue = (v: unknown): boolean => v === true || v === 'true' || v === '1';

const getArgString = (args: Record<string, string | boolean>, key: string): string | undefined => {
  const v = args[key];
  if (!isNonEmptyString(v)) return undefined;
  return v.trim();
};

const runPulseOnce = async (args: Record<string, string | boolean>, argv: string[]): Promise<string> => {
  const nowMs = Date.now();
  const date = assertValidDateString(getArgString(args, 'date') ?? nowDateStringLocal(nowMs));
  const configRes = await loadPulseConfig(getArgString(args, 'config'));
  const config = configRes.config;

  const visibility = asVisibility(config.visibility);
  const allowDomains = (config.allowDomains || DEFAULT_ALLOW_DOMAINS).filter(isNonEmptyString);

  const baseOutDir = path.resolve(process.cwd(), 'pulse_out');
  const { runDir, runId } = await pickRunDir(baseOutDir, date);
  await mkdir(runDir, { recursive: true });

  const runSpinePath = path.join(runDir, 'run.spine.jsonl');
  const digestMdPath = path.join(runDir, 'pulse_digest.md');
  const digestJsonPath = path.join(runDir, 'pulse_digest.json');
  const exportZipPath = path.join(runDir, 'pulse_forge_export.zip');
  const handoffZipPath = path.join(runDir, 'pulse_handoff.zip');

  await appendRunEvent(runSpinePath, {
    type: 'PULSE/RUN_STARTED',
    ts: Date.now(),
    data: {
      runId,
      date,
      createdAt: nowMs,
      configPath: configRes.pathUsed,
      argv,
      host: {
        hostname: os.hostname(),
        platform: os.platform(),
        arch: os.arch(),
        release: os.release(),
      },
    },
  });

  try {
    await appendRunEvent(runSpinePath, {
      type: 'PULSE/SOURCE_INGESTED',
      ts: Date.now(),
      data: {
        sourceId: 'urls',
        count: (config.sources?.urls || []).length,
      },
    });

    const candidates = ingestCandidatesFromConfig(config);

    for (const item of candidates) {
      const allow = isUrlAllowed(item.url, allowDomains);
      if (!allow.ok) {
        item.rejectedReason = allow.reason;
        await appendRunEvent(runSpinePath, {
          type: 'PULSE/ITEM_REJECTED',
          ts: Date.now(),
          data: {
            id: item.id,
            url: item.url,
            reason: allow.reason,
          },
        });
        continue;
      }

      await appendRunEvent(runSpinePath, {
        type: 'PULSE/ITEM_FETCHED',
        ts: Date.now(),
        data: {
          id: item.id,
          url: item.url,
          title: item.title,
          hostname: allow.hostname,
          ok: true,
          bytes: 0,
          note: 'fetch_disabled_placeholder',
        },
      });
    }

    const eligible = candidates.filter((c) => !c.rejectedReason);
    eligible.sort((a, b) => b.score - a.score);
    const maxDistilled = config.selection?.maxDistilledItems ?? 6;
    const selected = eligible.slice(0, Math.max(0, maxDistilled));

    for (const item of selected) {
      await appendRunEvent(runSpinePath, {
        type: 'PULSE/ITEM_SELECTED',
        ts: Date.now(),
        data: {
          id: item.id,
          url: item.url,
          title: item.title,
          score: item.score,
        },
      });
    }

    const distilled: PulseDistilledItem[] = selected.map(distillItemHeuristic);
    for (const entry of distilled) {
      await appendRunEvent(runSpinePath, {
        type: 'PULSE/DISTILLED',
        ts: Date.now(),
        data: entry,
      });
    }

    await appendRunEvent(runSpinePath, {
      type: 'PULSE/DIFF_COMPUTED',
      ts: Date.now(),
      data: {
        ok: true,
        note: 'diff_not_implemented',
      },
    });

    const digest: PulseDigestJson = {
      version: '1.0',
      runId,
      date,
      createdAt: nowMs,
      configPath: configRes.pathUsed,
      stats: {
        candidates: candidates.length,
        rejected: candidates.filter((c) => !!c.rejectedReason).length,
        selected: distilled.length,
      },
      items: distilled,
    };

    await writeFile(digestJsonPath, JSON.stringify(digest, null, 2), 'utf8');
    await writeFile(digestMdPath, toMarkdownDigest(digest), 'utf8');

    await appendRunEvent(runSpinePath, {
      type: 'PULSE/DIGEST_WRITTEN',
      ts: Date.now(),
      data: {
        md: path.basename(digestMdPath),
        json: path.basename(digestJsonPath),
      },
    });

    const libraryItems = buildLibraryItemsForDigest(digest, visibility);
    const exportBlob = await exportLibraryItemsToHapaZip(libraryItems);
    const exportBytes = new Uint8Array(await exportBlob.arrayBuffer());
    await writeFile(exportZipPath, Buffer.from(exportBytes));

    const ctx = prepareForgeExportContextFromZipBytes(exportBytes);
    const { portableBundlesById, validation } = await validateForgeExportContext(ctx);

    const shouldHandoff = isFlagTrue(args.handoff) || config.emit?.handoffZip === true;
    if (shouldHandoff) {
      try {
        const { blob } = await buildHapaHandoffZip({
          exportFiles: ctx.exportFiles,
          exportWrapPrefix: ctx.wrapPrefix,
          exportManifest: ctx.exportManifest,
          portableBundlesById,
          computeSha256: true,
        });
        await writeFile(handoffZipPath, Buffer.from(new Uint8Array(await blob.arrayBuffer())));
      } catch {
        const { blob } = await buildHapaHandoffZip({
          exportFiles: ctx.exportFiles,
          exportWrapPrefix: ctx.wrapPrefix,
          exportManifest: ctx.exportManifest,
          portableBundlesById,
          computeSha256: false,
        });
        await writeFile(handoffZipPath, Buffer.from(new Uint8Array(await blob.arrayBuffer())));
      }
    }

    await appendRunEvent(runSpinePath, {
      type: 'PULSE/EXPORT_BUILT',
      ts: Date.now(),
      data: {
        exportZip: path.basename(exportZipPath),
        handoffZip: shouldHandoff ? path.basename(handoffZipPath) : null,
        items: libraryItems.length,
        validation,
      },
    });

    await appendRunEvent(runSpinePath, {
      type: 'PULSE/RUN_COMPLETED',
      ts: Date.now(),
      data: {
        ok: true,
        runId,
        date,
      },
    });

    process.stdout.write(`${runDir}\n`);
    return runDir;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    await appendRunEvent(runSpinePath, {
      type: 'PULSE/RUN_FAILED',
      ts: Date.now(),
      data: {
        error: msg,
      },
    });
    throw err;
  }
};

const runPulseLoop = async (args: Record<string, string | boolean>, argv: string[]): Promise<never> => {
  const intervalRaw = getArgString(args, 'loopMs') ?? getArgString(args, 'intervalMs');
  const intervalMs = intervalRaw ? Number(intervalRaw) : NaN;
  const sleepMs = Number.isFinite(intervalMs) && intervalMs >= 0 ? intervalMs : 60_000;

  while (true) {
    await runPulseOnce(args, argv);
    await sleep(sleepMs);
  }
};

export async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const args = parseArgs(argv);

  const once = isFlagTrue(args.once);
  const loop = isFlagTrue(args.loop);
  if (once || loop) {
    if (loop) {
      await runPulseLoop(args, argv);
      return;
    }
    await runPulseOnce(args, argv);
    return;
  }

  const outDir = (args.outDir as string | undefined) ?? 'pulse_artifacts';
  const createdAt = Date.now();
  const filename = (args.file as string | undefined) ?? `pulse_${createdAt}.json`;

  const artifact: PulseArtifact = {
    version: '1.0',
    createdAt,
    host: {
      hostname: os.hostname(),
      platform: os.platform(),
      arch: os.arch(),
      release: os.release(),
    },
    argv,
  };

  await mkdir(outDir, { recursive: true });
  const outPath = path.join(outDir, filename);
  await writeFile(outPath, JSON.stringify(artifact, null, 2), 'utf8');

  process.stdout.write(`${outPath}\n`);
}

await main();
