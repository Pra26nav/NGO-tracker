import os
import re
import hashlib
from datetime import datetime, timezone
from typing import Optional, Dict, Any, List
from dotenv import load_dotenv

# Load environment variables from apps/verifier-api/.env or current working directory
_env_path = os.path.join(os.path.dirname(__file__), ".env")
if os.path.exists(_env_path):
    load_dotenv(_env_path)
load_dotenv()

MONGODB_URI: str = os.getenv("MONGODB_URI", "").strip()
MONGODB_DB_NAME: str = os.getenv("MONGODB_DB_NAME", "black_hole_ledger").strip()

# Async client and database reference
mongo_client: Optional[Any] = None
mongo_db: Optional[Any] = None
is_mongo_connected: bool = False

# In-memory storage fallbacks (active whenever MONGODB_URI is unset or unreachable)
MEMORY_USERS: Dict[str, Dict[str, Any]] = {}
MEMORY_USER_ACTIVITY: Dict[str, Dict[str, Any]] = {}
MEMORY_HASH_LEDGER: List[Dict[str, Any]] = []
MEMORY_NOTIFICATIONS: List[Dict[str, Any]] = []
MEMORY_PROOF_HASHES: Dict[str, Dict[str, Any]] = {}
MEMORY_BLOCKED_TRANCHES: Dict[str, Dict[str, Any]] = {}
MEMORY_TRANCHE_APPEALS: Dict[str, Dict[str, Any]] = {}
MEMORY_FUND_FLOW_TRANSFERS: List[Dict[str, Any]] = []


def hash_password(password: str) -> str:
    """Deterministic salted hash for user passwords."""
    salt = os.getenv("AUTH_SALT") or os.getenv("AUTH_SECRET") or "BHL_SALT_2026_SECURE"
    return hashlib.sha256(f"{salt}:{password}".encode("utf-8")).hexdigest()


def verify_password(password: str, stored_hash: str) -> bool:
    """Constant-time password hash comparison."""
    import hmac
    candidate = hash_password(password)
    return hmac.compare_digest(candidate, stored_hash or "")


