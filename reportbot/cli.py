"""Shared command-line handling for both entrypoints."""
import argparse
import logging
import os
from datetime import date, datetime, timezone


def _truthy(value: str | None) -> bool:
    return (value or "").strip().lower() in {"1", "true", "yes"}


def parse_args(description: str, argv=None):
    parser = argparse.ArgumentParser(description=description)
    parser.add_argument(
        "--dry-run",
        action="store_true",
        default=_truthy(os.environ.get("DRY_RUN")),
        help="read and validate everything, but write/send nothing",
    )
    parser.add_argument(
        "--date",
        type=date.fromisoformat,
        default=(
            date.fromisoformat(os.environ["REPORT_DATE"])
            if os.environ.get("REPORT_DATE", "").strip()
            else None
        ),
        help="pretend today is this date (YYYY-MM-DD); default: today, UTC",
    )
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    now = datetime.now(timezone.utc)
    if args.date:
        now = datetime.combine(args.date, now.timetz())
    return args, now
