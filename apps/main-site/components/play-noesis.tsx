import { cn } from '@noesis/ui/lib/cn';
import { playLinks } from '../lib/site-config';
import { ArrowLink, ButtonLink, Section } from './blocks';
import { getLineColour } from './line-colour';

const MODES = {
  lineage: {
    name: 'Lineage',
    href: playLinks.lineage,
    body: 'Trace a wrong number back through tables and procedures, then check what a change would break.',
  },
  embed: {
    name: 'Embed',
    href: playLinks.embed,
    body: 'Defend customer dashboards from data leaks with tenant filters, signed tokens and allowed origins.',
  },
} as const;

export type PlayMode = keyof typeof MODES;

/** PlayNoesis on the home page: both game modes. */
export function PlayNoesisSection() {
  return (
    <Section
      id="play"
      title="Learn it by playing it."
      lead="PlayNoesis is our free visual learning platform. Solve data incidents at fictional companies, first without the tools, then with them."
    >
      <ul className="grid gap-x-10 gap-y-10 md:grid-cols-2">
        {(['lineage', 'embed'] as const).map((slug) => (
          <li key={slug} className="flex flex-col">
            <span aria-hidden="true" className={cn('h-1', getLineColour(slug).bg)} />
            <h3 className="mt-5 text-h2">{MODES[slug].name}</h3>
            <p className="mt-2 mb-5 max-w-xl text-pretty text-muted-foreground">{MODES[slug].body}</p>
            <ArrowLink href={MODES[slug].href} external className="mt-auto w-fit">
              Play the {MODES[slug].name} levels
            </ArrowLink>
          </li>
        ))}
      </ul>
      <div className="mt-10">
        <ButtonLink href={playLinks.home} external arrow>
          Open PlayNoesis
        </ButtonLink>
      </div>
    </Section>
  );
}

/** PlayNoesis on a product page: that product's mode only. */
export function PlayProductSection({ mode }: { mode: PlayMode }) {
  const { name, href, body } = MODES[mode];
  return (
    <Section id="play" title={`Learn ${name} by playing it.`} lead={`${body} Free on PlayNoesis, our visual learning platform.`}>
      <ButtonLink href={href} external arrow>
        Play the {name} levels
      </ButtonLink>
    </Section>
  );
}
