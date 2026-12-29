'use client';

import { useState, type ReactNode } from 'react';
import { nextLevel } from '../../lib/game/next-level';
import { useSaveProgress, type Mode } from '../../lib/game/progress';
import { starsFor } from '../../lib/game/scoring';
import type { Level } from '../../lib/game/levels';
import { INSTALL_SLUG } from '../../lib/game/unlock';
import { EMBED_INSTALL_STEPS, EMBED_REAL_STEPS } from '../../lib/sandbox/embed-install';
import { INITIAL_RUN, runScore } from '../../lib/sandbox/engine';
import { LINEAGE_INSTALL_STEPS } from '../../lib/sandbox/lineage-install';
import { EMBED_APP_URL, EMBED_DOCS_URL, GITHUB_URL, LINEAGE_INSTALL, LINEAGE_VIEWER_URL } from '../../lib/site';
import { CodeBlock } from '../game/code-block';
import { Debrief } from '../game/debrief';
import { EmbedFinale, LineageFinale } from './finale';
import { ModePicker, STYLES, StyleTabs, type InstallStyle } from './mode-picker';
import { RealLineage } from './real-lineage';
import { StepBoard } from './step-board';

const MAX = 100;

const COPY: Readonly<Record<Mode, { title: string; intro: string; lesson: ReactNode; execute: ReactNode; links: readonly { label: string; href: string; primary?: boolean }[] }>> = {
  lineage: {
    title: 'Install Lineage',
    intro: 'Kirana Mart gave you a fresh Windows machine and a SQL Server database nobody can explain. Get the CLI running and draw the first map.',
    lesson: 'Two things stop most first scans: a missing ODBC driver and a self-signed certificate. You have now seen both errors and know the fix for each.',
    execute: (
      <>
        <CodeBlock label="1 · grant read access (run as DBA)" code="GRANT VIEW DEFINITION TO report_reader;" />
        <CodeBlock
          label="2 · scan and render on your machine"
          code={`$env:NOESIS_MSSQL_PASSWORD = Read-Host "Password"\n${LINEAGE_INSTALL} scan --server <your-server> --database <your-database> --user report_reader -o lineage.json\nuvx noesis-lineage render -i lineage.json -o lineage.html`}
        />
      </>
    ),
    links: [
      { label: 'Open the viewer', href: LINEAGE_VIEWER_URL, primary: true },
      { label: 'Lineage on GitHub', href: GITHUB_URL },
    ],
  },
  embed: {
    title: 'Set up Embed',
    intro: 'ClinicFlow wants a revenue dashboard inside its product. Connect the database, protect each clinic’s rows and put the dashboard on the page.',
    lesson: 'Two settings decide who sees what: the tenant comes from your server’s session, and only origins you list may show the dashboard.',
    execute: (
      <>
        <CodeBlock label="1 · add the SDK" code="npm install noesis-embed" />
        <CodeBlock label="2 · server environment (never in the browser)" code={'NOESIS_API_KEY=<your key, shown once>\nNOESIS_DASHBOARD_ID=<your published dashboard>'} />
      </>
    ),
    links: [
      { label: 'Start free', href: EMBED_APP_URL, primary: true },
      { label: 'Embed quickstart', href: `${EMBED_DOCS_URL}/quickstart` },
    ],
  },
};

/** Level 1: install the product, in the style the player picks. */
export function InstallGame({ mode, levels }: { mode: Mode; levels: readonly Level[] }) {
  const [style, setStyle] = useState<InstallStyle | null>(null);
  const [run, setRun] = useState(INITIAL_RUN); // shared by the terminal and the wizard
  const [realRun, setRealRun] = useState(INITIAL_RUN);
  const [points, setPoints] = useState<number | null>(null);
  const save = useSaveProgress();
  const copy = COPY[mode];

  const finish = (score: number) => {
    save(mode, INSTALL_SLUG, { best: score, max: MAX, stars: starsFor(score, MAX) });
    setPoints(score);
  };
  const replay = () => {
    setStyle(null);
    setRun(INITIAL_RUN);
    setRealRun(INITIAL_RUN);
    setPoints(null);
  };

  if (points !== null && style) {
    return (
      <Debrief
        next={nextLevel(`/${mode}`, levels, INSTALL_SLUG)}
        score={points}
        max={MAX}
        stars={starsFor(points, MAX)}
        results={[{ title: copy.title, points, perfect: points === MAX, note: STYLES[mode][style].name }]}
        missingSummary={
          <>
            <p className="font-medium">What you learned</p>
            <p className="mt-1">{copy.lesson}</p>
          </>
        }
        execute={copy.execute}
        links={copy.links}
        onReplay={replay}
      />
    );
  }

  const steps = mode === 'lineage' ? LINEAGE_INSTALL_STEPS : EMBED_INSTALL_STEPS;
  return (
    <section className="flex flex-col gap-4">
      <div className="pn-panel p-5 sm:p-6">
        <p className="pn-label text-primary">Level 1 · up to {MAX} XP</p>
        <h1 className="mt-1 text-h1 font-black tracking-tight">{copy.title}</h1>
        <p className="mt-1 max-w-3xl text-muted-foreground">{copy.intro}</p>
        {style ? (
          <div className="mt-4">
            <StyleTabs mode={mode} style={style} onPick={setStyle} />
          </div>
        ) : null}
      </div>
      {!style ? (
        <>
          <h2 className="mt-4 text-h2 font-bold">How do you want to install it?</h2>
          <ModePicker mode={mode} onPick={setStyle} />
        </>
      ) : style !== 'real' ? (
        <StepBoard
          steps={steps}
          state={run}
          onState={setRun}
          style={style}
          finale={mode === 'lineage' ? <LineageFinale /> : <EmbedFinale />}
          action="Mission debrief"
          onDone={() => finish(runScore(run, MAX))}
        />
      ) : mode === 'lineage' ? (
        <RealLineage onDone={finish} onFallback={() => setStyle('terminal')} />
      ) : (
        <>
          <p className="pn-panel px-5 py-4 text-small">
            You do these steps in your own workspace and app. PlayNoesis cannot see them, so it only checks your answers. Never paste
            an API key or token here.
          </p>
          <StepBoard steps={EMBED_REAL_STEPS} state={realRun} onState={setRealRun} style="wizard" action="Mission debrief" onDone={() => finish(runScore(realRun, MAX))} />
        </>
      )}
    </section>
  );
}
