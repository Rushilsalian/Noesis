import { expect, test, type Locator, type Page } from '@playwright/test';
import { faqEntries } from '../content/assistant/faq';

/**
 * "Ask Noesis" (docs/specs/site-assistant.md section 8). The widget mounts only when the build has
 * NEXT_PUBLIC_ASSISTANT=1 (a public build-time flag), so build and start the site with it:
 *   NEXT_PUBLIC_ASSISTANT=1 pnpm -F main-site build && pnpm -F main-site test:e2e
 * Without the flag every test here skips with a clear message; marketing.e2e.ts is unaffected either way.
 */

const LAUNCHER = 'Ask Noesis (automated assistant)';
const NO_FLAG = 'Widget not mounted: build with NEXT_PUBLIC_ASSISTANT=1 to run the assistant e2e.';

const launcher = (page: Page): Locator => page.getByRole('button', { name: LAUNCHER });
const dialog = (page: Page): Locator => page.getByRole('dialog', { name: 'Ask Noesis' });
const input = (page: Page): Locator => page.getByLabel('Ask a question about Noesis');

async function visit(page: Page, route: string): Promise<void> {
  await page.goto(route);
  const mounted = await launcher(page)
    .waitFor({ state: 'visible', timeout: 8_000 })
    .then(() => true)
    .catch(() => false);
  test.skip(!mounted, NO_FLAG);
}

async function openWithKeyboard(page: Page): Promise<void> {
  await page.keyboard.press('Alt+/');
  await expect(dialog(page)).toBeVisible();
}

async function openInstall(page: Page, product: 'Lineage' | 'GitQL' | 'Embed'): Promise<void> {
  await openWithKeyboard(page);
  await page.getByRole('tab', { name: 'Install' }).click();
  await dialog(page).getByRole('button', { name: new RegExp(`^${product}`) }).click();
  await expect(dialog(page).getByRole('heading', { name: new RegExp(`^Install ${product}`) })).toBeVisible();
}

const choose = (page: Page, name: string | RegExp): Promise<void> =>
  dialog(page).getByRole('button', { name, exact: typeof name === 'string' }).click();

async function copyFirstSnippet(page: Page): Promise<void> {
  const copy = dialog(page).getByRole('button', { name: /^Copy / }).first();
  await copy.click();
  await expect(copy).toHaveText('Copied');
  await expect(dialog(page).getByRole('status').filter({ hasText: 'Copied' }).first()).toHaveText('Copied');
}

