# The Black Hole Ledger — 3-Step Tender-to-Payment Architecture

## Overview
"The Black Hole Ledger" restructures philanthropic and infrastructure fund allocation into an immutable, 3-step sequential flow designed to eliminate philanthropic black holes and guarantee zero-leakage execution.

---

### Step 1: Active Tenders Only
- **Scope:** Displays only verified active procurement tenders with positive remaining headroom (`remainingAmount > 0`).
- **Vendor-Locking:** Each tender is cryptographically bound to a certified vendor GSTIN and EVM address.
- **Visual Progress:** Segmented visual progress bars show disbursed capital vs. available headroom in both `INR` (Indian Rupee) and `ETH`.

---

### Step 2: Tranches & Milestone Evidence Gallery
- **Milestone Allocation:** Capital progresses in deterministic tranches (e.g. 20% / 30% / 30% / 20%).
- **Visual Proof Inspection:** Completed tranches provide high-resolution field proof photo galleries (geological tomography, rig mobilization logs, ultrasonic casing checks).
- **Consensus Signatures:** Releases require 3/3 independent verifier quorum signatures before subsequent tranches open for funding.

---

### Step 3: Tactile Payment & On-Chain Verification
- **One-Click Presets:** Donors select contribution amounts via tactile presets (`₹1,000`, `₹5,000`, `₹25,000`, `₹1,00,000`).
- **Dynamic QR Code:** Real-time generation of authentic QR matrix encoding vendor settlement and earmark tags.
- **Autonomous Circuit Breaker:** Any demand exceeding tranche caps or containing forged pixel resaving trips an instant smart contract freeze (`PurposeBoundEscrow.sol`).
