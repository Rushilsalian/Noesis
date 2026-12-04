import { PageHero, Section } from '../../components/blocks';
import { pageMetadata } from '../../components/seo';
import { aboutPage, mission, notList, principles, problems } from '../../content/marketing';

export const dynamic = 'force-static';
export const metadata = pageMetadata('/about', aboutPage.title, aboutPage.description);

export default function AboutPage() {
  return (
    <>
      <PageHero eyebrow="About" title="About Noesis" lead={aboutPage.lead} />
      <Section id="why" eyebrow="Why we exist" title="Useful data is usually locked away.">
        <div className="grid gap-12 lg:grid-cols-[1fr_1fr] lg:gap-16">
          <div className="max-w-prose space-y-5 text-lg text-pretty">
            <p>{aboutPage.why}</p>
            <p className="text-muted-foreground">{mission.name}</p>
          </div>
          <ul className="grid gap-px self-start overflow-hidden rounded-xl border border-border bg-border">
            {problems.map((p) => (
              <li key={p} className="bg-card p-5 text-sm text-pretty text-muted-foreground">
                {p}
              </li>
            ))}
          </ul>
        </div>
      </Section>
      <Section id="principles" tone="muted" eyebrow="Shared principles" title="How we build.">
        <ol className="grid gap-px overflow-hidden rounded-xl border border-border bg-border md:grid-cols-2 lg:grid-cols-3">
          {principles.map((p, i) => (
            <li key={p.title} className="flex flex-col gap-2 bg-card p-6 sm:p-7">
              <span aria-hidden="true" className="font-mono text-caption text-primary">
                {String(i + 1).padStart(2, '0')}
              </span>
              <h3 className="text-h3 font-semibold">{p.title}</h3>
              <p className="text-sm text-pretty text-muted-foreground">{p.body}</p>
            </li>
          ))}
        </ol>
      </Section>
      <Section id="not" eyebrow="What we are not" title="Clear about our limits.">
        <ul className="grid max-w-3xl gap-4">
          {notList.map((n) => (
            <li key={n} className="border-l-2 border-primary pl-5 text-lg text-pretty">
              {n}
            </li>
          ))}
        </ul>
      </Section>
      <Section id="open-source" tone="muted" eyebrow="Open source" title="Open where it helps adoption.">
        <p className="max-w-3xl text-lg text-pretty">{aboutPage.openSource}</p>
      </Section>
    </>
  );
}
