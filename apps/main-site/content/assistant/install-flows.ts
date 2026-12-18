import type { InstallFlow, InstallNode, InstallProduct } from '../../lib/assistant/schemas';

/**
 * Install-helper flows (docs/specs/site-assistant.md section 5). Data only: commands are referenced by
 * snippet id (content/snippets.ts `installSnippets`), never inlined. Graph rules are checked by
 * `validateInstallFlow` in lib/assistant/install-flow.ts.
 *
 * Lineage: use -> CLI | MCP | Claude skill. CLI: OS -> (Windows: PowerShell | cmd.exe) -> database -> manager ->
 * commands (install, password into the env var for that shell, scan, render, forget password) -> verify -> fixes.
 * GitQL (Beta): waitlist, or the PostgreSQL quickstart; other engines go to beta onboarding. No download command.
 * Embed: framework -> manager -> install -> mint -> render -> verify -> fixes.
 */

const UV_INSTALL_DOCS = 'https://docs.astral.sh/uv/getting-started/installation/';
const ODBC_DOCS = 'https://learn.microsoft.com/sql/connect/odbc/download-odbc-driver-for-sql-server';
const EMBED_DOCS = 'https://app.usenoesis.dev/docs/embed';
const SKILLS_README = 'https://github.com/usenoesis/Noesis/tree/main/tools/claude-skills';

const toRecord = (nodes: readonly InstallNode[]): Record<string, InstallNode> =>
  Object.fromEntries(nodes.map((node) => [node.id, node]));

// ---------------------------------------------------------------------------------------------
// Lineage
// ---------------------------------------------------------------------------------------------

type Manager = 'uvx' | 'uvtool' | 'pipx' | 'pip';
type Db = 'mssql' | 'postgres';
/** The terminal the commands are pasted into: PowerShell, Windows Command Prompt, or a macOS/Linux shell. */
type Shell = 'ps' | 'cmd' | 'sh';

const MANAGERS: readonly { id: Manager; label: string }[] = [
  { id: 'uvx', label: 'uvx (run without installing)' },
  { id: 'uvtool', label: 'uv tool install' },
  { id: 'pipx', label: 'pipx' },
  { id: 'pip', label: 'pip' },
];
const SHELLS: readonly Shell[] = ['ps', 'cmd', 'sh'];
const DBS: readonly Db[] = ['mssql', 'postgres'];

const dbNodeId = (shell: Shell): string => `cli-db-${shell}`;
const managerNodeId = (db: Db, shell: Shell): string => `cli-mgr-${shell}-${db}`;
const runNodeId = (db: Db, shell: Shell, manager: Manager): string => `cli-run-${shell}-${db}-${manager}`;
const verifyNodeId = (db: Db): string => `cli-verify-${db}`;

const RUN_NOTE: Record<Db, string> = {
  mssql:
    'Run the commands in order, in the same terminal window. Replace YOUR_SERVER, YOUR_DATABASE and YOUR_LOGIN and keep the double quotes. YOUR_SERVER is exactly what you type in SSMS, such as sql01, sql01,1433 or sql01\\SQLEXPRESS. Type the password at the password step: the scan then reads it from that window and does not ask again.',
  postgres:
    'Run the commands in order, in the same terminal window. Replace YOUR_SERVER (the host name), YOUR_DATABASE and YOUR_LOGIN and keep the double quotes. Add --port 5433 to the scan for a port other than 5432. Type the password at the password step: the scan then reads it from that window and does not ask again.',
};

function lineageRunNode(db: Db, shell: Shell, manager: Manager): InstallNode {
  const installed = manager === 'uvx' ? '' : '-installed';
  return {
    kind: 'commands',
    id: runNodeId(db, shell, manager),
    title: db === 'mssql' ? 'Install, scan SQL Server, then render' : 'Install, scan PostgreSQL, then render',
    snippetIds: [
      `lineage-${manager}-${db}`,
      `lineage-password-${db}-${shell}`,
      `lineage-scan-${db}${installed}`,
      `lineage-render${installed}`,
      `lineage-clear-password-${db}-${shell}`,
    ],
    note: RUN_NOTE[db],
    next: verifyNodeId(db),
  };
}

