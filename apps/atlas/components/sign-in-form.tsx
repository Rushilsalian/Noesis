'use client';

import { useState, type FormEvent } from 'react';
import { createBrowserSupabase } from '@noesis/db/browser';
import { buildCallbackUrl, isPlausibleEmail, isValidOtpCode, safeNext } from '@noesis/shared';

const OTP_CODE_ENABLED = process.env.NEXT_PUBLIC_NOESIS_OTP_CODE === '1';

type Status = 'idle' | 'sending' | 'sent' | 'verifying' | 'error';

const input =
  'min-h-11 w-full rounded-md border border-border bg-background px-3 text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';
const button =
  'min-h-11 rounded-md bg-primary px-5 font-medium text-primary-foreground disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

export function SignInForm({ next, callbackError }: { next: string; callbackError: boolean }) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(
    callbackError ? 'That sign-in link is invalid or has expired. Request a new one.' : null,
  );
  const [showCode, setShowCode] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = email.trim();
    if (!isPlausibleEmail(trimmed)) {
      setStatus('error');
      setError('Enter a valid email address.');
      return;
    }
    setStatus('sending');
    setError(null);
    try {
      const supabase = createBrowserSupabase();
      const { error: err } = await supabase.auth.signInWithOtp({
        email: trimmed,
        options: {
          shouldCreateUser: true,
          emailRedirectTo: buildCallbackUrl(location.origin, next),
        },
      });
      if (err) {
        setStatus('error');
        setError('We could not send the sign-in email. Try again in a moment.');
        return;
      }
      setSentTo(trimmed);
      setStatus('sent');
    } catch {
      setStatus('error');
      setError('We could not send the sign-in email. Try again in a moment.');
    }
  }

  async function onVerify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const token = code.trim();
    const address = email.trim();
    if (!isPlausibleEmail(address)) {
      setStatus('error');
      setError('Enter your email address first.');
      return;
    }
    if (!isValidOtpCode(token)) {
      setStatus('error');
      setError('Enter the code from the email.');
      return;
    }
    setStatus('verifying');
    setError(null);
    try {
      const supabase = createBrowserSupabase();
      const { error: err } = await supabase.auth.verifyOtp({
        email: address,
        token,
        type: 'email',
      });
      if (err) {
        setStatus('error');
        setError('That code is invalid or has expired.');
        return;
      }
      location.assign(safeNext(next, '/map'));
    } catch {
      setStatus('error');
      setError('We could not verify the code. Try again in a moment.');
    }
  }

  const busy = status === 'sending' || status === 'verifying';

  return (
    <div className="flex flex-col gap-4">
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}

      {sentTo ? (
        <p role="status" className="text-sm text-muted-foreground">
          Check your inbox. We sent a sign-in link to {sentTo}.
        </p>
      ) : null}

      <form onSubmit={onSubmit} className="flex flex-col gap-3" noValidate>
        <label htmlFor="email" className="text-sm font-medium">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={input}
        />
        <button type="submit" disabled={busy} className={button}>
          {status === 'sending' ? 'Sending...' : sentTo ? 'Resend link' : 'Email me a link'}
        </button>
      </form>

      {!OTP_CODE_ENABLED ? null : !showCode ? (
        <button
          type="button"
          onClick={() => setShowCode(true)}
          className="self-start text-sm underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Have a code?
        </button>
      ) : (
        <form onSubmit={onVerify} className="flex flex-col gap-3" noValidate>
          <label htmlFor="code" className="text-sm font-medium">
            Code from the email
          </label>
          <input
            id="code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className={input}
          />
          <button type="submit" disabled={busy} className={button}>
            {status === 'verifying' ? 'Verifying...' : 'Verify code'}
          </button>
        </form>
      )}
    </div>
  );
}
