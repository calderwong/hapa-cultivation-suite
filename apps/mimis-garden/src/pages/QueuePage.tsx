import React from 'react';

import type { JobState } from '@hapa/spine-protocol';

import type { Deck, Job } from '../model';

function statusColor(status: JobState['status']): string {
  if (status === 'completed') return 'rgba(76, 194, 255, 0.65)';
  if (status === 'failed') return 'rgba(251, 113, 133, 0.75)';
  if (status === 'paused') return 'rgba(229, 231, 235, 0.35)';
  if (status === 'claimed' || status === 'running') return 'rgba(168, 85, 247, 0.55)';
  return 'rgba(229, 231, 235, 0.22)';
}

export default function QueuePage(props: {
  decks: Deck[];
  activeDeckId: string | null;
  setActiveDeckId: (id: string) => void;
  jobs: Job[];
  getJobState: (job: Job) => JobState;
  workerRunning: boolean;
  setWorkerRunning: (v: boolean) => void;
  onExportDeckJson: () => void;
  onExportForgeZip: () => Promise<void>;
  onExportHandoffZip: () => Promise<void>;
  onPauseJob: (jobId: string) => Promise<void>;
  onResumeJob: (jobId: string) => Promise<void>;
  onReplayJob: (jobId: string) => Promise<void>;
}) {
  return (
    <div className="grid2">
      <div className="card">
        <div className="cardHeader">
          <div className="h1">Decks</div>
          <div className="sub">Select an active deck to view its job queue.</div>
        </div>
        <div className="cardBody">
          {props.decks.length === 0 ? (
            <div className="small">No decks yet. Go to Wizard and mint one.</div>
          ) : null}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {props.decks.map((d) => {
              const active = d.deckId === props.activeDeckId;
              return (
                <button
                  key={d.deckId}
                  className={active ? 'btn btnPrimary' : 'btn'}
                  style={{ textAlign: 'left' }}
                  onClick={() => props.setActiveDeckId(d.deckId)}
                >
                  <div className="mono">{d.title}</div>
                  <div className="small mono">{d.deckId}</div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="cardHeader">
          <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div className="h1">Queue</div>
              <div className="sub">Local SpineStore + dev worker simulation</div>
            </div>
            <div className="row" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
              <button
                className={props.workerRunning ? 'btn btnDanger' : 'btn btnPrimary'}
                onClick={() => props.setWorkerRunning(!props.workerRunning)}
              >
                {props.workerRunning ? 'Stop worker' : 'Start worker'}
              </button>
              <button className="btn" onClick={props.onExportDeckJson} disabled={!props.activeDeckId}>
                Export deck JSON
              </button>
              <button
                className="btn"
                onClick={() => void props.onExportForgeZip()}
                disabled={!props.activeDeckId}
              >
                Export Forge zip
              </button>
              <button
                className="btn"
                onClick={() => void props.onExportHandoffZip()}
                disabled={!props.activeDeckId}
              >
                Export Handoff zip
              </button>
            </div>
          </div>
        </div>
        <div className="cardBody">
          {props.activeDeckId ? null : <div className="small">Select a deck to see jobs.</div>}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {props.jobs.map((job) => {
              const st = props.getJobState(job);
              const pct = Math.round(((st.progress ?? 0) * 100 + Number.EPSILON) * 10) / 10;

              return (
                <div
                  key={job.jobId}
                  className="card"
                  style={{ padding: 14, background: 'rgba(0,0,0,0.18)' }}
                >
                  <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                      <div className="mono">
                        {job.spec.kind}
                        {job.spec.cardId ? ` • ${job.spec.cardId}` : ''}
                        {job.spec.variantIndex !== undefined ? ` • v${job.spec.variantIndex}` : ''}
                      </div>
                      <div className="small mono">{job.jobId}</div>
                    </div>

                    <div className="row" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
                      <div className="pill" style={{ borderColor: statusColor(st.status) }}>
                        <span className="mono">{st.status}</span>
                        {st.status === 'running' || st.status === 'claimed' ? (
                          <span className="mono">{pct}%</span>
                        ) : null}
                      </div>
                      {st.workerId ? (
                        <div className="pill">
                          <span className="mono">worker</span>
                          <span className="mono">{st.workerId}</span>
                        </div>
                      ) : null}
                      {st.isLeaseExpired ? (
                        <div className="pill">
                          <span className="mono">lease expired</span>
                        </div>
                      ) : null}
                    </div>
                  </div>

                  <div className="row" style={{ justifyContent: 'space-between', marginTop: 12, flexWrap: 'wrap' }}>
                    <div className="small">
                      deps: <span className="mono">{job.spec.deps.length}</span>
                    </div>
                    <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                      <button className="btn" onClick={() => void props.onPauseJob(job.jobId)}>
                        Pause
                      </button>
                      <button className="btn" onClick={() => void props.onResumeJob(job.jobId)}>
                        Resume
                      </button>
                      <button className="btn" onClick={() => void props.onReplayJob(job.jobId)}>
                        Replay
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
