'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent, type ReactNode } from 'react';
import { ApiError, CreateWorkspaceRequest, CreateWorkspaceResponse, slugify } from '@noesis/shared';
import { Alert, AlertDescription } from '@noesis/ui/components/alert';
import { Button } from '@noesis/ui/components/button';
import { Input } from '@noesis/ui/components/input';
import { Label } from '@noesis/ui/components/label';

/** First-run form (spec D9): creates a workspace, which starts on the free Lineage plan. */
export function NewWorkspaceForm(): ReactNode {
  const router = useRouter();
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    setFormError(null);
    const parsed = CreateWorkspaceRequest.safeParse({ name, slug });
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message ?? 'Check the name and URL.');
      return;
    }
    setFieldError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/v1/workspaces', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(parsed.data),
      });
      const body: unknown = await res.json().catch(() => null);
      if (res.status === 201 || res.status === 200) {
        const ok = CreateWorkspaceResponse.safeParse(body);
        router.push(`/w/${ok.success ? ok.data.workspace.slug : parsed.data.slug}/billing`);
        return;
      }
      const err = ApiError.safeParse(body);
      const code = err.success ? err.data.error.code : undefined;
      if (code === 'slug_taken') setFieldError('That URL is taken.');
      else if (code === 'workspace_limit') setFormError('You can own up to 10 workspaces.');
      else setFormError('Could not create the workspace. Please try again.');
    } catch {
      setFormError('Could not create the workspace. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={(e) => void onSubmit(e)} className="flex flex-col gap-4" noValidate>
      {formError ? (
        <Alert variant="destructive">
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="ws-name">Workspace name</Label>
        <Input
          id="ws-name"
          name="name"
          autoComplete="organization"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (!slugTouched) setSlug(slugify(e.target.value));
          }}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="ws-slug">URL</Label>
        <Input
          id="ws-slug"
          name="slug"
          autoComplete="off"
          value={slug}
          onChange={(e) => {
            setSlugTouched(true);
            setSlug(e.target.value);
          }}
          aria-invalid={fieldError ? true : undefined}
          aria-describedby="ws-slug-hint"
        />
        <p id="ws-slug-hint" className={fieldError ? 'text-small text-danger' : 'text-small text-muted-foreground'}>
          {fieldError ?? '3-48 lowercase letters, digits or hyphens.'}
        </p>
      </div>
      <Button type="submit" size="lg" disabled={submitting}>
        {submitting ? 'Creating…' : 'Create workspace'}
      </Button>
    </form>
  );
}
