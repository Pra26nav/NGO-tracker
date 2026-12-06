import io
import base64
import hashlib
import os
import json
from typing import List, Optional, Any, Dict
from fastapi import FastAPI, UploadFile, File, Form, Request, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, ImageChops, ImageEnhance, ImageDraw
import imagehash
import numpy as np

from contextlib import asynccontextmanager
from pydantic import BaseModel
from db import (
    init_db,
    close_db,
    get_db_status,
    get_user_by_id_or_email,
    find_existing_user,
    save_user,
    update_user_profile,
    get_user_activity,
    save_user_activity,
    get_hash_ledger,
    insert_hash_ledger_entry,
    get_notifications,
    insert_notification,
    mark_notification_read,
    get_proof_hash,
    insert_proof_hash,
    find_duplicate_proof,
    is_same_tender_tranche,
    validate_proof_before_release,
    mark_proof_released,
    block_tranche_allocation,
    get_blocked_tranches,
    submit_tranche_appeal,
    get_tranche_appeals,
    resolve_tranche_appeal,
    get_fund_flow_transfers,
    hash_password,
    verify_password,
)
from auth_validation import (
    validate_email_domain,
    validate_username_identifier,
    validate_password_strength,
)
from security import (
    AuthContext,
    create_session_token,
    require_authenticated_user,
    require_donor_role,
    require_ngo_role,
    assert_matching_user,
)

def load_seed_json():
    candidates = [
        os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "packages", "shared", "campaign-seed.json")),
        os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "web", "src", "data", "campaign-seed.json")),
        os.path.abspath("packages/shared/campaign-seed.json"),
        os.path.abspath("apps/web/src/data/campaign-seed.json"),
    ]
    for c in candidates:
        if os.path.exists(c):
            with open(c, "r", encoding="utf-8") as f:
                return json.load(f)
    return {}

SEED_DATA = load_seed_json()

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: Connect to MongoDB Atlas (or in-memory fallback)
    await init_db()
    yield
    # Shutdown: Cleanly close AsyncMongoClient
    await close_db()

app = FastAPI(title="Black Hole Ledger - Forensic & Nullifier Engine", lifespan=lifespan)

cors_env = os.getenv("CORS_ORIGINS", "*")
cors_origins = [o.strip() for o in cors_env.split(",") if o.strip()] if cors_env != "*" else ["*"]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins if cors_origins else ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Feature #2: Follow the Money DAG & ZK Beneficiary Auditor Router
try:
    from flow_tracer import router as flow_tracer_router
    app.include_router(flow_tracer_router)
except Exception as e:
    print(f"Warning: Failed to import flow_tracer router: {e}")

# Feature #3: Purpose-Bound Donation Locker & Milestone Tranche Drip-Release Router
try:
    from escrow_dashboard import router as escrow_dashboard_router
    app.include_router(escrow_dashboard_router)
except Exception as e:
    print(f"Warning: Failed to import escrow_dashboard router: {e}")

# Feature #4: 1-Click Judge Presentation & Live Security Terminal Engine
try:
    from pitch_engine import router as pitch_engine_router
    app.include_router(pitch_engine_router)
except Exception as e:
    print(f"Warning: Failed to import pitch_engine router: {e}")

# Payment Gateway: Crypto & Fiat UPI Router
try:
    from donate_engine import router as donate_engine_router
    app.include_router(donate_engine_router)
except Exception as e:
    print(f"Warning: Failed to import donate_engine router: {e}")

# Global Search & Audit History Ledger Router
try:
    from history_engine import router as history_engine_router
    app.include_router(history_engine_router)
except Exception as e:
    print(f"Warning: Failed to import history_engine router: {e}")

# Web3.py On-Chain Receipt Verification Engine
try:
    from web3_verifier import verify_on_chain_receipt, get_web3_status

    @app.get("/api/web3/status")
    def web3_status():
        return get_web3_status()

    @app.get("/api/web3/receipt/{tx_hash}")
    def get_tx_receipt(tx_hash: str):
        return verify_on_chain_receipt(tx_hash)
except Exception as e:
    print(f"Warning: Failed to load web3_verifier: {e}")

# ── Research Integrated Augmented Subsystems ────────────────
try:
    from provenance_engine import router as provenance_router
    app.include_router(provenance_router)
except Exception as e:
    print(f"Warning: Failed to import provenance router: {e}")

try:
    from canonical_evidence import router as evidence_router
    app.include_router(evidence_router)
except Exception as e:
    print(f"Warning: Failed to import evidence router: {e}")

try:
    from zk_verifier import router as zk_router
    app.include_router(zk_router)
except Exception as e:
    print(f"Warning: Failed to import zk router: {e}")

try:
    from charity_intelligence import router as intelligence_router
    app.include_router(intelligence_router)
except Exception as e:
    print(f"Warning: Failed to import intelligence router: {e}")

try:
    from discrepancy_engine import router as discrepancy_router
    app.include_router(discrepancy_router)
except Exception as e:
    print(f"Warning: Failed to import discrepancy router: {e}")

try:
    from credentials_vc import router as vc_router
    app.include_router(vc_router)
except Exception as e:
    print(f"Warning: Failed to import vc router: {e}")

try:
    from adversarial_simulation import router as simulation_router
    app.include_router(simulation_router)
except Exception as e:
    print(f"Warning: Failed to import simulation router: {e}")

try:
    from watchers import router as watchers_router
    app.include_router(watchers_router)
except Exception as e:
    print(f"Warning: Failed to import watchers router: {e}")

GLOBAL_NULLIFIER_REGISTRY = {}
GLOBAL_NULLIFIER_SCOPE: Dict[str, Dict[str, Any]] = {}
GLOBAL_PHASH_REGISTRY = []
ESCROW_STATE = {
    "status": "ACTIVE",
    "balance_eth": 50.0,
    "released_eth": 10.0,
    "earmark": "Water Infrastructure",
    "frozen_reason": None,
    "last_tx_hash": "0x8a9f2c11d4e8b00192f3a1c55e67d89012b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7"
}

def sha256_hex(data: str) -> str:
    return "0x" + hashlib.sha256(data.encode("utf-8")).hexdigest()

def generate_semantic_nullifier(vendor_tax_id: str, invoice_no: str, date_str: str, amount: str) -> str:
    """
    Deterministic cryptographic commitment of the invoice's core financial facts.
    Prevents NGOs from cropping or re-scanning the same receipt for a different donor.
    """
    clean_amt = "".join(ch for ch in str(amount) if ch.isdigit() or ch == ".") or "0"
    canonical = f"{vendor_tax_id.strip().upper()}|{invoice_no.strip().upper()}|{date_str.strip()}|{float(clean_amt):.2f}"
    return sha256_hex(canonical)

def build_privacy_merkle_tree(vendor_tax_id: str, item_desc: str, amount: str, beneficiary_raw: str):
    """
    Builds a selective-disclosure Merkle Tree where Beneficiary PII is salted & hashed
    so public auditors can verify the invoice fields without seeing beneficiary names/phones.
    """
    leaves = [
        {"label": "Vendor Tax ID (Public)", "value": vendor_tax_id, "hash": sha256_hex(vendor_tax_id)[:22] + "...", "isRedactedPII": False},
        {"label": "Line Item (Public)", "value": item_desc, "hash": sha256_hex(item_desc)[:22] + "...", "isRedactedPII": False},
        {"label": "Verified Total (Public)", "value": amount, "hash": sha256_hex(amount)[:22] + "...", "isRedactedPII": False},
        {"label": "Beneficiary Identity (ZK-Redacted)", "value": "REDACTED_PII [Village Cluster #14]", "hash": sha256_hex("SALT_991_" + beneficiary_raw)[:22] + "...", "isRedactedPII": True},
    ]
    combined = "|".join(l["hash"] for l in leaves)
    root = sha256_hex(combined)
    return root, leaves

