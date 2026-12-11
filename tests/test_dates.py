from datetime import date

from reportbot.dates import format_range, iso_week, week_monday


def test_monday_from_any_weekday():
    assert week_monday(date(2026, 12, 8)) == date(2026, 12, 7)  # Tuesday
    assert week_monday(date(2026, 12, 11)) == date(2026, 12, 7)  # Friday
    assert week_monday(date(2026, 12, 7)) == date(2026, 12, 7)  # Monday itself


def test_iso_week():
    assert iso_week(date(2026, 12, 7)) == 50
    assert iso_week(date(2025, 12, 29)) == 1  # belongs to week 1 of 2026
    assert iso_week(date(2026, 12, 28)) == 53


def test_range_same_month():
    assert format_range(date(2026, 12, 7)) == "7. – 11. 12."


def test_range_month_boundary():
    assert format_range(date(2026, 11, 30)) == "30. 11. – 4. 12."


def test_range_year_boundary():
    assert format_range(date(2026, 12, 28)) == "28. 12. – 1. 1."
