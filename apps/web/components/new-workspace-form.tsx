'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { ApiError, CreateWorkspaceResponse } from '@noesis/shared';
import {
  messageForError,
  nextSlug,
  validateWorkspaceForm,
  type FieldErrors,
} from './new-workspace-logic';
import { buttonClass, inputClass } from './ui';

export function NewWorkspaceForm() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    const result = validateWorkspaceForm(name, slug);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      const res = await fetch('/api/v1/workspaces', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(result.value),
      });
      const body: unknown = await res.json().catch(() => null);
      if (res.status === 201 || res.status === 200) {
        const ok = CreateWorkspaceResponse.safeParse(body);
        const target = ok.success ? ok.data.workspace.slug : result.value.slug;
        router.push(`/app/${target}`);
        router.refresh();
        return;
      }
      const err = ApiError.safeParse(body);
      const code = err.success ? err.data.error.code : undefined;
      if (code === 'slug_taken') setErrors({ slug: messageForError(code) });
      else setFormError(messageForError(code));
    } catch {
      setFormError(messageForError(undefined));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      {formError ? (
        <p role="alert" className="text-sm text-danger">
          {formError}
        </p>
      ) : null}
      <div className="flex flex-col gap-1">
        <label htmlFor="name" className="text-sm font-medium">
          Workspace name
        </label>
        <input
          id="name"
          name="name"
          autoComplete="organization"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setSlug(nextSlug(e.target.value, slug, slugTouched));
          }}
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errors.name ? 'name-error' : undefined}
          className={inputClass}
        />
        {errors.name ? (
          <p id="name-error" className="text-sm text-danger">
            {errors.name}
          </p>
        ) : null}
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="slug" className="text-sm font-medium">
          URL
        </label>
        <input
          id="slug"
          name="slug"
          autoComplete="off"
          value={slug}
          onChange={(e) => {
            setSlugTouched(true);
            setSlug(e.target.value);
          }}
          aria-invalid={errors.slug ? true : undefined}
          aria-describedby={errors.slug ? 'slug-error' : 'slug-hint'}
          className={inputClass}
        />
        {errors.slug ? (
          <p id="slug-error" className="text-sm text-danger">
            {errors.slug}
          </p>
        ) : (
          <p id="slug-hint" className="text-sm text-muted-foreground">
            3-48 lowercase letters, digits or hyphens.
          </p>
        )}
      </div>
      <button type="submit" disabled={submitting} className={buttonClass}>
        {submitting ? 'Creating…' : 'Create workspace'}
      </button>
    </form>
  );
}