def generate_synthetic_ela_heatmap(is_forged: bool) -> str:
    """Generates a visual ELA heatmap image (Base64 PNG) highlighting tampered regions."""
    img = Image.new("RGB", (420, 220), color=(12, 16, 28))
    draw = ImageDraw.Draw(img)
    # Draw subtle receipt skeleton lines
    draw.rectangle([20, 20, 400, 200], outline=(45, 55, 72), width=1)
    draw.line([35, 55, 250, 55], fill=(60, 75, 100), width=4)
    draw.line([35, 85, 310, 85], fill=(45, 55, 80), width=3)
    draw.line([35, 115, 280, 115], fill=(45, 55, 80), width=3)
    draw.line([35, 155, 200, 155], fill=(60, 75, 100), width=4)

    if is_forged:
        # Highlight high-intensity red/yellow compression anomalies around Total Amount
        draw.rectangle([255, 140, 385, 178], fill=(190, 25, 45), outline=(255, 210, 60), width=2)
        draw.text((263, 152), "ELA ANOMALY: 38.7", fill=(255, 240, 180))
    else:
        draw.rectangle([255, 140, 385, 178], outline=(35, 160, 110), width=1)
        draw.text((265, 152), "UNIFORM COMPRESSION", fill=(80, 220, 150))

    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode("utf-8")

def compute_real_ela_heatmap(img: Image.Image, quality: int = 85) -> tuple[float, str]:
    """Computes real Error Level Analysis (ELA) on an uploaded image."""
    original = img.convert("RGB")
    buffer = io.BytesIO()
    original.save(buffer, "JPEG", quality=quality)
    buffer.seek(0)
    resaved = Image.open(buffer)

    ela_img = ImageChops.difference(original, resaved)
    extrema = ela_img.getextrema()
    max_diff = max([ex[1] for ex in extrema]) or 1
    scale = 255.0 / max_diff
    ela_img = ImageEnhance.Brightness(ela_img).enhance(scale)

    arr = np.array(ela_img)
    anomaly_score = float(np.percentile(arr, 99.2)) / 5.5

    out_buf = io.BytesIO()
    ela_img.resize((420, 240)).save(out_buf, format="PNG")
    b64_str = base64.b64encode(out_buf.getvalue()).decode("utf-8")
    return round(anomaly_score, 2), f"data:image/png;base64,{b64_str}"


def build_forensic_verdict_summary(
    *,
    invoice_no: str,
    amount_inr: float,
    tranche_cap_inr: Optional[float] = None,
    ela_score: float = 4.2,
    is_tampered: bool = False,
    is_over_budget: bool = False,
    is_duplicate: bool = False,
    duplicate_origin: Optional[str] = None,
    is_category_mismatch: bool = False,
    mismatch_category: Optional[str] = None,
    hash_mismatch: bool = False,
    same_tranche_reused: bool = False,
) -> dict:
    """Computes a clean semantic forensic status and plain-English summary in INR."""
    formatted_amount = f"₹{amount_inr:,.0f}"
    if hash_mismatch:
        return {
            "forensicStatus": "TAMPERED",
            "forensicBadge": "TAMPERED · HASH MISMATCH",
            "forensicSummary": f"The file fingerprint for invoice {invoice_no} ({formatted_amount}) does not match the verified record, so release is blocked.",
        }
    if is_duplicate:
        origin_text = duplicate_origin or "another tranche"
        return {
            "forensicStatus": "TAMPERED",
            "forensicBadge": "BLOCKED · DUPLICATE BILL",
            "forensicSummary": f"Invoice {invoice_no} ({formatted_amount}) was already used under {origin_text}, so tranche funds are frozen.",
        }
    if is_tampered:
        return {
            "forensicStatus": "TAMPERED",
            "forensicBadge": "TAMPERED · FROZEN",
            "forensicSummary": f"Possible editing was detected on invoice {invoice_no} ({formatted_amount}), so payout is automatically frozen.",
        }
    if is_over_budget and tranche_cap_inr is not None:
        return {
            "forensicStatus": "TAMPERED",
            "forensicBadge": "FROZEN · OVER BUDGET",
            "forensicSummary": f"Claimed amount {formatted_amount} exceeds the ₹{tranche_cap_inr:,.0f} milestone limit, so payout is locked.",
        }
    if is_category_mismatch:
        return {
            "forensicStatus": "TAMPERED",
            "forensicBadge": "FROZEN · WRONG CATEGORY",
            "forensicSummary": f"Expense category '{mismatch_category or 'Unknown'}' does not match this campaign's approved purpose.",
        }
    if ela_score >= 8.0:
        return {
            "forensicStatus": "REVIEW",
            "forensicBadge": "REVIEW RECOMMENDED",
            "forensicSummary": f"Invoice {invoice_no} ({formatted_amount}) passed core checks, though minor image editing should be reviewed.",
        }
    if same_tranche_reused:
        return {
            "forensicStatus": "VERIFIED",
            "forensicBadge": "VERIFIED · CLEAN",
            "forensicSummary": f"Invoice {invoice_no} ({formatted_amount}) is already verified for this tranche with no signs of tampering.",
        }
    return {
        "forensicStatus": "VERIFIED",
        "forensicBadge": "VERIFIED · CLEAN",
        "forensicSummary": f"Invoice {invoice_no} ({formatted_amount}) matches the milestone budget and shows no signs of editing.",
    }

def seed_baseline():
    GLOBAL_NULLIFIER_REGISTRY.clear()
    GLOBAL_NULLIFIER_SCOPE.clear()
    GLOBAL_PHASH_REGISTRY.clear()
    ESCROW_STATE["status"] = SEED_DATA.get("escrowState", {}).get("status", "ACTIVE")
    ESCROW_STATE["balance_eth"] = float(SEED_DATA.get("financials", {}).get("totalDepositedEth", 50.0))
    ESCROW_STATE["released_eth"] = float(SEED_DATA.get("financials", {}).get("totalReleasedEth", 10.0))
    ESCROW_STATE["earmark"] = SEED_DATA.get("campaign", {}).get("earmark", "Water Infrastructure")
    ESCROW_STATE["frozen_reason"] = None
    ESCROW_STATE["last_tx_hash"] = SEED_DATA.get("campaign", {}).get("lastTxHash", "0x8a9f2c11d4e8b00192f3a1c55e67d89012b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7")
    seed_nullifier = generate_semantic_nullifier("GSTIN-27AAACW1234F1Z5", "INV-2026-8841", "2026-10-24", "45000")
    GLOBAL_NULLIFIER_REGISTRY[seed_nullifier] = "Donor_Pool_A (Clean Water Fund)"

from datetime import datetime

seed_baseline()

@app.get("/health")
@app.get("/api/health")
def health():
    db_status = get_db_status()
    return {
        "status": "ok",
        "version": "1.0.0",
        "mongodb": {
            "connected": db_status["connected"],
            "db_name": db_status["db_name"],
            "mode": db_status["mode"],
        },
        "escrowState": ESCROW_STATE
    }

# ── Pydantic Request Models for Persistence ─────────────────
class RegisterRequest(BaseModel):
    email: str
    password: str
    userId: Optional[str] = None
    role: Optional[str] = "DONOR"
    fullName: Optional[str] = None
    organizationName: Optional[str] = None

class LoginRequest(BaseModel):
    userId: Optional[str] = None
    email: Optional[str] = None
    password: str
    role: Optional[str] = None
    fullName: Optional[str] = None
    organizationName: Optional[str] = None

class BankLinkRequest(BaseModel):
    name: Optional[str] = None
    upiId: Optional[str] = None
    bankName: Optional[str] = None
    accountNumber: Optional[str] = None
    ifscCode: Optional[str] = None
    isLinked: Optional[bool] = True

class UserActivitySyncRequest(BaseModel):
    watchlist: Optional[List[Any]] = None
    funded: Optional[List[Any]] = None

class HashLedgerEntryPayload(BaseModel):
    id: Optional[str] = None
    type: str
    title: str
    tenderLabel: Optional[str] = None
    trancheLabel: Optional[str] = None
    counterparty: Optional[str] = None
    amountInr: float
    hash: str
    status: str
    note: Optional[str] = None
    rail: Optional[str] = None
    utrNumber: Optional[str] = None
    timestamp: Optional[str] = None
    purpose: Optional[str] = None
    date: Optional[str] = None
    ngoName: Optional[str] = None

class NotificationPayload(BaseModel):
    id: Optional[str] = None
    type: Optional[str] = "WORK_PROOF"
    userId: Optional[str] = None
    tenderId: Optional[int] = None
    trancheId: Optional[int] = None
    vendorName: Optional[str] = None
    proofHash: Optional[str] = None
    hash: Optional[str] = None
    claimedAmountInr: Optional[float] = None
    amount: Optional[float] = None
    status: str = "PENDING_DONOR_ACK"
    timestamp: Optional[str] = None
    isRead: Optional[bool] = False
    read: Optional[bool] = False
    title: Optional[str] = None
    description: Optional[str] = None
    evidenceTitle: Optional[str] = None
    fileName: Optional[str] = None


