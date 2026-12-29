# Outreach and onboarding

Goal: 10 good messages a day, five days a week. Quality matters more than volume. Send by hand.

## Find Embed prospects (100 in week 1)

Sources: LinkedIn (founder or CTO, India, 5 to 50 people), Capterra India and G2 category pages, SaaSBoomi and Headstart member lists, app marketplaces such as Tally and Zoho partners.

Verticals, in this order: clinic software, school ERP, logistics, HR and payroll, retail and POS.

Keep a prospect only if you can fill in the **signal** column with something you saw yourself.

| Company | Person | Vertical | Signal (seen where) | Channel | Sent | Reply | Next step |
|---|---|---|---|---|---|---|---|

Good signals: "export to Excel" in their help pages; a review that asks for better reports; a job post for dashboards; a reports page with only tables.

Store this list outside the repo. It holds personal contact details.

## Embed messages

**1. First message (under 80 words)**

> Hi {name}, I saw that {product} {signal, for example: exports reports to Excel, and a reviewer asked for charts}.
>
> I make Embed, which puts dashboards inside SaaS products, with each customer seeing only their own data. It connects read-only and drops in as a React component.
>
> If reports are on your list, I will build the first dashboard with you in your staging app, free. If not, no problem.
>
> Is this something you are working on this quarter?

**2. After 4 days**

> Hi {name}, one useful thing whether or not you use Embed: a ten-minute test for whether one customer can see another's numbers in your reports. https://www.usenoesis.dev/guides/multi-tenant-analytics-mistakes

**3. After 10 days, then stop**

> Last note from me. If reporting comes up later, the free plan is here: https://www.usenoesis.dev/products/embed. Who else on your team looks after reports?

## Lineage messages

**To consultants and DBA leads**

> Hi {name}, you work on {SQL Server migrations, from their profile}. I make an open-source CLI that maps tables, views and procedures down to column level. It runs on your machine and uploads nothing.
>
> Would you try it on a real database and tell me what it gets wrong? I will fix parser problems you report and spend 45 minutes going through the map with you.

Consultants matter most: each one brings several databases and can add the report to their own deliverable.

## Rules

- One person per company at a time. Stop after three messages or any "no".
- Email: use your real name and business address, and include a way to opt out. Check the local rules before emailing people outside India.
- Never claim customers, results or savings we do not have.

## Discovery call, 25 minutes

1. What did your customers last ask for in reports? What did you do?
2. How do you build a report today? Who does it, and how long does it take?
3. How is tenant data separated? Is there a tenant column on every table?
4. What happens if you do nothing for six months?
5. Who decides, and what would they need to see?
6. If the first dashboard works in staging, what stops you going live?

End with a date for the pilot, or a clear no.

## Embed pilot, 14 days

**Success is agreed on day 0:** one named dashboard, seen by one real customer, by day 14.

| Day | Us | Them |
|---|---|---|
| 0 | Agree the dashboard, success measure and plan price in writing | Name one developer |
| 1 | Send the read-only login script and network details | Create a read-only login on staging or a replica |
| 2 | Connect together on a call. Model 2 or 3 datasets with a tenant column | Confirm the numbers match a known report |
| 4 | Build the dashboard together | Add the token route and component |
| 6 | Run the two-tenant isolation test with them | Try to break it |
| 8 | Theme it to match | Release to one friendly customer |
| 11 | Check errors, load time and usage | Collect that customer's reaction |
| 14 | Review against day 0. Ask for the upgrade | Choose a plan, or say what is missing |

**Upgrade line:** "It does what we agreed on day 0. Starter removes our badge and covers 10 dashboards. Shall I set it up today?"

UPI payment is approved by hand, so tell them how long approval takes and keep to it.

## Lineage onboarding, first hour

1. Run the scan themselves, with a read-only login.
2. Open the map and find the table they worry about most.
3. Run `impact` on one column they want to change.
4. Look at the `partial` and `failed` modules together.
5. If they want history, sharing or compare across a team, show the hosted app. If not, ask for a GitHub star and an introduction.

## After they pay

- Day 7: is every invited person using it? Fix one thing.
- Day 30: ask what they would miss. Ask for a public story, with written permission.
- Day 45: ask for one introduction by name.
- Warning signs: no new dashboard in 30 days, or viewers falling two weeks running. Call them.
