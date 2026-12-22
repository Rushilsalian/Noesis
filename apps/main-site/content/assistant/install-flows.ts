import type { ExternalLink, InstallFlow, InstallNode, InstallProduct } from '../../lib/assistant/schemas';

/**
 * Install-helper flows (docs/specs/site-assistant.md section 5). Data only: commands are referenced by
 * snippet id (content/snippets.ts `installSnippets`), never inlined. Graph rules are checked by
 * `validateInstallFlow` in lib/assistant/install-flow.ts.
 *
 * Lineage: use -> CLI | MCP | Claude skill | view only. CLI: OS -> (Windows: PowerShell | cmd.exe) -> database ->
 * (Windows + SQL Server: sign-in) -> manager -> prerequisites -> commands -> verify -> fixes.
 * MCP: client -> install the server -> connect the client -> verify -> fixes.
 * GitQL (Beta): waitlist, or the PostgreSQL quickstart; other engines go to beta onboarding. No download command.
 * Embed: console setup -> framework -> manager -> install -> mint -> render -> verify -> fixes.
 */

const UV_INSTALL_DOCS = 'https://docs.astral.sh/uv/getting-started/installation/';
const PIPX_INSTALL_DOCS = 'https://pipx.pypa.io/stable/installation/';
const PYTHON_DOWNLOADS = 'https://www.python.org/downloads/';
const GIT_DOWNLOADS = 'https://git-scm.com/downloads';
const ODBC_DOCS = 'https://learn.microsoft.com/sql/connect/odbc/download-odbc-driver-for-sql-server';
const ODBC_LINUX_DOCS =
  'https://learn.microsoft.com/sql/connect/odbc/linux-mac/installing-the-microsoft-odbc-driver-for-sql-server';
const EMBED_DOCS = 'https://app.usenoesis.dev/docs/embed';
const EMBED_QUICKSTART = 'https://app.usenoesis.dev/docs/embed/quickstart';
const LINEAGE_VIEWER = 'https://lineage.usenoesis.dev';
const SKILLS_README = 'https://github.com/usenoesis/Noesis/tree/main/tools/claude-skills';

const UV_LINK = { href: UV_INSTALL_DOCS, title: 'Install uv (official docs)' } as const;
const GIT_LINK = { href: GIT_DOWNLOADS, title: 'Download Git' } as const;
const MCP_FEATURE_LINK = {
  url: '/products/lineage',
  anchor: 'feature-mcp-server-and-claude-skill',
  title: 'MCP server and Claude skill',
} as const;

const toRecord = (nodes: readonly InstallNode[]): Record<string, InstallNode> =>
  Object.fromEntries(nodes.map((node) => [node.id, node]));

// ---------------------------------------------------------------------------------------------
// Lineage
// ---------------------------------------------------------------------------------------------

type Manager = 'uvx' | 'uvtool' | 'pipx' | 'pip';
type Db = 'mssql' | 'postgres';
/** What is scanned and how it signs in: `mssqlwin` is SQL Server with Windows authentication (no password step). */
type Source = Db | 'mssqlwin';
/** The terminal the commands are pasted into: PowerShell, Windows Command Prompt, or a macOS/Linux shell. */
type Platform = 'ps' | 'cmd' | 'mac' | 'linux';

const MANAGERS: readonly { id: Manager; label: string }[] = [
  { id: 'uvx', label: 'uvx (recommended, runs without installing)' },
  { id: 'uvtool', label: 'uv tool install (a permanent noesis-lineage command)' },
  { id: 'pipx', label: 'pipx' },
  { id: 'pip', label: 'pip' },
];
const PLATFORMS: readonly Platform[] = ['ps', 'cmd', 'mac', 'linux'];
const SOURCES: readonly Source[] = ['mssql', 'mssqlwin', 'postgres'];

