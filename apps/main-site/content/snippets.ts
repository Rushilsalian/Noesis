/** Code snippets adapted from docs/specs/embed-sdk.md, the Embed quickstart and the GitQL CLI help. */

export const embedMintSnippet = `// Server code only. Take the tenant from YOUR session, never from the request body.
const res = await fetch(\`\${process.env.NOESIS_BASE_URL}/api/v1/embed-tokens\`, {
  method: 'POST',
  headers: {
    authorization: \`Bearer \${process.env.NOESIS_API_KEY}\`,
    'content-type': 'application/json',
  },
  body: JSON.stringify({ dashboardId, tenantValue }),
});
const { token } = await res.json();`;

export const embedReactSnippet = `'use client';
import { NoesisDashboard } from 'noesis-embed/react';

export function SalesDashboard() {
  return (
    <NoesisDashboard
      dashboardId={dashboardId}
      getToken={async () => {
        const res = await fetch('/api/noesis-token', { method: 'POST' });
        return (await res.json()).token;
      }}
    />
  );
}`;

export const gitqlQuickstartSnippet = `gitql init
gitql target add dev --engine postgres --dsn "postgres://app@localhost:5432/app"
gitql target use dev
gitql snapshot                         # read the live schema into canonical files
gitql commit -m "baseline"
gitql diff --live --target dev         # object-level diff: live database vs HEAD
gitql plan --out migration_plan.sql    # dependency-ordered SQL with risk warnings
gitql apply --dry-run                  # show what would run; nothing executes`;

export const embedWebComponentSnippet = `<script type="module">
  import 'noesis-embed';
</script>
<noesis-dashboard dashboard-id="..." token="..." base-url="https://app.usenoesis.dev"></noesis-dashboard>`;

/** One step of the Lineage command guide on /products/lineage (flags match `noesis-lineage <cmd> --help`). */
export interface LineageGuideStep {
  id: string;
  title: string;
  body: string;
  label: string;
  code: string;
}

/** End-user command guide for Lineage, adapted from tools/lineage-cli/README.md and the CLI help. */
export const lineageGuide: readonly LineageGuideStep[] = [
  {
    id: 'install',
    title: '1. Install',
    body: 'Needs uv (or pipx/pip) and Python 3.12+. For SQL Server, also install Microsoft ODBC Driver 18 for SQL Server.',
    label: 'Install or run without installing',
    code: `# Run straight from PyPI, nothing to install
uvx noesis-lineage --help

# Or install once to get a noesis-lineage command
uv tool install noesis-lineage        # or: pipx install noesis-lineage
noesis-lineage --version

# SQL Server needs the mssql driver extra
uv tool install 'noesis-lineage[mssql]'   # or: pipx install 'noesis-lineage[mssql]'`,
  },
  {
    id: 'scan-sql-server',
    title: '2. Scan SQL Server',
    body: 'Scans one database per run. Use the server name exactly as you type it in SSMS. Any login that can see the objects works, admin logins included: the scan only reads catalog views and never touches your data. You are prompted for the password, or it is read from NOESIS_MSSQL_PASSWORD.',
    label: 'SQL Server (T-SQL)',
    code: `# SQL Server authentication
uvx --from 'noesis-lineage[mssql]' noesis-lineage scan --server sql01 --database Sales --user report_reader -o sales.json

# Windows authentication
uvx --from 'noesis-lineage[mssql]' noesis-lineage scan --server sql01 --database Sales --auth windows -o sales.json

# Named instance, or a dev server with a self-signed certificate
uvx --from 'noesis-lineage[mssql]' noesis-lineage scan --server "sql01\\SQLEXPRESS" --database Sales --user sa --trust-server-certificate -o sales.json

# Custom port
uvx --from 'noesis-lineage[mssql]' noesis-lineage scan --server sql01,1433 --database Sales --user sa -o sales.json

# Only some schemas, with table row counts
uvx --from 'noesis-lineage[mssql]' noesis-lineage scan --server sql01 --database Sales --user report_reader --schema dbo --schema sales --row-counts -o sales.json`,
  },
  {
    id: 'scan-postgres',
    title: '3. Or scan PostgreSQL',
    body: 'The session runs as READ ONLY. You are prompted for the password, or it is read from NOESIS_PG_PASSWORD.',
    label: 'PostgreSQL',
    code: `# Port defaults to 5432; add --port for another one
uvx noesis-lineage scan --dialect postgres --server db.internal --database app --user readonly --sslmode require -o app.json`,
  },
  {
    id: 'view',
    title: '4. View the map',
    body: 'Render a single offline HTML file, or drop the JSON onto the hosted viewer. Neither uploads anything. Zoom in to read names, hover a block to see it while zoomed out, and click any object for what it reads, writes and calls.',
    label: 'Open the interactive map',
    code: `# Self-contained HTML: works offline, makes no network requests
uvx noesis-lineage render -i sales.json -o sales.html

# Then open sales.html in your browser, or drag sales.json onto
# https://lineage.usenoesis.dev (the file stays in your browser)`,
  },
  {
    id: 'impact',
    title: '5. Check impact before a change',
    body: 'Trace what breaks downstream of a table or column, or where its data comes from upstream.',
    label: 'Impact analysis (offline)',
    code: `# Everything downstream of a table
uvx noesis-lineage impact -i sales.json Sales.SalesOrderHeader -d down

# One column, both directions, limited depth
uvx noesis-lineage impact -i sales.json Sales.SalesOrderHeader -c TotalDue -d both --max-depth 3

# Machine-readable output
uvx noesis-lineage impact -i sales.json Sales.SalesOrderHeader -d down --json`,
  },
  {
    id: 'share',
    title: '6. Share a link (optional)',
    body: 'The only command that uploads. It asks before uploading; reports are private unless you choose unlisted or public.',
    label: 'Share with your team',
    code: `uvx noesis-lineage login                 # one-time, signs in through your browser
uvx noesis-lineage share -i sales.json --title "Sales DB" --visibility unlisted
uvx noesis-lineage logout                # removes the stored token`,
  },
];

