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

# SQL Server needs the mssql driver extra (keep the double quotes)
uv tool install "noesis-lineage[mssql]"   # or: pipx install "noesis-lineage[mssql]"`,
  },
  {
    id: 'scan-sql-server',
    title: '2. Scan SQL Server',
    body: 'Scans one database per run. Use the server name exactly as you type it in SSMS. Any login that can see the objects works, admin logins included: the scan only reads catalog views and never touches your data. Set NOESIS_MSSQL_PASSWORD in the same terminal first. PowerShell is shown; in cmd.exe use set /p "NOESIS_MSSQL_PASSWORD=Password: ", and on macOS/Linux use read -rs NOESIS_MSSQL_PASSWORD; export NOESIS_MSSQL_PASSWORD. Typing into the hidden prompt works too, but pasting into it can change the password.',
    label: 'SQL Server (T-SQL)',
    code: `# Password first, into this terminal only (PowerShell)
$env:NOESIS_MSSQL_PASSWORD = Read-Host "SQL Server password"

# SQL Server authentication
uvx --from "noesis-lineage[mssql]" noesis-lineage scan --server "sql01" --database "Sales" --user "report_reader" -o sales.json

# Windows authentication (no password needed)
uvx --from "noesis-lineage[mssql]" noesis-lineage scan --server "sql01" --database "Sales" --auth windows -o sales.json

# Named instance, or a dev server with a self-signed certificate
uvx --from "noesis-lineage[mssql]" noesis-lineage scan --server "sql01\\SQLEXPRESS" --database "Sales" --user "sa" --trust-server-certificate -o sales.json

# Custom port: keep the quotes, PowerShell splits an unquoted host,port
uvx --from "noesis-lineage[mssql]" noesis-lineage scan --server "sql01,1433" --database "Sales" --user "sa" -o sales.json

# Only some schemas, with table row counts
uvx --from "noesis-lineage[mssql]" noesis-lineage scan --server "sql01" --database "Sales" --user "report_reader" --schema dbo --schema sales --row-counts -o sales.json`,
  },
  {
    id: 'scan-postgres',
    title: '3. Or scan PostgreSQL',
    body: 'The session runs as READ ONLY. Set NOESIS_PG_PASSWORD in the same terminal first, or type the password at the prompt.',
    label: 'PostgreSQL',
    code: `# Password first, into this terminal only (PowerShell)
$env:NOESIS_PG_PASSWORD = Read-Host "PostgreSQL password"

# Port defaults to 5432; add --port for another one
uvx noesis-lineage scan --dialect postgres --server "db.internal" --database "app" --user "readonly" --sslmode require -o app.json`,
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
  /** False keeps a helper line (a version check, "open the file") out of the search index; the install helper still shows it. */
  readonly indexed?: false;
}

/**
 * Commands for the assistant install helper (content/assistant/install-flows.ts refers to these by key).
 * Lineage commands come from tools/lineage-cli/README.md, MCP from tools/lineage-mcp/README.md and
 * tools/claude-skills/README.md, Embed from packages/embed-sdk/README.md. SQL Server needs the `[mssql]` extra,
 * always double-quoted so one command works in every shell. Password steps are per shell (`-ps`, `-cmd`, `-sh`).
 */
