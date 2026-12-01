import { CreateWorkspaceRequest, slugify, type ApiErrorCode } from '@noesis/shared';

export interface FieldErrors {
  name?: string;
  slug?: string;
}

/** Slug follows the name until the user edits the slug field. */
export function nextSlug(name: string, current: string, touched: boolean): string {
  return touched ? current : slugify(name);
}

export function validateWorkspaceForm(
  name: string,
  slug: string,
): { ok: true; value: CreateWorkspaceRequest } | { ok: false; errors: FieldErrors } {
  const parsed = CreateWorkspaceRequest.safeParse({ name, slug });
  if (parsed.success) return { ok: true, value: parsed.data };
  const errors: FieldErrors = {};
  for (const issue of parsed.error.issues) {
    const key = issue.path[0];
    if (key === 'name' && !errors.name) {
      errors.name = name.trim().length === 0 ? 'Enter a workspace name' : 'Use 1-80 characters';
    } else if (key === 'slug' && !errors.slug) {
      errors.slug = slug.length === 0 ? 'Enter a URL slug' : issue.message;
    }
  }
  return { ok: false, errors };
}

export function messageForError(code: ApiErrorCode | undefined): string {
  switch (code) {
    case 'slug_taken':
      return 'That URL is taken';
    case 'workspace_limit':
      return 'You can own up to 10 workspaces';
    default:
      return 'Could not create the workspace. Please try again.';
  }
}
