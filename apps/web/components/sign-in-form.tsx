'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { createBrowserSupabase } from '@noesis/db/browser';
import { buildCallbackUrl, isPlausibleEmail, isValidOtpCode, safeNext } from '@noesis/shared';
import {
  CALLBACK_ERROR_MESSAGE,
  GENERIC_SIGN_IN_ERROR,
  normaliseCode,
  OTP_CODE_ENABLED,
  type SignInStatus,
} from './sign-in-logic';
import { CircleAlert, Mail } from 'lucide-react';
import { Alert, AlertDescription } from '@noesis/ui/components/alert';
import { Button } from '@noesis/ui/components/button';
import { Input } from '@noesis/ui/components/input';
import { Label } from '@noesis/ui/components/label';

interface Props {
  next?: string | null;
  callbackError?: boolean;
}

export function SignInForm({ next, callbackError = false }: Props) {
  const router = useRouter();
  // The server already validated `next`; validate again before any navigation.
  const target = safeNext(next, '/app');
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
          emailRedirectTo: buildCallbackUrl(window.location.origin, target),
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
    if (!isPlausibleEmail(email) || !isValidOtpCode(code)) {
      setCodeStatus('error');
      setMessage('Enter the code from the email.');
      return;
    }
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
      router.push(safeNext(target, '/app'));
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
        <div role="status" className="flex flex-col gap-2 rounded-lg border bg-muted p-4">
          <h2 className="flex items-center gap-2 text-h3 text-foreground">
            <Mail aria-hidden="true" className="size-5" />
            Check your email
          </h2>
          <p className="text-muted-foreground">
            We sent a sign-in link to {email.trim()}. Open it on this device to continue.
          </p>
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
            {sending ? 'Sending…' : 'Email me a sign-in link'}
          </Button>
        </form>
      )}

      {status === 'sent' && OTP_CODE_ENABLED ? (
        <div className="flex flex-col gap-3">
          {!showCode ? (
            <Button type="button" variant="link" onClick={() => setShowCode(true)} className="self-start px-0">
              Have a code?
            </Button>
          ) : (
            <form onSubmit={onVerify} className="flex flex-col gap-3">
              <Label htmlFor="code">Code from the email</Label>
              <Input
                id="code"
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6,10}"
                maxLength={10}
                value={code}
                onChange={(e) => setCode(normaliseCode(e.target.value))}
                className="font-mono tracking-widest"
              />
              <Button type="submit" disabled={codeStatus === 'sending' || !isValidOtpCode(code)}>
                {codeStatus === 'sending' ? 'Verifying…' : 'Verify code'}
              </Button>
            </form>
          )}
        </div>
      ) : null}
    </div>
  );
}
