import React, { useState } from 'react';

import type { DeckDraft } from '../model';
import { buildCodex } from '../model';

export default function WizardPage(props: {
  draft: DeckDraft;
  setDraft: (d: DeckDraft) => void;
  onMintDeck: () => void;
}) {
  const [step, setStep] = useState(0);

  const next = () => setStep((s) => Math.min(5, s + 1));
  const back = () => setStep((s) => Math.max(0, s - 1));

  const d = props.draft;
  const set = (patch: Partial<DeckDraft>) => props.setDraft({ ...d, ...patch });

  const steps = ['Settings', 'Source', 'Birth', 'Three Songs', 'Codex', 'Mint'];

  return (
    <div className="card">
      <div className="cardHeader">
        <div className="h1">Cultivation Deck Factory</div>
        <div className="sub">Wizard → Codex → Mint → Queue</div>
        <div style={{ marginTop: 12 }} className="row">
          {steps.map((name, idx) => (
            <div key={name} className="pill" style={{ opacity: idx === step ? 1 : 0.55 }}>
              <span className="mono">{idx + 1}</span>
              <span>{name}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="cardBody">
        {step === 0 ? (
          <div className="grid2">
            <div className="field">
              <div className="label">Deck title</div>
              <input className="control" value={d.title} onChange={(e) => set({ title: e.target.value })} />
            </div>
            <div className="field">
              <div className="label">Deck size</div>
              <select
                className="control"
                value={String(d.deckSize)}
                onChange={(e) => set({ deckSize: Number(e.target.value) })}
              >
                <option value="3">3</option>
                <option value="22">22</option>
                <option value="78">78</option>
              </select>
            </div>
            <div className="field">
              <div className="label">Variants per card</div>
              <select
                className="control"
                value={String(d.variantCount)}
                onChange={(e) => set({ variantCount: Number(e.target.value) })}
              >
                <option value="1">1</option>
                <option value="3">3</option>
              </select>
            </div>
            <div className="field">
              <div className="label">Media depth</div>
              <select
                className="control"
                value={d.mediaDepth}
                onChange={(e) => set({ mediaDepth: e.target.value as DeckDraft['mediaDepth'] })}
              >
                <option value="prompts">prompts-only</option>
                <option value="images">images</option>
                <option value="videos">videos</option>
              </select>
            </div>
          </div>
        ) : null}

        {step === 1 ? (
          <div className="field">
            <div className="label">Source text</div>
            <textarea
              className="control textarea"
              value={d.sourceText}
              onChange={(e) => set({ sourceText: e.target.value })}
              placeholder="Paste raw text, interview notes, or intent."
            />
            <div className="small">This prototype does not call an LLM. Codex is deterministic.</div>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="grid2">
            <div className="field">
              <div className="label">Name</div>
              <input className="control" value={d.birthName} onChange={(e) => set({ birthName: e.target.value })} />
            </div>
            <div className="field">
              <div className="label">Birth date</div>
              <input
                className="control"
                value={d.birthDate}
                onChange={(e) => set({ birthDate: e.target.value })}
                placeholder="YYYY-MM-DD"
              />
            </div>
            <div className="field">
              <div className="label">Birth time</div>
              <input
                className="control"
                value={d.birthTime}
                onChange={(e) => set({ birthTime: e.target.value })}
                placeholder="HH:MM (optional)"
              />
            </div>
            <div className="field">
              <div className="label">Birth location</div>
              <input
                className="control"
                value={d.birthLocation}
                onChange={(e) => set({ birthLocation: e.target.value })}
              />
            </div>
          </div>
        ) : null}

        {step === 3 ? (
          <div className="grid3">
            <div className="field">
              <div className="label">Love (conviction / keep)</div>
              <textarea
                className="control textarea"
                value={d.songLove}
                onChange={(e) => set({ songLove: e.target.value })}
              />
            </div>
            <div className="field">
              <div className="label">Truth (see clearly / change)</div>
              <textarea
                className="control textarea"
                value={d.songTruth}
                onChange={(e) => set({ songTruth: e.target.value })}
              />
            </div>
            <div className="field">
              <div className="label">Seal (deck anthem seed)</div>
              <textarea
                className="control textarea"
                value={d.songSeal}
                onChange={(e) => set({ songSeal: e.target.value })}
              />
            </div>
          </div>
        ) : null}

        {step === 4 ? (
          <div className="field">
            <div className="label">Codex preview</div>
            <pre className="control mono" style={{ whiteSpace: 'pre-wrap', minHeight: 180 }}>
              {JSON.stringify(buildCodex(d), null, 2)}
            </pre>
          </div>
        ) : null}

        {step === 5 ? (
          <div className="field">
            <div className="label">Ready to mint</div>
            <div className="small">
              A deck and its jobs will be created locally in an in-memory SpineStore. You can then simulate a worker and export a
              Forge zip or Handoff zip.
            </div>
          </div>
        ) : null}

        <div className="actions">
          <button className="btn" onClick={back} disabled={step === 0}>
            Back
          </button>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            {step < 5 ? (
              <button className="btn btnPrimary" onClick={next}>
                Next
              </button>
            ) : (
              <button className="btn btnPrimary" onClick={props.onMintDeck}>
                Mint deck
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
