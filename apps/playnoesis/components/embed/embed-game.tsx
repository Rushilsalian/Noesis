'use client';

import { useCallback, useState } from 'react';
import { EMBED_DATASETS } from '../../lib/embed/datasets';
import { slotsFor, wavesFor } from '../../lib/embed/defender';
import type { EmbedDataset } from '../../lib/embed/types';
import { nextLevel } from '../../lib/game/next-level';
import { useSaveProgress } from '../../lib/game/progress';
import { starsFor } from '../../lib/game/scoring';
import { EMBED_APP_URL, EMBED_DOCS_URL, EMBED_PRODUCT_URL } from '../../lib/site';
import { CodeBlock } from '../game/code-block';
import { Debrief, type RoundResult } from '../game/debrief';
import { Intro } from '../game/intro';
import { RoundOverlay } from '../game/round-overlay';
import { EMBED_TASK_XP, embedTasks } from '../../lib/sandbox/tasks';
import { TaskPanel } from '../sandbox/task-panel';
import { DefenderBoard, type Checkpoint, type DefenderOutcome } from './defender-board';

type Phase = 'intro' | 'task' | 'play' | 'done';

export function EmbedGame({ dataset }: { dataset: EmbedDataset }) {
  const [phase, setPhase] = useState<Phase>('intro');
  const [run, setRun] = useState(0);
  const [outcome, setOutcome] = useState<DefenderOutcome | null>(null);
  const [checkpoint, setCheckpoint] = useState<Checkpoint | null>(null);
  const [final, setFinal] = useState<DefenderOutcome | null>(null);
  const [task, setTask] = useState<RoundResult | null>(null);
  const save = useSaveProgress();
  const waves = wavesFor(dataset.difficulty);

  const onDone = useCallback((o: DefenderOutcome) => setOutcome(o), []);

  const finish = () => {
    if (!outcome) return;
    const total = outcome.score + (task?.points ?? 0);
    const max = outcome.max + EMBED_TASK_XP;
    save('embed', dataset.slug, { best: total, max, stars: starsFor(total, max) });
    setFinal(outcome);
    setOutcome(null);
    setPhase('done');
  };
  const retryWave = () => {
    setCheckpoint(outcome?.checkpoint ?? null);
    setOutcome(null);
    setRun((r) => r + 1);
  };
  const restart = () => {
    setCheckpoint(null);
    setOutcome(null);
    setRun((r) => r + 1);
  };
  const replay = () => {
    setCheckpoint(null);
    setTask(null);
    setFinal(null);
    setOutcome(null);
    setRun((r) => r + 1);
    setPhase('intro');
  };

  if (phase === 'intro') {
    return (
      <Intro
        eyebrow="Embed Architect · Tenant defender"
        name={dataset.name}
        industry={dataset.industry}
        summary={dataset.summary}
        pains={dataset.pains}
        difficulty={dataset.difficulty}
        facts={[
          { label: 'Tenant column', value: dataset.tenantColumn },
          { label: 'Customers', value: String(dataset.tenants.length) },
          { label: 'Waves', value: String(waves.length) },
          { label: 'Gateway slots', value: String(slotsFor(dataset.difficulty)) },
        ]}
        missions={[
          { title: 'Task · prepare the embed' },
          ...waves.map((w, i) => ({
            title: i === 0 ? 'Wave 1 · ship it with no defences' : `Wave ${i + 1} · ${w.enemies.length} attack type${w.enemies.length === 1 ? '' : 's'}`,
            blind: i === 0,
          })),
        ]}
        onStart={() => setPhase('task')}
      >
        <p className="mt-5 border-t border-danger/20 pt-4 text-small text-muted-foreground">
          Customer rows stream through the Noesis gateway to each customer’s dashboard. Attacks ride the same pipe. Slot the
          right defence modules before each wave, and keep every row on its own customer’s screen.
        </p>
      </Intro>
    );
  }

  if (phase === 'task') {
    return (
      <TaskPanel
        title="Prepare the embed"
        intro={`Set up ${dataset.name}’s dashboard first. Then see what happens to live traffic before the gateway’s defences are in place.`}
        steps={embedTasks(dataset.slug)}
        max={EMBED_TASK_XP}
        action="Go live"
        onDone={(r) => {
          setTask(r);
          setPhase('play');
        }}
      />
    );
  }

  if (phase === 'done' && final) {
    const score = final.score + (task?.points ?? 0);
    const max = final.max + EMBED_TASK_XP;
    const results: RoundResult[] = [
      ...(task ? [task] : []),
      { title: 'Wave 1 · before Embed', points: 0, note: `${final.firstWaveLeaks} rows leaked to the wrong customer` },
      {
        title: `Waves 2–${waves.length} · defended`,
        points: final.score,
        perfect: final.won && final.hits === 0,
        note: `${final.blocked} attacks blocked · ${final.hits} got through · trust ${final.trust}`,
      },
    ];
    const idField = `${dataset.tenantNoun}Id`;
    return (
      <Debrief
        next={nextLevel('/embed', EMBED_DATASETS, dataset.slug)}
        score={score}
        max={max}
        stars={starsFor(score, max)}
        results={results}
        missingSummary={
          <>
            <p className="font-medium text-danger">What you were missing</p>
            <p className="mt-1">
              With no gateway, {final.firstWaveLeaks} rows landed on the wrong customer’s dashboard in a single wave. With a
              signed token, a server-side tenant filter and the guards around it, each customer only ever sees their own
              rows, and tampering changes nothing.
            </p>
          </>
        }
        execute={
          <>
            <CodeBlock
              label="1 · app/api/noesis-token/route.ts (server only)"
              code={`export async function POST(req: Request) {
  const user = await requireSession(req); // your auth
  const res = await fetch('https://app.usenoesis.dev/api/v1/embed-tokens', {
    method: 'POST',
    headers: {
      authorization: \`Bearer \${process.env.NOESIS_API_KEY}\`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      dashboardId: process.env.NOESIS_DASHBOARD_ID,
      tenantValue: user.${idField}, // from your records, never the request
      userId: user.id,
    }),
  });
  const { token } = await res.json();
  return Response.json({ token });
}`}
            />
            <CodeBlock
              label="2 · render it"
              code={`npm install noesis-embed

import { NoesisDashboard } from 'noesis-embed/react';

<NoesisDashboard
  dashboardId={dashboardId}
  token={token}
  getToken={() => fetch('/api/noesis-token', { method: 'POST' })
    .then((r) => r.json()).then((b) => b.token)}
  baseUrl="https://app.usenoesis.dev"
/>`}
            />
            <p className="text-caption text-muted-foreground">
              Connect your database with a read-only user, declare <span className="font-mono">{dataset.tenantColumn}</span> as
              the tenant column on every dataset, and add your site under Settings → Embed settings → Allowed origins.
            </p>
          </>
        }
        links={[
          { label: 'Start free', href: EMBED_APP_URL, primary: true },
          { label: 'Embed docs', href: EMBED_DOCS_URL },
          { label: 'Product page', href: EMBED_PRODUCT_URL },
        ]}
        onReplay={replay}
      />
    );
  }

  return (
    <section className="flex flex-col gap-4">
      <div className="pn-panel flex flex-wrap items-center gap-4 px-4 py-3">
        <div>
          <p className="pn-label text-muted-foreground">{dataset.name} · Tenant defender</p>
          <p className="text-small text-muted-foreground">
            Rows are coloured by customer. Attacks are red diamonds. Keep trust above zero.
          </p>
        </div>
      </div>
      <div className="relative">
        <DefenderBoard key={run} dataset={dataset} checkpoint={checkpoint} onDone={onDone} />
        {outcome ? (
          <RoundOverlay
            tone={outcome.won ? 'win' : 'lose'}
            kicker={outcome.won ? 'All waves defended' : 'Trust hit zero'}
            title={outcome.won ? 'Customers trust you' : 'Customers churned'}
            stats={[
              { label: 'XP', value: `+${outcome.score}` },
              { label: 'Blocked', value: String(outcome.blocked) },
              { label: 'Leaks', value: String(outcome.leaks) },
            ]}
            intel={
              outcome.won
                ? 'Every defence you slotted is a real Embed guarantee: signed short-lived tokens, a server-side tenant filter, allowed origins, a read-only user, timeouts and row caps.'
                : 'Read the incoming attacks before each wave and slot the module that stops each one. The Tenant filter stops leaks; it does not stop attacks.'
            }
            action={outcome.won ? 'Mission debrief' : 'Retry this wave'}
            onAction={outcome.won ? finish : retryWave}
            secondary={outcome.won ? undefined : { label: 'Restart level', onClick: restart }}
          />
        ) : null}
      </div>
    </section>
  );
}
