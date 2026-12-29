import type { ReactNode } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { cn } from '@noesis/ui/lib/cn';
import { getFeaturedArticle, SOCIAL_PROFILES, type SocialProfile } from '../content/media';
import { SocialIcon } from './social-icon';

const SURFACES = {
  signal: 'border-transparent bg-signal text-signal-foreground',
  inverse: 'border-transparent bg-foreground text-background',
  card: 'border-border bg-card text-card-foreground hover:border-foreground',
  muted: 'border-border bg-muted text-foreground hover:border-foreground',
} as const;

/** One bento tile. The profile link covers the whole tile; `children` may hold a second link above it. */
function Tile({
  profile,
  surface,
  wide,
  className,
  children,
}: {
  profile: SocialProfile;
  surface: keyof typeof SURFACES;
  /** Lay the tile out as one short row on desktop. */
  wide?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  const quiet = surface === 'card' || surface === 'muted' ? 'text-muted-foreground' : undefined;
  return (
    <li
      className={cn(
        'group relative flex min-h-52 min-w-0 flex-col justify-between gap-8 rounded-xl border p-6 transition-colors duration-150 ease-standard',
        'has-[[data-profile]:focus-visible]:outline-2 has-[[data-profile]:focus-visible]:outline-offset-2 has-[[data-profile]:focus-visible]:outline-ring',
        SURFACES[surface],
        wide && 'lg:min-h-0 lg:flex-row lg:items-center lg:justify-start lg:gap-6',
        className,
      )}
    >
      <div className={cn('flex items-start justify-between gap-4', wide && 'lg:contents')}>
        <SocialIcon platform={profile.platform} className="size-9" />
        <ArrowUpRight
          aria-hidden="true"
          className={cn(
            'size-5 transition-transform duration-150 motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:-translate-y-0.5',
            wide && 'lg:order-last lg:ml-auto',
          )}
        />
      </div>
      {children}
      <div>
        <h2 className="text-h2">
          <a
            data-profile=""
            href={profile.href}
            target="_blank"
            rel="me noopener noreferrer"
            className="outline-none after:absolute after:inset-0 after:rounded-xl"
          >
            {profile.name}
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </h2>
        <p className="mt-0.5 text-small font-semibold">{profile.handle}</p>
        <p className={cn('mt-2 max-w-md text-small text-pretty', quiet)}>{profile.body}</p>
      </div>
    </li>
  );
}

/** Noesis profiles as a bento grid: one column on phones, two on tablets, four on desktop. */
export function MediaBento() {
  const { medium, linkedin, x, instagram, producthunt } = SOCIAL_PROFILES;
  const article = getFeaturedArticle();
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Tile profile={medium} surface="signal" className="sm:col-span-2 lg:row-span-2">
        {article ? (
          <a
            href={article.href}
            target="_blank"
            rel="noopener noreferrer"
            className="relative z-10 block rounded-md border-y border-current/30 py-5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-current"
          >
            <span className="block text-small">Read the case study</span>
            <span className="mt-1.5 block text-h1 text-balance underline decoration-transparent underline-offset-4 transition-colors hover:decoration-current">
              {article.title}
            </span>
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        ) : null}
      </Tile>
      <Tile profile={linkedin} surface="card" className="sm:col-span-2" />
      <Tile profile={x} surface="inverse" />
      <Tile profile={instagram} surface="muted" />
      <Tile profile={producthunt} surface="card" wide className="sm:col-span-2 lg:col-span-4" />
    </ul>
  );
}