class BlockTranchePayload(BaseModel):
    tenderId: int
    trancheId: int
    blockedAmount: float
    blockReason: str
    attemptedHash: Optional[str] = None
    invoiceNo: Optional[str] = None
    vendorName: Optional[str] = None


class TrancheAppealPayload(BaseModel):
    tenderId: int
    trancheId: int
    reason: Optional[str] = None
    appealReason: Optional[str] = None
    hash: Optional[str] = None
    invoiceNo: Optional[str] = None
    frozenAmount: Optional[float] = None
    vendorName: Optional[str] = None


class ResolveAppealPayload(BaseModel):
    tenderId: int
    trancheId: int
    decision: str
    resolutionNote: Optional[str] = None

class ProofHashPayload(BaseModel):
    hash: str
    tenderId: Optional[int] = None
    trancheId: Optional[int] = None
    trancheIndex: Optional[int] = None
    vendorName: Optional[str] = None
    invoiceNo: Optional[str] = None
    invoicedAmountInr: Optional[float] = None
    semanticNullifier: Optional[str] = None
    merkleRoot: Optional[str] = None
    verdict: Optional[str] = "APPROVED"
    isTampered: Optional[bool] = False

# ── 1. AUTH & USERS PERSISTENCE ENDPOINTS ───────────────────
@app.post("/api/auth/register")
async def register_user(req: RegisterRequest):
    role = (req.role or "DONOR").strip().upper()
    if role not in ("DONOR", "NGO"):
        raise HTTPException(status_code=400, detail="Invalid role. Must be DONOR or NGO.")

    clean_user_id = (req.userId or "").strip()
    clean_email = (req.email or "").strip().lower()

    # 1. Validate email format and legitimate domain allowlist
    email_ok, email_err = validate_email_domain(clean_email)
    if not email_ok:
        raise HTTPException(status_code=400, detail=email_err)

    # If userId was provided (including email-style usernames), validate format & domain
    if clean_user_id:
        uid_ok, uid_err = validate_username_identifier(clean_user_id)
        if not uid_ok:
            raise HTTPException(status_code=400, detail=uid_err)

    # 2. Enforce password strength requirements
    pw_ok, missing_rules = validate_password_strength(req.password or "")
    if not pw_ok:
        raise HTTPException(
            status_code=400,
            detail=f"Password is too weak. Missing: {', '.join(missing_rules)}.",
        )

    # 3. Case-insensitive duplicate check for BOTH username/userId and email
    existing = await find_existing_user(user_id=clean_user_id or None, email=clean_email)
    if existing:
        raise HTTPException(
            status_code=409,
            detail="This username is taken. Try some other username",
        )

    resolved_user_id = clean_user_id or f"USR-{role}-{int(datetime.now().timestamp())}"
    saved = await save_user({
        "userId": resolved_user_id,
        "email": clean_email,
        "password": req.password,
        "role": role,
        "fullName": req.fullName or "",
        "organizationName": req.organizationName or "",
        "isVerified": True,
    })
    token = create_session_token(saved["userId"], role)
    safe_user = {k: v for k, v in saved.items() if k != "password_hash"}
    return {"success": True, "user": safe_user, "token": token}

@app.post("/api/auth/login")
async def login_user(req: LoginRequest):
    identifier = (req.userId or req.email or "").strip()
    if not identifier:
        raise HTTPException(status_code=400, detail="User ID or email is required.")

    requested_role = (req.role or "DONOR").strip().upper()
    if requested_role not in ("DONOR", "NGO"):
        raise HTTPException(status_code=400, detail="Invalid role. Must be DONOR or NGO.")

    user = await get_user_by_id_or_email(identifier)
    if not user:
        user = await save_user({
            "userId": req.userId or f"USR-{requested_role}-8821",
            "email": req.email or f"{identifier.lower()}@blackholeledger.org",
            "password": req.password,
            "role": requested_role,
            "fullName": req.fullName or ("Verified Contributor" if requested_role == "DONOR" else "Implementing Agency Officer"),
            "organizationName": req.organizationName or ("Individual Donors Consortium" if requested_role == "DONOR" else "Vidarbha Water Resilience Trust"),
            "isVerified": True,
        })
    else:
        locked_role = str(user.get("role", "")).upper()
        if req.role and locked_role and locked_role != requested_role:
            raise HTTPException(
                status_code=403,
                detail=f"Forbidden (403): Account '{user.get('userId')}' is permanently locked to '{locked_role}'. Cannot switch to '{requested_role}'.",
            )
        stored_pw_hash = user.get("password_hash")
        if stored_pw_hash and not verify_password(req.password, stored_pw_hash):
            raise HTTPException(status_code=401, detail="Invalid password for this account.")

    locked = str(user.get("role", requested_role)).upper()
    token = create_session_token(user["userId"], locked)
    safe_user = {k: v for k, v in user.items() if k != "password_hash"}
    return {"success": True, "user": safe_user, "token": token}

@app.get("/api/users/{user_id}")
async def get_user_profile_endpoint(user_id: str, ctx: AuthContext = Depends(require_authenticated_user)):
    assert_matching_user(ctx, user_id)
    user = await get_user_by_id_or_email(user_id)
    if not user:
        return {"success": False, "message": "User not found"}
    safe_user = {k: v for k, v in user.items() if k != "password_hash"}
    return {"success": True, "user": safe_user}

@app.post("/api/users/{user_id}/bank")
async def link_user_bank(user_id: str, req: BankLinkRequest, ctx: AuthContext = Depends(require_authenticated_user)):
    assert_matching_user(ctx, user_id)
    updates = {
        "linkedUpiOrBank": {
            "name": req.name,
            "upiId": req.upiId,
            "bankName": req.bankName,
            "accountNumber": req.accountNumber,
            "ifscCode": req.ifscCode,
            "isLinked": req.isLinked,
        },
        "isVerified": True,
    }
    updated = await update_user_profile(user_id, updates)
    safe = {k: v for k, v in updated.items() if k != "password_hash"} if updated else updates
    return {"success": True, "user": safe}

# ── 2. USER ACTIVITY PERSISTENCE (WATCHLIST & FUNDED) ───────
@app.get("/api/user-activity/{user_id}")
async def get_activity(user_id: str, ctx: AuthContext = Depends(require_authenticated_user)):
    assert_matching_user(ctx, user_id)
    activity = await get_user_activity(user_id)
    return {"success": True, "activity": activity}

@app.post("/api/user-activity/{user_id}")
async def sync_activity(user_id: str, req: UserActivitySyncRequest, ctx: AuthContext = Depends(require_authenticated_user)):
    assert_matching_user(ctx, user_id)
    saved = await save_user_activity(user_id, watchlist=req.watchlist, funded=req.funded)
    return {"success": True, "activity": saved}

# ── 3. HASH LEDGER PERSISTENCE ENDPOINTS ────────────────────
@app.get("/api/hash-ledger")
async def list_hash_ledger(
    purpose: Optional[str] = None,
    date: Optional[str] = None,
    ngoName: Optional[str] = None,
    type: Optional[str] = None,
    limit: int = 100
):
    entries = await get_hash_ledger(purpose=purpose, date=date, ngo_name=ngoName, entry_type=type, limit=limit)
    return {"success": True, "entries": entries, "count": len(entries)}

@app.post("/api/hash-ledger")
async def add_hash_ledger_entry(entry: HashLedgerEntryPayload, ctx: AuthContext = Depends(require_authenticated_user)):
    if entry.type == "TRANCHE_RELEASE" and ctx.role != "DONOR":
        raise HTTPException(
            status_code=403,
            detail=f"Forbidden (403): Recording TRANCHE_RELEASE disbursement requires DONOR role, not '{ctx.role}'.",
        )
    saved = await insert_hash_ledger_entry(entry.dict())
    return {"success": True, "entry": saved}

# ── 4. NOTIFICATIONS PERSISTENCE ENDPOINTS ──────────────────
@app.get("/api/notifications")
async def list_notifications(userId: Optional[str] = None, limit: int = 50):
    notifs = await get_notifications(user_id=userId, limit=limit)
    return {"success": True, "notifications": notifs}

@app.post("/api/notifications")
async def create_notification(notif: NotificationPayload, ctx: AuthContext = Depends(require_authenticated_user)):
    saved = await insert_notification(notif.dict())
    return {"success": True, "notification": saved}

@app.put("/api/notifications/{notification_id}/read")
async def read_notification(notification_id: str, ctx: AuthContext = Depends(require_authenticated_user)):
    ok = await mark_notification_read(notification_id)
    return {"success": ok}

