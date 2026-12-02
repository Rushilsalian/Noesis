import { PageHero, Section } from '../../../components/marketing/blocks';
import { pageMetadata } from '../../../components/marketing/seo';
import { aboutPage, mission, notList, principles } from '../../../content/marketing';

export const dynamic = 'force-static';
export const metadata = pageMetadata('/about', aboutPage.title, aboutPage.description);

export default function AboutPage() {
  return (
    <>
      <PageHero title="About Noesis" lead={aboutPage.lead} />
      <Section title="Why we exist" alt>
        <p className="max-w-3xl">{aboutPage.why}</p>
        <p className="mt-4 max-w-3xl text-muted">{mission.name}</p>
      </Section>
      <Section title="What we are not">
        <ul className="grid max-w-3xl list-disc gap-2 pl-5">
          {notList.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      </Section>
      <Section title="Shared principles" alt>
        <ol className="grid gap-4 md:grid-cols-2">
          {principles.map((p) => (
            <li key={p.title} className="rounded-lg border border-border bg-background p-5">
              <h3 className="font-semibold">{p.title}</h3>
              <p className="mt-2 text-sm text-muted">{p.body}</p>
            </li>
          ))}
        </ol>
      </Section>
      <Section title="Open source">
        <p className="max-w-3xl">{aboutPage.openSource}</p>
      </Section>
    </>
  );
}
