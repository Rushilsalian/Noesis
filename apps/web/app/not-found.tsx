import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { buttonVariants } from '@noesis/ui/components/button';
import { CenteredCard } from '../components/console/centered-card';

export const metadata: Metadata = { title: 'Page not found' };

export default function NotFound() {
  return (
    <CenteredCard title="Page not found" description="This page does not exist, or you do not have access to it.">
      <Link href="/" className={buttonVariants({ size: 'lg' })}>
        <ArrowLeft aria-hidden="true" />
        Back to home
      </Link>
    </CenteredCard>
  );
}
