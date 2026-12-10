// More detailed verification
const fs = require('fs');
const path = require('path');

const mdPath = path.join('D:\\Rushil\\noesis', 'research.md');
const htmlPath = path.join('D:\\Rushil\\noesis', 'research.html');

const markdown = fs.readFileSync(mdPath, 'utf-8');
const html = fs.readFileSync(htmlPath, 'utf-8');

console.log('=== DETAILED VERIFICATION ===\n');

// 1. Check ASCII diagrams / flow charts
console.log('1. ASCII Diagrams / Flow Charts:');
const asciiBlocks = markdown.match(/```[\s\S]*?```/g) || [];
console.log(`   Total code blocks in MD: ${asciiBlocks.length}`);
asciiBlocks.forEach((block, i) => {
  const lang = block.match(/^```(\w+)/);
  const content = block.substring(0, 100).replace(/\n/g, ' ');
  console.log(`   Block ${i+1}: ${lang ? lang[1] : 'no-lang'} - ${content}...`);
});

// Check for mermaid diagrams in HTML
const mermaidInHtml = html.match(/<div class="mermaid">[\s\S]*?<\/div>/gi) || [];
console.log(`   Mermaid divs in HTML: ${mermaidInHtml.length}`);

// 2. Check tables
console.log('\n2. Tables:');
const mdTables = markdown.match(/^\|.*\|$/gm) || [];
console.log(`   Table rows in MD: ${mdTables.length}`);
// Count actual table structures in markdown (separated by blank lines)
let mdTableCount = 0;
let inTable = false;
markdown.split('\n').forEach(line => {
  if (line.match(/^\|.*\|$/)) {
    if (!inTable) {
      mdTableCount++;
      inTable = true;
    }
  } else {
    inTable = false;
  }
});
console.log(`   Table structures in MD: ${mdTableCount}`);

const htmlTables = html.match(/<table[\s\S]*?<\/table>/gi) || [];
console.log(`   Table elements in HTML: ${htmlTables.length}`);

// 3. Check task lists
console.log('\n3. Task Lists:');
const mdTasks = markdown.match(/^[\s]*[-*+]\s+\[[ xX]\]\s+.+$/gm) || [];
console.log(`   Task items in MD: ${mdTasks.length}`);
mdTasks.forEach((t, i) => console.log(`   ${i+1}. ${t.trim().substring(0, 80)}`));

const htmlCheckboxes = html.match(/<input[^>]*type=["']checkbox["'][^>]*>/gi) || [];
console.log(`   Checkboxes in HTML: ${htmlCheckboxes.length}`);

// 4. Check blockquotes
console.log('\n4. Blockquotes:');
const mdQuotes = markdown.match(/^>\s+.+$/gm) || [];
console.log(`   Blockquote lines in MD: ${mdQuotes.length}`);

const htmlQuotes = html.match(/<blockquote[\s\S]*?<\/blockquote>/gi) || [];
console.log(`   Blockquote elements in HTML: ${htmlQuotes.length}`);
htmlQuotes.forEach((q, i) => {
  const text = q.replace(/<[^>]+>/g, '').trim().substring(0, 100);
  console.log(`   ${i+1}. ${text}...`);
});

// 5. Check links
console.log('\n5. Links:');
const mdLinks = markdown.match(/\[([^\]]+)\]\(([^)]+)\)/g) || [];
console.log(`   Links in MD: ${mdLinks.length}`);
const uniqueMdLinks = [...new Set(mdLinks.map(l => l.match(/\(([^)]+)\)/)[1]))];
console.log(`   Unique URLs in MD: ${uniqueMdLinks.length}`);

const htmlLinks = html.match(/<a[^>]*href=["']([^"']+)["'][^>]*>/gi) || [];
console.log(`   Links in HTML: ${htmlLinks.length}`);
const uniqueHtmlLinks = [...new Set(htmlLinks.map(l => l.match(/href=["']([^"']+)["']/)[1]))];
console.log(`   Unique URLs in HTML: ${uniqueHtmlLinks.length}`);

// Check for external links preservation
const externalMdLinks = uniqueMdLinks.filter(u => u.startsWith('http'));
const externalHtmlLinks = uniqueHtmlLinks.filter(u => u.startsWith('http'));
console.log(`   External links in MD: ${externalMdLinks.length}`);
console.log(`   External links in HTML: ${externalHtmlLinks.length}`);

// 6. Check code blocks preservation
console.log('\n6. Code Blocks:');
const mdCodeBlocks = markdown.match(/```[\s\S]*?```/g) || [];
console.log(`   Fenced code blocks in MD: ${mdCodeBlocks.length}`);
mdCodeBlocks.forEach((block, i) => {
  const langMatch = block.match(/^```(\w+)/);
  const lines = block.split('\n').length;
  console.log(`   ${i+1}. ${langMatch ? langMatch[1] : 'plain'} (${lines} lines)`);
});

const htmlCodeBlocks = html.match(/<pre[\s\S]*?<\/pre>/gi) || [];
console.log(`   <pre> blocks in HTML: ${htmlCodeBlocks.length}`);

