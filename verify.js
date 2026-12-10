// Verification script to compare markdown and HTML content
const fs = require('fs');
const path = require('path');
const showdown = require('showdown');

const mdPath = path.join('D:\\Rushil\\noesis', 'research.md');
const htmlPath = path.join('D:\\Rushil\\noesis', 'research.html');

const markdown = fs.readFileSync(mdPath, 'utf-8');
const html = fs.readFileSync(htmlPath, 'utf-8');

// Convert markdown to HTML for comparison
const converter = new showdown.Converter({
  tables: true,
  tasklists: true,
  strikethrough: true,
  emoji: false,
  headerLevelStart: 1,
  simplifiedAutoLink: true,
  literalMidWordUnderscores: false,
  openLinksInNewWindow: true,
  ghCodeBlocks: true,
  ghCompatibleHeaderId: true,
  noHeaderId: false,
  parseImgDimensions: true,
  smoothLivePreview: false,
  completeHTMLDocument: false,
  omitExtraWLInCodeBlocks: false,
  disableForced4SpacesIndentedSublists: false,
  simpleLineBreaks: false,
  requireSpaceBeforeHeadingText: true,
  smartIndentationFix: true,
  tablesHeaderId: false,
  backslashEscapesHTMLTags: true,
});

converter.addExtension({
  type: 'lang',
  regex: /```mermaid\n([\s\S]*?)```/g,
  replace: '<div class="mermaid">$1</div>'
});

converter.addExtension({
  type: 'lang',
  regex: /\$\$([\s\S]*?)\$\$/g,
  replace: '<div class="math-block">$1</div>'
});

converter.addExtension({
  type: 'lang',
  regex: /\$([^\$\n]+?)\$/g,
  replace: '<span class="math-inline">$1</span>'
});

const mdHtml = converter.makeHtml(markdown);

