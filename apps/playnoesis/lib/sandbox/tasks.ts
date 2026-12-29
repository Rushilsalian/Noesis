import { getLineageDataset } from '../lineage/datasets';
import { LINEAGE_INSTALL } from '../site';
import { impactOutput, scanOutput } from './cli';
import type { Step } from './types';

export const PREP_XP = 10;
export const SCAN_XP = 20;
export const EMBED_TASK_XP = 30;

/** Before the blind round: access and connection only, nothing that shows the map. */
const PREP: Readonly<Record<string, readonly Step[]>> = {
  'kirana-mart': [
    {
      id: 'prep-kirana',
      title: 'Request access',
      surface: 'sql',
      brief: 'Kirana Mart’s DBA asks what report_reader needs for a scan of KiranaSales. Write the grant.',
      why: 'Same grant as in the install level: definitions only, no table data.',
      hint: 'GRANT VIEW DEFINITION TO …',
      answer: 'GRANT VIEW DEFINITION TO report_reader;',
      accept: { kind: 'text', pattern: /^grant\s+view\s+definition\s+to\s+\[?report_reader\]?\s*;?$/i },
      wrong: [{ text: 'ALTER ROLE db_owner ADD MEMBER report_reader;', reason: 'db_owner can change and drop everything. A scan only reads the catalog.' }],
      output: [{ text: 'Commands completed successfully.', tone: 'ok' }],
    },
  ],
  'citycare-billing': [
    {
      id: 'prep-citycare',
      title: 'Fix the refused login',
      surface: 'shell',
      brief: 'The first connection to CityCareHIS fails with “SQL Server refused login \'report_reader\' (error 18456)”. The password was pasted into the hidden prompt. What do you try first?',
      why: 'On Windows, pasting into a hidden prompt can change the password. The environment variable avoids the prompt.',
      hint: 'You did this in the install level: the CLI can read the password from the environment.',
      answer: '$env:NOESIS_MSSQL_PASSWORD = Read-Host "Password"',
      wrong: [
        { text: `${LINEAGE_INSTALL} scan --trust-server-certificate`, reason: 'Error 18456 is a refused login. The certificate was already accepted by then.' },
        { text: 'GRANT VIEW DEFINITION TO report_reader;', reason: 'Permissions matter after signing in. This login is refused before that.' },
      ],
      output: [{ text: 'Login accepted', tone: 'ok' }],
    },
  ],
  'finledger-core': [
    {
      id: 'prep-finledger',
      title: 'Pass the audit rule',
      surface: 'console',
      brief: 'Auditors want a map, but no SQL text or server names may leave the bank. Which scan options keep to that rule?',
      why: 'SQL text and names are left out unless you ask for them. Rules and logic summaries are still included, so review a file before sharing it.',
      hint: 'Think about what the file contains when you add nothing.',
      answer: 'The defaults: no --include-sql, no --include-names',
      wrong: [
        { text: 'Add --include-names only', reason: 'This writes the server and database names into the file.' },
        { text: 'Add --include-sql only', reason: 'This stores the full SQL text of every module in the file.' },
      ],
      output: [{ text: 'Scan approved by audit', tone: 'ok' }],
    },
  ],
};

const scanCommand = (server: string, database: string, extra = '') =>
  `${LINEAGE_INSTALL} scan --server ${server} --database ${database} --user report_reader${extra} -o lineage.json`;

const scanStep = (slug: string, server: string, brief: string, hint: string, extra = ''): Step => {
  const dataset = getLineageDataset(slug);
  if (!dataset) throw new Error(`Unknown dataset ${slug}`);
  return {
    id: `scan-${slug}`,
    title: 'Scan the database',
    surface: 'shell',
    brief,
    why: 'The map is ready, and nothing left this machine.',
    hint,
    answer: scanCommand(server, dataset.database, extra),
    accept: { kind: 'command' },
    wrong: [],
    output: scanOutput(dataset),
  };
};

