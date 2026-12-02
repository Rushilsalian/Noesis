import type { Metadata } from 'next';
import { C, Callout, CodeBlock, H1, H2, Lead, P, Table, Ul } from '../../../../components/docs/blocks';

export const metadata: Metadata = { title: 'Embed API reference' };

const MINT_REQ = `POST /api/v1/embed-tokens
Authorization: Bearer nk_xxxxxxxx...
Content-Type: application/json

{
  "dashboardId": "00000000-0000-0000-0000-000000000000",
  "tenantValue": "acme",
  "userId": "user-123",
  "allowedFilters": ["region"],
  "fixedFilters": { "plan": "pro" },
  "expiresIn": 600
}`;

const MINT_RES = `201 Created
{
  "token": "eyJ...",
  "expiresAt": "2026-12-02T10:10:00.000Z",
  "dashboardId": "00000000-0000-0000-0000-000000000000"
}`;

const DASH_RES = `{
  "id": "...",
  "name": "Sales",
  "publishedVersion": 3,
  "filters": [{ "id": "region", "label": "Region", "control": "...", "fixedValue": null }],
  "charts":  [{ "id": "...", "title": "Revenue", "type": "bar", "viz": {}, "position": {} }],
  "prefetched": { "<chartId>": { "...": "QueryResult" } }
}`;

const QUERY_REQ = `POST /api/v1/embed/query
Authorization: Bearer <embed token>
Content-Type: application/json

{ "kind": "chart", "chartId": "...", "filterValues": { "region": "South" } }

{ "kind": "filter_options", "filterId": "region" }`;

const ERR = `{
  "error": {
    "code": "invalid_token",
    "message": "The embed token is not valid",
    "requestId": "..."
  }
}`;

