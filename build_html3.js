// Read the markdown file
const fs = require('fs');
const path = require('path');

const mdPath = path.join('D:\\Rushil\\noesis', 'research.md');
const markdown = fs.readFileSync(mdPath, 'utf-8');

// Parse markdown to HTML
const showdown = require('showdown');

// Custom converter with extensions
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

// Add Mermaid support
converter.addExtension({
  type: 'lang',
  regex: /```mermaid\n([\s\S]*?)```/g,
  replace: '<div class="mermaid">$1</div>'
});

// Add math support for inline and block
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

// Convert
let html = converter.makeHtml(markdown);

// Now write the HTML file in parts
const outPath = path.join('D:\\Rushil\\noesis', 'research.html');
const out = fs.createWriteStream(outPath, { encoding: 'utf8' });

function write(line) {
  out.write(line + '\n');
}

// HTML Header
write('<!DOCTYPE html>');
write('<html lang="en">');
write('<head>');
write('  <meta charset="UTF-8">');
write('  <meta name="viewport" content="width=device-width, initial-scale=1.0">');
write('  <title>Noesis: Growth, Mumbai Go-to-Market and Funding Research</title>');
write('  <link rel="preconnect" href="https://cdnjs.cloudflare.com">');
write('  <link rel="preconnect" href="https://cdn.jsdelivr.net">');
write('  <!-- Highlight.js for syntax highlighting -->');
write('  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/styles/atom-one-light.min.css" media="(prefers-color-scheme: light)">');
write('  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/styles/atom-one-dark.min.css" media="(prefers-color-scheme: dark)">');
write('  <script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/highlight.min.js"></script>');
write('  <script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/languages/bash.min.js"></script>');
write('  <script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/languages/sql.min.js"></script>');
write('  <script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/languages/python.min.js"></script>');
write('  <script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/languages/javascript.min.js"></script>');
write('  <script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/languages/typescript.min.js"></script>');
write('  <script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/languages/json.min.js"></script>');
write('  <script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/languages/yaml.min.js"></script>');
write('  <script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/languages/dockerfile.min.js"></script>');
write('  <script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/languages/markdown.min.js"></script>');
write('  <script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/languages/nginx.min.js"></script>');
write('  <script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/languages/csharp.min.js"></script>');
write('  <script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/languages/java.min.js"></script>');
write('  <script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/languages/go.min.js"></script>');
write('  <script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/languages/rust.min.js"></script>');
write('  <!-- Mermaid for diagrams -->');
write('  <script src="https://cdn.jsdelivr.net/npm/mermaid@10.9.1/dist/mermaid.min.js"></script>');
write('  <!-- KaTeX for math -->');
write('  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.css">');
write('  <script src="https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.js"></script>');
write('  <script src="https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/contrib/auto-render.min.js"></script>');

