import type { ReactNode } from 'react';
import { requireUser } from '@noesis/auth';

export default async function ConsoleLayout({ children }: { children: ReactNode }) {
  await requireUser('/app');
  return <>{children}</>;
}
