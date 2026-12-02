import type { EmbedErrorCode, EmbedErrorInfo } from './types';

export class EmbedError extends Error {
  readonly code: EmbedErrorCode;
  readonly requestId: string;
  readonly status: number | undefined;

  constructor(code: EmbedErrorCode, message: string, requestId = '', status?: number) {
    super(message);
    this.name = 'EmbedError';
    this.code = code;
    this.requestId = requestId;
    this.status = status;
  }

  toInfo(chartId?: string): EmbedErrorInfo {
    return {
      code: this.code,
      message: this.message,
      requestId: this.requestId,
      ...(chartId !== undefined ? { chartId } : {}),
    };
  }
}

export function toEmbedError(e: unknown): EmbedError {
  if (e instanceof EmbedError) return e;
  return new EmbedError('network_error', 'The request could not be completed.');
}

export function isAbort(e: unknown): boolean {
  return typeof e === 'object' && e !== null && (e as { name?: unknown }).name === 'AbortError';
}
