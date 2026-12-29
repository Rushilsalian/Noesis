# 01. IP context and disclosure audit

## 1. Business context

- **Noesis** ("Clarity, built.") builds tools for the databases teams already run.
- **Core products:** Lineage (live), Embed (live), GitQL (beta).
- **Noesis Lab:** Atlas (research preview), Nook (prototype), Terra, Patchwire, Tandem (design stage).
- **Applicants:** the founding partners as natural persons. No company, LLP or registered firm.

## 2. What the scan found

| Asset | Public? | Evidence | First date found |
|---|---|---|---|
| Noesis monorepo (Lineage, Embed, Atlas, sites, specs) | **Public** | GitHub, two public copies | Repo created 2026-12-01 |
| `noesis-embed` on npm | **Public** | npm registry | 2026-12-03 |
| `noesis-lineage` on PyPI | **Public** | PyPI 0.1.0 | 2026-12-10 |
| Terra, Nook, Tandem, Patchwire repos, each with `docs/PRD.md` | **Public** | `github.com/usenoesis/Noesis-*` | 2026-12-09 |
| GitQL product page | **Public** | Commit `ebbd4d7` | 2026-12-04 |
| **GitQL source code** | **Private** | `v500nm/gitQL` | History starts 2026-11-19 |
| **GitQL Hub mode code and design** | **Private** | `internal/hub/` | 2026-11-24 |

A repo's creation date is not proof of when it became public. Treat the creation date as the disclosure date unless GitHub's audit log shows otherwise.

## 3. Why publication matters

An Indian patent needs novelty at the priority date. Section 31 excuses only:

- display at an exhibition **notified by the Central Government**, and publication or use resulting from it; and
- a paper read before, or published by, a **learned society**;

and only if you apply within 12 months. **GitHub, PyPI, npm, a website or a product launch are not on that list.** Section 29(2) helps only where the matter was published **without** your consent. Form 31 therefore does not rescue Lineage, Embed or the Lab products.

**Outside India:** some countries, notably the US, have a wider 12-month grace period for an inventor's own disclosure. If a US filing on Lineage ever matters, ask a US attorney well before **1 December 2027**. Section 39 still applies first (file 03, section 7). Lineage is also Apache-2.0, which grants users a patent licence, so the commercial value would be limited.

## 4. What is already public about Hub mode

The website says Hub mode is "a restricted hub database on your server that captures DDL changes as they happen, including changes made outside the CLI, and stores them as tamper-evident Git history."

Assume that sentence is prior art against you. A broad claim to "capturing DDL into tamper-evident Git history" is therefore unsafe. No public description was found of the mechanisms in file 04: events used only as hints, state-derived commits, tree-equality suppression, reconciliation, the fault-isolated trigger and the log circuit breaker. The search covered the Noesis repo, not social media, talks or private demos.

The public page also mentions semantic diffs, three-way merges, dependency-ordered plans and drift detection.

## 5. Founder statements

Given by Adnan Mangaonkar on 29 December 2026:

| Question | Answer | Effect |
|---|---|---|
| Who conceived Hub mode? | **Adnan Mangaonkar** (`v500nm`). Matches the commit history | Sole inventor on Form 1 |
| Has anyone outside received GitQL or its design? | **No.** Only Adnan and Rushil Salian | No outside disclosure known, apart from the website text in section 4 |
| Any employer or client claim? | **No.** Both are independent developers for this product | No third-party assignment needed on these facts |

**Note:** the website says beta users are being onboarded in small groups. That does not match "nobody has received it" and could be quoted against you. Correct the wording, and keep the repo access list and any beta sign-up records as evidence.

Still to do:

- [ ] Confirm that Rushil did not contribute to the **inventive concept** of Hub mode. If Rushil did contribute, Rushil must be named as an inventor too.
- [ ] **AI assistance.** 75 of 118 GitQL commits across all branches credit an AI co-author. Complete the invention record in file 08 showing what Adnan conceived. AI cannot be named as inventor or author.
- [ ] Confirm legal names as on ID, nationality and residence.

## 6. Licence decision needed for GitQL

GitQL's private repo carries an **Apache-2.0** licence naming "GitQL Contributors". Distributing it on those terms gives recipients a patent licence for the contributed code. Decide before the next beta build:

| Option | Effect |
|---|---|
| Proprietary beta licence | Keeps full patent value |
| Open CLI, proprietary Hub | Adoption plus protection of the patentable part (**recommended**) |
| Apache-2.0 for everything | Patent is mostly defensive |
