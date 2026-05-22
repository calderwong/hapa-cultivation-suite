export type Visibility = 'local' | 'lan' | 'remote';

export type GenPolicy = {
  enabled: boolean;
  visibility: Visibility;
  priority: number;
};

export type CardVariant = {
  variantIndex: number;
  imageDataUrl?: string;
};

export type Card = {
  cardId: string;
  title: string;
  genPolicy: GenPolicy;
  variants: CardVariant[];
};

export type Deck = {
  deckId: string;
  title: string;
  createdAt: number;
  deckSize: number;
  variantCount: number;
  mediaDepth: 'prompts' | 'images' | 'videos';
  inputs: {
    sourceText: string;
    birth: {
      name?: string;
      date?: string;
      time?: string;
      location?: string;
    };
    songs: {
      love: string;
      truth: string;
      seal: string;
    };
  };
  codex?: Record<string, any>;
  cards: Card[];
};

export type JobKind = 'BACK' | 'FRAME' | 'CARD_ART';

export type JobSpec = {
  kind: JobKind;
  deckId: string;
  cardId?: string;
  variantIndex?: number;
  deps: string[];
};

export type Job = {
  jobId: string;
  spineId: string;
  createdAt: number;
  spec: JobSpec;
};

export type DeckDraft = {
  title: string;
  deckSize: number;
  variantCount: number;
  mediaDepth: Deck['mediaDepth'];
  sourceText: string;
  birthName: string;
  birthDate: string;
  birthTime: string;
  birthLocation: string;
  songLove: string;
  songTruth: string;
  songSeal: string;
};

export const DEFAULT_DRAFT: DeckDraft = {
  title: 'Cultivation Deck',
  deckSize: 3,
  variantCount: 1,
  mediaDepth: 'images',
  sourceText: '',
  birthName: '',
  birthDate: '',
  birthTime: '',
  birthLocation: '',
  songLove: '',
  songTruth: '',
  songSeal: '',
};

export const ONE_PIXEL_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMB/6X8CwAAAABJRU5ErkJggg==';

export const randomId = (prefix: string) => {
  const rnd = Math.random().toString(16).slice(2);
  return `${prefix}_${Date.now().toString(16)}_${rnd}`;
};

export const downloadBlob = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
};

export const downloadJson = (obj: unknown, filename: string) => {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
  downloadBlob(blob, filename);
};

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

export function buildCodex(d: DeckDraft): Record<string, any> {
  const createdAt = Date.now();
  const seed = `${d.title}::${d.deckSize}::${d.variantCount}::${d.songSeal}`;
  const hash = seed
    .split('')
    .reduce((acc, ch) => ((acc << 5) - acc + ch.charCodeAt(0)) | 0, 0)
    .toString(16);

  return {
    version: '1.0',
    createdAt,
    deck: {
      title: d.title,
      deckSize: d.deckSize,
      variantCount: d.variantCount,
      mediaDepth: d.mediaDepth,
    },
    inputs: {
      sourceText: d.sourceText,
      birth: {
        name: d.birthName || undefined,
        date: d.birthDate || undefined,
        time: d.birthTime || undefined,
        location: d.birthLocation || undefined,
      },
      threeSongs: {
        love: d.songLove,
        truth: d.songTruth,
        seal: d.songSeal,
      },
    },
    signature: {
      seed,
      hash,
    },
  };
}

export function buildDeckFromDraft(d: DeckDraft): Deck {
  const deckId = randomId('deck');
  const createdAt = Date.now();

  const cards: Card[] = [];
  for (let i = 0; i < d.deckSize; i++) {
    const cardId = randomId('card');
    const variants: CardVariant[] = [];
    for (let v = 0; v < d.variantCount; v++) {
      variants.push({ variantIndex: v });
    }
    cards.push({
      cardId,
      title: `Card ${i + 1}`,
      genPolicy: { enabled: true, visibility: 'local', priority: 0 },
      variants,
    });
  }

  return {
    deckId,
    title: d.title,
    createdAt,
    deckSize: d.deckSize,
    variantCount: d.variantCount,
    mediaDepth: d.mediaDepth,
    inputs: {
      sourceText: d.sourceText,
      birth: {
        name: d.birthName || undefined,
        date: d.birthDate || undefined,
        time: d.birthTime || undefined,
        location: d.birthLocation || undefined,
      },
      songs: {
        love: d.songLove,
        truth: d.songTruth,
        seal: d.songSeal,
      },
    },
    cards,
  };
}

export function buildJobSpecsForDeck(deck: Deck): Array<{ jobId: string; spec: JobSpec }> {
  const backJobIds = Array.from({ length: 3 }).map(() => randomId('job_back'));
  const frameJobIds = Array.from({ length: 3 }).map(() => randomId('job_frame'));

  const jobSpecs: Array<{ jobId: string; spec: JobSpec }> = [];

  for (const jobId of backJobIds) {
    jobSpecs.push({
      jobId,
      spec: { kind: 'BACK', deckId: deck.deckId, deps: [] },
    });
  }

  for (const jobId of frameJobIds) {
    jobSpecs.push({
      jobId,
      spec: { kind: 'FRAME', deckId: deck.deckId, deps: [...backJobIds] },
    });
  }

  for (const card of deck.cards) {
    for (const v of card.variants) {
      const jobId = randomId('job_card');
      jobSpecs.push({
        jobId,
        spec: {
          kind: 'CARD_ART',
          deckId: deck.deckId,
          cardId: card.cardId,
          variantIndex: v.variantIndex,
          deps: [...frameJobIds],
        },
      });
    }
  }

  return jobSpecs;
}
