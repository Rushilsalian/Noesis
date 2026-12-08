'use client';

import { useState, type FormEvent } from 'react';
import { Button } from '@noesis/ui/components/button';

export function VerifyLinkForm({ token, next }: { token: string; next: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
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
      location.assign(body.redirectTo || next || '/map');
    } catch {
      setBusy(false);
      setError('We could not complete sign-in. Request a new code.');
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      {error ? (
        <p role="alert" className="text-small text-danger">
          {error}
        </p>
      ) : null}
      <Button type="submit" size="lg" disabled={busy}>
        {busy ? 'Signing in...' : 'Continue to Atlas by Noesis'}
      </Button>
    </form>
  );
}

