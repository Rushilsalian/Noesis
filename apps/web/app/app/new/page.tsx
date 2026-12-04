import type { Metadata } from 'next';
import { CenteredCard } from '../../../components/console/centered-card';
import { NewWorkspaceForm } from '../../../components/new-workspace-form';

export const metadata: Metadata = { title: 'New workspace' };

export default function NewWorkspacePage() {
  return (
    <CenteredCard title="Create your workspace" description="A workspace holds your datasources and dashboards.">
      <NewWorkspaceForm />
    </CenteredCard>
  );
}
