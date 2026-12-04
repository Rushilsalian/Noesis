import type { Metadata } from 'next';
import type { ReactNode } from 'react';

// Temporary Phase 4.5 design-direction previews; removed in step 4. Never indexed, not in any sitemap.
export const metadata: Metadata = {
  title: 'Design preview',
  robots: { index: false, follow: false },
};

export default function DesignPreviewLayout({ children }: { children: ReactNode }) {
  return children;
}
