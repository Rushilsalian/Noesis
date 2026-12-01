import { safeNext } from '@noesis/db/auth';
import { SignInForm } from '../../components/sign-in-form';

type SearchParams = Promise<{ next?: string | string[]; error?: string | string[] }>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function SignInPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const next = safeNext(first(params.next), '/map');
  const callbackError = first(params.error) === 'callback';

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 px-6 py-16">
      <h1 className="text-2xl font-semibold tracking-tight">Sign in to Noesis Atlas</h1>
      <SignInForm next={next} callbackError={callbackError} />
    </main>
  );
}
