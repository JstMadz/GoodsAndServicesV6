# Walkthrough

## 2026-12-02 — Clarification and bulletin rows follow the bid deadline only (branch `ra12009-fixes`)

- **Owner's report:** additional days on "Last Day of Clarification" moved it backwards, even before the pre-bid conference. Root cause: the two rows are counted back from the deadline, so their additional days moved them earlier with no floor; later is not allowed (IRR 51.5.1: at least 10 and 7 CD before the deadline, where they already start).
- **Fix:** these two rows take no additional days (the cell shows "—", as in ConsultingV6), their maximum column is 10 and 7, and totals leave them out. When a holiday cluster pulls both to the same day, the clarifications close a working day before the bulletin. `script.js?v=` bumped.
- Same change as the Bidding Document Builder. **Verified:** run in Node, the same dates as the Bidding Document Builder, every row in order, for 2,190 schedules (every 2026 start × 6 sets of additional days, incl. days saved on these rows), 0 differences; the page loads with no errors.

## 2026-12-02 — Minimums in calendar days after the bid opening (branch `ra12009-fixes`)

- **Owner's report:** post-qualification seemed to use its maximum, so additional days were no use. Root cause: evaluation, post-qualification, award, signing, approval and NTP counted working days (3, 5, 3, 5, 3, 1) and showed min + 2 as the maximum; 5 working days always span 7 calendar days, so post-qualification always showed its "maximum" 7.
- **Fix:** from the bid opening on, each activity is at least 1 calendar day after the one before, moved to the next working day; additional days are calendar days, up to the RA 12009 maximum shown in the Maximum days column (7, 45, 10, 10, 15, 3). `addWorking` removed (unused). Rules text updated, `script.js?v=` bumped.
- Same change as the Bidding Document Builder and ConsultingV6. **Verified:** this code run in Node gives the same dates as the Bidding Document Builder for 1,825 schedules (every 2026 start date × 5 sets of additional days, TUP non-working dates): 0 differences. Opening Dec 1, 2026 → evaluation Dec 2 → post-qualification Dec 3; evaluation takes at most 6 more days, post-qualification 46 (45 CD lands on a Saturday). The page loads with no errors.

## 2026-11-17 — The schedule stops at each RA 12009 maximum (branch `ra12009-fixes`)

- **Owner's direction:** the scheduler is dynamic up to each legal maximum and strict at it. Periods count calendar days, weekends and holidays included. When a maximum is reached, the additional days stop, with a short note citing the section. IRR 63.8: post-qualification takes 12 CD, and the HoPE may extend it to 45 CD in all; IRR 66.5: 10 CD.
- **Root cause:** additional days went up to 3,650 and a broken period only showed in the RA 12009 checks. The working-day defaults could cross a holiday cluster (e.g. a 2026-09-21 conference broke IRR 66.5). IRR 63.8 was checked at 12 CD.
- **Fix:**
  - `MAX_PERIODS`: one table of the maximums by activity index, with `lastAllowed` (IRR 67.3 moves a last day off to the next working day).
  - `computeSchedule` holds every computed date to it.
  - `extraLimit` finds the most additional days an activity can take. The box's `max` is set to it, a larger typed number is refused with "At the legal maximum: 10 CD (IRR 66.5), so at most 0 additional days.", and the row shows the note when it is at the limit.
  - IRR 63.8 now warns past 45 CD, and an information line says past 12 CD needs the HoPE's extension.
- Same rules and dates as the Bidding Document Builder (1d1b4a3).
- **Verified headless in Chromium:**
  - 1,464 schedules (every 2026 start date × 4 sets of additional days, with the TUP non-working dates) give the same dates as the Bidding Document Builder, with 0 differences;
  - the 2026-09-21 schedule is within every period;
  - Contract Signing shows the limit note, and 9 typed days are refused;
  - 8 more days of post-qualification show the 63.8 note.
  - No page errors. `script.js?v=` bumped.

## 2026-11-16 — A schedule can start at the posting (branch `ra12009-fixes`)

- Step 2 has **Schedule starts at: Conference / Posting**. With Posting, the date field becomes "Posting of the Invitation to Bid", the conference row is left out, and the usual periods run from the posting: pre-bid at least 7 CD after (IRR 51.2), deadline 12 CD after the pre-bid (51.2), clarification 10 CD and bulletin 7 CD before the deadline (51.5.1), then working days. The RA 12009 checks read rows by activity, so they run the same.
- Same option as the Bidding Document Builder (305e07f), so a posting-start schedule exported here imports there correctly: each project saves `startActivity: 1` and its `preprocDate` is then the posting date (the contract bidDocsBuilder already reads). Older saved projects load as Conference.
- Switching keeps the posting date: to Posting, the field takes the posting date the conference gave; back to Conference, the conference goes 3 CD before the posting, on the previous working day. The anchor row has no additional days.
- CSV: "Pre-procurement Conference Date" is now "Anchor Date", plus a "Starting Activity" column. The sheet header shows "Starting activity" when it is the posting. `script.js?v=` and `style.css?v=` bumped.
- Verified headless in Chromium: for every working day of 2026 with extra days, starting at the posting gives the same rows and dates as starting at the conference minus its row (261 dates, 0 differences); a Dec 4, 2026 posting gives the same dates as the Bidding Document Builder; the JSON export imports there with start 1 and no conference date; the form fits at 390 px; PDF on A4 and Folio is one page per schedule. No page errors.