// 7. Check for math content
console.log('\n7. Math Content:');
const mdInlineMath = (markdown.match(/\$[^\$\n]+\$/g) || []).length;
const mdBlockMath = (markdown.match(/\$\$[\s\S]*?\$\$/g) || []).length;
console.log(`   Inline math ($...$) in MD: ${mdInlineMath}`);
console.log(`   Block math ($$...$$) in MD: ${mdBlockMath}`);

const htmlMathInline = (html.match(/<span class="math-inline">/gi) || []).length;
const htmlMathBlock = (html.match(/<div class="math-block">/gi) || []).length;
console.log(`   Inline math spans in HTML: ${htmlMathInline}`);
console.log(`   Block math divs in HTML: ${htmlMathBlock}`);

// 8. Check for specific critical content
console.log('\n8. Critical Content Checks:');
const criticalContent = [
  'noesis_',
  'noesis_app',
  'withUserRls',
  'ROW LEVEL SECURITY',
  'RLS',
  'NOESIS_ENCRYPTION_KEY',
  'NOESIS_COOKIE_DOMAIN',
  'NOESIS_SMTP',
  'NOESIS_UPI_VPA',
  'CRON_SECRET',
  'REPORTS_CRON_SECRET',
  'OPENROUTER_API_KEY',
  'OLLAMA_BASE_URL',
  'OPENAI_API_KEY',
  'ANTHROPIC_API_KEY',
  'NOESIS_AI_PROVIDER',
  'NOESIS_ALLOW_PRIVATE_DATASOURCES',
  'supabase link',
  'supabase migration new',
  'supabase db push',
  'pnpm db:types',
  'pnpm check:migrations',
  'pnpm check:string-sql',
  'pnpm check:no-hex',
  'pnpm test:rls',
  'pnpm test:e2e',
  'uv sync',
  'uv run pytest',
  'uv run ruff',
  'uv run mypy',
  'noesis-lineage scan',
  'noesis-lineage render',
  'noesis-lineage impact',
  'noesis-lineage login',
  'noesis-lineage share',
  'lineage.json',
  'lineage.html',
  'tenant_column',
  'embed-tokens',
  'noesis-embed',
  'Kysely',
  'SSRF',
  'MahaRERA',
  'atlas:grant',
  'atlas:load-boundaries',
  'atlas:load-hpi',
  'atlas:backfill',
  'noesis_payment_requests',
  'noesis_subscriptions',
  'noesis_admin_actions',
  'noesis-payment-proofs',
  'NOESIS_ACTION_SIGNING_KEY',
  'NOESIS_ADMIN_EMAIL',
  'NOESIS_EMBED_SIGNING_KEY',
  'NOESIS_TENANT_HASH_SECRET',
  'NOESIS_AUTH_PEPPER',
];

let allFound = true;
for (const term of criticalContent) {
  const inMd = markdown.includes(term);
  const inHtml = html.includes(term);
  if (inMd && !inHtml) {
    console.log(`   MISSING: "${term}"`);
    allFound = false;
  }
}
if (allFound) {
  console.log('   All critical terms found in HTML!');
}

// 9. Check document structure markers
console.log('\n9. Document Structure:');
const mdSections = [
  'Table of contents',
  '0. Start here',
  '1. Where we really are',
  '2. Critic 1',
  '3. Critic 2',
  '4. Case studies',
  '5. The founder',
  '6. What to add',
  '7. Mumbai go-to-market',
  '8. Funding strategy',
  '9. Recent business models',
  '10. Metrics, milestones',
  '11. Open questions',
  '12. Sources',
];

for (const section of mdSections) {
  const inMd = markdown.includes(section);
  const inHtml = html.includes(section);
  console.log(`   ${section}: MD=${inMd} HTML=${inHtml} ${inMd && !inHtml ? '⚠️' : ''}`);
}

// 10. Check that all URLs from markdown are clickable in HTML
console.log('\n10. URL Verification:');
const allMdUrls = [...new Set(markdown.match(/https?:\/\/[^\s\)\]\}]+/g) || [])];
console.log(`   Total unique URLs in MD: ${allMdUrls.length}`);
let urlIssues = 0;
for (const url of allMdUrls) {
  // Check if URL appears in an anchor tag in HTML
  const urlInAnchor = html.includes(`href="${url}"`) || html.includes(`href='${url}'`);
  if (!urlInAnchor) {
    // Check if it's in plain text
    if (html.includes(url)) {
      console.log(`   URL in plain text (not clickable): ${url.substring(0, 80)}`);
      urlIssues++;
    } else {
      console.log(`   URL MISSING entirely: ${url.substring(0, 80)}`);
      urlIssues++;
    }
  }
}
if (urlIssues === 0) {
  console.log('   All URLs are clickable links in HTML!');
} else {
  console.log(`   ${urlIssues} URL issues found.`);
}

console.log('\n=== VERIFICATION COMPLETE ===');