# Setup (one time, ~20 minutes)

The automation acts as **your own Google account**, so the copied reports are
owned by you. This needs an OAuth client and a refresh token.

## 1. Google Cloud project and OAuth client

1. Open <https://console.cloud.google.com/> and create a project (e.g. `report-bot`).
2. **APIs & Services → Library**: enable **Google Drive API** and **Gmail API**.
3. **APIs & Services → OAuth consent screen** (or *Google Auth Platform*):
   - User type **External**, fill in app name and your e-mail.
   - Add yourself as a **test user**.
   - Click **Publish app** so the status is **In production**.
     (In *Testing* mode Google expires the refresh token after 7 days and the
     jobs would stop working. An unverified app is fine for personal use; you
     will only see an "unverified app" warning once, when you consent.)
4. **APIs & Services → Credentials → Create credentials → OAuth client ID**,
   type **Desktop app**. Download the JSON file (`client_secret_….json`).
   Keep it out of the repo (it is git-ignored).

## 2. Get the refresh token (on your computer)

```bash
pip install -r requirements.txt
python -m reportbot.get_refresh_token path/to/client_secret.json
```

A browser opens; sign in with the Google account that owns the Drive folder and
allow Drive + "send email" access. The script prints three values.

## 3. Drive folder

1. Create one Drive folder for all reports (and put the current report in it
   as `Report_SR_NN.docx`, e.g. `Report_SR_49.docx`).
2. Share the folder with your coworkers as **Editor**.
3. Open the folder; the ID is the last part of the URL:
   `https://drive.google.com/drive/folders/<THIS_IS_THE_ID>`.

The job creates the `Archiv` subfolder itself when it first needs it.

## 4. GitHub secrets and variables (private repo!)

Repository **Settings → Secrets and variables → Actions**:

| Kind | Name | Value |
|---|---|---|
| Secret | `GOOGLE_CLIENT_ID` | printed in step 2 |
| Secret | `GOOGLE_CLIENT_SECRET` | printed in step 2 |
| Secret | `GOOGLE_REFRESH_TOKEN` | printed in step 2 |
| Variable | `DRIVE_FOLDER_ID` | folder ID from step 3 |
| Variable | `REPORT_RECIPIENT` | `jan.cibulka@rozhlas.cz` |

Use a **private** repository: GitHub disables scheduled workflows in public
repos after 60 days without activity.

## 5. Test before relying on it

**Actions → Create weekly report → Run workflow**, tick **Dry run**. The log
shows which file would be copied and the updated header; nothing is changed.
Do the same for **Send weekly report**. Then run each once for real with a
test folder if you want to see the result.

The `date` input pretends today is another day, e.g. `2026-12-08`.

## Schedule

| Workflow | When (UTC) | File |
|---|---|---|
| Create weekly report | Tuesday 11:00 | `.github/workflows/create-report.yml` |
| Send weekly report | Thursday 13:00 | `.github/workflows/send-report.yml` |

GitHub may start scheduled runs up to ~30 minutes late. If a run fails GitHub
e-mails you (the person who last edited the workflow).
