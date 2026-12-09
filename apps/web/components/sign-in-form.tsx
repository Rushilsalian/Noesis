'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { isPlausibleEmail, isValidOtpCode } from '@noesis/shared';
import { CircleAlert, Mail } from 'lucide-react';
import { Alert, AlertDescription } from '@noesis/ui/components/alert';
import { Button } from '@noesis/ui/components/button';
import { Input } from '@noesis/ui/components/input';
import { Label } from '@noesis/ui/components/label';
import {
  CALLBACK_ERROR_MESSAGE,
  GENERIC_SIGN_IN_ERROR,
  normaliseCode,
  type SignInStatus,
} from './sign-in-logic';

interface Props {
  next?: string | null;
  callbackError?: boolean;
}

export function SignInForm({ next, callbackError = false }: Props) {
  const router = useRouter();
  const target = next || '/app';
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<SignInStatus>('idle');
  const [code, setCode] = useState('');
  const [codeStatus, setCodeStatus] = useState<SignInStatus>('idle');
  const [cooldownS, setCooldownS] = useState(0);
  const [message, setMessage] = useState<string | null>(
    callbackError ? CALLBACK_ERROR_MESSAGE : null,
  );

  useEffect(() => {
    if (cooldownS <= 0) return;
    const t = setTimeout(() => setCooldownS((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldownS]);

  async function sendCode() {
    if (!isPlausibleEmail(email)) {
      setStatus('error');
      setMessage('Enter a valid email address.');
      return;
    }
    setStatus('sending');
    setMessage(null);
    try {
      const res = await fetch('/api/auth/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), next: target }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
      if (!res.ok) {
        setStatus(status === 'sent' ? 'sent' : 'error');
        setMessage(body.error?.message ?? GENERIC_SIGN_IN_ERROR);
        const retry = Number.parseInt(res.headers.get('Retry-After') ?? '', 10);
        if (Number.isFinite(retry) && retry > 0) setCooldownS(retry);
        return;
      }
      setStatus('sent');
      setCooldownS(60);
    } catch {
      setStatus('error');
      setMessage(GENERIC_SIGN_IN_ERROR);
    }
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    await sendCode();
  }

  async function onVerify(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!isPlausibleEmail(email) || !isValidOtpCode(code)) {
      setCodeStatus('error');
      setMessage('Enter the 6-digit code from the email.');
      return;
    }
    setCodeStatus('sending');
    setMessage(null);
    try {
      const res = await fetch('/api/auth/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), code, next: target }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        redirectTo?: string;
        error?: { message?: string };
      };
      if (!res.ok || !body.ok) {
        setCodeStatus('error');
        setMessage(body.error?.message ?? 'That code is invalid or expired.');
        return;
      }
      const dest = body.redirectTo || '/app';
      if (dest.startsWith('http://') || dest.startsWith('https://')) {
        window.location.assign(dest);
        return;
      }
      router.push(dest);
      router.refresh();
    } catch {
      setCodeStatus('error');
      setMessage(GENERIC_SIGN_IN_ERROR);
    }
  }

  const sending = status === 'sending';

  return (
    <div className="flex flex-col gap-6">
      {message ? (
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertDescription>{message}</AlertDescription>
        </Alert>
      ) : null}

      {status === 'sent' ? (
        <div className="flex flex-col gap-4">
          <div role="status" className="flex flex-col gap-2 rounded-lg border bg-muted p-4">
            <h2 className="flex items-center gap-2 text-h3 text-foreground">
              <Mail aria-hidden="true" className="size-5" />
              Check your email
            </h2>
            <p className="text-muted-foreground">
              We sent a 6-digit sign-in code (and one-click link) to {email.trim()}.
            </p>
          </div>

          <form onSubmit={onVerify} className="flex flex-col gap-3" noValidate>
            <Label htmlFor="code">6-digit code</Label>
            <Input
              id="code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(normaliseCode(e.target.value))}
              placeholder="000000"
              className="font-mono tracking-widest"
            />
            <Button type="submit" size="lg" disabled={codeStatus === 'sending' || !isValidOtpCode(code)}>
              {codeStatus === 'sending' ? 'Verifying…' : 'Verify code'}
            </Button>
          </form>

          <div className="flex items-center justify-between text-caption text-muted-foreground">
            <Button
              type="button"
              variant="link"
              className="px-0"
              disabled={sending || cooldownS > 0}
              onClick={() => void sendCode()}
            >
              {cooldownS > 0 ? `Resend code in ${cooldownS}s` : 'Resend code'}
            </Button>
            <Button
              type="button"
              variant="link"
              className="px-0"
              onClick={() => {
                setStatus('idle');
                setCode('');
                setMessage(null);
              }}
            >
              Use another email
            </Button>
          </div>
        </div>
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
            placeholder="you@company.com"
          />
          <Button type="submit" size="lg" disabled={sending}>
            {sending ? 'Sending code…' : 'Email me a sign-in code'}
          </Button>
        </form>
      )}
    </div>
  );
}