const isWindows = (p: Platform): boolean => p === 'ps' || p === 'cmd';
const osOf = (p: Platform): 'windows' | 'mac' | 'linux' => (p === 'mac' || p === 'linux' ? p : 'windows');
const shellOf = (p: Platform): 'ps' | 'cmd' | 'sh' => (p === 'mac' || p === 'linux' ? 'sh' : p);
const dbOf = (s: Source): Db => (s === 'postgres' ? 'postgres' : 'mssql');
const usesUv = (m: Manager): boolean => m === 'uvx' || m === 'uvtool';
const sourcesFor = (p: Platform): readonly Source[] => SOURCES.filter((s) => s !== 'mssqlwin' || isWindows(p));

const dbNodeId = (p: Platform): string => `cli-db-${p}`;
const authNodeId = (p: Platform): string => `cli-auth-${p}`;
const managerNodeId = (s: Source, p: Platform): string => `cli-mgr-${p}-${s}`;
const prepNodeId = (s: Source, p: Platform, m: Manager): string => `cli-prep-${p}-${s}-${m}`;
const runNodeId = (s: Source, p: Platform, m: Manager): string => `cli-run-${p}-${s}-${m}`;
const verifyNodeId = (s: Source): string => `cli-verify-${s}`;

const SERVER_HINT =
  'YOUR_SERVER is exactly what you type in SSMS, such as sql01, sql01,1433 or sql01\\SQLEXPRESS.';
const PASSWORD_HINT =
  'Type the password at the password step: the scan then reads it from that window and does not ask again.';

const RUN_STEPS: Record<Source, readonly string[]> = {
  mssql: [
    'Run the commands in order, in one terminal window. The files are written to the folder you are in.',
    `Replace YOUR_SERVER, YOUR_DATABASE and YOUR_LOGIN and keep the double quotes. ${SERVER_HINT}`,
    PASSWORD_HINT,
  ],
  mssqlwin: [
    'Run the commands in order, in one terminal window. The files are written to the folder you are in.',
    `Replace YOUR_SERVER and YOUR_DATABASE and keep the double quotes. ${SERVER_HINT}`,
    'There is no password step: the scan signs in as the Windows account you are using now.',
  ],
  postgres: [
    'Run the commands in order, in one terminal window. The files are written to the folder you are in.',
    'Replace YOUR_SERVER (the host name), YOUR_DATABASE and YOUR_LOGIN and keep the double quotes. Add --port 5433 to the scan for a port other than 5432.',
    PASSWORD_HINT,
  ],
};

function lineagePrepNode(source: Source, platform: Platform, manager: Manager): InstallNode {
  const os = osOf(platform);
  const sqlServer = dbOf(source) === 'mssql';
  const snippetIds: string[] = [];
  const steps: string[] = [];
  const links: ExternalLink[] = [];

  if (usesUv(manager)) {
    snippetIds.push('lineage-prereq-uv-check');
    if (os !== 'linux') snippetIds.push(`lineage-prereq-uv-${os}`);
    steps.push(
      os === 'linux'
        ? 'uv: if the check below prints a version you are ready. If not, install it from the official guide.'
        : 'uv: run the check first. If it prints a version, skip the install line.',
      'You do not need to install Python yourself: uv downloads a suitable version when it needs one.',
    );
    links.push(UV_LINK);
  } else {
    snippetIds.push(isWindows(platform) ? 'lineage-prereq-python-windows' : 'lineage-prereq-python-sh');
    steps.push('Python 3.12 or newer: the check below prints your version.');
    links.push({ href: PYTHON_DOWNLOADS, title: 'Download Python' });
    if (manager === 'pipx') {
      snippetIds.push('lineage-prereq-pipx-check');
      steps.push('pipx: if the check does not print a version, install it from the official guide.');
      links.push({ href: PIPX_INSTALL_DOCS, title: 'Install pipx (official docs)' });
    } else {
      steps.push('pip installs into the active environment. If it reports an externally managed environment, use uvx or pipx instead.');
    }
  }
  if (sqlServer) {
    snippetIds.push(`lineage-prereq-odbc-${os}`);
    steps.push(
      os === 'linux'
        ? 'Microsoft ODBC Driver 18 for SQL Server: the last command lists installed drivers. If 18 or 17 is missing, follow the Microsoft guide for your distribution.'
        : 'Microsoft ODBC Driver 18 for SQL Server (17 also works): the installer asks you to accept the Microsoft licence.',
    );
    links.push({
      href: os === 'linux' ? ODBC_LINUX_DOCS : ODBC_DOCS,
      title: 'Microsoft ODBC Driver for SQL Server',
    });
  }
  steps.push('If you installed anything, open a new terminal before the next step so it is on your PATH.');

  return {
    kind: 'commands',
    id: prepNodeId(source, platform, manager),
    title: 'Before you start',
    steps,
    snippetIds,
    links,
    action: 'I have these',
    next: runNodeId(source, platform, manager),
  };
}

