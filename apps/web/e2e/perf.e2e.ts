import { expect, test } from '@playwright/test';
import { cleanupUsers, mkUser, newRunId, signIn } from './helpers';

const runId = newRunId();
const userIds: string[] = [];

test.afterAll(async () => {
  await cleanupUsers(userIds);
});

// Spec section 10: workspace create p95 < 800 ms (10 sequential requests). The budget is asserted only
// against a non-localhost base URL (the deployed syd1 function); locally the numbers are informational.
// Timing includes the client's network RTT; the spec budget is measured from syd1.
// Assert only when PERF_ASSERT=1. With n=10 the "p95" is the max of 10.
test('perf: POST /api/v1/workspaces x10 (max of 10 < 800 ms when PERF_ASSERT=1)', async ({ page, baseURL }) => {
  const user = await mkUser(runId, 'perf');
  userIds.push(user.id);
  await signIn(page, user.email, '/app');
  await expect(page).toHaveURL(/\/app\/new$/);
  const origin = new URL(baseURL as string).origin;
  const times: number[] = [];
  for (let i = 0; i < 10; i++) {
    const t0 = performance.now();
    const res = await page.request.post('/api/v1/workspaces', {
      headers: { origin },
      data: { name: `Perf ${runId} ${i}`, slug: `e2e-${runId}-p${i}` },
    });
    times.push(performance.now() - t0);
    expect(res.status()).toBe(201);
  }
  const sorted = [...times].sort((x, y) => x - y);
  const p95 = sorted[Math.ceil(0.95 * sorted.length) - 1] as number;
  const med = sorted[Math.floor(sorted.length / 2)] as number;
  console.log(
    `PERF workspace-create base=${origin} n=10 min=${sorted[0]?.toFixed(0)}ms median=${med.toFixed(0)}ms p95=${p95.toFixed(0)}ms max=${sorted[9]?.toFixed(0)}ms`,
  );
  if (process.env.PERF_ASSERT === '1') expect(p95).toBeLessThan(800);
});
