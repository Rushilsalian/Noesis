import type { Metadata } from 'next';
import { LineageFileViewer } from './lineage-file-viewer';

export const metadata: Metadata = {
  title: 'Lineage viewer',
  description: 'Open a Noesis Lineage file in your browser. The file never leaves your machine.',
};

export default function LineagePage() {
  return <LineageFileViewer />;
}
