# rprt-mkr – weekly report automation (Google Apps Script)

* **Tuesday ~11:00 UTC** – copies the newest `Report_SR_NN` Google Doc in a Drive
  folder to `Report_SR_<week>` and updates the week number and the Mon–Fri
  date range in it.
* **Thursday ~13:00 UTC** – makes the report viewable by anyone with the link and
  e-mails the link (text in `apps-script/Config.gs`) to the recipient.

Rules worth knowing:

* Week 1 is the week of the first Monday of the year (7.–11. 12. 2026 = week 49), zero-padded in the file name (`Report_SR_05`).
* Week and dates come from the run date, not the old report, so a skipped week
  cannot cause drift. Across a month change: `30. 11. – 4. 12.`.
* Idempotent: if this week's report exists, Tuesday does nothing; Thursday never
  mails twice for the same week.
* A same-numbered file from a previous year (>300 days old) is moved to `Archiv`.
* If the header lines `TÝDENNÍ REPORT: NN. týden` / `Období: D. – D. M.` are not
  found, the new copy is deleted and you get an e-mail instead of a wrong report.
* Thursday with no report for the current week sends nothing and e-mails you.

Layout: `apps-script/` is the code you paste into script.google.com
(`Logic.gs` is pure logic, `Code.gs` the Google-facing parts). `tests/` run the
same files in Node against fakes of Drive/Docs/Mail: `npm test`.

Setup: see [SETUP.md](SETUP.md).