def sanitize_doc(doc: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    """Remove or format ObjectId so documents can be JSON serialized."""
    if not doc:
        return None
    cleaned = dict(doc)
    if "_id" in cleaned:
        cleaned["_id"] = str(cleaned["_id"])
    return cleaned


async def init_db() -> bool:
    """Initialize AsyncMongoClient on lifespan startup and verify connection via ping."""
    global mongo_client, mongo_db, is_mongo_connected

    if not MONGODB_URI:
        print("[MongoDB] MONGODB_URI is not set. Operating in in-memory fallback mode.")
        is_mongo_connected = False
        return False

    try:
        from pymongo import AsyncMongoClient

        print(f"[MongoDB] Initializing AsyncMongoClient for database '{MONGODB_DB_NAME}'...")
        client_kwargs = {
            "serverSelectionTimeoutMS": 4000,
            "connectTimeoutMS": 4000,
        }
        try:
            import certifi
            client_kwargs["tlsCAFile"] = certifi.where()
        except Exception:
            pass

        # Server selection timeout ensures fast fallback if cluster is unreachable
        mongo_client = AsyncMongoClient(MONGODB_URI, **client_kwargs)
        
        # Ping admin to verify connectivity
        await mongo_client.admin.command("ping")
        mongo_db = mongo_client[MONGODB_DB_NAME]
        is_mongo_connected = True
        print(f"[MongoDB] ✓ Connected successfully to MongoDB Atlas database: '{MONGODB_DB_NAME}'")
        return True
    except Exception as e:
        print(f"[MongoDB] ⚠ Failed to connect to MongoDB Atlas ({e}). Falling back to in-memory store.")
        is_mongo_connected = False
        if mongo_client:
            try:
                await mongo_client.close()
            except Exception:
                pass
            mongo_client = None
        mongo_db = None
        return False


async def close_db():
    """Cleanly close AsyncMongoClient on lifespan shutdown."""
    global mongo_client, mongo_db, is_mongo_connected
    if mongo_client:
        try:
            await mongo_client.close()
            print("[MongoDB] AsyncMongoClient closed cleanly.")
        except Exception as e:
            print(f"[MongoDB] Error closing AsyncMongoClient: {e}")
        mongo_client = None
        mongo_db = None
    is_mongo_connected = False


def get_db_status() -> Dict[str, Any]:
    """Expose connection status safely without leaking MONGODB_URI credentials."""
    return {
        "connected": bool(is_mongo_connected),
        "db_name": MONGODB_DB_NAME if is_mongo_connected else None,
        "mode": "mongodb_atlas" if is_mongo_connected else "in_memory_fallback",
    }


# ── USERS COLLECTION ─────────────────────────────────────────────
async def find_existing_user(
    user_id: Optional[str] = None,
    email: Optional[str] = None,
) -> Optional[Dict[str, Any]]:
    """
    Case-insensitive lookup checking whether either a username/userId OR email
    already exists in MongoDB Atlas (or in-memory fallback).
    """
    clean_uid = (user_id or "").strip()
    clean_email = (email or "").strip()
    candidates_lower = {v.lower() for v in (clean_uid, clean_email) if v}
    if not candidates_lower:
        return None

    if is_mongo_connected and mongo_db is not None:
        try:
            or_clauses: List[Dict[str, Any]] = []
            for val in (clean_uid, clean_email):
                if not val:
                    continue
                lower_val = val.lower()
                regex_clause = {"$regex": f"^{re.escape(val)}$", "$options": "i"}
                or_clauses.append({"userIdLower": lower_val})
                or_clauses.append({"email": lower_val})
                or_clauses.append({"userId": regex_clause})
                or_clauses.append({"email": regex_clause})

            doc = await mongo_db["users"].find_one({"$or": or_clauses})
            if doc:
                return sanitize_doc(doc)
        except Exception as e:
            print(f"[MongoDB] find_existing_user error: {e}")

    # In-memory fallback (case-insensitive across both userId and email)
    for u in MEMORY_USERS.values():
        existing_uid = str(u.get("userId", "")).strip().lower()
        existing_email = str(u.get("email", "")).strip().lower()
        if existing_uid in candidates_lower or existing_email in candidates_lower:
            return dict(u)
    return None


async def get_user_by_id_or_email(identifier: str) -> Optional[Dict[str, Any]]:
    clean = (identifier or "").strip()
    if not clean:
        return None
    return await find_existing_user(user_id=clean, email=clean)


async def save_user(user_data: Dict[str, Any]) -> Dict[str, Any]:
    raw_user_id = (user_data.get("userId") or "").strip()
    user_id = raw_user_id or f"USR-{user_data.get('role', 'DONOR')}-{int(datetime.now().timestamp())}"
    clean_email = user_data.get("email", "").strip().lower()
    doc = {
        "userId": user_id,
        "userIdLower": user_id.lower(),
        "email": clean_email,
        "password_hash": user_data.get("password_hash") or hash_password(user_data.get("password", "")),
        "role": user_data.get("role", "DONOR"),
        "fullName": user_data.get("fullName", ""),
        "organizationName": user_data.get("organizationName", ""),
        "linkedUpiOrBank": user_data.get("linkedUpiOrBank", None),
        "isVerified": user_data.get("isVerified", True),
        "updatedAt": datetime.now(timezone.utc).isoformat(),
    }

    if is_mongo_connected and mongo_db is not None:
        try:
            await mongo_db["users"].update_one(
                {"userId": user_id},
                {"$set": doc, "$setOnInsert": {"createdAt": datetime.now(timezone.utc).isoformat()}},
                upsert=True
            )
            saved = await mongo_db["users"].find_one({"userId": user_id})
            return sanitize_doc(saved) or doc
        except Exception as e:
            print(f"[MongoDB] save_user error: {e}")

    # In-memory fallback
    MEMORY_USERS[user_id] = doc
    return doc


async def update_user_profile(user_id: str, updates: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    clean_uid = (user_id or "").strip()
    updates["updatedAt"] = datetime.now(timezone.utc).isoformat()
    if is_mongo_connected and mongo_db is not None:
        try:
            regex_uid = {"$regex": f"^{re.escape(clean_uid)}$", "$options": "i"}
            await mongo_db["users"].update_one(
                {"$or": [{"userId": clean_uid}, {"userIdLower": clean_uid.lower()}, {"userId": regex_uid}]},
                {"$set": updates},
            )
            doc = await mongo_db["users"].find_one(
                {"$or": [{"userId": clean_uid}, {"userIdLower": clean_uid.lower()}, {"userId": regex_uid}]}
            )
            return sanitize_doc(doc)
        except Exception as e:
            print(f"[MongoDB] update_user error: {e}")

    if clean_uid in MEMORY_USERS:
        MEMORY_USERS[clean_uid].update(updates)
        return dict(MEMORY_USERS[clean_uid])
    for key, u in MEMORY_USERS.items():
        if str(u.get("userId", "")).strip().lower() == clean_uid.lower():
            MEMORY_USERS[key].update(updates)
            return dict(MEMORY_USERS[key])
    return None


# ── USER ACTIVITY COLLECTION (WATCHLIST & FUNDED) ───────────────
async def get_user_activity(user_id: str) -> Dict[str, Any]:
    default_activity = {
        "userId": user_id,
        "watchlist": [],
        "funded": [],
        "updatedAt": datetime.now(timezone.utc).isoformat(),
    }

    if is_mongo_connected and mongo_db is not None:
        try:
            doc = await mongo_db["user_activity"].find_one({"userId": user_id})
            if doc:
                return sanitize_doc(doc)
            # Create default document if not found
            await mongo_db["user_activity"].insert_one(dict(default_activity))
            return default_activity
        except Exception as e:
            print(f"[MongoDB] get_user_activity error: {e}")

    # In-memory fallback
    if user_id not in MEMORY_USER_ACTIVITY:
        MEMORY_USER_ACTIVITY[user_id] = dict(default_activity)
    return dict(MEMORY_USER_ACTIVITY[user_id])


async def save_user_activity(user_id: str, watchlist: Optional[List[Any]] = None, funded: Optional[List[Any]] = None) -> Dict[str, Any]:
    updates: Dict[str, Any] = {"updatedAt": datetime.now(timezone.utc).isoformat()}
    if watchlist is not None:
        updates["watchlist"] = watchlist
    if funded is not None:
        updates["funded"] = funded

    if is_mongo_connected and mongo_db is not None:
        try:
            await mongo_db["user_activity"].update_one(
                {"userId": user_id},
                {"$set": updates, "$setOnInsert": {"userId": user_id}},
                upsert=True
            )
            doc = await mongo_db["user_activity"].find_one({"userId": user_id})
            return sanitize_doc(doc) or updates
        except Exception as e:
            print(f"[MongoDB] save_user_activity error: {e}")

    # In-memory fallback
    if user_id not in MEMORY_USER_ACTIVITY:
        MEMORY_USER_ACTIVITY[user_id] = {"userId": user_id, "watchlist": [], "funded": []}
    MEMORY_USER_ACTIVITY[user_id].update(updates)
    return dict(MEMORY_USER_ACTIVITY[user_id])


# ── HASH LEDGER COLLECTION ───────────────────────────────────────
async def get_hash_ledger(
    purpose: Optional[str] = None,
    date: Optional[str] = None,
    ngo_name: Optional[str] = None,
    entry_type: Optional[str] = None,
    limit: int = 100
) -> List[Dict[str, Any]]:
    query: Dict[str, Any] = {}
    if purpose and purpose != "ALL":
        query["purpose"] = purpose
    if date and date != "ALL":
        query["date"] = date
    if ngo_name and ngo_name != "ALL":
        query["ngoName"] = ngo_name
    if entry_type and entry_type != "ALL":
        query["type"] = entry_type

    if is_mongo_connected and mongo_db is not None:
        try:
            cursor = mongo_db["hash_ledger"].find(query).sort("_id", -1).limit(limit)
            results = []
            async for doc in cursor:
                results.append(sanitize_doc(doc))
            return results
        except Exception as e:
            print(f"[MongoDB] get_hash_ledger error: {e}")

    # In-memory fallback
    filtered = MEMORY_HASH_LEDGER
    if purpose and purpose != "ALL":
        filtered = [e for e in filtered if e.get("purpose") == purpose]
    if date and date != "ALL":
        filtered = [e for e in filtered if e.get("date") == date]
    if ngo_name and ngo_name != "ALL":
        filtered = [e for e in filtered if e.get("ngoName") == ngo_name]
    if entry_type and entry_type != "ALL":
        filtered = [e for e in filtered if e.get("type") == entry_type]
    return filtered[:limit]


async def insert_hash_ledger_entry(entry: Dict[str, Any]) -> Dict[str, Any]:
    clean_entry = dict(entry)
    if "id" not in clean_entry or not clean_entry["id"]:
        clean_entry["id"] = f"HL-TX-{int(datetime.now().timestamp() * 1000)}"
    if "timestamp" not in clean_entry or not clean_entry["timestamp"]:
        clean_entry["timestamp"] = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
    if "date" not in clean_entry or not clean_entry["date"]:
        clean_entry["date"] = datetime.now(timezone.utc).strftime("%Y-%m-%d")

    if is_mongo_connected and mongo_db is not None:
        try:
            await mongo_db["hash_ledger"].insert_one(dict(clean_entry))
            return clean_entry
        except Exception as e:
            print(f"[MongoDB] insert_hash_ledger_entry error: {e}")

    # In-memory fallback (prepended so newest is first)
    MEMORY_HASH_LEDGER.insert(0, clean_entry)
    return clean_entry


# ── NOTIFICATIONS COLLECTION ────────────────────────────────────
async def get_notifications(user_id: Optional[str] = None, limit: int = 50) -> List[Dict[str, Any]]:
    query: Dict[str, Any] = {}
    if user_id:
        query["$or"] = [{"userId": user_id}, {"userId": None}, {"isGlobal": True}]

    if is_mongo_connected and mongo_db is not None:
        try:
            cursor = mongo_db["notifications"].find(query).sort("_id", -1).limit(limit)
            results = []
            async for doc in cursor:
                results.append(sanitize_doc(doc))
            return results
        except Exception as e:
            print(f"[MongoDB] get_notifications error: {e}")

    return MEMORY_NOTIFICATIONS[:limit]


async def insert_notification(notification: Dict[str, Any]) -> Dict[str, Any]:
    clean = dict(notification)
    if "id" not in clean or not clean["id"]:
        clean["id"] = f"NOTIF-{int(datetime.now().timestamp() * 1000)}"
    if "timestamp" not in clean or not clean["timestamp"]:
        clean["timestamp"] = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
    is_read = bool(clean.get("read", clean.get("isRead", False)))
    clean["read"] = is_read
    clean["isRead"] = is_read

    if is_mongo_connected and mongo_db is not None:
        try:
            await mongo_db["notifications"].insert_one(dict(clean))
            return clean
        except Exception as e:
            print(f"[MongoDB] insert_notification error: {e}")

    MEMORY_NOTIFICATIONS.insert(0, clean)
    return clean


async def mark_notification_read(notification_id: str) -> bool:
    if is_mongo_connected and mongo_db is not None:
        try:
            res = await mongo_db["notifications"].update_one(
                {"id": notification_id},
                {"$set": {"isRead": True, "read": True}}
            )
            return res.modified_count > 0
        except Exception as e:
            print(f"[MongoDB] mark_notification_read error: {e}")

    for n in MEMORY_NOTIFICATIONS:
        if n.get("id") == notification_id:
            n["isRead"] = True
            n["read"] = True
            return True
    return False


# ── PROOF HASHES COLLECTION ──────────────────────────────────────
async def get_proof_hash(hash_code: str) -> Optional[Dict[str, Any]]:
    clean_hash = (hash_code or "").strip().lower()
    if not clean_hash:
        return None
    if is_mongo_connected and mongo_db is not None:
        try:
            doc = await mongo_db["proof_hashes"].find_one({"hash": clean_hash})
            return sanitize_doc(doc)
        except Exception as e:
            print(f"[MongoDB] get_proof_hash error: {e}")

    return MEMORY_PROOF_HASHES.get(clean_hash)


async def find_duplicate_proof(
    hash_code: Optional[str] = None,
    invoice_no: Optional[str] = None,
    semantic_nullifier: Optional[str] = None,
) -> Optional[Dict[str, Any]]:
    """
    Find an existing proof record matching hash, normalized invoice number,
    or semantic nullifier across MongoDB Atlas or the in-memory fallback store.
    """
    clean_hash = (hash_code or "").strip().lower()
    clean_inv = (invoice_no or "").strip().upper()
    clean_nullifier = (semantic_nullifier or "").strip().lower()

    if is_mongo_connected and mongo_db is not None:
        try:
            or_clauses: List[Dict[str, Any]] = []
            if clean_hash:
                or_clauses.append({"hash": clean_hash})
            if clean_inv:
                or_clauses.append({"invoiceNoNormalized": clean_inv})
            if clean_nullifier:
                or_clauses.append({"semanticNullifier": clean_nullifier})
            if or_clauses:
                doc = await mongo_db["proof_hashes"].find_one({"$or": or_clauses})
                if doc:
                    return sanitize_doc(doc)
        except Exception as e:
            print(f"[MongoDB] find_duplicate_proof error: {e}")

    for rec in MEMORY_PROOF_HASHES.values():
        if clean_hash and rec.get("hash", "").strip().lower() == clean_hash:
            return dict(rec)
        if clean_inv and rec.get("invoiceNoNormalized", "").strip().upper() == clean_inv:
            return dict(rec)
        if clean_nullifier and (rec.get("semanticNullifier") or "").strip().lower() == clean_nullifier:
            return dict(rec)
    return None


def is_same_tender_tranche(
    existing_proof: Optional[Dict[str, Any]],
    tender_id: Optional[int],
    tranche_id: Optional[int],
) -> bool:
    """
    Return True only when the matched proof belongs to the exact same tenderId
    AND same trancheId/trancheIndex (idempotent re-submission in same tranche).
    """
    if not existing_proof or tender_id is None or tranche_id is None:
        return False
    existing_tender = existing_proof.get("tenderId")
    existing_tranche = (
        existing_proof.get("trancheId")
        if existing_proof.get("trancheId") is not None
        else existing_proof.get("trancheIndex")
    )
    if existing_tender is None or existing_tranche is None:
        return False
    try:
        return int(existing_tender) == int(tender_id) and int(existing_tranche) == int(tranche_id)
    except (TypeError, ValueError):
        return False


async def insert_proof_hash(proof: Dict[str, Any], allow_overwrite: bool = False) -> Dict[str, Any]:
    clean = dict(proof)
    h = (clean.get("hash") or "").strip().lower()
    clean["hash"] = h
    if clean.get("tenderId") is not None:
        clean["tenderId"] = int(clean["tenderId"])
    resolved_tranche = clean.get("trancheId") if clean.get("trancheId") is not None else clean.get("trancheIndex")
    if resolved_tranche is not None:
        resolved_tranche_int = int(resolved_tranche)
        clean["trancheId"] = resolved_tranche_int
        clean["trancheIndex"] = resolved_tranche_int
    inv_norm = (clean.get("invoiceNo") or "").strip().upper()
    if inv_norm:
        clean["invoiceNoNormalized"] = inv_norm
    if clean.get("semanticNullifier"):
        clean["semanticNullifier"] = str(clean["semanticNullifier"]).strip().lower()
    clean["createdAt"] = clean.get("createdAt") or datetime.now(timezone.utc).isoformat()
    clean.setdefault("released", False)

    if is_mongo_connected and mongo_db is not None:
        try:
            if allow_overwrite:
                await mongo_db["proof_hashes"].update_one(
                    {"hash": h},
                    {"$set": clean},
                    upsert=True,
                )
            else:
                await mongo_db["proof_hashes"].update_one(
                    {"hash": h},
                    {"$setOnInsert": clean},
                    upsert=True,
                )
            return clean
        except Exception as e:
            print(f"[MongoDB] insert_proof_hash error: {e}")

    if allow_overwrite or h not in MEMORY_PROOF_HASHES:
        MEMORY_PROOF_HASHES[h] = clean
    return clean


async def mark_proof_released(hash_code: str, release_tx_hash: str, tranche_id: Optional[int] = None) -> None:
    clean_hash = (hash_code or "").strip().lower()
    if not clean_hash:
        return
    updates = {
        "released": True,
        "releasedTxHash": release_tx_hash,
        "releasedTrancheId": tranche_id,
        "releasedAt": datetime.now(timezone.utc).isoformat(),
    }
    if is_mongo_connected and mongo_db is not None:
        try:
            await mongo_db["proof_hashes"].update_one({"hash": clean_hash}, {"$set": updates})
        except Exception as e:
            print(f"[MongoDB] mark_proof_released error: {e}")

    if clean_hash in MEMORY_PROOF_HASHES:
        MEMORY_PROOF_HASHES[clean_hash].update(updates)


# ── BLOCKED / FROZEN TRANCHES & APPEAL COLLECTION ────────────────
async def block_tranche_allocation(
    tender_id: int,
    tranche_id: int,
    blocked_amount: float,
    block_reason: str,
    attempted_hash: Optional[str] = None,
    invoice_no: Optional[str] = None,
    triggered_by: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Automatically mark an affected tranche/escrow allocation as FROZEN
    in MongoDB Atlas (`blocked_tranches`) with memory fallback whenever
    a duplicate/integrity alert triggers.
    """
    key = f"{int(tender_id)}-{int(tranche_id)}"
    now_iso = datetime.now(timezone.utc).isoformat()
    norm_hash = (attempted_hash or "").strip().lower() or None
    norm_inv = (invoice_no or "").strip().upper() or None
    amt = float(blocked_amount or 0)
    doc = {
        "key": key,
        "tenderId": int(tender_id),
        "trancheId": int(tranche_id),
        "status": "BLOCKED",
        "flowBucket": "BLOCKED",
        "isFrozen": True,
        "frozenAmount": amt,
        "blockedAmount": amt,
        "freezeReason": block_reason,
        "blockReason": block_reason,
        "flaggedHash": norm_hash,
        "attemptedHash": norm_hash,
        "invoiceNo": norm_inv,
        "triggeredBy": triggered_by,
        "frozenAt": now_iso,
        "blockedAt": now_iso,
        "updatedAt": now_iso,
    }

    if is_mongo_connected and mongo_db is not None:
        try:
            await mongo_db["blocked_tranches"].update_one(
                {"key": key},
                {"$set": doc},
                upsert=True,
            )
            saved = await mongo_db["blocked_tranches"].find_one({"key": key})
            await record_fund_flow_transfer(
                tender_id=tender_id,
                tranche_id=tranche_id,
                amount=amt,
                flow_bucket="BLOCKED",
                from_party="Donor Escrow Allocation (AVAILABLE)",
                to_party="Blocked Hold Pool (FROZEN)",
                hash_code=norm_hash,
                note=block_reason,
            )
            return sanitize_doc(saved) or doc
        except Exception as e:
            print(f"[MongoDB] block_tranche_allocation error: {e}")

    MEMORY_BLOCKED_TRANCHES[key] = dict(doc)
    await record_fund_flow_transfer(
        tender_id=tender_id,
        tranche_id=tranche_id,
        amount=amt,
        flow_bucket="BLOCKED",
        from_party="Donor Escrow Allocation (AVAILABLE)",
        to_party="Blocked Hold Pool (FROZEN)",
        hash_code=norm_hash,
        note=block_reason,
    )
    return doc


def _is_frozen_doc(doc: Optional[Dict[str, Any]]) -> bool:
    if not doc:
        return False
    if doc.get("isFrozen") is True:
        return True
    if str(doc.get("flowBucket", "")).upper() in ("BLOCKED", "APPEAL_PENDING"):
        return True
    return str(doc.get("status", "")).upper() in ("BLOCKED", "FROZEN", "APPEAL_PENDING", "APPEAL_SUBMITTED")


async def get_blocked_tranches(tender_id: Optional[int] = None) -> List[Dict[str, Any]]:
    query: Dict[str, Any] = {
        "$or": [
            {"isFrozen": True},
            {"status": {"$in": ["BLOCKED", "FROZEN", "APPEAL_SUBMITTED"]}},
        ]
    }
    if tender_id is not None:
        query["tenderId"] = int(tender_id)

    if is_mongo_connected and mongo_db is not None:
        try:
            cursor = mongo_db["blocked_tranches"].find(query).sort("_id", -1)
            results: List[Dict[str, Any]] = []
            async for doc in cursor:
                cleaned = sanitize_doc(doc)
                if cleaned and _is_frozen_doc(cleaned):
                    results.append(cleaned)
            return results
        except Exception as e:
            print(f"[MongoDB] get_blocked_tranches error: {e}")

    values = [dict(v) for v in MEMORY_BLOCKED_TRANCHES.values() if _is_frozen_doc(v)]
    if tender_id is not None:
        values = [v for v in values if int(v.get("tenderId", -1)) == int(tender_id)]
    return values


async def get_blocked_tranche(tender_id: Optional[int], tranche_id: Optional[int]) -> Optional[Dict[str, Any]]:
    if tender_id is None or tranche_id is None:
        return None
    key = f"{int(tender_id)}-{int(tranche_id)}"

    if is_mongo_connected and mongo_db is not None:
        try:
            doc = await mongo_db["blocked_tranches"].find_one({"key": key})
            if doc and _is_frozen_doc(doc):
                return sanitize_doc(doc)
        except Exception as e:
            print(f"[MongoDB] get_blocked_tranche error: {e}")

    rec = MEMORY_BLOCKED_TRANCHES.get(key)
    if rec and _is_frozen_doc(rec):
        return dict(rec)
    return None


async def submit_tranche_appeal(
    tender_id: int,
    tranche_id: int,
    reason: str,
    submitted_by: Optional[str] = None,
    flagged_hash: Optional[str] = None,
    invoice_no: Optional[str] = None,
    frozen_amount: Optional[float] = None,
) -> Dict[str, Any]:
    """
    Save an NGO appeal application requesting unfreeze/release of a frozen tranche.
    Keeps isFrozen=True until approved by a donor.
    """
    key = f"{int(tender_id)}-{int(tranche_id)}"
    now_iso = datetime.now(timezone.utc).isoformat()
    existing_freeze = await get_blocked_tranche(tender_id, tranche_id)
    eff_amount = float(
        frozen_amount
        if frozen_amount is not None
        else (existing_freeze or {}).get("frozenAmount") or (existing_freeze or {}).get("blockedAmount") or 0
    )
    eff_hash = (
        (flagged_hash or "").strip().lower()
        or (existing_freeze or {}).get("flaggedHash")
        or (existing_freeze or {}).get("attemptedHash")
        or None
    )
    eff_inv = (invoice_no or "").strip().upper() or (existing_freeze or {}).get("invoiceNo") or None

    appeal_doc = {
        "id": f"APL-{int(tender_id)}-{int(tranche_id)}-{int(datetime.now(timezone.utc).timestamp() * 1000)}",
        "key": key,
        "tenderId": int(tender_id),
        "trancheId": int(tranche_id),
        "status": "APPEAL_PENDING",
        "flowBucket": "APPEAL_PENDING",
        "reason": reason.strip(),
        "appealReason": reason.strip(),
        "hash": eff_hash,
        "invoiceNo": eff_inv,
        "frozenAmount": eff_amount,
        "submittedBy": submitted_by,
        "submittedAt": now_iso,
        "resolvedAt": None,
        "resolvedBy": None,
        "resolutionNote": None,
    }

    freeze_updates = {
        "status": "APPEAL_PENDING",
        "flowBucket": "APPEAL_PENDING",
        "appealStatus": "APPEAL_PENDING",
        "badge": "APPEAL SUBMITTED",
        "appealReason": reason.strip(),
        "appealSubmittedAt": now_iso,
        "updatedAt": now_iso,
    }

    if is_mongo_connected and mongo_db is not None:
        try:
            await mongo_db["tranche_appeals"].update_one(
                {"key": key},
                {"$set": appeal_doc},
                upsert=True,
            )
            await mongo_db["blocked_tranches"].update_one(
                {"key": key},
                {"$set": freeze_updates},
            )
            saved = await mongo_db["tranche_appeals"].find_one({"key": key})
            await record_fund_flow_transfer(
                tender_id=tender_id,
                tranche_id=tranche_id,
                amount=eff_amount,
                flow_bucket="APPEAL_PENDING",
                from_party="Blocked Hold Pool (NGO Appeal)",
                to_party="Donor Governance Review (APPEAL_PENDING)",
                hash_code=eff_hash,
                note=reason.strip(),
            )
            return sanitize_doc(saved) or appeal_doc
        except Exception as e:
            print(f"[MongoDB] submit_tranche_appeal error: {e}")

    MEMORY_TRANCHE_APPEALS[key] = dict(appeal_doc)
    if key in MEMORY_BLOCKED_TRANCHES:
        MEMORY_BLOCKED_TRANCHES[key].update(freeze_updates)
    await record_fund_flow_transfer(
        tender_id=tender_id,
        tranche_id=tranche_id,
        amount=eff_amount,
        flow_bucket="APPEAL_PENDING",
        from_party="Blocked Hold Pool (NGO Appeal)",
        to_party="Donor Governance Review (APPEAL_PENDING)",
        hash_code=eff_hash,
        note=reason.strip(),
    )
    return appeal_doc


async def get_tranche_appeals(tender_id: Optional[int] = None) -> List[Dict[str, Any]]:
    query: Dict[str, Any] = {}
    if tender_id is not None:
        query["tenderId"] = int(tender_id)

    if is_mongo_connected and mongo_db is not None:
        try:
            cursor = mongo_db["tranche_appeals"].find(query).sort("_id", -1)
            results: List[Dict[str, Any]] = []
            async for doc in cursor:
                cleaned = sanitize_doc(doc)
                if cleaned:
                    results.append(cleaned)
            return results
        except Exception as e:
            print(f"[MongoDB] get_tranche_appeals error: {e}")

    values = [dict(v) for v in MEMORY_TRANCHE_APPEALS.values()]
    if tender_id is not None:
        values = [v for v in values if int(v.get("tenderId", -1)) == int(tender_id)]
    return values


async def resolve_tranche_appeal(
    tender_id: int,
    tranche_id: int,
    decision: str,
    resolved_by: Optional[str] = None,
    resolution_note: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Donor decision on an NGO appeal:
    - APPROVE: marks appeal APPROVED_UNFROZEN and unfreezes tranche (isFrozen=False, status=UNFROZEN)
    - REJECT: marks appeal REJECTED_KEEP_FROZEN and keeps tranche frozen (isFrozen=True, status=FROZEN)
    """
    key = f"{int(tender_id)}-{int(tranche_id)}"
    now_iso = datetime.now(timezone.utc).isoformat()
    norm_decision = decision.strip().upper()
    is_approve = norm_decision in ("APPROVE", "APPROVED", "UNFREEZE")

    appeal_status = "APPROVED_UNFROZEN" if is_approve else "REJECTED_KEEP_FROZEN"
    appeal_updates = {
        "status": appeal_status,
        "resolvedAt": now_iso,
        "resolvedBy": resolved_by,
        "resolutionNote": (resolution_note or "").strip() or (
            "Donor approved appeal and unfroze tranche."
            if is_approve
            else "Donor rejected appeal — tranche remains frozen."
        ),
    }

    freeze_updates = (
        {
            "isFrozen": False,
            "status": "AVAILABLE",
            "flowBucket": "AVAILABLE",
            "badge": "AVAILABLE",
            "appealStatus": appeal_status,
            "unfrozenAt": now_iso,
            "unfrozenBy": resolved_by,
            "updatedAt": now_iso,
        }
        if is_approve
        else {
            "isFrozen": True,
            "status": "BLOCKED",
            "flowBucket": "BLOCKED",
            "badge": "BLOCKED",
            "appealStatus": appeal_status,
            "updatedAt": now_iso,
        }
    )

    updated_appeal: Optional[Dict[str, Any]] = None
    updated_freeze: Optional[Dict[str, Any]] = None

    if is_mongo_connected and mongo_db is not None:
        try:
            await mongo_db["tranche_appeals"].update_one(
                {"key": key},
                {"$set": appeal_updates},
                upsert=True,
            )
            await mongo_db["blocked_tranches"].update_one(
                {"key": key},
                {"$set": freeze_updates},
            )
            updated_appeal = sanitize_doc(await mongo_db["tranche_appeals"].find_one({"key": key}))
            updated_freeze = sanitize_doc(await mongo_db["blocked_tranches"].find_one({"key": key}))
        except Exception as e:
            print(f"[MongoDB] resolve_tranche_appeal error: {e}")

    if key in MEMORY_TRANCHE_APPEALS:
        MEMORY_TRANCHE_APPEALS[key].update(appeal_updates)
        updated_appeal = updated_appeal or dict(MEMORY_TRANCHE_APPEALS[key])
    elif updated_appeal is None:
        MEMORY_TRANCHE_APPEALS[key] = {
            "key": key,
            "tenderId": int(tender_id),
            "trancheId": int(tranche_id),
            **appeal_updates,
        }
        updated_appeal = dict(MEMORY_TRANCHE_APPEALS[key])

    if key in MEMORY_BLOCKED_TRANCHES:
        MEMORY_BLOCKED_TRANCHES[key].update(freeze_updates)
        updated_freeze = updated_freeze or dict(MEMORY_BLOCKED_TRANCHES[key])

    amt = float((updated_appeal or {}).get("frozenAmount") or (updated_freeze or {}).get("frozenAmount") or 0)
    h_code = (updated_appeal or {}).get("hash") or (updated_freeze or {}).get("flaggedHash")
    await record_fund_flow_transfer(
        tender_id=tender_id,
        tranche_id=tranche_id,
        amount=amt,
        flow_bucket="AVAILABLE" if is_approve else "BLOCKED",
        from_party="Blocked Hold Pool (APPEAL_PENDING)",
        to_party="Tranche Allocation (AVAILABLE)" if is_approve else "Blocked Hold Pool (KEEP BLOCKED)",
        hash_code=h_code,
        note=appeal_updates["resolutionNote"],
    )

    return {
        "decision": "APPROVE" if is_approve else "REJECT",
        "appeal": updated_appeal,
        "trancheFreeze": updated_freeze or {"key": key, "tenderId": int(tender_id), "trancheId": int(tranche_id), **freeze_updates},
    }


async def record_fund_flow_transfer(
    tender_id: int,
    tranche_id: int,
    amount: float,
    flow_bucket: str,
    from_party: str,
    to_party: str,
    hash_code: Optional[str] = None,
    note: Optional[str] = None,
) -> Dict[str, Any]:
    """Record a token/escrow fund-flow transition across AVAILABLE, BLOCKED, APPEAL_PENDING, or DISBURSED."""
    entry = {
        "id": f"FLOW-{int(tender_id)}-{int(tranche_id)}-{int(datetime.now(timezone.utc).timestamp() * 1000)}",
        "tenderId": int(tender_id),
        "trancheId": int(tranche_id),
        "amount": float(amount or 0),
        "flowBucket": flow_bucket,
        "fromParty": from_party,
        "toParty": to_party,
        "hash": (hash_code or "").strip().lower() or None,
        "note": note,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
    if is_mongo_connected and mongo_db is not None:
        try:
            await mongo_db["fund_flow_transfers"].insert_one(dict(entry))
            return entry
        except Exception as e:
            print(f"[MongoDB] record_fund_flow_transfer error: {e}")

    MEMORY_FUND_FLOW_TRANSFERS.insert(0, entry)
    return entry


async def get_fund_flow_transfers(tender_id: Optional[int] = None, limit: int = 50) -> List[Dict[str, Any]]:
    query: Dict[str, Any] = {}
    if tender_id is not None:
        query["tenderId"] = int(tender_id)
    if is_mongo_connected and mongo_db is not None:
        try:
            cursor = mongo_db["fund_flow_transfers"].find(query).sort("_id", -1).limit(limit)
            res: List[Dict[str, Any]] = []
            async for doc in cursor:
                cleaned = sanitize_doc(doc)
                if cleaned:
                    res.append(cleaned)
            return res
        except Exception as e:
            print(f"[MongoDB] get_fund_flow_transfers error: {e}")

    items = list(MEMORY_FUND_FLOW_TRANSFERS)
    if tender_id is not None:
        items = [x for x in items if int(x.get("tenderId", -1)) == int(tender_id)]
    return items[:limit]


async def validate_proof_before_release(
    work_proof_hash: Optional[str],
    invoice_no: Optional[str] = None,
    tender_id: Optional[int] = None,
    tranche_id: Optional[int] = None,
    expected_amount_inr: Optional[float] = None,
) -> Dict[str, Any]:
    """
    Backend security gate executed before releasing tranche funds:
    - Rejects releases on any BLOCKED tranche/escrow allocation (409)
    - Requires a verified proof hash stored in proof_hashes
    - Rejects unverified / missing proof hashes (400)
    - Rejects hash mismatches against stored invoice/tender/amount (409)
    - Rejects already-released / duplicate invoices or proof hashes (409)
    - Rejects tampered proofs (422)
    """
    if tender_id is not None and tranche_id is not None:
        blocked = await get_blocked_tranche(tender_id, tranche_id)
        if blocked:
            return {
                "valid": False,
                "status_code": 409,
                "reason": (
                    f"Fund release blocked for Tender #{tender_id}, Tranche #{tranche_id} "
                    f"(₹{float(blocked.get('blockedAmount', 0)):,.0f} held): {blocked.get('blockReason')}"
                ),
            }

    clean_hash = (work_proof_hash or "").strip().lower()
    if not clean_hash or not clean_hash.startswith("0x") or len(clean_hash) < 18:
        return {
            "valid": False,
            "status_code": 400,
            "reason": "Missing or malformed workProofHash: backend proof verification is required before releasing tranche funds.",
        }

    stored = await get_proof_hash(clean_hash)
    if not stored:
        return {
            "valid": False,
            "status_code": 409,
            "reason": "Hash mismatch / unverified proof: workProofHash does not match any backend-verified proof record.",
        }

    eff_tender = tender_id if tender_id is not None else stored.get("tenderId")
    eff_tranche = (
        tranche_id
        if tranche_id is not None
        else (stored.get("trancheId") if stored.get("trancheId") is not None else stored.get("trancheIndex"))
    )
    if eff_tender is not None and eff_tranche is not None:
        blocked = await get_blocked_tranche(eff_tender, eff_tranche)
        if blocked:
            return {
                "valid": False,
                "status_code": 409,
                "reason": (
                    f"Fund release blocked for Tender #{eff_tender}, Tranche #{eff_tranche} "
                    f"(₹{float(blocked.get('blockedAmount', 0)):,.0f} held): {blocked.get('blockReason')}"
                ),
            }

    if stored.get("isTampered") or stored.get("verdict") != "APPROVED":
        return {
            "valid": False,
            "status_code": 422,
            "reason": f"Proof blocked by forensic gate: verdict is '{stored.get('verdict')}'.",
        }

    if stored.get("released"):
        return {
            "valid": False,
            "status_code": 409,
            "reason": "Duplicate release blocked: this proof hash has already been used for a previous tranche payout.",
        }

    if invoice_no and stored.get("invoiceNoNormalized"):
        if invoice_no.strip().upper() != stored["invoiceNoNormalized"].strip().upper():
            return {
                "valid": False,
                "status_code": 409,
                "reason": "Hash mismatch: submitted invoiceNo does not match the anchored proof record.",
            }

    if tender_id is not None and stored.get("tenderId") is not None:
        if int(tender_id) != int(stored["tenderId"]):
            return {
                "valid": False,
                "status_code": 409,
                "reason": f"Hash mismatch: proof belongs to Tender #{stored.get('tenderId')}, not Tender #{tender_id}.",
            }

    if expected_amount_inr is not None and stored.get("invoicedAmountInr") is not None:
        if abs(float(expected_amount_inr) - float(stored["invoicedAmountInr"])) > 1.0:
            return {
                "valid": False,
                "status_code": 409,
                "reason": "Hash mismatch: claimed disbursement amount does not match verified invoice amount.",
            }

    return {"valid": True, "proof": stored}

