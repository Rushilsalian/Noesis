'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { createBrowserSupabase } from '@noesis/db/browser';
import {
  buildRedirectUrl,
  CALLBACK_ERROR_MESSAGE,
  GENERIC_SIGN_IN_ERROR,
  isPlausibleEmail,
  normaliseCode,
  resolveNext,
  safeClientTarget,
  type SignInStatus,
} from './sign-in-logic';
import { buttonClass, inputClass } from './ui';

interface Props {
  next?: string | null;
  callbackError?: boolean;
}

export function SignInForm({ next, callbackError = false }: Props) {
  const router = useRouter();
  const target = resolveNext(next);
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<SignInStatus>('idle');
  const [showCode, setShowCode] = useState(false);
  const [code, setCode] = useState('');
  const [codeStatus, setCodeStatus] = useState<SignInStatus>('idle');
  const [message, setMessage] = useState<string | null>(
    callbackError ? CALLBACK_ERROR_MESSAGE : null,
  );

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!isPlausibleEmail(email)) {
      setStatus('error');
      setMessage('Enter a valid email address.');
      return;
    }
    setStatus('sending');
    setMessage(null);
    try {
      const { error } = await createBrowserSupabase().auth.signInWithOtp({
        email: email.trim(),
        options: {
          emailRedirectTo: buildRedirectUrl(window.location.origin, target),
          shouldCreateUser: true,
        },
      });
      if (error) {
        setStatus('error');
        setMessage(GENERIC_SIGN_IN_ERROR);
        return;
      }
      setStatus('sent');
    } catch {
      setStatus('error');
      setMessage(GENERIC_SIGN_IN_ERROR);
    }
  }

  async function onVerify(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setCodeStatus('sending');
    setMessage(null);
    try {
      const { error } = await createBrowserSupabase().auth.verifyOtp({
        email: email.trim(),
        token: code,
        type: 'email',
      });
      if (error) {
        setCodeStatus('error');
        setMessage('That code is invalid or expired.');
        return;
      }
      router.push(safeClientTarget(target));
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
        <p role="alert" className="text-sm text-danger">
          {message}
        </p>
      ) : null}

      {status === 'sent' ? (
        <div role="status" className="flex flex-col gap-2">
          <h2 className="text-lg font-medium">Check your email</h2>
          <p className="text-sm text-muted">
            We sent a sign-in link to {email.trim()}. Open it on this device to continue.
          </p>
        </div>
      ) : (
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
            placeholder="you@company.com"
            className={inputClass}
          />
          <button type="submit" disabled={sending} className={buttonClass}>
            {sending ? 'Sending…' : 'Email me a sign-in link'}
          </button>
        </form>
      )}

      {status === 'sent' ? (
        <div className="flex flex-col gap-3">
          {!showCode ? (
            <button
              type="button"
              onClick={() => setShowCode(true)}
              className="self-start text-sm text-accent underline"
            >
              Have a code?
            </button>
          ) : (
            <form onSubmit={onVerify} className="flex flex-col gap-3">
              <label htmlFor="code" className="text-sm font-medium">
                6-digit code
              </label>
              <input
                id="code"
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(normaliseCode(e.target.value))}
                className={inputClass}
              />
              <button
                type="submit"
                disabled={codeStatus === 'sending' || code.length !== 6}
                className={buttonClass}
              >
                {codeStatus === 'sending' ? 'Verifying…' : 'Verify code'}
              </button>
            </form>
          )}
        </div>
      ) : null}
    </div>
  );
}