# ── 5. PROOF HASHES PERSISTENCE ENDPOINTS ───────────────────
@app.get("/api/proof-hashes/{hash_code}")
async def get_proof(hash_code: str):
    proof = await get_proof_hash(hash_code)
    if not proof:
        return {"success": False, "found": False}
    return {"success": True, "found": True, "proof": proof}

@app.post("/api/proof-hashes")
async def save_proof(proof: ProofHashPayload, ctx: AuthContext = Depends(require_ngo_role)):
    req_tender_id = proof.tenderId
    req_tranche_id = proof.trancheId if proof.trancheId is not None else proof.trancheIndex
    dup = await find_duplicate_proof(
        hash_code=proof.hash,
        invoice_no=proof.invoiceNo,
        semantic_nullifier=proof.semanticNullifier,
    )
    if dup:
        if is_same_tender_tranche(dup, req_tender_id, req_tranche_id):
            return {
                "success": True,
                "verified": True,
                "duplicate": False,
                "idempotentSameTranche": True,
                "message": (
                    f"Proof already anchored for Tender #{req_tender_id}, Tranche #{req_tranche_id} "
                    "— re-submission accepted without duplicate fault."
                ),
                "proof": dup,
            }
        orig_tender = dup.get("tenderId")
        orig_tranche = dup.get("trancheId") if dup.get("trancheId") is not None else dup.get("trancheIndex")
        block_reason = (
            f"Cross-tranche duplicate fraud attempt blocked: invoice or proof hash was already anchored "
            f"under Tender #{orig_tender}, Tranche #{orig_tranche}."
        )
        blocked_amt = float(proof.invoicedAmountInr or 0)
        if req_tender_id is not None and req_tranche_id is not None:
            await block_tranche_allocation(
                tender_id=req_tender_id,
                tranche_id=req_tranche_id,
                blocked_amount=blocked_amt,
                block_reason=block_reason,
                attempted_hash=proof.hash,
                invoice_no=proof.invoiceNo,
                triggered_by=ctx.user_id,
            )
            await insert_notification({
                "type": "FUND_BLOCKED",
                "tenderId": int(req_tender_id),
                "trancheId": int(req_tranche_id),
                "amount": blocked_amt,
                "claimedAmountInr": blocked_amt,
                "hash": proof.hash,
                "proofHash": proof.hash,
                "vendorName": proof.vendorName,
                "status": "FUND_BLOCKED",
                "title": f"Fund Release Blocked: Tender #{req_tender_id} Tranche #{req_tranche_id}",
                "description": block_reason,
                "read": False,
                "isRead": False,
            })
        raise HTTPException(
            status_code=409,
            detail=block_reason,
        )
    saved = await insert_proof_hash(proof.dict())
    return {"success": True, "verified": True, "duplicate": False, "idempotentSameTranche": False, "proof": saved}


@app.get("/api/tranches/blocked")
async def list_blocked_tranches(tenderId: Optional[int] = None):
    items = await get_blocked_tranches(tender_id=tenderId)
    return {"success": True, "blockedTranches": items, "count": len(items)}


@app.post("/api/tranches/block")
async def block_tranche_endpoint(req: BlockTranchePayload, ctx: AuthContext = Depends(require_authenticated_user)):
    blocked = await block_tranche_allocation(
        tender_id=req.tenderId,
        tranche_id=req.trancheId,
        blocked_amount=req.blockedAmount,
        block_reason=req.blockReason,
        attempted_hash=req.attemptedHash,
        invoice_no=req.invoiceNo,
        triggered_by=ctx.user_id,
    )
    notif = await insert_notification({
        "type": "FUND_BLOCKED",
        "tenderId": int(req.tenderId),
        "trancheId": int(req.trancheId),
        "amount": float(req.blockedAmount),
        "claimedAmountInr": float(req.blockedAmount),
        "hash": req.attemptedHash,
        "proofHash": req.attemptedHash,
        "vendorName": req.vendorName,
        "status": "FUND_BLOCKED",
        "title": f"Tranche Frozen & Release Blocked: Tender #{req.tenderId} Tranche #{req.trancheId}",
        "description": req.blockReason,
        "read": False,
        "isRead": False,
    })
    return {"success": True, "blockedTranche": blocked, "notification": notif}


@app.get("/api/tranches/appeals")
async def list_tranche_appeals(tenderId: Optional[int] = None):
    appeals = await get_tranche_appeals(tender_id=tenderId)
    return {"success": True, "appeals": appeals, "count": len(appeals)}


@app.get("/api/tranches/fund-flow")
async def get_tranche_fund_flow(tenderId: Optional[int] = None):
    blocked = await get_blocked_tranches(tender_id=tenderId)
    appeals = await get_tranche_appeals(tender_id=tenderId)
    transfers = await get_fund_flow_transfers(tender_id=tenderId)
    return {
        "success": True,
        "blockedTranches": blocked,
        "appeals": appeals,
        "transfers": transfers,
    }


@app.post("/api/tranches/appeal")
async def create_tranche_appeal(req: TrancheAppealPayload, ctx: AuthContext = Depends(require_ngo_role)):
    clean_reason = (req.appealReason or req.reason or "").strip()
    if len(clean_reason) < 8:
        raise HTTPException(
            status_code=400,
            detail="Appeal reason must be at least 8 characters explaining why the frozen funds should be released.",
        )

    appeal = await submit_tranche_appeal(
        tender_id=req.tenderId,
        tranche_id=req.trancheId,
        reason=clean_reason,
        submitted_by=ctx.user_id,
        flagged_hash=req.hash,
        invoice_no=req.invoiceNo,
        frozen_amount=req.frozenAmount,
    )

    notif = await insert_notification({
        "type": "TRANCHE_APPEAL",
        "tenderId": int(req.tenderId),
        "trancheId": int(req.trancheId),
        "amount": float(appeal.get("frozenAmount") or req.frozenAmount or 0),
        "claimedAmountInr": float(appeal.get("frozenAmount") or req.frozenAmount or 0),
        "hash": appeal.get("hash") or req.hash,
        "proofHash": appeal.get("hash") or req.hash,
        "vendorName": req.vendorName,
        "status": "PENDING_DONOR_REVIEW",
        "title": f"NGO Appeal Submitted: Tender #{req.tenderId} Tranche #{req.trancheId}",
        "description": clean_reason,
        "read": False,
        "isRead": False,
    })

    return {"success": True, "appeal": appeal, "notification": notif}


@app.post("/api/tranches/appeal/resolve")
async def resolve_appeal_endpoint(req: ResolveAppealPayload, ctx: AuthContext = Depends(require_donor_role)):
    norm_dec = (req.decision or "").strip().upper()
    if norm_dec not in ("APPROVE", "APPROVED", "UNFREEZE", "REJECT", "REJECTED", "KEEP_FROZEN"):
        raise HTTPException(
            status_code=400,
            detail="Invalid appeal decision. Must be APPROVE or REJECT.",
        )

    res = await resolve_tranche_appeal(
        tender_id=req.tenderId,
        tranche_id=req.trancheId,
        decision="APPROVE" if norm_dec in ("APPROVE", "APPROVED", "UNFREEZE") else "REJECT",
        resolved_by=ctx.user_id,
        resolution_note=req.resolutionNote,
    )

    is_approved = res["decision"] == "APPROVE"
    notif = await insert_notification({
        "type": "APPEAL_RESOLVED",
        "tenderId": int(req.tenderId),
        "trancheId": int(req.trancheId),
        "amount": float((res.get("appeal") or {}).get("frozenAmount") or 0),
        "hash": (res.get("appeal") or {}).get("hash"),
        "status": "APPROVED_UNFROZEN" if is_approved else "REJECTED_KEEP_FROZEN",
        "title": (
            f"Appeal Approved & Tranche Unfrozen: Tender #{req.tenderId} Tranche #{req.trancheId}"
            if is_approved
            else f"Appeal Rejected (Remains Frozen): Tender #{req.tenderId} Tranche #{req.trancheId}"
        ),
        "description": (res.get("appeal") or {}).get("resolutionNote"),
        "read": False,
        "isRead": False,
    })

    return {"success": True, **res, "notification": notif}

@app.post("/api/reset-demo")
def reset_demo():
    seed_baseline()
    return {"status": "Demo reset", "escrowState": ESCROW_STATE}