// Function to strip HTML tags and normalize whitespace
function stripHtml(html) {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

// Function to strip markdown syntax
function stripMarkdown(md) {
  return md
    .replace(/^#{1,6}\s+/gm, '') // Headers
    .replace(/\*\*(.+?)\*\*/g, '$1') // Bold
    .replace(/\*(.+?)\*/g, '$1') // Italic
    .replace(/`(.+?)`/g, '$1') // Inline code
    .replace(/~~(.+?~~)/g, '$1') // Strikethrough
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') // Links
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1') // Images
    .replace(/^[-*+]\s+/gm, '') // List markers
    .replace(/^\d+\.\s+/gm, '') // Numbered lists
    .replace(/^>\s+/gm, '') // Blockquotes
    .replace(/^```[\s\S]*?```/gm, '') // Code blocks
    .replace(/^\|.*\|$/gm, '') // Tables (simplified)
    .replace(/\n{2,}/g, '\n') // Multiple newlines
    .replace(/\s+/g, ' ')
    .trim();
}

// Get text content for comparison
const mdText = stripMarkdown(markdown);
const htmlText = stripHtml(html);
const mdHtmlText = stripHtml(mdHtml);

console.log('=== CONTENT COMPARISON ===');
console.log('Markdown text length:', mdText.length);
console.log('HTML text length:', htmlText.length);
console.log('MD->HTML text length:', mdHtmlText.length);

// Check if markdown content appears in HTML
const mdWords = mdText.split(/\s+/).filter(w => w.length > 3);
let found = 0;
let missing = [];
for (const word of mdWords) {
  if (htmlText.toLowerCase().includes(word.toLowerCase())) {
    found++;
  } else {
    missing.push(word);
  }
}

console.log('\n=== WORD-LEVEL VERIFICATION ===');
console.log('Total unique words (>3 chars):', mdWords.length);
console.log('Found in HTML:', found);
console.log('Missing:', missing.length);
if (missing.length > 0) {
  console.log('Sample missing words:', missing.slice(0, 20));
}

// Count elements in markdown
function countElements(text, patterns) {
  const counts = {};
  for (const [name, regex] of Object.entries(patterns)) {
    const matches = text.match(regex);
    counts[name] = matches ? matches.length : 0;
  }
  return counts;
}

const mdPatterns = {
  headings: /^#{1,6}\s+.+$/gm,
  listItems: /^[\s]*[-*+]\s+.+$/gm,
  numberedItems: /^[\s]*\d+\.\s+.+$/gm,
  codeBlocks: /^```[\s\S]*?```/gm,
  inlineCode: /`[^`\n]+`/g,
  links: /\[([^\]]+)\]\([^)]+\)/g,
  images: /!\[([^\]]*)\]\([^)]+\)/g,
  tables: /^\|.*\|$/gm,
  blockquotes: /^>\s+.+$/gm,
  horizontalRules: /^---$/gm,
  bold: /\*\*.+?\*\*/g,
  italic: /\*.+?\*/g,
  strikethrough: /~~.+?~~/g,
  taskItems: /^[\s]*[-*+]\s+\[[ xX]\]\s+.+$/gm,
};

const htmlPatterns = {
  headings: /<h[1-6][^>]*>[\s\S]*?<\/h[1-6]>/gi,
  listItems: /<li[^>]*>[\s\S]*?<\/li>/gi,
  codeBlocks: /<pre[\s\S]*?<\/pre>/gi,
  inlineCode: /<code[^>]*>[\s\S]*?<\/code>/gi,
  links: /<a[^>]*href=[^>]*>[\s\S]*?<\/a>/gi,
  images: /<img[^>]*>/gi,
  tables: /<table[\s\S]*?<\/table>/gi,
  blockquotes: /<blockquote[\s\S]*?<\/blockquote>/gi,
  horizontalRules: /<hr[^>]*>/gi,
  bold: /<strong>[\s\S]*?<\/strong>/gi,
  italic: /<em>[\s\S]*?<\/em>/gi,
  taskItems: /<input[^>]*type=["']checkbox["'][^>]*>/gi,
};

console.log('\n=== ELEMENT COUNTS ===');
console.log('Markdown:');
const mdCounts = countElements(markdown, mdPatterns);
for (const [k, v] of Object.entries(mdCounts)) {
  console.log(`  ${k}: ${v}`);
}

console.log('HTML:');
const htmlCounts = countElements(html, htmlPatterns);
for (const [k, v] of Object.entries(htmlCounts)) {
  console.log(`  ${k}: ${v}`);
}

// Check for specific content that might be missing
console.log('\n=== KEY CONTENT CHECKS ===');
const keyPhrases = [
  'Noesis',
  'Lineage',
  'Embed',
  'Atlas',
  'Mumbai',
  'Critic 1',
  'Critic 2',
  'TechnicalArchitecture.md',
  'CLAUDE.md',
  'UPI',
  'Supabase',
  'Vercel',
  'MCP',
  'PyPI',
  'RERA',
  'Y Combinator',
  'PostHog',
  'Supabase',
  'Tailwind',
  'Chargebee',
  'BrowserStack',
  'Atlan',
  'SigNoz',
  'Postman',
];

for (const phrase of keyPhrases) {
  const inMd = markdown.toLowerCase().includes(phrase.toLowerCase());
  const inHtml = html.toLowerCase().includes(phrase.toLowerCase());
  if (inMd && !inHtml) {
    console.log(`MISSING in HTML: "${phrase}"`);
  }
}

// Check heading hierarchy
console.log('\n=== HEADING HIERARCHY ===');
const mdHeadings = markdown.match(/^#{1,6}\s+.+$/gm) || [];
console.log('Markdown headings:', mdHeadings.length);
mdHeadings.slice(0, 20).forEach(h => console.log('  ' + h));

const htmlHeadings = html.match(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/gi) || [];
console.log('HTML headings:', htmlHeadings.length);
htmlHeadings.slice(0, 20).forEach(h => {
  const text = h.replace(/<[^>]+>/g, '').trim();
  console.log('  ' + text.substring(0, 100));
});

console.log('\n=== VERIFICATION COMPLETE ===');