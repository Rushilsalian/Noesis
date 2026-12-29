# Key & Secret Rotation Runbook

All secrets are stored in Vercel Environment Variables (`Sensitive`) and local git-ignored `.env.local` files only. Never log, paste, or commit plaintext secrets.

## Inventory & Rotation Cadence

| Secret | Scope | Versioning / Zero-Downtime Support | Recommended Cadence |
| --- | --- | --- | --- |
| `NOESIS_ENCRYPTION_KEY` | `apps/web` (`datasources` credentials AES-GCM) | Dual-key list (`kid:base64,...`) supported (`v1` -> `v2`) | Annually or on suspected compromise |
| `NOESIS_EMBED_SIGNING_KEY` | `apps/web` (HMAC-SHA256 Embed JWTs) | Multi-key string (`k2:...,k1:...`) supported; first key signs, all verify | Every 90 days or on compromise |
| `NOESIS_TENANT_HASH_SECRET` | `apps/web` (rate-limit & MAV HMAC hashes) | Stateless hash (safe to rotate at month boundary) | Every 180 days |
| `NOESIS_RATE_LIMIT_IP_SECRET` | `apps/web` (hourly/daily IP bucket HMAC) | Stateless ephemeral salt (safe to rotate anytime) | Every 90 days |
| `CRON_SECRET` | `apps/web` & `apps/atlas` Vercel Cron auth | Single bearer header matched by cron route | Every 90 days |
| `RAZORPAY_WEBHOOK_SECRET` | `apps/web` (`POST /api/webhooks/razorpay`) | Update in Razorpay Dashboard first or simultaneously | Every 180 days / compromise |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | `apps/web` Razorpay REST API | Roll in Razorpay Dashboard -> update Vercel env | Every 180 days / compromise |
| `SUPABASE_SECRET_KEY` | `apps/web`, `apps/atlas` server-role Supabase | Create new key in Supabase Dashboard -> roll Vercel env -> revoke old | Every 180 days / compromise |

## Procedures

### 1. Datasource Encryption Key (`NOESIS_ENCRYPTION_KEY`)
1. Generate a 32-byte key: `node -e "console.log('v2:' + require('crypto').randomBytes(32).toString('base64'))"`.
2. Prepend the new key in Vercel Env for `noesis-web` (`NOESIS_ENCRYPTION_KEY=v2:...,v1:...`) so new encryptions use `v2` while `v1` rows decrypt seamlessly.
3. Trigger a redeploy of `noesis-web`.
4. After re-encrypting existing datasource rows (if retiring `v1`), remove `v1:...` and redeploy.

### 2. Embed Signing Key (`NOESIS_EMBED_SIGNING_KEY`)
1. Generate a new 32-byte key with a new key ID prefix (`k2:<base64>`).
2. Prepend `k2:...` ahead of `k1:...` in `NOESIS_EMBED_SIGNING_KEY` (`k2:...,k1:...`) and redeploy `noesis-web`.
3. Wait longer than the maximum embed token TTL (default 1 hour, max 24 hours) so previously minted `k1` tokens expire naturally.
4. Remove `k1:...` and redeploy.

### 3. Cron Secret (`CRON_SECRET`)
1. Generate 32 random bytes base64url.
2. Update `CRON_SECRET` in Vercel project settings for both `noesis-web` and `noesis-atlas` (Vercel automatically sends `Authorization: Bearer $CRON_SECRET` on scheduled triggers).
3. Redeploy both apps.

### 4. Razorpay Keys & Webhook Secret (`RAZORPAY_*`)
1. In Razorpay Dashboard -> Settings -> Webhooks, update the webhook secret to a newly generated secret (or disable/re-enable during maintenance window) and immediately update `RAZORPAY_WEBHOOK_SECRET` in `noesis-web`.
2. When rotating API keys (`RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET`), update Vercel env and redeploy before deactivating the old key in Razorpay.
3. Note: `/api/webhooks/razorpay` uses `noesis_billing_events` idempotency, so missed deliveries can be safely replayed from Razorpay Dashboard after rotation.

### 5. Emergency Revocation (Compromised Customer Embed API Key)
1. Workspace owners/admins revoke compromised `nk_...` keys immediately in `/app/[slug]/settings/embed` (sets `revoked_at` on `noesis_api_keys`).
2. Active tokens signed for a compromised tenant/key can be invalidated globally by rotating `NOESIS_EMBED_SIGNING_KEY` without keeping the compromised key ID.

