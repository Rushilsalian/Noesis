# Phase 5.2 — Custom email auth + manual UPI payments (post-launch)

Replace Supabase Auth with Noesis's own email sign-in across every Noesis app, and replace Razorpay with UPI QR payments approved by email.

## Read first
1. `CLAUDE.md`
2. `docs/handoffs/INDEX.md`, the Phase 5 (launch) handoff and the **Phase 5.1 (brand + website) handoff**
4. `docs/specs/brand-website.md` and the product registry (`content/products/*.mdx`) created in 5.1

Runs **after Phase 5.1**. Stop if the 5.1 handoff is missing or its gate failed; if 5.1 is still in progress on another branch, stop and tell me rather than working on top of it.
3. `TechnicalArchitecture.md` §7 (database), §9 (security)

## Ground rules
- **Production is live.** Branch + Vercel preview first; production only after my approval; Vercel instant rollback is the fallback.
- **Shared Supabase project:** other products still use Supabase Auth. **Do not** change Supabase Auth settings, SMTP settings, `auth.*` tables or other projects' objects. Do not delete any `auth.users` rows. Noesis simply stops using Supabase Auth.
- All new database objects use the `noesis_` prefix (tables, functions, policies, roles, buckets `noesis-*`).
- Secrets and personal contact details only in Vercel env vars; never in code, logs, docs or the repo.
- Use agents: architect (spec), db-engineer, fullstack, frontend, qa-engineer, security-reviewer (mandatory for everything in this phase), code-reviewer, handoff-writer.

