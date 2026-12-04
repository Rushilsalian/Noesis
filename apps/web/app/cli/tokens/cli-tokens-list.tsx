'use client';

import { useEffect, useState } from 'react';
import { ListCliTokensResponse, type CliTokenSummary } from '@noesis/shared';

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; tokens: CliTokenSummary[]; loadedAt: number };

const fmt = (iso: string) => new Date(iso).toLocaleString();

export function CliTokensList() {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [revoking, setRevoking] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/v1/cli/tokens');
        if (cancelled) return;
        if (!res.ok) {
          setState({ status: 'error', message: 'Could not load tokens.' });
          return;
        }
        const parsed = ListCliTokensResponse.safeParse(await res.json());
        if (cancelled) return;
        setState(
          parsed.success
            ? { status: 'ready', tokens: parsed.data.tokens, loadedAt: Date.now() }
            : { status: 'error', message: 'Unexpected response.' },
        );
      } catch {
        if (!cancelled) setState({ status: 'error', message: 'Network error.' });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  async function revoke(id: string) {
    setRevoking(id);
    try {
      const res = await fetch(`/api/v1/cli/tokens/${id}`, { method: 'DELETE' });
      if (!res.ok) setState({ status: 'error', message: 'Could not revoke that token.' });
      else setReloadKey((k) => k + 1);
    } catch {
      setState({ status: 'error', message: 'Network error.' });
    } finally {
      setRevoking(null);
    }
  }

  if (state.status === 'loading') return <p role="status" className="text-sm text-muted-foreground">Loading...</p>;
  if (state.status === 'error') {
    return (
      <p role="alert" className="text-sm text-danger">
        {state.message}
      </p>
    );
  }
  if (state.tokens.length === 0) return <p className="text-sm text-muted-foreground">No CLI tokens.</p>;

  const now = state.loadedAt;
  return (
    <ul className="flex flex-col gap-3">
      {state.tokens.map((t) => {
        const inactive = t.revokedAt !== null || new Date(t.expiresAt).getTime() <= now;
        return (
          <li key={t.id} className="flex items-center justify-between gap-4 rounded-md border border-border p-3 text-sm">
            <div>
              <p className="font-medium">
                {t.name} <code className="text-muted-foreground">{t.prefix}...</code>
              </p>
              <p className="text-muted-foreground">
                Created {fmt(t.createdAt)} · Last used {t.lastUsedAt ? fmt(t.lastUsedAt) : 'never'} ·{' '}
                {t.revokedAt ? `Revoked ${fmt(t.revokedAt)}` : `Expires ${fmt(t.expiresAt)}`}
              </p>
            </div>
            {inactive ? (
              <span className="text-muted-foreground">Inactive</span>
            ) : (
              <button
                type="button"
                disabled={revoking === t.id}
                onClick={() => revoke(t.id)}
                className="rounded-md border border-border px-3 py-1 font-medium disabled:opacity-60"
              >
                Revoke
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