function lineageRunNode(source: Source, platform: Platform, manager: Manager): InstallNode {
  const db = dbOf(source);
  const shell = shellOf(platform);
  const installed = manager === 'uvx' ? '' : '-installed';
  const password = source !== 'mssqlwin';
  return {
    kind: 'commands',
    id: runNodeId(source, platform, manager),
    title: db === 'mssql' ? 'Install, scan SQL Server, then render' : 'Install, scan PostgreSQL, then render',
    steps: [...RUN_STEPS[source]],
    snippetIds: [
      `lineage-${manager}-${db}`,
      ...(password ? [`lineage-password-${db}-${shell}`] : []),
      `lineage-scan-${source === 'mssqlwin' ? 'mssql-windows' : db}${installed}`,
      `lineage-render${installed}`,
      `lineage-open-${osOf(platform)}`,
      ...(password ? [`lineage-clear-password-${db}-${shell}`] : []),
    ],
    note: 'The scan only reads the database catalog, never your table data, and uploads nothing.',
    next: verifyNodeId(source),
  };
}

function lineageManagerNode(source: Source, platform: Platform): InstallNode {
  return {
    kind: 'choice',
    id: managerNodeId(source, platform),
    prompt: 'How do you want to run it?',
    options: MANAGERS.map((m) => ({ label: m.label, next: prepNodeId(source, platform, m.id) })),
  };
}

function lineageDbNode(platform: Platform): InstallNode {
  return {
    kind: 'choice',
    id: dbNodeId(platform),
    prompt: 'Which database do you want to scan?',
    options: [
      { label: 'SQL Server', next: isWindows(platform) ? authNodeId(platform) : managerNodeId('mssql', platform) },
      { label: 'PostgreSQL', next: managerNodeId('postgres', platform) },
    ],
  };
}

function lineageAuthNode(platform: Platform): InstallNode {
  return {
    kind: 'choice',
    id: authNodeId(platform),
    prompt: 'How do you sign in to SQL Server?',
    options: [
      { label: 'SQL Server login and password', next: managerNodeId('mssql', platform) },
      { label: 'Windows authentication (my Windows account)', next: managerNodeId('mssqlwin', platform) },
    ],
  };
}

interface Problem {
  readonly label: string;
  readonly fix: InstallNode;
}

