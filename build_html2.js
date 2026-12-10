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

// Now create the full HTML document - write it in parts to avoid template literal issues
const htmlParts = [];

htmlParts.push('<!DOCTYPE html>');
htmlParts.push('<html lang="en">');
htmlParts.push('<head>');
htmlParts.push('  <meta charset="UTF-8">');
htmlParts.push('  <meta name="viewport" content="width=device-width, initial-scale=1.0">');
htmlParts.push('  <title>Noesis: Growth, Mumbai Go-to-Market and Funding Research</title>');
htmlParts.push('  <link rel="preconnect" href="https://cdnjs.cloudflare.com">');
htmlParts.push('  <link rel="preconnect" href="https://cdn.jsdelivr.net">');
htmlParts.push('  <!-- Highlight.js for syntax highlighting -->');
htmlParts.push('  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/styles/atom-one-light.min.css" media="(prefers-color-scheme: light)">');
htmlParts.push('  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/styles/atom-one-dark.min.css" media="(prefers-color-scheme: dark)">');
htmlParts.push('  <script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/highlight.min.js"></script>');
htmlParts.push('  <script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/languages/bash.min.js"></script>');
htmlParts.push('  <script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/languages/sql.min.js"></script>');
htmlParts.push('  <script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/languages/python.min.js"></script>');
htmlParts.push('  <script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/languages/javascript.min.js"></script>');
htmlParts.push('  <script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/languages/typescript.min.js"></script>');
htmlParts.push('  <script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/languages/json.min.js"></script>');
htmlParts.push('  <script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/languages/yaml.min.js"></script>');
htmlParts.push('  <script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/languages/dockerfile.min.js"></script>');
htmlParts.push('  <script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/languages/markdown.min.js"></script>');
htmlParts.push('  <script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/languages/nginx.min.js"></script>');
htmlParts.push('  <script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/languages/csharp.min.js"></script>');
htmlParts.push('  <script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/languages/java.min.js"></script>');
htmlParts.push('  <script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/languages/go.min.js"></script>');
htmlParts.push('  <script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/languages/rust.min.js"></script>');
htmlParts.push('  <!-- Mermaid for diagrams -->');
htmlParts.push('  <script src="https://cdn.jsdelivr.net/npm/mermaid@10.9.1/dist/mermaid.min.js"></script>');
htmlParts.push('  <!-- KaTeX for math -->');
htmlParts.push('  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.css">');
htmlParts.push('  <script src="https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.js"></script>');
htmlParts.push('  <script src="https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/contrib/auto-render.min.js"></script>');

