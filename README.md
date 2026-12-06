# The Black Hole Ledger (`NGO-tracker`)

**Milestone-Gated Philanthropic Escrow, Forensic Proof Verification & Fraud-Prevention Platform**

> **Demo Walkthrough Video:** `[TODO: Add Walkthrough Video Link (YouTube / Loom)]`  
> *A 3-minute walkthrough demonstrating locked Donor/NGO roles, directed Project → Tender → Tranche → Payment navigation, same-tranche idempotency vs. cross-tranche auto-freeze, NGO `REPORT` appeals, and live SHA-256 hash auditing.*

---

## Live Deployments

| Service | Platform | Live URL |
| :--- | :--- | :--- |
| **Frontend Web App** | Vercel | https://blackholeledger.cv |
| **Verifier & Persistence API** | Render (FastAPI) | https://blackholeledger-api.onrender.com/health |
| **API Interactive Docs** | Render (Swagger UI) | https://blackholeledger-api.onrender.com/docs |

> [!NOTE]
> The FastAPI backend runs on Render's free tier and may take 20–40 seconds to wake from a cold start. When waking, the frontend automatically displays a **"Waking verification engine..."** banner until verification requests settle.

---

## Problem Statement

Traditional philanthropic and NGO disbursement pipelines suffer from opaque post-donation fund routing: donors commit lump-sum capital with little visibility into whether vendor invoices are inflated, recycled across multiple wards or tranches, or diverted away from earmarked infrastructure milestones.

**The Black Hole Ledger** solves this by enforcing a **0% direct NGO cash withdrawal** policy backed by a **hybrid verification architecture**: deterministic FastAPI cryptographic proof verification + MongoDB Atlas audit persistence + a testnet-ready Solidity escrow specification (`PurposeBoundEscrow.sol`).

---

## Key Features

- **Directed, Button-Connected Navigation & Collapsible Sidebar:** Moving across `/dashboard`, `/projects`, `/campaigns/new`, `/flow-tracer`, `/transactions`, and `/reconciliation` happens via explicit context-preserving action buttons (**Project → Available Tenders → Tranches → Upload Proof & Bill / Continue to Payment**) instead of stacked scrollable walls. Includes a persisted three-line (`≡`) sidebar toggle switching between expanded (`250px`) and icon-only (`68px`) rail modes, concise scannable copy, and a dedicated `/campaigns/new` page triggered by `+ Create New Campaign →`.
- **Semantic Financial State Color Coding:** Warm cream/yellow neo-brutalist framing paired with consistent state accents across badges, token buckets, flow-tracer nodes, and transaction rows:
  - **Emerald / Mint:** Donor deposits, verified proofs, and completed NGO/vendor payouts (`DISBURSED` / `SETTLED`).
  - **Amber / Gold:** Active escrow vault balances and unflagged milestone tranches (`AVAILABLE`).
  - **Coral / Crimson Red:** Duplicate/integrity alerts and automatically frozen escrow holds (`BLOCKED` / `FROZEN`).
  - **Cobalt / Electric Blue:** NGO `REPORT` appeal buttons, appeal submission modals, and donor review states (`APPEAL_PENDING`).
- **Same-Tranche Idempotency vs. Automatic Cross-Tranche Freeze:** Re-submitting an already-anchored proof or invoice within the **same** tender and tranche succeeds cleanly as an idempotent update without false-positive errors. Reusing that same bill reference, SHA-256 file hash, or semantic nullifier across a **different** tranche or tender returns `HTTP 409`, **automatically freezes** that tranche's funds (`BLOCKED` / `FROZEN`), prevents disbursement, and records a donor alert (`FUND_BLOCKED` / `BLOCKED_MALPRACTICE`).
- **NGO `REPORT` Appeal & Donor Review Workflow:** Frozen tranches display an inline **`REPORT`** button allowing the NGO to submit a written justification (`APPEAL_PENDING`). Donors receive a notification and can review the justification inline to **`Approve & Unfreeze`** or **`Keep Blocked`**.
- **Escrow Fund-Flow Tracing & `₹ INR` Payment Rails:** Tracks tranche balances across `AVAILABLE`, `BLOCKED` / `FROZEN`, `APPEAL_PENDING`, and `DISBURSED` buckets on `/flow-tracer` and supports **`₹ INR`** donation flows and shareable collection links via **Instant UPI / QR** and **Bank NEFT / RTGS** (with bank UTR tracking and live SHA-256 hash inspection on `/transactions`).
- **Grounded Voice Ledger Assistant:** Integrates `@elevenlabs/react` (with browser Web Speech API fallback) bound to live ledger `clientTools` (`getWatchlist`, `getTranchesAndHashes`, `getRoleAndSystemStatus`) with strict out-of-scope guardrails so responses only reflect real account and ledger state.
- **Role-Locked Sessions (`DONOR` vs. `NGO` with Server-Side `HTTP 403` Parity):** Accounts on `/auth` carry a permanently locked role enforced via HMAC-signed tokens and FastAPI role guards (`HTTP 401` / `HTTP 403`), paired with an automatic in-memory fallback when `MONGODB_URI` is unset.

