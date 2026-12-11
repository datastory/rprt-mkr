# rprt-mkr – weekly report automation

* **Tuesday 11:00 UTC** – copies the newest `Report_SR_NN.docx` in a Google Drive
  folder to `Report_SR_<ISO week>.docx` and updates the week number and the
  Mon–Fri date range in its header.
* **Thursday 13:00 UTC** – makes the report viewable by anyone with the link and
  e-mails the link (text in `email_body.txt`) to the recipient.

Rules worth knowing:

* Week numbers are ISO weeks, zero-padded in the file name (`Report_SR_05.docx`).
* The week/dates come from the run date, not from the old report, so a skipped
  week cannot cause drift.
* The job is idempotent: if this week's report already exists, Tuesday does nothing.
* A same-numbered file from a previous year (>300 days old) is moved to `Archiv`.
* If Thursday finds no report for the current week it fails and sends nothing.
* If the header text `TÝDENNÍ REPORT: NN. týden` / `Období: D. – D. M.` is not
  found, the job fails instead of publishing a wrong file.

Setup: see [SETUP.md](SETUP.md). Tests: `pip install -r requirements-dev.txt && pytest`.