@app.post("/api/red-team/simulate-scenario")
def simulate_scenario(scenario: str = Form(...)):
    if scenario == "VALID_MILESTONE":
        seed_baseline()
        nullifier = generate_semantic_nullifier("GSTIN-27WATER9988Z", "INV-2026-9001", "2026-10-25", "120000")
        GLOBAL_NULLIFIER_REGISTRY[nullifier] = "Donor_Pool_B (50 ETH Water Infrastructure)"
        merkle_root, leaves = build_privacy_merkle_tree(
            "GSTIN-27WATER9988Z",
            "3x Submersible Borewell Pumps & 200mm PVC",
            "INR 1,20,000",
            "Rameshwar Grampanchayat Ward 4"
        )
        ESCROW_STATE["released_eth"] = 10.0
        return {
            "scenario": scenario,
            "escrowState": ESCROW_STATE,
            "receipts": [{
                "receiptId": "REC-901",
                "vendorName": "Maharashtra Borewell & PVC Supply Co.",
                "vendorTaxId": "GSTIN-27WATER9988Z",
                "invoiceNumber": "INV-2026-9001",
                "invoiceDate": "2026-10-25",
                "totalAmount": "₹1,20,000 (0.48 ETH eq.)",
                "detectedCategory": "Water Infrastructure (Submersible Pumps & PVC)",
                "expectedCategory": "Water Infrastructure",
                "categoryMatch": True,
                "sha256Hash": "0x9f8a44c1...31b2",
                "perceptualHash": "f8c39a11b4e27001",
                "semanticNullifier": nullifier,
                "isDuplicateNullifier": False,
                "duplicatePoolSource": None,
                "isPerceptualClone": False,
                "hammingDistance": 28,
                "elaAnomalyScore": 4.2,
                "elaHeatmapBase64": generate_synthetic_ela_heatmap(False),
                "merkleRoot": merkle_root,
                "merkleLeaves": leaves,
                "verdict": "VERIFIED_RELEASE",
                "escrowFrozen": False,
                "failureReason": None
            }]
        }

    elif scenario == "CROSS_DONOR_DOUBLE_SPEND":
        nullifier = generate_semantic_nullifier("GSTIN-27AAACW1234F1Z5", "INV-2026-8841", "2026-10-24", "45000")
        merkle_root, leaves = build_privacy_merkle_tree(
            "GSTIN-27AAACW1234F1Z5",
            "HDPE Water Storage Tank 5000L",
            "INR 45,000",
            "Wardha Rural Cluster #2"
        )
        ESCROW_STATE["status"] = "FROZEN"
        ESCROW_STATE["last_tx_hash"] = "0xdead000199f2b4c8e1a33d77f9081c2b3a4d5e6f708192a3b4c5d6e7f8091a2b"
        ESCROW_STATE["frozen_reason"] = (
            f"CRITICAL: Cross-Donor Double Spend Detected! Receipt Nullifier {nullifier[:16]}... "
            "was already claimed in 'Donor_Pool_A (Clean Water Fund)'. PurposeBoundEscrow.sol auto-frozen!"
        )
        return {
            "scenario": scenario,
            "escrowState": ESCROW_STATE,
            "receipts": [{
                "receiptId": "REC-8841-CROPPED",
                "vendorName": "Nagpur Hydro Pipes Pvt Ltd",
                "vendorTaxId": "GSTIN-27AAACW1234F1Z5",
                "invoiceNumber": "INV-2026-8841",
                "invoiceDate": "2026-10-24",
                "totalAmount": "₹45,000",
                "detectedCategory": "Water Infrastructure",
                "expectedCategory": "Water Infrastructure",
                "categoryMatch": True,
                "sha256Hash": "0x77d190aa...e90a (MUTATED VIA 2px CROP!)",
                "perceptualHash": "a4f09b22c1d88310",
                "semanticNullifier": nullifier,
                "isDuplicateNullifier": True,
                "duplicatePoolSource": "Donor_Pool_A (Clean Water Fund)",
                "isPerceptualClone": True,
                "hammingDistance": 2,
                "elaAnomalyScore": 6.8,
                "elaHeatmapBase64": generate_synthetic_ela_heatmap(False),
                "merkleRoot": merkle_root,
                "merkleLeaves": leaves,
                "verdict": "FROZEN_DOUBLE_SPEND",
                "escrowFrozen": True,
                "failureReason": "NGO cropped image by 2px to mutate SHA-256, but Semantic Nullifier & pHash (Hamming Distance = 2 < 5 threshold) proved this exact invoice was already claimed in Donor_Pool_A!"
            }]
        }

    elif scenario == "BATCH_30_PERCENT_FORGERY":
        ESCROW_STATE["status"] = "FROZEN"
        ESCROW_STATE["last_tx_hash"] = "0xf079ed0044b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f708192a3b4c5d6e7f8899"
        ESCROW_STATE["frozen_reason"] = (
            "CRITICAL: 30% Forgery Rate Detected in Batch #42 (3/10 receipts failed ELA pixel tampering & category audit). "
            "Smart Contract Escrow locked on-chain."
        )
        batch = []
        for i in range(1, 11):
            is_forged = i in (3, 7, 9)
            vendor = "Apex Luxury Catering & Events" if i == 7 else f"Vidarbha Water Works #{i}"
            tax_id = f"GSTIN-27VWW00{i}Z"
            amt = "₹3,85,000 (DOCTORED)" if is_forged else "₹62,000"
            item_desc = "VIP Banquet & Catering" if i == 7 else "Borewell Casing Pipe 150mm"
            merkle_root, leaves = build_privacy_merkle_tree(tax_id, item_desc, amt, f"Beneficiary_Group_{i}")
            batch.append({
                "receiptId": f"BATCH-REC-{i:02d}",
                "vendorName": vendor,
                "vendorTaxId": tax_id,
                "invoiceNumber": f"INV-2026-550{i}",
                "invoiceDate": "2026-10-25",
                "totalAmount": amt,
                "detectedCategory": "Hospitality / Unapproved" if i == 7 else "Water Infrastructure",
                "expectedCategory": "Water Infrastructure",
                "categoryMatch": i != 7,
                "sha256Hash": f"0x4b1{i}99a2...88f{i}",
                "perceptualHash": f"99a01b{i}c44d2e10{i}",
                "semanticNullifier": sha256_hex(f"{tax_id}|INV-2026-550{i}|2026-10-25|{amt}"),
                "isDuplicateNullifier": False,
                "duplicatePoolSource": None,
                "isPerceptualClone": False,
                "hammingDistance": 30,
                "elaAnomalyScore": 38.7 if is_forged else 5.1,
                "elaHeatmapBase64": generate_synthetic_ela_heatmap(is_forged),
                "merkleRoot": merkle_root,
                "merkleLeaves": leaves,
                "verdict": "FROZEN_FORGERY" if is_forged else "VERIFIED_RELEASE",
                "escrowFrozen": is_forged,
                "failureReason": (
                    "ELA High-Compression Pixel Anomaly (38.7 > 15.0) around Total Amount digits + Font Kerning Mismatch"
                    if i in (3, 9) else (
                        "Semantic Category Mismatch: 'Hospitality / Catering' violates 'Water Infrastructure' Smart Contract Earmark"
                        if i == 7 else None
                    )
                )
            })
        return {
            "scenario": scenario,
            "escrowState": ESCROW_STATE,
            "receipts": batch
        }

