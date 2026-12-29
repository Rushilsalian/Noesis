import Link from 'next/link';
import { NoesisMark } from '@noesis/ui/brand/noesis-mark';
import { PlayerXp } from './game/player';

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/70 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-2 px-4 sm:gap-6 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5" aria-label="PlayNoesis home">
          <NoesisMark className="size-8" />
          <span className="leading-none">
            <span className="block font-mono text-small font-bold tracking-[0.08em] sm:tracking-[0.2em]">PLAYNOESIS</span>
            <span className="hidden text-[10px] sm:block uppercase tracking-[0.18em] text-muted-foreground">play · learn · execute</span>
          </span>
        </Link>
        <nav aria-label="Game modes" className="flex items-center sm:gap-1.5">
          <Link href="/lineage" className="rounded-full px-2 py-1.5 sm:px-3 font-mono text-caption font-semibold uppercase tracking-wider text-muted-foreground hover:bg-primary/15 hover:text-foreground">
            Lineage
          </Link>
          <Link href="/embed" className="rounded-full px-2 py-1.5 sm:px-3 font-mono text-caption font-semibold uppercase tracking-wider text-muted-foreground hover:bg-primary/15 hover:text-foreground">
            Embed
          </Link>
        </nav>
        <div className="ml-auto">
          <PlayerXp />
        </div>
      </div>
    </header>
  );
}