## 2026-11-15 — RA 12009 Sec. 66: contract approval and Notice to Proceed (branch `ra12009-fixes`)

- Same fix as the Bidding Document Builder (d277b59), by the three-apps rule. The IRR sets no period for these two activities, but **RA 12009 Sec. 66** does: the approving authority acts within 15 CD of receipt of the contract, and the NTP is issued within 3 CD of the approval (checked against the GPPB IRR of RA 12009, 1st Edition, March 30, 2026).
- Root cause: the NTP was 2 working days after approval, which is 4 CD whenever approval falls on a Thursday or Friday, past the 3 CD limit. It is now 1 working day (maximum column 3), which always fits because IRR 67.3 moves a limit that ends on a day off to the next working day.
- Two new on-screen checks (RA 12009 Sec. 66): approval within 15 CD of signing, NTP within 3 CD of approval. `script.js?v=` bumped.
- Verified headless in Chromium: start Oct 22, 2026 gives approval Fri Dec 11 and NTP Mon Dec 14, the same as the Bidding Document Builder, with no findings; adding 2 days to the NTP shows the new Sec. 66 note. No page errors.
- Note for the record: 45 CD (IRR 54.5) is a maximum from the last day of posting to the bid deadline, not a minimum; the 2026 IRR has no minimum total for the process.

## 2026-11-01 — Security headers and a CSP

- `_headers` (Netlify, goodsscheduler.netlify.app): CSP, X-Frame-Options DENY, nosniff, Referrer-Policy, HSTS, Permissions-Policy. The CSP allows this site and html2pdf.js from cdnjs only.
- The same CSP as a `<meta>` tag in `index.html` for the GitHub Pages copy (Pages can't send headers or `frame-ancestors`).
- The logo's inline `onerror="this.hidden = true"` would be blocked; the same fallback now lives at the end of `script.js` (and catches an image that failed before the script ran). `script.js?v=` bumped.
- Verified in Chrome with the headers and with the `<meta>` policy alone: two projects scheduled, a holiday marked, CSV, JSON, holiday file, PDF (1 MB, two schedules) and Print all work; 0 CSP violations, 0 page errors. With the logo returning 404 it is hidden.

## 2026-10-26 — RA 12009 checks under each schedule (branch `ra12009-fixes`)

- Each schedule card now lists the RA 12009 IRR periods it breaks, on screen only (hidden in print and the PDF): pre-bid at least 7 CD after posting and 12 CD before the deadline (51.2), clarification 10 CD / bulletin 7 CD (51.5.1), at most 45 CD from the last day of posting to the deadline (54.5; Infrastructure 50/65 CD noted), evaluation within 7 CD (61.2.5), post-qualification within 12 CD (63.8), award within 10 CD of the resolution (66.2) and 60 CD of the opening (67.1), signing within 10 CD of the Notice of Award (66.5). Below PhP 3M it notes that the pre-bid conference is optional (51.1). A period ending on a non-working day runs to the next working day (67.3). Checked against the GPPB copy of the IRR.
- The rules text said clarification is "9" days before the deadline; it is 10 since the 2026-10-25 fix. The sheet's header now says "RA 12009 and its IRR".
- Dates are unchanged (checked in Chrome before and after). These are the same checks as the Bidding Document Builder, which now has this scheduler built in; fixes made there are made here too.

## 2026-10-25 — Clarification deadline follows RA 12009 IRR 51.5.1

- "Last Day of Clarification from Bidders" moved from 9 to 10 calendar days before the bid deadline (then back to the previous working day). IRR 51.5.1 requires requests for clarification at least 10 CD before the deadline. With the 2026 holidays, the Internet Provider schedule had Nov 10 for a Nov 19 deadline (9 CD); it now gives Nov 9.
- Checked Infrastructure against RA 12009: posting (50.3.1), pre-bid (51.2), clarification/bulletin (51.5.1), evaluation (61.2.5, 61.7) and post-qualification (63.8) are the same as Goods. Only the maximum period from last posting day to bid submission differs (54.5: Goods 45 CD; Infrastructure 50 CD up to PhP 50M, 65 CD above), so this scheduler serves Goods, Services and Infrastructure.

## 2026-10-21 — One page per schedule in PDF and print
- Print: removed the 14mm bottom margin and `break-after: page` that pushed content onto blank sheets; replaced the named `@page a4/folio` rules with one `@page` injected from the paper-size select; schedules taller than the printable area are scaled with `zoom` so each stays on one sheet (`fitSchedulesToPage` in script.js).
- PDF: each schedule is rendered to its own canvas, padded to the page aspect ratio, and added as exactly one page, so html2pdf no longer slices a schedule across two pages.
- Verified headless (3 projects): PDF and print both produce 3 pages on A4 and Folio, no blank pages.