export default function ApiPage() {
  return (
    <article>
      <H1>API reference</H1>
      <Lead>Three endpoints, plus the SDK surface that calls them.</Lead>
      <P>
        All embed responses are JSON with <C>Cache-Control: no-store</C>. Errors share one
        envelope. <C>details</C> may be present on validation errors.
      </P>
      <CodeBlock>{ERR}</CodeBlock>

      <H2 id="mint">POST /api/v1/embed-tokens</H2>
      <P>
        Server to server. Authenticate with <C>Authorization: Bearer nk_…</C>. A request that
        carries an <C>Origin</C> or <C>Sec-Fetch-Site</C> header is rejected with 403 <C>forbidden</C>, and no CORS headers are sent. The body must be <C>application/json</C> and at most 8 KB.
      </P>
      <Table
        caption="Mint request body"
        head={['Field', 'Type', 'Notes']}
        rows={[
          [<C key="d">dashboardId</C>, 'uuid', 'Required. Must be published.'],
          [
            <C key="t">tenantValue</C>,
            'string or integer',
            'Required. 1 to 128 characters without surrounding whitespace or control characters, or a safe integer.',
          ],
          [
            <C key="u">userId</C>,
            'string, 1 to 128',
            'Optional opaque id of your user. Becomes sub.',
          ],
          [
            <C key="a">allowedFilters</C>,
            'string[], max 8',
            'Optional. Defaults to all declared filters that are not fixed.',
          ],
          [
            <C key="f">fixedFilters</C>,
            'object, max 8',
            'Optional. Keys must be declared filters and must not be in allowedFilters. Values are type-checked against the filter targets; an empty multi-select list is rejected. Fixed filters always win over client values.',
          ],
          [<C key="e">expiresIn</C>, 'integer seconds', 'Optional, 60 to 900, default 600.'],
        ]}
      />
      <P>
        The request body is strict: unknown keys are rejected. Invalid bodies return 400{' '}
        <C>validation_failed</C> with <C>details</C>.
      </P>
      <CodeBlock title="Request">{MINT_REQ}</CodeBlock>
      <CodeBlock title="Response">{MINT_RES}</CodeBlock>
      <P>
        Limits: 600 per minute per API key and 3000 per minute per workspace. The token is at most
        4 KB.
      </P>

      <H2 id="dashboard">GET /api/v1/embed/dashboards/:id</H2>
      <P>
        Authenticate with <C>Authorization: Bearer &lt;embed token&gt;</C>. <C>:id</C> must equal
        the token&apos;s <C>aud</C>, otherwise 401 <C>invalid_token</C>. Requests need an <C>Origin</C> header on the workspace list (browsers add it for you). Returns the public
        description of the published dashboard. It never contains queries, dataset ids or field
        names. Only allowed and fixed filters are listed; fixed filters carry a read-only{' '}
        <C>fixedValue</C>.
      </P>
      <P>
        <C>prefetched</C> holds results for charts already in the server cache, keyed by chart id.
        Charts that are not there are fetched with <C>/embed/query</C>.
      </P>
      <CodeBlock title="Response (abridged, illustrative)">{DASH_RES}</CodeBlock>

      <H2 id="query">POST /api/v1/embed/query</H2>
      <P>
        Authenticate with the embed token. The dashboard is the token&apos;s <C>aud</C>. The body
        is a union on <C>kind</C>, and is strict: <C>query</C>, <C>tenant</C> and{' '}
        <C>datasetId</C> keys are rejected. It must be <C>application/json</C> and at most 16 KB.
      </P>
      <Ul>
        <li>
          <C>chart</C>: <C>chartId</C> (must be in the published dashboard, otherwise 404) and
          optional <C>filterValues</C>. Keys must be in <C>allowed_filters</C> (otherwise 400{' '}
          <C>validation_failed</C>). Fixed filters always apply. Returns a <C>QueryResult</C>.
        </li>
        <li>
          <C>filter_options</C>: <C>filterId</C>. Returns distinct values (at most 200) of the
          filter&apos;s first target field, scoped to the tenant.
        </li>
      </Ul>
      <CodeBlock>{QUERY_REQ}</CodeBlock>

      <H2 id="cors">CORS</H2>
      <P>
        The two embed endpoints answer <C>OPTIONS</C> with 204, allow methods <C>GET, POST</C> and
        headers <C>authorization, content-type</C>, and send no credentials. A preflight carries
        no data, so it does not reveal which origins are allowed. The real request checks the
        origin against your list. Successful responses, and errors for allowed origins, include{' '}
        <C>Access-Control-Allow-Origin</C> so the SDK can read error codes. <C>expired_token</C> is readable only by allowed origins and only up to 15 minutes after expiry.
      </P>

      <H2 id="errors">Error codes</H2>
      <Table
        caption="Error codes"
        head={['Code', 'HTTP', 'Meaning']}
        rows={[
          [<C key="1">invalid_api_key</C>, '401', 'Mint: missing, unknown or revoked API key. Repeated failures are rate limited (429).'],
          [
            <C key="2">invalid_token</C>,
            '401',
            'Token malformed, forged, wrong audience or issuer, over-long lifetime, or its API key was revoked.',
          ],
          [<C key="3">expired_token</C>, '401', 'Validly signed token that expired within the last 15 minutes, from an allowed origin. Older tokens get invalid_token.'],
          [
            <C key="4">origin_not_allowed</C>,
            '403',
            'The browser origin is missing or not on the workspace list.',
          ],
          [<C key="5">forbidden</C>, '403', 'For example, minting from a browser request.'],
          [
            <C key="6">not_found</C>,
            '404',
            'Dashboard or chart is not in the published dashboard.',
          ],
          [<C key="16">payload_too_large</C>, '413', 'Body over the cap (8 KB mint, 16 KB query).'],
          [<C key="17">unsupported_media_type</C>, '415', 'Content-Type is not application/json.'],
          [<C key="18">dataset_not_embeddable</C>, '422', 'Mint only. A dataset in the dashboard is not enabled for embedding.'],
          [
            <C key="7">dashboard_not_published</C>,
            '409',
            'Mint only. The dashboard is not published.',
          ],
          [
            <C key="8">validation_failed</C>,
            '400',
            'Body fails validation, has unknown keys, uses a filter that is not allowed, or a mint would produce a token over 4 KB.',
          ],
          [
            <C key="9">invalid_tenant_value</C>,
            '422',
            'Mint only. The tenant value does not fit the dashboard datasets.',
          ],
          [
            <C key="10">rate_limited</C>,
            '429',
            <>
              Too many requests, or the rate limiter is unavailable (fail closed). Wait for the{' '}
              <C>Retry-After</C> seconds.
            </>,
          ],
          [
            <C key="11">unknown_field</C>,
            '400',
            'A dataset changed after publish and a field no longer exists.',
          ],
          [
            <C key="12">query_failed</C>,
            '502',
            'The customer database query could not be completed.',
          ],
          [<C key="13">query_timeout</C>, '504', 'The query took too long.'],
          [
            <C key="14">datasource_unreachable</C>,
            '502',
            'Could not connect to the datasource.',
          ],
          [<C key="15">internal</C>, '500', 'Unexpected error. Quote the requestId to support.'],
        ]}
      />
      <Callout title="Other codes">
        The platform also defines codes used mainly by the console, such as{' '}
        <C>datasource_inactive</C> and <C>dataset_not_embeddable</C>. Treat any unrecognised code
        as a failure and show <C>requestId</C> to your support team.
      </Callout>

      <H2 id="sdk-props">SDK props and attributes</H2>
      <P>
        <C>&lt;NoesisDashboard&gt;</C> from <C>@noesis/embed/react</C>, and the{' '}
        <C>&lt;noesis-dashboard&gt;</C> element from <C>@noesis/embed</C>.
      </P>
      <Table
        caption="SDK props"
        head={['Prop', 'Web component', 'Notes']}
        rows={[
          [<C key="b">baseUrl</C>, 'attribute base-url', 'Noesis host. Defaults to https://noesis-web-six.vercel.app; set it explicitly.'],
          [
            <C key="d">dashboardId</C>,
            'attribute dashboard-id',
            'Checked against the token aud.',
          ],
          [
            <C key="tk">token</C>,
            'attribute token',
            'A token string. Use getToken for automatic refresh.',
          ],
          [
            <C key="gt">getToken</C>,
            'property',
            'Returns a Promise of a token string. Called again about 60 seconds before expiry.',
          ],
          [<C key="th">theme</C>, 'property', 'See theming.'],
          [<C key="l">locale</C>, 'attribute locale', 'Default en-IN.'],
          [
            <C key="n">numberNotation</C>,
            'attribute number-notation',
            "'indian' or 'international'. Overrides per-measure notation.",
          ],
          [<C key="fl">filters</C>, 'property', 'Controlled filter values.'],
          [
            <C key="df">defaultFilters</C>,
            'property',
            'Initial filter values when uncontrolled.',
          ],
          [<C key="hf">hideFilterBar</C>, 'attribute hide-filter-bar', 'Hide the built-in filter bar (presence of the attribute).'],
          [<C key="h">height</C>, 'attribute height', 'Number of px, or any CSS length.'],
        ]}
      />

      <H2 id="sdk-events">Events</H2>
      <Table
        caption="SDK events"
        head={['React prop', 'Web component event', 'Payload']}
        rows={[
          [
            <C key="a">onLoad</C>,
            <C key="a2">noesis:load</C>,
            <C key="a3">{'{ dashboardId, chartCount, durationMs }'}</C>,
          ],
          [
            <C key="b">onError</C>,
            <C key="b2">noesis:error</C>,
            <C key="b3">{'{ code, message, requestId, chartId? }'}</C>,
          ],
          [
            <C key="c">onFilterChange</C>,
            <C key="c2">noesis:filterchange</C>,
            'The filter values.',
          ],
          [
            <C key="d">onTokenExpiring</C>,
            <C key="d2">noesis:tokenexpiring</C>,
            <C key="d3">{'{ expiresAt }'}</C>,
          ],
        ]}
      />
      <P>
        The SDK refreshes the token through <C>getToken</C> 60 seconds before expiry, after calling{' '}
        <C>onTokenExpiring</C>. On <C>expired_token</C> it refreshes once and retries; if that
        fails it raises <C>onError</C>. It also retries once on 502 and 504. Besides API codes,{' '}
        <C>onError</C> can report the client-side codes <C>network_error</C>,{' '}
        <C>invalid_response</C> and <C>config_error</C> (for example a missing{' '}
        <C>dashboard-id</C>). A bad theme value reports <C>validation_failed</C>.
      </P>

      <H2 id="sdk-methods">Methods</H2>
      <P>Available on the React ref (<C>ref</C> prop) and on the element.</P>
      <Ul>
        <li>
          <C>setFilters(values)</C> and <C>getFilters()</C>
        </li>
        <li>
          <C>refresh()</C>
        </li>
        <li>
          <C>setToken(token)</C>
        </li>
      </Ul>
    </article>
  );
}