// CSS - write as a separate string to avoid template literal issues
const css = `
    /* CSS Variables for theming */
    :root {
      --bg-primary: #fafafa;
      --bg-secondary: #ffffff;
      --bg-tertiary: #f5f5f5;
      --text-primary: #1a1a2e;
      --text-secondary: #4a4a6a;
      --text-muted: #8888a0;
      --accent: #2563eb;
      --accent-hover: #1d4ed8;
      --accent-light: #dbeafe;
      --border: #e2e2eb;
      --border-strong: #c9c9db;
      --code-bg: #f8f8fc;
      --code-border: #e8e8f0;
      --sidebar-bg: #ffffff;
      --sidebar-border: #e2e2eb;
      --shadow: 0 1px 3px rgba(0,0,0,0.08);
      --shadow-lg: 0 4px 12px rgba(0,0,0,0.1);
      --font-sans: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      --font-mono: 'SF Mono', 'Fira Code', 'Fira Mono', Menlo, Consolas, monospace;
      --max-width: 800px;
      --sidebar-width: 280px;
      --header-height: 60px;
    }
    
    @media (prefers-color-scheme: dark) {
      :root {
        --bg-primary: #0d1117;
        --bg-secondary: #161b22;
        --bg-tertiary: #1c2128;
        --text-primary: #e6edf3;
        --text-secondary: #8b949e;
        --text-muted: #6e7681;
        --accent: #58a6ff;
        --accent-hover: #79c0ff;
        --accent-light: #1f3a5f;
        --border: #30363d;
        --border-strong: #484f58;
        --code-bg: #161b22;
        --code-border: #30363d;
        --sidebar-bg: #161b22;
        --sidebar-border: #30363d;
        --shadow: 0 1px 3px rgba(0,0,0,0.3);
        --shadow-lg: 0 4px 12px rgba(0,0,0,0.4);
      }
    }
    
    /* Base styles */
    * { box-sizing: border-box; margin: 0; padding: 0; }
    
    html { scroll-behavior: smooth; }
    
    body {
      font-family: var(--font-sans);
      font-size: 16px;
      line-height: 1.7;
      color: var(--text-primary);
      background: var(--bg-primary);
      display: grid;
      grid-template-columns: var(--sidebar-width) 1fr;
      grid-template-rows: var(--header-height) 1fr;
      grid-template-areas:
        "header header"
        "sidebar main";
      min-height: 100vh;
      overflow: hidden;
    }
    
    /* Header */
    header {
      grid-area: header;
      background: var(--bg-secondary);
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 24px;
      position: sticky;
      top: 0;
      z-index: 100;
      box-shadow: var(--shadow);
    }
    
    .header-left { display: flex; align-items: center; gap: 16px; }
    .header-right { display: flex; align-items: center; gap: 12px; }
    
    .logo {
      font-weight: 700;
      font-size: 1.1rem;
      color: var(--accent);
      text-decoration: none;
    }
    
    .header-title {
      font-size: 0.9rem;
      color: var(--text-secondary);
      font-weight: 500;
    }
    
    .btn {
      background: var(--bg-tertiary);
      border: 1px solid var(--border);
      color: var(--text-primary);
      padding: 8px 16px;
      border-radius: 6px;
      font-size: 0.85rem;
      cursor: pointer;
      transition: all 0.15s ease;
      display: flex;
      align-items: center;
      gap: 6px;
      font-family: inherit;
    }
    
    .btn:hover {
      background: var(--accent-light);
      border-color: var(--accent);
      color: var(--accent);
    }
    
    .btn-primary {
      background: var(--accent);
      border-color: var(--accent);
      color: white;
    }
    
    .btn-primary:hover {
      background: var(--accent-hover);
      border-color: var(--accent-hover);
      color: white;
    }
    
    .theme-toggle {
      width: 36px;
      height: 36px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 0;
    }
    
    /* Sidebar */
    aside {
      grid-area: sidebar;
      background: var(--sidebar-bg);
      border-right: 1px solid var(--sidebar-border);
      overflow-y: auto;
      padding: 24px 16px;
      position: sticky;
      top: var(--header-height);
      height: calc(100vh - var(--header-height));
      display: flex;
      flex-direction: column;
    }
    
    .sidebar-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 16px;
      padding-bottom: 12px;
      border-bottom: 1px solid var(--border);
    }
    
    .sidebar-title {
      font-size: 0.8rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--text-muted);
    }
    
    .toc-search {
      width: 100%;
      padding: 8px 12px;
      border: 1px solid var(--border);
      border-radius: 6px;
      background: var(--bg-tertiary);
      color: var(--text-primary);
      font-size: 0.85rem;
      margin-bottom: 16px;
      font-family: inherit;
    }
    
    .toc-search:focus {
      outline: none;
      border-color: var(--accent);
      box-shadow: 0 0 0 3px var(--accent-light);
    }
    
    .toc-list {
      list-style: none;
      flex: 1;
      overflow-y: auto;
    }
    
    .toc-item {
      margin: 2px 0;
    }
    
    .toc-link {
      display: block;
      padding: 6px 10px;
      border-radius: 4px;
      color: var(--text-secondary);
      text-decoration: none;
      font-size: 0.85rem;
      line-height: 1.4;
      transition: all 0.1s ease;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    
    .toc-link:hover {
      background: var(--accent-light);
      color: var(--accent);
    }
    
    .toc-link.active {
      background: var(--accent-light);
      color: var(--accent);
      font-weight: 600;
    }
    
    .toc-link.level-2 { padding-left: 8px; }
    .toc-link.level-3 { padding-left: 20px; font-size: 0.8rem; }
    .toc-link.level-4 { padding-left: 32px; font-size: 0.78rem; }
    
    .toc-section { margin-top: 8px; }
    .toc-section:first-child { margin-top: 0; }
    
    /* Main content */
    main {
      grid-area: main;
      overflow-y: auto;
      padding: 40px 60px;
      max-width: calc(100% - var(--sidebar-width));
    }
    
    .content-wrapper {
      max-width: var(--max-width);
      margin: 0 auto;
    }
    
    /* Typography */
    h1, h2, h3, h4, h5, h6 {
      color: var(--text-primary);
      font-weight: 700;
      line-height: 1.3;
      margin-top: 2.5rem;
      margin-bottom: 1rem;
      scroll-margin-top: calc(var(--header-height) + 24px);
    }
    
    h1 { font-size: 2.5rem; border-bottom: 2px solid var(--border); padding-bottom: 0.5rem; }
    h2 { font-size: 1.8rem; border-bottom: 1px solid var(--border); padding-bottom: 0.4rem; }
    h3 { font-size: 1.4rem; }
    h4 { font-size: 1.2rem; }
    h5 { font-size: 1.1rem; }
    h6 { font-size: 1rem; }
    
    p { margin-bottom: 1rem; color: var(--text-secondary); }
    
    a { color: var(--accent); text-decoration: none; }
    a:hover { text-decoration: underline; }
    
    strong { color: var(--text-primary); font-weight: 600; }
    em { font-style: italic; }
    
    code {
      font-family: var(--font-mono);
      font-size: 0.9em;
      background: var(--code-bg);
      border: 1px solid var(--code-border);
      padding: 0.2em 0.4em;
      border-radius: 4px;
      color: var(--accent);
    }
    
    pre {
      background: var(--code-bg);
      border: 1px solid var(--code-border);
      border-radius: 8px;
      padding: 1.5rem;
      overflow-x: auto;
      margin: 1.5rem 0;
      position: relative;
    }
    
    pre code {
      background: none;
      border: none;
      padding: 0;
      font-size: 0.85rem;
      line-height: 1.6;
      color: var(--text-primary);
      display: block;
    }
    
    .copy-btn {
      position: absolute;
      top: 8px;
      right: 8px;
      background: var(--bg-tertiary);
      border: 1px solid var(--border);
      color: var(--text-secondary);
      padding: 4px 10px;
      border-radius: 4px;
      font-size: 0.75rem;
      cursor: pointer;
      opacity: 0;
      transition: opacity 0.15s ease;
    }
    
    pre:hover .copy-btn { opacity: 1; }
    .copy-btn:hover { background: var(--accent-light); color: var(--accent); border-color: var(--accent); }
    .copy-btn.copied { background: #22c55e; color: white; border-color: #22c55e; opacity: 1; }
    
    /* Tables */
    table { width: 100%; border-collapse: collapse; margin: 1.5rem 0; font-size: 0.9rem; overflow-x: auto; display: block; }
    th, td { padding: 10px 12px; border: 1px solid var(--border); text-align: left; }
    th { background: var(--bg-tertiary); font-weight: 600; color: var(--text-primary); position: sticky; top: 0; }
    tr:nth-child(even) { background: var(--bg-tertiary); }
    tr:hover { background: var(--accent-light); }
    td code { font-size: 0.85em; }
    
    /* Blockquotes */
    blockquote {
      border-left: 4px solid var(--accent);
      padding: 1rem 1.5rem;
      margin: 1.5rem 0;
      background: var(--accent-light);
      border-radius: 0 8px 8px 0;
      font-style: italic;
      color: var(--text-secondary);
    }
    
    blockquote p:last-child { margin-bottom: 0; }
    
    /* Lists */
    ul, ol { margin: 1rem 0; padding-left: 1.5rem; }
    li { margin: 0.4rem 0; }
    li > p { margin-bottom: 0.3rem; }
    
    /* Task lists */
    .task-list-item { list-style: none; display: flex; align-items: flex-start; gap: 8px; }
    .task-list-item input[type="checkbox"] { margin-top: 3px; accent-color: var(--accent); width: 16px; height: 16px; flex-shrink: 0; }
    
    /* Horizontal rule */
    hr { border: none; border-top: 1px solid var(--border); margin: 2.5rem 0; }
    
    /* Images */
    img { max-width: 100%; height: auto; border-radius: 8px; margin: 1rem 0; }
    
    /* Footnotes */
    .footnotes { margin-top: 3rem; padding-top: 1.5rem; border-top: 1px solid var(--border); font-size: 0.85rem; }
    .footnote-ref { text-decoration: none; }
    
    /* Collapsible sections */
    .section {
      border: 1px solid var(--border);
      border-radius: 8px;
      margin: 1.5rem 0;
      overflow: hidden;
      background: var(--bg-secondary);
    }
    
    .section-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 1rem 1.5rem;
      background: var(--bg-tertiary);
      border-bottom: 1px solid var(--border);
      cursor: pointer;
      user-select: none;
    }
    
    .section-header h2, .section-header h3 { margin: 0; border: none; padding: 0; font-size: 1.2rem; }
    .section-toggle { transition: transform 0.2s ease; color: var(--text-muted); }
    .section.collapsed .section-toggle { transform: rotate(-90deg); }
    .section-content { padding: 1.5rem; }
    .section.collapsed .section-content { display: none; }
    
    /* Callouts / Admonitions */
    .callout { padding: 1rem 1.5rem; border-radius: 8px; margin: 1.5rem 0; border-left: 4px solid; }
    .callout-note { background: var(--accent-light); border-color: var(--accent); }
    .callout-warning { background: #fef3c7; border-color: #f59e0b; }
    .callout-danger { background: #fee2e2; border-color: #ef4444; }
    .callout-success { background: #dcfce7; border-color: #22c55e; }
    
    /* Mermaid */
    .mermaid { text-align: center; margin: 1.5rem 0; }
    
    /* Math */
    .math-block { text-align: center; margin: 1.5rem 0; }
    .math-inline { font-family: var(--font-mono); }
    
    /* Search highlights */
    mark.search-highlight { background: #fde047; color: #1a1a2e; padding: 0 2px; border-radius: 2px; }
    @media (prefers-color-scheme: dark) {
      mark.search-highlight { background: #fde047; color: #0d1117; }
    }
    
    /* Expand/Collapse all */
    .toc-controls { margin-top: 16px; padding-top: 16px; border-top: 1px solid var(--border); display: flex; gap: 8px; }
    .toc-controls .btn { flex: 1; justify-content: center; font-size: 0.75rem; padding: 6px; }
    
    /* Print styles */
    @media print {
      header, aside, .toc-controls, .copy-btn, .section-toggle, .toc-search, .btn { display: none !important; }
      body { display: block; background: white; color: black; }
      main { padding: 0; max-width: none; }
      .content-wrapper { max-width: none; }
      .section { border: 1px solid #ccc; page-break-inside: avoid; }
      .section.collapsed .section-content { display: block !important; }
      .section-header { background: #f5f5f5; }
      a { color: inherit; text-decoration: none; }
      pre, code { background: #f5f5f5 !important; border-color: #ccc !important; color: black !important; }
      table { border: 1px solid #ccc; }
      th, td { border: 1px solid #ccc; }
      th { background: #f5f5f5 !important; }
    }
    
    /* Responsive */
    @media (max-width: 1024px) {
      body { grid-template-columns: 1fr; grid-template-areas: "header" "main"; }
      aside {
        position: fixed; left: 0; top: var(--header-height);
        width: var(--sidebar-width); height: calc(100vh - var(--header-height));
        transform: translateX(-100%); transition: transform 0.3s ease; z-index: 200;
        box-shadow: var(--shadow-lg);
      }
      aside.open { transform: translateX(0); }
      main { max-width: 100%; padding: 24px; }
      .toc-toggle { display: flex; }
    }
    
    @media (max-width: 640px) {
      h1 { font-size: 2rem; }
      h2 { font-size: 1.5rem; }
      h3 { font-size: 1.25rem; }
      main { padding: 16px; }
      header { padding: 0 16px; }
      .header-title { display: none; }
    }
    
    .toc-toggle { display: none; background: none; border: none; color: var(--text-primary); font-size: 1.2rem; cursor: pointer; padding: 8px; }
    
    /* Backdrop for mobile sidebar */
    .sidebar-backdrop {
      position: fixed; inset: 0; background: rgba(0,0,0,0.3); z-index: 199;
      display: none; opacity: 0; transition: opacity 0.3s ease;
    }
    .sidebar-backdrop.visible { display: block; opacity: 1; }
    
    /* Key/Value in definition lists */
    dl { margin: 1rem 0; }
    dt { font-weight: 600; color: var(--text-primary); margin-top: 0.5rem; }
    dd { margin-left: 1rem; color: var(--text-secondary); margin-bottom: 0.5rem; }
    
    /* Details/Summary */
    details { margin: 1rem 0; border: 1px solid var(--border); border-radius: 8px; background: var(--bg-secondary); }
    summary { padding: 1rem 1.5rem; cursor: pointer; font-weight: 600; color: var(--text-primary); }
    details[open] summary { border-bottom: 1px solid var(--border); }
    details > *:not(summary) { padding: 1rem 1.5rem; }
    
    /* Inline highlights for search */
    .highlighted { background: #fde047; padding: 0 2px; border-radius: 2px; }
`;

