import type { ReactNode } from 'react';
import { PageHeader } from '../console-ui';
import { ApiKeysPanel } from './api-keys-panel';
import { canManageEmbed } from './embed-settings-logic';
import { OriginsPanel } from './origins-panel';

export function EmbedSettings({ workspaceId, role }: { workspaceId: string; role: string }): ReactNode {
  if (!canManageEmbed(role)) {
    return (
      <section data-testid="embed-settings-restricted">
        <PageHeader title="Embed settings" />
        <div role="note" className="rounded-md border border-border p-4 text-sm">
          <p className="font-medium">Ask an admin</p>
          <p className="mt-1 text-muted-foreground">
            API keys and allowed origins can only be managed by workspace owners and admins. Ask one of them to set up
            Embed for this workspace.
          </p>
        </div>
      </section>
    );
  }
  return (
    <section data-testid="embed-settings-page">
      <PageHeader
        title="Embed settings"
        description="API keys let your backend mint embed tokens. Allowed origins control which websites can show your dashboards."
      />
      <ApiKeysPanel workspaceId={workspaceId} />
      <OriginsPanel workspaceId={workspaceId} />
    </section>
  );
}
