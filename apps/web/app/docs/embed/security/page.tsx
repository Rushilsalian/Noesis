import type { Metadata } from 'next';
import { C, Callout, H1, H2, Lead, P, Table, Ul } from '../../../../components/docs/blocks';

export const metadata: Metadata = { title: 'Embed security model' };

export default function SecurityPage() {
  return (
    <article>
      <H1>Security model</H1>
      <Lead>
        The embed token is the credential. Everything that decides which rows a customer sees is
        set on the server when the token is minted and verified on every request.
      </Lead>

      <H2 id="threat-model">Threat model</H2>
      <Ul>
        <li>
          <strong>The token is the credential.</strong> Anyone holding a valid token can read that
          tenant&apos;s dashboard until it expires. Replay within the token lifetime is allowed by
          design and is bounded by rate limits.
        </li>
        <li>
          <strong>The Origin check is defence in depth, for browsers only.</strong> A browser
          cannot forge its <C>Origin</C> header, so a stolen token used from another website is
          refused. A non-browser client can send any <C>Origin</C>, so do not rely on it alone.
        </li>
        <li>
          <strong>The API key never leaves your server.</strong> It can mint tokens for any tenant.
          The mint endpoint rejects any request carrying an <C>Origin</C> or <C>Sec-Fetch-Site</C> header (403) and sends no CORS headers, so a browser can neither call it nor read its answer.
        </li>
      </Ul>

      <H2 id="claims">Token claims</H2>
      <P>
        The token is an HS256 JWT signed by Noesis. Treat its contents as readable by the end user
        (it is signed, not encrypted).
      </P>
      <Table
        caption="Embed token claims"
        head={['Claim', 'Meaning']}
        rows={[
          [<C key="v">v</C>, 'Token format version, currently 1.'],
          [
            <C key="iss">iss</C>,
            <>
              Issuer, <C>noesis:embed:&lt;env&gt;</C>. A preview token is not valid on production.
            </>,
          ],
          [<C key="aud">aud</C>, 'The dashboard id. The token works for that one dashboard only.'],
          [
            <C key="sub">sub</C>,
            <>
              <C>u:&lt;userId&gt;</C> when you pass <C>userId</C>, otherwise <C>anon</C>.
            </>,
          ],
          [<C key="ws">ws</C>, 'Workspace id.'],
          [
            <C key="akid">akid</C>,
            'Id of the API key that minted it. Revoking the key invalidates the token.',
          ],
          [
            <C key="tv">tenant_value</C>,
            'The tenant. A string of 1 to 128 characters, or a safe integer.',
          ],
          [
            <C key="af">allowed_filters</C>,
            'Dashboard filters the browser may set. Defaults to all declared filters.',
          ],
          [
            <C key="ff">fixed_filters</C>,
            'Filter values forced by your server. The browser cannot change them.',
          ],
          [<C key="t">iat, nbf, exp</C>, 'Issued at, not before (equal to iat), expiry.'],
          [<C key="jti">jti</C>, 'Unique token id, used for rate limiting.'],
        ]}
      />

      <H2 id="lifetime">Expiry</H2>
      <P>
        Tokens last 10 minutes by default and never more than 15 minutes (<C>expiresIn</C> accepts
        60 to 900 seconds). The SDK refreshes through your <C>getToken</C> about 60 seconds before
        expiry and keeps the token in memory only, never in storage or the URL. Encoded tokens are
        at most 4 KB. If a request still arrives with an expired token, the SDK refreshes once and
        retries.
      </P>
      <P>
        An expired token is answered with <C>expired_token</C> only when its signature is valid, it
        expired no more than 15 minutes ago, and the request comes from an allowed origin.
        Anything older, or from any other origin, gets the uniform <C>invalid_token</C>.
      </P>

      <H2 id="tenant-filter">How the tenant filter works</H2>
      <Ul>
        <li>
          The tenant comes only from the verified token and is injected on the server. There is no
          request field that can set or change it.
        </li>
        <li>
          Every embeddable dataset must declare a tenant column, and every query adds{' '}
          <C>tenant_column = tenant_value</C> as a bound parameter, never as concatenated SQL.
        </li>
        <li>
          At mint time the tenant value is checked against every dataset in the published
          dashboard. If it does not fit any of them, minting fails with{' '}
          <C>invalid_tenant_value</C>.
        </li>
        <li>
          Embed queries read charts only from the published version of the dashboard, never from
          drafts.
        </li>
        <li>
          Fixed filters you set at mint time always win. An empty fixed multi-select filter is
          rejected at mint time, so a fixed filter can never silently mean &quot;no restriction&quot;.
        </li>
        <li>Cached results are keyed per tenant.</li>
      </Ul>

      <H2 id="exact-match">Exact-match tenants</H2>
      <P>
        String tenants are compared byte for byte, in addition to the normal indexed comparison.
        Database collations that ignore case, accents or trailing spaces therefore cannot let{' '}
        <C>acme</C> see <C>ACME</C>, <C>&quot;acme &quot;</C> or <C>ácme</C>. If a character set
        mismatch makes the comparison impossible, the query returns no rows rather than more.
        Tenant values with leading or trailing whitespace, control characters or format characters
        are rejected at mint time.
      </P>
      <P>
        In practice, string tenants match exactly: case, accents and trailing spaces all matter. On
        MySQL, <C>uuid</C> tenants are also matched exactly and case-sensitively, so pass UUIDs in
        the case in which they are stored.
      </P>

      <H2 id="client-can">What the browser can and cannot send</H2>
      <Table
        caption="Browser capabilities"
        head={['The browser can', 'The browser cannot']}
        rows={[
          [
            <>
              Send the token as <C>Authorization: Bearer</C>.
            </>,
            <>
              Choose or change the tenant, the dataset or the SQL. Requests with <C>query</C>,{' '}
              <C>tenant</C> or <C>datasetId</C> keys are rejected (400).
            </>,
          ],
          [
            <>
              Ask for a chart by id with <C>filterValues</C>, or for filter options by filter id.
            </>,
            <>
              Use a filter that is not in <C>allowed_filters</C> (400), or override a fixed filter (fixed filters always win).
            </>,
          ],
          [
            'Read the dashboard named in the token.',
            'Read another dashboard, or a chart that is not in the published dashboard (404).',
          ],
        ]}
      />

      <H2 id="revocation">Revoking keys and unpublishing</H2>
      <Ul>
        <li>
          Revoking an API key in the console invalidates every token it minted at that
          token&apos;s next request (reported as <C>invalid_token</C>).
        </li>
        <li>There are no per-token revocation lists. Use short lifetimes instead.</li>
        <li>
          If a dashboard is unpublished after a token was minted, requests return 404. If it is
          republished, the new published version is used, and removed charts return 404.
        </li>
      </Ul>

      <H2 id="rate-limits">Rate limits</H2>
      <Table
        caption="Rate limits per minute"
        head={['Scope', 'Limit per minute']}
        rows={[
          ['Mint, per API key', '600'],
          ['Mint, per workspace', '3000'],
          ['Embed requests, per token (hard limit)', '300'],
          ['Embed requests, per workspace and tenant (hard limit)', '1200'],
          ['Embed requests, per API key (safety ceiling only)', '30000'],
        ]}
      />
      <P>
        The per-key embed limit is shared by all of your tenants, so it is only a safety ceiling;
        the per-token and per-tenant limits are the ones you will meet. When a limit is hit the
        response is 429 <C>rate_limited</C> with a <C>Retry-After</C> header. If the rate limiter
        itself is unavailable, requests are refused with the same 429 (fail closed). Loading a
        dashboard counts as one request.
      </P>
      <H2 id="size-limits">Size limits</H2>
      <Ul>
        <li>Mint request body: 8 KB. Query request body: 16 KB. Larger bodies get 413 <C>payload_too_large</C>.</li>
        <li>Token: at most 4 KB. A mint that would exceed this (too many or too large fixed filters) fails with 400 <C>validation_failed</C>. An oversize token presented to an embed endpoint gets <C>invalid_token</C>.</li>
      </Ul>

      <H2 id="uniform-errors">Uniform errors</H2>
      <P>
        Authentication failures do not reveal why. A forged token, an <C>alg</C> other than HS256,
        an unknown signing key id, a wrong issuer or audience, an over-long lifetime, a future{' '}
        <C>iat</C>, an oversize token and a revoked key all return the same 401{' '}
        <C>invalid_token</C>. Repeated failures from one client address are rate limited with 429. Messages are fixed strings and never contain SQL, driver errors,
        tokens or tenant values. Only an expired but otherwise valid token returns{' '}
        <C>expired_token</C>, so the SDK can refresh and retry once.
      </P>

      <H2 id="host-requirements">Your side of the bargain</H2>
      <Ul>
        <li>Derive the tenant from your own authenticated session when you mint.</li>
        <li>Keep the API key in server-side secrets and revoke it if it may have leaked.</li>
        <li>
          Add <C>connect-src</C> for the Noesis host to your Content Security Policy. A strict{' '}
          <C>style-src</C> without <C>&apos;unsafe-inline&apos;</C> blocks the SDK&apos;s inline style
          fallback in browsers that lack <C>adoptedStyleSheets</C>.
        </li>
        <li>List only origins you control.</li>
      </Ul>
      <Callout title="Logging">
        Noesis logs request ids, hashes and counts. It does not log tokens, API keys, user ids,
        tenant values or result rows. Do the same on your side.
      </Callout>
    </article>
  );
}
