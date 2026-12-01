import { z } from 'zod';
import { Slug, SlugFormat, Uuid, WorkspaceName } from './common';

export const Workspace = z.object({
  id: Uuid,
  name: z.string(),
  slug: SlugFormat,
  plan: z.string(),
  createdAt: z.iso.datetime({ offset: true }),
});
export type Workspace = z.infer<typeof Workspace>;

export const CreateWorkspaceRequest = z.strictObject({
  name: WorkspaceName,
  slug: Slug,
});
export type CreateWorkspaceRequest = z.infer<typeof CreateWorkspaceRequest>;

export const CreateWorkspaceResponse = z.object({
  workspace: Workspace,
  role: z.literal('owner'),
  created: z.boolean(),
});
export type CreateWorkspaceResponse = z.infer<typeof CreateWorkspaceResponse>;
