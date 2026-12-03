# RBI House Price Index, Mumbai (city context line)

Status: **empty (header only)**. No values have been entered, because no official RBI document
that states the Mumbai index values could be retrieved reliably (2026-12-03).

## What was checked
- RBI press releases page (https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx) lists
  "All-India House Price Index for Q2:2026-27" (press release 2026-2027/1601, 30 Nov 2026,
  https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=64079). Base year 2022-23 = 100,
  eighteen cities including Mumbai and Thane. The page text gives only the All-India figure
  (120.50); the city-wise values are inside charts (images), not text.
- The press release PDF on rbidocs.rbi.org.in answered with a bot-challenge HTML page instead of
  a PDF; it was not circumvented.
- City-wise time series are published on the RBI DBIE portal (Statistics > Real Sector >
  Prices & Wages). The DBIE download terms are unverified (spec section 2), so DBIE is not used.
- Third-party mirrors are not used.

## How to fill it (manual, quarterly)
1. Open the RBI press release for the quarter and read the Mumbai value from the official
   table or chart data in the PDF (open it in a browser; or use a DBIE export once its terms
   are recorded in `noesis_atlas_sources`).
2. Append one row per quarter to `mumbai.csv`, values exactly as published:
   `city,quarter_start,index_value,base_period,published_label`
   e.g. `Mumbai,2026-07-01,<value as published>,2022-23=100,Q2:2026-27`
   (`quarter_start` is the first day of the calendar quarter; RBI's Q2 of the financial year is
   July-September. `index_value` has at most 2 decimals.)
3. Record the exact source URL and table in this README, then run `pnpm atlas:load-hpi`.

Attribution (rendered verbatim): "Source: Reserve Bank of India, House Price Index (Mumbai).
Reproduced without modification."
