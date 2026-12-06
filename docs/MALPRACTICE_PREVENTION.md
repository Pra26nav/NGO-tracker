# Malpractice Prevention & Duplicate Hash Blocker Engine

## Overview
"The Black Hole Ledger" incorporates defense-in-depth mechanisms to protect donor capital against duplicate bill recycling, padded invoice amounts, and forged digital documents.

---

### 1. SHA-256 Binary Hash & Invoice Number Deduplication
- **Duplicate Detection:** Every uploaded bill or photo proof is hashed via WebCrypto SHA-256.
- **Historical Comparison:** If a hash or invoice reference matches an existing record across any tender or tranche, the upload is rejected instantly (`status: REJECTED_DUPLICATE_MALPRACTICE`).
- **Donor Malpractice Alert:** A prominent high-contrast alert displays the original file name, timestamp, and previous tender where the proof was claimed.

---

### 2. Error Level Analysis (ELA) & Perceptual Hashing
- **Pixel Compression Forensics:** Identifies high-frequency compression variances on digits, uncovering added zeroes (+₹3,00,000 forgeries).
- **Perceptual Distance:** Uses 64-bit DCT perceptual hashing (pHash) to detect cropped, resized, or rotated duplicate receipts even when binary SHA-256 hashes differ.

---

### 3. PurposeBoundEscrow.sol Autonomous Circuit Breaker
- **Zero Human Delay:** When an over-budget demand or forgery is detected, the contract emits `EmergencyFreeze(reason)`.
- **Vault Protection:** All disbursements across all tenders are auto-frozen immediately.
- **Clerical Mistake Resolution:** Authorized administrative roles can submit corrected line items within the tranche cap using `resolveAndUnfreezeTranche()`.
