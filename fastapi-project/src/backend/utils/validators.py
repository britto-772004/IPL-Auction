import re
from decimal import Decimal, InvalidOperation

from backend.core.constants import CRORE, LAKH

HOME_COUNTRY = "India"

COUNTRIES: tuple[str, ...] = (
    "India",
    "Afghanistan",
    "Australia",
    "Bangladesh",
    "Canada",
    "England",
    "Germany",
    "Hong Kong",
    "Ireland",
    "Italy",
    "Kenya",
    "Namibia",
    "Nepal",
    "Netherlands",
    "New Zealand",
    "Oman",
    "Pakistan",
    "Papua New Guinea",
    "Scotland",
    "Singapore",
    "South Africa",
    "Sri Lanka",
    "Uganda",
    "United Arab Emirates",
    "United States",
    "West Indies",
    "Zimbabwe",
)

_COUNTRY_ALIASES = {
    "uae": "United Arab Emirates",
    "usa": "United States",
    "us": "United States",
    "png": "Papua New Guinea",
    "nz": "New Zealand",
    "sa": "South Africa",
    "rsa": "South Africa",
    "wi": "West Indies",
    "ind": "India",
    "aus": "Australia",
    "eng": "England",
}
_COUNTRY_LOOKUP = {country.lower(): country for country in COUNTRIES}

HEX_COLOR_PATTERN = r"^#[0-9A-Fa-f]{6}$"
BEST_BOWLING_PATTERN = re.compile(r"^\d{1,2}/\d{1,3}$")

_MONEY_PATTERN = re.compile(
    r"^(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d+)?)\s*(cr|crore|crores|l|lakh|lakhs|lac)?$",
    re.IGNORECASE,
)


def normalize_country(value: str) -> str | None:
    key = value.strip().lower()
    return _COUNTRY_LOOKUP.get(key) or _COUNTRY_ALIASES.get(key)


def is_overseas(country: str) -> bool:
    return country != HOME_COUNTRY


def parse_money(value: object) -> int:
    """Parse rupees from an int or strings like '2 Cr', '50L', '1,00,00,000'."""
    if isinstance(value, bool):
        raise ValueError("Invalid amount")
    if isinstance(value, int):
        return value
    if isinstance(value, float):
        if not value.is_integer():
            raise ValueError("Amount must be a whole number of rupees")
        return int(value)

    match = _MONEY_PATTERN.match(str(value).strip())
    if not match:
        raise ValueError(
            "Invalid amount; use rupees (e.g. 20000000) or '2 Cr' / '50 L'"
        )
    number_text, unit = match.groups()
    try:
        number = Decimal(number_text.replace(",", ""))
    except InvalidOperation as exc:
        raise ValueError("Invalid amount") from exc

    multiplier = 1
    if unit:
        multiplier = CRORE if unit.lower().startswith("cr") else LAKH
    rupees = number * multiplier
    if rupees != rupees.to_integral_value():
        raise ValueError("Amount must be a whole number of rupees")
    return int(rupees)


_IMAGE_SIGNATURES: dict[str, tuple[bytes, ...]] = {
    "image/png": (b"\x89PNG\r\n\x1a\n",),
    "image/jpeg": (b"\xff\xd8\xff",),
    "image/webp": (b"RIFF",),
}
IMAGE_EXTENSIONS = {"image/png": "png", "image/jpeg": "jpg", "image/webp": "webp"}


def detect_image_type(data: bytes) -> str | None:
    for content_type, signatures in _IMAGE_SIGNATURES.items():
        if any(data.startswith(signature) for signature in signatures):
            if content_type == "image/webp" and data[8:12] != b"WEBP":
                continue
            return content_type
    return None
