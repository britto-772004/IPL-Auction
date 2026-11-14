from backend.core.constants import CRORE, LAKH


def _trim(value: str) -> str:
    return value.rstrip("0").rstrip(".") if "." in value else value


def format_inr(amount: int) -> str:
    if amount >= CRORE:
        return f"₹{_trim(f'{amount / CRORE:.2f}')} Cr"
    if amount >= LAKH:
        return f"₹{_trim(f'{amount / LAKH:.2f}')} L"
    return f"₹{amount:,}"
