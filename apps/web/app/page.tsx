import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { buttonVariants } from '@noesis/ui/components/button';
import { CenteredCard } from '../components/console/centered-card';

export default function Page() {
  return (
    <CenteredCard title="Embed by Noesis" description="Embedded, multi-tenant dashboards for your SaaS product.">
      <Link href="/sign-in" className={buttonVariants({ size: 'lg' })}>
        Sign in
        <ArrowRight aria-hidden="true" />
      </Link>
    </CenteredCard>
  );
}
