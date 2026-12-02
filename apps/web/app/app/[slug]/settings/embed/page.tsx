import type { Metadata } from 'next';
import { EmbedSettings } from '../../../../../components/console/embed-settings/embed-settings';
import { getWorkspaceContext } from '../../workspace-context';

export const metadata: Metadata = { title: 'Embed settings' };

export default async function EmbedSettingsPage({ params }: { params: Promise<{ slug: string }> }) {
  const ws = await getWorkspaceContext(params);
  // Owners and admins manage keys and origins; other roles see an ask-an-admin note (the API enforces it too).
  return <EmbedSettings workspaceId={ws.workspaceId} role={ws.role} />;
}
