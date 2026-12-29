import type { Metadata } from 'next';
import { C, CodeBlock, H1, H2, Lead, P, Ul } from '../../components/docs/blocks';

export const metadata: Metadata = {
  title: 'CLI documentation',
  description: 'Install and run the open-source Lineage CLI: map SQL Server schemas, views and stored procedures locally with a read-only login.',
};

const SCAN_CMD = `noesis-lineage scan --server localhost --database AdventureWorks --out lineage.json`;

export default function LineageDocsPage() {
  return (
    <article>
      <H1>Lineage by Noesis CLI</H1>
      <Lead>
        Read-only schema and stored-procedure dependency mapping for Microsoft SQL Server, released open source under
        Apache-2.0.
      </Lead>
      <P>
        Lineage connects with a read-only SQL Server login, reads catalog views and T-SQL module definitions via
        sqlglot, and outputs a static JSON graph you can open locally at the <C>lineage.usenoesis.dev</C> viewer. Nothing leaves your machine
        unless you run an explicit share command.
      </P>
      <H2 id="quickstart">Quickstart</H2>
      <CodeBlock title="shell">{SCAN_CMD}</CodeBlock>
      <Ul>
        <li>Reads catalog metadata (<C>sys.objects</C>, <C>sys.sql_modules</C>, <C>sys.columns</C>) read-only.</li>
        <li>Detects table reads, writes, dynamic SQL markers, temp tables, and procedure-to-procedure calls.</li>
        <li>Switch the viewer to <strong>ER diagram</strong> to see tables with their primary and foreign keys.</li>
        <li>Export views directly as SVG, CSV edge lists, or Mermaid diagrams inside the viewer.</li>
      </Ul>
      <H2 id="sharing">Optional workspace sharing</H2>
      <P>
        When your team wants a persistent hosted link, authenticate with <C>noesis-lineage login</C> and run{' '}
        <C>noesis-lineage share lineage.json</C>. Shared reports respect workspace membership roles and optional
        expiry cleanup.
      </P>
    </article>
  );
}

