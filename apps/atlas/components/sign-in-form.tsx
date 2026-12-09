'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@noesis/ui/components/button';
import { Input } from '@noesis/ui/components/input';
import { Label } from '@noesis/ui/components/label';
import { isPlausibleEmail, isValidOtpCode } from '@noesis/shared';

type Status = 'idle' | 'sending' | 'sent' | 'verifying' | 'error';

export function SignInForm({ next, callbackError }: { next: string; callbackError: boolean }) {
  const target = next || '/map';
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [cooldownS, setCooldownS] = useState(0);
  const [error, setError] = useState<string | null>(
    callbackError ? 'That sign-in link is invalid or has expired. Request a new code.' : null,
  );

  useEffect(() => {
    if (cooldownS <= 0) return;
    const t = setTimeout(() => setCooldownS((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldownS]);

  async function sendCode() {
    const trimmed = email.trim();
    if (!isPlausibleEmail(trimmed)) {
      setStatus('error');
      setError('Enter a valid email address.');
      return;
    }
    setStatus('sending');
    setError(null);
    try {
      const res = await fetch('/api/auth/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmed, next: target }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
      if (!res.ok) {
        setStatus(sentTo ? 'sent' : 'error');
        setError(body.error?.message ?? 'We could not send the sign-in email. Try again in a moment.');
        const retry = Number.parseInt(res.headers.get('Retry-After') ?? '', 10);
        if (Number.isFinite(retry) && retry > 0) setCooldownS(retry);
        return;
      }
      setSentTo(trimmed);
      setStatus('sent');
      setCooldownS(60);
    } catch {
      setStatus('error');
      setError('We could not send the sign-in email. Try again in a moment.');
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await sendCode();
  }

  async function onVerify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const token = code.replace(/\D/g, '').slice(0, 6);
    const address = email.trim();
    if (!isPlausibleEmail(address)) {
      setStatus('error');
      setError('Enter your email address first.');
      return;
    }
    if (!isValidOtpCode(token)) {
      setStatus('error');
      setError('Enter the 6-digit code from the email.');
      return;
    }
    setStatus('verifying');
    setError(null);
    try {
      const res = await fetch('/api/auth/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: address, code: token, next: target }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        redirectTo?: string;
        error?: { message?: string };
      };
      if (!res.ok || !body.ok) {
        setStatus('sent');
        setError(body.error?.message ?? 'That code is invalid or expired.');
        return;
      }
      location.assign(body.redirectTo || '/map');
    } catch {
      setStatus('sent');
      setError('We could not verify the code. Try again in a moment.');
    }
  }

  const busy = status === 'sending' || status === 'verifying';

  return (
    <div className="flex flex-col gap-4">
      {error ? (
        <p role="alert" className="text-small text-danger">
          {error}
        </p>
      ) : null}

      {sentTo ? (
        <>
          <p role="status" className="text-small text-muted-foreground">
            Check your inbox. We sent a 6-digit sign-in code (and one-click link) to {sentTo}.
          </p>
          <form onSubmit={onVerify} className="flex flex-col gap-3" noValidate>
            <Label htmlFor="code">6-digit code</Label>
            <Input
              id="code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              className="font-mono tracking-widest"
            />
            <Button type="submit" size="lg" disabled={busy || !isValidOtpCode(code)}>
              {status === 'verifying' ? 'Verifying...' : 'Verify code'}
            </Button>
          </form>
          <div className="flex items-center justify-between text-caption text-muted-foreground">
            <Button
              type="button"
              variant="link"
              size="sm"
              className="px-0"
              disabled={busy || cooldownS > 0}
              onClick={() => void sendCode()}
            >
              {cooldownS > 0 ? `Resend in ${cooldownS}s` : 'Resend code'}
            </Button>
            <Button
              type="button"
              variant="link"
              size="sm"
              className="px-0"
              onClick={() => {
                setSentTo(null);
                setStatus('idle');
                setCode('');
                setError(null);
              }}
            >
              Change email
            </Button>
          </div>
        </>
      ) : (
        <form onSubmit={onSubmit} className="flex flex-col gap-3" noValidate>
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Button type="submit" size="lg" disabled={busy}>
            {status === 'sending' ? 'Sending...' : 'Email me a sign-in code'}
          </Button>
        </form>
      )}
    </div>
  );
}
