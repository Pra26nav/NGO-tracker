# The Black Hole Ledger

**Verifiable Philanthropic Escrow & Autonomous Forensic Compliance Engine**

> **Demo Walkthrough Video:** `[TODO: Add Walkthrough Video Link (YouTube / Loom)]`  
> *A 3-minute walkthrough demonstrating locked Donor/NGO roles, milestone proof upload, duplicate-invoice blocking (`HTTP 409`), and live SHA-256 hash auditing.*

---

## Live Deployments

| Service | Platform | Live URL |
| :--- | :--- | :--- |
| **Frontend Web App** | Vercel | https://blackholeledger.cv |
| **Verifier & Persistence API** | Render (FastAPI) | https://blackholeledger-api.onrender.com/health |
| **API Interactive Docs** | Render (Swagger UI) | https://blackholeledger-api.onrender.com/docs |

> [!NOTE]
> The FastAPI backend runs on Render's free tier and may take 20–40 seconds to wake from a cold start. When waking, the frontend automatically displays a **"Waking verification engine & syncing with MongoDB Atlas..."** status banner and updates the live DB pill once connected.

---

## Problem Statement

Traditional philanthropic and NGO disbursement pipelines suffer from opaque post-donation fund routing: donors hand over lump-sum capital with little visibility into whether invoices are inflated, recycled across multiple wards/donors, or diverted away from earmarked infrastructure milestones.

**The Black Hole Ledger** solves this by enforcing a **0% direct NGO cash withdrawal** policy backed by a **hybrid verification architecture**: deterministic FastAPI cryptographic verification + MongoDB Atlas audit persistence + a testnet-ready Solidity escrow specification (`PurposeBoundEscrow.sol`).

---

## Key Features

- **0% Direct NGO Cash Withdrawal:** Donor funds are earmarked to specific infrastructure tenders (`₹1,34,64,000` cluster cap) and held in purpose-bound escrow until verified milestones pass.
- **20 / 30 / 30 / 20 Milestone-Locked Escrow:** Capital unlocks across 4 structured tranches (Mobilization, Drilling & Heavy Materials, Solar & Storage, Commissioning) strictly upon proof verification and tranche-scoped donor release acknowledgment.
- **Duplicate-Invoice & Hash-Mismatch Blocking (`HTTP 409`):** NGO proof uploads (`.pdf`, geotagged field images, and bill references) generate deterministic SHA-256 / `bytes32` digests, semantic nullifiers, perceptual hashes (pHash), and ELA pixel-tamper scores. Reused invoices, duplicate hashes, or tampered bills are blocked server-side and recorded as `BLOCKED_MALPRACTICE` events.
- **Role-Locked Sessions (`DONOR` vs. `NGO` with Server-Side `HTTP 403` Parity):** Users authenticate on `/auth` with a permanently locked role for their account (`DONOR` or `NGO`) enforced by HMAC-signed session tokens and FastAPI role guards (`HTTP 403` on unauthorized cross-role actions, `HTTP 401` on unauthenticated calls).
- **`₹ INR` Primary Accounting + UPI / Bank UTR Tracking:** Unified Indian Rupee formatting across tenders, presets, custom contribution inputs, and bank-style hash ledger statements (`hash_ledger`).
- **Live Transaction-Hashing Inspection Window (`/transactions`):** Filter transactions dynamically by **Purpose**, **Date**, and **Donated NGO**, and inspect full SHA-256 / `bytes32` digests alongside Bank UTRs.
- **Personal Watchlist & Funded Dashboard (`/watchlist`, `/dashboard`):** Empty-by-default per-user views synced to MongoDB Atlas (`user_activity`) as tenders are inspected or funded.
- **Graceful In-Memory Fallback:** If `MONGODB_URI` is unset or offline, FastAPI falls back automatically to in-memory storage and the UI clearly reports `API Memory Only` or `Offline (Local Only)` instead of faking database persistence.

---

## Hybrid System Architecture

```mermaid
flowchart LR
    U["Donor / NGO User (Mobile & Desktop)"] --> WEB["Next.js 14 Frontend (Vercel: blackholeledger.cv)"]
    WEB -->|"Bearer Token + X-User-Id + X-User-Role (45s Timeout / >3s Wake Banner)"| API["FastAPI Verifier & Role Gate (Render: blackholeledger-api.onrender.com)"]

    subgraph VERIFIER["FastAPI Verification & Security Layer (apps/verifier-api)"]
        AUTH["Role-Lock Auth & HMAC Guards (401 / 403)"]
        FORENSIC["SHA-256 / bytes32, Semantic Nullifier, pHash & ELA Engine"]
        GATES["Duplicate-Invoice & Hash-Mismatch Gate (409 / 422)"]
        AUTH --> FORENSIC --> GATES
    end

    API --> VERIFIER
    VERIFIER -->|"pymongo AsyncMongoClient"| DB[("MongoDB Atlas: black_hole_ledger")]
    VERIFIER -.->|"Graceful Fallback if URI Unset"| MEM["In-Memory Fallback Store"]
    FORENSIC -.->|"bytes32 Digest & Nullifier Spec"| SOL["PurposeBoundEscrow.sol & NullifierRegistry.sol (Testnet-Ready Blueprint)"]
```

