import { EMBED_APP_URL, EMBED_DOCS_URL } from '../site';
import type { Step } from './types';

const TOKEN_ROUTE = `// app/api/noesis-token/route.ts (server only)
export async function POST(req: Request) {
  const user = await requireSession(req); // your auth
  const res = await fetch('https://app.usenoesis.dev/api/v1/embed-tokens', {
    method: 'POST',
    headers: {
      authorization: \`Bearer \${process.env.NOESIS_API_KEY}\`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      dashboardId: process.env.NOESIS_DASHBOARD_ID,
      tenantValue: ___,
    }),
  });
  if (!res.ok) return new Response('Could not mint token', { status: 502 });
  const { token } = await res.json();
  return Response.json({ token });
}`;

const COMPONENT = `'use client';
import { NoesisDashboard } from 'noesis-embed/react';

<NoesisDashboard
  dashboardId={dashboardId}
  getToken={___}
  baseUrl="https://app.usenoesis.dev"
/>`;

const GET_TOKEN = "() => fetch('/api/noesis-token', { method: 'POST' }).then((r) => r.json()).then((b) => b.token)";

/** Setting up Embed for ClinicFlow, in the order of the published quickstart. */
export const EMBED_INSTALL_STEPS: readonly Step[] = [
  {
    id: 'login',
    title: 'Create a read-only database user',
    surface: 'sql',
    brief: 'ClinicFlow runs on Postgres. Embed will connect as noesis_reader. Which statement gives it what it needs, and no more?',
    why: 'Embed only runs SELECTs. It checks the login and refuses a writable one unless an admin accepts it, and queries still run read-only.',
    hint: 'A dashboard reads tables. It never needs to change them.',
    answer: 'GRANT SELECT ON ALL TABLES IN SCHEMA public TO noesis_reader;',
    wrong: [
      { text: 'GRANT ALL ON ALL TABLES IN SCHEMA public TO noesis_reader;', reason: 'ALL includes INSERT, UPDATE and DELETE. Embed would flag this login as writable.' },
      { text: 'ALTER USER noesis_reader WITH SUPERUSER;', reason: 'A superuser can do anything on the server. A leaked password would be a disaster.' },
    ],
    output: [
      { text: 'GRANT', tone: 'ok' },
      { text: 'Datasource connected: ClinicFlow production (Postgres, read-only login)', tone: 'dim' },
    ],
  },
  {
    id: 'tenant',
    title: 'Name the tenant column',
    surface: 'console',
    field: 'Tenant column',
    brief: 'Create a dataset on the appointments table and turn on embedding. Which column says which clinic a row belongs to?',
    snippet: 'appointments\n  appointment_id  integer\n  clinic_id       integer\n  doctor_id       integer\n  patient_id      integer\n  fee_inr         numeric\n  status          text',
    why: 'Embed adds this filter on the server to every query. A dataset without a tenant column cannot be embedded at all.',
    hint: 'Each customer of ClinicFlow is a clinic.',
    answer: 'clinic_id',
    accept: { kind: 'text' },
    wrong: [
      { text: 'patient_id', reason: 'That splits data by patient. ClinicFlow’s customers are clinics.' },
      { text: 'doctor_id', reason: 'A clinic has many doctors, so each clinic would see only part of its data.' },
    ],
    output: [
      { text: 'Dataset saved: appointments, embeddable, tenant column clinic_id', tone: 'ok' },
      { text: 'Dashboard “Clinic revenue” published', tone: 'dim' },
    ],
  },
  {
    id: 'key',
    title: 'Store the API key',
    surface: 'console',
    brief: 'You created an API key in Embed settings. It is shown once. Where does it go?',
    why: 'The key can mint a token for any clinic, so only your server may hold it. If it leaks, revoke it in Embed settings.',
    hint: 'Browsers can read anything that starts with NEXT_PUBLIC_.',
    answer: 'NOESIS_API_KEY in the server’s secret store',
    wrong: [
      { text: 'NEXT_PUBLIC_NOESIS_API_KEY in the web app', reason: 'NEXT_PUBLIC_ values are shipped to every browser. Anyone could mint tokens for any clinic.' },
      { text: 'A constant in the React component', reason: 'Component code runs in the browser and lives in git. The key would be public.' },
    ],
    output: [{ text: 'NOESIS_API_KEY=nk_******** saved for the server', tone: 'ok' }],
  },
  {
    id: 'sdk',
    title: 'Install the SDK',
    surface: 'shell',
    brief: 'Add the Embed SDK to the ClinicFlow web app.',
    why: 'The package has a React component and a <noesis-dashboard> web component for every other framework.',
    hint: 'The npm package is called noesis-embed.',
    answer: 'npm install noesis-embed',
    accept: { kind: 'text', pattern: /^(npm\s+(install|i|add)|pnpm\s+add|yarn\s+add|bun\s+add)\s+noesis-embed$/i },
    wrong: [
      { text: 'npm install noesis', reason: 'That is a different name. The package is noesis-embed.' },
      { text: 'uvx noesis-embed', reason: 'uvx runs Python tools. The SDK is an npm package.' },
    ],
    output: [{ text: 'added noesis-embed', tone: 'ok' }],
  },
  {
    id: 'mint',
    title: 'Mint a token on your server',
    surface: 'editor',
    brief: 'Fill the gap: who decides which clinic the token is for?',
    snippet: TOKEN_ROUTE,
    why: 'The clinic comes from your own session record and is sealed inside the signed token. Nothing in the browser can change it.',
    hint: 'Never trust a tenant that the browser sends.',
    answer: 'user.clinicId',
    wrong: [
      { text: '(await req.json()).clinicId', reason: 'The browser controls the request body. Any clinic could ask for another clinic’s token.' },
      { text: "new URL(req.url).searchParams.get('clinic')", reason: 'A clinic id in the URL is one edit away from someone else’s patients.' },
    ],
    output: [{ text: 'POST /api/noesis-token 200', tone: 'ok' }],
  },
  {
    id: 'render',
    title: 'Render the dashboard',
    surface: 'editor',
    brief: 'Tokens expire within 15 minutes. Give the component a way to get a fresh one.',
    snippet: COMPONENT,
    why: 'The SDK calls getToken shortly before the token expires. The code is right, but the first load still fails: read the error.',
    hint: 'getToken must be a function that calls your own token route.',
    answer: GET_TOKEN,
    wrong: [
      { text: 'process.env.NOESIS_API_KEY', reason: 'That is the secret API key, not a token, and it must never reach the browser.' },
      { text: "() => 'eyJhbGciOi…'", reason: 'A pasted token stops working within 15 minutes, and it would show every user the same clinic.' },
    ],
    output: [
      { text: 'GET http://localhost:3000/dashboard 200', tone: 'dim' },
      { text: '403 origin_not_allowed', tone: 'error' },
    ],
  },
  {
    id: 'origin',
    title: 'Allow your origin',
    surface: 'console',
    field: 'Allowed origin',
    brief: 'Embeds are refused on sites you have not listed. The page runs at http://localhost:3000/dashboard. Add its origin.',
    why: 'An origin is scheme, host and port. Plain http is accepted only for localhost, and an empty list denies every embed.',
    hint: 'Leave out the path: an origin stops after the port.',
    answer: 'http://localhost:3000',
    accept: { kind: 'text' },
    wrong: [
      { text: 'http://localhost:3000/dashboard', reason: 'An origin has no path. Stop after the port.' },
      { text: 'https://*.clinicflow.example', reason: 'Wildcards are not allowed. Every origin is matched exactly.' },
      { text: 'http://localhost', reason: 'The port is part of the origin, so this does not match port 3000.' },
    ],
    output: [
      { text: 'Allowed origin added: http://localhost:3000', tone: 'ok' },
      { text: 'Dashboard loaded for clinic 101, Sunrise Dental', tone: 'ok' },
    ],
  },
];

