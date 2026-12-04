import re
from typing import Optional, Tuple, List

EMAIL_REGEX = re.compile(
    r"^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$"
)

USERNAME_NON_EMAIL_REGEX = re.compile(r"^[a-zA-Z0-9][a-zA-Z0-9._-]{2,63}$")

APPROVED_EXACT_DOMAINS = frozenset({
    "gmail.com",
    "googlemail.com",
    "outlook.com",
    "hotmail.com",
    "live.com",
    "msn.com",
    "yahoo.com",
    "yahoo.co.in",
    "yahoo.in",
    "icloud.com",
    "me.com",
    "proton.me",
    "protonmail.com",
    "zoho.com",
    "zohomail.in",
    "aol.com",
    "gmx.com",
    "rediffmail.com",
})

APPROVED_MULTI_SUFFIXES = (
    ".ac.in",
    ".gov.in",
    ".edu.in",
    ".co.in",
    ".org.in",
    ".nic.in",
    ".res.in",
)

BARE_INSTITUTIONAL_DOMAINS = frozenset(s.lstrip(".") for s in APPROVED_MULTI_SUFFIXES)

APPROVED_TOP_LEVEL_SUFFIXES = (".org", ".edu", ".in")

BLOCKED_FAKE_OR_DISPOSABLE_DOMAINS = frozenset({
    "cmail.com",
    "cmail.org",
    "tempmail.com",
    "tempmail.org",
    "temp-mail.com",
    "temp-mail.org",
    "temp-mail.io",
    "mailinator.com",
    "10minutemail.com",
    "10minmail.com",
    "guerrillamail.com",
    "guerrillamailblock.com",
    "yopmail.com",
    "throwawaymail.com",
    "trashmail.com",
    "fakeinbox.com",
    "getnada.com",
    "dispostable.com",
    "maildrop.cc",
    "sharklasers.com",
    "example.com",
    "example.org",
    "test.com",
    "invalid.com",
})

BLOCKED_FAKE_SLD_KEYWORDS = frozenset({
    "cmail",
    "tempmail",
    "temp-mail",
    "mailinator",
    "10minutemail",
    "10minmail",
    "guerrillamail",
    "yopmail",
    "throwaway",
    "trashmail",
    "fakeinbox",
    "dispostable",
    "maildrop",
    "sharklasers",
})


def validate_email_domain(email: str) -> Tuple[bool, Optional[str]]:
    """
    Validate email format and enforce legitimate email domains
    (major providers + verified .org/.in/.edu/.ac.in/.gov.in/.co.in suffixes),
    explicitly rejecting disposable/fake domains like cmail.com or tempmail.com.
    """
    clean = (email or "").strip()
    if not clean or not EMAIL_REGEX.match(clean):
        return (
            False,
            "Please enter a valid email address with an approved domain (such as @gmail.com, .org, .in, .edu).",
        )

    domain = clean.split("@", 1)[1].lower()
    sld = domain.split(".", 1)[0]

    # Reject explicit fake / disposable domains and subdomains first
    for blocked in BLOCKED_FAKE_OR_DISPOSABLE_DOMAINS:
        if domain == blocked or domain.endswith(f".{blocked}"):
            return (
                False,
                f"Email domain '@{domain}' is not permitted. Only legitimate email domains (such as @gmail.com, @outlook.com, @yahoo.com, @proton.me, .org, .in, .edu, .ac.in, .gov.in, .co.in) are accepted.",
            )

    if sld in BLOCKED_FAKE_SLD_KEYWORDS:
        return (
            False,
            f"Email domain '@{domain}' is not permitted. Only legitimate email domains (such as @gmail.com, @outlook.com, @yahoo.com, @proton.me, .org, .in, .edu, .ac.in, .gov.in, .co.in) are accepted.",
        )

    if domain in APPROVED_EXACT_DOMAINS:
        return True, None

    if domain not in BARE_INSTITUTIONAL_DOMAINS:
        for suffix in APPROVED_MULTI_SUFFIXES:
            if domain.endswith(suffix) and len(domain) > len(suffix) + 1:
                return True, None

        for suffix in APPROVED_TOP_LEVEL_SUFFIXES:
            if domain.endswith(suffix) and len(domain) > len(suffix) + 1:
                return True, None

    return (
        False,
        f"Email domain '@{domain}' is not approved. Only legitimate email domains (such as @gmail.com, @outlook.com, @yahoo.com, @proton.me, .org, .in, .edu, .ac.in, .gov.in, .co.in) are accepted.",
    )


def validate_username_identifier(user_id: Optional[str]) -> Tuple[bool, Optional[str]]:
    """
    Validate User ID / username. If formatted like an email (contains '@'),
    enforce the same legitimate email domain allowlist.
    """
    if user_id is None:
        return True, None

    clean = user_id.strip()
    if not clean:
        return False, "Username / User ID is required."

    if "@" in clean:
        return validate_email_domain(clean)

    if not USERNAME_NON_EMAIL_REGEX.match(clean):
        return (
            False,
            "Username must be 3–64 characters using letters, numbers, dots, underscores, or hyphens (or a legitimate email).",
        )
    return True, None


def validate_password_strength(password: str) -> Tuple[bool, List[str]]:
    """
    Enforce strong password rules:
    - Minimum 8 characters
    - At least 1 uppercase letter
    - At least 1 lowercase letter
    - At least 1 digit
    - At least 1 special character
    """
    pw = password or ""
    missing: List[str] = []
    if len(pw) < 8:
        missing.append("minimum 8 characters")
    if not re.search(r"[A-Z]", pw):
        missing.append("at least 1 uppercase letter")
    if not re.search(r"[a-z]", pw):
        missing.append("at least 1 lowercase letter")
    if not re.search(r"[0-9]", pw):
        missing.append("at least 1 digit")
    if not re.search(r"[^A-Za-z0-9\s]", pw):
        missing.append("at least 1 special character")

    return len(missing) == 0, missing
