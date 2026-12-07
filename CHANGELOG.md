# Changelog — The Black Hole Ledger

All notable changes to "The Black Hole Ledger" project are documented in this file.

## [2.5.0] - 2026-12-07

### Core Architecture & Flow Upgrades
- **Sequential 3-Step Tender-to-Payment Lifecycle:**
  - **Step 1:** Active Tenders Only with live headroom filtering and EVM-locked vendor address binding.
  - **Step 2:** Tranches & Total Funds Collected with realistic field proof photo galleries and quorum signature verifications.
  - **Step 3:** Tactile Payment Screen with dynamic QR generation and instant one-click amount selection.
- **Tranche Milestone Progression Testbed:**
  - Interactive single-card carousel with side `<` and `>` controls, step indicators, and simulated milestone drip releases.
- **Duplicate Hash Blocker & Malpractice Prevention:**
  - On-the-fly WebCrypto SHA-256 calculation for proof images and bill PDFs.
  - Cross-tender and cross-tranche duplicate hash detection with prominent donor malpractice alerts.
- **Autonomous Circuit Breaker:**
  - Real-time comparison of OCR invoice demands against remaining tranche caps.
  - Instant on-chain freeze on over-budget demands or high-frequency pixel tampering.

### Tactile FinTech UI/UX Polish
- Added brutalist design tokens: `.card-tactile`, `.btn-tactile`, `.progress-segmented`, and `.badge-hash`.
- Replaced verbose text blocks with high-contrast segmented progress bars (Disbursed vs Headroom).
- Created interactive `CompactHashBadge` component with one-click clipboard copying and instant feedback.
- Cleaned up all double rupee (`₹₹`) occurrences and removed legacy denomination labels across explorer and summary cards.
- Restructured navigation to 3 core primary views on a single line: `PROJECTS & FUNDING`, `LIVE FUND FLOW`, `AUDIT & COMPLIANCE`.

### Smart Contract & Infrastructure
- PurposeBoundEscrow contract deployment bindings on Polygon Amoy testnet.
- Comprehensive unit test suites for contracts, currency conversions, and FastAPI verifier endpoints.
