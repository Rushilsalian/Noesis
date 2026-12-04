import type { Metadata } from 'next';
import { NewWorkspaceForm } from '../../../components/new-workspace-form';

export const metadata: Metadata = { title: 'New workspace' };

export default function NewWorkspacePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 px-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Create your workspace</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          A workspace holds your datasources and dashboards.
        </p>
      </div>
      <NewWorkspaceForm />
    </main>
  );
}