function lineageManagerNode(db: Db, shell: Shell): InstallNode {
  return {
    kind: 'choice',
    id: managerNodeId(db, shell),
    prompt: 'How do you want to run it?',
    options: MANAGERS.map((m) => ({ label: m.label, next: runNodeId(db, shell, m.id) })),
  };
}

function lineageDbNode(shell: Shell): InstallNode {
  return {
    kind: 'choice',
    id: dbNodeId(shell),
    prompt: 'Which database do you want to scan?',
    options: [
      { label: 'SQL Server', next: managerNodeId('mssql', shell) },
      { label: 'PostgreSQL', next: managerNodeId('postgres', shell) },
    ],
  };
}

function lineageFixes(db: Db): InstallNode[] {
  const verify = verifyNodeId(db);
  const nodes: InstallNode[] = [
    {
      kind: 'fix',
      id: `cli-fix-python-${db}`,
      text: 'Lineage needs Python 3.12 or newer. Check your version with python --version and upgrade if it is older.',
      link: { url: '/products/lineage', anchor: 'get-started-install', title: 'Lineage: Install' },
      next: verify,
    },
    {
      kind: 'fix',
      id: `cli-fix-uv-${db}`,
      text: 'uv or uvx was not found. Install uv from the official guide, open a new terminal so it is on your PATH, then try again.',
      link: { href: UV_INSTALL_DOCS, title: 'Install uv (official docs)' },
      next: verify,
    },
    {
      kind: 'fix',
      id: `cli-fix-path-${db}`,
      text: 'noesis-lineage is not recognised after installing: its folder is not on your PATH yet. Run the line for the tool you installed with, open a new terminal, then run the password step and the scan again there.',
      snippetIds: ['lineage-path-uvtool', 'lineage-path-pipx'],
      next: verify,
    },
    {
      kind: 'fix',
      id: `cli-fix-refresh-${db}`,
      text: 'uvx can keep an older cached version. Run this once to fetch the latest, then scan again.',
      snippetIds: [`lineage-refresh-${db}`],
      next: verify,
    },
  ];
  if (db === 'mssql') {
    nodes.push(
      {
        kind: 'fix',
        id: 'cli-fix-login-mssql',
        text: 'Login failed (error 18456) means SQL Server refused the login or password. Run the password step again in the same window and type the password rather than pasting it, then scan again. Check that YOUR_SERVER is exactly what you type in SSMS and that the login can open the database. If SSMS connects and the scan still fails, ask your DBA for the state number of the failed login in the SQL Server error log: it names the exact reason.',
        next: verify,
      },
      {
        kind: 'fix',
        id: 'cli-fix-windows-auth',
        text: 'With Windows authentication you skip the password step: the scan signs in as your Windows account. Use the command that matches how you run it.',
        snippetIds: ['lineage-scan-mssql-windows', 'lineage-scan-mssql-windows-installed'],
        next: verify,
      },
      {
        kind: 'fix',
        id: 'cli-fix-odbc',
        text: 'SQL Server scans need Microsoft ODBC Driver 18 for SQL Server (or 17). Install it, then run the scan again.',
        link: { href: ODBC_DOCS, title: 'Download Microsoft ODBC Driver for SQL Server' },
        next: verify,
      },
      {
        kind: 'fix',
        id: 'cli-fix-extra',
        text: 'If scan exits with code 2, the mssql extra is missing. Install or run with the extra, keeping the double quotes around it.',
        snippetIds: ['lineage-uvx-mssql', 'lineage-uvtool-mssql'],
        next: verify,
      },
      {
        kind: 'fix',
        id: 'cli-fix-cert',
        text: 'A server with a self-signed certificate needs --trust-server-certificate. Use it only for a server you trust, such as your own development server.',
        snippetIds: ['lineage-trust-cert', 'lineage-trust-cert-installed'],
        next: verify,
      },
    );
  } else {
    nodes.push(
      {
        kind: 'fix',
        id: 'cli-fix-login-postgres',
        text: 'Password authentication failed means PostgreSQL refused the login or password. Run the password step again in the same window and type the password rather than pasting it, then scan again. Check the host, port, database and login match what works in psql or your database tool.',
        next: verify,
      },
      {
        kind: 'fix',
        id: 'cli-fix-ssl-postgres',
        text: 'If the server does not support TLS, the scan fails with --sslmode require. Use --sslmode disable only on a network you trust.',
        snippetIds: ['lineage-scan-postgres-no-ssl', 'lineage-scan-postgres-no-ssl-installed'],
        next: verify,
      },
    );
  }
  return nodes;
}

