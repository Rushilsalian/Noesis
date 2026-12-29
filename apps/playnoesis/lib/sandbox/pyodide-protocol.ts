import { CLI_VERSION } from './cli-version';

/** Wheels installed from PyPI, pinned so that every visitor runs the same code. The CLI comes first. */
export const PACKAGES = [
  `noesis-lineage==${CLI_VERSION}`,
  'sqlglot==30.41.0',
  'typer==0.30.3',
  'shellingham==1.5.4',
  'platformdirs==4.16.0',
  'httpx==0.29.0',
  'pg8000==1.31.8',
  'scramp==1.5.0',
  'asn1crypto==1.5.1',
];

export interface SampleFile {
  readonly name: string;
  readonly text: string;
}

export type WorkerRequest =
  | { readonly type: 'load'; readonly files: readonly SampleFile[]; readonly packages: readonly string[] }
  | { readonly type: 'run'; readonly args: readonly string[] };

export type WorkerReply =
  | { readonly type: 'progress'; readonly text: string }
  | { readonly type: 'ready' }
  | { readonly type: 'result'; readonly code: number; readonly lines: readonly string[]; readonly html: string | null }
  | { readonly type: 'failed'; readonly message: string };