/** After the blind round: scan, then trace an object that is not part of the coming spill's answer. */
const SCAN: Readonly<Record<string, readonly Step[]>> = {
  'kirana-mart': [
    scanStep('kirana-mart', 'POS-DB01', 'Scan KiranaSales on server POS-DB01 as report_reader. Write lineage.json.', 'Use --server, --database and --user, then -o.'),
    {
      id: 'impact-kirana',
      title: 'Trace a table',
      surface: 'shell',
      brief: 'The buying team wants to change dbo.Products. List what reads from it.',
      why: 'impact works offline on lineage.json. Each line is one column feeding another, with the expression in brackets.',
      hint: 'uvx noesis-lineage impact, then the table name.',
      answer: 'uvx noesis-lineage impact dbo.Products',
      accept: { kind: 'command' },
      wrong: [],
      output: impactOutput('kirana-mart'),
    },
    {
      id: 'read-kirana',
      title: 'Read the result',
      surface: 'console',
      brief: 'Which report number changes if CostPrice changes?',
      why: 'The aggregate line shows it: CostPrice feeds Margin through SUM(s.NetAmount - p.CostPrice).',
      hint: 'Find the line that starts from CostPrice.',
      answer: 'Margin in dbo.vw_ProductMargin',
      wrong: [
        { text: 'Sku in dbo.vw_ProductMargin', reason: 'Sku comes straight from dbo.Products.Sku, not from CostPrice.' },
        { text: 'Revenue in rpt.vw_RegionRevenue', reason: 'This view is not in the output, so CostPrice does not reach it.' },
      ],
      output: [{ text: 'Impact confirmed', tone: 'ok' }],
    },
  ],
  'citycare-billing': [
    scanStep(
      'citycare-billing',
      'HIS-DB02',
      'Scan CityCareHIS on server HIS-DB02 as report_reader. Parse only the schemas billing, claims and rpt.',
      '--schema can be repeated: one for each schema.',
      ' --schema billing --schema claims --schema rpt',
    ),
    {
      id: 'read-citycare',
      title: 'Find the blind spot',
      surface: 'console',
      brief: 'The scan reports 1 partial and 1 failed parse. claims.usp_SyncClaimStatus was created WITH ENCRYPTION. How should you treat it?',
      why: 'The code of an encrypted module cannot be read. SQL Server’s dependency catalog still gives some edges, but no rules or columns.',
      hint: 'Failed does not mean it is missing from the map.',
      answer: 'It is on the map, but its rules are unknown: ask the vendor',
      wrong: [
        { text: 'It has no dependencies, so it is safe to change', reason: 'An unreadable module is unknown, not unused.' },
        { text: 'The whole scan failed: run it again', reason: 'The other modules were mapped. Only this one cannot be read.' },
      ],
      output: [{ text: 'Blind spot noted: claims.usp_SyncClaimStatus', tone: 'ok' }],
    },
    {
      id: 'impact-citycare',
      title: 'Trace the bills',
      surface: 'shell',
      brief: 'Trace what depends on dbo.Bills.',
      why: 'The number in brackets is the distance: [2] means the change passes through one other object first.',
      hint: 'uvx noesis-lineage impact, then the table name.',
      answer: 'uvx noesis-lineage impact dbo.Bills',
      accept: { kind: 'command' },
      wrong: [],
      output: impactOutput('citycare-billing'),
    },
  ],
  'finledger-core': [
    scanStep('finledger-core', 'CBS-DB01', 'Scan FinLedgerCBS on server CBS-DB01 as report_reader, within the audit rule.', 'Add no extra options: the defaults leave SQL text and names out.'),
    {
      id: 'impact-finledger',
      title: 'Trace upstream',
      surface: 'shell',
      brief: 'The board questions a number in rpt.vw_BranchBalances. Trace where its data comes from.',
      why: 'Upstream answers “where does this number come from?”. Downstream answers “what breaks if I change this?”.',
      hint: 'impact goes downstream by default. Use --direction to turn it around.',
      answer: 'uvx noesis-lineage impact rpt.vw_BranchBalances --direction up',
      accept: { kind: 'command' },
      wrong: [],
      output: impactOutput('finledger-core'),
    },
    {
      id: 'read-finledger',
      title: 'Name the source',
      surface: 'console',
      brief: 'Which column does Balance finally come from?',
      why: 'Balance is copied from MonthEndBalances, which holds SUM(t.Amount) over core.Transactions.',
      hint: 'Follow Balance from line [1] to line [2].',
      answer: 'core.Transactions.Amount',
      wrong: [
        { text: 'core.Accounts.ProductCode', reason: 'ProductCode groups the numbers. It is not added up.' },
        { text: 'rpt.MonthEndBalances.Balance', reason: 'That is one hop. The table itself is filled from somewhere else.' },
      ],
      output: [{ text: 'Source confirmed', tone: 'ok' }],
    },
  ],
};

