'use client';

import { useCallback, useMemo, useState } from 'react';
import { useSaveProgress } from '../../lib/game/progress';
import { starsFor } from '../../lib/game/scoring';
import { nextLevel } from '../../lib/game/next-level';
import { LINEAGE_DATASETS } from '../../lib/lineage/datasets';
import { indexGraph, layoutGraph } from '../../lib/lineage/graph';
import { makeSpillConfig } from '../../lib/lineage/spill';
import type { LineageDataset } from '../../lib/lineage/types';
import { GITHUB_URL, LINEAGE_INSTALL, LINEAGE_PRODUCT_URL, LINEAGE_VIEWER_URL } from '../../lib/site';
import { CodeBlock } from '../game/code-block';
import { Debrief, type RoundResult } from '../game/debrief';
import { MissionPips, XpChip } from '../game/fx';
import { Intro } from '../game/intro';
import { RoundOverlay } from '../game/round-overlay';
import { useCompact } from '../game/use-compact';
import { PREP_XP, prepTasks, SCAN_XP, scanTasks } from '../../lib/sandbox/tasks';
import { TaskPanel } from '../sandbox/task-panel';
import { HUNT_SECONDS, HuntBoard, type HuntOutcome } from './hunt-board';
import { SpillBoard, type SpillOutcome } from './spill-board';

type Phase = 'intro' | 'prep' | 'fog' | 'scan' | 'spill' | 'hunt' | 'done';
const ROUNDS: { phase: Phase; title: string; kicker: string }[] = [
  { phase: 'fog', title: 'Lights out', kicker: 'Round 1 · without Lineage' },
  { phase: 'spill', title: 'Contain the spill', kicker: 'Round 2 · with the map' },
  { phase: 'hunt', title: 'Find and fix', kicker: 'Round 3 · detective' },
];
const HUNT_MAX = 100 + HUNT_SECONDS;

function spillPoints(o: SpillOutcome): number {
  return Math.round((o.safe / Math.max(1, o.total)) * 100) + (o.safe === o.total ? 20 + o.shieldsLeft * 15 : 0);
}
function huntPoints(o: HuntOutcome): number {
  return o.fixed ? Math.max(40, 100 + Math.round(o.timeLeft) - o.wrongFixes * 15) : 0;
}

