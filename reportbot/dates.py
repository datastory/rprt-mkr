"""Week/date helpers. Pure functions, no I/O."""
from datetime import date, timedelta


def week_monday(day: date) -> date:
    """Monday of the (Mon-Sun) week containing `day`."""
    return day - timedelta(days=day.weekday())


def iso_week(monday: date) -> int:
    """ISO week number of the week that starts on `monday`."""
    return monday.isocalendar().week


def format_range(monday: date) -> str:
    """Monday-Friday range in the report's style.

    Same month:  '7. – 11. 12.'
    Month change: '30. 11. – 4. 12.'
    """
    friday = monday + timedelta(days=4)
    if monday.month == friday.month:
        return f"{monday.day}. – {friday.day}. {friday.month}."
    return f"{monday.day}. {monday.month}. – {friday.day}. {friday.month}."
