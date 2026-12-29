---
title: "Build log: manual UPI billing and email-code login, and why we chose them"
slug: build-log-upi-billing-email-code-login
type: blog (build in public)
product: Noesis platform
keyword: saas billing india upi manual verification
meta_description: Design decisions behind an Indian-first SaaS stack: UPI QR with UTR proof verification instead of a card gateway, email-code sign-in instead of passwords, and a prefixed shared database.
related_content: IDEAS.md "Desi SaaS build log"
status: draft
verify_before_publish: >
  Founder to confirm they are comfortable publishing these internal choices. Keep it factual.
  Do not publish table names beyond what is already public, no keys, no workspace ids.
---

# Build log: manual UPI billing, email-code login, and a shared database

We build tools for teams running databases, and we are an India-based studio. Some of our infrastructure choices look unusual. Here is what we chose and why.

## 1. UPI QR and UTR verification instead of a card gateway

Our paid plans (Embed Starter and Growth) are billed in INR. Instead of integrating a card gateway, a workspace admin requests a plan, pays with **UPI via a QR code**, and submits the **UTR** (UPI transaction reference) or a proof. We verify it and activate the subscription.

**Why:** UPI is how many of our target customers (small Indian B2B SaaS teams) already pay. It avoids card-network fees and cross-border friction, and it keeps the payment path small enough to audit.

**Trade-offs, honestly:**
- Activation is **manual**, so it is not instant.
- It does not scale to thousands of customers without automation.
- It needs careful handling of proofs and an audit trail of admin actions.

We accept this at our stage. Payments go through one path only, with admin actions logged, and nothing else can grant a paid plan.

## 2. Email-code sign-in instead of passwords

Users sign in with a **6-digit code** sent by email, which creates a server-side session. No passwords to store, reset or leak.

**Why:** fewer secrets to protect, and a simpler support story. Sessions are validated on the server, and data access runs server-side only; we do not ship a browser database client.

**Trade-off:** you depend on email delivery, so reliability of the mail path matters.

## 3. A shared database with a hard naming rule

Our platform shares a Postgres project with other things. The rule: **every object we create is prefixed `noesis_`**, and we never touch objects without the prefix. Schema changes only go through migrations, and every table has row-level security enabled.

**Why:** a naming convention is a cheap, reviewable guardrail. It lets multiple projects coexist without anyone dropping someone else's table.

## 4. Read-only by default for customer databases

Customer datasource access never persists writes. Connections use read-only logins by default, statement timeouts and row caps, and queries run in transactions that cannot persist.

## What we would tell another small team

- Pick the **simplest payment path your customers already trust**, and write down when you will outgrow it.
- Prefer **fewer secrets** to better secret handling.
- Make the safe path **structural** (prefixes, RLS, read-only), not a matter of discipline.

*Questions about any of these choices? Reply and tell us what you would do differently.*
