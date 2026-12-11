"""Tuesday job: create this week's report from the newest existing one."""
import logging

from . import google_client as g
from .cli import parse_args
from .dates import format_range, iso_week, week_monday
from .docx_header import update_report_docx
from .reports import classify, pick_source, report_name

log = logging.getLogger("create_report")


def main(argv=None) -> int:
    args, now = parse_args("Create this week's report.", argv)
    monday = week_monday(now.date())
    week = iso_week(monday)
    name = report_name(week)
    log.info("Target: %s (week %d, %s)%s", name, week, format_range(monday),
             " [dry run]" if args.dry_run else "")

    folder = g.require_env("DRIVE_FOLDER_ID")
    drive = g.drive_service()
    files = g.list_files(drive, folder)

    current, stale = classify(files, week, now)
    if current:
        log.info("Already exists (created %s) - nothing to do.", current.created)
        return 0

    source = pick_source(files, stale)
    if source is None:
        log.error("No existing Report_SR_NN.docx found in the folder to copy from.")
        return 1
    log.info("Copying from: %s (created %s)", source.name, source.created)

    data, counts = update_report_docx(g.download(drive, source.id), week, monday)
    log.info("Header updated: %s", counts)

    if args.dry_run:
        log.info("Dry run: would archive %d old file(s) and upload %s", len(stale), name)
        return 0

    if stale:
        archive_id = g.archive_folder_id(drive, folder)
        for old in stale:
            log.info("Archiving last year's %s", old.name)
            g.move_to_archive(drive, folder, archive_id, old)

    created = g.upload_docx(drive, folder, name, data)
    log.info("Created %s: %s", created.name, created.link)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