---

## Tech Stack & Hybrid Architecture

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS |
| **Voice Assistant** | `@elevenlabs/react` (`clientTools` + Web Speech API fallback) |
| **Backend API** | Python 3.11+, FastAPI (`apps/verifier-api`) |
| **Database** | MongoDB Atlas (`black_hole_ledger`) with automatic in-memory fallback |
| **Deployment** | Vercel (`blackholeledger.cv`) & Render (`blackholeledger-api.onrender.com`) |

```mermaid
flowchart LR
    U["Donor / NGO User (Desktop & Mobile)"] --> WEB["Next.js 14 Frontend + @elevenlabs/react (Vercel)"]
    WEB -->|"Bearer Token + X-User-Id + X-User-Role"| API["FastAPI Verifier & Role Gate (Render)"]

    subgraph VERIFIER["FastAPI Verification & Appeal Layer (apps/verifier-api)"]
        AUTH["Role-Lock Auth & HMAC Guards (401 / 403)"]
        FORENSIC["SHA-256 / bytes32, Semantic Nullifier, pHash & ELA"]
        GATES["Same-Tranche Idempotency, Auto-Freeze (409) & REPORT Appeals"]
        AUTH --> FORENSIC --> GATES
    end

    API --> VERIFIER
    VERIFIER -->|"pymongo AsyncMongoClient"| DB[("MongoDB Atlas: black_hole_ledger")]
    VERIFIER -.->|"Automatic Fallback if URI Unset"| MEM["In-Memory Store"]
    FORENSIC -.->|"bytes32 Digest & Nullifier Spec"| SOL["PurposeBoundEscrow.sol & NullifierRegistry.sol"]
```

### Core MongoDB Collections (`black_hole_ledger`)

- `users` — `userId`, `email`, salted `password_hash`, permanently locked `role` (`DONOR` / `NGO`), `linkedUpiOrBank`, `isVerified`
- `user_activity` — per-user `watchlist` and `funded` arrays (initialized empty `[]`)
- `hash_ledger` — `DONOR_PAYMENT`, `TRANCHE_RELEASE`, and `BLOCKED_MALPRACTICE` entries (`purpose`, `date`, `ngoName`, `amountInr`, `hash`, `status`, `utrNumber`)
- `notifications` — tranche-scoped proof review, `FUND_BLOCKED` freeze, and appeal notifications
- `proof_hashes` — anchored SHA-256 / `bytes32` hashes, normalized invoice references, semantic nullifiers, `tenderId`, `trancheId`, and release flags
- `blocked_tranches` & `tranche_appeals` — frozen tranche holds and NGO `REPORT` appeal applications (`APPEAL_PENDING`, `APPROVED`, `REJECTED`)

---

## Repository Structure

```text
NGO-tracker/
├── apps/
│   ├── web/                       # Next.js 14 App Router frontend
│   │   ├── package.json
│   │   └── src/
│   │       ├── app/
│   │       │   ├── auth/          # Minimal role-locked login & signup
│   │       │   ├── campaigns/new/ # Dedicated NGO campaign creation route
│   │       │   ├── dashboard/     # Funded tranches, blocked holds & quick hub
│   │       │   ├── flow-tracer/   # Fund-flow buckets & 5-stage DAG tracer
│   │       │   ├── projects/      # Directed Project -> Tenders -> Tranches -> Proof/Payment flow
│   │       │   ├── reconciliation/# Forensic invoice audit & compliance views
│   │       │   ├── transactions/  # Live SHA-256 hash stream & filters
│   │       │   └── watchlist/     # Saved project tenders
│   │       ├── components/        # GlobalNavbar (≡ sidebar toggle), VoiceAssistant, Auditors
│   │       ├── context/           # Shared ledger, role, freeze & appeal state
│   │       └── lib/               # API sync, currency formatting & semantic-colors palette
│   └── verifier-api/              # FastAPI backend & forensic verification engine
│       ├── .env.example
│       ├── main.py                # Auth, verification, freeze & appeal endpoints
│       ├── db.py                  # MongoDB Atlas & automatic in-memory storage layer
│       ├── escrow_dashboard.py
│       ├── requirements.txt
│       └── test_verifier.py
├── packages/
│   ├── contracts/                 # PurposeBoundEscrow.sol & NullifierRegistry.sol blueprints
│   └── shared/                    # Shared baseline campaign/ledger seed data
├── docs/                          # Architecture, threat model, ADRs & specs
└── README.md
```

