import {
  buildHapaHandoffZip,
  exportLibraryItemsToHapaZip,
  prepareForgeExportContextFromZipBytes,
  validateForgeExportContext,
  type HapaBundle,
  type LibraryItem,
} from '@hapa/hapa-port-schema';

import type { Card, Deck } from './model';
import { ONE_PIXEL_PNG_DATA_URL } from './model';

export function bundleForCard(deck: Deck, card: Card, variantIndex: number): HapaBundle {
  const variant = card.variants.find((v) => v.variantIndex === variantIndex);

  return {
    version: '1.0',
    kind: 'media',
    createdAt: deck.createdAt,
    inputs: {
      deckId: deck.deckId,
      deckTitle: deck.title,
      cardId: card.cardId,
      cardTitle: card.title,
      variantIndex,
      visibility: 'local',
      sourceText: deck.inputs.sourceText,
    },
    steps: [
      {
        id: 'ingest',
        name: 'Ingest',
        status: 'success',
        output: {
          hasSourceText: deck.inputs.sourceText.trim().length > 0,
        },
      },
      {
        id: 'mint',
        name: 'Mint Card',
        status: 'success',
        output: {
          deckId: deck.deckId,
          cardId: card.cardId,
          variantIndex,
        },
      },
    ],
    assets: [
      {
        id: 'thumb',
        type: 'image',
        mimeType: 'image/png',
        dataUrl: variant?.imageDataUrl || ONE_PIXEL_PNG_DATA_URL,
      },
    ],
    outputs: {
      prompt: deck.codex ? JSON.stringify(deck.codex).slice(0, 800) : undefined,
    },
  };
}

export async function exportDeckToForgeZip(deck: Deck): Promise<Blob> {
  const items: LibraryItem[] = [];
  for (const card of deck.cards) {
    for (const v of card.variants) {
      const id = `${card.cardId}__v${v.variantIndex}`;
      items.push({
        id,
        kind: 'media',
        title: `${card.title} (v${v.variantIndex + 1})`,
        subtitle: deck.title,
        createdAt: Date.now(),
        bundle: bundleForCard(deck, card, v.variantIndex),
      });
    }
  }

  return exportLibraryItemsToHapaZip(items);
}

export async function exportDeckToHandoffZip(deck: Deck): Promise<Blob> {
  const exportBlob = await exportDeckToForgeZip(deck);
  const bytes = new Uint8Array(await exportBlob.arrayBuffer());

  const ctx = prepareForgeExportContextFromZipBytes(bytes);
  const { portableBundlesById } = await validateForgeExportContext(ctx);

  const { blob } = await buildHapaHandoffZip({
    exportFiles: ctx.exportFiles,
    exportWrapPrefix: ctx.wrapPrefix,
    exportManifest: ctx.exportManifest,
    portableBundlesById,
    computeSha256: true,
  });

  return blob;
}