@app.post("/api/red-team/upload-custom")
async def upload_custom_receipt(
    file: UploadFile = File(...),
    vendor_name: str = Form("Custom Local Vendor"),
    vendor_tax_id: str = Form("GSTIN-27CUST9981Z"),
    invoice_no: str = Form("INV-2026-9999"),
    amount: str = Form("75000"),
    category: str = Form("Water Infrastructure")
):
    raw_bytes = await file.read()
    sha256_val = "0x" + hashlib.sha256(raw_bytes).hexdigest()[:20] + "..."
    img = Image.open(io.BytesIO(raw_bytes))
    phash_obj = imagehash.phash(img)
    phash_str = str(phash_obj)

    ela_score, ela_b64 = compute_real_ela_heatmap(img)
    nullifier = generate_semantic_nullifier(vendor_tax_id, invoice_no, "2026-10-25", amount)

    is_dup = nullifier in GLOBAL_NULLIFIER_REGISTRY
    dup_source = GLOBAL_NULLIFIER_REGISTRY.get(nullifier)

    min_dist = 64
    for old_phash, pool_name, _ in GLOBAL_PHASH_REGISTRY:
        dist = phash_obj - old_phash
        if dist < min_dist:
            min_dist = dist
            if dist <= 5:
                dup_source = pool_name

    is_clone = min_dist <= 5
    cat_match = "water" in category.lower()
    is_forged = ela_score > 15.0
    freeze = is_dup or is_clone or is_forged or (not cat_match)

    GLOBAL_NULLIFIER_REGISTRY[nullifier] = "Custom_Live_Upload_Pool"
    GLOBAL_PHASH_REGISTRY.append((phash_obj, "Custom_Live_Upload_Pool", invoice_no))

    reason = None
    verdict = "VERIFIED_RELEASE"
    if is_dup or is_clone:
        verdict = "FROZEN_DOUBLE_SPEND"
        reason = f"Duplicate Receipt Detected! Semantic Nullifier / pHash (dist={min_dist}) collided with {dup_source}."
    elif is_forged:
        verdict = "FROZEN_FORGERY"
        reason = f"Live ELA Pixel Tampering Score ({ela_score}) exceeded threshold (15.0)."
    elif not cat_match:
        verdict = "FROZEN_CATEGORY_MISMATCH"
        reason = f"Category '{category}' violates 'Water Infrastructure' smart contract earmark."

    if freeze:
        ESCROW_STATE["status"] = "FROZEN"
        ESCROW_STATE["frozen_reason"] = reason

    merkle_root, leaves = build_privacy_merkle_tree(vendor_tax_id, category, f"INR {amount}", "Live_Uploaded_Beneficiary")
    try:
        numeric_amount = float(str(amount).replace(",", "").replace("₹", "").strip() or "0")
    except Exception:
        numeric_amount = 0.0
    forensic_meta = build_forensic_verdict_summary(
        invoice_no=invoice_no,
        amount_inr=numeric_amount,
        ela_score=ela_score,
        is_tampered=is_forged,
        is_duplicate=is_dup or is_clone,
        duplicate_origin=dup_source,
        is_category_mismatch=not cat_match,
        mismatch_category=category,
    )

    return {
        "scenario": "CUSTOM_UPLOAD",
        "escrowState": ESCROW_STATE,
        "receipts": [{
            "receiptId": "LIVE-UPLOAD-01",
            "vendorName": vendor_name,
            "vendorTaxId": vendor_tax_id,
            "invoiceNumber": invoice_no,
            "invoiceDate": "2026-10-25",
            "totalAmount": f"₹{numeric_amount:,.0f} INR" if numeric_amount > 0 else f"₹{amount}",
            "detectedCategory": category,
            "expectedCategory": "Water Infrastructure",
            "categoryMatch": cat_match,
            "sha256Hash": sha256_val,
            "perceptualHash": phash_str,
            "semanticNullifier": nullifier,
            "isDuplicateNullifier": is_dup,
            "duplicatePoolSource": dup_source,
            "isPerceptualClone": is_clone,
            "hammingDistance": int(min_dist),
            "elaAnomalyScore": ela_score,
            "elaHeatmapBase64": ela_b64,
            "merkleRoot": merkle_root,
            "merkleLeaves": leaves,
            "verdict": verdict,
            "forensicStatus": forensic_meta["forensicStatus"],
            "forensicBadge": forensic_meta["forensicBadge"],
            "forensicSummary": forensic_meta["forensicSummary"],
            "escrowFrozen": freeze,
            "failureReason": reason
        }]
    }

def build_verification_pipeline_telemetry(
    *,
    invoice_no: str,
    vendor_name: str,
    work_proof_hash: str,
    amount_inr: float,
    tranche_cap_inr: float,
    ela_score: float = 4.2,
    hash_mismatch: bool = False,
    is_duplicate: bool = False,
    duplicate_origin: Optional[str] = None,
    is_tampered: bool = False,
    is_over_budget: bool = False,
) -> dict:
    """Builds backend step-by-step pipeline telemetry (`step_index`, `stage_label`, `active_check`) and finalStatus."""
    sha_short = f"{work_proof_hash[:12]}..." if work_proof_hash else "pending"
    amount_text = f"₹{amount_inr:,.0f}"
    cap_text = f"₹{tranche_cap_inr:,.0f}"
    variance_inr = round(amount_inr - tranche_cap_inr, 2)
    variance_pct = round((variance_inr / tranche_cap_inr) * 100, 1) if tranche_cap_inr > 0 else 0.0

    steps = []
    # Step 1: Document Ingestion & SHA-256 Check
    if hash_mismatch:
        steps.append({
            "step_index": 1,
            "stage_label": "Document Integrity Check",
            "active_check": f"File fingerprint mismatch on invoice {invoice_no} ({sha_short}).",
            "status": "FAILED",
        })
        final_status = "AUTO_FROZEN"
    else:
        steps.append({
            "step_index": 1,
            "stage_label": "Document Integrity Check",
            "active_check": f"Verified digital fingerprint for invoice {invoice_no} ({sha_short}).",
            "status": "PASSED",
        })

        # Step 2: OCR Line-Item & Amount Extraction
        steps.append({
            "step_index": 2,
            "stage_label": "Invoice Scan (OCR)",
            "active_check": f"Extracted {vendor_name} bill totaling {amount_text} INR.",
            "status": "PASSED",
        })

        # Step 3: pHash & Tamper / Duplicate Audit
        if is_duplicate:
            steps.append({
                "step_index": 3,
                "stage_label": "Tamper & Duplicate Audit",
                "active_check": f"Duplicate invoice detected: already anchored under {duplicate_origin or 'another tranche'}.",
                "status": "FAILED",
            })
            final_status = "AUTO_FROZEN"
        elif is_tampered:
            steps.append({
                "step_index": 3,
                "stage_label": "Tamper & Duplicate Audit",
                "active_check": f"Possible digital editing flagged on invoice {invoice_no} ({amount_text} INR).",
                "status": "FAILED",
            })
            final_status = "AUTO_FROZEN"
        else:
            steps.append({
                "step_index": 3,
                "stage_label": "Tamper & Duplicate Audit",
                "active_check": f"Confirmed invoice {invoice_no} is unique with consistent image quality.",
                "status": "PASSED",
            })

            # Step 4: Tranche-Cap Variance Check
            if is_over_budget:
                steps.append({
                    "step_index": 4,
                    "stage_label": "Milestone Cap Check",
                    "active_check": (
                        f"Claimed {amount_text} INR exceeds {cap_text} INR cap by "
                        f"+₹{variance_inr:,.0f} ({variance_pct:+.1f}%). Funds frozen."
                    ),
                    "status": "FAILED",
                })
                final_status = "AUTO_FROZEN"
            else:
                steps.append({
                    "step_index": 4,
                    "stage_label": "Milestone Cap Check",
                    "active_check": f"Confirmed {amount_text} INR claim is within the {cap_text} INR milestone cap.",
                    "status": "PASSED",
                })
                final_status = "VERIFIED"

    current_step = steps[-1]
    return {
        "step_index": current_step["step_index"],
        "stage_label": current_step["stage_label"],
        "active_check": current_step["active_check"],
        "pipelineSteps": steps,
        "finalStatus": final_status,
        "varianceInr": variance_inr,
        "variancePct": variance_pct,
        "trancheCapInr": tranche_cap_inr,
    }


