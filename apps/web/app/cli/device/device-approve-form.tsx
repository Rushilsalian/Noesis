'use client';

import { useState, type FormEvent } from 'react';
import { DeviceLookupResponse } from '@noesis/shared';
import { CircleCheck, ShieldAlert } from 'lucide-react';
import { Alert, AlertDescription } from '@noesis/ui/components/alert';
import { Button } from '@noesis/ui/components/button';
import { Input } from '@noesis/ui/components/input';
import { Label } from '@noesis/ui/components/label';

type Step =
  | { name: 'enter' }
  | { name: 'confirm'; context: DeviceLookupResponse }
  | { name: 'done'; outcome: 'approved' | 'denied' };

async function post(path: string, userCode: string): Promise<Response> {
  return fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ userCode }),
  });
}

function errorFor(status: number): string {
  if (status === 429) return 'Too many attempts. Wait a few minutes and try again.';
  if (status === 401) return 'Your session expired. Sign in again.';
  return 'That code was not found or has expired. Run the login command again.';
}

export function DeviceApproveForm() {
  const [code, setCode] = useState('');
  const [step, setStep] = useState<Step>({ name: 'enter' });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function onLookup(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const res = await post('/api/v1/cli/device/lookup', code);
      if (!res.ok) {
        setMessage(errorFor(res.status));
        return;
      }
      const parsed = DeviceLookupResponse.safeParse(await res.json());
      if (!parsed.success) {
        setMessage('Unexpected response. Try again.');
        return;
      }
      setStep({ name: 'confirm', context: parsed.data });
    } catch {
      setMessage('Network error. Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function decide(kind: 'approve' | 'deny') {
    setBusy(true);
    setMessage(null);
    try {
      const res = await post(`/api/v1/cli/device/${kind}`, code);
      if (!res.ok) {
        setMessage(errorFor(res.status));
        return;
      }
      setStep({ name: 'done', outcome: kind === 'approve' ? 'approved' : 'denied' });
    } catch {
      setMessage('Network error. Try again.');
    } finally {
      setBusy(false);
    }
  }

  if (step.name === 'done') {
    return (
      <p role="status" className="flex items-start gap-2 text-foreground">
        <CircleCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
        {step.outcome === 'approved'
          ? 'CLI authorised. You can return to your terminal.'
          : 'Request denied. Nothing was authorised.'}
      </p>
    );
  }

  if (step.name === 'confirm') {
    const c = step.context;
    return (
      <div className="flex flex-col gap-4">
        <Alert>
          <ShieldAlert aria-hidden="true" />
          <AlertDescription className="font-medium text-foreground">
            Only approve if you just ran <code className="font-mono text-small">noesis-lineage login</code> yourself.
          </AlertDescription>
        </Alert>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
          <dt className="text-muted-foreground">Started</dt>
          <dd>{c.minutesAgo === 0 ? 'less than a minute ago' : `${c.minutesAgo} min ago`}</dd>
          <dt className="text-muted-foreground">Approximate location</dt>
          <dd>{c.country ?? 'unknown'}</dd>
        </dl>
        <div>
          <p className="text-muted-foreground">Reported by the device, unverified:</p>
          <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
            <dt className="text-muted-foreground">Client</dt>
            <dd>{c.clientName ?? 'not reported'}</dd>
            <dt className="text-muted-foreground">Version</dt>
            <dd>{c.clientVersion ?? 'not reported'}</dd>
            <dt className="text-muted-foreground">User agent</dt>
            <dd className="break-all">{c.userAgent ?? 'not reported'}</dd>
          </dl>
        </div>
        <div className="flex gap-2">
          <Button type="button" disabled={busy} onClick={() => decide('approve')}>
            Approve
          </Button>
          <Button type="button" variant="outline" disabled={busy} onClick={() => decide('deny')}>
            Deny
          </Button>
        </div>
        {message ? (
          <Alert variant="destructive">
            <AlertDescription>{message}</AlertDescription>
          </Alert>
        ) : null}
      </div>
    );
  }

  return (
    <form onSubmit={onLookup} className="flex flex-col gap-3">
      <Label htmlFor="user-code">Code</Label>
      <Input
        id="user-code"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        maxLength={12}
        placeholder="ABCD-EFGH"
        className="font-mono uppercase tracking-widest"
      />
      <Button type="submit" size="lg" disabled={busy || code.trim() === ''}>
        {busy ? 'Checking...' : 'Continue'}
      </Button>
      {message ? (
        <Alert variant="destructive">
          <AlertDescription>{message}</AlertDescription>
        </Alert>
      ) : null}
    </form>
  );
}