function lineageVerifyNode(db: Db): InstallNode {
  const problems =
    db === 'mssql'
      ? [
          { label: 'Login failed for user (18456)', next: 'cli-fix-login-mssql' },
          { label: 'I sign in with Windows authentication', next: 'cli-fix-windows-auth' },
          { label: 'Self-signed certificate error', next: 'cli-fix-cert' },
          { label: 'ODBC driver missing', next: 'cli-fix-odbc' },
          { label: 'Scan exits with code 2', next: 'cli-fix-extra' },
          { label: 'noesis-lineage is not recognised', next: 'cli-fix-path-mssql' },
          { label: 'Python older than 3.12', next: 'cli-fix-python-mssql' },
          { label: 'uv or uvx not found', next: 'cli-fix-uv-mssql' },
          { label: 'Old cached version', next: 'cli-fix-refresh-mssql' },
        ]
      : [
          { label: 'Password authentication failed', next: 'cli-fix-login-postgres' },
          { label: 'Server does not support SSL', next: 'cli-fix-ssl-postgres' },
          { label: 'noesis-lineage is not recognised', next: 'cli-fix-path-postgres' },
          { label: 'Python older than 3.12', next: 'cli-fix-python-postgres' },
          { label: 'uv or uvx not found', next: 'cli-fix-uv-postgres' },
          { label: 'Old cached version', next: 'cli-fix-refresh-postgres' },
        ];
  return {
    kind: 'verify',
    id: verifyNodeId(db),
    prompt: 'Did the scan write lineage.json and the render command build lineage.html?',
    ok: 'cli-done',
    problems,
  };
}

const lineageNodes: InstallNode[] = [
  {
    kind: 'choice',
    id: 'lineage-use',
    prompt: 'How do you want to use Lineage?',
    options: [
      { label: 'Command line (CLI)', next: 'cli-os' },
      { label: 'MCP server for Claude Code or VS Code', next: 'mcp-client' },
      { label: 'Claude skill', next: 'skill-install' },
    ],
  },
  {
    kind: 'choice',
    id: 'cli-os',
    prompt: 'Which operating system?',
    options: [
      { label: 'Windows', next: 'cli-shell-win' },
      { label: 'macOS', next: dbNodeId('sh') },
      { label: 'Linux', next: dbNodeId('sh') },
    ],
  },
  {
    kind: 'choice',
    id: 'cli-shell-win',
    prompt: 'Which terminal will you paste the commands into?',
    options: [
      { label: 'PowerShell (Windows Terminal default)', next: dbNodeId('ps') },
      { label: 'Command Prompt (cmd.exe)', next: dbNodeId('cmd') },
    ],
  },
  ...SHELLS.map(lineageDbNode),
  ...SHELLS.flatMap((shell) => DBS.map((db) => lineageManagerNode(db, shell))),
  ...SHELLS.flatMap((shell) => DBS.flatMap((db) => MANAGERS.map((m) => lineageRunNode(db, shell, m.id)))),
  ...DBS.map(lineageVerifyNode),
  ...DBS.flatMap(lineageFixes),
  {
    kind: 'done',
    id: 'cli-done',
    text: 'Open lineage.html in your browser, or drop lineage.json onto the hosted viewer. Neither uploads anything.',
    links: [
      { url: '/products/lineage', anchor: 'get-started-view', title: 'Lineage: View the map' },
      { url: '/products/lineage', anchor: 'get-started-impact', title: 'Lineage: Check impact before a change' },
    ],
  },
  {
    kind: 'choice',
    id: 'mcp-client',
    prompt: 'Which client?',
    options: [
      { label: 'Claude Code', next: 'mcp-claude-code' },
      { label: 'VS Code', next: 'mcp-vscode' },
    ],
  },
  {
    kind: 'commands',
    id: 'mcp-claude-code',
    title: 'Add the MCP server to Claude Code',
    snippetIds: ['lineage-mcp-claude-code'],
    note: 'Requires uv. The server runs locally over stdio and uploads nothing.',
    next: 'mcp-done',
  },
  {
    kind: 'commands',
    id: 'mcp-vscode',
    title: 'Add the MCP server to VS Code',
    snippetIds: ['lineage-mcp-vscode'],
    note: 'Requires uv. The server runs locally over stdio and uploads nothing.',
    next: 'mcp-done',
  },
  {
    kind: 'done',
    id: 'mcp-done',
    text: 'Ask your agent to summarise a lineage.json or trace the impact of a change. The MCP server has no share tool, so nothing is uploaded.',
    links: [{ url: '/products/lineage', anchor: 'feature-mcp-server-and-claude-skill', title: 'MCP server and Claude skill' }],
  },
  {
    kind: 'commands',
    id: 'skill-install',
    title: 'Install the Claude skill',
    snippetIds: ['lineage-skill-claude-code'],
    note: 'Run this from a clone of the Noesis repository. On claude.ai, zip the skill folder and upload it under Settings, Capabilities, Skills.',
    next: 'skill-done',
  },
  {
    kind: 'done',
    id: 'skill-done',
    links: [
      { href: SKILLS_README, title: 'Claude skills README' },
      { url: '/products/lineage', anchor: 'feature-mcp-server-and-claude-skill', title: 'MCP server and Claude skill' },
    ],
  },
];

