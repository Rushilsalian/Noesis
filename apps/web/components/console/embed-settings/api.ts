import { z } from 'zod';
import { ApiKeySummary, CreateApiKeyResponse, EmbedOriginSummary } from '@noesis/shared';
import { call, type ApiResult } from '../api';

const q = (workspaceId: string): string => `?workspaceId=${encodeURIComponent(workspaceId)}`;

export const apiKeysApi = {
  list: (ws: string): Promise<ApiResult<ApiKeySummary[]>> =>
    call(`/api/v1/api-keys${q(ws)}`, { schema: z.array(ApiKeySummary), key: 'keys' }),
  /** The 201 body carries the plaintext exactly once; callers must not retain it past the dialog. */
  create: (workspaceId: string, name: string): Promise<ApiResult<CreateApiKeyResponse>> =>
    call('/api/v1/api-keys', { method: 'POST', body: { workspaceId, name }, schema: CreateApiKeyResponse }),
  revoke: (id: string): Promise<ApiResult<ApiKeySummary>> =>
    call(`/api/v1/api-keys/${id}/revoke`, { method: 'POST', body: {}, schema: ApiKeySummary, key: 'key' }),
};

export const originsApi = {
  list: (ws: string): Promise<ApiResult<EmbedOriginSummary[]>> =>
    call(`/api/v1/embed-origins${q(ws)}`, { schema: z.array(EmbedOriginSummary), key: 'origins' }),
  create: (workspaceId: string, origin: string): Promise<ApiResult<EmbedOriginSummary>> =>
    call('/api/v1/embed-origins', {
      method: 'POST',
      body: { workspaceId, origin },
      schema: EmbedOriginSummary,
      key: 'origin',
    }),
  remove: (id: string): Promise<ApiResult<undefined>> => call(`/api/v1/embed-origins/${id}`, { method: 'DELETE' }),
};
