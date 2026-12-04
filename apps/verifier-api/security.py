import os
import hmac
import json
import base64
import hashlib
from typing import Optional
from fastapi import Request, HTTPException
from pydantic import BaseModel
from dotenv import load_dotenv

load_dotenv()

_RAW_SECRET = os.getenv("AUTH_SECRET") or os.getenv("JWT_SECRET") or "bhl-dev-session-secret-change-in-prod"
AUTH_SECRET_BYTES = _RAW_SECRET.encode("utf-8")


class AuthContext(BaseModel):
    user_id: Optional[str] = None
    role: Optional[str] = None
    authenticated: bool = False
    from_token: bool = False


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    padding = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(data + padding)


def create_session_token(user_id: str, role: str) -> str:
    """Create an HMAC-SHA256 signed session token binding userId and locked role."""
    payload = json.dumps({"userId": user_id, "role": role.upper()}, separators=(",", ":")).encode("utf-8")
    payload_b64 = _b64url_encode(payload)
    sig = hmac.new(AUTH_SECRET_BYTES, payload_b64.encode("ascii"), hashlib.sha256).digest()
    return f"{payload_b64}.{_b64url_encode(sig)}"


def verify_session_token(token: str) -> Optional[dict]:
    """Verify HMAC signature and return payload dict if valid."""
    try:
        parts = token.strip().split(".")
        if len(parts) != 2:
            return None
        payload_b64, sig_b64 = parts
        expected_sig = hmac.new(AUTH_SECRET_BYTES, payload_b64.encode("ascii"), hashlib.sha256).digest()
        actual_sig = _b64url_decode(sig_b64)
        if not hmac.compare_digest(expected_sig, actual_sig):
            return None
        data = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
        if not isinstance(data, dict) or not data.get("userId") or not data.get("role"):
            return None
        return data
    except Exception:
        return None


async def resolve_auth_context(request: Request) -> AuthContext:
    """
    Resolve caller identity & locked role from Bearer token or X-User-Id / X-User-Role headers,
    cross-checking against persisted user records so a client cannot spoof an escalated role.
    """
    from db import get_user_by_id_or_email

    auth_header = request.headers.get("authorization") or ""
    header_user_id = (request.headers.get("x-user-id") or "").strip() or None
    header_role = (request.headers.get("x-user-role") or "").strip().upper() or None

    user_id: Optional[str] = None
    claimed_role: Optional[str] = None
    from_token = False

    if auth_header.lower().startswith("bearer "):
        token = auth_header[7:].strip()
        payload = verify_session_token(token)
        if not payload:
            raise HTTPException(status_code=401, detail="Invalid or tampered session token.")
        user_id = str(payload["userId"])
        claimed_role = str(payload["role"]).upper()
        from_token = True
    elif header_role or header_user_id:
        user_id = header_user_id
        claimed_role = header_role

    if not claimed_role and not user_id:
        return AuthContext(authenticated=False)

    # Cross-check persisted user record to prevent client-side role spoofing
    if user_id:
        db_user = await get_user_by_id_or_email(user_id)
        if db_user:
            locked_role = str(db_user.get("role", "")).upper()
            if claimed_role and locked_role and claimed_role != locked_role:
                raise HTTPException(
                    status_code=403,
                    detail=f"Forbidden (403): Role mismatch. Account '{user_id}' is permanently locked to '{locked_role}', cannot act as '{claimed_role}'.",
                )
            claimed_role = locked_role or claimed_role

    if claimed_role not in ("DONOR", "NGO"):
        raise HTTPException(
            status_code=403,
            detail=f"Forbidden (403): Invalid session role '{claimed_role}'. Must be DONOR or NGO.",
        )

    return AuthContext(
        user_id=user_id,
        role=claimed_role,
        authenticated=True,
        from_token=from_token,
    )


async def require_authenticated_user(request: Request) -> AuthContext:
    ctx = await resolve_auth_context(request)
    if not ctx.authenticated or not ctx.role:
        raise HTTPException(
            status_code=401,
            detail="Authentication required (401): Missing valid Bearer token or X-User-Id / X-User-Role headers.",
        )
    return ctx


async def require_donor_role(request: Request) -> AuthContext:
    ctx = await require_authenticated_user(request)
    if ctx.role != "DONOR":
        raise HTTPException(
            status_code=403,
            detail=f"Forbidden (403): This endpoint is restricted to DONOR role. Active locked role is '{ctx.role}'.",
        )
    return ctx


async def require_ngo_role(request: Request) -> AuthContext:
    ctx = await require_authenticated_user(request)
    if ctx.role != "NGO":
        raise HTTPException(
            status_code=403,
            detail=f"Forbidden (403): This endpoint is restricted to NGO role. Active locked role is '{ctx.role}'.",
        )
    return ctx


def assert_matching_user(ctx: AuthContext, target_user_id: str) -> None:
    if ctx.user_id and ctx.user_id.strip().lower() != target_user_id.strip().lower():
        raise HTTPException(
            status_code=403,
            detail=f"Forbidden (403): Active user '{ctx.user_id}' cannot modify records belonging to '{target_user_id}'.",
        )
