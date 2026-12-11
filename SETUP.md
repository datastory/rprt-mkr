# Setup (one time, ~10 minutes)

Everything runs inside your Google account (Apps Script). No Google Cloud
project, no GitHub secrets, no tokens.

## 1. Drive folder and the first report

1. Create one Drive folder for all reports. Share it with your coworkers as **Editor**.
2. Convert your latest report to a Google Doc: open the `.docx` in Drive with
   *Google Docs*, then **File → Save as Google Docs**. Check the formatting.
3. Rename the Google Doc to `Report_SR_NN` (e.g. `Report_SR_49`) and move it
   into the folder. (`Report_SR_49.docx` as a name also works.)
4. Make sure it contains these two lines (any week/date values):
   `TÝDENNÍ REPORT: 49. týden` and `Období: 14. – 18. 12.`
5. Copy the folder ID from the URL: `https://drive.google.com/drive/folders/<THIS_IS_THE_ID>`.

## 2. Create the script

1. Go to <https://script.google.com> → **New project**. Name it e.g. `Weekly report`.
2. Create three script files (**+ → Script**) named `Config`, `Logic`, `Code`
   and paste in the contents of `apps-script/Config.gs`, `Logic.gs`, `Code.gs`
   (replace the default `Code.gs` content).
3. **Project Settings** (gear) → tick **Show "appsscript.json" manifest file in
   editor**, open it and paste `apps-script/appsscript.json` (sets time zone UTC).
4. In `Config`, set `FOLDER_ID` to the folder ID from step 1.5.

## 3. Test (nothing is changed or sent)

In the editor, pick `createWeeklyReportDryRun` in the function dropdown and
press **Run**. The first run asks for permission (Drive, Docs, send e-mail);
Google shows an "unverified app" warning because it is your own script:
**Advanced → Go to Weekly report (unsafe) → Allow**.
Open **Execution log**: it should list the source report and say the header
lines were found. Then run `sendWeeklyReportDryRun` the same way (it fails
with "not found" until this week's report exists, which is correct).

Optional full rehearsal: set `TEST_DATE: '2026-12-08'` in `Config`, run
`createWeeklyReport`, look at the new doc in the folder, delete it, then set
`TEST_DATE` back to `''`.

## 4. Switch on the schedule

Run `installTriggers` once. It creates:

| Job | When | Function |
|---|---|---|
| Create report | Tuesday ~11:00 UTC | `createWeeklyReport` |
| E-mail link | Thursday ~13:00 UTC | `sendWeeklyReport` |

Google runs time-based triggers within about ±15 minutes of the chosen time.
Check them under **Triggers** (clock icon).

## Failures

If either job fails (e.g. the header text was not found, or no report exists on
Thursday) you get an e-mail with the error, and nothing is sent to Jan.
`sendWeeklyReportAgain` re-sends the mail; the normal job never sends twice for
the same week.

## Updating the script later

Edit the files in the Apps Script editor (and keep this repo in sync). If you
change the e-mail text, edit `EMAIL_BODY` in `Config`.
