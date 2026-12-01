import { createServerClient } from '@supabase/ssr';
import type { User } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import type { Database } from './types';
import { getPublicEnv } from './env';

/**
 * Refreshes the Supabase session cookies for a request passing through the
 * Next proxy. Returns the response to forward (carrying refreshed cookies) and
 * the verified user (validated against the Auth server via getUser, never
 * getSession). The proxy is not a security boundary; re-check in server code.
 * If you build a different response (e.g. a redirect), copy cookies from
 * `response` onto it.
 */
export async function updateSession(
  request: NextRequest,
): Promise<{ response: NextResponse; user: User | null }> {
  const env = getPublicEnv();
  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
          for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
        },
      },
    },
  );

  const { data, error } = await supabase.auth.getUser();
  return { response, user: error ? null : data.user };
}
