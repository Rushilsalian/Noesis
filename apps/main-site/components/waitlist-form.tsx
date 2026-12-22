'use client';

import { useId, useRef, useState, type FormEvent } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { WaitlistResponseSchema, type ProductStatus } from '@noesis/shared';
import { trackEvent } from '../lib/analytics';

export interface WaitlistFormProps {
  productSlug: string;
  productName: string;
  /** Product status; picks the wording for beta invites, early access, or Lab R&D updates. */
  status?: ProductStatus;
  source?: string;
}

interface WaitlistWording {
  /** What the person signs up for, as in "Email me about <product> <topic>". */
  readonly topic: string;
  readonly listName: string;
  readonly followUp: string;
  readonly button: string;
  readonly footnote: string;
}

function wordingFor(status: ProductStatus | undefined, productName: string): WaitlistWording {
  if (status === 'research') {
    return {
      topic: 'R&D updates',
      listName: `${productName} R&D updates list`,
      followUp: `will email you when ${productName} by Noesis moves out of Noesis Lab`,
      button: `Follow ${productName}`,
      footnote: 'One email when it leaves the Lab. Nothing else.',
    };
  }
  if (status === 'beta') {
    return {
      topic: 'beta access',
      listName: `${productName} beta list`,
      followUp: `will reach out when we onboard the next group of ${productName} by Noesis beta users`,
      button: `Join ${productName} beta`,
      footnote: 'Free during the beta.',
    };
  }
  return {
    topic: 'early access',
    listName: `${productName} early-access waitlist`,
    followUp: `will reach out when we onboard the next batch of design partners for ${productName} by Noesis`,
    button: `Join ${productName} waitlist`,
    footnote: 'Free during early access.',
  };
}

interface FieldErrors {
  email?: string | undefined;
  consent?: string | undefined;
  form?: string | undefined;
}

