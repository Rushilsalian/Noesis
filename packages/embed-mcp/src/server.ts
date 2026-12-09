import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { CallToolRequestSchema, ListToolsRequestSchema, type CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { EMBED_ERRORS, MAX_EMBED_TOKEN_TTL_S } from '@noesis/shared';
import { GO_LIVE_CHECKLIST, explainError } from './guidance';
import { MCP_DEFAULT_TTL_S, ToolError, mintEmbedToken, type MintDeps } from './mint';
import { FRAMEWORKS, embedSnippet, type SnippetInput } from './snippets';

export const VERSION = '0.1.0';

interface ToolDef {
  name: string;
  description: string;
  inputSchema: { type: 'object'; properties: Record<string, unknown>; required?: string[] };
  run: (args: Record<string, unknown>, deps: MintDeps) => unknown;
}

const uuid = { type: 'string', format: 'uuid' };

export const TOOLS: readonly ToolDef[] = [
  {
    name: 'embed_mint_token',
    description:
      'Mint a short-lived Embed by Noesis token for testing a dashboard as one tenant. Uses NOESIS_API_KEY from the server env. ' +
      `Default lifetime ${MCP_DEFAULT_TTL_S}s, max ${MAX_EMBED_TOKEN_TTL_S}s. In production, mint on the host app's server.`,
    inputSchema: {
      type: 'object',
      properties: {
        dashboardId: uuid,
        tenantValue: { type: ['string', 'integer'], description: 'Tenant id, matching the dataset tenant column' },
        userId: { type: 'string', maxLength: 128 },
        allowedFilters: { type: 'array', items: { type: 'string' }, maxItems: 8 },
        fixedFilters: { type: 'object', description: 'Filter id → value, fixed in the token (≤8)' },
        expiresIn: { type: 'integer', minimum: 60, maximum: MAX_EMBED_TOKEN_TTL_S },
      },
      required: ['dashboardId', 'tenantValue'],
    },
    run: (args, deps) => mintEmbedToken(args, deps),
  },
  {
    name: 'embed_snippet',
    description: 'Generate integration code for embedding a dashboard: server token route + client component.',
    inputSchema: {
      type: 'object',
      properties: {
        framework: { type: 'string', enum: [...FRAMEWORKS] },
        dashboardId: uuid,
        tenantExpr: { type: 'string', description: "Server-side expression for the user's tenant, e.g. user.tenantId" },
      },
      required: ['framework', 'dashboardId'],
    },
    run: (args) => embedSnippet(args as unknown as SnippetInput),
  },
  {
    name: 'embed_explain_error',
    description: 'Explain an Embed error code (from an API response or the SDK) and how to fix it.',
    inputSchema: {
      type: 'object',
      properties: { code: { type: 'string', enum: Object.keys(EMBED_ERRORS) } },
      required: ['code'],
    },
    run: (args) => explainError(String(args['code'] ?? '')),
  },
  {
    name: 'embed_checklist',
    description: 'Go-live checklist for a multi-tenant Embed integration.',
    inputSchema: { type: 'object', properties: {} },
    run: () => ({ checklist: GO_LIVE_CHECKLIST }),
  },
];

export async function callTool(name: string, args: Record<string, unknown>, deps: MintDeps): Promise<CallToolResult> {
  const tool = TOOLS.find((t) => t.name === name);
  if (!tool) return { isError: true, content: [{ type: 'text', text: `Unknown tool: ${name}` }] };
  try {
    const result = await tool.run(args, deps);
    return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
  } catch (err) {
    // Only ToolError messages are shown; they never contain the API key.
    const text = err instanceof ToolError ? err.message : 'Internal error in the Noesis Embed MCP server.';
    return { isError: true, content: [{ type: 'text', text }] };
  }
}

export function createServer(deps: MintDeps): Server {
  const server = new Server(
    { name: 'noesis-embed', version: VERSION },
    {
      capabilities: { tools: {} },
      instructions:
        'Embed by Noesis: multi-tenant embedded dashboards. Use embed_snippet to integrate, embed_mint_token to test as a tenant, ' +
        'embed_explain_error for API/SDK errors, embed_checklist before go-live.',
    },
  );
  server.setRequestHandler(ListToolsRequestSchema, () => ({
    tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })),
  }));
  server.setRequestHandler(CallToolRequestSchema, (req) =>
    callTool(req.params.name, (req.params.arguments ?? {}) as Record<string, unknown>, deps),
  );
  return server;
}
