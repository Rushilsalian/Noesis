'use client';

import { useEffect, useState } from 'react';
import { KeyRound } from 'lucide-react';
import { ListCliTokensResponse, type CliTokenSummary } from '@noesis/shared';
import { Alert, AlertDescription } from '@noesis/ui/components/alert';
import { Badge } from '@noesis/ui/components/badge';
import { Button } from '@noesis/ui/components/button';
import { EmptyState } from '@noesis/ui/layout/states';
import { LoadingState } from '@noesis/ui/layout/states';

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

  if (state.status === 'loading') return <LoadingState label="Loading tokens" rows={2} rowHeight={64} />;
  if (state.status === 'error') {
    return (
      <Alert variant="destructive">
        <AlertDescription>{state.message}</AlertDescription>
      </Alert>
    );
  }
  if (state.tokens.length === 0) {
    return (
      <EmptyState icon={KeyRound} title="No CLI tokens">
        Run <code className="font-mono text-small">noesis-lineage login</code> to authorise the CLI.
      </EmptyState>
    );
  }

  const now = state.loadedAt;
  return (
    <ul className="flex flex-col gap-2">
      {state.tokens.map((t) => {
        const inactive = t.revokedAt !== null || new Date(t.expiresAt).getTime() <= now;
        return (
          <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-3">
            <div>
              <p className="font-medium text-foreground">
                {t.name} <code className="font-mono text-small text-muted-foreground">{t.prefix}...</code>
              </p>
              <p className="text-small text-muted-foreground">
                Created {fmt(t.createdAt)} · Last used {t.lastUsedAt ? fmt(t.lastUsedAt) : 'never'} ·{' '}
                {t.revokedAt ? `Revoked ${fmt(t.revokedAt)}` : `Expires ${fmt(t.expiresAt)}`}
              </p>
            </div>
            {inactive ? (
              <Badge variant="outline" className="text-muted-foreground">Inactive</Badge>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={revoking === t.id}
                onClick={() => revoke(t.id)}
                className="border-danger/50 text-danger hover:bg-danger/10 hover:text-danger"
              >
                Revoke
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