// ---------------------------------------------------------------------------------------------
// GitQL (Beta): waitlist, then the PostgreSQL quickstart. No download command is published.
// ---------------------------------------------------------------------------------------------

const gitqlNodes: InstallNode[] = [
  {
    kind: 'choice',
    id: 'gitql-access',
    prompt: 'Do you have GitQL beta access?',
    options: [
      { label: 'Not yet', next: 'gitql-waitlist' },
      { label: 'Yes', next: 'gitql-engine' },
    ],
  },
  {
    kind: 'done',
    id: 'gitql-waitlist',
    text: 'GitQL is in Beta and we are onboarding users in small groups. Join the waitlist on the GitQL page.',
    links: [{ url: '/products/gitql', anchor: 'waitlist', title: 'Join the GitQL beta' }],
  },
  {
    kind: 'choice',
    id: 'gitql-engine',
    prompt: 'Which database engine is your target?',
    options: [
      { label: 'PostgreSQL', next: 'gitql-quickstart' },
      { label: 'MySQL, SQL Server or Oracle', next: 'gitql-other-engine' },
    ],
  },
  {
    kind: 'commands',
    id: 'gitql-quickstart',
    title: 'Quickstart for a PostgreSQL target',
    snippetIds: ['gitql-quickstart'],
    note: 'Assumes gitql is already set up from your beta onboarding. Replace the connection string with yours. Nothing runs against your database until you apply a reviewed plan.',
    next: 'gitql-done',
  },
  {
    kind: 'done',
    id: 'gitql-done',
    links: [
      { url: '/products/gitql', anchor: 'quickstart', title: 'GitQL quickstart' },
      { url: '/products/gitql', anchor: 'how-it-works', title: 'How GitQL works' },
    ],
  },
  {
    kind: 'done',
    id: 'gitql-other-engine',
    text: 'GitQL supports MySQL, SQL Server and Oracle too. Setup for those engines is covered during beta onboarding; the waitlist is the way in.',
    links: [{ url: '/products/gitql', anchor: 'waitlist', title: 'Join the GitQL beta' }],
  },
];

// ---------------------------------------------------------------------------------------------
// Embed
// ---------------------------------------------------------------------------------------------

