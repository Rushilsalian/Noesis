import { describe, expect, it } from 'vitest';
import {
  ApiError,
  CreateWorkspaceRequest,
  MemberRole,
  RESERVED_SLUGS,
  Slug,
  WorkspaceName,
  apiErrorBody,
  slugify,
} from './index';

describe('MemberRole', () => {
  it('matches the DB enum', () => {
    expect(MemberRole.options).toEqual(['owner', 'admin', 'editor', 'viewer']);
  });
});

describe('Slug', () => {
  it.each(['abc', 'my-team', 'a1b', 'x'.repeat(48)])('accepts %s', (s) => {
    expect(Slug.safeParse(s).success).toBe(true);
  });
  it.each(['ab', 'x'.repeat(49), '-abc', 'abc-', 'a--b', 'ABC', 'a_b', 'a b', '', 'é-é-é'])(
    'rejects %j',
    (s) => {
      expect(Slug.safeParse(s).success).toBe(false);
    },
  );
  it('rejects every reserved slug', () => {
    for (const s of RESERVED_SLUGS) {
      expect(Slug.safeParse(s).success).toBe(false);
    }
    expect(RESERVED_SLUGS.has('app')).toBe(true);
    expect(RESERVED_SLUGS.has('sign-in')).toBe(true);
  });
});

describe('slugify', () => {
  it('normalises names', () => {
    expect(slugify('Acme Corp')).toBe('acme-corp');
    expect(slugify('  Crème  Brûlée!! ')).toBe('creme-brulee');
    expect(slugify('A---B')).toBe('a-b');
  });
  it('returns empty when too short', () => {
    expect(slugify('ab')).toBe('');
    expect(slugify('!!')).toBe('');
    expect(slugify('日本')).toBe('');
  });
  it('caps at 48 without trailing hyphen', () => {
    const out = slugify('a'.repeat(47) + ' bbb');
    expect(out.length).toBeLessThanOrEqual(48);
    expect(out.endsWith('-')).toBe(false);
    expect(slugify('x'.repeat(100))).toHaveLength(48);
  });
  it('output passes Slug when non-empty and not reserved', () => {
    expect(Slug.safeParse(slugify('Hello World 2')).success).toBe(true);
  });
});

describe('WorkspaceName', () => {
  it('trims then validates', () => {
    expect(WorkspaceName.parse(' x')).toBe('x');
    expect(WorkspaceName.parse('x ')).toBe('x');
    expect(WorkspaceName.parse('\tx\n')).toBe('x');
  });
  it('rejects empty and whitespace-only', () => {
    expect(WorkspaceName.safeParse('').success).toBe(false);
    expect(WorkspaceName.safeParse('   ').success).toBe(false);
  });
  it('rejects interior control characters', () => {
    expect(WorkspaceName.safeParse('a\tb').success).toBe(false);
    expect(WorkspaceName.safeParse('a\nb').success).toBe(false);
    expect(WorkspaceName.safeParse('a\u0000b').success).toBe(false);
  });
  it('enforces 80 char max', () => {
    expect(WorkspaceName.safeParse('x'.repeat(80)).success).toBe(true);
    expect(WorkspaceName.safeParse('x'.repeat(81)).success).toBe(false);
  });
});

describe('CreateWorkspaceRequest', () => {
  it('requires slug and rejects unknown keys', () => {
    expect(CreateWorkspaceRequest.safeParse({ name: 'A', slug: 'acme' }).success).toBe(true);
    expect(CreateWorkspaceRequest.safeParse({ name: 'A' }).success).toBe(false);
    expect(
      CreateWorkspaceRequest.safeParse({ name: 'A', slug: 'acme', owner: 'x' }).success,
    ).toBe(false);
  });
});

describe('ApiError', () => {
  it('builds a valid body', () => {
    const body = apiErrorBody('slug_taken', 'Taken', 'req_1');
    expect(ApiError.parse(body)).toEqual({
      error: { code: 'slug_taken', message: 'Taken', requestId: 'req_1' },
    });
    expect('details' in body.error).toBe(false);
  });
  it('includes details when given', () => {
    const body = apiErrorBody('validation_failed', 'Bad', 'r', [{ path: 'slug', message: 'no' }]);
    expect(ApiError.parse(body).error.details).toHaveLength(1);
  });
  it('rejects unknown codes', () => {
    expect(
      ApiError.safeParse({ error: { code: 'nope', message: 'm', requestId: 'r' } }).success,
    ).toBe(false);
  });
});

describe('Workspace output slug', () => {
  it('SlugFormat accepts reserved names that Slug rejects', async () => {
    const { SlugFormat } = await import('./common');
    expect(SlugFormat.safeParse('settings').success).toBe(true);
    expect(Slug.safeParse('settings').success).toBe(false);
  });
});
