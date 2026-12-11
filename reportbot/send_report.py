"""Thursday job: share this week's report and email the link."""
import logging
from pathlib import Path

from . import google_client as g
from .cli import parse_args
from .dates import iso_week, week_monday
from .reports import classify, report_name

log = logging.getLogger("send_report")
BODY_FILE = Path(__file__).resolve().parent.parent / "email_body.txt"
URL_PLACEHOLDER = "[URL_TO_REPORT]"


def main(argv=None) -> int:
    args, now = parse_args("Email the link to this week's report.", argv)
    week = iso_week(week_monday(now.date()))
    name = report_name(week)
    log.info("Looking for %s%s", name, " [dry run]" if args.dry_run else "")

    recipient = g.require_env("REPORT_RECIPIENT")
    drive = g.drive_service()
    current, _ = classify(g.list_files(drive, g.require_env("DRIVE_FOLDER_ID")), week, now)
    if current is None:
        log.error("%s not found in the folder - nothing sent.", name)
        return 1

    template = BODY_FILE.read_text(encoding="utf-8")
    if URL_PLACEHOLDER not in template:
        log.error("%s is missing in %s", URL_PLACEHOLDER, BODY_FILE.name)
        return 1
    subject = f"Report SR – {week}. týden"

    if args.dry_run:
        log.info("Dry run: would share %s and mail '%s' to %s", current.name, subject, recipient)
        return 0

    link = g.ensure_anyone_can_view(drive, current.id)
    g.send_mail(g.gmail_service(), recipient, subject, template.replace(URL_PLACEHOLDER, link))
    log.info("Sent '%s' to %s with link %s", subject, recipient, link)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
