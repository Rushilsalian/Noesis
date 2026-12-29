import { getLineageDataset } from '../lineage/datasets';
import type { LineageDataset } from '../lineage/types';
import { LINEAGE_INSTALL } from '../site';
import { RENDER_OUTPUT, scanOutput } from './cli';
import { CLI_VERSION } from './cli-version';
import type { Step } from './types';

const kirana = getLineageDataset('kirana-mart') as LineageDataset;
const SERVER = 'localhost';
const SCAN = `${LINEAGE_INSTALL} scan --server ${SERVER} --database ${kirana.database} --user report_reader -o lineage.json`;

/** Installing Lineage for SQL Server, including the two failures people really hit. */
export const LINEAGE_INSTALL_STEPS: readonly Step[] = [
  {
    id: 'version',
    title: 'Get the CLI',
    surface: 'shell',
    brief: 'uv is already on this machine. Run the Lineage CLI with its SQL Server extra and print its version.',
    why: 'uvx fetches the package into a cache and runs it. The [mssql] extra adds the SQL Server driver; the base install stays small.',
    hint: 'uvx --from takes the package with its extra, then you give the program name and --version.',
    answer: `${LINEAGE_INSTALL} --version`,
    accept: { kind: 'command' },
    wrong: [
      { text: 'uvx noesis-lineage --version', reason: 'This runs, but without the [mssql] extra a SQL Server scan stops and asks for the driver.' },
      { text: 'npm install noesis-lineage', reason: 'Lineage is a Python package on PyPI, not an npm package.' },
    ],
    output: [{ text: `noesis-lineage ${CLI_VERSION}`, tone: 'ok' }],
  },
  {
    id: 'grant',
    title: 'Ask for read-only access',
    surface: 'sql',
    brief: 'As the DBA, give the report_reader login the one permission a scan needs to read object definitions.',
    why: 'VIEW DEFINITION shows the code of views and procedures. It gives no access to the rows in your tables.',
    hint: 'The permission is called VIEW DEFINITION. The statement is GRANT … TO report_reader.',
    answer: 'GRANT VIEW DEFINITION TO report_reader;',
    accept: { kind: 'text', pattern: /^grant\s+view\s+definition\s+to\s+\[?report_reader\]?\s*;?$/i },
    wrong: [
      { text: 'ALTER ROLE db_owner ADD MEMBER report_reader;', reason: 'db_owner can change and drop everything. A scan only reads the catalog.' },
      { text: 'GRANT INSERT, UPDATE TO report_reader;', reason: 'A scan never writes, so it needs no write permission.' },
    ],
    output: [{ text: 'Commands completed successfully.', tone: 'ok' }],
  },
  {
    id: 'password',
    title: 'Set the password safely',
    surface: 'shell',
    brief: 'Put the password in the environment variable the CLI reads. Use a made-up value: this is a simulation.',
    why: 'The CLI has no password option on purpose: command lines end up in shell history and process lists.',
    hint: 'The variable is NOESIS_MSSQL_PASSWORD. In PowerShell: $env:NAME = Read-Host "Password".',
    answer: '$env:NOESIS_MSSQL_PASSWORD = Read-Host "Password"',
    accept: { kind: 'text', pattern: /^(\$env:NOESIS_MSSQL_PASSWORD\s*=\s*\S.*|(export\s+)?NOESIS_MSSQL_PASSWORD=\S.*|read\s+-r?s\S*\s.*NOESIS_MSSQL_PASSWORD.*)$/i },
    wrong: [
      { text: `${LINEAGE_INSTALL} scan --password hunter2`, reason: 'There is no --password option. It would leave the password in your shell history.' },
      { text: 'echo hunter2 > password.txt', reason: 'The CLI does not read this file, and the password is now on disk in plain text.' },
    ],
    output: [{ text: 'Password: ********', tone: 'dim' }],
  },
  {
    id: 'first-scan',
    title: 'First scan',
    surface: 'shell',
    brief: `Scan database ${kirana.database} on ${SERVER} as report_reader and write lineage.json.`,
    why: 'This failure is normal on a new machine: pyodbc needs Microsoft’s ODBC driver, which pip and uv cannot install.',
    hint: 'scan needs --server, --database and --user, then -o for the output file.',
    answer: SCAN,
    accept: { kind: 'command' },
    wrong: [
      { text: `${LINEAGE_INSTALL} render --database ${kirana.database}`, reason: 'render draws an existing lineage.json. You need to scan first.' },
      { text: `${LINEAGE_INSTALL} share -i lineage.json`, reason: 'share uploads a finished scan, and only when you ask. There is nothing to share yet.' },
    ],
    output: [
      { text: "error: No supported ODBC driver found. Install 'ODBC Driver 18 for SQL Server' (or 17) from Microsoft.", tone: 'error' },
    ],
  },
  {
    id: 'odbc',
    title: 'Fix the missing driver',
    surface: 'shell',
    brief: 'Read the error, then install the driver it names. On Windows, winget can do it.',
    why: 'Driver 18 encrypts the connection and checks the server certificate by default. That matters in the next step.',
    hint: 'The winget package id is Microsoft.msodbcsql.18.',
    answer: 'winget install Microsoft.msodbcsql.18',
    accept: { kind: 'text', pattern: /^winget\s+install\s+(-e\s+|--exact\s+)?(--id\s+)?Microsoft\.msodbcsql\.18(\s+-e)?$/i },
    wrong: [
      { text: 'pip install pyodbc', reason: 'The [mssql] extra already installed pyodbc. The Microsoft driver underneath it is what is missing.' },
      { text: 'winget install Microsoft.SQLServer.2022.Express', reason: 'That installs a whole database server. You only need the client driver.' },
    ],
    output: [
      { text: 'Found Microsoft ODBC Driver 18 for SQL Server [Microsoft.msodbcsql.18]', tone: 'dim' },
      { text: 'Successfully installed', tone: 'ok' },
      { text: '> scan again', tone: 'dim' },
      {
        text: `error: Could not connect to '${SERVER}' (OperationalError). Check the server name, credentials and that the ODBC driver trusts the server certificate (--trust-server-certificate for local dev servers).`,
        tone: 'error',
      },
    ],
  },
  {
    id: 'scan',
    title: 'Scan the local server',
    surface: 'shell',
    brief: 'The driver works now, but this local dev server has a self-signed certificate. Run the scan again and accept it.',
    why: 'Only do this for a local development server. In production, install a trusted certificate and leave the flag out.',
    hint: 'Use the same scan command and add --trust-server-certificate.',
    answer: `${SCAN} --trust-server-certificate`,
    accept: { kind: 'command' },
    wrong: [
      { text: `${SCAN} --sslmode disable`, reason: '--sslmode does not apply to SQL Server scans. The error message names the right flag.' },
      { text: `${SCAN} --include-names`, reason: 'This stores server and database names in the file. It does not change how the certificate is checked.' },
    ],
    output: scanOutput(kirana),
  },
  {
    id: 'render',
    title: 'Open the map',
    surface: 'shell',
    brief: 'Turn lineage.json into a single offline page called lineage.html.',
    why: 'The page works offline and its security policy blocks every network request, so you can pass it to a colleague.',
    hint: 'render takes -i for the input and -o for the output. It needs no database driver.',
    answer: 'uvx noesis-lineage render -i lineage.json -o lineage.html',
    accept: { kind: 'command' },
    wrong: [
      { text: 'uvx noesis-lineage share -i lineage.json', reason: 'share uploads your graph to a link. You only want a local page.' },
      { text: 'uvx noesis-lineage scan -o lineage.html', reason: 'scan writes the graph data. render draws it.' },
    ],
    output: RENDER_OUTPUT,
  },
];
