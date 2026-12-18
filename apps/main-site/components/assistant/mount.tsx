'use client';

import dynamic from 'next/dynamic';
import type { ComponentType } from 'react';

/**
 * Build-time gate. `NEXT_PUBLIC_ASSISTANT` is inlined into client code, so in a flag-off build the dynamic import is
 * dead code and the launcher module (and everything it imports) is not emitted at all. A static import in the
 * layout would survive the ternary and ship in a shared chunk.
 */
let Launcher: ComponentType | null = null;
if (process.env.NEXT_PUBLIC_ASSISTANT === '1') {
  Launcher = dynamic(() => import('./launcher').then((m) => m.AssistantLauncher), { ssr: false });
}

export function AssistantMount() {
  return Launcher ? <Launcher /> : null;
}
