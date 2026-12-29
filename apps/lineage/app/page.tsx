import type { Metadata } from 'next';
import { LineageFileViewer } from './lineage-file-viewer';

export const metadata: Metadata = {
  title: 'SQL lineage viewer',
  description: 'Explore SQL Server and PostgreSQL lineage in your browser: tables, views, procedures and column impact. Files you open never leave your machine.',
};

export default function LineagePage() {
  return <LineageFileViewer />;
}