type EmbedManager = 'npm' | 'pnpm' | 'yarn';
const EMBED_MANAGERS: readonly EmbedManager[] = ['npm', 'pnpm', 'yarn'];
type Framework = 'react' | 'wc';

const embedManagerNode = (fw: Framework): InstallNode => ({
  kind: 'choice',
  id: `embed-mgr-${fw}`,
  prompt: 'Which package manager?',
  options: EMBED_MANAGERS.map((m) => ({ label: m, next: `embed-install-${fw}-${m}` })),
});

const embedInstallNode = (fw: Framework, manager: EmbedManager): InstallNode => ({
  kind: 'commands',
  id: `embed-install-${fw}-${manager}`,
  title: 'Install the SDK',
  snippetIds: [`embed-install-${manager}`],
  next: `embed-mint-${fw}`,
});

const embedMintNode = (fw: Framework): InstallNode => ({
  kind: 'commands',
  id: `embed-mint-${fw}`,
  title: 'Mint a token on your server',
  snippetIds: ['embed-mint'],
  note: 'Server code only. Take the tenant from your own session, never from the request body, and never ship the API key to the browser.',
  next: `embed-render-${fw}`,
});

const embedRenderNode = (fw: Framework): InstallNode => ({
  kind: 'commands',
  id: `embed-render-${fw}`,
  title: fw === 'react' ? 'Render the dashboard in React' : 'Render the dashboard with the web component',
  snippetIds: [fw === 'react' ? 'embed-react' : 'embed-web-component'],
  next: 'embed-verify',
});

const embedFixLink = { href: EMBED_DOCS, title: 'Embed docs' } as const;

const embedNodes: InstallNode[] = [
  {
    kind: 'choice',
    id: 'embed-framework',
    prompt: 'Which framework is your frontend?',
    options: [
      { label: 'React', next: 'embed-mgr-react' },
      { label: 'Other (web component)', next: 'embed-mgr-wc' },
    ],
  },
  embedManagerNode('react'),
  embedManagerNode('wc'),
  ...EMBED_MANAGERS.map((m) => embedInstallNode('react', m)),
  ...EMBED_MANAGERS.map((m) => embedInstallNode('wc', m)),
  embedMintNode('react'),
  embedMintNode('wc'),
  embedRenderNode('react'),
  embedRenderNode('wc'),
  {
    kind: 'verify',
    id: 'embed-verify',
    prompt: 'Does the dashboard show your tenant\u2019s data?',
    ok: 'embed-done',
    problems: [
      { label: '401 from the token mint', next: 'embed-fix-401' },
      { label: 'The tenant sees no data', next: 'embed-fix-no-data' },
      { label: 'Token expired', next: 'embed-fix-expired' },
    ],
  },
  {
    kind: 'fix',
    id: 'embed-fix-401',
    text: 'The token request must come from your server with your workspace API key in the Authorization header. Check the key, and never call this from the browser.',
    link: embedFixLink,
    next: 'embed-verify',
  },
  {
    kind: 'fix',
    id: 'embed-fix-no-data',
    text: 'The tenant value must come from your own session, and every embedded dataset needs a tenant column. The tenant filter is applied server-side from the token.',
    link: embedFixLink,
    next: 'embed-verify',
  },
  {
    kind: 'fix',
    id: 'embed-fix-expired',
    text: 'Embed tokens are short-lived. Pass getToken so the SDK can fetch a fresh token before the current one expires.',
    snippetIds: ['embed-react'],
    link: embedFixLink,
    next: 'embed-verify',
  },
  {
    kind: 'done',
    id: 'embed-done',
    links: [
      embedFixLink,
      { url: '/products/embed', anchor: 'feature-server-side-tenant-isolation', title: 'Server-side tenant isolation' },
    ],
  },
];

export const installFlows: Readonly<Record<InstallProduct, InstallFlow>> = {
  lineage: { product: 'lineage', start: 'lineage-use', nodes: toRecord(lineageNodes) },
  gitql: { product: 'gitql', start: 'gitql-access', nodes: toRecord(gitqlNodes) },
  embed: { product: 'embed', start: 'embed-framework', nodes: toRecord(embedNodes) },
};