export function LineageGame({ dataset }: { dataset: LineageDataset }) {
  const index = useMemo(() => indexGraph(dataset.nodes, dataset.edges), [dataset]);
  const compact = useCompact();
  const layout = useMemo(() => layoutGraph(index, compact), [index, compact]);
  const fogCfg = useMemo(() => makeSpillConfig(index, dataset.edges, dataset.spill.source, dataset.spill.slack), [index, dataset]);
  const save = useSaveProgress();

  const [phase, setPhase] = useState<Phase>('intro');
  const [run, setRun] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [results, setResults] = useState<RoundResult[]>([]);
  const [tasks, setTasks] = useState<RoundResult[]>([]);
  const [overlay, setOverlay] = useState<null | { kind: Phase; outcome: SpillOutcome | HuntOutcome }>(null);

  const score = [...tasks, ...results].reduce((s, r) => s + r.points, 0);
  const max = 120 + dataset.spill.slack * 15 + HUNT_MAX + PREP_XP + SCAN_XP;
  const roundIndex = Math.max(0, ROUNDS.findIndex((r) => r.phase === phase));

  const onFog = useCallback((o: SpillOutcome) => setOverlay({ kind: 'fog', outcome: o }), []);
  const onSpill = useCallback((o: SpillOutcome) => setOverlay({ kind: 'spill', outcome: o }), []);
  const onHunt = useCallback((o: HuntOutcome) => setOverlay({ kind: 'hunt', outcome: o }), []);

  const advance = () => {
    if (!overlay) return;
    const o = overlay.outcome;
    let r: RoundResult;
    if (overlay.kind === 'fog') {
      const so = o as SpillOutcome;
      r = { title: 'Lights out (blind)', points: 0, note: `${so.safe}/${so.total} reports saved without a map · practice, no XP` };
    } else if (overlay.kind === 'spill') {
      const so = o as SpillOutcome;
      const pts = spillPoints(so);
      r = { title: 'Contain the spill', points: pts, perfect: so.safe === so.total, note: `${so.safe}/${so.total} reports safe · ${so.blocked} blocks` };
    } else {
      const ho = o as HuntOutcome;
      r = {
        title: 'Find and fix',
        points: huntPoints(ho),
        perfect: ho.fixed && ho.wrongFixes === 0,
        note: ho.fixed ? `Fixed in ${HUNT_SECONDS - ho.timeLeft}s · ${ho.moves} hops` : 'Ran out of time',
      };
    }
    const next = [...results, r];
    setResults(next);
    setOverlay(null);
    if (overlay.kind === 'fog') setPhase('scan');
    else if (overlay.kind === 'spill') setPhase('hunt');
    else {
      const total = [...tasks, ...next].reduce((s, x) => s + x.points, 0);
      save('lineage', dataset.slug, { best: total, max, stars: starsFor(total, max) });
      setPhase('done');
    }
  };

  const retryRound = () => {
    setOverlay(null);
    setAttempt((a) => a + 1);
  };

  const replay = () => {
    setResults([]);
    setTasks([]);
    setOverlay(null);
    setRun((x) => x + 1);
    setPhase('intro');
  };

  if (phase === 'intro') {
    return (
      <Intro
        eyebrow="Lineage Detective"
        name={dataset.name}
        industry={dataset.industry}
        summary={dataset.summary}
        pains={dataset.pains}
        difficulty={dataset.difficulty}
        facts={[
          { label: 'Database', value: dataset.database },
          { label: 'Objects', value: String(dataset.nodes.length) },
          { label: 'Dependencies', value: String(dataset.edges.length) },
          { label: 'Shields', value: String(fogCfg.budget) },
        ]}
        missions={[
          { title: 'Task · get access' },
          { title: 'Lights out', blind: true },
          { title: 'Task · scan and trace' },
          { title: 'Contain the spill' },
          { title: 'Find and fix' },
        ]}
        onStart={() => setPhase('prep')}
      >
        <p className="mt-5 border-t border-danger/20 pt-4 text-small text-muted-foreground">
          A bad deploy is about to hit <span className="font-mono text-foreground">{dataset.spill.source}</span>. Corruption will
          flow down every dependency. Your job: shield the right objects before it reaches the reports.
        </p>
      </Intro>
    );
  }

  if (phase === 'prep') {
    return (
      <TaskPanel
        title="Get access"
        intro={`Before the incident starts, make sure you can reach ${dataset.database}.`}
        steps={prepTasks(dataset.slug)}
        max={PREP_XP}
        action="Lights out"
        onDone={(r) => {
          setTasks([r]);
          setPhase('fog');
        }}
      />
    );
  }

  if (phase === 'scan') {
    return (
      <TaskPanel
        title="Scan and trace"
        intro="No more guessing. Build the map, then practise reading it before the same deploy hits again."
        steps={scanTasks(dataset.slug)}
        max={SCAN_XP}
        action="Contain the spill"
        onDone={(r) => {
          setTasks((t) => [...t, r]);
          setPhase('spill');
        }}
      />
    );
  }

  if (phase === 'done') {
    const fog = results[0];
    const schemaFlags = dataset.schemas.map((s) => `--schema ${s}`).join(' ');
    return (
      <Debrief
        next={nextLevel('/lineage', LINEAGE_DATASETS, dataset.slug)}
        score={score}
        max={max}
        stars={starsFor(score, max)}
        results={[...tasks.slice(0, 1), ...results.slice(0, 1), ...tasks.slice(1), ...results.slice(1)]}
        missingSummary={
          <>
            <p className="font-medium text-danger">What you were missing</p>
            <p className="mt-1">
              Blind, with names only: {fog?.note?.split(' · ')[0] ?? ''}. With the map you could see the choke points,
              scan the blast radius and walk the data back to the one rule that broke it.
            </p>
          </>
        }
        execute={
          <>
            <CodeBlock
              label="1 · grant read access (run as DBA)"
              code={`GRANT VIEW DEFINITION TO report_reader;\n-- only if you use --row-counts:\nGRANT VIEW DATABASE STATE TO report_reader;`}
            />
            <CodeBlock
              label="2 · scan locally (read-only, nothing uploaded)"
              code={`${LINEAGE_INSTALL} scan \\\n  --server <your-server> --database ${dataset.database} --user report_reader \\\n  ${schemaFlags} --row-counts -o lineage.json`}
            />
            <CodeBlock label="3 · open the offline map" code="uvx noesis-lineage render -i lineage.json -o lineage.html" />
            <p className="text-caption text-muted-foreground">
              Or drop lineage.json into the hosted viewer: it opens in your browser without uploading. Sharing is opt-in:
              <span className="font-mono"> noesis-lineage share</span> shows what it will upload and asks first.
            </p>
          </>
        }
        links={[
          { label: 'Open the viewer', href: LINEAGE_VIEWER_URL, primary: true },
          { label: 'Lineage on GitHub', href: GITHUB_URL },
          { label: 'Product page', href: LINEAGE_PRODUCT_URL },
        ]}
        onReplay={replay}
      />
    );
  }

  const round = ROUNDS[roundIndex] as (typeof ROUNDS)[number];
  const brief = phase === 'hunt' ? dataset.hunt.brief : dataset.spill.brief;

  return (
    <section className="flex flex-col gap-4">
      <div className="pn-panel flex flex-wrap items-center gap-x-5 gap-y-3 px-4 py-3">
        <div className="flex flex-col gap-1.5">
          <span className="pn-label text-muted-foreground">
            {dataset.name} · {round.kicker}
          </span>
          <MissionPips total={ROUNDS.length} index={roundIndex} results={results} />
        </div>
        <div className="ml-auto">
          <XpChip value={score} />
        </div>
      </div>

      <div className="pn-panel pn-pop relative overflow-hidden p-5">
        <div className="absolute inset-y-0 left-0 w-1 bg-danger" aria-hidden />
        <p className="pn-label flex items-center gap-2 text-danger">
          <span className="pn-pulse size-2.5 rounded-full bg-danger" /> Incident
        </p>
        <h1 className="mt-1 text-h1 font-black tracking-tight">{round.title}</h1>
        <p className="mt-1 max-w-3xl text-muted-foreground">
          {brief}{' '}
          {phase === 'fog'
            ? 'You only have object names. Guess where to put your shields.'
            : phase === 'spill'
              ? 'Same deploy. Now you can see the map, and you have Impact scans.'
              : 'Walk upstream from the broken report and fix the rule that causes it.'}
        </p>
      </div>

      <div className="relative">
        {phase === 'fog' ? (
          <SpillBoard key={`${run}-fog`} dataset={dataset} index={index} cfg={fogCfg} layout={layout} fog scanCharges={0} onDone={onFog} />
        ) : phase === 'spill' ? (
          <SpillBoard key={`${run}-${attempt}-spill`} dataset={dataset} index={index} cfg={fogCfg} layout={layout} fog={false} scanCharges={3} onDone={onSpill} />
        ) : (
          <HuntBoard key={`${run}-${attempt}-hunt`} dataset={dataset} index={index} layout={layout} onDone={onHunt} />
        )}

        {overlay ? <Overlay dataset={dataset} kind={overlay.kind} outcome={overlay.outcome} onNext={advance} onRetry={retryRound} /> : null}
      </div>
    </section>
  );
}

