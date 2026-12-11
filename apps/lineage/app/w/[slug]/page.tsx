import { redirect } from 'next/navigation';

/** Scans and connections arrive in M8; until then a workspace opens on its billing page. */
export default async function WorkspaceHome({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  redirect(`/w/${slug}/billing`);
}