export function WaitlistForm({ productSlug, productName, status, source = 'product-page' }: WaitlistFormProps) {
  const wording = wordingFor(status, productName);
  const emailId = useId();
  const nameId = useId();
  const companyId = useId();
  const roleId = useId();
  const consentId = useId();
  const websiteId = useId();
  const errorSummaryRef = useRef<HTMLDivElement>(null);

  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [role, setRole] = useState('');
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [done, setDone] = useState<{ alreadyJoined: boolean } | null>(null);

  function validateClient(): FieldErrors {
    const next: FieldErrors = {};
    const trimmed = email.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      next.email = 'Enter a valid work or personal email address.';
    }
    if (!consent) {
      next.consent = `Please confirm that we may contact you about ${wording.topic}.`;
    }
    return next;
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const clientErrors = validateClient();
    if (clientErrors.email || clientErrors.consent) {
      setErrors(clientErrors);
      setTimeout(() => errorSummaryRef.current?.focus(), 0);
      return;
    }

    setSubmitting(true);
    setErrors({});

    try {
      const res = await fetch('/api/waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productSlug,
          email: email.trim(),
          ...(name.trim() ? { name: name.trim() } : {}),
          ...(company.trim() ? { company: company.trim() } : {}),
          ...(role.trim() ? { role: role.trim() } : {}),
          source,
          consent: true,
          website,
        }),
      });

      const json: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        const msg =
          json && typeof json === 'object' && 'error' in json && typeof json.error === 'string'
            ? json.error
            : 'Could not join the waitlist right now. Please try again.';
        setErrors({ form: msg });
        setTimeout(() => errorSummaryRef.current?.focus(), 0);
        return;
      }

      const parsed = WaitlistResponseSchema.safeParse(json);
      const alreadyJoined = parsed.success ? parsed.data.alreadyJoined : false;
      if (!alreadyJoined) trackEvent('generate_lead', { product: productSlug });
      setDone({ alreadyJoined });
    } catch {
      setErrors({ form: 'Network error while submitting. Your details were kept so you can retry.' });
      setTimeout(() => errorSummaryRef.current?.focus(), 0);
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="rounded-xl border border-success/40 bg-card p-6 shadow-sm sm:p-8"
      >
        <div className="flex items-start gap-3">
          <CheckCircle2 aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-success" />
          <div>
            <h3 className="text-h3 font-semibold text-foreground">
              {done.alreadyJoined
                ? `You are already on the ${wording.listName}.`
                : `You are on the ${wording.listName}.`}
            </h3>
            <p className="mt-2 text-sm text-pretty text-muted-foreground">
              We recorded <span className="font-mono text-foreground">{email.trim().toLowerCase()}</span> and{' '}
              {wording.followUp}.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const hasErrors = Boolean(errors.email || errors.consent || errors.form);

  return (
    <form
      onSubmit={(e) => void onSubmit(e)}
      noValidate
      className="rounded-xl border border-border bg-card p-6 shadow-md sm:p-8"
    >
      {hasErrors ? (
        <div
          ref={errorSummaryRef}
          tabIndex={-1}
          role="alert"
          className="mb-6 rounded-lg border border-danger/40 bg-danger/10 p-4 text-sm text-foreground"
        >
          <p className="font-semibold">Please fix the following before submitting:</p>
          <ul className="mt-1.5 list-disc space-y-1 pl-5">
            {errors.form ? <li>{errors.form}</li> : null}
            {errors.email ? (
              <li>
                <a href={`#${emailId}`} className="underline">
                  {errors.email}
                </a>
              </li>
            ) : null}
            {errors.consent ? (
              <li>
                <a href={`#${consentId}`} className="underline">
                  {errors.consent}
                </a>
              </li>
            ) : null}
          </ul>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor={emailId} className="block text-sm font-medium text-foreground">
            Work or personal email <span aria-hidden="true" className="text-danger">*</span>
          </label>
          <input
            id={emailId}
            name="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
            }}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? `${emailId}-error` : undefined}
            placeholder="you@company.com"
            className="mt-1.5 h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground"
          />
          {errors.email ? (
            <p id={`${emailId}-error`} className="mt-1 text-caption text-danger">
              {errors.email}
            </p>
          ) : null}
        </div>

        <div>
          <label htmlFor={nameId} className="block text-sm font-medium text-foreground">
            Name
          </label>
          <input
            id={nameId}
            name="name"
            type="text"
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Optional"
            className="mt-1.5 h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground"
          />
        </div>

        <div>
          <label htmlFor={companyId} className="block text-sm font-medium text-foreground">
            Company or team
          </label>
          <input
            id={companyId}
            name="company"
            type="text"
            autoComplete="organization"
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            placeholder="Optional"
            className="mt-1.5 h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground"
          />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor={roleId} className="block text-sm font-medium text-foreground">
            Role / use case
          </label>
          <input
            id={roleId}
            name="role"
            type="text"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            placeholder="e.g. Engineering lead, Real-estate analyst, Solo builder"
            className="mt-1.5 h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground"
          />
        </div>
      </div>

      {/* Honeypot field: hidden from assistive tech and keyboard navigation */}
      <div className="sr-only" aria-hidden="true">
        <label htmlFor={websiteId}>Website</label>
        <input
          id={websiteId}
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
        />
      </div>

      <div className="mt-5 flex items-start gap-3">
        <input
          id={consentId}
          name="consent"
          type="checkbox"
          checked={consent}
          onChange={(e) => {
            setConsent(e.target.checked);
            if (errors.consent) setErrors((prev) => ({ ...prev, consent: undefined }));
          }}
          aria-invalid={Boolean(errors.consent)}
          aria-describedby={errors.consent ? `${consentId}-error` : undefined}
          className="mt-1 size-4 shrink-0 rounded-sm border border-input accent-primary"
        />
        <div>
          <label htmlFor={consentId} className="text-sm text-pretty text-muted-foreground">
            Email me about <strong className="font-medium text-foreground">{productName} by Noesis</strong>{' '}
            {wording.topic}. We only use this address for these updates.
          </label>
          {errors.consent ? (
            <p id={`${consentId}-error`} className="mt-1 text-caption text-danger">
              {errors.consent}
            </p>
          ) : null}
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <button
          type="submit"
          disabled={submitting}
          aria-busy={submitting}
          className="inline-flex h-10 items-center justify-center rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 disabled:opacity-60"
        >
          {submitting ? 'Joining…' : wording.button}
        </button>
        <p className="text-caption text-muted-foreground">{wording.footnote}</p>
      </div>
    </form>
  );
}

