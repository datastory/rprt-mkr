from datetime import datetime, timezone

from reportbot.reports import (
    DriveFile, classify, parse_time, pick_source, report_name,
)


def f(id_, name, created):
    return DriveFile(id_, name, datetime.fromisoformat(created).replace(tzinfo=timezone.utc))


NOW = datetime(2027, 12, 7, 11, tzinfo=timezone.utc)


def test_name_and_week():
    assert report_name(5) == "Report_SR_05.docx"
    assert f("1", "Report_SR_49.docx", "2026-12-01").week == 49
    assert f("1", "Report_SR_5.docx", "2026-12-01").week == 5
    assert f("1", "notes.docx", "2026-12-01").week is None


def test_parse_time():
    assert parse_time("2026-12-08T11:00:03.123Z").tzinfo is not None


def test_same_week_last_year_is_stale_not_current():
    old = f("old", "Report_SR_49.docx", "2026-12-02")
    current, stale = classify([old], 49, NOW)
    assert current is None and stale == [old]


def test_this_years_file_is_current():
    new = f("new", "Report_SR_49.docx", "2027-12-07")
    old = f("old", "Report_SR_49.docx", "2026-12-02")
    current, stale = classify([old, new], 49, NOW)
    assert current == new and stale == [old]


def test_source_is_newest_non_stale():
    old49 = f("a", "Report_SR_49.docx", "2026-12-02")
    last = f("b", "Report_SR_48.docx", "2027-11-30")
    other = f("c", "readme.docx", "2027-12-01")
    _, stale = classify([old49, last, other], 49, NOW)
    assert pick_source([old49, last, other], stale) == last


def test_source_falls_back_to_stale_if_only_option():
    old49 = f("a", "Report_SR_49.docx", "2026-12-02")
    _, stale = classify([old49], 49, NOW)
    assert pick_source([old49], stale) == old49
