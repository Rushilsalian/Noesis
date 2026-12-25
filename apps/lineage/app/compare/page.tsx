import type { Metadata } from 'next';
import { CompareClient } from './compare-client';

export const metadata: Metadata = {
  title: 'Compare lineage files',
  description:
    'Compare two Lineage by Noesis files in your browser: added, removed and changed objects, plus what breaks. Nothing is uploaded.',
};

export default function ComparePage() {
  return <CompareClient />;
}
