import React from 'react';

import type { Deck } from '../model';

export default function DeckPage(props: {
  deck: Deck | null;
  decks: Deck[];
  setActiveDeckId: (id: string) => void;
}) {
  if (!props.deck) {
    return (
      <div className="card">
        <div className="cardHeader">
          <div className="h1">Deck</div>
          <div className="sub">No active deck selected.</div>
        </div>
        <div className="cardBody">
          <div className="small">Pick a deck from Queue.</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
            {props.decks.map((d) => (
              <button key={d.deckId} className="btn" style={{ textAlign: 'left' }} onClick={() => props.setActiveDeckId(d.deckId)}>
                <div className="mono">{d.title}</div>
                <div className="small mono">{d.deckId}</div>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const d = props.deck;

  return (
    <div className="grid2">
      <div className="card">
        <div className="cardHeader">
          <div className="h1">Deck details</div>
          <div className="sub">{d.title}</div>
        </div>
        <div className="cardBody">
          <div className="row" style={{ flexWrap: 'wrap' }}>
            <div className="pill">
              <span className="mono">deckId</span>
              <span className="mono">{d.deckId}</span>
            </div>
            <div className="pill">
              <span className="mono">size</span>
              <span className="mono">{d.deckSize}</span>
            </div>
            <div className="pill">
              <span className="mono">variants</span>
              <span className="mono">{d.variantCount}</span>
            </div>
            <div className="pill">
              <span className="mono">media</span>
              <span className="mono">{d.mediaDepth}</span>
            </div>
          </div>

          <div style={{ marginTop: 14 }} className="field">
            <div className="label">Source text</div>
            <pre className="control mono" style={{ whiteSpace: 'pre-wrap', minHeight: 120 }}>
              {d.inputs.sourceText || '(empty)'}
            </pre>
          </div>

          <div style={{ marginTop: 14 }} className="field">
            <div className="label">Codex</div>
            <pre className="control mono" style={{ whiteSpace: 'pre-wrap', minHeight: 180 }}>
              {JSON.stringify(d.codex || {}, null, 2)}
            </pre>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="cardHeader">
          <div className="h1">Cards</div>
          <div className="sub">Variants with placeholder images (after job completion)</div>
        </div>
        <div className="cardBody">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {d.cards.map((c) => (
              <div key={c.cardId} className="card" style={{ padding: 14, background: 'rgba(0,0,0,0.18)' }}>
                <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
                  <div>
                    <div className="mono">{c.title}</div>
                    <div className="small mono">{c.cardId}</div>
                  </div>
                  <div className="pill">
                    <span className="mono">policy</span>
                    <span className="mono">{c.genPolicy.enabled ? 'enabled' : 'disabled'}</span>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 10, marginTop: 10, flexWrap: 'wrap' }}>
                  {c.variants.map((v) => (
                    <div key={v.variantIndex} className="pill" style={{ gap: 10 }}>
                      <span className="mono">v{v.variantIndex}</span>
                      {v.imageDataUrl ? (
                        <img
                          src={v.imageDataUrl}
                          alt={`variant ${v.variantIndex}`}
                          width={28}
                          height={28}
                          style={{ borderRadius: 8, border: '1px solid rgba(255,255,255,0.18)' }}
                        />
                      ) : (
                        <span className="small">(pending)</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