htmlParts.push('  <style>');
htmlParts.push(css);
htmlParts.push('  </style>');
htmlParts.push('</head>');
htmlParts.push('<body>');
htmlParts.push('  <div class="sidebar-backdrop" id="sidebarBackdrop"></div>');
htmlParts.push('  ');
htmlParts.push('  <header>');
htmlParts.push('    <div class="header-left">');
htmlParts.push('      <button class="toc-toggle" id="tocToggle" aria-label="Toggle table of contents">☰</button>');
htmlParts.push('      <a href="#" class="logo">Noesis</a>');
htmlParts.push('      <span class="header-title">Growth, Mumbai GTM &amp; Funding Research</span>');
htmlParts.push('    </div>');
htmlParts.push('    <div class="header-right">');
htmlParts.push('      <button class="btn" id="expandAll" title="Expand all sections">Expand All</button>');
htmlParts.push('      <button class="btn" id="collapseAll" title="Collapse all sections">Collapse All</button>');
htmlParts.push('      <button class="btn theme-toggle" id="themeToggle" aria-label="Toggle theme" title="Toggle dark/light mode">');
htmlParts.push('        <svg id="sunIcon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="display:none;">');
htmlParts.push('          <circle cx="12" cy="12" r="5"></circle>');
htmlParts.push('          <line x1="12" y1="1" x2="12" y2="3"></line>');
htmlParts.push('          <line x1="12" y1="21" x2="12" y2="23"></line>');
htmlParts.push('          <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line>');
htmlParts.push('          <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line>');
htmlParts.push('          <line x1="1" y1="12" x2="3" y2="12"></line>');
htmlParts.push('          <line x1="21" y1="12" x2="23" y2="12"></line>');
htmlParts.push('          <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line>');
htmlParts.push('          <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>');
htmlParts.push('        </svg>');
htmlParts.push('        <svg id="moonIcon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">');
htmlParts.push('          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>');
htmlParts.push('        </svg>');
htmlParts.push('      </button>');
htmlParts.push('    </div>');
htmlParts.push('  </header>');
htmlParts.push('  ');
htmlParts.push('  <aside id="sidebar">');
htmlParts.push('    <div class="sidebar-header">');
htmlParts.push('      <span class="sidebar-title">Table of Contents</span>');
htmlParts.push('      <span id="tocCount" style="font-size:0.7rem;color:var(--text-muted);"></span>');
htmlParts.push('    </div>');
htmlParts.push('    <input type="search" class="toc-search" id="tocSearch" placeholder="Search sections..." aria-label="Search table of contents">');
htmlParts.push('    <nav class="toc-list" id="tocList" role="navigation" aria-label="Table of contents"></nav>');
htmlParts.push('    <div class="toc-controls">');
htmlParts.push('      <button class="btn" id="tocExpandAll">Expand All</button>');
htmlParts.push('      <button class="btn" id="tocCollapseAll">Collapse All</button>');
htmlParts.push('    </div>');
htmlParts.push('  </aside>');
htmlParts.push('  ');
htmlParts.push('  <main>');
htmlParts.push('    <div class="content-wrapper" id="content">');
htmlParts.push(html);
htmlParts.push('    </div>');
htmlParts.push('  </main>');

