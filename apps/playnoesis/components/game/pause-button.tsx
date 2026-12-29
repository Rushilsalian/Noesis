'use client';

import { Pause, Play } from 'lucide-react';
import { GameButton } from './fx';

export function PauseButton({ paused, onToggle }: { paused: boolean; onToggle: () => void }) {
  const Icon = paused ? Play : Pause;
  return (
    <GameButton variant={paused ? 'success' : 'ghost'} className="px-3 py-1.5 text-caption" onClick={onToggle}>
      <Icon className="size-4" aria-hidden /> {paused ? 'Resume' : 'Pause'}
    </GameButton>
  );
}
