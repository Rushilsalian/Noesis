import type { Metadata } from 'next';
import { requireUser } from '@noesis/auth';
import { CenteredCard } from '../../../components/centered-card';
import { NewWorkspaceForm } from '../../../components/new-workspace-form';

export const metadata: Metadata = { title: 'New workspace', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function NewWorkspacePage() {
  await requireUser('/w/new');
  return (
    <CenteredCard
      title="Create your workspace"
      description="A workspace holds your datasources and scans. It starts on the free plan; local files, the CLI and shared reports stay free."
    >
      <NewWorkspaceForm />
    </CenteredCard>
  );
}