/** The same setup in the player’s own workspace. Each step ends with a check question. */
export const EMBED_REAL_STEPS: readonly Step[] = [
  {
    id: 'real-login',
    title: 'Open your workspace and connect a database',
    surface: 'console',
    link: { label: 'Open the Embed console', href: EMBED_APP_URL },
    brief: 'Sign in, create a workspace, then add a datasource under Datasources. Use a read-only login. Check: what does Embed do with a login that can write?',
    why: 'A writable login stays blocked until an owner or admin accepts it, and queries still cannot save changes.',
    hint: 'The datasource form says what happens to writable users.',
    answer: 'Refuses it unless an admin accepts write access',
    wrong: [
      { text: 'Uses it like any other login', reason: 'Embed checks the login’s permissions when you connect it.' },
      { text: 'Removes the write permissions for you', reason: 'Embed never changes your database, including its permissions.' },
    ],
    output: [{ text: 'Step confirmed by you: database connected', tone: 'ok' }],
  },
  {
    id: 'real-dataset',
    title: 'Create a dataset and publish a dashboard',
    surface: 'console',
    link: { label: 'Open the Embed console', href: EMBED_APP_URL },
    brief: 'Create a dataset, set its tenant column, turn on embedding, then build a dashboard and publish it. Check: a table has no tenant column. What do you do?',
    why: 'A view can join the tenant column in from a parent table. Then the dataset can be embedded safely.',
    hint: 'You can expose something other than the raw table.',
    answer: 'Expose a view that joins the tenant column in',
    wrong: [
      { text: 'Leave the tenant column empty', reason: 'A dataset without a tenant column cannot be embedded.' },
      { text: 'Filter it in the browser', reason: 'By then the rows of every customer have already left the server.' },
    ],
    output: [{ text: 'Step confirmed by you: dashboard published', tone: 'ok' }],
  },
  {
    id: 'real-key',
    title: 'Create an API key and add your origin',
    surface: 'console',
    link: { label: 'Open the Embed console', href: EMBED_APP_URL },
    brief: 'In Settings → Embed settings, create an API key and save it on your server as NOESIS_API_KEY. Add your site to Allowed origins. Never paste the key here. Check: which entry is valid?',
    why: 'Origins are matched exactly: scheme, host and port, with no path and no wildcard.',
    hint: 'No path and no wildcard.',
    answer: 'https://app.example.com',
    wrong: [
      { text: 'https://*.example.com', reason: 'Wildcards are not allowed. List each origin.' },
      { text: 'https://app.example.com/reports', reason: 'An origin has no path.' },
    ],
    output: [{ text: 'Step confirmed by you: key stored, origin added', tone: 'ok' }],
  },
  {
    id: 'real-route',
    title: 'Add the token route',
    surface: 'editor',
    link: { label: 'Open the quickstart', href: `${EMBED_DOCS_URL}/quickstart` },
    brief: 'Run npm install noesis-embed, then add this route to your server and replace the gap with the tenant from your own session. Check: what goes in the gap?',
    snippet: TOKEN_ROUTE,
    why: 'Only your session knows who is signed in, so only your session may choose the tenant.',
    hint: 'It must come from something the browser cannot change.',
    answer: 'The tenant id from the signed-in user’s session',
    wrong: [
      { text: 'The tenant id from the request body', reason: 'The browser controls the body, so any user could pick any tenant.' },
      { text: 'A fixed tenant id', reason: 'Every customer would see the same customer’s data.' },
    ],
    output: [{ text: 'Step confirmed by you: token route added', tone: 'ok' }],
  },
  {
    id: 'real-render',
    title: 'Show the dashboard',
    surface: 'editor',
    link: { label: 'Open the quickstart', href: `${EMBED_DOCS_URL}/quickstart` },
    brief: 'Render the component on a page of your site and load it as two different customers. Check: the page shows origin_not_allowed. What is wrong?',
    snippet: COMPONENT.replace('___', GET_TOKEN),
    why: 'If two customers see two different sets of numbers, your tenant filter works. You have a real embed running.',
    hint: 'The error names the setting to look at.',
    answer: 'The page’s origin is not in Allowed origins',
    wrong: [
      { text: 'The API key was revoked', reason: 'A revoked key gives invalid_api_key, or invalid_token for tokens it already minted.' },
      { text: 'The dashboard is not published', reason: 'That gives dashboard_not_published when your server asks for the token.' },
    ],
    output: [{ text: 'Step confirmed by you: dashboard on your site', tone: 'ok' }],
  },
];