// CSS
write('  <style>');
write('    /* CSS Variables for theming */');
write('    :root {');
write('      --bg-primary: #fafafa;');
write('      --bg-secondary: #ffffff;');
write('      --bg-tertiary: #f5f5f5;');
write('      --text-primary: #1a1a2e;');
write('      --text-secondary: #4a4a6a;');
write('      --text-muted: #8888a0;');
write('      --accent: #2563eb;');
write('      --accent-hover: #1d4ed8;');
write('      --accent-light: #dbeafe;');
write('      --border: #e2e2eb;');
write('      --border-strong: #c9c9db;');
write('      --code-bg: #f8f8fc;');
write('      --code-border: #e8e8f0;');
write('      --sidebar-bg: #ffffff;');
write('      --sidebar-border: #e2e2eb;');
write('      --shadow: 0 1px 3px rgba(0,0,0,0.08);');
write('      --shadow-lg: 0 4px 12px rgba(0,0,0,0.1);');
write('      --font-sans: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;');
write('      --font-mono: "SF Mono", "Fira Code", "Fira Mono", Menlo, Consolas, monospace;');
write('      --max-width: 800px;');
write('      --sidebar-width: 280px;');
write('      --header-height: 60px;');
write('    }');
write('    ');
write('    @media (prefers-color-scheme: dark) {');
write('      :root {');
write('        --bg-primary: #0d1117;');
write('        --bg-secondary: #161b22;');
write('        --bg-tertiary: #1c2128;');
write('        --text-primary: #e6edf3;');
write('        --text-secondary: #8b949e;');
write('        --text-muted: #6e7681;');
write('        --accent: #58a6ff;');
write('        --accent-hover: #79c0ff;');
write('        --accent-light: #1f3a5f;');
write('        --border: #30363d;');
write('        --border-strong: #484f58;');
write('        --code-bg: #161b22;');
write('        --code-border: #30363d;');
write('        --sidebar-bg: #161b22;');
write('        --sidebar-border: #30363d;');
write('        --shadow: 0 1px 3px rgba(0,0,0,0.3);');
write('        --shadow-lg: 0 4px 12px rgba(0,0,0,0.4);');
write('      }');
write('    }');
write('    ');
write('    /* Base styles */');
write('    * { box-sizing: border-box; margin: 0; padding: 0; }');
write('    ');
write('    html { scroll-behavior: smooth; }');
write('    ');
write('    body {');
write('      font-family: var(--font-sans);');
write('      font-size: 16px;');
write('      line-height: 1.7;');
write('      color: var(--text-primary);');
write('      background: var(--bg-primary);');
write('      display: grid;');
write('      grid-template-columns: var(--sidebar-width) 1fr;');
write('      grid-template-rows: var(--header-height) 1fr;');
write('      grid-template-areas:');
write('        "header header"');
write('        "sidebar main";');
write('      min-height: 100vh;');
write('      overflow: hidden;');
write('    }');
write('    ');
write('    /* Header */');
write('    header {');
write('      grid-area: header;');
write('      background: var(--bg-secondary);');
write('      border-bottom: 1px solid var(--border);');
write('      display: flex;');
write('      align-items: center;');
write('      justify-content: space-between;');
write('      padding: 0 24px;');
write('      position: sticky;');
write('      top: 0;');
write('      z-index: 100;');
write('      box-shadow: var(--shadow);');
write('    }');
write('    ');
write('    .header-left { display: flex; align-items: center; gap: 16px; }');
write('    .header-right { display: flex; align-items: center; gap: 12px; }');
write('    ');
write('    .logo {');
write('      font-weight: 700;');
write('      font-size: 1.1rem;');
write('      color: var(--accent);');
write('      text-decoration: none;');
write('    }');
write('    ');
write('    .header-title {');
write('      font-size: 0.9rem;');
write('      color: var(--text-secondary);');
write('      font-weight: 500;');
write('    }');
write('    ');
write('    .btn {');
write('      background: var(--bg-tertiary);');
write('      border: 1px solid var(--border);');
write('      color: var(--text-primary);');
write('      padding: 8px 16px;');
write('      border-radius: 6px;');
write('      font-size: 0.85rem;');
write('      cursor: pointer;');
write('      transition: all 0.15s ease;');
write('      display: flex;');
write('      align-items: center;');
write('      gap: 6px;');
write('      font-family: inherit;');
write('    }');
write('    ');
write('    .btn:hover {');
write('      background: var(--accent-light);');
write('      border-color: var(--accent);');
write('      color: var(--accent);');
write('    }');
write('    ');
write('    .btn-primary {');
write('      background: var(--accent);');
write('      border-color: var(--accent);');
write('      color: white;');
write('    }');
write('    ');
write('    .btn-primary:hover {');
write('      background: var(--accent-hover);');
write('      border-color: var(--accent-hover);');
write('      color: white;');
write('    }');
write('    ');
write('    .theme-toggle {');
write('      width: 36px;');
write('      height: 36px;');
write('      border-radius: 50%;');
write('      display: flex;');
write('      align-items: center;');
write('      justify-content: center;');
write('      padding: 0;');
write('    }');
write('    ');
write('    /* Sidebar */');
write('    aside {');
write('      grid-area: sidebar;');
write('      background: var(--sidebar-bg);');
write('      border-right: 1px solid var(--sidebar-border);');
write('      overflow-y: auto;');
write('      padding: 24px 16px;');
write('      position: sticky;');
write('      top: var(--header-height);');
write('      height: calc(100vh - var(--header-height));');
write('      display: flex;');
write('      flex-direction: column;');
write('    }');
write('    ');
write('    .sidebar-header {');
write('      display: flex;');
write('      justify-content: space-between;');
write('      align-items: center;');
write('      margin-bottom: 16px;');
write('      padding-bottom: 12px;');
write('      border-bottom: 1px solid var(--border);');
write('    }');
write('    ');
write('    .sidebar-title {');
write('      font-size: 0.8rem;');
write('      font-weight: 700;');
write('      text-transform: uppercase;');
write('      letter-spacing: 0.05em;');
write('      color: var(--text-muted);');
write('    }');
write('    ');
write('    .toc-search {');
write('      width: 100%;');
write('      padding: 8px 12px;');
write('      border: 1px solid var(--border);');
write('      border-radius: 6px;');
write('      background: var(--bg-tertiary);');
write('      color: var(--text-primary);');
write('      font-size: 0.85rem;');
write('      margin-bottom: 16px;');
write('      font-family: inherit;');
write('    }');
write('    ');
write('    .toc-search:focus {');
write('      outline: none;');
write('      border-color: var(--accent);');
write('      box-shadow: 0 0 0 3px var(--accent-light);');
write('    }');
write('    ');
write('    .toc-list {');
write('      list-style: none;');
write('      flex: 1;');
write('      overflow-y: auto;');
write('    }');
write('    ');
write('    .toc-item {');
write('      margin: 2px 0;');
write('    }');
write('    ');
write('    .toc-link {');
write('      display: block;');
write('      padding: 6px 10px;');
write('      border-radius: 4px;');
write('      color: var(--text-secondary);');
write('      text-decoration: none;');
write('      font-size: 0.85rem;');
write('      line-height: 1.4;');
write('      transition: all 0.1s ease;');
write('      white-space: nowrap;');
write('      overflow: hidden;');
write('      text-overflow: ellipsis;');
write('    }');
write('    ');
write('    .toc-link:hover {');
write('      background: var(--accent-light);');
write('      color: var(--accent);');
write('    }');
write('    ');
write('    .toc-link.active {');
write('      background: var(--accent-light);');
write('      color: var(--accent);');
write('      font-weight: 600;');
write('    }');
write('    ');
write('    .toc-link.level-2 { padding-left: 8px; }');
write('    .toc-link.level-3 { padding-left: 20px; font-size: 0.8rem; }');
write('    .toc-link.level-4 { padding-left: 32px; font-size: 0.78rem; }');
write('    ');
write('    .toc-section { margin-top: 8px; }');
write('    .toc-section:first-child { margin-top: 0; }');
write('    ');
write('    /* Main content */');
write('    main {');
write('      grid-area: main;');
write('      overflow-y: auto;');
write('      padding: 40px 60px;');
write('      max-width: calc(100% - var(--sidebar-width));');
write('    }');
write('    ');
write('    .content-wrapper {');
write('      max-width: var(--max-width);');
write('      margin: 0 auto;');
write('    }');
write('    ');
write('    /* Typography */');
write('    h1, h2, h3, h4, h5, h6 {');
write('      color: var(--text-primary);');
write('      font-weight: 700;');
write('      line-height: 1.3;');
write('      margin-top: 2.5rem;');
write('      margin-bottom: 1rem;');
write('      scroll-margin-top: calc(var(--header-height) + 24px);');
write('    }');
write('    ');
write('    h1 { font-size: 2.5rem; border-bottom: 2px solid var(--border); padding-bottom: 0.5rem; }');
write('    h2 { font-size: 1.8rem; border-bottom: 1px solid var(--border); padding-bottom: 0.4rem; }');
write('    h3 { font-size: 1.4rem; }');
write('    h4 { font-size: 1.2rem; }');
write('    h5 { font-size: 1.1rem; }');
write('    h6 { font-size: 1rem; }');
write('    ');
write('    p { margin-bottom: 1rem; color: var(--text-secondary); }');
write('    ');
write('    a { color: var(--accent); text-decoration: none; }');
write('    a:hover { text-decoration: underline; }');
write('    ');
write('    strong { color: var(--text-primary); font-weight: 600; }');
write('    em { font-style: italic; }');
write('    ');
write('    code {');
write('      font-family: var(--font-mono);');
write('      font-size: 0.9em;');
write('      background: var(--code-bg);');
write('      border: 1px solid var(--code-border);');
write('      padding: 0.2em 0.4em;');
write('      border-radius: 4px;');
write('      color: var(--accent);');
write('    }');
write('    ');
write('    pre {');
write('      background: var(--code-bg);');
write('      border: 1px solid var(--code-border);');
write('      border-radius: 8px;');
write('      padding: 1.5rem;');
write('      overflow-x: auto;');
write('      margin: 1.5rem 0;');
write('      position: relative;');
write('    }');
write('    ');
write('    pre code {');
write('      background: none;');
write('      border: none;');
write('      padding: 0;');
write('      font-size: 0.85rem;');
write('      line-height: 1.6;');
write('      color: var(--text-primary);');
write('      display: block;');
write('    }');
write('    ');
write('    .copy-btn {');
write('      position: absolute;');
write('      top: 8px;');
write('      right: 8px;');
write('      background: var(--bg-tertiary);');
write('      border: 1px solid var(--border);');
write('      color: var(--text-secondary);');
write('      padding: 4px 10px;');
write('      border-radius: 4px;');
write('      font-size: 0.75rem;');
write('      cursor: pointer;');
write('      opacity: 0;');
write('      transition: opacity 0.15s ease;');
write('    }');
write('    ');
write('    pre:hover .copy-btn { opacity: 1; }');
write('    .copy-btn:hover { background: var(--accent-light); color: var(--accent); border-color: var(--accent); }');
write('    .copy-btn.copied { background: #22c55e; color: white; border-color: #22c55e; opacity: 1; }');
write('    ');
write('    /* Tables */');
write('    table { width: 100%; border-collapse: collapse; margin: 1.5rem 0; font-size: 0.9rem; overflow-x: auto; display: block; }');
write('    th, td { padding: 10px 12px; border: 1px solid var(--border); text-align: left; }');
write('    th { background: var(--bg-tertiary); font-weight: 600; color: var(--text-primary); position: sticky; top: 0; }');
write('    tr:nth-child(even) { background: var(--bg-tertiary); }');
write('    tr:hover { background: var(--accent-light); }');
write('    td code { font-size: 0.85em; }');
write('    ');
write('    /* Blockquotes */');
write('    blockquote {');
write('      border-left: 4px solid var(--accent);');
write('      padding: 1rem 1.5rem;');
write('      margin: 1.5rem 0;');
write('      background: var(--accent-light);');
write('      border-radius: 0 8px 8px 0;');
write('      font-style: italic;');
write('      color: var(--text-secondary);');
write('    }');
write('    ');
write('    blockquote p:last-child { margin-bottom: 0; }');
write('    ');
write('    /* Lists */');
write('    ul, ol { margin: 1rem 0; padding-left: 1.5rem; }');
write('    li { margin: 0.4rem 0; }');
write('    li > p { margin-bottom: 0.3rem; }');
write('    ');
write('    /* Task lists */');
write('    .task-list-item { list-style: none; display: flex; align-items: flex-start; gap: 8px; }');
write('    .task-list-item input[type="checkbox"] { margin-top: 3px; accent-color: var(--accent); width: 16px; height: 16px; flex-shrink: 0; }');
write('    ');
write('    /* Horizontal rule */');
write('    hr { border: none; border-top: 1px solid var(--border); margin: 2.5rem 0; }');
write('    ');
write('    /* Images */');
write('    img { max-width: 100%; height: auto; border-radius: 8px; margin: 1rem 0; }');
write('    ');
write('    /* Footnotes */');
write('    .footnotes { margin-top: 3rem; padding-top: 1.5rem; border-top: 1px solid var(--border); font-size: 0.85rem; }');
write('    .footnote-ref { text-decoration: none; }');
write('    ');
write('    /* Collapsible sections */');
write('    .section {');
write('      border: 1px solid var(--border);');
write('      border-radius: 8px;');
write('      margin: 1.5rem 0;');
write('      overflow: hidden;');
write('      background: var(--bg-secondary);');
write('    }');
write('    ');
write('    .section-header {');
write('      display: flex;');
write('      align-items: center;');
write('      justify-content: space-between;');
write('      padding: 1rem 1.5rem;');
write('      background: var(--bg-tertiary);');
write('      border-bottom: 1px solid var(--border);');
write('      cursor: pointer;');
write('      user-select: none;');
write('    }');
write('    ');
write('    .section-header h2, .section-header h3 { margin: 0; border: none; padding: 0; font-size: 1.2rem; }');
write('    .section-toggle { transition: transform 0.2s ease; color: var(--text-muted); }');
write('    .section.collapsed .section-toggle { transform: rotate(-90deg); }');
write('    .section-content { padding: 1.5rem; }');
write('    .section.collapsed .section-content { display: none; }');
write('    ');
write('    /* Callouts / Admonitions */');
write('    .callout { padding: 1rem 1.5rem; border-radius: 8px; margin: 1.5rem 0; border-left: 4px solid; }');
write('    .callout-note { background: var(--accent-light); border-color: var(--accent); }');
write('    .callout-warning { background: #fef3c7; border-color: #f59e0b; }');
write('    .callout-danger { background: #fee2e2; border-color: #ef4444; }');
write('    .callout-success { background: #dcfce7; border-color: #22c55e; }');
write('    ');
write('    /* Mermaid */');
write('    .mermaid { text-align: center; margin: 1.5rem 0; }');
write('    ');
write('    /* Math */');
write('    .math-block { text-align: center; margin: 1.5rem 0; }');
write('    .math-inline { font-family: var(--font-mono); }');
write('    ');
write('    /* Search highlights */');
write('    mark.search-highlight { background: #fde047; color: #1a1a2e; padding: 0 2px; border-radius: 2px; }');
write('    @media (prefers-color-scheme: dark) {');
write('      mark.search-highlight { background: #fde047; color: #0d1117; }');
write('    }');
write('    ');
write('    /* Expand/Collapse all */');
write('    .toc-controls { margin-top: 16px; padding-top: 16px; border-top: 1px solid var(--border); display: flex; gap: 8px; }');
write('    .toc-controls .btn { flex: 1; justify-content: center; font-size: 0.75rem; padding: 6px; }');
write('    ');
write('    /* Print styles */');
write('    @media print {');
write('      header, aside, .toc-controls, .copy-btn, .section-toggle, .toc-search, .btn { display: none !important; }');
write('      body { display: block; background: white; color: black; }');
write('      main { padding: 0; max-width: none; }');
write('      .content-wrapper { max-width: none; }');
write('      .section { border: 1px solid #ccc; page-break-inside: avoid; }');
write('      .section.collapsed .section-content { display: block !important; }');
write('      .section-header { background: #f5f5f5; }');
write('      a { color: inherit; text-decoration: none; }');
write('      pre, code { background: #f5f5f5 !important; border-color: #ccc !important; color: black !important; }');
write('      table { border: 1px solid #ccc; }');
write('      th, td { border: 1px solid #ccc; }');
write('      th { background: #f5f5f5 !important; }');
write('    }');
write('    ');
write('    /* Responsive */');
write('    @media (max-width: 1024px) {');
write('      body { grid-template-columns: 1fr; grid-template-areas: "header" "main"; }');
write('      aside {');
write('        position: fixed; left: 0; top: var(--header-height);');
write('        width: var(--sidebar-width); height: calc(100vh - var(--header-height));');
write('        transform: translateX(-100%); transition: transform 0.3s ease; z-index: 200;');
write('        box-shadow: var(--shadow-lg);');
write('      }');
write('      aside.open { transform: translateX(0); }');
write('      main { max-width: 100%; padding: 24px; }');
write('      .toc-toggle { display: flex; }');
write('    }');
write('    ');
write('    @media (max-width: 640px) {');
write('      h1 { font-size: 2rem; }');
write('      h2 { font-size: 1.5rem; }');
write('      h3 { font-size: 1.25rem; }');
write('      main { padding: 16px; }');
write('      header { padding: 0 16px; }');
write('      .header-title { display: none; }');
write('    }');
write('    ');
write('    .toc-toggle { display: none; background: none; border: none; color: var(--text-primary); font-size: 1.2rem; cursor: pointer; padding: 8px; }');
write('    ');
write('    /* Backdrop for mobile sidebar */');
write('    .sidebar-backdrop {');
write('      position: fixed; inset: 0; background: rgba(0,0,0,0.3); z-index: 199;');
write('      display: none; opacity: 0; transition: opacity 0.3s ease;');
write('    }');
write('    .sidebar-backdrop.visible { display: block; opacity: 1; }');
write('    ');
write('    /* Key/Value in definition lists */');
write('    dl { margin: 1rem 0; }');
write('    dt { font-weight: 600; color: var(--text-primary); margin-top: 0.5rem; }');
write('    dd { margin-left: 1rem; color: var(--text-secondary); margin-bottom: 0.5rem; }');
write('    ');
write('    /* Details/Summary */');
write('    details { margin: 1rem 0; border: 1px solid var(--border); border-radius: 8px; background: var(--bg-secondary); }');
write('    summary { padding: 1rem 1.5rem; cursor: pointer; font-weight: 600; color: var(--text-primary); }');
write('    details[open] summary { border-bottom: 1px solid var(--border); }');
write('    details > *:not(summary) { padding: 1rem 1.5rem; }');
write('    ');
write('    /* Inline highlights for search */');
write('    .highlighted { background: #fde047; padding: 0 2px; border-radius: 2px; }');
write('  </style>');
write('</head>');
write('<body>');
write('  <div class="sidebar-backdrop" id="sidebarBackdrop"></div>');
write('  ');
write('  <header>');
write('    <div class="header-left">');
write('      <button class="toc-toggle" id="tocToggle" aria-label="Toggle table of contents">☰</button>');
write('      <a href="#" class="logo">Noesis</a>');
write('      <span class="header-title">Growth, Mumbai GTM &amp; Funding Research</span>');
write('    </div>');
write('    <div class="header-right">');
write('      <button class="btn" id="expandAll" title="Expand all sections">Expand All</button>');
write('      <button class="btn" id="collapseAll" title="Collapse all sections">Collapse All</button>');
write('      <button class="btn theme-toggle" id="themeToggle" aria-label="Toggle theme" title="Toggle dark/light mode">');
write('        <svg id="sunIcon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="display:none;">');
write('          <circle cx="12" cy="12" r="5"></circle>');
write('          <line x1="12" y1="1" x2="12" y2="3"></line>');
write('          <line x1="12" y1="21" x2="12" y2="23"></line>');
write('          <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line>');
write('          <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line>');
write('          <line x1="1" y1="12" x2="3" y2="12"></line>');
write('          <line x1="21" y1="12" x2="23" y2="12"></line>');
write('          <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line>');
write('          <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>');
write('        </svg>');
write('        <svg id="moonIcon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">');
write('          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>');
write('        </svg>');
write('      </button>');
write('    </div>');
write('  </header>');
write('  ');
write('  <aside id="sidebar">');
write('    <div class="sidebar-header">');
write('      <span class="sidebar-title">Table of Contents</span>');
write('      <span id="tocCount" style="font-size:0.7rem;color:var(--text-muted);"></span>');
write('    </div>');
write('    <input type="search" class="toc-search" id="tocSearch" placeholder="Search sections..." aria-label="Search table of contents">');
write('    <nav class="toc-list" id="tocList" role="navigation" aria-label="Table of contents"></nav>');
write('    <div class="toc-controls">');
write('      <button class="btn" id="tocExpandAll">Expand All</button>');
write('      <button class="btn" id="tocCollapseAll">Collapse All</button>');
write('    </div>');
write('  </aside>');
write('  ');
write('  <main>');
write('    <div class="content-wrapper" id="content">');
write(html);
write('    </div>');
write('  </main>');
write('  <script>');

