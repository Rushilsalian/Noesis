import Link from 'next/link';
import { BookOpen, ChevronsRight, Gamepad2, Rocket, TerminalSquare } from 'lucide-react';
import { HeroDashboard, HeroGraph } from '../components/game/hero-art';
import { PlayerCard } from '../components/game/player';
import { ModeProgress } from '../components/game/stars';
import { wavesFor } from '../lib/embed/defender';
import { EMBED_DATASETS } from '../lib/embed/datasets';
import { LEVELS } from '../lib/game/levels';
import { LINEAGE_DATASETS } from '../lib/lineage/datasets';

const LOOP = [
  { Icon: TerminalSquare, title: 'Install it', body: 'Level 1 sets up the product: in a guided terminal, by clicking through, or for real.' },
  { Icon: Gamepad2, title: 'Play blind', body: 'Each company starts the way most teams work today: names only, a deadline, no map.' },
  { Icon: BookOpen, title: 'Learn the move', body: 'Then you use the tool: short tasks with real commands, and the intel behind each answer.' },
  { Icon: Rocket, title: 'Execute for real', body: 'Finish with the commands and code to do the same on your own database.' },
] as const;

const MODES = [
  {
    href: '/lineage',
    slug: 'lineage' as const,
    name: 'Lineage Detective',
    product: 'Lineage by Noesis',
    tagline: 'Stop a data spill live, then hunt down the rule that caused it.',
    Art: HeroGraph,
    powers: ['Shields', 'Impact scan', 'Detective trail', 'Rule repair'],
    slugs: LEVELS.lineage.map((l) => l.slug),
    missions: LINEAGE_DATASETS.length * 3,
  },
  {
    href: '/embed',
    slug: 'embed' as const,
    name: 'Embed Architect',
    product: 'Embed by Noesis',
    tagline: 'Defend customer dashboards from leaks and attacks, wave by wave.',
    Art: HeroDashboard,
    powers: ['Tenant filter', 'Signed tokens', 'Allowed origins', 'Read-only guard'],
    slugs: LEVELS.embed.map((l) => l.slug),
    missions: EMBED_DATASETS.reduce((s, d) => s + wavesFor(d.difficulty).length, 0),
  },
];

export default function HomePage() {
  const levels = LEVELS.lineage.length + LEVELS.embed.length;
  return (
    <div className="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
      <section className="grid items-center gap-8 py-8 sm:py-12 lg:grid-cols-[1.08fr_1fr] lg:gap-10 lg:py-16">
        <div>
          <p className="pn-label inline-flex items-center gap-2 rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-primary">
            <span className="pn-pulse size-1.5 rounded-full bg-primary" /> {levels} levels · 2 modes · free
          </p>
          <h1 className="mt-4 font-mono text-[clamp(2.4rem,7vw,4.75rem)] font-black leading-[0.95] tracking-tight sm:mt-5">
            PLAY
            <br />
            NOESIS
          </h1>
          <p className="mt-3 font-mono text-small font-semibold uppercase tracking-[0.26em] text-muted-foreground sm:tracking-[0.3em]">
            play · learn · execute
          </p>
          <p className="mt-4 max-w-xl text-body text-muted-foreground sm:mt-5">
            A revenue report 18% low. A tariff change with no impact list. A dashboard that shows one clinic another
            clinic’s patients. Solve real data incidents at fictional companies, first blind, then with Lineage and
            Embed by Noesis.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3 sm:mt-8 sm:gap-4">
            <a href="#modes" className="pn-btn w-full text-body sm:w-auto">
              <span className="pn-blink">▶</span> Press start
            </a>
            <Link href="/lineage/install" className="pn-btn pn-btn-ghost w-full sm:w-auto">
              Quick play · level 1 <ChevronsRight className="size-4" aria-hidden />
            </Link>
          </div>
        </div>
        <div className="pn-panel pn-ring relative overflow-hidden">
          <div className="flex items-center justify-between border-b border-border/70 bg-background/60 px-4 py-2.5">
            <p className="pn-label flex items-center gap-2 text-danger">
              <span className="pn-pulse size-2 rounded-full bg-danger" /> Live incident · sev-1
            </p>
            <span className="font-mono text-caption text-muted-foreground">POS-DB01</span>
          </div>
          <div className="p-3 sm:p-4">
            <HeroGraph className="w-full" />
            <p className="mt-2 truncate font-mono text-caption text-muted-foreground">
              etl.usp_LoadPosSales → dbo.Sales → rpt.DailyRevenue
            </p>
          </div>
        </div>
      </section>

      <PlayerCard levels={levels} />

      <section aria-labelledby="modes" id="modes" className="scroll-mt-24 pt-12 sm:pt-16">
        <p className="pn-label text-primary">Select game mode</p>
        <h2 id="modes-title" className="mt-1 text-h1 font-bold">Choose your mission</h2>
        <div className="mt-6 grid gap-5 sm:mt-8 sm:gap-6 lg:grid-cols-2">
          {MODES.map((m) => (
            <Link
              key={m.href}
              href={m.href}
              className="pn-panel group relative flex flex-col overflow-hidden p-5 transition-transform hover:-translate-y-1 hover:border-primary focus-visible:outline-2 focus-visible:outline-ring sm:p-6"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="pn-label text-primary">Mode 0{m.slug === 'lineage' ? '1' : '2'} · {m.product}</p>
                  <h3 className="mt-1 text-h2 font-black tracking-tight sm:text-h1">{m.name}</h3>
                  <p className="mt-1 text-small text-muted-foreground sm:text-body">{m.tagline}</p>
                </div>
              </div>
              <div className="my-5 rounded-xl border border-border/70 bg-background/60 p-3 sm:my-6 sm:p-4">
                <m.Art className="h-36 w-full transition-transform group-hover:scale-[1.02] sm:h-44" />
              </div>
              <p className="pn-label text-muted-foreground">Power-ups you unlock</p>
              <ul className="mt-2 flex flex-wrap gap-1.5 sm:gap-2">
                {m.powers.map((p) => (
                  <li key={p} className="rounded-md border border-primary/40 bg-primary/10 px-2 py-1 font-mono text-caption font-semibold">
                    {p}
                  </li>
                ))}
              </ul>
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-4 sm:mt-6">
                <span className="font-mono text-caption text-muted-foreground">
                  {m.slugs.length} levels · {m.missions} rounds · <ModeProgress mode={m.slug} slugs={m.slugs} />
                </span>
                <span className="pn-btn ml-auto px-4 py-2 text-caption">
                  Play <ChevronsRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section aria-labelledby="loop" className="pt-12 sm:pt-16">
        <p className="pn-label text-primary">The game loop</p>
        <h2 id="loop" className="mt-1 text-h2 font-bold">How a mode plays</h2>
        <ol className="mt-5 grid gap-4 sm:mt-6 sm:grid-cols-2 lg:grid-cols-4">
          {LOOP.map(({ Icon, title, body }, i) => (
            <li key={title} className="pn-panel relative p-4 sm:p-5">
              <span className="absolute right-4 top-3 font-mono text-h2 font-black text-muted-foreground/40 sm:text-h1">0{i + 1}</span>
              <Icon className="size-6 text-primary sm:size-7" aria-hidden />
              <h3 className="mt-3 text-h3 font-bold">{title}</h3>
              <p className="mt-1 text-small text-muted-foreground">{body}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
