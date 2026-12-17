import { llmsBody } from '../../content/llms';

export const dynamic = 'force-static';

export function GET(): Response {
  return new Response(llmsBody, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
}
