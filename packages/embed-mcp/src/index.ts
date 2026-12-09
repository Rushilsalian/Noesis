import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createServer } from './server';

// stdout carries the MCP protocol; diagnostics go to stderr and never include the key or tokens.
const server = createServer({ env: process.env, fetch: globalThis.fetch });
await server.connect(new StdioServerTransport());
console.error('noesis-embed MCP server ready (stdio)');