test.describe('open and close', () => {
  test('opens with Alt+/ and Escape returns focus to the launcher', async ({ page }) => {
    await visit(page, '/');
    await expect(dialog(page)).toBeHidden();
    await expect(launcher(page)).toHaveAttribute('aria-expanded', 'false');
    await openWithKeyboard(page);
    await expect(launcher(page)).toHaveAttribute('aria-expanded', 'true');
    await expect(input(page)).toBeFocused();
    await expect(dialog(page).getByRole('tablist')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toBeHidden();
    await expect(launcher(page)).toBeFocused();
  });

  test('opens with Enter on the launcher and Escape returns focus', async ({ page }) => {
    await visit(page, '/');
    await launcher(page).focus();
    await page.keyboard.press('Enter');
    await expect(dialog(page)).toBeVisible();
    await expect(input(page)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toBeHidden();
    await expect(launcher(page)).toBeFocused();
  });
});

test.describe('install helper end to end', () => {
  test('Lineage: CLI, Windows, SQL Server, uvx reaches commands with the mssql extra and a Copied announcement', async ({ page }) => {
    await visit(page, '/');
    await openInstall(page, 'Lineage');
    await choose(page, 'Command line (CLI): scan my database');
    await choose(page, 'Windows');
    await choose(page, 'PowerShell (Windows Terminal default)');
    await choose(page, 'SQL Server');
    await choose(page, 'SQL Server login and password');
    await choose(page, 'uvx (recommended, runs without installing)');
    await expect(dialog(page).getByText('Before you start')).toBeVisible();
    await expect(dialog(page).getByRole('link', { name: /Microsoft ODBC Driver/ })).toBeVisible();
    await choose(page, 'I have these');
    await expect(dialog(page).getByText('Install, scan SQL Server, then render')).toBeVisible();
    await expect(dialog(page).locator('pre').first()).toContainText('[mssql]');
    await copyFirstSnippet(page);
    await choose(page, 'I have run it');
    await choose(page, 'It worked');
    await expect(dialog(page).getByRole('link', { name: 'Lineage: View the map' })).toHaveAttribute('href', '/products/lineage#get-started-view');
  });

  test('Lineage: a verify problem leads to a fix and back to verify', async ({ page }) => {
    await visit(page, '/');
    await openInstall(page, 'Lineage');
    await choose(page, 'Command line (CLI): scan my database');
    await choose(page, 'Linux');
    await choose(page, 'PostgreSQL');
    await choose(page, 'pip');
    await choose(page, 'I have these');
    await choose(page, 'I have run it');
    await choose(page, 'uv or uvx not found');
    await expect(dialog(page).getByRole('link', { name: /Install uv/ })).toHaveAttribute('href', /^https:\/\/docs\.astral\.sh\//);
    await choose(page, 'Check again');
    await expect(dialog(page).getByText(/Did the scan write lineage.json/)).toBeVisible();
  });

  test('Lineage: the MCP path installs the server, connects Claude Code and reaches done', async ({ page }) => {
    await visit(page, '/');
    await openInstall(page, 'Lineage');
    await choose(page, 'MCP server for Claude or VS Code');
    await choose(page, 'Claude Code');
    await expect(dialog(page).getByText('uv tool install "git+https://github.com/usenoesis/Noesis')).toBeVisible();
    await choose(page, 'I have run it');
    await expect(dialog(page).getByText('claude mcp add noesis-lineage "--" noesis-lineage-mcp')).toBeVisible();
    await choose(page, 'I have run it');
    await choose(page, 'It cannot find lineage.json');
    await choose(page, 'Check again');
    await choose(page, 'It worked');
    await expect(dialog(page).getByRole('link', { name: 'MCP server and Claude skill' })).toBeVisible();
  });

  test('GitQL: beta access reaches the PostgreSQL quickstart commands with a copy button', async ({ page }) => {
    await visit(page, '/');
    await openInstall(page, 'GitQL');
    await choose(page, 'Yes');
    await choose(page, 'PostgreSQL');
    await expect(dialog(page).getByText('Quickstart for a PostgreSQL target')).toBeVisible();
    await expect(dialog(page).locator('pre').first()).toContainText('gitql');
    await copyFirstSnippet(page);
    await choose(page, 'I have run it');
    await expect(dialog(page).getByRole('link', { name: 'GitQL quickstart' })).toHaveAttribute('href', '/products/gitql#quickstart');
  });

  test('GitQL: no beta access ends at the waitlist link and offers no download command', async ({ page }) => {
    await visit(page, '/');
    await openInstall(page, 'GitQL');
    await choose(page, 'Not yet');
    const link = dialog(page).getByRole('link', { name: 'Join the GitQL beta' });
    await expect(link).toHaveAttribute('href', '/products/gitql#waitlist');
    await expect(dialog(page).getByRole('button', { name: /^Copy / })).toHaveCount(0);
    await link.click();
    await expect(page).toHaveURL(/\/products\/gitql#waitlist$/);
    await expect(page.locator('#waitlist')).toBeInViewport();
  });

  test('Embed: React and npm reach install, mint and render commands, each with a working copy button', async ({ page }) => {
    await visit(page, '/');
    await openInstall(page, 'Embed');
    await expect(dialog(page).getByText(/Allowed origins/)).toBeVisible();
    await choose(page, 'I have these');
    await choose(page, 'React');
    await choose(page, 'npm');
    await expect(dialog(page).locator('pre').first()).toContainText('npm install noesis-embed');
    await copyFirstSnippet(page);
    await choose(page, 'I have run it');
    await expect(dialog(page).getByText('Mint a token on your server')).toBeVisible();
    await copyFirstSnippet(page);
    await choose(page, 'I have run it');
    await expect(dialog(page).getByText('Render the dashboard in React')).toBeVisible();
    await copyFirstSnippet(page);
    await choose(page, 'I have run it');
    await choose(page, 'It worked');
    await expect(dialog(page).getByRole('link', { name: 'Server-side tenant isolation' })).toHaveAttribute(
      'href',
      '/products/embed#feature-server-side-tenant-isolation',
    );
  });

  test('typing an install question in Chat hands over to the install helper for that product', async ({ page }) => {
    await visit(page, '/');
    await openWithKeyboard(page);
    await input(page).fill('how do I install noesis-embed with pnpm');
    await input(page).press('Enter');
    await expect(dialog(page).getByRole('heading', { name: /^Install Embed/ })).toBeVisible();
  });

  test('keyboard focus follows picking and changing the install product', async ({ page }) => {
    await visit(page, '/');
    await openWithKeyboard(page);
    await page.getByRole('tab', { name: 'Install' }).click();
    await dialog(page).getByRole('button', { name: /^Lineage/ }).click();
    await expect(dialog(page).getByRole('heading', { name: /^Install Lineage/ })).toBeFocused();
    await dialog(page).getByRole('button', { name: 'Change product' }).click();
    await expect(dialog(page).getByRole('button', { name: /^Lineage/ })).toBeFocused();
  });

  test('typing an install question without submitting keeps focus in Chat and offers the helper', async ({ page }) => {
    await visit(page, '/');
    await openWithKeyboard(page);
    await input(page).fill('how do I install noesis-embed with pnpm');
    await expect(dialog(page).getByRole('button', { name: /install helper/i })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Chat' })).toHaveAttribute('aria-selected', 'true');
    await expect(input(page)).toBeFocused();
  });
});

test.describe('docs guide', () => {
  test('a docs chip answer links to the right anchor and lands there', async ({ page }) => {
    await visit(page, '/products/lineage');
    await openWithKeyboard(page);
    await page.getByRole('tab', { name: 'Docs' }).click();
    const chips = dialog(page).getByRole('tabpanel').getByRole('list').first().getByRole('button');
    const count = await chips.count();
    expect(count).toBeGreaterThanOrEqual(3);

    let landed = false;
    for (let i = 0; i < count; i++) {
      const label = ((await chips.nth(i).textContent()) ?? '').trim();
      const faq = faqEntries.find((f) => f.questions[0] === label);
      expect(faq, `chip "${label}" is a FAQ question`).toBeTruthy();
      if (!faq) continue;
      await chips.nth(i).click();
      const source = dialog(page).getByRole('link', { name: /^Source:/ });
      const expected = faq.source.anchor ? `${faq.source.url}#${faq.source.anchor}` : faq.source.url;
      await expect(source).toHaveAttribute('href', expected);
      if (faq.source.anchor && !landed) {
        await source.click();
        await expect(page).toHaveURL(new RegExp(`${faq.source.url}#${faq.source.anchor}$`));
        await expect(page.locator(`[id="${faq.source.anchor}"]`)).toBeInViewport();
        landed = true;
      }
    }
    expect(landed, 'at least one drawn chip has an anchor').toBe(true);
  });

  test('a typed question gets an answer with a source link that exists on the site', async ({ page, request }) => {
    await visit(page, '/');
    await openWithKeyboard(page);
    await input(page).fill('does lineage upload my schema');
    await input(page).press('Enter');
    const source = dialog(page).getByRole('link', { name: /^Source:/ }).first();
    await expect(source).toBeVisible();
    const href = (await source.getAttribute('href')) ?? '';
    expect(href.startsWith('/')).toBe(true);
    expect((await request.get(href.split('#')[0] as string)).status()).toBe(200);
    await expect(dialog(page).getByRole('status').filter({ hasText: /answer/ })).toHaveCount(1);
  });

  test('asking clears the input box and keeps the answer and the question on screen', async ({ page }) => {
    await visit(page, '/');
    await openWithKeyboard(page);
    await input(page).fill('does lineage upload my schema');
    await input(page).press('Enter');
    await expect(input(page)).toHaveValue('');
    await expect(input(page)).toBeFocused();
    await expect(dialog(page).getByText('does lineage upload my schema')).toBeVisible();
    await expect(dialog(page).getByRole('link', { name: /^Source:/ }).first()).toBeVisible();
    // A second question replaces the first.
    await input(page).fill('which engines does gitql support');
    await dialog(page).getByRole('button', { name: 'Ask', exact: true }).click();
    await expect(input(page)).toHaveValue('');
    await expect(input(page)).toBeFocused();
    await expect(dialog(page).getByText('which engines does gitql support')).toBeVisible();
    await expect(dialog(page).getByText('does lineage upload my schema')).toHaveCount(0);
  });
});

test.describe('nudge', () => {
  const MESSAGE = 'Want the exact install command for your database?';

  test('shows once after dwell on a product page, not again after reload, and opens the helper', async ({ page }) => {
    await page.clock.install();
    await visit(page, '/products/lineage');
    const bubble = page.getByRole('button', { name: MESSAGE });
    await page.clock.runFor(10_000);
    await expect(bubble).toHaveCount(0);
    await page.clock.runFor(20_000);
    await expect(bubble).toBeVisible();
    // Does not take focus.
    await expect(bubble).not.toBeFocused();
    await page.clock.runFor(60_000);
    await expect(page.getByRole('button', { name: MESSAGE })).toHaveCount(1);

    // Same session: reload, dwell again, no second nudge.
    await page.reload();
    await launcher(page).waitFor({ state: 'visible' });
    await page.clock.runFor(60_000);
    await expect(page.getByRole('button', { name: MESSAGE })).toHaveCount(0);
  });

  test('clicking the nudge opens the install helper for that product', async ({ page }) => {
    await page.clock.install();
    await visit(page, '/products/lineage');
    await page.clock.runFor(30_000);
    await page.getByRole('button', { name: MESSAGE }).click();
    await expect(dialog(page)).toBeVisible();
    await expect(dialog(page).getByRole('heading', { name: /^Install Lineage/ })).toBeVisible();
    await expect(page.getByRole('button', { name: MESSAGE })).toHaveCount(0);
  });

  test('a dismissed nudge is never shown again, even in a new session', async ({ page, context }) => {
    await page.clock.install();
    await visit(page, '/products/lineage');
    await page.clock.runFor(30_000);
    await page.getByRole('button', { name: 'Dismiss suggestion' }).click();
    await expect(page.getByRole('button', { name: MESSAGE })).toHaveCount(0);
    const fresh = await context.newPage(); // same localStorage, new sessionStorage
    await fresh.clock.install();
    await fresh.goto('/products/lineage');
    await launcher(fresh).waitFor({ state: 'visible' });
    await fresh.clock.runFor(60_000);
    await expect(fresh.getByRole('button', { name: MESSAGE })).toHaveCount(0);
  });

  test('never appears on /legal/privacy', async ({ page }) => {
    await page.clock.install();
    await visit(page, '/legal/privacy');
    await page.clock.runFor(120_000);
    await expect(page.locator('[data-noesis-assistant] [role="status"] button')).toHaveCount(0);
  });
});

test.describe('fallback and privacy', () => {
  test('answers from the FAQ when index.json fails to load', async ({ page }) => {
    await page.route('**/assistant/index.json', (route) => route.abort());
    await visit(page, '/');
    await openWithKeyboard(page);
    await input(page).fill('does lineage upload my data');
    await input(page).press('Enter');
    await expect(dialog(page).getByText(/Basic search/)).toBeVisible();
    await expect(dialog(page).getByRole('link', { name: /^Source:/ }).first()).toBeVisible();
    await expect(dialog(page).getByText(/uploads nothing|No\. Lineage scans/).first()).toBeVisible();
  });

  test('answers from the FAQ when index.json is not valid', async ({ page }) => {
    await page.route('**/assistant/index.json', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"version":2}' }));
    await visit(page, '/');
    await openWithKeyboard(page);
    await input(page).fill('which engines does gitql support');
    await input(page).press('Enter');
    await expect(dialog(page).getByText(/Basic search/)).toBeVisible();
    await expect(dialog(page).getByRole('link', { name: /^Source:/ }).first()).toBeVisible();
  });

  test('no /assistant/* request before open, then only the index', async ({ page }) => {
    const assistantRequests: string[] = [];
    page.on('request', (r) => {
      const p = new URL(r.url()).pathname;
      if (p.startsWith('/assistant/')) assistantRequests.push(p);
    });
    await visit(page, '/products/embed');
    await page.waitForLoadState('networkidle');
    await page.mouse.wheel(0, 2000);
    await page.keyboard.press('Tab');
    await page.waitForTimeout(1500);
    expect(assistantRequests).toEqual([]);
    await openWithKeyboard(page);
    await expect.poll(() => assistantRequests).toEqual(['/assistant/index.json']);
  });

  test('no request leaves the origin except GTM, and none contains the typed text', async ({ page, baseURL }) => {
    const origin = new URL(baseURL as string).origin;
    const external: string[] = [];
    const all: { url: string; body: string }[] = [];
    page.on('request', (r) => {
      all.push({ url: r.url(), body: r.postData() ?? '' });
      if (new URL(r.url()).origin !== origin) external.push(new URL(r.url()).hostname);
    });
    // Keep the run hermetic: external hosts (GTM) are recorded above, then dropped.
    await page.route((u) => u.origin !== origin, (route) => route.abort());

    await visit(page, '/');
    await openWithKeyboard(page);
    const secret = 'quasar7 zebra mortgage';
    await input(page).fill(secret);
    await input(page).press('Enter');
    await expect(dialog(page).getByRole('status').filter({ hasText: /No match|answer/ })).toHaveCount(1);
    await page.getByRole('tab', { name: 'Docs' }).click();
    await page.getByRole('tab', { name: 'Install' }).click();
    await page.waitForTimeout(800);

    const allowed = new Set(['www.googletagmanager.com']);
    expect(external.filter((h) => !allowed.has(h))).toEqual([]);
    const needles = [secret, encodeURIComponent(secret), secret.replace(/ /g, '+'), 'quasar7'];
    for (const r of all) {
      for (const n of needles) {
        expect(r.url.toLowerCase(), `URL ${r.url}`).not.toContain(n.toLowerCase());
        expect(r.body.toLowerCase(), `body of ${r.url}`).not.toContain(n.toLowerCase());
      }
    }
    // Nothing typed is persisted either.
    const stored = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
    expect(stored).not.toContain('quasar7');
    const pushedQuery = await page.evaluate(
      () => JSON.stringify((window as unknown as { dataLayer?: unknown[] }).dataLayer ?? []).includes('quasar7'),
    );
    expect(pushedQuery).toBe(false);
  });

  test('the widget input is not inside a form, so GTM form triggers cannot see it', async ({ page }) => {
    await visit(page, '/');
    await openWithKeyboard(page);
    expect(await input(page).evaluate((el) => el.closest('form'))).toBeNull();
    expect(await page.locator('[data-noesis-assistant]').count()).toBe(1);
  });
});

test.describe('small screen, dark mode', () => {
  test.use({ viewport: { width: 360, height: 740 }, colorScheme: 'dark' });

  test('bottom sheet fits 360px, traps focus, is dark and works end to end', async ({ page }) => {
    await visit(page, '/');
    await expect(launcher(page)).toBeVisible();
    await launcher(page).click();
    const panel = dialog(page);
    await expect(panel).toBeVisible();
    await expect(panel).toHaveAttribute('aria-modal', 'true');
    const box = await panel.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(360 + 0.5);
    expect(box!.y + box!.height).toBeLessThanOrEqual(740 + 0.5);
    const noOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
    expect(noOverflow).toBe(true);

    // Dark theme tokens: the panel background is dark.
    const lum = await panel.evaluate((el) => {
      const m = getComputedStyle(el).backgroundColor.match(/[\d.]+/g)?.map(Number) ?? [255, 255, 255];
      return (0.2126 * (m[0] ?? 255) + 0.7152 * (m[1] ?? 255) + 0.0722 * (m[2] ?? 255)) / 255;
    });
    expect(lum).toBeLessThan(0.5);

    // Focus trap: tabbing many times never leaves the dialog.
    for (let i = 0; i < 25; i++) {
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true);
    }

    // Ask a question and follow its source link: the sheet closes so the page is visible.
    await input(page).fill('does lineage upload my data');
    await input(page).press('Enter');
    const source = panel.getByRole('link', { name: /^Source:/ }).first();
    await expect(source).toBeVisible();
    await source.click();
    await expect(panel).toBeHidden();

    // Escape closes and returns focus.
    await launcher(page).click();
    await expect(panel).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(launcher(page)).toBeFocused();
  });
});