## Step 0 — Inputs I provide (ask me; never guess)
I set these myself in Vercel env (preview + production) and `.env.local`:
| Variable | Value |
|---|---|
| `NOESIS_SMTP_HOST`, `NOESIS_SMTP_PORT`, `NOESIS_SMTP_USER`, `NOESIS_SMTP_PASS`, `NOESIS_SMTP_FROM` | Copied from Supabase Dashboard → Authentication → SMTP settings (the password can't be read back from Supabase; I paste it) |
| `NOESIS_ADMIN_EMAIL` | The inbox that receives payment approval requests (I set it) |
| `NOESIS_UPI_VPA`, `NOESIS_UPI_PAYEE_NAME` | My UPI ID and display name |
| `NOESIS_AUTH_PEPPER`, `NOESIS_ACTION_SIGNING_KEY` | Generate 32+ random bytes each |
| `NOESIS_COOKIE_DOMAIN` | Parent domain shared by all Noesis apps (e.g. `.noesis.<tld>`) so one sign-in works everywhere |

Code reads these at runtime only. If any is missing, fail with a clear error naming the variable. If the apps are not all on subdomains of one parent domain, stop and tell me: shared sign-in across apps needs that.

## Step 1 — Audit and spec (stop for approval)
1. Inventory every use of Supabase Auth: `supabase.auth.*`, `@supabase/ssr` session helpers, middleware, `auth.uid()` in policies and functions, FKs to `auth.users`, OAuth/Google sign-in, Lineage CLI `share` login, email templates, redirect URLs.
2. Inventory every Razorpay touchpoint: SDK, checkout, webhooks, plan IDs, env vars, tables/columns, pricing UI, emails.
3. Count active paying Razorpay subscribers (from the database, not by contacting anyone).
4. Inventory what Phase 5.1 added that touches sign-in or billing: header "Sign in" links, pricing page and its CTAs, product-page CTAs (`cta` in the registry), the waitlist admin view, any redirect that points at old auth routes.
5. Write `docs/specs/custom-auth-upi.md` covering steps 2–7, the user-migration plan, the 5.1 surfaces to update, and the cut-over sequence.

**Stop and ask me:**
- How to handle existing Razorpay subscribers (my default: keep their access until their current period ends, then they renew by UPI; I cancel renewals in the Razorpay dashboard myself).
- Whether Google sign-in users are OK moving to email codes (same email = same account).

## Step 2 — Database (db-engineer → dev first)
Migration `<ts>_noesis_custom_auth.sql`:
- `noesis_users` (id uuid pk, email citext unique not null, name, is_platform_admin boolean default false, email_verified_at, created_at, last_sign_in_at, disabled_at)
- `noesis_auth_codes` (id, email, code_hash, purpose `sign_in|verify_email`, expires_at, attempts int default 0, consumed_at, ip_hash, created_at), index on (email, created_at)
- `noesis_sessions` (id uuid pk, user_id fk, token_hash unique, purpose `web|cli`, created_at, last_seen_at, expires_at, ip_hash, user_agent, revoked_at)
- **User migration:** insert into `noesis_users` every `auth.users` row referenced by a Noesis table (workspace members, workspace creators, lineage report owners), **keeping the same uuid** so existing foreign keys and data stay valid. Read-only on `auth.users`.
- Re-point Noesis foreign keys from `auth.users(id)` to `noesis_users(id)`.
- Mark the platform admin: the user whose email equals `NOESIS_ADMIN_EMAIL` gets `is_platform_admin = true`, set by a one-off script that reads the env var (not hard-coded in the migration).
- **RLS without Supabase Auth:**
  - Create role `noesis_app` (NOLOGIN, no BYPASSRLS) with least-privilege grants on `noesis_*` tables.
  - Replace `auth.uid()` in Noesis policies and `noesis_is_member` with `nullif(current_setting('noesis.user_id', true), '')::uuid`.
  - Server queries run in a transaction: `set local role noesis_app; select set_config('noesis.user_id', $1, true);` so RLS still protects data if app code has a bug.
  - Service-role access only for auth internals, cron and admin actions, each with explicit checks.
- Revoke `anon` and `authenticated` on all `noesis_*` tables (the browser no longer talks to Supabase directly).

Migration `<ts>_noesis_manual_payments.sql`:
- `noesis_payment_requests` (id uuid pk, reference text unique not null (short code, e.g. `NSS-7K3Q9P`), workspace_id, user_id, product_slug, plan, period_months int default 1, amount_inr numeric(12,2) not null, status `pending|submitted|approved|rejected|expired|cancelled`, utr text, proof_path text, submitted_at, decided_at, decided_by, decision_reason, expires_at, created_at); unique partial index on `utr` where status in ('submitted','approved')
- `noesis_subscriptions` (id, workspace_id, product_slug, plan, status `active|grace|expired|cancelled`, current_period_start, current_period_end, source `upi_manual|razorpay_legacy`, last_payment_request_id, updated_at); one active row per workspace + product
- `noesis_admin_actions` (id, payment_request_id, action `approve|reject`, token_hash unique, expires_at, used_at, created_at)
- Private bucket `noesis-payment-proofs` (JPG/PNG/PDF only, ≤ 5 MB), server-only access.
- Backfill `noesis_subscriptions` from current Razorpay-paid workspaces with `source = 'razorpay_legacy'` and their existing period end.
- All tables: RLS on; members read their own workspace's requests and subscriptions via `noesis.user_id` policies; writes server-only.

## Step 3 — Auth package (`packages/auth`, fullstack)
- **Sign-in:** email → 6-digit code by email (plus a one-click link in the same email). Code stored as HMAC-SHA256 with `NOESIS_AUTH_PEPPER`; 10-minute expiry; single use; max 5 attempts; 60 s resend cooldown; rate limits per email and per IP; identical response whether or not the email exists.
- **Sessions:** 32-byte random token in an `HttpOnly; Secure; SameSite=Lax` cookie on `NOESIS_COOKIE_DOMAIN`; only its hash is stored; 30-day sliding expiry; rotate on sign-in; "sign out everywhere" revokes all sessions.
- **Request protection:** origin check on every state-changing request; Next.js middleware loads the session in all apps; `getCurrentUser()` / `requireUser()` / `requireRole()` / `requirePlatformAdmin()` helpers.
- **Mailer:** `packages/mail` using nodemailer over the SMTP env vars; plain branded templates (sign-in code, payment received, approved, rejected, renewal reminder, admin approval request). Never log codes, tokens or recipient addresses in full.
- **Lineage CLI share:** replace its login with a device flow on the new auth (CLI shows a short code → user confirms in browser → CLI receives a scoped, revocable session with purpose `cli`).
- Remove Supabase Auth code, OAuth buttons, auth callbacks and the browser Supabase client from every app. Data access moves to server components, route handlers and server actions only.

## Step 4 — UPI payment flow (fullstack + frontend)
1. **Choose plan** (the pricing page built in 5.1, product-page CTAs for Live products, or the in-app upgrade dialog) → server creates a `noesis_payment_requests` row (`pending`, expires in 48 h) with the amount from server-side plan config.
2. **Pay screen:** QR generated server-side from `upi://pay?pa=<VPA>&pn=<payee>&am=<amount>&cu=INR&tn=<reference>`; show amount, reference to put in the payment note, and an "Open UPI app" deep link on mobile.
3. **Submit proof:** user enters the 12-digit UTR / transaction ID (validated; duplicate UTRs rejected) and uploads a screenshot or PDF → status `submitted`; user sees "Payment under review, usually within 24 hours".
4. **Admin email to `NOESIS_ADMIN_EMAIL`:** reference, workspace, customer email, product, plan, amount, UTR, submitted time, proof attached (or a 7-day signed link), and two buttons: **Approve** and **Reject**.
   - Each button carries a single-use action token (random, stored hashed in `noesis_admin_actions`, expires in 7 days).
   - Clicking opens a **confirmation page**; GET never changes anything (email scanners pre-open links). The action happens only on the page's POST button. Reject requires a reason.
   - The confirmation page also requires a platform-admin session; if not signed in, sign in with a code, then return to the action.
5. **Approve:** in one transaction, mark the request approved, extend or create the subscription (`current_period_end` = max(now, existing end) + period), record the decision, email the customer a receipt.
   **Reject:** mark rejected with the reason; email the customer the reason and a retry link.
6. **Admin page:** `/admin/payments` (platform admin only) lists submitted requests with proof preview and the same approve/reject actions, as a fallback to email.
7. **Vercel Cron:** expire unpaid requests after 48 h; renewal reminders 7 and 1 days before period end; `grace` for 3 days after end, then `expired` (access drops to free limits; no data deleted).
8. **Access checks:** replace Razorpay plan checks with `noesis_subscriptions` (status `active` or `grace`).
9. **Plan config per product:** move plan names, limits and INR prices into a server-side config keyed by product slug from the 5.1 registry, so a new product's plans need one config entry. The pricing page reads from it; early-access products keep the waitlist CTA.

Remove Razorpay: SDK, checkout, webhook routes, env vars and UI. Keep historical columns/data read-only; do not drop tables in this phase.

## Step 4b — Update Phase 5.1 surfaces (frontend)
- Marketing header and footer "Sign in" → the new email-code sign-in (shared cookie domain), returning the user to the page they came from.
- Pricing page: "Pay with UPI" flow; remove card/Razorpay wording; keep the 5.1 design system and `<StatusBadge/>`.
- Waitlist admin view: protect with `requirePlatformAdmin()` on the new auth.
- Product apps' shared header lockup: account menu uses the new session (name, email, sign out, sign out everywhere).
- Keep every 5.1 URL and redirect working; re-run the 5.1 URL check script against the preview.

## Step 5 — Docs and rules
- `CLAUDE.md`: new rules: no Supabase Auth, no browser Supabase client, all data access server-side through `packages/auth` sessions + the `noesis_app` role, payments only through `noesis_payment_requests`.
- Update `TechnicalArchitecture.md` §5/§7/§9 and the `Overview.md` trust section.
- Legal pages: payment terms (manual UPI verification; refund policy placeholder for me to fill), privacy (proof files stored for 180 days by default, then purged by cron).

## Step 6 — Tests (qa-engineer + security-reviewer)
- Auth: code expiry, single use, attempt limits, rate limits, no account enumeration, session rotation, cookie flags, sign-out-everywhere, cross-app sign-in on the parent domain, CLI device flow.
- RLS: with `noesis_app` and `noesis.user_id` set, users read only their workspaces; no setting = no rows; `anon`/`authenticated` get nothing.
- Payments: client cannot change the amount; duplicate UTR rejected; file type/size limits; action token single-use, expired, wrong request, replay; GET does nothing; non-admin cannot approve; approval extends correctly for active, grace and expired subscriptions.
- Migration: every existing member signs in with the same email and sees the same workspaces and data (scripted check on dev using IDs only, no production data copied).

## Step 7 — Cut-over (stop before production)
1. Apply migrations to dev, run all tests, verify on the preview end-to-end: sign in → upgrade → pay with a ₹1 test plan → approve from the real admin email → access updated.
2. **Ask me** to approve production.
3. Production: apply migrations, deploy, smoke test: my sign-in, one existing user's sign-in, a ₹1 payment approved by email.
4. Draft an email to existing users for my approval: "Sign-in now uses a code sent to your email."

## Exit gate
- [ ] Spec approved; Razorpay subscriber handling confirmed by me
- [ ] No Supabase Auth calls or browser Supabase client remain (grep `supabase.auth`, `createBrowserClient`, anon key in client bundles)
- [ ] No Razorpay code or env vars remain (grep)
- [ ] Supabase Auth settings and other projects untouched
- [ ] No personal email addresses or secrets in the repo (grep)
- [ ] All tests green; security-reviewer PASS; code-reviewer APPROVE
- [ ] Preview flow verified with a real approval email; production smoke test passed after my approval
- [ ] 5.1 URL inventory check still passes; marketing sign-in, pricing and waitlist admin work on the new auth

## Handoff (required)
Run **handoff-writer** → `docs/handoffs/phase-5.2-handoff.md`: env var names (not values), migrations applied, users migrated (count), legacy subscribers and end dates (counts only), how to approve payments, known limits, rollback notes. "Start here" → `prompts/phase-6-growth.md` (Patchwire, Tandem, Nook and Terra build on the new `packages/auth` and payment flow; their PRDs' email-OTP requirement is now met by it).