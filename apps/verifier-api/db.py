import os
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


def hash_password(password: str) -> str:
    """Deterministic salted hash for demo passwords."""
    salt = "BHL_SALT_2026_SECURE"
    return hashlib.sha256(f"{salt}:{password}".encode("utf-8")).hexdigest()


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
async def get_user_by_id_or_email(identifier: str) -> Optional[Dict[str, Any]]:
    clean = identifier.strip().lower()
    if is_mongo_connected and mongo_db is not None:
        try:
            doc = await mongo_db["users"].find_one({
                "$or": [
                    {"email": clean},
                    {"userId": identifier.strip()}
                ]
            })
            return sanitize_doc(doc)
        except Exception as e:
            print(f"[MongoDB] get_user error: {e}")

    # In-memory fallback
    for u in MEMORY_USERS.values():
        if u.get("email", "").lower() == clean or u.get("userId") == identifier.strip():
            return dict(u)
    return None


async def save_user(user_data: Dict[str, Any]) -> Dict[str, Any]:
    user_id = user_data.get("userId") or f"USR-{user_data.get('role', 'DONOR')}-{Date.now() if False else int(datetime.now().timestamp())}"
    doc = {
        "userId": user_id,
        "email": user_data.get("email", "").strip().lower(),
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
    updates["updatedAt"] = datetime.now(timezone.utc).isoformat()
    if is_mongo_connected and mongo_db is not None:
        try:
            await mongo_db["users"].update_one({"userId": user_id}, {"$set": updates})
            doc = await mongo_db["users"].find_one({"userId": user_id})
            return sanitize_doc(doc)
        except Exception as e:
            print(f"[MongoDB] update_user error: {e}")

    if user_id in MEMORY_USERS:
        MEMORY_USERS[user_id].update(updates)
        return dict(MEMORY_USERS[user_id])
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
                {"$set": {"isRead": True}}
            )
            return res.modified_count > 0
        except Exception as e:
            print(f"[MongoDB] mark_notification_read error: {e}")

    for n in MEMORY_NOTIFICATIONS:
        if n.get("id") == notification_id:
            n["isRead"] = True
            return True
    return False


# ── PROOF HASHES COLLECTION ──────────────────────────────────────
async def get_proof_hash(hash_code: str) -> Optional[Dict[str, Any]]:
    clean_hash = hash_code.strip().lower()
    if is_mongo_connected and mongo_db is not None:
        try:
            doc = await mongo_db["proof_hashes"].find_one({"hash": clean_hash})
            return sanitize_doc(doc)
        except Exception as e:
            print(f"[MongoDB] get_proof_hash error: {e}")

    return MEMORY_PROOF_HASHES.get(clean_hash)


async def insert_proof_hash(proof: Dict[str, Any]) -> Dict[str, Any]:
    clean = dict(proof)
    h = clean.get("hash", "").strip().lower()
    clean["hash"] = h
    clean["createdAt"] = clean.get("createdAt") or datetime.now(timezone.utc).isoformat()

    if is_mongo_connected and mongo_db is not None:
        try:
            await mongo_db["proof_hashes"].update_one(
                {"hash": h},
                {"$set": clean},
                upsert=True
            )
            return clean
        except Exception as e:
            print(f"[MongoDB] insert_proof_hash error: {e}")

    MEMORY_PROOF_HASHES[h] = clean
    return clean

