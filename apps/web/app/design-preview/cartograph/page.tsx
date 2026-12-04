import type { Metadata } from 'next';
import { DirectionPreview } from '../_components/direction-preview';
import { parseScheme } from '../_components/types';
import { fonts } from './fonts';
import { tokens } from './tokens';

export const metadata: Metadata = {
  title: 'Design preview: Cartograph',
  robots: { index: false, follow: false },
};

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  return <DirectionPreview tokens={tokens} fonts={fonts} scheme={parseScheme(sp.scheme)} />;
}
