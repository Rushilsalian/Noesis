import type { Metadata } from 'next';
import { InstallGame } from '../../../components/sandbox/install-game';
import { LEVELS } from '../../../lib/game/levels';

export const metadata: Metadata = {
  title: 'Set up Embed',
  description: 'Set up Embed by Noesis step by step: read-only login, tenant column, token route and allowed origins.',
};

export default function EmbedInstallPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <InstallGame mode="embed" levels={LEVELS.embed} />
    </div>
  );
}
