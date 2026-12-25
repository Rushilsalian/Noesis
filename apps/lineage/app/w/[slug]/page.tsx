import { redirect } from 'next/navigation';

/** A workspace opens on its scans. */
export default async function WorkspaceHome({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  redirect(`/w/${slug}/scans`);
}
