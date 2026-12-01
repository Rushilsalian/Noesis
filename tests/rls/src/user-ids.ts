import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Ids of users created by this run; global teardown verifies exactly these are gone. */
export const USER_ID_FILE = join(tmpdir(), `noesis-rls-run-user-ids-${process.ppid}.txt`);
