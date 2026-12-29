# 06. Copyright guide and drafts

## 1. What it does

- Copyright arises **automatically** when an original work is created†. Registration is optional and mainly useful as evidence.
- It protects code, text and artwork as **expressed**, not the idea or method. Hub mode's method needs the patent.
- Software is registered as a **literary work**†.

## 2. Works to register

| # | Work | Type | Published? | First commit | Priority |
|---|---|---|---|---|---|
| 1 | GitQL (new name pending) | Literary, software | Unpublished | 2026-11-19 | High, **after the patent filing** |
| 2 | Noesis Lineage CLI | Literary, software | Published 2026-12-10 (PyPI) | 2026-12-02 | High |
| 3 | Embed: console, query engine, SDK | Literary, software | SDK published 2026-12-03 (npm) | 2026-12-01 | Medium |
| 4 | Lineage web app and viewer | Literary, software | Public | 2026-12-02 | Medium |
| 5 | Atlas app | Literary, software | Public code | 2026-12-01 | Low. Exclude OpenStreetMap data |
| 6 | Noesis logo | Artistic | Public | `[FILL]` | Medium |
| 7 | Site copy, guides, documentation | Literary | Public | 2026-12-03 | Low |

Exclude third-party material: open-source dependencies, icon sets, the `ui-ux-pro-max` skill (© Next Level Builder) and OpenStreetMap data (ODbL).

Lineage and the Embed SDK are Apache-2.0. You still own the copyright, but the licence already granted cannot be pulled back from people who received it.

## 3. Authorship

- **Founders own what they each wrote** unless there is a contract, employment or assignment saying otherwise†. Git history shows most Noesis commits by Rushil Salian and all GitQL commits by Adnan Mangaonkar (`v500nm`). Sign the assignment in file 08 so both own everything.
- **AI:** many commits credit Claude as co-author, and some list it as author. The Copyright Office reportedly refused an application on 31 August 2026 because it named an AI as author. Name **humans only**, but do not hide AI use if asked.
- Keep evidence of human contribution: specs, design decisions, reviews, edits.
- Purely AI-generated parts may have weak protection. Get advice before relying on them in a dispute.

## 4. Form XIV: what to file

| Document | Detail |
|---|---|
| Form XIV with Statement of Particulars and Statement of Further Particulars | One application per work |
| Fee | Rs 500 for a literary or artistic work; **Rs 2,000** if used or capable of use with goods or services. The official table has no separate software row |
| Source code | **At least the first 10 and last 10 pages, or all of it if under 20 pages, with no blocked-out or redacted parts** (r.70(5), as amended 30 March 2021). Object code is no longer required |
| NOC from each author | Original, if the applicant is not the author (r.70(3)) |
| NOC from publisher | If someone else published it |
| Artistic work used with goods | Trade Marks Registry search certificate, **Form TM-C, Rs 9,000**, that no identical or similar mark exists (r.70(6)), so do the NOESIS search first |
| Power of attorney | If an advocate files |

PDF under 10 MB for software. After filing you get a diary number, then a **30-day** wait for objections, then scrutiny. Sources conflict on the number of physical copies; follow the online portal.

> **GitQL warning:** deposited pages cannot be redacted. File the patent provisional first, and choose a page order in which the first and last 10 pages contain no secrets or keys.

## 5. Draft particulars: GitQL

| Field | Draft |
|---|---|
| Applicants | Adnan Mangaonkar and Rushil Salian (or Adnan alone, if no assignment is signed) |
| Interest | Owners (authors, and assignees under agreement dated `[FILL]`) |
| Class and description | Literary work: computer software |
| Title | `[FILL: new name]`, version `[FILL]` |
| Language | English; Go, SQL, TypeScript |
| Author: name, address, nationality | Adnan Mangaonkar, `[FILL]` |
| Published? | No |
| Other owners or licensees | `[FILL: state the licence, if any]` |
| Original? | Yes, except listed third-party components |

> *Description:* Command-line and server software that records, compares, merges and deploys relational database schemas across PostgreSQL, MySQL, SQL Server and Oracle.

## 6. Draft particulars: Noesis Lineage

| Field | Draft |
|---|---|
| Title | Noesis Lineage, version 0.3.0 |
| Language | English; Python, SQL |
| Year and country of first publication | 2026, `[FILL: confirm India]` |
| Licence | Apache License 2.0 |

> *Description:* Command-line software that analyses database definitions and generates a map of dependencies between tables, views, procedures and columns.

## 7. Do now, free

- The Noesis root repo has **no licence file**. All rights are reserved by default, but the site calls the products open source. State clearly which folders are Apache-2.0 and which are proprietary.
- Fill the blank copyright line in the Apache licence files.
- Add a notice: `© 2026 [founder names], trading as Noesis. All rights reserved.`
- Keep signed release tags and dated backups as evidence.

† General knowledge; confirm with the attorney.