export const installSnippets: Readonly<Record<string, InstallSnippet>> = {
  // Lineage. Every command below except the macOS/Linux password prompts uses only double quotes, so it pastes and
  // runs unchanged in PowerShell, cmd.exe, bash and zsh. Values are quoted because PowerShell splits an unquoted
  // "host,1433" at the comma. YOUR_SERVER, YOUR_DATABASE and YOUR_LOGIN are the only parts a user replaces.
  'lineage-uvx-mssql': {
    label: 'Check it runs (uvx, nothing to install)',
    code: 'uvx --from "noesis-lineage[mssql]" noesis-lineage --version',
  },
  'lineage-uvx-postgres': {
    label: 'Check it runs (uvx, nothing to install)',
    code: 'uvx noesis-lineage --version',
  },
  'lineage-uvtool-mssql': {
    label: 'Install for SQL Server (uv tool)',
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
    code: `pip install "noesis-lineage[mssql]"
noesis-lineage --version`,
  },
  'lineage-pip-postgres': {
    label: 'Install for PostgreSQL (pip)',
    code: `pip install noesis-lineage
noesis-lineage --version`,
  },
  // Password first, into the environment variable the CLI reads, so the scan never shows a hidden prompt (pasting
  // into a hidden prompt on Windows can change the password and fail the login).
  'lineage-password-mssql-ps': {
    label: 'Lineage scan: set NOESIS_MSSQL_PASSWORD for this terminal (PowerShell)',
    code: '$env:NOESIS_MSSQL_PASSWORD = Read-Host "SQL Server password"',
  },
  'lineage-password-mssql-cmd': {
    label: 'Lineage scan: set NOESIS_MSSQL_PASSWORD for this terminal (Command Prompt)',
    code: 'set /p "NOESIS_MSSQL_PASSWORD=SQL Server password: "',
  },
  'lineage-password-mssql-sh': {
    label: 'Lineage scan: set NOESIS_MSSQL_PASSWORD for this terminal (macOS/Linux)',
    code: "printf 'SQL Server password: '; read -rs NOESIS_MSSQL_PASSWORD; echo; export NOESIS_MSSQL_PASSWORD",
  },
  'lineage-password-postgres-ps': {
    label: 'Lineage scan: set NOESIS_PG_PASSWORD for this terminal (PowerShell)',
    code: '$env:NOESIS_PG_PASSWORD = Read-Host "PostgreSQL password"',
  },
  'lineage-password-postgres-cmd': {
    label: 'Lineage scan: set NOESIS_PG_PASSWORD for this terminal (Command Prompt)',
    code: 'set /p "NOESIS_PG_PASSWORD=PostgreSQL password: "',
  },
  'lineage-password-postgres-sh': {
    label: 'Lineage scan: set NOESIS_PG_PASSWORD for this terminal (macOS/Linux)',
    code: "printf 'PostgreSQL password: '; read -rs NOESIS_PG_PASSWORD; echo; export NOESIS_PG_PASSWORD",
  },
  'lineage-scan-mssql': {
    label: 'Scan SQL Server (uvx)',
    code: 'uvx --from "noesis-lineage[mssql]" noesis-lineage scan --server "YOUR_SERVER" --database "YOUR_DATABASE" --user "YOUR_LOGIN" -o lineage.json',
  },
  'lineage-scan-mssql-installed': {
    label: 'Scan SQL Server',
    code: 'noesis-lineage scan --server "YOUR_SERVER" --database "YOUR_DATABASE" --user "YOUR_LOGIN" -o lineage.json',
  },
  'lineage-scan-mssql-windows': {
    label: 'Scan SQL Server with Windows authentication (uvx, no password step)',
    code: 'uvx --from "noesis-lineage[mssql]" noesis-lineage scan --server "YOUR_SERVER" --database "YOUR_DATABASE" --auth windows -o lineage.json',
  },
  'lineage-scan-mssql-windows-installed': {
    label: 'Scan SQL Server with Windows authentication (installed, no password step)',
    code: 'noesis-lineage scan --server "YOUR_SERVER" --database "YOUR_DATABASE" --auth windows -o lineage.json',
  },
  'lineage-scan-postgres': {
    label: 'Scan PostgreSQL (uvx)',
    code: 'uvx noesis-lineage scan --dialect postgres --server "YOUR_SERVER" --database "YOUR_DATABASE" --user "YOUR_LOGIN" --sslmode require -o lineage.json',
  },
  'lineage-scan-postgres-installed': {
    label: 'Scan PostgreSQL',
    code: 'noesis-lineage scan --dialect postgres --server "YOUR_SERVER" --database "YOUR_DATABASE" --user "YOUR_LOGIN" --sslmode require -o lineage.json',
  },
  'lineage-scan-postgres-no-ssl': {
    label: 'Scan PostgreSQL on a server without TLS (uvx)',
    code: 'uvx noesis-lineage scan --dialect postgres --server "YOUR_SERVER" --database "YOUR_DATABASE" --user "YOUR_LOGIN" --sslmode disable -o lineage.json',
  },
  'lineage-scan-postgres-no-ssl-installed': {
    label: 'Scan PostgreSQL on a server without TLS (installed)',
    code: 'noesis-lineage scan --dialect postgres --server "YOUR_SERVER" --database "YOUR_DATABASE" --user "YOUR_LOGIN" --sslmode disable -o lineage.json',
  },
  'lineage-render': {
    label: 'Build the offline viewer (uvx)',
    code: 'uvx noesis-lineage render -i lineage.json -o lineage.html',
  },
  'lineage-render-installed': {
    label: 'Build the offline viewer',
    code: 'noesis-lineage render -i lineage.json -o lineage.html',
  },
  'lineage-clear-password-mssql-ps': {
    label: 'After the Lineage scan: clear NOESIS_MSSQL_PASSWORD (PowerShell)',
    code: 'Remove-Item Env:NOESIS_MSSQL_PASSWORD',
    indexed: false,
  },
  'lineage-clear-password-mssql-cmd': {
    label: 'After the Lineage scan: clear NOESIS_MSSQL_PASSWORD (Command Prompt)',
    code: 'set NOESIS_MSSQL_PASSWORD=',
    indexed: false,
  },
  'lineage-clear-password-mssql-sh': {
    label: 'After the Lineage scan: clear NOESIS_MSSQL_PASSWORD (macOS/Linux)',
    code: 'unset NOESIS_MSSQL_PASSWORD',
    indexed: false,
  },
  'lineage-clear-password-postgres-ps': {
    label: 'After the Lineage scan: clear NOESIS_PG_PASSWORD (PowerShell)',
    code: 'Remove-Item Env:NOESIS_PG_PASSWORD',
    indexed: false,
  },
  'lineage-clear-password-postgres-cmd': {
    label: 'After the Lineage scan: clear NOESIS_PG_PASSWORD (Command Prompt)',
    code: 'set NOESIS_PG_PASSWORD=',
    indexed: false,
  },
  'lineage-clear-password-postgres-sh': {
    label: 'After the Lineage scan: clear NOESIS_PG_PASSWORD (macOS/Linux)',
    code: 'unset NOESIS_PG_PASSWORD',
    indexed: false,
  },
  'lineage-refresh-mssql': {
    label: 'Fetch the latest version (uvx)',
    code: 'uvx --refresh --from "noesis-lineage[mssql]" noesis-lineage --version',
  },
  'lineage-refresh-postgres': {
    label: 'Fetch the latest version (uvx)',
    code: 'uvx --refresh noesis-lineage --version',
  },
  'lineage-path-uvtool': {
    label: 'Put uv tools on your PATH (if you used uv tool install)',
    code: 'uv tool update-shell',
  },
  'lineage-path-pipx': {
    label: 'Put pipx apps on your PATH (if you used pipx)',
    code: 'pipx ensurepath',
  },
  'lineage-trust-cert': {
    label: 'Scan a server with a self-signed certificate (uvx)',
    code: 'uvx --from "noesis-lineage[mssql]" noesis-lineage scan --server "YOUR_SERVER" --database "YOUR_DATABASE" --user "YOUR_LOGIN" --trust-server-certificate -o lineage.json',
  },
  'lineage-trust-cert-installed': {
    label: 'Scan a server with a self-signed certificate (installed)',
    code: 'noesis-lineage scan --server "YOUR_SERVER" --database "YOUR_DATABASE" --user "YOUR_LOGIN" --trust-server-certificate -o lineage.json',
  },
  'lineage-flag-trust-cert': {
    label: 'Add to the scan command for a self-signed certificate',
    code: '--trust-server-certificate',
    indexed: false,
  },
  'lineage-flag-large': {
    label: 'Add to the scan command for a very large database',
    code: '--timeout 300 --max-objects 200000',
    indexed: false,
  },
  'lineage-grant-mssql': {
    label: 'Let a SQL Server login see object definitions (run by a DBA)',
    code: 'GRANT VIEW DEFINITION TO [YOUR_LOGIN];',
  },
  'lineage-open-windows': { label: 'Open the map (Windows)', code: 'start lineage.html', indexed: false },
  'lineage-open-mac': { label: 'Open the map (macOS)', code: 'open lineage.html', indexed: false },
  'lineage-open-linux': { label: 'Open the map (Linux)', code: 'xdg-open lineage.html', indexed: false },
  // Prerequisites. Package-manager commands only: no piped install scripts.
  'lineage-prereq-uv-windows': { label: 'Install uv (Windows)', code: 'winget install --id=astral-sh.uv -e' },
  'lineage-prereq-uv-mac': { label: 'Install uv (macOS, Homebrew)', code: 'brew install uv' },
  'lineage-prereq-uv-check': { label: 'Check uv', code: 'uv --version', indexed: false },
  'lineage-prereq-git-check': { label: 'Check Git', code: 'git --version', indexed: false },
  'lineage-prereq-pipx-check': { label: 'Check pipx', code: 'pipx --version', indexed: false },
  'lineage-prereq-python-windows': { label: 'Check Python (3.12 or newer)', code: 'python --version', indexed: false },
  'lineage-prereq-python-sh': { label: 'Check Python (3.12 or newer)', code: 'python3 --version', indexed: false },
  'lineage-prereq-odbc-windows': {
    label: 'Install ODBC Driver 18 for SQL Server (Windows)',
    code: 'winget install --id=Microsoft.msodbcsql.18 -e',
  },
  'lineage-prereq-odbc-mac': {
    label: 'Install ODBC Driver 18 for SQL Server (macOS, Homebrew)',
    code: `brew tap microsoft/mssql-release https://github.com/Microsoft/homebrew-mssql-release
brew update
brew install msodbcsql18`,
  },
  'lineage-prereq-odbc-linux': { label: 'List installed ODBC drivers (Linux)', code: 'odbcinst -q -d' },
  // noesis-lineage-mcp is not on PyPI yet, so it installs from the public repository. Installing first (instead of
  // `uvx` in the client configuration) shows errors in the terminal and avoids client start-up timeouts.
  // After the PyPI release (tag lineage-mcp-v*), this becomes: uv tool install noesis-lineage-mcp
  'lineage-mcp-install': {
    label: 'Install the Lineage MCP server',
    code: 'uv tool install "git+https://github.com/usenoesis/Noesis#subdirectory=tools/lineage-mcp"',
  },
  'lineage-mcp-bin-dir': { label: 'Print the folder uv installs commands into', code: 'uv tool dir --bin', indexed: false },
  // The quotes around -- matter: PowerShell drops a bare -- when `claude` is the npm script shim.
  'lineage-mcp-claude-code': {
    label: 'Add the Lineage MCP server to Claude Code',
    code: 'claude mcp add noesis-lineage "--" noesis-lineage-mcp',
  },
  'lineage-mcp-claude-code-check': { label: 'Check the connection in Claude Code', code: 'claude mcp list', indexed: false },
  'lineage-mcp-claude-desktop': {
    label: 'Add the Lineage MCP server to Claude Desktop (claude_desktop_config.json)',
    code: `{
  "mcpServers": {
    "noesis-lineage": {
      "command": "noesis-lineage-mcp",
      "env": { "NOESIS_LINEAGE_ROOT": "YOUR_PROJECT_FOLDER" }
    }
  }
}`,
  },
  'lineage-mcp-vscode': {
    label: 'Add the Lineage MCP server to VS Code (.vscode/mcp.json)',
    code: `{
  "servers": {
    "noesis-lineage": {
      "type": "stdio",
      "command": "noesis-lineage-mcp",
      "env": { "NOESIS_LINEAGE_ROOT": "\${workspaceFolder}" }
    }
  }
}`,
  },
  'lineage-skill-sh': {
    label: 'Install the Lineage Claude skill (macOS/Linux)',
    code: `git clone --depth 1 https://github.com/usenoesis/Noesis noesis-repo
mkdir -p ~/.claude/skills
cp -r noesis-repo/tools/claude-skills/noesis-lineage ~/.claude/skills/`,
  },
  'lineage-skill-ps': {
    label: 'Install the Lineage Claude skill (PowerShell)',
    code: `git clone --depth 1 https://github.com/usenoesis/Noesis noesis-repo
New-Item -ItemType Directory -Force "$HOME/.claude/skills"
Copy-Item -Recurse -Force "noesis-repo/tools/claude-skills/noesis-lineage" "$HOME/.claude/skills"`,
  },
  'embed-env': {
    label: 'Server environment for Embed',
    code: `NOESIS_BASE_URL=https://app.usenoesis.dev
NOESIS_API_KEY=YOUR_API_KEY`,
  },
  'embed-install-npm': { label: 'Install the SDK (npm)', code: 'npm install noesis-embed' },
  'embed-install-pnpm': { label: 'Install the SDK (pnpm)', code: 'pnpm add noesis-embed' },
  'embed-install-yarn': { label: 'Install the SDK (yarn)', code: 'yarn add noesis-embed' },
  'embed-mint': { label: 'Mint an embed token on your server', code: embedMintSnippet },
  'embed-react': { label: 'Render the dashboard (React)', code: embedReactSnippet },
  'embed-web-component': { label: 'Render the dashboard (web component)', code: embedWebComponentSnippet },
  'gitql-quickstart': { label: 'GitQL quickstart (PostgreSQL)', code: gitqlQuickstartSnippet },
};