### Core MongoDB Collections (`black_hole_ledger`)
- `users` — `userId`, `email`, salted `password_hash`, permanently locked `role` (`DONOR` / `NGO`), `linkedUpiOrBank`, `isVerified`
- `user_activity` — per-user `watchlist` and `funded` arrays (initialized empty `[]`)
- `hash_ledger` — `DONOR_PAYMENT`, `TRANCHE_RELEASE`, and `BLOCKED_MALPRACTICE` records (`purpose`, `date`, `ngoName`, `amountInr`, `hash`, `status`, `utrNumber`)
- `notifications` — tranche-scoped donor proof review alerts and release acknowledgments
- `proof_hashes` — anchored SHA-256 / `bytes32` hashes, normalized invoice references, semantic nullifiers, and release flags (`released: true | false`)

---

## Judge Testing Guide (Donor & NGO Roles)

Open **https://blackholeledger.cv** (you will start on `/auth`):

### 1. Test NGO Operations (`NGO` Locked Role)
1. On `/auth`, click **`🏛️ NGO Demo`** (or enter your own User ID, Email, Password, and select **View as NGO**) and sign in.
2. Navigate to **Projects & Funding** (`/projects`).
3. Scroll to the **Tranche Work Proof & Bill Upload (`INTEGRITY GATE`)** panel (visible exclusively in NGO view).
4. Submit a bill reference + proof file to generate a SHA-256 / `bytes32` digest and emit a tranche-scoped notification.
5. **Test Anti-Malpractice Guard:** Re-submit the exact same bill reference or file hash on another tranche/tender to see the duplicate-bill intercept freeze and `BLOCKED_MALPRACTICE` ledger entry.
6. Confirm that an NGO account **cannot** authorize donor-only payouts (`POST /api/dashboard/release-next-tranche` returns `HTTP 403`).

### 2. Test Donor Verification & Release (`DONOR` Locked Role)
1. Click **Logout** in the bottom-left sidebar (or Settings) and sign in on `/auth` with **`👤 Donor Demo`** (**View as Donor**).
2. Notice the **Tranche Work Proof & Bill Upload** panel is hidden in Donor view, and Watchlist (`/watchlist`) / Dashboard (`/dashboard`) start empty until you view or fund tenders.
3. Fund an active tender in Step 3 using preset INR buttons or a custom INR amount.
4. Click the **Notification Bell** in the top bar (or open the tranche card) to inspect submitted contractor proof and authorize tranche payout to the verified vendor.
5. Open **Transaction History** (`/transactions`) and filter by **Purpose**, **Date**, or **Donated NGO** to inspect the full SHA-256 / `bytes32` hash codes in the Live Hashing Window.

---

## Local Setup Instructions

### Prerequisites
- **Node.js** 18+ and **pnpm** (or `npm`)
- **Python** 3.11+
- *(Optional)* A **MongoDB Atlas** cluster URI (runs in automatic in-memory fallback mode if omitted)

### 1. Backend (`apps/verifier-api`)

```bash
cd apps/verifier-api
python -m venv venv
```

Activate the virtual environment:
- **Windows (PowerShell):** `.\venv\Scripts\Activate.ps1`
- **macOS / Linux:** `source venv/bin/activate`

Install dependencies and configure environment variables:

```bash
pip install -r requirements.txt
cp .env.example .env
```

Edit `apps/verifier-api/.env` with your local values (never commit `.env`):

```env
MONGODB_URI=mongodb+srv://<username>:<password>@<your-cluster>.mongodb.net/?retryWrites=true&w=majority
MONGODB_DB_NAME=black_hole_ledger
AUTH_SECRET=replace-with-a-long-random-secret
CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
```

Start the FastAPI server:

```bash
uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

Verify health at `http://127.0.0.1:8000/health`.

### 2. Frontend (`apps/web`)

```bash
cd apps/web
npm install
```

Create `apps/web/.env.local` (in the `apps/web/` root):

```env
NEXT_PUBLIC_VERIFIER_API_URL=http://127.0.0.1:8000
```

Start the Next.js development server:

```bash
npm run dev
```

Open **http://localhost:3000** in your browser.

---

## Repository Structure

```text
NGO-tracker/
├── apps/
│   ├── web/                  # Next.js 14 App Router UI (Vercel)
│   └── verifier-api/         # FastAPI forensic, role-lock & MongoDB Atlas API (Render)
├── packages/
│   ├── contracts/            # PurposeBoundEscrow.sol & NullifierRegistry.sol blueprints
│   └── shared/               # Shared types & baseline campaign seed JSON
├── docs/                     # Architecture specs, threat model & ADRs
└── README.md
```