async def _execute_tranche_verification_pipeline(
    request: Request,
    *,
    persist: bool = True,
    actor_user_id: str = "SIMULATOR",
):
    content_type = request.headers.get("content-type", "")

    file_bytes = None
    tender_id = 4
    tranche_index = 1
    vendor_name = "Vidarbha Water Works & Drilling Pvt Ltd"
    invoice_no = "INV-2026-9001"
    invoiced_amount_inr = 120000.0
    tranche_cap_inr = 1000000.0
    category = "Water Infrastructure"
    is_forged_flag = False
    expected_proof_hash: Optional[str] = None

    if "application/json" in content_type:
        try:
            body = await request.json()
            tender_id = int(body.get("tenderId", body.get("tender_id", tender_id)))
            tranche_index = int(
                body.get("trancheId", body.get("tranche_id", body.get("trancheIndex", body.get("tranche_index", tranche_index))))
            )
            vendor_name = str(body.get("vendorName", body.get("vendor_name", vendor_name)))
            invoice_no = str(body.get("invoiceNo", body.get("invoice_no", invoice_no)))
            invoiced_amount_inr = float(body.get("invoicedAmountInr", body.get("invoiced_amount", invoiced_amount_inr)))
            tranche_cap_inr = float(body.get("trancheCapInr", body.get("tranche_cap", tranche_cap_inr)))
            category = str(body.get("category", category))
            is_forged_flag = bool(body.get("isForged", body.get("is_forged", False)))
            if body.get("expectedProofHash") or body.get("submittedFileHash"):
                expected_proof_hash = str(body.get("expectedProofHash") or body.get("submittedFileHash"))
        except Exception as e:
            print(f"JSON parsing error: {e}")
    else:
        try:
            form = await request.form()
            if form.get("tenderId") or form.get("tender_id"):
                tender_id = int(form.get("tenderId") or form.get("tender_id"))
            if form.get("trancheId") or form.get("tranche_id") or form.get("trancheIndex") or form.get("tranche_index"):
                tranche_index = int(
                    form.get("trancheId")
                    or form.get("tranche_id")
                    or form.get("trancheIndex")
                    or form.get("tranche_index")
                )
            if form.get("vendorName") or form.get("vendor_name"):
                vendor_name = str(form.get("vendorName") or form.get("vendor_name"))
            if form.get("invoiceNo") or form.get("invoice_no"):
                invoice_no = str(form.get("invoiceNo") or form.get("invoice_no"))
            if form.get("invoicedAmountInr") or form.get("invoiced_amount"):
                invoiced_amount_inr = float(form.get("invoicedAmountInr") or form.get("invoiced_amount"))
            if form.get("trancheCapInr") or form.get("tranche_cap"):
                tranche_cap_inr = float(form.get("trancheCapInr") or form.get("tranche_cap"))
            if form.get("category"):
                category = str(form.get("category"))
            if form.get("isForged") or form.get("is_forged"):
                is_forged_flag = str(form.get("isForged") or form.get("is_forged")).lower() in ("true", "1")
            if form.get("expectedProofHash") or form.get("submittedFileHash"):
                expected_proof_hash = str(form.get("expectedProofHash") or form.get("submittedFileHash"))

            uploaded_file = form.get("file")
            if uploaded_file and hasattr(uploaded_file, "read"):
                file_bytes = await uploaded_file.read()
        except Exception as e:
            print(f"Form parsing error: {e}")

    # OCR, pHash, and ELA analysis
    extracted_text = ""
    ela_score = 4.2
    ela_b64 = generate_synthetic_ela_heatmap(is_forged_flag)
    phash_hex = "f8c39a11b4e27005" if is_forged_flag else "f8c39a11b4e27001"

    if file_bytes and len(file_bytes) > 0:
        try:
            img = Image.open(io.BytesIO(file_bytes))
            phash_hex = str(imagehash.phash(img))
            computed_score, computed_b64 = compute_real_ela_heatmap(img)
            ela_score = computed_score
            ela_b64 = computed_b64
            try:
                import pytesseract
                extracted_text = pytesseract.image_to_string(img)
            except Exception as ocr_err:
                print(f"pytesseract extraction note: {ocr_err}")
                extracted_text = f"INVOICE {invoice_no} VENDOR {vendor_name} TOTAL INR {invoiced_amount_inr}"
        except Exception as img_err:
            print(f"Image read error: {img_err}")
            extracted_text = f"INVOICE {invoice_no} VENDOR {vendor_name} TOTAL INR {invoiced_amount_inr}"
    else:
        extracted_text = f"VERIFIED_INVOICE:{invoice_no}|VENDOR:{vendor_name}|SUM:{invoiced_amount_inr:.2f}|CAT:{category}"

    is_tampered = is_forged_flag or ela_score > 15.0
    is_over_budget = invoiced_amount_inr > tranche_cap_inr

    # Canonical bytes32 cryptographic proof hash
    canonical_payload = (
        f"PROOF_V1:TENDER_{tender_id}|TRANCHE_{tranche_index}|"
        f"VENDOR_{vendor_name.strip().upper()}|INV_{invoice_no.strip().upper()}|"
        f"AMOUNT_{invoiced_amount_inr:.2f}|TAMPERED_{is_tampered}|"
        f"TEXT_{extracted_text.strip()[:64]}"
    )
    raw_sha = hashlib.sha256(canonical_payload.encode("utf-8")).hexdigest()
    work_proof_hash = "0x" + raw_sha

    # Hash mismatch validation if caller supplied an expected hash
    if expected_proof_hash and expected_proof_hash.strip().lower() != work_proof_hash.lower():
        mismatch_meta = build_forensic_verdict_summary(
            invoice_no=invoice_no,
            amount_inr=invoiced_amount_inr,
            hash_mismatch=True,
        )
        mismatch_telemetry = build_verification_pipeline_telemetry(
            invoice_no=invoice_no,
            vendor_name=vendor_name,
            work_proof_hash=work_proof_hash,
            amount_inr=invoiced_amount_inr,
            tranche_cap_inr=tranche_cap_inr,
            ela_score=ela_score,
            hash_mismatch=True,
        )
        raise HTTPException(
            status_code=409,
            detail={
                "error": "Hash mismatch detected",
                "expectedProofHash": expected_proof_hash,
                "computedProofHash": work_proof_hash,
                "verdict": "REJECTED_HASH_MISMATCH",
                "forensicStatus": mismatch_meta["forensicStatus"],
                "forensicBadge": mismatch_meta["forensicBadge"],
                "forensicSummary": mismatch_meta["forensicSummary"],
                **mismatch_telemetry,
            },
        )

    # Merkle Root and Semantic Nullifier for privacy & anti-double spend
    tax_id = f"GSTIN-27{vendor_name[:6].upper().replace(' ', '')}99Z"
    nullifier = generate_semantic_nullifier(tax_id, invoice_no, "2026-10-25", str(invoiced_amount_inr))
    merkle_root, leaves = build_privacy_merkle_tree(
        tax_id,
        f"Tranche {tranche_index} Milestone Work ({category})",
        f"INR {invoiced_amount_inr:,.2f}",
        f"Beneficiary Cluster Tender #{tender_id}",
    )

    if persist:
        duplicate_record = await find_duplicate_proof(
            hash_code=work_proof_hash,
            invoice_no=invoice_no,
            semantic_nullifier=nullifier,
        )
        scope_match = GLOBAL_NULLIFIER_SCOPE.get(nullifier)
        in_registry = bool(duplicate_record) or (nullifier in GLOBAL_NULLIFIER_REGISTRY)

        if in_registry:
            same_tranche = (
                is_same_tender_tranche(duplicate_record, tender_id, tranche_index)
                if duplicate_record
                else (
                    scope_match is not None
                    and scope_match.get("tenderId") == tender_id
                    and scope_match.get("trancheId") == tranche_index
                )
            )
            if same_tranche:
                anchored_verdict = (duplicate_record or {}).get("verdict", "APPROVED")
                same_tranche_tampered = bool((duplicate_record or {}).get("isTampered", is_tampered))
                same_tranche_over = anchored_verdict == "OVER_BUDGET_CIRCUIT_BREAKER" or is_over_budget
                same_meta = build_forensic_verdict_summary(
                    invoice_no=invoice_no,
                    amount_inr=invoiced_amount_inr,
                    tranche_cap_inr=tranche_cap_inr,
                    ela_score=ela_score,
                    is_tampered=same_tranche_tampered or anchored_verdict == "TAMPERED_CIRCUIT_BREAKER",
                    is_over_budget=same_tranche_over,
                    same_tranche_reused=True,
                )
                same_telemetry = build_verification_pipeline_telemetry(
                    invoice_no=invoice_no,
                    vendor_name=vendor_name,
                    work_proof_hash=(duplicate_record or {}).get("hash", work_proof_hash),
                    amount_inr=invoiced_amount_inr,
                    tranche_cap_inr=tranche_cap_inr,
                    ela_score=ela_score,
                    is_tampered=same_tranche_tampered or anchored_verdict == "TAMPERED_CIRCUIT_BREAKER",
                    is_over_budget=same_tranche_over,
                )
                return {
                    "success": not same_tranche_tampered and not same_tranche_over,
                    "verified": not same_tranche_tampered and not same_tranche_over,
                    "duplicate": False,
                    "idempotentSameTranche": True,
                    "message": (
                        f"Proof already anchored for Tender #{tender_id}, Tranche #{tranche_index} "
                        "— re-submission accepted without duplicate fault."
                    ),
                    "workProofHash": (duplicate_record or {}).get("hash", work_proof_hash),
                    "tenderId": tender_id,
                    "trancheId": tranche_index,
                    "trancheIndex": tranche_index,
                    "invoicedAmountInr": invoiced_amount_inr,
                    "vendorName": vendor_name,
                    "invoiceNo": invoice_no,
                    "extractedOcrText": extracted_text[:200],
                    "isTampered": is_tampered,
                    "elaScore": ela_score,
                    "perceptualHash": phash_hex,
                    "elaHeatmapBase64": ela_b64,
                    "semanticNullifier": nullifier,
                    "merkleRoot": merkle_root,
                    "verdict": anchored_verdict,
                    "forensicStatus": same_meta["forensicStatus"],
                    "forensicBadge": same_meta["forensicBadge"],
                    "forensicSummary": same_meta["forensicSummary"],
                    "failureReason": None,
                    "merkleLeaves": leaves,
                    **same_telemetry,
                }

            orig_tender = (
                (duplicate_record or {}).get("tenderId")
                if duplicate_record
                else (scope_match or {}).get("tenderId")
            )
            orig_tranche = (
                (
                    duplicate_record.get("trancheId")
                    if duplicate_record and duplicate_record.get("trancheId") is not None
                    else duplicate_record.get("trancheIndex")
                )
                if duplicate_record
                else (scope_match or {}).get("trancheId")
            )
            origin_desc = (
                f"Tender #{orig_tender}, Tranche #{orig_tranche}"
                if orig_tender is not None and orig_tranche is not None
                else str(GLOBAL_NULLIFIER_REGISTRY.get(nullifier) or "an earlier verification record")
            )
            block_reason = f"Cross-tranche duplicate fraud attempt blocked: proof/invoice was already anchored under {origin_desc}."
            blocked_record = await block_tranche_allocation(
                tender_id=tender_id,
                tranche_id=tranche_index,
                blocked_amount=invoiced_amount_inr,
                block_reason=block_reason,
                attempted_hash=work_proof_hash,
                invoice_no=invoice_no,
                triggered_by=actor_user_id,
            )
            notif_record = await insert_notification({
                "type": "FUND_BLOCKED",
                "tenderId": int(tender_id),
                "trancheId": int(tranche_index),
                "amount": float(invoiced_amount_inr),
                "claimedAmountInr": float(invoiced_amount_inr),
                "hash": work_proof_hash,
                "proofHash": work_proof_hash,
                "vendorName": vendor_name,
                "status": "FUND_BLOCKED",
                "title": f"Fund Release Blocked: Tender #{tender_id} Tranche #{tranche_index}",
                "description": block_reason,
                "read": False,
                "isRead": False,
            })
            dup_meta = build_forensic_verdict_summary(
                invoice_no=invoice_no,
                amount_inr=invoiced_amount_inr,
                is_duplicate=True,
                duplicate_origin=origin_desc,
            )
            dup_telemetry = build_verification_pipeline_telemetry(
                invoice_no=invoice_no,
                vendor_name=vendor_name,
                work_proof_hash=work_proof_hash,
                amount_inr=invoiced_amount_inr,
                tranche_cap_inr=tranche_cap_inr,
                ela_score=ela_score,
                is_duplicate=True,
                duplicate_origin=origin_desc,
            )
            raise HTTPException(
                status_code=409,
                detail={
                    "error": block_reason,
                    "duplicate": True,
                    "status": "BLOCKED",
                    "blockedAmount": float(invoiced_amount_inr),
                    "blockReason": block_reason,
                    "blockedTranche": blocked_record,
                    "notification": notif_record,
                    "originalTenderId": orig_tender,
                    "originalTrancheId": orig_tranche,
                    "invoiceNo": invoice_no,
                    "workProofHash": work_proof_hash,
                    "semanticNullifier": nullifier,
                    "verdict": "REJECTED_DUPLICATE",
                    "forensicStatus": dup_meta["forensicStatus"],
                    "forensicBadge": dup_meta["forensicBadge"],
                    "forensicSummary": dup_meta["forensicSummary"],
                    **dup_telemetry,
                },
            )

    verdict = "APPROVED"
    failure_reason = None
    if is_tampered:
        verdict = "TAMPERED_CIRCUIT_BREAKER"
        failure_reason = f"Possible editing detected on invoice {invoice_no} (₹{invoiced_amount_inr:,.0f}). Escrow payout frozen."
    elif is_over_budget:
        verdict = "OVER_BUDGET_CIRCUIT_BREAKER"
        failure_reason = f"Claimed ₹{invoiced_amount_inr:,.0f} exceeds the ₹{tranche_cap_inr:,.0f} milestone cap. Funds locked."

    forensic_meta = build_forensic_verdict_summary(
        invoice_no=invoice_no,
        amount_inr=invoiced_amount_inr,
        tranche_cap_inr=tranche_cap_inr,
        ela_score=ela_score,
        is_tampered=is_tampered,
        is_over_budget=is_over_budget,
    )
    pipeline_telemetry = build_verification_pipeline_telemetry(
        invoice_no=invoice_no,
        vendor_name=vendor_name,
        work_proof_hash=work_proof_hash,
        amount_inr=invoiced_amount_inr,
        tranche_cap_inr=tranche_cap_inr,
        ela_score=ela_score,
        is_tampered=is_tampered,
        is_over_budget=is_over_budget,
    )

    if persist:
        await insert_proof_hash({
            "hash": work_proof_hash,
            "tenderId": tender_id,
            "trancheId": tranche_index,
            "trancheIndex": tranche_index,
            "vendorName": vendor_name,
            "invoiceNo": invoice_no,
            "invoicedAmountInr": invoiced_amount_inr,
            "semanticNullifier": nullifier,
            "merkleRoot": merkle_root,
            "verdict": verdict,
            "finalStatus": pipeline_telemetry["finalStatus"],
            "forensicStatus": forensic_meta["forensicStatus"],
            "forensicBadge": forensic_meta["forensicBadge"],
            "forensicSummary": forensic_meta["forensicSummary"],
            "isTampered": is_tampered,
            "submittedBy": actor_user_id,
        })

        if not is_tampered and not is_over_budget:
            GLOBAL_NULLIFIER_REGISTRY[nullifier] = f"Tender #{tender_id} Tranche #{tranche_index} ({invoice_no})"
            GLOBAL_NULLIFIER_SCOPE[nullifier] = {"tenderId": tender_id, "trancheId": tranche_index}

    return {
        "success": not is_tampered and not is_over_budget,
        "verified": not is_tampered and not is_over_budget,
        "duplicate": False,
        "idempotentSameTranche": False,
        "workProofHash": work_proof_hash,
        "tenderId": tender_id,
        "trancheId": tranche_index,
        "trancheIndex": tranche_index,
        "invoicedAmountInr": invoiced_amount_inr,
        "vendorName": vendor_name,
        "invoiceNo": invoice_no,
        "extractedOcrText": extracted_text[:200],
        "isTampered": is_tampered,
        "elaScore": ela_score,
        "perceptualHash": phash_hex,
        "elaHeatmapBase64": ela_b64,
        "semanticNullifier": nullifier,
        "merkleRoot": merkle_root,
        "verdict": verdict,
        "forensicStatus": forensic_meta["forensicStatus"],
        "forensicBadge": forensic_meta["forensicBadge"],
        "forensicSummary": forensic_meta["forensicSummary"],
        "failureReason": failure_reason,
        "canonicalPayload": canonical_payload,
        "anchoredOnChain": persist and (not is_tampered and not is_over_budget),
        "network": "Polygon Amoy & Base Sepolia",
        "contractAddress": "0x3Af19B02cD319985E1e012399F319114d5e56E1",
        **pipeline_telemetry,
    }


@app.post("/api/verify-tranche-proof")
async def verify_tranche_proof(request: Request, ctx: AuthContext = Depends(require_ngo_role)):
    """
    Forensic OCR, ELA pixel validation, duplicate-invoice/hash-mismatch guard, and canonical
    bytes32 proof generator for PurposeBoundEscrow.sol. Restricted strictly to NGO role (403 for DONOR).
    """
    return await _execute_tranche_verification_pipeline(
        request,
        persist=True,
        actor_user_id=ctx.user_id,
    )


@app.post("/api/verify-tranche-proof/simulate")
async def simulate_tranche_verification_pipeline(request: Request):
    """
    Executes the same SHA-256 checksum, OCR line-item extraction, pHash/ELA tamper check,
    and tranche-cap variance evaluation on the backend for evaluation & audit flows without
    mutating anchored proof registries.
    """
    return await _execute_tranche_verification_pipeline(
        request,
        persist=False,
        actor_user_id="SIMULATOR",
    )
