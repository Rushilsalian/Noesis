import type { Metadata } from 'next';
import { InstallGame } from '../../../components/sandbox/install-game';
import { LEVELS } from '../../../lib/game/levels';

export const metadata: Metadata = {
  title: 'Install Lineage',
  description: 'Install the Lineage CLI by Noesis in a guided sandbox, or run the real CLI in your browser.',
};

export default function LineageInstallPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <InstallGame mode="lineage" levels={LEVELS.lineage} />
    </div>
  );
}