// JavaScript - write it separately to avoid template literal issues
const js = `
    // Initialize all functionality
    (function() {
      'use strict';
      
      // ============================================
      // THEME TOGGLE
      // ============================================
      const themeToggle = document.getElementById('themeToggle');
      const sunIcon = document.getElementById('sunIcon');
      const moonIcon = document.getElementById('moonIcon');
      const htmlEl = document.documentElement;
      
      function updateThemeIcons(isDark) {
        sunIcon.style.display = isDark ? 'block' : 'none';
        moonIcon.style.display = isDark ? 'none' : 'block';
      }
      
      // Check system preference
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      updateThemeIcons(prefersDark);
      
      // Listen for system changes
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', e => {
        if (!localStorage.getItem('theme')) {
          updateThemeIcons(e.matches);
        }
      });
      
      themeToggle.addEventListener('click', () => {
        const isDark = htmlEl.style.colorScheme === 'dark' || 
          (!htmlEl.style.colorScheme && prefersDark);
        const newTheme = isDark ? 'light' : 'dark';
        htmlEl.style.colorScheme = newTheme;
        localStorage.setItem('theme', newTheme);
        updateThemeIcons(!isDark);
      });
      
      // Apply saved theme
      const savedTheme = localStorage.getItem('theme');
      if (savedTheme) {
        htmlEl.style.colorScheme = savedTheme;
        updateThemeIcons(savedTheme === 'dark');
      }
      
      // ============================================
      // TABLE OF CONTENTS GENERATION
      // ============================================
      const content = document.getElementById('content');
      const tocList = document.getElementById('tocList');
      const tocSearch = document.getElementById('tocSearch');
      const tocCount = document.getElementById('tocCount');
      
      // Find all headings
      const headings = content.querySelectorAll('h1, h2, h3, h4, h5, h6');
      let headingCount = 0;
      
      headings.forEach((heading, index) => {
        const level = parseInt(heading.tagName[1]);
        if (level > 4) return; // Only show up to h4 in TOC
        
        // Create ID if not exists
        if (!heading.id) {
          heading.id = heading.textContent
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '') + '-' + index;
        }
        
        const li = document.createElement('li');
        li.className = 'toc-item';
        
        const a = document.createElement('a');
        a.className = 'toc-link level-' + level;
        a.href = '#' + heading.id;
        a.textContent = heading.textContent;
        a.dataset.headingId = heading.id;
        a.addEventListener('click', (e) => {
          e.preventDefault();
          const target = document.getElementById(heading.id);
          if (target) {
            target.scrollIntoView({ behavior: 'smooth', block: 'start' });
            history.pushState(null, '', '#' + heading.id);
            // Close mobile sidebar
            document.getElementById('sidebar').classList.remove('open');
            document.getElementById('sidebarBackdrop').classList.remove('visible');
          }
        });
        
        li.appendChild(a);
        tocList.appendChild(li);
        headingCount++;
      });
      
      tocCount.textContent = headingCount + ' sections';
      
      // ============================================
      // SCROLL SPY
      // ============================================
      const tocLinks = tocList.querySelectorAll('.toc-link');
      const headingElements = Array.from(headings).filter(h => parseInt(h.tagName[1]) <= 4);
      
      let activeLink = null;
      
      function onScroll() {
        const scrollPos = window.scrollY + 120; // Offset for header
        
        let current = null;
        for (let i = headingElements.length - 1; i >= 0; i--) {
          if (headingElements[i].offsetTop <= scrollPos) {
            current = headingElements[i];
            break;
          }
        }
        
        if (current !== activeLink) {
          tocLinks.forEach(link => link.classList.remove('active'));
          if (current) {
            const link = tocList.querySelector('[data-heading-id="' + current.id + '"]');
            if (link) {
              link.classList.add('active');
              link.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
            activeLink = current;
          }
        }
      }
      
      window.addEventListener('scroll', onScroll, { passive: true });
      onScroll(); // Initial
      
      // ============================================
      // SEARCH FILTER
      // ============================================
      let searchTimeout;
      tocSearch.addEventListener('input', function() {
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(() => {
          const query = this.value.toLowerCase().trim();
          tocLinks.forEach(link => {
            const text = link.textContent.toLowerCase();
            const li = link.parentElement;
            if (!query || text.includes(query)) {
              li.style.display = '';
              if (query) {
                // Highlight match
                const escapedQuery = query.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&');
                const regex = new RegExp('(' + escapedQuery + ')', 'gi');
                link.innerHTML = link.textContent.replace(regex, '<mark class="search-highlight">$1</mark>');
              } else {
                link.innerHTML = link.textContent;
              }
            } else {
              li.style.display = 'none';
            }
          });
        }, 100);
      });
      
      // ============================================
      // COLLAPSIBLE SECTIONS
      // ============================================
      // Wrap top-level sections (h2) in collapsible divs
      const h2s = content.querySelectorAll('h2');
      h2s.forEach(h2 => {
        const section = document.createElement('div');
        section.className = 'section';
        
        const header = document.createElement('div');
        header.className = 'section-header';
        
        const title = document.createElement('h2');
        title.textContent = h2.textContent;
        title.id = h2.id;
        
        const toggle = document.createElement('span');
        toggle.className = 'section-toggle';
        toggle.innerHTML = '▼';
        
        header.appendChild(title);
        header.appendChild(toggle);
        
        const contentDiv = document.createElement('div');
        contentDiv.className = 'section-content';
        
        // Move all siblings until next h2 into contentDiv
        let node = h2.nextSibling;
        h2.parentNode.insertBefore(section, h2);
        section.appendChild(header);
        section.appendChild(contentDiv);
        h2.remove();
        
        while (node) {
          const next = node.nextSibling;
          if (node.nodeType === 1 && node.tagName === 'H2') break;
          contentDiv.appendChild(node);
          node = next;
        }
        
        header.addEventListener('click', () => {
          section.classList.toggle('collapsed');
        });
      });
      
      // Expand/Collapse all buttons
      function toggleAllSections(collapse) {
        document.querySelectorAll('.section').forEach(section => {
          if (collapse) section.classList.add('collapsed');
          else section.classList.remove('collapsed');
        });
      }
      
      document.getElementById('expandAll').addEventListener('click', () => toggleAllSections(false));
      document.getElementById('collapseAll').addEventListener('click', () => toggleAllSections(true));
      document.getElementById('tocExpandAll').addEventListener('click', () => toggleAllSections(false));
      document.getElementById('tocCollapseAll').addEventListener('click', () => toggleAllSections(true));
      
      // ============================================
      // MOBILE SIDEBAR TOGGLE
      // ============================================
      const sidebar = document.getElementById('sidebar');
      const backdrop = document.getElementById('sidebarBackdrop');
      const tocToggle = document.getElementById('tocToggle');
      
      tocToggle.addEventListener('click', () => {
        sidebar.classList.toggle('open');
        backdrop.classList.toggle('visible');
      });
      
      backdrop.addEventListener('click', () => {
        sidebar.classList.remove('open');
        backdrop.classList.remove('visible');
      });
      
      // Close on link click (mobile)
      tocLinks.forEach(link => {
        link.addEventListener('click', () => {
          if (window.innerWidth <= 1024) {
            sidebar.classList.remove('open');
            backdrop.classList.remove('visible');
          }
        });
      });
      
      // ============================================
      // SYNTAX HIGHLIGHTING & COPY BUTTONS
      // ============================================
      // Add copy buttons to code blocks
      document.querySelectorAll('pre').forEach(pre => {
        const btn = document.createElement('button');
        btn.className = 'copy-btn';
        btn.textContent = 'Copy';
        btn.addEventListener('click', async () => {
          const code = pre.querySelector('code');
          const text = code ? code.textContent : pre.textContent;
          try {
            await navigator.clipboard.writeText(text);
            btn.textContent = 'Copied!';
            btn.classList.add('copied');
            setTimeout(() => {
              btn.textContent = 'Copy';
              btn.classList.remove('copied');
            }, 2000);
          } catch (e) {
            btn.textContent = 'Failed';
            setTimeout(() => btn.textContent = 'Copy', 2000);
          }
        });
        pre.appendChild(btn);
      });
      
      // Highlight.js
      document.querySelectorAll('pre code').forEach(block => {
        hljs.highlightElement(block);
      });
      
      // ============================================
      // MERMAID INITIALIZATION
      // ============================================
      mermaid.initialize({
        startOnLoad: false,
        theme: 'default',
        themeVariables: {
          primaryColor: getComputedStyle(htmlEl).getPropertyValue('--accent').trim(),
          primaryTextColor: getComputedStyle(htmlEl).getPropertyValue('--text-primary').trim(),
          primaryBorderColor: getComputedStyle(htmlEl).getPropertyValue('--border').trim(),
          lineColor: getComputedStyle(htmlEl).getPropertyValue('--text-secondary').trim(),
          background: getComputedStyle(htmlEl).getPropertyValue('--bg-secondary').trim(),
        }
      });
      
      // Render mermaid diagrams
      document.querySelectorAll('.mermaid').forEach(el => {
        try {
          mermaid.render('mermaid-' + Math.random().toString(36).substr(2, 9), el.textContent)
            .then(({ svg }) => {
              el.innerHTML = svg;
            })
            .catch(err => {
              el.innerHTML = '<pre style="color: red;">Mermaid error: ' + err.message + '</pre>';
            });
        } catch (e) {
          el.innerHTML = '<pre style="color: red;">Mermaid error: ' + e.message + '</pre>';
        }
      });
      
      // Re-render mermaid on theme change
      const observer = new MutationObserver(() => {
        document.querySelectorAll('.mermaid svg').forEach(svg => svg.remove());
        document.querySelectorAll('.mermaid').forEach(el => {
          if (!el.querySelector('svg')) {
            mermaid.render('mermaid-' + Math.random().toString(36).substr(2, 9), el.textContent)
              .then(({ svg }) => { el.innerHTML = svg; });
          }
        });
      });
      observer.observe(htmlEl, { attributes: true, attributeFilter: ['style'] });
      
      // ============================================
      // KATEX RENDERING
      // ============================================
      renderMathInElement(content, {
        delimiters: [
          { left: '$$', right: '$$', display: true },
          { left: '$', right: '$', display: false },
          { left: '\\\\(', right: '\\\\)', display: false },
          { left: '\\\\[', right: '\\\\]', display: true }
        ],
        throwOnError: false,
        trust: true
      });
      
      // ============================================
      // CONTENT SEARCH/HIGHLIGHT
      // ============================================
      // Add global search (Ctrl+F enhancement)
      let searchBox = null;
      document.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'f' && !searchBox) {
          e.preventDefault();
          createSearchBox();
        }
        if (e.key === 'Escape' && searchBox) {
          removeSearchBox();
        }
      });
      
      function createSearchBox() {
        searchBox = document.createElement('div');
        searchBox.style.cssText = 'position: fixed; top: 80px; right: 20px; z-index: 1000; background: var(--bg-secondary); border: 1px solid var(--border); border-radius: 8px; padding: 12px; box-shadow: var(--shadow-lg); display: flex; flex-direction: column; gap: 8px; min-width: 300px;';
        searchBox.innerHTML = '<div style="display:flex;gap:8px;align-items:center;"><input type="search" id="globalSearch" placeholder="Search document..." style="flex:1;padding:8px 12px;border:1px solid var(--border);border-radius:4px;background:var(--bg-tertiary);color:var(--text-primary);font-size:0.9rem;"><span id="searchCount" style="font-size:0.8rem;color:var(--text-muted);"></span><button id="closeSearch" class="btn" style="padding:4px 8px;font-size:0.8rem;">Close</button></div><div style="display:flex;gap:4px;font-size:0.75rem;"><button id="prevMatch" class="btn" style="padding:2px 8px;">↑ Prev</button><button id="nextMatch" class="btn" style="padding:2px 8px;">Next ↓</button></div>';
        document.body.appendChild(searchBox);
        
        const input = document.getElementById('globalSearch');
        const countEl = document.getElementById('searchCount');
        const prevBtn = document.getElementById('prevMatch');
        const nextBtn = document.getElementById('nextMatch');
        const closeBtn = document.getElementById('closeSearch');
        
        let matches = [];
        let currentMatch = -1;
        
        function doSearch() {
          const query = input.value.toLowerCase().trim();
          if (!query) {
            clearHighlights();
            countEl.textContent = '';
            return;
          }
          
          // Remove old highlights
          clearHighlights();
          
          // Find all text nodes
          const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT, null, false);
          const textNodes = [];
          let node;
          while (node = walker.nextNode()) {
            if (node.parentElement.closest('pre, code, script, style, .toc-link')) continue;
            if (node.textContent.trim()) textNodes.push(node);
          }
          
          matches = [];
          textNodes.forEach(textNode => {
            const text = textNode.textContent;
            const escapedQuery = query.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&');
            const regex = new RegExp(escapedQuery, 'gi');
            let match;
            while ((match = regex.exec(text)) !== null) {
              matches.push({ node: textNode, index: match.index, length: match[0].length });
            }
          });
          
          // Apply highlights
          matches.forEach((m, i) => {
            const wrapper = document.createElement('mark');
            wrapper.className = 'search-highlight' + (i === 0 ? ' highlighted' : '');
            wrapper.dataset.searchIndex = i;
            const range = document.createRange();
            range.setStart(m.node, m.index);
            range.setEnd(m.node, m.index + m.length);
            try {
              range.surroundContents(wrapper);
            } catch (e) {
              // Skip if can't surround (e.g., crosses element boundaries)
            }
          });
          
          countEl.textContent = matches.length + ' matches';
          currentMatch = matches.length > 0 ? 0 : -1;
          updateHighlight();
        }
        
        function clearHighlights() {
          document.querySelectorAll('mark.search-highlight').forEach(el => {
            const parent = el.parentNode;
            parent.replaceChild(document.createTextNode(el.textContent), el);
            parent.normalize();
          });
        }
        
        function updateHighlight() {
          document.querySelectorAll('mark.search-highlight').forEach(el => el.classList.remove('highlighted'));
          if (currentMatch >= 0) {
            const el = document.querySelector('mark.search-highlight[data-search-index="' + currentMatch + '"]');
            if (el) {
              el.classList.add('highlighted');
              el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
          }
        }
        
        let searchDebounce;
        input.addEventListener('input', () => {
          clearTimeout(searchDebounce);
          searchDebounce = setTimeout(doSearch, 150);
        });
        
        prevBtn.addEventListener('click', () => {
          if (matches.length === 0) return;
          currentMatch = (currentMatch - 1 + matches.length) % matches.length;
          updateHighlight();
        });
        
        nextBtn.addEventListener('click', () => {
          if (matches.length === 0) return;
          currentMatch = (currentMatch + 1) % matches.length;
          updateHighlight();
        });
        
        closeBtn.addEventListener('click', removeSearchBox);
        input.focus();
      }
      
      function removeSearchBox() {
        if (searchBox) {
          document.querySelectorAll('mark.search-highlight').forEach(el => {
            const parent = el.parentNode;
            parent.replaceChild(document.createTextNode(el.textContent), el);
            parent.normalize();
          });
          searchBox.remove();
          searchBox = null;
        }
      }
      
      // ============================================
      // SMOOTH SCROLL FOR ANCHOR LINKS
      // ============================================
      document.querySelectorAll('a[href^="#"]').forEach(anchor => {
        anchor.addEventListener('click', function(e) {
          const targetId = this.getAttribute('href').slice(1);
          const target = document.getElementById(targetId);
          if (target) {
            e.preventDefault();
            target.scrollIntoView({ behavior: 'smooth', block: 'start' });
            history.pushState(null, '', '#' + targetId);
          }
        });
      });
      
      // ============================================
      // RESPONSIVE TABLES
      // ============================================
      document.querySelectorAll('table').forEach(table => {
        if (!table.parentElement.classList.contains('table-wrapper')) {
          const wrapper = document.createElement('div');
          wrapper.className = 'table-wrapper';
          wrapper.style.overflowX = 'auto';
          table.parentNode.insertBefore(wrapper, table);
          wrapper.appendChild(table);
        }
      });
      
      console.log('Research document initialized successfully');
    })();
`;

htmlParts.push('  <script>');
htmlParts.push(js);
htmlParts.push('  </script>');
htmlParts.push('</body>');
htmlParts.push('</html>');

const fullHtml = htmlParts.join('\n');

fs.writeFileSync(path.join('D:\\Rushil\\noesis', 'research.html'), fullHtml);
console.log('HTML file written successfully');