// JavaScript - write it line by line to avoid template literal issues
const jsLines = [
  '    // Initialize all functionality',
  '    (function() {',
  '      \'use strict\';',
  '      ',
  '      // ============================================',
  '      // THEME TOGGLE',
  '      // ============================================',
  '      const themeToggle = document.getElementById(\'themeToggle\');',
  '      const sunIcon = document.getElementById(\'sunIcon\');',
  '      const moonIcon = document.getElementById(\'moonIcon\');',
  '      const htmlEl = document.documentElement;',
  '      ',
  '      function updateThemeIcons(isDark) {',
  '        sunIcon.style.display = isDark ? \'block\' : \'none\';',
  '        moonIcon.style.display = isDark ? \'none\' : \'block\';',
  '      }',
  '      ',
  '      // Check system preference',
  '      const prefersDark = window.matchMedia(\'(prefers-color-scheme: dark)\').matches;',
  '      updateThemeIcons(prefersDark);',
  '      ',
  '      // Listen for system changes',
  '      window.matchMedia(\'(prefers-color-scheme: dark)\').addEventListener(\'change\', e => {',
  '        if (!localStorage.getItem(\'theme\')) {',
  '          updateThemeIcons(e.matches);',
  '        }',
  '      });',
  '      ',
  '      themeToggle.addEventListener(\'click\', () => {',
  '        const isDark = htmlEl.style.colorScheme === \'dark\' || ',
  '          (!htmlEl.style.colorScheme && prefersDark);',
  '        const newTheme = isDark ? \'light\' : \'dark\';',
  '        htmlEl.style.colorScheme = newTheme;',
  '        localStorage.setItem(\'theme\', newTheme);',
  '        updateThemeIcons(!isDark);',
  '      });',
  '      ',
  '      // Apply saved theme',
  '      const savedTheme = localStorage.getItem(\'theme\');',
  '      if (savedTheme) {',
  '        htmlEl.style.colorScheme = savedTheme;',
  '        updateThemeIcons(savedTheme === \'dark\');',
  '      }',
  '      ',
  '      // ============================================',
  '      // TABLE OF CONTENTS GENERATION',
  '      // ============================================',
  '      const content = document.getElementById(\'content\');',
  '      const tocList = document.getElementById(\'tocList\');',
  '      const tocSearch = document.getElementById(\'tocSearch\');',
  '      const tocCount = document.getElementById(\'tocCount\');',
  '      ',
  '      // Find all headings',
  '      const headings = content.querySelectorAll(\'h1, h2, h3, h4, h5, h6\');',
  '      let headingCount = 0;',
  '      ',
  '      headings.forEach((heading, index) => {',
  '        const level = parseInt(heading.tagName[1]);',
  '        if (level > 4) return; // Only show up to h4 in TOC',
  '        ',
  '        // Create ID if not exists',
  '        if (!heading.id) {',
  '          heading.id = heading.textContent',
  '            .toLowerCase()',
  '            .replace(/[^a-z0-9]+/g, \'-\')',
  '            .replace(/^-|-$/g, \'\') + \'-\' + index;',
  '        }',
  '        ',
  '        const li = document.createElement(\'li\');',
  '        li.className = \'toc-item\';',
  '        ',
  '        const a = document.createElement(\'a\');',
  '        a.className = \'toc-link level-\' + level;',
  '        a.href = \'#\' + heading.id;',
  '        a.textContent = heading.textContent;',
  '        a.dataset.headingId = heading.id;',
  '        a.addEventListener(\'click\', (e) => {',
  '          e.preventDefault();',
  '          const target = document.getElementById(heading.id);',
  '          if (target) {',
  '            target.scrollIntoView({ behavior: \'smooth\', block: \'start\' });',
  '            history.pushState(null, \'\', \'#\' + heading.id);',
  '            // Close mobile sidebar',
  '            document.getElementById(\'sidebar\').classList.remove(\'open\');',
  '            document.getElementById(\'sidebarBackdrop\').classList.remove(\'visible\');',
  '          }',
  '        });',
  '        ',
  '        li.appendChild(a);',
  '        tocList.appendChild(li);',
  '        headingCount++;',
  '      });',
  '      ',
  '      tocCount.textContent = headingCount + \' sections\';',
  '      ',
  '      // ============================================',
  '      // SCROLL SPY',
  '      // ============================================',
  '      const tocLinks = tocList.querySelectorAll(\'.toc-link\');',
  '      const headingElements = Array.from(headings).filter(h => parseInt(h.tagName[1]) <= 4);',
  '      ',
  '      let activeLink = null;',
  '      ',
  '      function onScroll() {',
  '        const scrollPos = window.scrollY + 120; // Offset for header',
  '        ',
  '        let current = null;',
  '        for (let i = headingElements.length - 1; i >= 0; i--) {',
  '          if (headingElements[i].offsetTop <= scrollPos) {',
  '            current = headingElements[i];',
  '            break;',
  '          }',
  '        }',
  '        ',
  '        if (current !== activeLink) {',
  '          tocLinks.forEach(link => link.classList.remove(\'active\'));',
  '          if (current) {',
  '            const link = tocList.querySelector(\'[data-heading-id="\' + current.id + \'"]\');',
  '            if (link) {',
  '              link.classList.add(\'active\');',
  '              link.scrollIntoView({ behavior: \'smooth\', block: \'nearest\' });',
  '            }',
  '            activeLink = current;',
  '          }',
  '        }',
  '      }',
  '      ',
  '      window.addEventListener(\'scroll\', onScroll, { passive: true });',
  '      onScroll(); // Initial',
  '      ',
  '      // ============================================',
  '      // SEARCH FILTER',
  '      // ============================================',
  '      let searchTimeout;',
  '      tocSearch.addEventListener(\'input\', function() {',
  '        clearTimeout(searchTimeout);',
  '        searchTimeout = setTimeout(() => {',
  '          const query = this.value.toLowerCase().trim();',
  '          tocLinks.forEach(link => {',
  '            const text = link.textContent.toLowerCase();',
  '            const li = link.parentElement;',
  '            if (!query || text.includes(query)) {',
  '              li.style.display = \'\';',
  '              if (query) {',
  '                // Highlight match',
  '                const escapedQuery = query.replace(/[.*+?^${}()|[\\\\]\\\\\\\\]/g, \'\\\\\\\\$&\');',
  '                const regex = new RegExp(\'(\' + escapedQuery + \')\', \'gi\');',
  '                link.innerHTML = link.textContent.replace(regex, \'<mark class="search-highlight">$1</mark>\');',
  '              } else {',
  '                link.innerHTML = link.textContent;',
  '              }',
  '            } else {',
  '              li.style.display = \'none\';',
  '            }',
  '          });',
  '        }, 100);',
  '      });',
  '      ',
  '      // ============================================',
  '      // COLLAPSIBLE SECTIONS',
  '      // ============================================',
  '      // Wrap top-level sections (h2) in collapsible divs',
  '      const h2s = content.querySelectorAll(\'h2\');',
  '      h2s.forEach(h2 => {',
  '        const section = document.createElement(\'div\');',
  '        section.className = \'section\';',
  '        ',
  '        const header = document.createElement(\'div\');',
  '        header.className = \'section-header\';',
  '        ',
  '        const title = document.createElement(\'h2\');',
  '        title.textContent = h2.textContent;',
  '        title.id = h2.id;',
  '        ',
  '        const toggle = document.createElement(\'span\');',
  '        toggle.className = \'section-toggle\';',
  '        toggle.innerHTML = \'▼\';',
  '        ',
  '        header.appendChild(title);',
  '        header.appendChild(toggle);',
  '        ',
  '        const contentDiv = document.createElement(\'div\');',
  '        contentDiv.className = \'section-content\';',
  '        ',
  '        // Move all siblings until next h2 into contentDiv',
  '        let node = h2.nextSibling;',
  '        h2.parentNode.insertBefore(section, h2);',
  '        section.appendChild(header);',
  '        section.appendChild(contentDiv);',
  '        h2.remove();',
  '        ',
  '        while (node) {',
  '          const next = node.nextSibling;',
  '          if (node.nodeType === 1 && node.tagName === \'H2\') break;',
  '          contentDiv.appendChild(node);',
  '          node = next;',
  '        }',
  '        ',
  '        header.addEventListener(\'click\', () => {',
  '          section.classList.toggle(\'collapsed\');',
  '        });',
  '      });',
  '      ',
  '      // Expand/Collapse all buttons',
  '      function toggleAllSections(collapse) {',
  '        document.querySelectorAll(\'.section\').forEach(section => {',
  '          if (collapse) section.classList.add(\'collapsed\');',
  '          else section.classList.remove(\'collapsed\');',
  '        });',
  '      }',
  '      ',
  '      document.getElementById(\'expandAll\').addEventListener(\'click\', () => toggleAllSections(false));',
  '      document.getElementById(\'collapseAll\').addEventListener(\'click\', () => toggleAllSections(true));',
  '      document.getElementById(\'tocExpandAll\').addEventListener(\'click\', () => toggleAllSections(false));',
  '      document.getElementById(\'tocCollapseAll\').addEventListener(\'click\', () => toggleAllSections(true));',
  '      ',
  '      // ============================================',
  '      // MOBILE SIDEBAR TOGGLE',
  '      // ============================================',
  '      const sidebar = document.getElementById(\'sidebar\');',
  '      const backdrop = document.getElementById(\'sidebarBackdrop\');',
  '      const tocToggle = document.getElementById(\'tocToggle\');',
  '      ',
  '      tocToggle.addEventListener(\'click\', () => {',
  '        sidebar.classList.toggle(\'open\');',
  '        backdrop.classList.toggle(\'visible\');',
  '      });',
  '      ',
  '      backdrop.addEventListener(\'click\', () => {',
  '        sidebar.classList.remove(\'open\');',
  '        backdrop.classList.remove(\'visible\');',
  '      });',
  '      ',
  '      // Close on link click (mobile)',
  '      tocLinks.forEach(link => {',
  '        link.addEventListener(\'click\', () => {',
  '          if (window.innerWidth <= 1024) {',
  '            sidebar.classList.remove(\'open\');',
  '            backdrop.classList.remove(\'visible\');',
  '          }',
  '        });',
  '      });',
  '      ',
  '      // ============================================',
  '      // SYNTAX HIGHLIGHTING & COPY BUTTONS',
  '      // ============================================',
  '      // Add copy buttons to code blocks',
  '      document.querySelectorAll(\'pre\').forEach(pre => {',
  '        const btn = document.createElement(\'button\');',
  '        btn.className = \'copy-btn\';',
  '        btn.textContent = \'Copy\';',
  '        btn.addEventListener(\'click\', async () => {',
  '          const code = pre.querySelector(\'code\');',
  '          const text = code ? code.textContent : pre.textContent;',
  '          try {',
  '            await navigator.clipboard.writeText(text);',
  '            btn.textContent = \'Copied!\';',
  '            btn.classList.add(\'copied\');',
  '            setTimeout(() => {',
  '              btn.textContent = \'Copy\';',
  '              btn.classList.remove(\'copied\');',
  '            }, 2000);',
  '          } catch (e) {',
  '            btn.textContent = \'Failed\';',
  '            setTimeout(() => btn.textContent = \'Copy\', 2000);',
  '          }',
  '        });',
  '        pre.appendChild(btn);',
  '      });',
  '      ',
  '      // Highlight.js',
  '      document.querySelectorAll(\'pre code\').forEach(block => {',
  '        hljs.highlightElement(block);',
  '      });',
  '      ',
  '      // ============================================',
  '      // MERMAID INITIALIZATION',
  '      // ============================================',
  '      mermaid.initialize({',
  '        startOnLoad: false,',
  '        theme: \'default\',',
  '        themeVariables: {',
  '          primaryColor: getComputedStyle(htmlEl).getPropertyValue(\'--accent\').trim(),',
  '          primaryTextColor: getComputedStyle(htmlEl).getPropertyValue(\'--text-primary\').trim(),',
  '          primaryBorderColor: getComputedStyle(htmlEl).getPropertyValue(\'--border\').trim(),',
  '          lineColor: getComputedStyle(htmlEl).getPropertyValue(\'--text-secondary\').trim(),',
  '          background: getComputedStyle(htmlEl).getPropertyValue(\'--bg-secondary\').trim(),',
  '        }',
  '      });',
  '      ',
  '      // Render mermaid diagrams',
  '      document.querySelectorAll(\'.mermaid\').forEach(el => {',
  '        try {',
  '          mermaid.render(\'mermaid-\' + Math.random().toString(36).substr(2, 9), el.textContent)',
  '            .then(({ svg }) => {',
  '              el.innerHTML = svg;',
  '            })',
  '            .catch(err => {',
  '              el.innerHTML = \'<pre style="color: red;">Mermaid error: \' + err.message + \'</pre>\';',
  '            });',
  '        } catch (e) {',
  '          el.innerHTML = \'<pre style="color: red;">Mermaid error: \' + e.message + \'</pre>\';',
  '        }',
  '      });',
  '      ',
  '      // Re-render mermaid on theme change',
  '      const observer = new MutationObserver(() => {',
  '        document.querySelectorAll(\'.mermaid svg\').forEach(svg => svg.remove());',
  '        document.querySelectorAll(\'.mermaid\').forEach(el => {',
  '          if (!el.querySelector(\'svg\')) {',
  '            mermaid.render(\'mermaid-\' + Math.random().toString(36).substr(2, 9), el.textContent)',
  '              .then(({ svg }) => { el.innerHTML = svg; });',
  '          }',
  '        });',
  '      });',
  '      observer.observe(htmlEl, { attributes: true, attributeFilter: [\'style\'] });',
  '      ',
  '      // ============================================',
  '      // KATEX RENDERING',
  '      // ============================================',
  '      renderMathInElement(content, {',
  '        delimiters: [',
  '          { left: \'$$\', right: \'$$\', display: true },',
  '          { left: \'$\', right: \'$\', display: false },',
  '          { left: \'\\\\(\', right: \'\\\\)\', display: false },',
  '          { left: \'\\\\[\', right: \'\\\\]\', display: true }',
  '        ],',
  '        throwOnError: false,',
  '        trust: true',
  '      });',
  '      ',
  '      // ============================================',
  '      // CONTENT SEARCH/HIGHLIGHT',
  '      // ============================================',
  '      // Add global search (Ctrl+F enhancement)',
  '      let searchBox = null;',
  '      document.addEventListener(\'keydown\', (e) => {',
  '        if ((e.ctrlKey || e.metaKey) && e.key === \'f\' && !searchBox) {',
  '          e.preventDefault();',
  '          createSearchBox();',
  '        }',
  '        if (e.key === \'Escape\' && searchBox) {',
  '          removeSearchBox();',
  '        }',
  '      });',
  '      ',
  '      function createSearchBox() {',
  '        searchBox = document.createElement(\'div\');',
  '        searchBox.style.cssText = \'position: fixed; top: 80px; right: 20px; z-index: 1000; background: var(--bg-secondary); border: 1px solid var(--border); border-radius: 8px; padding: 12px; box-shadow: var(--shadow-lg); display: flex; flex-direction: column; gap: 8px; min-width: 300px;\';',
  '        searchBox.innerHTML = \'<div style="display:flex;gap:8px;align-items:center;"><input type="search" id="globalSearch" placeholder="Search document..." style="flex:1;padding:8px 12px;border:1px solid var(--border);border-radius:4px;background:var(--bg-tertiary);color:var(--text-primary);font-size:0.9rem;"><span id="searchCount" style="font-size:0.8rem;color:var(--text-muted);"></span><button id="closeSearch" class="btn" style="padding:4px 8px;font-size:0.8rem;">Close</button></div><div style="display:flex;gap:4px;font-size:0.75rem;"><button id="prevMatch" class="btn" style="padding:2px 8px;">↑ Prev</button><button id="nextMatch" class="btn" style="padding:2px 8px;">Next ↓</button></div>\';',
  '        document.body.appendChild(searchBox);',
  '        ',
  '        const input = document.getElementById(\'globalSearch\');',
  '        const countEl = document.getElementById(\'searchCount\');',
  '        const prevBtn = document.getElementById(\'prevMatch\');',
  '        const nextBtn = document.getElementById(\'nextMatch\');',
  '        const closeBtn = document.getElementById(\'closeSearch\');',
  '        ',
  '        let matches = [];',
  '        let currentMatch = -1;',
  '        ',
  '        function doSearch() {',
  '          const query = input.value.toLowerCase().trim();',
  '          if (!query) {',
  '            clearHighlights();',
  '            countEl.textContent = \'\';',
  '            return;',
  '          }',
  '          ',
  '          // Remove old highlights',
  '          clearHighlights();',
  '          ',
  '          // Find all text nodes',
  '          const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT, null, false);',
  '          const textNodes = [];',
  '          let node;',
  '          while (node = walker.nextNode()) {',
  '            if (node.parentElement.closest(\'pre, code, script, style, .toc-link\')) continue;',
  '            if (node.textContent.trim()) textNodes.push(node);',
  '          }',
  '          ',
  '          matches = [];',
  '          textNodes.forEach(textNode => {',
  '            const text = textNode.textContent;',
  '            const escapedQuery = query.replace(/[.*+?^${}()|[\\\\]\\\\\\\\]/g, \'\\\\\\\\$&\');',
  '            const regex = new RegExp(escapedQuery, \'gi\');',
  '            let match;',
  '            while ((match = regex.exec(text)) !== null) {',
  '              matches.push({ node: textNode, index: match.index, length: match[0].length });',
  '            }',
  '          });',
  '          ',
  '          // Apply highlights',
  '          matches.forEach((m, i) => {',
  '            const wrapper = document.createElement(\'mark\');',
  '            wrapper.className = \'search-highlight\' + (i === 0 ? \' highlighted\' : \'\');',
  '            wrapper.dataset.searchIndex = i;',
  '            const range = document.createRange();',
  '            range.setStart(m.node, m.index);',
  '            range.setEnd(m.node, m.index + m.length);',
  '            try {',
  '              range.surroundContents(wrapper);',
  '            } catch (e) {',
  '              // Skip if can\'t surround (e.g., crosses element boundaries)',
  '            }',
  '          });',
  '          ',
  '          countEl.textContent = matches.length + \' matches\';',
  '          currentMatch = matches.length > 0 ? 0 : -1;',
  '          updateHighlight();',
  '        }',
  '        ',
  '        function clearHighlights() {',
  '          document.querySelectorAll(\'mark.search-highlight\').forEach(el => {',
  '            const parent = el.parentNode;',
  '            parent.replaceChild(document.createTextNode(el.textContent), el);',
  '            parent.normalize();',
  '          });',
  '        }',
  '        ',
  '        function updateHighlight() {',
  '          document.querySelectorAll(\'mark.search-highlight\').forEach(el => el.classList.remove(\'highlighted\'));',
  '          if (currentMatch >= 0) {',
  '            const el = document.querySelector(\'mark.search-highlight[data-search-index="\' + currentMatch + \'"]\');',
  '            if (el) {',
  '              el.classList.add(\'highlighted\');',
  '              el.scrollIntoView({ behavior: \'smooth\', block: \'center\' });',
  '            }',
  '          }',
  '        }',
  '        ',
  '        let searchDebounce;',
  '        input.addEventListener(\'input\', () => {',
  '          clearTimeout(searchDebounce);',
  '          searchDebounce = setTimeout(doSearch, 150);',
  '        });',
  '        ',
  '        prevBtn.addEventListener(\'click\', () => {',
  '          if (matches.length === 0) return;',
  '          currentMatch = (currentMatch - 1 + matches.length) % matches.length;',
  '          updateHighlight();',
  '        });',
  '        ',
  '        nextBtn.addEventListener(\'click\', () => {',
  '          if (matches.length === 0) return;',
  '          currentMatch = (currentMatch + 1) % matches.length;',
  '          updateHighlight();',
  '        });',
  '        ',
  '        closeBtn.addEventListener(\'click\', removeSearchBox);',
  '        input.focus();',
  '      }',
  '      ',
  '      function removeSearchBox() {',
  '        if (searchBox) {',
  '          document.querySelectorAll(\'mark.search-highlight\').forEach(el => {',
  '            const parent = el.parentNode;',
  '            parent.replaceChild(document.createTextNode(el.textContent), el);',
  '            parent.normalize();',
  '          });',
  '          searchBox.remove();',
  '          searchBox = null;',
  '        }',
  '      }',
  '      ',
  '      // ============================================',
  '      // SMOOTH SCROLL FOR ANCHOR LINKS',
  '      // ============================================',
  '      document.querySelectorAll(\'a[href^="#"]\').forEach(anchor => {',
  '        anchor.addEventListener(\'click\', function(e) {',
  '          const targetId = this.getAttribute(\'href\').slice(1);',
  '          const target = document.getElementById(targetId);',
  '          if (target) {',
  '            e.preventDefault();',
  '            target.scrollIntoView({ behavior: \'smooth\', block: \'start\' });',
  '            history.pushState(null, \'\', \'#\' + targetId);',
  '          }',
  '        });',
  '      });',
  '      ',
  '      // ============================================',
  '      // RESPONSIVE TABLES',
  '      // ============================================',
  '      document.querySelectorAll(\'table\').forEach(table => {',
  '        if (!table.parentElement.classList.contains(\'table-wrapper\')) {',
  '          const wrapper = document.createElement(\'div\');',
  '          wrapper.className = \'table-wrapper\';',
  '          wrapper.style.overflowX = \'auto\';',
  '          table.parentNode.insertBefore(wrapper, table);',
  '          wrapper.appendChild(table);',
  '        }',
  '      });',
  '      ',
  '      console.log(\'Research document initialized successfully\');',
  '    })();'
];

jsLines.forEach(line => write(line));

write('  </script>');
write('</body>');
write('</html>');

out.end();

console.log('HTML file written successfully');