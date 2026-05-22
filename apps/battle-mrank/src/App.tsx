import React, { useMemo, useState } from 'react';
import { Link, Route, Routes } from 'react-router-dom';

import {
  buildHapaHandoffZip,
  prepareForgeExportContextFromZipBytes,
  validateForgeExportContext,
  type ValidationRow,
} from '@hapa/hapa-port-schema';

type ImportState =
  | { status: 'idle' }
  | { status: 'loading'; filename: string }
  | {
      status: 'ready';
      filename: string;
      wrapPrefix: string;
      validation: ValidationRow[];
      portableBundlesByIdCount: number;
    }
  | { status: 'error'; filename?: string; error: string };

const downloadBlob = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
};

const readFileAsBytes = async (file: File): Promise<Uint8Array> => {
  const buf = await file.arrayBuffer();
  return new Uint8Array(buf);
};

export default function App() {
  const [importState, setImportState] = useState<ImportState>({ status: 'idle' });
  const [lastContext, setLastContext] = useState<
    | null
    | {
        exportFiles: Record<string, Uint8Array>;
        exportWrapPrefix: string;
        exportManifest: any;
        portableBundlesById: Record<string, any>;
      }
  >(null);

  const summary = useMemo(() => {
    if (importState.status !== 'ready') return null;
    const ok = importState.validation.filter((r) => r.status === 'ok').length;
    const missing = importState.validation.filter((r) => r.status !== 'ok').length;
    return { ok, missing, total: importState.validation.length };
  }, [importState]);

  const onPickZip: React.ChangeEventHandler<HTMLInputElement> = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImportState({ status: 'loading', filename: file.name });
    try {
      const bytes = await readFileAsBytes(file);
      const ctx = prepareForgeExportContextFromZipBytes(bytes);
      const { portableBundlesById, validation } = await validateForgeExportContext(ctx);

      setLastContext({
        exportFiles: ctx.exportFiles,
        exportWrapPrefix: ctx.wrapPrefix,
        exportManifest: ctx.exportManifest,
        portableBundlesById,
      });

      const count = Object.values(portableBundlesById).filter(Boolean).length;
      setImportState({
        status: 'ready',
        filename: file.name,
        wrapPrefix: ctx.wrapPrefix,
        validation,
        portableBundlesByIdCount: count,
      });
    } catch (err: any) {
      setLastContext(null);
      setImportState({
        status: 'error',
        filename: file.name,
        error: err?.message || String(err),
      });
    }
  };

  const onDownloadHandoff = async () => {
    if (!lastContext) return;

    const { blob } = await buildHapaHandoffZip({
      exportFiles: lastContext.exportFiles,
      exportWrapPrefix: lastContext.exportWrapPrefix,
      exportManifest: lastContext.exportManifest,
      portableBundlesById: lastContext.portableBundlesById,
      computeSha256: true,
    });

    downloadBlob(blob, 'hapa_handoff.zip');
  };

  return (
    <div className="container">
      <div className="row" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <div className="row" style={{ alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div className="pill">
            <span className="mono">Battle m-Rank Arena</span>
            <span className="kbd">local</span>
          </div>
          <div className="pill">
            <span className="mono">option tree</span>
            <span className="mono">fast + modular</span>
          </div>
        </div>

        <div className="row" style={{ alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <Link className="pill" to="/">
            Arena
          </Link>
          <Link className="pill" to="/import">
            Manual import
          </Link>
        </div>
      </div>

      <div style={{ marginTop: 18 }}>
        <Routes>
          <Route
            path="/"
            element={
              <div className="grid2">
                <div className="card">
                  <div className="cardHeader">
                    <div className="h1">Arena</div>
                    <div className="sub">Matchmaking + simulation scaffold</div>
                  </div>
                  <div className="cardBody">
                    <div className="small">
                      This capsule is a placeholder for ship decks, matchmaking, and space battle simulation.
                    </div>
                    <div style={{ marginTop: 14 }} className="row" />
                    <div className="pill">
                      <span className="mono">mode</span>
                      <span className="mono">reuse AstraForge (fast)</span>
                    </div>
                    <div className="pill" style={{ marginLeft: 8 }}>
                      <span className="mono">mode</span>
                      <span className="mono">call AstraForge worker (modular)</span>
                    </div>
                    <div style={{ marginTop: 14 }} className="small">
                      For now we focus on the stable manual import/export pipeline using the Forge export schema.
                    </div>
                  </div>
                </div>

                <div className="card">
                  <div className="cardHeader">
                    <div className="h1">Next</div>
                    <div className="sub">What this capsule will grow into</div>
                  </div>
                  <div className="cardBody">
                    <div className="small">- Fleet deck minting</div>
                    <div className="small">- Hapa Card per ship (spines + media)</div>
                    <div className="small">- Arena queue + worker claiming</div>
                    <div className="small">- Manual import of exports/handoffs</div>
                  </div>
                </div>
              </div>
            }
          />

          <Route
            path="/import"
            element={
              <div className="grid2">
                <div className="card">
                  <div className="cardHeader">
                    <div className="h1">Manual import</div>
                    <div className="sub">Upload a Forge export zip and validate it</div>
                  </div>
                  <div className="cardBody">
                    <div className="field">
                      <div className="label">Forge export zip</div>
                      <input className="control" type="file" accept=".zip" onChange={onPickZip} />
                    </div>

                    <div style={{ marginTop: 12 }}>
                      {importState.status === 'idle' ? (
                        <div className="small">Pick a `hapa_forge_export` zip to inspect and convert.</div>
                      ) : null}

                      {importState.status === 'loading' ? (
                        <div className="pill">
                          <span className="mono">loading</span>
                          <span className="mono">{importState.filename}</span>
                        </div>
                      ) : null}

                      {importState.status === 'error' ? (
                        <div className="card" style={{ padding: 14, borderColor: 'rgba(251, 113, 133, 0.35)' }}>
                          <div className="mono">error</div>
                          <div className="small mono" style={{ marginTop: 6 }}>
                            {importState.error}
                          </div>
                        </div>
                      ) : null}

                      {importState.status === 'ready' ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                          <div className="pill">
                            <span className="mono">wrapPrefix</span>
                            <span className="mono">{importState.wrapPrefix || '(none)'}</span>
                          </div>
                          <div className="pill">
                            <span className="mono">bundles parsed</span>
                            <span className="mono">{importState.portableBundlesByIdCount}</span>
                          </div>
                          {summary ? (
                            <div className="pill">
                              <span className="mono">items</span>
                              <span className="mono">
                                {summary.ok}/{summary.total} ok
                              </span>
                            </div>
                          ) : null}

                          <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
                            <button className="btn" onClick={() => setImportState({ status: 'idle' })}>
                              Reset
                            </button>
                            <button className="btn btnPrimary" onClick={() => void onDownloadHandoff()}>
                              Download handoff zip
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  </div>
                </div>

                <div className="card">
                  <div className="cardHeader">
                    <div className="h1">Validation</div>
                    <div className="sub">Per-item status</div>
                  </div>
                  <div className="cardBody">
                    {importState.status !== 'ready' ? (
                      <div className="small">Upload a zip to see validation rows.</div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {importState.validation.map((row) => {
                          const ok = row.status === 'ok';
                          const borderColor = ok
                            ? 'rgba(76, 194, 255, 0.28)'
                            : 'rgba(251, 113, 133, 0.28)';

                          return (
                            <div
                              key={row.id}
                              className="card"
                              style={{ padding: 14, background: 'rgba(0,0,0,0.18)', borderColor }}
                            >
                              <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                                <div>
                                  <div className="mono">{row.title}</div>
                                  <div className="small mono">{row.id}</div>
                                </div>
                                <div className="pill" style={{ borderColor }}>
                                  <span className="mono">{row.status}</span>
                                </div>
                              </div>
                              {row.missing.length ? (
                                <div className="small mono" style={{ marginTop: 10 }}>
                                  missing: {row.missing.slice(0, 4).join(', ')}
                                  {row.missing.length > 4 ? ` (+${row.missing.length - 4})` : ''}
                                </div>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            }
          />
        </Routes>
      </div>
    </div>
  );
}
