import { renderOgCard, ogContentType, ogSize } from '../_og/og-card';

export const dynamic = 'force-static';
export const alt = 'GitQL: Version control for database schemas.';
export const size = ogSize;
export const contentType = ogContentType;

export default async function OpengraphImage() {
  return renderOgCard({
    eyebrow: 'GitQL',
    title: 'Version control for database schemas.',
    body: 'Commit, diff, branch, merge, plan and apply. Early access.',
  });
}
