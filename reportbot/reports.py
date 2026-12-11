"""Pure logic for recognising and choosing report files. No I/O."""
import re
from dataclasses import dataclass
from datetime import datetime, timedelta

NAME_RE = re.compile(r"^Report_SR_(\d{1,2})\.docx$")
# Same week number reappears every year; a file older than this is "last year's".
STALE_AFTER = timedelta(days=300)


@dataclass(frozen=True)
class DriveFile:
    id: str
    name: str
    created: datetime  # timezone-aware
    link: str = ""

    @property
    def week(self) -> int | None:
        m = NAME_RE.match(self.name)
        return int(m.group(1)) if m else None


def report_name(week: int) -> str:
    return f"Report_SR_{week:02d}.docx"


def parse_time(value: str) -> datetime:
    """Drive RFC 3339 timestamp ('2026-12-08T11:00:03.123Z') -> aware datetime."""
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def only_reports(files):
    return [f for f in files if f.week is not None]


def newest(files):
    return max(files, key=lambda f: f.created, default=None)


def classify(files, week: int, now: datetime):
    """Split report files with the given week number into (current, stale).

    current: newest one created within STALE_AFTER (this year's), or None.
    stale:   same-week files from previous years, to be archived.
    """
    same_week = [f for f in only_reports(files) if f.week == week]
    fresh = [f for f in same_week if now - f.created < STALE_AFTER]
    stale = [f for f in same_week if now - f.created >= STALE_AFTER]
    return newest(fresh), stale


def pick_source(files, stale):
    """Newest report to copy from; stale files only if nothing else exists."""
    stale_ids = {f.id for f in stale}
    candidates = [f for f in only_reports(files) if f.id not in stale_ids]
    return newest(candidates) or newest(stale)