const EMBED: Readonly<Record<string, readonly Step[]>> = {
  clinicflow: [
    {
      id: 'clinicflow-invoices',
      title: 'Embed the invoices',
      surface: 'console',
      field: 'Tenant column',
      snippet: 'invoices\n  invoice_id\n  clinic_id\n  appointment_id\n  total_inr\n  issued_at',
      brief: 'Clinics also want invoices. Set the tenant column for this dataset.',
      why: 'Each embeddable dataset needs its own tenant column, even in the same database.',
      hint: 'It is the same column as on appointments.',
      answer: 'clinic_id',
      accept: { kind: 'text' },
      wrong: [{ text: 'invoice_id', reason: 'That gives every invoice its own tenant.' }],
      output: [{ text: 'Dataset saved: invoices, tenant column clinic_id', tone: 'ok' }],
    },
    {
      id: 'clinicflow-lines',
      title: 'The table with no clinic',
      surface: 'console',
      snippet: 'payment_lines\n  line_id\n  invoice_id\n  mode\n  amount_inr',
      brief: 'payment_lines has no clinic_id. How do you embed it safely?',
      why: 'The view gives every payment line its clinic, so the server-side filter works on it too.',
      hint: 'invoice_id leads to a table that knows the clinic.',
      answer: 'Create a view that joins clinic_id in from invoices',
      wrong: [
        { text: 'Use invoice_id as the tenant column', reason: 'The token holds a clinic, not an invoice. The filter would match nothing, or the wrong rows.' },
        { text: 'Embed it without a tenant column', reason: 'Embed refuses this: every clinic would see every payment.' },
      ],
      output: [{ text: 'Dataset saved: v_payment_lines, tenant column clinic_id', tone: 'ok' }],
    },
  ],
  schooldesk: [
    {
      id: 'schooldesk-find',
      title: 'Review the token route',
      surface: 'editor',
      snippet: `export async function POST(req: Request) {
  const { schoolId } = await req.json();
  const user = await requireSession(req);
  return mintToken({ dashboardId, tenantValue: schoolId, userId: user.id });
}`,
      brief: 'A contractor wrote this route. What can a principal do with it?',
      why: 'The route checks who is signed in, then ignores that and trusts the browser’s schoolId.',
      hint: 'Where does tenantValue come from?',
      answer: 'Read another school’s fees by sending its id',
      wrong: [
        { text: 'Nothing: requireSession protects it', reason: 'The session proves who they are, but the school still comes from the request body.' },
        { text: 'Steal the API key', reason: 'The key stays on the server. The problem is which school the token is for.' },
      ],
      output: [{ text: 'Finding: the browser chooses the tenant', tone: 'error' }],
    },
    {
      id: 'schooldesk-fix',
      title: 'Fix it',
      surface: 'editor',
      snippet: `export async function POST(req: Request) {
  const user = await requireSession(req);
  return mintToken({ dashboardId, tenantValue: ___, userId: user.id });
}`,
      brief: 'Fill the gap so that the server decides the school.',
      why: 'The school now comes from the session. Whatever the browser sends is ignored.',
      hint: 'The signed-in user belongs to one school.',
      answer: 'user.schoolId',
      wrong: [
        { text: "req.headers.get('x-school-id')", reason: 'Headers are set by the caller too.' },
        { text: "'S-01'", reason: 'Every principal would see Riverside Public School.' },
      ],
      output: [{ text: 'Token minted for the signed-in user’s school', tone: 'ok' }],
    },
  ],
  shiplog: [
    {
      id: 'shiplog-origin',
      title: 'Allow a shipper portal',
      surface: 'console',
      field: 'Allowed origin',
      brief: 'Kaveri Exports opens its reports at https://kaveri.shiplog.example/reports. Add its origin.',
      why: 'Origins are matched exactly, so each shipper sub-domain is listed on its own. A workspace can hold 20.',
      hint: 'Scheme and host only.',
      answer: 'https://kaveri.shiplog.example',
      accept: { kind: 'text' },
      wrong: [
        { text: 'https://*.shiplog.example', reason: 'Wildcards are not allowed. Add each portal’s origin.' },
        { text: 'https://kaveri.shiplog.example/reports', reason: 'An origin has no path.' },
      ],
      output: [{ text: 'Allowed origin added: https://kaveri.shiplog.example', tone: 'ok' }],
    },
    {
      id: 'shiplog-ttl',
      title: 'Shorten the token',
      surface: 'editor',
      snippet: `body: JSON.stringify({
  dashboardId,
  tenantValue: user.shipperId,
  expiresIn: ___, // seconds
})`,
      brief: 'Security wants the shortest token lifetime that Embed accepts.',
      why: 'expiresIn accepts 60 to 900 seconds and defaults to 600. The SDK fetches a new token before the old one ends.',
      hint: 'The range is 60 to 900 seconds.',
      answer: '60',
      accept: { kind: 'text' },
      wrong: [
        { text: '10', reason: 'Below the minimum of 60, the API answers validation_failed.' },
        { text: '86400', reason: 'A day is far above the maximum of 900 seconds.' },
      ],
      output: [{ text: 'Token minted, expires in 60 seconds', tone: 'ok' }],
    },
  ],
};

export const prepTasks = (slug: string): readonly Step[] => PREP[slug] ?? [];
export const scanTasks = (slug: string): readonly Step[] => SCAN[slug] ?? [];
export const embedTasks = (slug: string): readonly Step[] => EMBED[slug] ?? [];
