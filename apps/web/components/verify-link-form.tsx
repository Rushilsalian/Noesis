'use client';

import { useState, type FormEvent } from 'react';
import { Button } from '@noesis/ui/components/button';
import { Alert, AlertDescription } from '@noesis/ui/components/alert';
import { CircleAlert } from 'lucide-react';

export function VerifyLinkForm({
  token,
  next,
}: {
  token: string;
  next: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, next }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        redirectTo?: string;
        error?: { message?: string };
      };
      if (!res.ok || !body.ok) {
        setBusy(false);
        setError(body.error?.message ?? 'That sign-in link is invalid or has expired.');
        return;
      }
      window.location.assign(body.redirectTo || next || '/app');
    } catch {
      setBusy(false);
      setError('We could not complete sign-in. Please request a new code.');
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      {error ? (
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      <Button type="submit" size="lg" disabled={busy}>
        {busy ? 'Signing you in…' : 'Continue to Noesis'}
      </Button>
    </form>
  );
}

