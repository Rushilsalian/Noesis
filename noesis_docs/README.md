# Noesis IP pack (India): patents, trade marks, copyright

> **CONFIDENTIAL. Do not commit to a public repo, publish, or paste into shared chats.** File 04 describes an unfiled invention. `github.com/Rushilsalian/Noesis` and `github.com/usenoesis/Noesis` are public.
>
> Prepared 29 December 2026 from a scan of the Noesis and GitQL code. Working draft for the founders and a registered patent agent / trade mark attorney. Not legal advice.

## Bottom line

| Right | What to file | Status |
|---|---|---|
| **Patent** | One provisional for **GitQL Hub mode** (capturing database schema changes as verifiable version history) | **File first.** Private code, only one high-level sentence is public |
| **Patent** | Lineage, Embed, Atlas and the Lab designs | **Not recommended in India.** Already published by you, and section 31 does not excuse it |
| **Trade mark** | `NOESIS` word mark, classes 9 and 42 | File after a clearance search. Other software companies use "Noesis" |
| **Trade mark** | `GitQL` | **Do not file. Rename.** Git's policy bars "Git" as a syllable in product names, and another GitQL already exists |
| **Copyright** | GitQL, Lineage, Embed, web apps, logo | Exists automatically. Registration is optional evidence |

## Do these in order

1. **Freeze disclosure of Hub mode.** No blog, demo, public commit, or beta without an NDA until the provisional is filed.
2. **Correct the GitQL beta wording on the website.** It says beta users are being onboarded, but nobody outside has received it (file 01, section 5).
3. **Sign the founders' IP agreement and the patent assignment** (file 08). Adnan Mangaonkar is the sole inventor, so Rushil Salian needs an assignment to be a co-applicant.
4. **Have a patent agent review file 04, then file it.** Official fee: Rs 1,600.
5. **Rename GitQL**, then clear and file `NOESIS`.
6. **Register copyright** for GitQL, only after step 4. The Copyright Office requires unredacted source pages.
7. **Diarise** the 12-month complete-specification deadline. It cannot be missed: the application is deemed abandoned.

## Files by category

File numbers are kept, so "file 04" always means `04-...md`.

### 1-overview
| File | Contents |
|---|---|
| [01 Context and disclosure audit](1-overview/01-ip-context-and-disclosure-audit.md) | What Noesis owns, what is public, founder statements |
| [07 Costs and deadlines](1-overview/07-costs-and-deadlines.md) | Budget and calendar |
| [09 Sources and open points](1-overview/09-sources-and-open-points.md) | Sources, and what was not verified |
| [Fee summary](1-overview/fee-summary.md) | Trade mark and copyright fees |
| [Public disclosure log](1-overview/public-disclosure-log.md) | What became public, and when |

### 2-patents
| File | Contents |
|---|---|
| [02 Patent candidates](2-patents/02-patent-candidates.md) | Every candidate, ranked |
| [03 Filing guide](2-patents/03-patent-filing-guide-india.md) | Forms, formats, fees, deadlines |
| [**04 Draft provisional**](2-patents/04-draft-provisional-hub-mode.md) | Hub mode Form 2 draft. **Confidential** |
| `law/`, `fees/` | Act and Rules text, official fee schedule, source PDFs |
| [Prior art](2-patents/prior-art/prior-art-findings.md) | Similar patents and products |
| `evidence/` | Hub mode commits and file hashes |
| `design-documents/` | Copies of the GitQL design documents. **Confidential** |

### 3-trademark
| File | Contents |
|---|---|
| [05 Trade mark guide](3-trademark/05-trademark-guide-and-drafts.md) | Marks, classes, TM-A draft |
| [Name findings](3-trademark/research/name-findings.md) | Name conflicts, search record table |
| [Git trademark policy](3-trademark/research/git-trademark-policy.md) | Why GitQL needs a new name |
| `brand-documents/` | Brand architecture, logo, product briefs |

### 4-copyright
| File | Contents |
|---|---|
| [06 Copyright guide](4-copyright/06-copyright-guide-and-drafts.md) | Works list and Form XIV drafts |
| `law/` | Copyright Rules chapter XIII, Form XIV |
| `licences/` | Current GitQL, Lineage CLI and Embed SDK licences |

### 5-agreements
| File | Contents |
|---|---|
| [08 Founder ownership and templates](5-agreements/08-founder-ownership-and-templates.md) | Founders' agreement, patent assignment, invention record, NOC, NDA |

### Noesis project documents

Inside each folder, files keep their original path from the project.

| Folder | Files | Contents |
|---|---|---|
| `6-product-docs` | 23 | Overview, purpose, product briefs, brand documents |
| `7-technical-docs` | 60 | Architecture, feature specs, design, runbooks, tool and package READMEs, licences |
| `8-progress-and-handoffs` | 23 | Phase handoffs, execution plan, manual to-do list |
| `9-marketing-and-content` | 256 | Blogs, case studies, SEO, Instagram, scripts, website content |
| `10-ai-workflow` | 31 | CLAUDE.md, agents, commands, phase prompts |
| `11-data-and-research` | 10 | Research notes, House Price Index file, Atlas data documents |

Third-party AI skill files (57) were left out.

**Where the originals are:** project documents were moved here from the Noesis repo on 29 December 2026. Folders 6 to 11 also hold **copies** of files that must stay in the repo because builds or tools read them: website content, package READMEs and licences, test data, `README.md`, `CLAUDE.md`, and `.claude/` agents and commands. Edit those in the repo, not here. GitQL documents are copies too.

## Corrections to the earlier summary

| Earlier statement | More accurate |
|---|---|
| A provisional "protects" the idea | It secures a **date** for what it describes. You cannot sue until a patent is granted (s.11A(7)) |
| Keeps the idea completely confidential | Applications are published after the prescribed period (18 months). One abandoned for want of a complete specification is not published (s.11A(3)(b)) |
| Expedited examination is available to small entities, startups and female applicants | Correct, but **two individuals do not qualify merely as individuals**. All applicants must be natural persons and at least one female, or you need startup / small-entity status (r.24C) |
| Request examination within 31 months | Correct, counted from the **earliest** date, which is the provisional's filing date (r.24B) |
| Keep it unpublished until filing | Correct, and for most Noesis products **this has already been missed** |
