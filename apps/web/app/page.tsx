import Link from 'next/link';

export default function Page() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col items-start justify-center gap-6 px-6">
      <h1 className="text-4xl font-semibold tracking-tight">Noesis</h1>
      <p className="text-lg text-muted-foreground">
        Embedded, multi-tenant dashboards for your SaaS product.
      </p>
      <Link
        href="/sign-in"
        className="rounded-md bg-primary px-4 py-2 font-medium text-primary-foreground"
      >
        Sign in
      </Link>
    </main>
  );
}