---

## Judge Testing Guide (Donor & NGO Roles)

Open **https://blackholeledger.cv** (or `http://localhost:3000` locally):

### 1. Test NGO Operations (`NGO` Locked Role)
1. On `/auth`, sign in with **`NGO Demo`** (or create an account with **View as NGO**).
2. Click **`+ Create New Campaign →`** on `/dashboard` or `/projects` to anchor a new collection campaign on `/campaigns/new` (redirects back to `/projects`).
3. On `/projects`, click **`View Available Tenders`** on a project, select a tender, and click **`Tranches`** → **`MANAGE TRANCHE MILESTONES →`** → **`UPLOAD PROOF & BILL →`** to open the **Tranche Work Proof & Bill Upload** view.
4. Submit a bill reference + proof file to generate a SHA-256 digest. Re-submit the **same** bill/hash on the **same** tender & tranche to verify clean idempotent acceptance (`200 OK`).
5. **Test Auto-Freeze & `REPORT` Appeal:** Submit that same bill reference or file hash on a **different** tranche/tender. The submission is blocked (`HTTP 409`), the target tranche is automatically marked **`FROZEN`** (Crimson Red), and a Cobalt Blue **`REPORT`** button appears. Click **`REPORT`**, enter a justification, and submit (`APPEAL_PENDING`).
6. Confirm an NGO account cannot trigger donor-only release endpoints (`POST /api/dashboard/release-next-tranche` returns `HTTP 403`).

### 2. Test Donor Verification, Payment & Unfreeze (`DONOR` Locked Role)
1. Click **Logout** in the sidebar and sign in on `/auth` with **`Donor Demo`** (**View as Donor**).
2. Navigate via **Projects → Available Tenders**, click **`Select Tender & Pay →`** (or inspect tranches first and click **`CONTINUE TO PAYMENT →`**).
3. Contribute in **`₹ INR`** using **Instant UPI / QR** or **Bank NEFT / RTGS** (preset or custom INR amounts).
4. Check the **Notification Bell** or open the frozen tender's tranche view to inspect the NGO's written appeal and click **`Approve & Unfreeze`** or **`Keep Blocked`**.
5. Click **`TRACE ESCROW FLOW →`** to inspect fund buckets on `/flow-tracer`, and open `/transactions` to filter anchored SHA-256 hashes by Purpose, Date, or NGO.

---

## Local Setup Instructions

### Prerequisites
- **Node.js** 18+ (`npm`)
- **Python** 3.11+
- *(Optional)* A **MongoDB Atlas** URI (FastAPI runs in automatic in-memory fallback mode if omitted)

### 1. Backend (`apps/verifier-api`)

```bash
cd apps/verifier-api
python -m venv venv
```

Activate the virtual environment:
- **Windows (`cmd.exe`):** `venv\Scripts\activate.bat`
- **Windows (PowerShell):** `.\venv\Scripts\Activate.ps1`
- **macOS / Linux:** `source venv/bin/activate`

Install dependencies and configure environment variables:

```bash
pip install -r requirements.txt
cp .env.example .env
```

On Windows `cmd.exe`, use `copy .env.example .env`. Edit `apps/verifier-api/.env` with your local `MONGODB_URI`, `MONGODB_DB_NAME`, `AUTH_SECRET`, and `CORS_ORIGINS` (never commit `.env`), then start the API server:

```bash
uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

### 2. Frontend (`apps/web`)

In a new terminal:

```bash
cd apps/web
npm install
```

Create `apps/web/.env.local` (never commit `.env.local`) with your local API URL and optional ElevenLabs Agent ID:

```env
NEXT_PUBLIC_VERIFIER_API_URL=http://127.0.0.1:8000
# Optional: enables ElevenLabs conversational agent (falls back to Web Speech API if omitted)
NEXT_PUBLIC_ELEVENLABS_AGENT_ID=
```

Start the Next.js development server (or run a production build check):

```bash
npm run dev
# Or verify production compilation:
npm run build
```

Open **http://localhost:3000** in your browser.

