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
import { Alert, AlertDescription } from '@noesis/ui/components/alert';
import { Button } from '@noesis/ui/components/button';
import { Input } from '@noesis/ui/components/input';
import { Label } from '@noesis/ui/components/label';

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
        <Alert variant="destructive">
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="name">Workspace name</Label>
        <Input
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
        />
        {errors.name ? (
          <p id="name-error" className="text-small text-danger">
            {errors.name}
          </p>
        ) : null}
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="slug">URL</Label>
        <Input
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
        />
        {errors.slug ? (
          <p id="slug-error" className="text-small text-danger">
            {errors.slug}
          </p>
        ) : (
          <p id="slug-hint" className="text-small text-muted-foreground">
            3-48 lowercase letters, digits or hyphens.
          </p>
        )}
      </div>
      <Button type="submit" size="lg" disabled={submitting}>
        {submitting ? 'Creating…' : 'Create workspace'}
      </Button>
    </form>
  );
}