function Overlay({
  dataset,
  kind,
  outcome,
  onNext,
  onRetry,
}: {
  dataset: LineageDataset;
  kind: Phase;
  outcome: SpillOutcome | HuntOutcome;
  onNext: () => void;
  onRetry: () => void;
}) {
  if (kind === 'hunt') {
    const o = outcome as HuntOutcome;
    return (
      <RoundOverlay
        tone={o.fixed ? 'win' : 'lose'}
        kicker={o.fixed ? 'Case closed' : 'Time is up'}
        title={o.fixed ? 'Root cause fixed' : 'The trail went cold'}
        stats={[
          { label: 'XP', value: `+${huntPoints(o)}` },
          { label: 'Hops', value: String(o.moves) },
          { label: 'Time left', value: `${Math.round(o.timeLeft)}s` },
        ]}
        intel={o.fixed ? dataset.intel.hunt : `${dataset.intel.hunt} The culprit was ${dataset.hunt.culprit}.`}
        action={o.fixed ? 'Mission debrief' : 'Retry the hunt'}
        onAction={o.fixed ? onNext : onRetry}
        secondary={o.fixed ? undefined : { label: 'Mission debrief', onClick: onNext }}
      />
    );
  }
  const o = outcome as SpillOutcome;
  const clean = o.safe === o.total;
  if (kind === 'fog') {
    return (
      <RoundOverlay
        tone="info"
        kicker="Blind round over"
        title={clean ? 'Lucky guess' : `${o.total - o.safe} report${o.total - o.safe === 1 ? '' : 's'} corrupted`}
        stats={[
          { label: 'Reports safe', value: `${o.safe}/${o.total}` },
          { label: 'Blocks', value: String(o.blocked) },
        ]}
        intel={dataset.intel.fog}
        action="Run noesis-lineage scan"
        onAction={onNext}
      />
    );
  }
  return (
    <RoundOverlay
      tone={clean ? 'win' : 'lose'}
      kicker={clean ? 'Spill contained' : 'Spill escaped'}
      title={clean ? 'Every report is clean' : `${o.total - o.safe} report${o.total - o.safe === 1 ? '' : 's'} corrupted`}
      stats={[
        { label: 'XP', value: `+${spillPoints(o)}` },
        { label: 'Safe', value: `${o.safe}/${o.total}` },
        { label: 'Shields left', value: String(o.shieldsLeft) },
      ]}
      intel={dataset.intel.spill}
      action={clean ? 'Hunt the root cause' : 'Retry the spill'}
      onAction={clean ? onNext : onRetry}
      secondary={clean ? undefined : { label: 'Hunt the root cause', onClick: onNext }}
    />
  );
}