/** Fixes for one scan source, most common first. Each one returns to that source's verify step. */
function lineageProblems(source: Source): Problem[] {
  const db = dbOf(source);
  const next = verifyNodeId(source);
  const fix = (
    label: string,
    key: string,
    text: string,
    extra: Pick<Extract<InstallNode, { kind: 'fix' }>, 'snippetIds' | 'link'> = {},
  ): Problem => ({ label, fix: { kind: 'fix', id: `cli-fix-${key}-${source}`, text, ...extra, next } });

  const problems: Problem[] = [];
  if (source === 'mssql') {
    problems.push(
      fix(
        'Login failed for user (18456)',
        'login',
        'Login failed (error 18456) means SQL Server refused the login or password. Run the password step again in the same window and type the password rather than pasting it, then scan again. Check that YOUR_SERVER is exactly what you type in SSMS and that the login can open the database. If SSMS connects and the scan still fails, ask your DBA for the state number of the failed login in the SQL Server error log: it names the exact reason.',
      ),
      fix(
        'I sign in with Windows authentication',
        'windows-auth',
        'On Windows you can skip the password step: the scan signs in as your Windows account. Use the command that matches how you run it.',
        { snippetIds: ['lineage-scan-mssql-windows', 'lineage-scan-mssql-windows-installed'] },
      ),
      fix(
        'Self-signed certificate error',
        'cert',
        'A server with a self-signed certificate needs --trust-server-certificate. If you tick Trust server certificate in SSMS, this is your case. Use it only for a server you trust.',
        { snippetIds: ['lineage-trust-cert', 'lineage-trust-cert-installed'] },
      ),
    );
  } else if (source === 'mssqlwin') {
    problems.push(
      fix(
        'Login failed (18456)',
        'login',
        'SQL Server does not accept the Windows account you are using now. Check that SSMS connects from this same account with Windows Authentication, and that the account can open the database. If you use a different account in SSMS, open the terminal as that account. If you have a SQL Server login instead, go back and choose it.',
      ),
      fix(
        'Self-signed certificate error',
        'cert',
        'If you tick Trust server certificate in SSMS, add this to the end of your scan command and run it again. Use it only for a server you trust.',
        { snippetIds: ['lineage-flag-trust-cert'] },
      ),
    );
  } else {
    problems.push(
      fix(
        'Password authentication failed',
        'login',
        'Password authentication failed means PostgreSQL refused the login or password. Run the password step again in the same window and type the password rather than pasting it, then scan again. Check the host, port, database and login match what works in psql or your database tool.',
      ),
      fix(
        'Server does not support SSL',
        'ssl',
        'If the server does not support TLS, the scan fails with --sslmode require. Use --sslmode disable only on a network you trust.',
        { snippetIds: ['lineage-scan-postgres-no-ssl', 'lineage-scan-postgres-no-ssl-installed'] },
      ),
    );
  }
  problems.push(
    fix(
      'Could not connect to the server',
      'connect',
      db === 'mssql'
        ? 'Check the server name first: copy it from SSMS, and keep the double quotes, because PowerShell splits an unquoted name at the comma. Then check that this machine can reach it: connect the VPN if you need one, and ask your DBA whether TCP/IP is enabled and the port is open to you. If SSMS connects from this machine, the cause is usually the certificate: use the self-signed certificate fix.'
        : 'Check the host name and port with psql or your database tool on this same machine. Connect the VPN if you need one, add --port if the server does not use 5432, and ask whether its firewall and pg_hba.conf allow your address.',
    ),
  );
  if (db === 'mssql') {
    problems.push(
      fix(
        'ODBC driver missing',
        'odbc',
        'SQL Server scans need Microsoft ODBC Driver 18 for SQL Server (or 17). Install it, open a new terminal, then run the scan again.',
        { link: { href: ODBC_DOCS, title: 'Download Microsoft ODBC Driver for SQL Server' } },
      ),
      fix(
        'Scan exits with code 2',
        'extra',
        'Exit code 2 usually means the mssql extra is missing. Install or run with the extra, keeping the double quotes around it.',
        { snippetIds: ['lineage-uvx-mssql', 'lineage-uvtool-mssql'] },
      ),
      fix(
        'Procedures or tables are missing from the map',
        'permission',
        'SQL Server hides objects the login may not see. Ask your DBA to run this in the database you scan, with your login or Windows account in place of YOUR_LOGIN, then scan again. It gives no access to table data.',
        { snippetIds: ['lineage-grant-mssql'] },
      ),
    );
  }
  problems.push(
    fix(
      'Very large database: timeout or object limit',
      'large',
      'Add these options to the end of your scan command to give each catalog query more time and allow more objects. To scan only part of the database, add --schema with a schema name instead; you can repeat it.',
      { snippetIds: ['lineage-flag-large'] },
    ),
    fix(
      'noesis-lineage is not recognised',
      'path',
      'noesis-lineage is not recognised after installing: its folder is not on your PATH yet. Run the line for the tool you installed with, open a new terminal, then run the password step (if you have one) and the scan again there. If you used pip, uvx avoids the problem.',
      { snippetIds: ['lineage-path-uvtool', 'lineage-path-pipx'] },
    ),
    fix(
      'uv or uvx not found',
      'uv',
      'uv or uvx was not found. Install uv from the official guide, open a new terminal so it is on your PATH, then try again.',
      { link: UV_LINK },
    ),
    fix(
      'Python older than 3.12',
      'python',
      'Lineage needs Python 3.12 or newer. The simplest fix is to use uvx, which downloads a suitable Python for you. With pipx or pip, upgrade Python first.',
      { link: { url: '/products/lineage', anchor: 'get-started-install', title: 'Lineage: Install' } },
    ),
    fix('Old cached version', 'refresh', 'uvx can keep an older cached version. Run this once to fetch the latest, then scan again.', {
      snippetIds: [`lineage-refresh-${db}`],
    }),
  );
  return problems;
}

