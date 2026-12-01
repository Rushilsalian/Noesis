'use client';

import { useState, type FormEvent } from 'react';
import { buttonClass, inputClass } from '../../../components/ui';

type Status = 'idle' | 'sending' | 'approved' | 'error';

export function DeviceApproveForm({ initialCode }: { initialCode: string }) {
  const [code, setCode] = useState(initialCode);
  const [status, setStatus] = useState<Status>('idle');
  const [message, setMessage] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus('sending');
    setMessage(null);
    try {
      const res = await fetch('/api/v1/cli/device/approve', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ userCode: code }),
      });
      if (res.ok) {
        setStatus('approved');
        return;
      }
      setStatus('error');
      setMessage(
        res.status === 429
          ? 'Too many attempts. Wait a few minutes and try again.'
          : res.status === 401
            ? 'Your session expired. Sign in again.'
            : 'That code was not found or has expired. Run the login command again.',
      );
    } catch {
      setStatus('error');
      setMessage('Network error. Try again.');
    }
  }

  if (status === 'approved') {
    return (
      <p role="status" className="text-sm">
        CLI authorised. You can return to your terminal.
      </p>
    );
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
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
      <button type="submit" disabled={status === 'sending' || code.trim() === ''} className={buttonClass}>
        {status === 'sending' ? 'Authorising...' : 'Authorise'}
      </button>
      {message ? (
        <p role="alert" className="text-sm text-red-600">
          {message}
        </p>
      ) : null}
    </form>
  );
}
