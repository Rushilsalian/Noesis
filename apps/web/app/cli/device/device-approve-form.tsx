'use client';

import { useState, type FormEvent } from 'react';
import { DeviceLookupResponse } from '@noesis/shared';
import { buttonClass, inputClass } from '../../../components/ui';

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
      <p role="status" className="text-sm">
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
        <p role="alert" className="rounded-md border border-border p-3 text-sm font-medium">
          Only approve if you just ran <code>noesis-lineage login</code> yourself.
        </p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          <dt className="text-muted-foreground">Started</dt>
          <dd>{c.minutesAgo === 0 ? 'less than a minute ago' : `${c.minutesAgo} min ago`}</dd>
          <dt className="text-muted-foreground">Approximate location</dt>
          <dd>{c.country ?? 'unknown'}</dd>
        </dl>
        <div className="text-sm">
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
        <div className="flex gap-3">
          <button type="button" disabled={busy} onClick={() => decide('approve')} className={buttonClass}>
            Approve
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => decide('deny')}
            className="rounded-md border border-border px-4 py-2 font-medium disabled:opacity-60"
          >
            Deny
          </button>
        </div>
        {message ? (
          <p role="alert" className="text-sm text-danger">
            {message}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <form onSubmit={onLookup} className="flex flex-col gap-3">
      <label htmlFor="user-code" className="text-sm font-medium">
        Code
      </label>
      <input
        id="user-code"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        maxLength={12}
        placeholder="ABCD-EFGH"
        className={`${inputClass} font-mono uppercase tracking-widest`}
      />
      <button type="submit" disabled={busy || code.trim() === ''} className={buttonClass}>
        {busy ? 'Checking...' : 'Continue'}
      </button>
      {message ? (
        <p role="alert" className="text-sm text-danger">
          {message}
        </p>
      ) : null}
    </form>
  );
}