function lineageVerifyNodes(source: Source): InstallNode[] {
  const problems = lineageProblems(source);
  return [
    {
      kind: 'verify',
      id: verifyNodeId(source),
      prompt: 'Did the scan write lineage.json and the render command build lineage.html?',
      ok: 'cli-done',
      problems: problems.map((p) => ({ label: p.label, next: p.fix.id })),
    },
    ...problems.map((p) => p.fix),
  ];
}

const mcpInstallNode = (client: 'claude-code' | 'claude-desktop' | 'vscode'): InstallNode => ({
  kind: 'commands',
  id: `mcp-install-${client}`,
  title: 'Install the MCP server',
  steps: [
    'You need uv and Git. Both checks below should print a version.',
    'The install line fetches the server from the public Noesis repository. It can take a minute.',
    'If uv says its folder is not on your PATH, run the last line, then open a new terminal.',
  ],
  snippetIds: ['lineage-prereq-uv-check', 'lineage-prereq-git-check', 'lineage-mcp-install', 'lineage-path-uvtool'],
  links: [UV_LINK, GIT_LINK],
  next: `mcp-${client}`,
});

const lineageNodes: InstallNode[] = [
  {
    kind: 'choice',
    id: 'lineage-use',
    prompt: 'How do you want to use Lineage?',
    options: [
      { label: 'Command line (CLI): scan my database', next: 'cli-os' },
      { label: 'MCP server for Claude or VS Code', next: 'mcp-client' },
      { label: 'Claude skill', next: 'skill-os' },
      { label: 'I already have a lineage.json to view', next: 'view-only' },
    ],
  },
  {
    kind: 'done',
    id: 'view-only',
    text: 'Nothing to install: drop lineage.json onto the hosted viewer. The file stays in your browser and is not uploaded.',
    links: [
      { href: LINEAGE_VIEWER, title: 'Open the Lineage viewer' },
      { url: '/products/lineage', anchor: 'get-started-view', title: 'Lineage: View the map' },
    ],
  },
  {
    kind: 'choice',
    id: 'cli-os',
    prompt: 'Which operating system?',
    options: [
      { label: 'Windows', next: 'cli-shell-win' },
      { label: 'macOS', next: dbNodeId('mac') },
      { label: 'Linux', next: dbNodeId('linux') },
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
  ...PLATFORMS.map(lineageDbNode),
  ...PLATFORMS.filter(isWindows).map(lineageAuthNode),
  ...PLATFORMS.flatMap((p) =>
    sourcesFor(p).flatMap((s) => [
      lineageManagerNode(s, p),
      ...MANAGERS.flatMap((m) => [lineagePrepNode(s, p, m.id), lineageRunNode(s, p, m.id)]),
    ]),
  ),
  ...SOURCES.flatMap(lineageVerifyNodes),
  {
    kind: 'done',
    id: 'cli-done',
    text: 'You are set up. Open lineage.html in your browser, or drop lineage.json onto the hosted viewer. Neither uploads anything.',
    links: [
      { href: LINEAGE_VIEWER, title: 'Open the Lineage viewer' },
      { url: '/products/lineage', anchor: 'get-started-view', title: 'Lineage: View the map' },
      { url: '/products/lineage', anchor: 'get-started-impact', title: 'Lineage: Check impact before a change' },
    ],
  },
  {
    kind: 'choice',
    id: 'mcp-client',
    prompt: 'Which client?',
    options: [
      { label: 'Claude Code', next: 'mcp-install-claude-code' },
      { label: 'Claude Desktop', next: 'mcp-install-claude-desktop' },
      { label: 'VS Code', next: 'mcp-install-vscode' },
    ],
  },
  mcpInstallNode('claude-code'),
  mcpInstallNode('claude-desktop'),
  mcpInstallNode('vscode'),
  {
    kind: 'commands',
    id: 'mcp-claude-code',
    title: 'Add the MCP server to Claude Code',
    steps: [
      'Run this in the project folder that holds lineage.json, and start Claude Code from the same folder.',
      'The second command should show noesis-lineage as connected.',
    ],
    snippetIds: ['lineage-mcp-claude-code', 'lineage-mcp-claude-code-check'],
    note: 'The server runs locally over stdio and uploads nothing.',
    next: 'mcp-verify',
  },
  {
    kind: 'commands',
    id: 'mcp-claude-desktop',
    title: 'Add the MCP server to Claude Desktop',
    steps: [
      'In Claude Desktop, open Settings, then Developer, then Edit Config.',
      'Merge this into claude_desktop_config.json. Replace YOUR_PROJECT_FOLDER with the full path of the folder that holds lineage.json; on Windows write it with forward slashes, such as C:/work/sales.',
      'Quit Claude Desktop completely and open it again.',
    ],
    snippetIds: ['lineage-mcp-claude-desktop'],
    note: 'The server runs locally over stdio and uploads nothing.',
    next: 'mcp-verify',
  },
  {
    kind: 'commands',
    id: 'mcp-vscode',
    title: 'Add the MCP server to VS Code',
    steps: [
      'Save this as .vscode/mcp.json in the folder that holds lineage.json.',
      'Open that folder in VS Code, run MCP: List Servers from the Command Palette and start noesis-lineage.',
    ],
    snippetIds: ['lineage-mcp-vscode'],
    note: 'The server runs locally over stdio and uploads nothing.',
    next: 'mcp-verify',
  },
  {
    kind: 'verify',
    id: 'mcp-verify',
    prompt: 'Does your client show noesis-lineage as connected, and can it summarise lineage.json?',
    ok: 'mcp-done',
    problems: [
      { label: 'The server does not start or is not found', next: 'mcp-fix-path' },
      { label: 'It cannot find lineage.json', next: 'mcp-fix-root' },
      { label: 'I do not have a lineage.json yet', next: 'mcp-fix-scan' },
      { label: 'uv is not found', next: 'mcp-fix-uv' },
      { label: 'The install fails with a Git error', next: 'mcp-fix-git' },
    ],
  },
  {
    kind: 'fix',
    id: 'mcp-fix-path',
    text: 'Your client cannot see the folder uv installs into. Run the first line and restart the client. If it still fails, which is common for desktop apps, run the second line to print the folder and use the full path to noesis-lineage-mcp as the command in the client configuration.',
    snippetIds: ['lineage-path-uvtool', 'lineage-mcp-bin-dir'],
    next: 'mcp-verify',
  },
  {
    kind: 'fix',
    id: 'mcp-fix-root',
    text: 'The server only reads files inside its project folder, using paths relative to it. Put lineage.json in that folder. In Claude Code, start it from the folder; in Claude Desktop, check NOESIS_LINEAGE_ROOT in the configuration.',
    next: 'mcp-verify',
  },
  {
    kind: 'fix',
    id: 'mcp-fix-scan',
    text: 'The MCP server reads a map that the CLI makes. Restart this helper, choose Command line (CLI) to scan your database, and save lineage.json in your project folder.',
    link: { url: '/products/lineage', anchor: 'get-started-install', title: 'Lineage: Install' },
    next: 'mcp-verify',
  },
  {
    kind: 'fix',
    id: 'mcp-fix-uv',
    text: 'Install uv from the official guide, open a new terminal so it is on your PATH, then run the install line again.',
    link: UV_LINK,
    next: 'mcp-verify',
  },
  {
    kind: 'fix',
    id: 'mcp-fix-git',
    text: 'uv uses Git to fetch the server. Install Git, open a new terminal, then run the install line again. On a company network, check that github.com is reachable.',
    snippetIds: ['lineage-mcp-install'],
    link: GIT_LINK,
    next: 'mcp-verify',
  },
  {
    kind: 'done',
    id: 'mcp-done',
    text: 'Ask your agent to summarise lineage.json or trace the impact of a change. The MCP server has no share tool, so nothing is uploaded.',
    links: [MCP_FEATURE_LINK],
  },
  {
    kind: 'choice',
    id: 'skill-os',
    prompt: 'Where do you want the skill?',
    options: [
      { label: 'Claude Code on Windows (PowerShell)', next: 'skill-install-ps' },
      { label: 'Claude Code on macOS or Linux', next: 'skill-install-sh' },
    ],
  },
  ...(['ps', 'sh'] as const).map(
    (shell): InstallNode => ({
      kind: 'commands',
      id: `skill-install-${shell}`,
      title: 'Install the Claude skill for all your projects',
      steps: [
        'You need Git. The commands download the public Noesis repository and copy the skill into your Claude folder.',
        'Restart Claude Code, then ask it what reads or writes a table.',
      ],
      snippetIds: [`lineage-skill-${shell}`],
      note: 'The skill runs the Lineage CLI, so set that up too. For claude.ai, zip the noesis-lineage folder and upload it under Settings, Capabilities, Skills.',
      links: [GIT_LINK],
      next: 'skill-done',
    }),
  ),
  {
    kind: 'done',
    id: 'skill-done',
    links: [{ href: SKILLS_README, title: 'Claude skills README' }, MCP_FEATURE_LINK],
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
  ...(fw === 'react' ? { note: 'The React component needs React 19. On an older version, use the web component.' } : {}),
  next: `embed-mint-${fw}`,
});

const embedMintNode = (fw: Framework): InstallNode => ({
  kind: 'commands',
  id: `embed-mint-${fw}`,
  title: 'Mint a token on your server',
  snippetIds: ['embed-mint'],
  steps: [
    'Put this in a route on your server, such as POST /api/noesis-token, that returns { token }. The dashboard calls it.',
    'dashboardId is your published dashboard. tenantValue is the signed-in customer, taken from your own session and never from the request body.',
  ],
  note: 'Server code only: never ship the API key to the browser.',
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
    kind: 'commands',
    id: 'embed-setup',
    title: 'Before you start: set up the Noesis console',
    steps: [
      'Sign in at app.usenoesis.dev and connect your database with a read-only user.',
      'Give every dataset a tenant column and enable it for embedding, then build and publish a dashboard.',
      'As a workspace owner or admin, open Settings, then Embed settings, and create an API key. It is shown once.',
      'On the same page, add the exact origin of your site under Allowed origins, such as https://app.example.com. Add http://localhost:3000 for local development. An empty list refuses every embed.',
      'Put the key in your server environment, never in browser code or your repository.',
    ],
    snippetIds: ['embed-env'],
    links: [{ href: EMBED_QUICKSTART, title: 'Embed quickstart' }],
    action: 'I have these',
    next: 'embed-framework',
  },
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
      { label: 'origin_not_allowed (403)', next: 'embed-fix-origin' },
      { label: '401 from the token mint', next: 'embed-fix-401' },
      { label: 'dashboard_not_published (409)', next: 'embed-fix-published' },
      { label: 'The tenant sees no data', next: 'embed-fix-no-data' },
      { label: 'Token expired', next: 'embed-fix-expired' },
    ],
  },
  {
    kind: 'fix',
    id: 'embed-fix-origin',
    text: 'The site showing the dashboard is not in your allowed origins. In the console, open Settings, then Embed settings, and add its exact origin: scheme, host and port, with no path or trailing slash.',
    link: { href: EMBED_QUICKSTART, title: 'Embed quickstart' },
    next: 'embed-verify',
  },
  {
    kind: 'fix',
    id: 'embed-fix-published',
    text: 'Tokens are only minted for published dashboards. Publish the dashboard in the console, then load the page again.',
    link: { href: EMBED_QUICKSTART, title: 'Embed quickstart' },
    next: 'embed-verify',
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
  embed: { product: 'embed', start: 'embed-setup', nodes: toRecord(embedNodes) },
};
