import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Route, Routes, useNavigate } from 'react-router-dom';

import {
  InMemorySpineStore,
  claimJob,
  completeJob,
  createJobSpine,
  pauseJob,
  progressJob,
  redirectJob,
  reduceJobState,
  resumeJob,
  type JobState,
  type StoredSpineEvent,
} from '@hapa/spine-protocol';

import { exportDeckToForgeZip, exportDeckToHandoffZip } from './export';
import {
  DEFAULT_DRAFT,
  ONE_PIXEL_PNG_DATA_URL,
  buildCodex,
  buildDeckFromDraft,
  buildJobSpecsForDeck,
  downloadBlob,
  downloadJson,
  randomId,
  type Deck,
  type DeckDraft,
  type Job,
} from './model';

import DeckPage from './pages/DeckPage';
import QueuePage from './pages/QueuePage';
import WizardPage from './pages/WizardPage';

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export default function App() {
  const navigate = useNavigate();

  const storeRef = useRef<InMemorySpineStore>();
  if (!storeRef.current) {
    storeRef.current = new InMemorySpineStore();
  }
  const store = storeRef.current;

  const [draft, setDraft] = useState<DeckDraft>(DEFAULT_DRAFT);
  const [decks, setDecks] = useState<Deck[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [activeDeckId, setActiveDeckId] = useState<string | null>(null);
  const [workerRunning, setWorkerRunning] = useState(false);
  const [tick, setTick] = useState(0);

  const decksRef = useRef(decks);
  const jobsRef = useRef(jobs);
  const activeDeckIdRef = useRef(activeDeckId);

  useEffect(() => {
    decksRef.current = decks;
  }, [decks]);

  useEffect(() => {
    jobsRef.current = jobs;
  }, [jobs]);

  useEffect(() => {
    activeDeckIdRef.current = activeDeckId;
  }, [activeDeckId]);

  const jobEventsByIdRef = useRef<Map<string, StoredSpineEvent[]>>(new Map());

  const subscribeToJob = async (job: Job) => {
    const events = await store.readEvents(job.spineId);
    jobEventsByIdRef.current.set(job.jobId, events);
    setTick((t) => t + 1);

    store.subscribe(job.spineId, async () => {
      const updated = await store.readEvents(job.spineId);
      jobEventsByIdRef.current.set(job.jobId, updated);
      setTick((t) => t + 1);
    });
  };

  const getJobState = (job: Job, nowMs = Date.now()): JobState => {
    const events = jobEventsByIdRef.current.get(job.jobId) || [];
    return reduceJobState(events, nowMs);
  };

  const activeDeck = useMemo(
    () => decks.find((d) => d.deckId === activeDeckId) || null,
    [decks, activeDeckId]
  );

  const jobsForActiveDeck = useMemo(() => {
    if (!activeDeck) return [];
    return jobs.filter((j) => j.spec.deckId === activeDeck.deckId);
  }, [jobs, activeDeck]);

  const deckStats = useMemo(() => {
    if (!activeDeck) return null;

    const nowMs = Date.now();
    let total = 0;
    let completed = 0;
    let failed = 0;
    let paused = 0;

    for (const job of jobsForActiveDeck) {
      total++;
      const st = getJobState(job, nowMs);
      if (st.status === 'completed') completed++;
      if (st.status === 'failed') failed++;
      if (st.status === 'paused') paused++;
    }

    return { total, completed, failed, paused };
  }, [activeDeck, jobsForActiveDeck, tick]);

  useEffect(() => {
    if (!workerRunning) return;

    let canceled = false;
    const workerId = 'dev-worker';
    const ttlMs = 30_000;

    const run = async () => {
      while (!canceled) {
        const deckId = activeDeckIdRef.current;
        if (!deckId) {
          await sleep(250);
          continue;
        }

        const deckJobs = jobsRef.current.filter((j) => j.spec.deckId === deckId);
        const nowMs = Date.now();
        const eventsById = jobEventsByIdRef.current;

        const isReady = (job: Job): boolean => {
          const st = reduceJobState(eventsById.get(job.jobId) || [], nowMs);

          if (st.status === 'completed' || st.status === 'failed' || st.status === 'canceled') return false;
          if (st.status === 'paused') return false;
          if (st.workerId && !st.isLeaseExpired) return false;

          for (const depId of job.spec.deps) {
            const depEvents = eventsById.get(depId);
            if (!depEvents) return false;
            const depState = reduceJobState(depEvents, nowMs);
            if (depState.status !== 'completed') return false;
          }

          return true;
        };

        const job = deckJobs.find(isReady);
        if (!job) {
          await sleep(250);
          continue;
        }

        const claimRes = await claimJob(store, job.spineId, workerId, ttlMs, nowMs);
        if (!claimRes.ok) {
          await sleep(150);
          continue;
        }

        await progressJob(store, job.spineId, { progress: 0.25, nowMs: Date.now() });
        await sleep(250);
        await progressJob(store, job.spineId, { progress: 0.7, nowMs: Date.now() });
        await sleep(250);

        const outputs = {
          ok: true,
          kind: job.spec.kind,
          deckId: job.spec.deckId,
          cardId: job.spec.cardId,
          variantIndex: job.spec.variantIndex,
        };

        await completeJob(store, job.spineId, { outputs, nowMs: Date.now() });

        if (job.spec.kind === 'CARD_ART' && job.spec.cardId && job.spec.variantIndex !== undefined) {
          setDecks((prev) =>
            prev.map((d) => {
              if (d.deckId !== job.spec.deckId) return d;
              const cards = d.cards.map((c) => {
                if (c.cardId !== job.spec.cardId) return c;
                const variants = c.variants.map((v) =>
                  v.variantIndex === job.spec.variantIndex
                    ? { ...v, imageDataUrl: ONE_PIXEL_PNG_DATA_URL }
                    : v
                );
                return { ...c, variants };
              });
              return { ...d, cards };
            })
          );
        }

        await sleep(50);
      }
    };

    void run();

    return () => {
      canceled = true;
    };
  }, [workerRunning, store]);

  const onMintDeck = async () => {
    const deck = buildDeckFromDraft(draft);
    deck.codex = buildCodex(draft);

    const nowMs = Date.now();
    const specs = buildJobSpecsForDeck(deck);

    const newJobs: Job[] = [];
    for (const { jobId, spec } of specs) {
      const { spineId } = await createJobSpine(store, {
        spineId: jobId,
        createdData: { spec },
        requestedData: { spec },
        nowMs,
      });

      newJobs.push({
        jobId,
        spineId,
        createdAt: nowMs,
        spec,
      });
    }

    for (const job of newJobs) {
      await subscribeToJob(job);
    }

    setDecks((prev) => [deck, ...prev]);
    setJobs((prev) => [...newJobs, ...prev]);
    setActiveDeckId(deck.deckId);

    navigate('/queue');
  };

  const onExportDeckJson = () => {
    if (!activeDeck) return;

    downloadJson(
      {
        version: '1.0',
        deck: activeDeck,
        jobs: jobsForActiveDeck,
      },
      `deck-export_${activeDeck.deckId}.json`
    );
  };

  const onExportForgeZip = async () => {
    if (!activeDeck) return;
    const blob = await exportDeckToForgeZip(activeDeck);
    downloadBlob(blob, `hapa_forge_export_${activeDeck.deckId}.zip`);
  };

  const onExportHandoffZip = async () => {
    if (!activeDeck) return;
    const blob = await exportDeckToHandoffZip(activeDeck);
    downloadBlob(blob, `hapa_handoff_${activeDeck.deckId}.zip`);
  };

  const onPauseJob = async (jobId: string) => {
    const job = jobsRef.current.find((j) => j.jobId === jobId);
    if (!job) return;
    await pauseJob(store, job.spineId, Date.now());
  };

  const onResumeJob = async (jobId: string) => {
    const job = jobsRef.current.find((j) => j.jobId === jobId);
    if (!job) return;
    await resumeJob(store, job.spineId, Date.now());
  };

  const onReplayJob = async (jobId: string) => {
    const old = jobsRef.current.find((j) => j.jobId === jobId);
    if (!old) return;

    const nowMs = Date.now();
    const newJobId = randomId('job_replay');

    const { spineId: newSpineId } = await createJobSpine(store, {
      spineId: newJobId,
      createdData: { spec: old.spec },
      requestedData: { spec: old.spec },
      nowMs,
    });

    const newJob: Job = {
      jobId: newJobId,
      spineId: newSpineId,
      createdAt: nowMs,
      spec: old.spec,
    };

    await subscribeToJob(newJob);
    await redirectJob(store, old.spineId, { targetSpineId: newSpineId, reason: 'replay', nowMs });

    setJobs((prev) => [newJob, ...prev]);
  };

  return (
    <div className="container">
      <div className="row" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <div className="row" style={{ alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div className="pill">
            <span className="mono">Mimi's Garden</span>
            <span className="kbd">local</span>
          </div>
          {activeDeck ? (
            <div className="pill">
              <span className="mono">deck</span>
              <span className="mono">{activeDeck.title}</span>
            </div>
          ) : (
            <div className="pill">
              <span className="mono">no active deck</span>
            </div>
          )}
          {deckStats ? (
            <div className="pill">
              <span className="mono">jobs</span>
              <span className="mono">
                {deckStats.completed}/{deckStats.total}
              </span>
            </div>
          ) : null}
        </div>

        <div className="row" style={{ alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <Link className="pill" to="/">
            Wizard
          </Link>
          <Link className="pill" to="/queue">
            Queue
          </Link>
          <Link className="pill" to="/deck">
            Deck
          </Link>
        </div>
      </div>

      <div style={{ marginTop: 18 }}>
        <Routes>
          <Route
            path="/"
            element={<WizardPage draft={draft} setDraft={setDraft} onMintDeck={() => void onMintDeck()} />}
          />
          <Route
            path="/queue"
            element={
              <QueuePage
                decks={decks}
                activeDeckId={activeDeckId}
                setActiveDeckId={setActiveDeckId}
                jobs={jobsForActiveDeck}
                getJobState={(job) => getJobState(job)}
                workerRunning={workerRunning}
                setWorkerRunning={setWorkerRunning}
                onExportDeckJson={onExportDeckJson}
                onExportForgeZip={onExportForgeZip}
                onExportHandoffZip={onExportHandoffZip}
                onPauseJob={onPauseJob}
                onResumeJob={onResumeJob}
                onReplayJob={onReplayJob}
              />
            }
          />
          <Route
            path="/deck"
            element={<DeckPage deck={activeDeck} decks={decks} setActiveDeckId={setActiveDeckId} />}
          />
        </Routes>
      </div>
    </div>
  );
}