/** A copyable command block used by the assistant's install helper. */
export interface InstallSnippet {
  readonly label: string;
  readonly code: string;
}

/**
 * Commands for the assistant install helper (content/assistant/install-flows.ts refers to these by key).
 * Lineage commands come from tools/lineage-cli/README.md, MCP from tools/lineage-mcp/README.md and
 * tools/claude-skills/README.md, Embed from packages/embed-sdk/README.md. SQL Server needs the `[mssql]` extra,
 * single-quoted for bash/PowerShell and double-quoted (the `-cmd` keys) for Windows cmd.exe.
 */
export const installSnippets: Readonly<Record<string, InstallSnippet>> = {
  'lineage-uvx-mssql': {
    label: 'Run SQL Server scans without installing (uvx)',
    code: "uvx --from 'noesis-lineage[mssql]' noesis-lineage --help",
  },
  'lineage-uvx-mssql-cmd': {
    label: 'Run SQL Server scans without installing (uvx, Windows cmd.exe)',
    code: 'uvx --from "noesis-lineage[mssql]" noesis-lineage --help',
  },
  'lineage-uvx-postgres': {
    label: 'Run PostgreSQL scans without installing (uvx)',
    code: 'uvx noesis-lineage --help',
  },
  'lineage-uvtool-mssql': {
    label: 'Install for SQL Server (uv tool)',
    code: `uv tool install 'noesis-lineage[mssql]'
noesis-lineage --version`,
  },
  'lineage-uvtool-mssql-cmd': {
    label: 'Install for SQL Server (uv tool, Windows cmd.exe)',
    code: `uv tool install "noesis-lineage[mssql]"
noesis-lineage --version`,
  },
  'lineage-uvtool-postgres': {
    label: 'Install for PostgreSQL (uv tool)',
    code: `uv tool install noesis-lineage
noesis-lineage --version`,
  },
  'lineage-pipx-mssql': {
    label: 'Install for SQL Server (pipx)',
    code: `pipx install 'noesis-lineage[mssql]'
noesis-lineage --version`,
  },
  'lineage-pipx-mssql-cmd': {
    label: 'Install for SQL Server (pipx, Windows cmd.exe)',
    code: `pipx install "noesis-lineage[mssql]"
noesis-lineage --version`,
  },
  'lineage-pipx-postgres': {
    label: 'Install for PostgreSQL (pipx)',
    code: `pipx install noesis-lineage
noesis-lineage --version`,
  },
  'lineage-pip-mssql': {
    label: 'Install for SQL Server (pip)',
    code: `pip install 'noesis-lineage[mssql]'
noesis-lineage --version`,
  },
  'lineage-pip-mssql-cmd': {
    label: 'Install for SQL Server (pip, Windows cmd.exe)',
    code: `pip install "noesis-lineage[mssql]"
noesis-lineage --version`,
  },
  'lineage-pip-postgres': {
    label: 'Install for PostgreSQL (pip)',
    code: `pip install noesis-lineage
noesis-lineage --version`,
  },
  'lineage-scan-mssql': {
    label: 'Scan SQL Server with uvx',
    code: "uvx --from 'noesis-lineage[mssql]' noesis-lineage scan --server myserver --database Sales --user report_reader -o lineage.json",
  },
  'lineage-scan-mssql-cmd': {
    label: 'Scan SQL Server with uvx (Windows cmd.exe)',
    code: 'uvx --from "noesis-lineage[mssql]" noesis-lineage scan --server myserver --database Sales --user report_reader -o lineage.json',
  },
  'lineage-scan-mssql-installed': {
    label: 'Scan SQL Server (installed command)',
    code: 'noesis-lineage scan --server myserver --database Sales --user report_reader -o lineage.json',
  },
  'lineage-scan-postgres': {
    label: 'Scan PostgreSQL with uvx',
    code: 'uvx noesis-lineage scan --dialect postgres --server db.example.com --database sales --user reader --sslmode require -o lineage.json',
  },
  'lineage-scan-postgres-installed': {
    label: 'Scan PostgreSQL (installed command)',
    code: 'noesis-lineage scan --dialect postgres --server db.example.com --database sales --user reader --sslmode require -o lineage.json',
  },
  'lineage-render': {
    label: 'Build the offline viewer',
    code: 'uvx noesis-lineage render -i lineage.json -o lineage.html',
  },
  'lineage-refresh': {
    label: 'Replace an older cached version (uvx)',
    code: 'uvx --refresh noesis-lineage --help',
  },
  'lineage-trust-cert': {
    label: 'Accept a self-signed SQL Server certificate (local development only)',
    code: "uvx --from 'noesis-lineage[mssql]' noesis-lineage scan --server localhost --database Sales --user me --trust-server-certificate",
  },
  'lineage-trust-cert-cmd': {
    label: 'Accept a self-signed SQL Server certificate (Windows cmd.exe, local development only)',
    code: 'uvx --from "noesis-lineage[mssql]" noesis-lineage scan --server localhost --database Sales --user me --trust-server-certificate',
  },
  'lineage-mcp-claude-code': {
    label: 'Add the Lineage MCP server to Claude Code',
    code: 'claude mcp add noesis-lineage -e NOESIS_LINEAGE_ROOT="$PWD" -- uvx noesis-lineage-mcp',
  },
  'lineage-mcp-vscode': {
    label: 'Add the Lineage MCP server to VS Code (.vscode/mcp.json)',
    code: `{
  "servers": {
    "noesis-lineage": {
      "type": "stdio",
      "command": "uvx",
      "args": ["noesis-lineage-mcp"],
      "env": { "NOESIS_LINEAGE_ROOT": "\${workspaceFolder}" }
    }
  }
}`,
  },
  'lineage-skill-claude-code': {
    label: 'Install the Lineage Claude skill (run from a clone of the Noesis repository)',
    code: `cp -r tools/claude-skills/noesis-lineage .claude/skills/     # this project
cp -r tools/claude-skills/noesis-lineage ~/.claude/skills/   # all projects`,
  },
  'embed-install-npm': { label: 'Install the SDK (npm)', code: 'npm install noesis-embed' },
  'embed-install-pnpm': { label: 'Install the SDK (pnpm)', code: 'pnpm add noesis-embed' },
  'embed-install-yarn': { label: 'Install the SDK (yarn)', code: 'yarn add noesis-embed' },
  'embed-mint': { label: 'Mint an embed token on your server', code: embedMintSnippet },
  'embed-react': { label: 'Render the dashboard (React)', code: embedReactSnippet },
  'embed-web-component': { label: 'Render the dashboard (web component)', code: embedWebComponentSnippet },
  'gitql-quickstart': { label: 'GitQL quickstart (PostgreSQL)', code: gitqlQuickstartSnippet },
};
