# noesis-embed

Embed published [Noesis](https://noesis-web-six.vercel.app/docs/embed) dashboards in your product. Each of your customers (tenants) sees only their own data.

Two ways to use it, built from the same source:

- `noesis-embed/react`: a `NoesisDashboard` React component (React 19 as a peer dependency).
- `noesis-embed`: a `<noesis-dashboard>` web component that works with any framework. It bundles its own React.

Both render inside a Shadow DOM, so your page's styles don't leak in and theirs don't leak out.

## Install

```bash
npm install noesis-embed
```

## How it works

1. **Your server** mints a short-lived embed token (15 minutes at most) with your workspace API key. The tenant is fixed in the token. Never call this from the browser, and never ship the API key to the browser.

   ```ts
   const res = await fetch('https://noesis-web-six.vercel.app/api/v1/embed-tokens', {
     method: 'POST',
     headers: { authorization: `Bearer ${process.env.NOESIS_API_KEY}`, 'content-type': 'application/json' },
     body: JSON.stringify({ dashboardId, tenantValue: currentUser.tenantId, userId: currentUser.id }),
   });
   const { token } = await res.json();
   ```

2. **Your frontend** renders the dashboard with that token. Pass `getToken` too, so the SDK can fetch a fresh token before the current one expires.

   ```tsx
   import { NoesisDashboard } from 'noesis-embed/react';

   <NoesisDashboard
     dashboardId={dashboardId}
     token={token}
     getToken={() => fetch('/api/noesis-token', { method: 'POST' }).then((r) => r.json()).then((b) => b.token)}
     baseUrl="https://noesis-web-six.vercel.app"
   />;
   ```

   With the web component:

   ```html
   <script type="module">
     import 'noesis-embed';
   </script>
   <noesis-dashboard dashboard-id="..." token="..." base-url="https://noesis-web-six.vercel.app"></noesis-dashboard>
   ```

3. Add your site's origin (for example `https://app.example.com`) to **Settings → Embed settings → Allowed origins** in the Noesis console. Embeds from any other origin are refused.

## Docs

- [Quickstart](https://noesis-web-six.vercel.app/docs/embed/quickstart)
- [Security model](https://noesis-web-six.vercel.app/docs/embed/security)
- [Theming](https://noesis-web-six.vercel.app/docs/embed/theming)
- [API reference](https://noesis-web-six.vercel.app/docs/embed/api)
- [Example host app](https://github.com/Rushilsalian/Noesis/tree/main/examples/nextjs-host)

## License

Apache-2.0
