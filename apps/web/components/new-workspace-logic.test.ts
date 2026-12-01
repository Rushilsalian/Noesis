import { describe, expect, it } from 'vitest';
import { messageForError, nextSlug, validateWorkspaceForm } from './new-workspace-logic';

describe('new workspace logic', () => {
  it('autofills slug until touched', () => {
    expect(nextSlug('Acme Corp', '', false)).toBe('acme-corp');
    expect(nextSlug('Acme Corp', 'mine', true)).toBe('mine');
  });
  it('validates', () => {
    expect(validateWorkspaceForm('Acme', 'acme').ok).toBe(true);
    const bad = validateWorkspaceForm('', 'app');
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.errors.name).toBeDefined();
      expect(bad.errors.slug).toBeDefined();
    }
  });
  it('maps error codes', () => {
    expect(messageForError('slug_taken')).toBe('That URL is taken');
    expect(messageForError('workspace_limit')).toBe('You can own up to 10 workspaces');
    expect(messageForError('internal')).toMatch(/try again/);
    expect(messageForError(undefined)).toMatch(/try again/);
  });
});
