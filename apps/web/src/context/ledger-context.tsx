"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
  useMemo,
} from "react";
import seedData from "@/data/campaign-seed.json";
import {
  checkBackendHealth,
  syncLogin,
  syncBankProfile,
  fetchUserActivity,
  syncUserActivity,
  fetchHashLedger,
  syncHashLedgerEntry,
  syncNotification,
  syncReadNotification,
  verifierFetch,
  subscribeApiSyncStatus,
  getApiSyncSnapshot,
  clearPersistenceWarning,
  setApiAuthSession,
  clearApiAuthSession,
  anchorProofHashWithBackend,
  releaseTrancheWithBackend,
  fetchBlockedTranches,
  blockTrancheWithBackend,
  fetchTrancheAppeals,
  fetchFundFlow,
  submitTrancheAppealWithBackend,
  resolveTrancheAppealWithBackend,
  fetchNotifications,
  ApiSyncSnapshot,
} from "@/lib/api-sync";

/* ────────────────────────────────────────────────────────────
   Data Types
──────────────────────────────────────────────────────────── */
export interface LedgerTransaction {
  id: string;
  donor: string;
  donorFull: string;
  amount: string;
  amountEth: number;
  amountUsd: number;
  amountInr: number;
  rail: "CRYPTO" | "UPI" | "CARD" | "NET_BANKING" | "WIRE" | "BANK_TRANSFER" | "IN_KIND_LOGISTICS" | "VOLUNTEER_SERVICE";
  token: string;
  purpose: string;
  txHash: string;
  status: "LOCKED_IN_ESCROW" | "RELEASED" | "FROZEN" | "RECEIVED_IN_WAREHOUSE" | "LOGGED_IN_REGISTRY";
  timestamp: string;
  block: number;
  utrNumber?: string | null;
  donorTaxId?: string | null;
  taxReceiptId?: string | null;
  // Feature 1: Non-Cash In-Kind & Inventory Tracking
  contributionType?: "MONEY" | "GOODS" | "FOOD" | "MEDICAL" | "VOLUNTEER_SERVICE" | "OTHER";
  itemName?: string | null;
  quantity?: number | null;
  unit?: string | null;
  estimatedValue?: number | null;
  inventory?: {
    pledged: number;
    received: number;
    distributed: number;
    damaged: number;
    remaining: number;
  } | null;
  // Feature 4: Voluntary Services (Time & Professional Skills)
  volunteerCategory?: "Medical" | "Legal" | "Teaching" | "Engineering" | "Other" | null;
  volunteerName?: string | null;
  volunteerRef?: string | null;
  hours?: number | null;
  sessions?: number | null;
  volunteerStatus?: "PLANNED" | "COMPLETED" | null;
}

export type VolunteerCategory = "Medical" | "Legal" | "Teaching" | "Engineering" | "Other";
export type VolunteerServiceStatus = "PLANNED" | "COMPLETED";

export interface VolunteerServiceRecord {
  id: string;
  volunteerName: string;
  volunteerRef?: string;
  category: VolunteerCategory;
  skillTitle: string;
  hours: number;
  sessions: number;
  status: VolunteerServiceStatus;
  estimatedValue: number;
  estimatedValueCurrency: string;
  hourlyRateEstimate?: number;
  estimatedHourlyRateInr?: number;
  estimatedTotalValueInr?: number;
  estimatedTotalValueUsd?: number;
  purposeId: string;
  purposeName: string;
  date: string;
  verificationHash?: string;
  verifiedBy?: string;
  notes?: string;
}

export interface VolunteerImpactSummary {
  totalHours: number;
  completedHours: number;
  plannedHours: number;
  totalSessions: number;
  totalVolunteers: number;
  uniqueVolunteers?: number;
  estimatedEconomicValueInr: number;
  estimatedEconomicValueUsd: number;
  estimatedValueInr?: number;
  estimatedValueUsd?: number;
  hoursByCategory: Record<VolunteerCategory, number>;
  sessionsByCategory: Record<VolunteerCategory, number>;
  byCategory?: Record<VolunteerCategory, { hours: number; sessions: number; estimatedValueInr: number; estimatedValueUsd: number }>;
  auditRule: string;
}

export interface TrancheState {
  trancheId: number;
  index: number;
  name: string;
  stage: string;
  amountEth: number;
  percentage: number;
  amountInr: number;
  amountUsd: number;
  status: "COMPLETED_VERIFIED" | "PENDING_VERIFICATION" | "LOCKED" | "RELEASED" | "BLOCKED" | "FROZEN";
  badge: string;
  description: string;
  recipientVendor?: string;
  verifiedNullifier?: string | null;
  releaseTxHash?: string | null;
  releasedAt?: string | null;
}

export type FundFlowBucket = "AVAILABLE" | "BLOCKED" | "APPEAL_PENDING" | "DISBURSED";

export interface FundFlowTransferRecord {
  id: string;
  tenderId: number;
  trancheId: number;
  amount: number;
  flowBucket: FundFlowBucket;
  fromParty: string;
  toParty: string;
  hash?: string;
  note?: string;
  timestamp: string;
}

export interface BlockedTrancheAllocation {
  key: string;
  tenderId: number;
  trancheId: number;
  status: "BLOCKED" | "FROZEN" | "UNFROZEN" | "APPEAL_PENDING" | "AVAILABLE";
  flowBucket?: FundFlowBucket;
  isFrozen: boolean;
  frozenAmount: number;
  blockedAmount: number;
  freezeReason: string;
  blockReason: string;
  flaggedHash?: string;
  attemptedHash?: string;
  invoiceNo?: string;
  frozenAt: string;
  blockedAt: string;
  appealStatus?: "APPEAL_PENDING" | "PENDING_DONOR_REVIEW" | "APPROVED_UNFROZEN" | "REJECTED_KEEP_FROZEN";
}

export interface TrancheAppealRecord {
  id: string;
  key: string;
  tenderId: number;
  trancheId: number;
  status: "APPEAL_PENDING" | "PENDING_DONOR_REVIEW" | "APPROVED_UNFROZEN" | "REJECTED_KEEP_FROZEN";
  flowBucket?: FundFlowBucket;
  reason: string;
  appealReason?: string;
  hash?: string;
  invoiceNo?: string;
  frozenAmount: number;
  submittedAt: string;
  resolvedAt?: string;
  resolutionNote?: string;
}

export interface FundBlockedNotification {
  id: string;
  type: "FUND_BLOCKED" | "TRANCHE_APPEAL" | "APPEAL_RESOLVED";
  tenderId: number;
  trancheId: number;
  amount: number;
  hash: string;
  reason: string;
  timestamp: string;
  read: boolean;
  appealStatus?: "APPEAL_PENDING" | "PENDING_DONOR_REVIEW" | "APPROVED_UNFROZEN" | "REJECTED_KEEP_FROZEN";
}

export interface TrancheProofRecord {
  id: string;
  tenderId: number;
  trancheId: number;
  stageName: string;
  proofType: "PROGRESS_IMAGE" | "BILL_INVOICE" | "COMPOSITE";
  fileName: string;
  fileSizeBytes: number;
  sha256Hash: string; // 0x... 32 bytes hex
  billReference?: string;
  claimedAmountInr: number;
  claimedAmountEth: number;
  vendorName: string;
  timestamp: string;
  status: "VERIFIED" | "REJECTED_DUPLICATE_MALPRACTICE";
  rejectionReason?: string;
  previewUrl?: string;
}

export interface MalpracticeAlert {
  id: string;
  tenderId: number;
  trancheId: number;
  attemptedHash: string;
  attemptedBillRef?: string;
  reusedFromTenderId: number;
  reusedFromTrancheId: number;
  originalFileName: string;
  originalTimestamp: string;
  blockedTimestamp: string;
  reason: string;
  claimedAmountInr: number;
}

export interface UsedProofHashMeta {
  tenderId: number;
  trancheId: number;
  fileName: string;
  timestamp: string;
  billReference?: string;
}

export interface UsedBillRefMeta {
  tenderId: number;
  trancheId: number;
  hash: string;
  timestamp: string;
}

export type HashLedgerEntryType = "DONOR_PAYMENT" | "TRANCHE_RELEASE" | "BLOCKED_MALPRACTICE";

export interface HashLedgerEntry {
  id: string;
  timestamp: string;
  type: HashLedgerEntryType;
  title: string;
  tenderLabel: string;
  trancheLabel: string;
  counterparty: string;
  amountInr: number;
  hash: string;
  status: "SETTLED" | "DISBURSED" | "BLOCKED_FROZEN" | "REJECTED_DUPLICATE";
  note: string;
  rail?: string;
  utrNumber?: string | null;
  purpose?: string;
  date?: string;
  ngoName?: string;
}

export interface WatchlistItem {
  tenderId: number;
  title: string;
  category: string;
  targetInr: number;
  remainingInr: number;
  percentage: number;
  viewedAt: string;
}

export interface FundedProjectRecord {
  id: string;
  tenderId: number;
  tenderTitle: string;
  trancheId?: number;
  trancheName?: string;
  amountInr: number;
  amountEth: number;
  rail: string;
  txHash: string;
  utrNumber?: string;
  fundedAt: string;
  donorName?: string;
  status: "LOCKED_IN_ESCROW" | "RELEASED";
}

export interface CollectionCampaignRecord {
  id: string;
  title: string;
  earmarkCategory: string;
  targetBudgetEth: number;
  targetBudgetInr: number;
  ngoTaxId: string;
  txHash: string;
  createdAt: string;
}

export const DEFAULT_HASH_LEDGER_ENTRIES: HashLedgerEntry[] = [
  {
    id: "HL-TX-2024-001",
    timestamp: "2024-02-14 09:30:15 UTC",
    type: "DONOR_PAYMENT",
    title: "Institutional Escrow Inflow • Rural Borewell Infrastructure",
    tenderLabel: "Tender #1: Wardha Deep Borewell Drilling",
    trancheLabel: "Tranche 1: Mobilization & Hydrogeological Survey",
    counterparty: "Tata Philanthropic Trust (UTR: HDFC99018274)",
    amountInr: 1346400,
    hash: "0x8a92f1b4c3d2e1f0a9b8c7d6e5f4a3b2c1d0e9f8a7b6c5d4e3f2a1b0c9d8e7f6",
    status: "SETTLED",
    note: "FCRA Institutional RTGS deposit earmarked for community water commons.",
    rail: "WIRE",
    utrNumber: "HDFC99018274",
    purpose: "Wardha Deep Borewell Drilling",
    date: "2024-02-14",
    ngoName: "Vidarbha Water Resilience Trust",
  },
  {
    id: "HL-TX-2024-002",
    timestamp: "2024-02-15 14:12:40 UTC",
    type: "DONOR_PAYMENT",
    title: "Direct Public Escrow Inflow • Aquifer Sounding Allocation",
    tenderLabel: "Tender #1: Wardha Deep Borewell Drilling",
    trancheLabel: "Tranche 1: Mobilization & Hydrogeological Survey",
    counterparty: "Sudha Murthy Foundation (UTR: ICIC44018291)",
    amountInr: 1346400,
    hash: "0x4d3e2f1a0b9c8d7e6f5a4b3c2d1e0f9a8b7c6d5e4f3a2b1c0d9e8f7a6b5c4d3e",
    status: "SETTLED",
    note: "Zero-gas relayer instant escrow settlement. 100% principal locked to Tender #1.",
    rail: "UPI",
    utrNumber: "ICIC44018291",
    purpose: "Wardha Deep Borewell Drilling",
    date: "2024-02-15",
    ngoName: "Vidarbha Water Resilience Trust",
  },
  {
    id: "HL-TX-2024-003",
    timestamp: "2024-02-22 17:45:00 UTC",
    type: "TRANCHE_RELEASE",
    title: "Tranche 1 Hydrogeological Milestone Disbursement",
    tenderLabel: "Tender #1: Wardha Deep Borewell Drilling",
    trancheLabel: "Tranche 1: Mobilization & Hydrogeological Survey",
    counterparty: "Maharashtra Certified Infrastructure Vendor (GSTIN-27VWW001Z)",
    amountInr: 2692800,
    hash: "0x5e19f2bb0088aa9911cc22dd33445566778899aabbccddeeff00112233445566",
    status: "DISBURSED",
    note: "Milestone proof & resistivity sounding signoff verified. 100% disbursed to vendor account.",
    rail: "BANK_TRANSFER",
    purpose: "Hydrogeological Survey & Resistivity Sounding",
    date: "2024-02-22",
    ngoName: "Maharashtra Jal Sansthan",
  },
  {
    id: "HL-TX-2024-004",
    timestamp: "2024-03-18 11:20:10 UTC",
    type: "BLOCKED_MALPRACTICE",
    title: "Malpractice Intercept: Duplicate SHA-256 Bill Hash Blocked",
    tenderLabel: "Tender #2: Solar Submersible Pumps",
    trancheLabel: "Tranche 1: Pump Procurement",
    counterparty: "Maharashtra Borewell & PVC Supply Co. (Attempted Submission)",
    amountInr: 2692800,
    hash: "0x3b890f5c1d72aa68329b31d4e08210375a004b901a8df9e874100c82fb1294a1",
    status: "REJECTED_DUPLICATE",
    note: "SHA-256 duplicate collision detected! Re-use of Ward 4 Aquifer Survey Signoff from Tender #1 blocked.",
    rail: "ESCROW_GATE",
    purpose: "Solar Submersible Pumps & Panels",
    date: "2024-03-18",
    ngoName: "WaterAid Rural Commons Directorate",
  },
  {
    id: "HL-TX-2024-005",
    timestamp: "2024-04-05 10:15:30 UTC",
    type: "DONOR_PAYMENT",
    title: "HDPE Storage & Pipelined Distribution Escrow Deposit",
    tenderLabel: "Tender #3: Storage Tanks & Distribution",
    trancheLabel: "Tranche 1: Tank Foundations",
    counterparty: "Azim Premji Philanthropic Initiatives (UTR: KKBK09182736)",
    amountInr: 2500000,
    hash: "0x1c84f93a77bd21e58290abcc00112233445566778899aabbccddeeff00112233",
    status: "SETTLED",
    note: "Earmarked grant for gravity-fed potable tap connectivity across 142 households.",
    rail: "WIRE",
    utrNumber: "KKBK09182736",
    purpose: "HDPE Storage & Pipelined Distribution",
    date: "2024-04-05",
    ngoName: "WaterAid Rural Commons Directorate",
  },
  {
    id: "HL-TX-2024-006",
    timestamp: "2024-05-12 16:20:00 UTC",
    type: "DONOR_PAYMENT",
    title: "Village Water Quality Testing & Fluoride Filtration",
    tenderLabel: "Tender #4: Water Testing Lab & Remediation",
    trancheLabel: "Tranche 1: Lab Instrumentation",
    counterparty: "Infosys Foundation Sustainable Jal Fund (UTR: SBI99281726)",
    amountInr: 1500000,
    hash: "0x9a8b7c6d5e4f3a2b1c0d9e8f7a6b5c4d3e2f1a0b9c8d7e6f5a4b3c2d1e0f9a8b",
    status: "SETTLED",
    note: "Spectrophotometer & portable field testing kits for heavy metals and nitrates.",
    rail: "UPI",
    utrNumber: "SBI99281726",
    purpose: "Water Quality & Fluoride Testing",
    date: "2024-05-12",
    ngoName: "Maharashtra GSDA Groundwater Agency",
  },
];

export interface TrancheDonorNotification {
  id: string;
  tenderId: number;
  trancheId: number;
  trancheTitle: string;
  proofHash: string;
  fileName: string;
  timestamp: string;
  status: "PENDING_DONOR_ACK" | "ACKNOWLEDGED";
  claimedAmountInr: number;
  amountInr?: number;
  vendorName: string;
  evidenceFileName?: string;
  evidenceTitle?: string;
  acknowledgedAt?: string;
  acknowledgedByDonorId?: string;
  acknowledgedTxHash?: string;
  previewUrl?: string;
}

export const DEFAULT_USER_TRANCHE_CONTRIBUTIONS: Record<string, number> = {
  "4-1": 50000,
  "4-2": 25000,
  "1-1": 50000,
  "2-1": 10000,
};

export const DEFAULT_TRANCHE_NOTIFICATIONS: TrancheDonorNotification[] = [
  {
    id: "NOTIF-T4-TR2-001",
    tenderId: 4,
    trancheId: 2,
    trancheTitle: "Tranche #2: Heavy Material Sourcing & Borewell Casing Drilling",
    proofHash: "0x6a11bb22cc33dd44ee55ff6600112233445566778899aabbccddeeff00112233",
    fileName: "Wardha_Cluster4_Borewell_Casing_Drilling_Signoff.jpg",
    timestamp: "2026-10-27 12:30:00 UTC",
    status: "PENDING_DONOR_ACK",
    claimedAmountInr: 4039200,
    vendorName: "Maharashtra Borewell & PVC Supply Co. (GSTIN-27WATER9988Z)",
  },
];

export const DEFAULT_TRANCHE_PROOFS: TrancheProofRecord[] = [
  {
    id: "PRF-INIT-T1-001",
    tenderId: 1,
    trancheId: 1,
    stageName: "Tranche 1: Borewell Hydrogeological Sounding & Ward 4 Aquifer Survey",
    proofType: "PROGRESS_IMAGE",
    fileName: "Ward4_Aquifer_Resistivity_Sounding_Signoff.png",
    fileSizeBytes: 2890000,
    sha256Hash: "0x3b890f5c1d72aa68329b31d4e08210375a004b901a8df9e874100c82fb1294a1",
    billReference: "INV-2024-MH-T1-001",
    claimedAmountInr: 2692800,
    claimedAmountEth: 10.0,
    vendorName: "Maharashtra Certified Infrastructure Vendor",
    timestamp: "2024-02-18 11:20:00 UTC",
    status: "VERIFIED",
  },
  {
    id: "PRF-INIT-T1-002",
    tenderId: 1,
    trancheId: 1,
    stageName: "Tranche 1: Ward 4 Hydrogeological Survey Invoice",
    proofType: "BILL_INVOICE",
    fileName: "Hydrogeological_Survey_Final_Invoice.pdf",
    fileSizeBytes: 1420000,
    sha256Hash: "0x1d5e7a9b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7",
    billReference: "INV-2024-MH-T1-002",
    claimedAmountInr: 2692800,
    claimedAmountEth: 10.0,
    vendorName: "Maharashtra Certified Infrastructure Vendor",
    timestamp: "2024-02-20 16:05:00 UTC",
    status: "VERIFIED",
  },
  {
    id: "PRF-INIT-001",
    tenderId: 4,
    trancheId: 1,
    stageName: "Tranche 1: Mobilization & Hydrogeological Survey",
    proofType: "PROGRESS_IMAGE",
    fileName: "GSDA_Borehole_Resistivity_Tomography_Scan.png",
    fileSizeBytes: 2451000,
    sha256Hash: "0x7f9a88c2419a4e21b8f0471c9d648210375a004b901a8df9e874100c82fb1294",
    billReference: "INV-2024-GSDA-001",
    claimedAmountInr: 2692800,
    claimedAmountEth: 10.0,
    vendorName: "Vidarbha Geological & Drilling Consultancy (GSTIN-27VWW001Z)",
    timestamp: "2024-03-14 10:45:22 UTC",
    status: "VERIFIED",
  },
  {
    id: "PRF-INIT-002",
    tenderId: 4,
    trancheId: 1,
    stageName: "Tranche 1: Mobilization & Heavy Casing Delivery",
    proofType: "BILL_INVOICE",
    fileName: "Heavy_Casing_Delivery_Ultrasonic_Log.pdf",
    fileSizeBytes: 1845000,
    sha256Hash: "0x4c2b9187e248b9a103c8091da316499820f171ea7e411b089c2fa7419e5d6290",
    billReference: "INV-MH-CASING-8821",
    claimedAmountInr: 2692800,
    claimedAmountEth: 10.0,
    vendorName: "Vidarbha Geological & Drilling Consultancy (GSTIN-27VWW001Z)",
    timestamp: "2024-03-16 14:12:08 UTC",
    status: "VERIFIED",
  },
];

export const DEFAULT_USED_PROOF_HASHES: Record<string, UsedProofHashMeta> = {
  "0x3b890f5c1d72aa68329b31d4e08210375a004b901a8df9e874100c82fb1294a1": {
    tenderId: 1,
    trancheId: 1,
    fileName: "Ward4_Aquifer_Resistivity_Sounding_Signoff.png",
    timestamp: "2024-02-18 11:20:00 UTC",
    billReference: "INV-2024-MH-T1-001",
  },
  "0x1d5e7a9b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7": {
    tenderId: 1,
    trancheId: 1,
    fileName: "Hydrogeological_Survey_Final_Invoice.pdf",
    timestamp: "2024-02-20 16:05:00 UTC",
    billReference: "INV-2024-MH-T1-002",
  },
  "0x7f9a88c2419a4e21b8f0471c9d648210375a004b901a8df9e874100c82fb1294": {
    tenderId: 4,
    trancheId: 1,
    fileName: "GSDA_Borehole_Resistivity_Tomography_Scan.png",
    timestamp: "2024-03-14 10:45:22 UTC",
    billReference: "INV-2024-GSDA-001",
  },
  "0x4c2b9187e248b9a103c8091da316499820f171ea7e411b089c2fa7419e5d6290": {
    tenderId: 4,
    trancheId: 1,
    fileName: "Heavy_Casing_Delivery_Ultrasonic_Log.pdf",
    timestamp: "2024-03-16 14:12:08 UTC",
    billReference: "INV-MH-CASING-8821",
  },
};

export const DEFAULT_USED_BILL_REFERENCES: Record<string, UsedBillRefMeta> = {
  "INV-2024-MH-T1-001": {
    tenderId: 1,
    trancheId: 1,
    hash: "0x3b890f5c1d72aa68329b31d4e08210375a004b901a8df9e874100c82fb1294a1",
    timestamp: "2024-02-18 11:20:00 UTC",
  },
  "INV-2024-MH-T1-002": {
    tenderId: 1,
    trancheId: 1,
    hash: "0x1d5e7a9b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7",
    timestamp: "2024-02-20 16:05:00 UTC",
  },
  "INV-2024-GSDA-001": {
    tenderId: 4,
    trancheId: 1,
    hash: "0x7f9a88c2419a4e21b8f0471c9d648210375a004b901a8df9e874100c82fb1294",
    timestamp: "2024-03-14 10:45:22 UTC",
  },
  "INV-MH-CASING-8821": {
    tenderId: 4,
    trancheId: 1,
    hash: "0x4c2b9187e248b9a103c8091da316499820f171ea7e411b089c2fa7419e5d6290",
    timestamp: "2024-03-16 14:12:08 UTC",
  },
};

export type UserRole = "DONOR" | "NGO";

export interface UserSession {
  userId: string;
  email: string;
  role: UserRole;
  fullName?: string;
  organizationName?: string;
  isAuthenticated: boolean;
  isVerified: boolean;
  loggedInAt: string;
}

export const TOTAL_BUDGET_TARGET_ETH = 50.0;
export const TOTAL_BUDGET_TARGET_INR = 13464000.0;
export const INITIAL_DISBURSED_ETH = 10.0;
export const INITIAL_DISBURSED_INR = 2692800.0;
export const INITIAL_VAULT_ETH = 40.0;
export const INITIAL_VAULT_INR = 10771200.0;
export const TRANCHE_WEIGHTS = [0.20, 0.30, 0.30, 0.20] as const;

export function getCanonicalTranches(targetInr: number = TOTAL_BUDGET_TARGET_INR): TrancheState[] {
  const t1Inr = Math.round(targetInr * 0.20); // ₹26,92,800
  const t2Inr = Math.round(targetInr * 0.30); // ₹40,39,200
  const t3Inr = Math.round(targetInr * 0.30); // ₹40,39,200
  const t4Inr = targetInr - (t1Inr + t2Inr + t3Inr); // ₹26,92,800 (exact zero drift)

  return [
    {
      trancheId: 1,
      index: 0,
      name: "Tranche 1: Mobilization & Hydrogeological Survey",
      stage: "Mobilization",
      amountEth: 10.0,
      percentage: 20,
      amountInr: t1Inr,
      amountUsd: 32000.0,
      status: "COMPLETED_VERIFIED",
      badge: "RELEASED",
      description: "Initial mobilization, hydro-geological mapping, and contractor site survey across 4 target village clusters.",
      verifiedNullifier: "0x88c1901f2a4b77d1e2f3a4b5c6d7e8f901a2b3c4d5e6f708192a3b4c5d6e33e1",
      releaseTxHash: "0x5e19f2bb0088aa9911cc22dd33445566778899aabbccddeeff00112233445566",
      releasedAt: "2026-10-24 14:20:00 UTC",
      recipientVendor: "Vidarbha Geological & Drilling Consultancy (GSTIN-27VWW001Z)",
    },
    {
      trancheId: 2,
      index: 1,
      name: "Tranche 2: Heavy Material Sourcing & Borewell Casing Drilling",
      stage: "Material Sourcing",
      amountEth: 15.0,
      percentage: 30,
      amountInr: t2Inr,
      amountUsd: 48000.0,
      status: "PENDING_VERIFICATION",
      badge: "CURRENT EARMARK",
      description: "Procurement of 4x 5HP submersible pumps, 200m 150mm heavy PVC casing pipes, and drilling rig operations.",
      verifiedNullifier: null,
      recipientVendor: "Maharashtra Borewell & PVC Supply Co. (GSTIN-27WATER9988Z)",
    },
    {
      trancheId: 3,
      index: 2,
      name: "Tranche 3: Solar Pump & 5,000L Storage Installation",
      stage: "Installation",
      amountEth: 15.0,
      percentage: 30,
      amountInr: t3Inr,
      amountUsd: 48000.0,
      status: "LOCKED",
      badge: "LOCKED IN VAULT",
      description: "Solar microgrid inverter connection, multi-stage water filtration, and 5000L HDPE clean water storage.",
      verifiedNullifier: null,
      recipientVendor: "Apex Green Solar & Clean Water Ltd (GSTIN-27SOLAR4411Z)",
    },
    {
      trancheId: 4,
      index: 3,
      name: "Tranche 4: Commissioning, Fluoride Audit & Household Handover",
      stage: "Commissioning & Audit",
      amountEth: 10.0,
      percentage: 20,
      amountInr: t4Inr,
      amountUsd: 32000.0,
      status: "LOCKED",
      badge: "LOCKED IN VAULT",
      description: "Water quality lab testing, fluoride reduction audit, grampanchayat handover to 142 rural households.",
      verifiedNullifier: null,
      recipientVendor: "Maharashtra Rural Health Care Trust (GSTIN-27MED1122Z)",
    },
  ];
}

export interface LedgerContextValue {
  session: UserSession | null;
  isAuthenticated: boolean;
  login: (params: {
    email: string;
    userId: string;
    role: UserRole;
    password?: string;
    mode?: "LOGIN" | "SIGNUP";
    fullName?: string;
    organizationName?: string;
  }) => Promise<{ success: boolean; error?: string }>;
  logout: () => void;
  activeRole: UserRole;
  isNgoView: boolean;
  isDonorView: boolean;
  setActiveRole: (role: UserRole) => void;
  toggleRole: () => void;
  totalDonated: number;
  totalCommitted: number;
  totalBudgetTarget: number;
  totalBudgetTargetInr: number;
  remainingToFund: number;
  remainingToFundInr: number;
  fundingPercentage: number;
  isFullyFunded: boolean;
  vaultBalance: number;
  releasedAmount: number;
  escrowStatus: "ACTIVE" | "FROZEN";
  frozenReason: string | null;
  recentTxs: LedgerTransaction[];
  tranches: TrancheState[];
  campaign: typeof seedData.campaign;
  collectionCampaigns: CollectionCampaignRecord[];
  createCollectionCampaign: (params: {
    title: string;
    earmarkCategory: string;
    targetBudgetEth: number;
    ngoTaxId: string;
  }) => CollectionCampaignRecord;
  exchangeRates: { ethUsd: number; usdInr: number; ethInr: number };
  liveSyncConnected: boolean;
  addDonation: (params: {
    donorIdentifier?: string;
    donorName?: string;
    amount: number;
    rail: "CRYPTO" | "UPI" | "CARD" | "NET_BANKING" | "WIRE" | "BANK_TRANSFER" | "IN_KIND_LOGISTICS" | "VOLUNTEER_SERVICE";
    token: string;
    purposeName?: string;
    utrNumber?: string | null;
    donorEmail?: string;
    donorTaxId?: string;
    contributionType?: "MONEY" | "GOODS" | "FOOD" | "MEDICAL" | "VOLUNTEER_SERVICE" | "OTHER";
    itemName?: string;
    quantity?: number;
    unit?: string;
    estimatedValue?: number;
    inventory?: {
      pledged: number;
      received: number;
      distributed: number;
      damaged: number;
      remaining: number;
    };
    volunteerCategory?: VolunteerCategory;
    volunteerName?: string;
    volunteerRef?: string;
    skillTitle?: string;
    hours?: number;
    sessions?: number;
    volunteerStatus?: VolunteerServiceStatus;
  }) => LedgerTransaction;
  fundTender: (params: {
    tenderId: number;
    tenderTitle: string;
    amountEth: number;
    rail: "CRYPTO" | "UPI" | "CARD" | "NET_BANKING" | "WIRE" | "BANK_TRANSFER" | "IN_KIND_LOGISTICS" | "VOLUNTEER_SERVICE";
    token?: string;
    donorIdentifier?: string;
    donorName?: string;
    utrNumber?: string | null;
    txHash?: string;
  }) => LedgerTransaction;
  releaseTranche: (
    trancheId: number,
    amountEth?: number,
    vendorName?: string
  ) => void;
  freezeEscrow: (reason: string, offendingTxHash?: string) => void;
  unfreezeEscrow: () => void;
  resetToBaseline: () => void;
  trustScore: number;
  setTrustScore: (score: number) => void;
  statementFreshness: BankStatementFreshness;
  volunteerServices: VolunteerServiceRecord[];
  volunteerImpact: VolunteerImpactSummary;
  logVolunteerService: (record: {
    volunteerName: string;
    category: VolunteerCategory;
    skillTitle: string;
    hours: number;
    sessions?: number;
    status?: VolunteerServiceStatus;
    volunteerRef?: string;
    hourlyRateEstimate?: number;
    estimatedHourlyRateInr?: number;
    estimatedValue?: number;
    estimatedTotalValueInr?: number;
    estimatedTotalValueUsd?: number;
    purposeId?: string;
    purposeName?: string;
    notes?: string;
  }) => Promise<VolunteerServiceRecord>;
  latestDonorTx: LedgerTransaction | null;
  setLatestDonorTx: (tx: LedgerTransaction | null) => void;
  userProfile: UserProfile;
  setUserProfile: React.Dispatch<React.SetStateAction<UserProfile>>;
  linkUserProfile: (profile: Partial<UserProfile>) => void;
  saveUserProfile: (profile: Partial<UserProfile>) => void;
  unlinkUserProfile: () => void;
  trancheProofs: TrancheProofRecord[];
  usedProofHashes: Record<string, UsedProofHashMeta>;
  usedBillReferences: Record<string, UsedBillRefMeta>;
  malpracticeAlert: MalpracticeAlert | null;
  submitTrancheProof: (params: {
    tenderId: number;
    trancheId: number;
    stageName?: string;
    proofType: "PROGRESS_IMAGE" | "BILL_INVOICE" | "COMPOSITE";
    fileName: string;
    fileSizeBytes: number;
    sha256Hash: string;
    billReference?: string;
    claimedAmountInr: number;
    vendorName: string;
    previewUrl?: string;
  }) => {
    success: boolean;
    duplicate: boolean;
    idempotentSameTranche?: boolean;
    message?: string;
    error?: string;
    alert?: MalpracticeAlert;
    record: TrancheProofRecord;
  };
  dismissMalpracticeAlert: () => void;
  hashLedgerEntries: HashLedgerEntry[];
  recordHashLedgerEntry: (
    entry: Omit<HashLedgerEntry, "id" | "timestamp"> & {
      id?: string;
      timestamp?: string;
    }
  ) => HashLedgerEntry;
  userTrancheContributions: Record<string, number>;
  trancheNotifications: TrancheDonorNotification[];
  getUserTrancheContribution: (tenderId: number, trancheId: number) => number;
  hasContributedToTranche: (tenderId: number, trancheId: number) => boolean;
  recordTrancheContribution: (tenderId: number, trancheId: number, amountInr: number) => void;
  acknowledgeTrancheRelease: (notificationId: string, tenderId: number, trancheId: number) => {
    success: boolean;
    txHash: string;
    blocked?: boolean;
    error?: string;
    notification?: TrancheDonorNotification;
  };
  blockedTranches: Record<string, BlockedTrancheAllocation>;
  trancheAppeals: Record<string, TrancheAppealRecord>;
  fundFlowTransfers: FundFlowTransferRecord[];
  fundBlockedNotifications: FundBlockedNotification[];
  getTrancheFlowBucket: (tenderId: number, trancheId: number, defaultReleased?: boolean) => FundFlowBucket;
  submitTrancheAppeal: (params: {
    tenderId: number;
    trancheId: number;
    reason: string;
    flaggedHash?: string;
    invoiceNo?: string;
    frozenAmount?: number;
    vendorName?: string;
  }) => Promise<{ success: boolean; error?: string; appeal?: TrancheAppealRecord }>;
  resolveTrancheAppeal: (params: {
    tenderId: number;
    trancheId: number;
    decision: "APPROVE" | "REJECT";
    resolutionNote?: string;
  }) => Promise<{ success: boolean; decision: "APPROVE" | "REJECT" }>;
  isUserVerified: boolean;
  setIsUserVerified: (verified: boolean) => void;
  toggleUserVerification: () => void;
  readNotificationIds: string[];
  markAllNotificationsRead: () => void;
  markNotificationRead: (id: string) => void;
  isBankModalOpen: boolean;
  setIsBankModalOpen: (open: boolean) => void;
  isSettingsModalOpen: boolean;
  setIsSettingsModalOpen: (open: boolean) => void;
  watchlist: WatchlistItem[];
  viewedProjectIds: number[];
  addToWatchlist: (item: {
    tenderId: number;
    title: string;
    category?: string;
    targetInr: number;
    remainingInr: number;
    percentage?: number;
  }) => void;
  removeFromWatchlist: (tenderId: number) => void;
  clearWatchlist: () => void;
  fundedProjects: FundedProjectRecord[];
  recordFundedProject: (
    record: Omit<FundedProjectRecord, "id" | "fundedAt"> & { id?: string; fundedAt?: string }
  ) => FundedProjectRecord;
  clearFundedProjects: () => void;
  backendHealth: {
    online: boolean;
    mongodbConnected: boolean;
    dbName?: string;
    mode?: string;
  };
  apiSyncStatus: ApiSyncSnapshot;
  retryBackendSync: () => Promise<void>;
  dismissPersistenceWarning: () => void;
}

export interface UserProfile {
  name: string;
  upiId: string;
  bankName: string;
  accountNumber: string;
  ifscCode?: string;
  isLinked: boolean;
  isSaved?: boolean;
}

export interface BankStatementFreshness {
  lastStatementUploadDate: string;
  reportingPeriod: string;
  daysElapsed: number;
  thresholdDays: number;
  isOverdue: boolean;
  stalenessLevel: "FRESH" | "EXPIRING_SOON" | "OVERDUE" | "CRITICAL";
  warningBadge: string;
  statementFilename?: string;
  statementHash?: string;
  bankName?: string;
  accountNumberMasked?: string;
  uploadedBy?: string;
  auditRule?: string;
}

export const DEFAULT_STATEMENT_FRESHNESS: BankStatementFreshness = {
  lastStatementUploadDate: "2026-09-14T09:30:00Z",
  reportingPeriod: "Q3 2026 (July 1 - September 14, 2026)",
  daysElapsed: 42,
  thresholdDays: 30,
  isOverdue: true,
  stalenessLevel: "OVERDUE",
  warningBadge: "⚠️ Statement Overdue: 42 days since last upload",
  statementFilename: "ICICI_Corporate_Escrow_Statement_Q3_2026.pdf",
  statementHash: "0x5e89a3f2d1c087b4e91234567890abcdef1234567890abcdef1234567890abcd",
  bankName: "ICICI Bank Ltd — FCRA & Institutional Escrow Branch",
  accountNumberMasked: "•••• •••• •••• 9012",
  uploadedBy: "FinOps Officer (Anand Verma, CA)",
  auditRule: "RBI FCRA / Standard Philanthropic Audit Rule: Bank statements must be reconciled every 30 days.",
};

export const DEFAULT_VOLUNTEER_SERVICES: VolunteerServiceRecord[] = [
  {
    id: "VOL-001",
    volunteerName: "Dr. Sunita Rao (MD)",
    volunteerRef: "MCI-REG-2012-44102",
    category: "Medical",
    skillTitle: "Rural Fluorosis Screening & Pediatric Triage Health Camp",
    hours: 48,
    sessions: 8,
    status: "COMPLETED",
    hourlyRateEstimate: 5000,
    estimatedValue: 240000,
    estimatedValueCurrency: "INR",
    purposeId: "water-wardha",
    purposeName: "Rural Water Infrastructure Fund (Maharashtra Cluster)",
    date: "2026-10-18",
    verificationHash: "0x4a18b7c29e0134df8921a4bc567890ef1234567890abcdef1234567890abcdef",
    verifiedBy: "District Medical Officer & NGO Field Director",
    notes: "Diagnostic screening of 312 children across 4 hamlets for early skeletal and dental fluorosis.",
  },
  {
    id: "VOL-002",
    volunteerName: "Er. Pradeep Patil (M.Tech, Civil)",
    volunteerRef: "IEI-ENG-99881",
    category: "Engineering",
    skillTitle: "Hydrogeological Aquifer Mapping & Borewell Casing Structural Integrity",
    hours: 36,
    sessions: 6,
    status: "COMPLETED",
    hourlyRateEstimate: 5000,
    estimatedValue: 180000,
    estimatedValueCurrency: "INR",
    purposeId: "water-wardha",
    purposeName: "Rural Water Infrastructure Fund (Maharashtra Cluster)",
    date: "2026-10-21",
    verificationHash: "0x7890abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234",
    verifiedBy: "Chief Structural Consultant, Vidarbha Geoconsult",
    notes: "Resistivity soundings and acoustic telemetry check on 3 deep borewells prior to pump lowering.",
  },
  {
    id: "VOL-003",
    volunteerName: "Adv. Rajesh Deshmukh",
    volunteerRef: "BAR-MAH-2009-8812",
    category: "Legal",
    skillTitle: "Grampanchayat Water Rights Easement & Statutory FCRA Advisory",
    hours: 24,
    sessions: 4,
    status: "COMPLETED",
    hourlyRateEstimate: 5000,
    estimatedValue: 120000,
    estimatedValueCurrency: "INR",
    purposeId: "water-wardha",
    purposeName: "Rural Water Infrastructure Fund (Maharashtra Cluster)",
    date: "2026-10-22",
    verificationHash: "0x11223344556677889900aabbccddeeff0011223344556677889900aabbccddee",
    verifiedBy: "Legal Compliance Watchtower & Panchayat Secretary",
    notes: "Execution of irrevocable public utility easements for solar pump stations on community commons land.",
  },
  {
    id: "VOL-004",
    volunteerName: "Prof. Anita Roy (Ph.D.)",
    volunteerRef: "EDU-UGC-19940",
    category: "Teaching",
    skillTitle: "WASH Community Hygiene, Water ATM Operation & Testing Kit Workshops",
    hours: 32,
    sessions: 6,
    status: "COMPLETED",
    hourlyRateEstimate: 3000,
    estimatedValue: 96000,
    estimatedValueCurrency: "INR",
    purposeId: "water-wardha",
    purposeName: "Rural Water Infrastructure Fund (Maharashtra Cluster)",
    date: "2026-10-23",
    verificationHash: "0x5566778899001122334455667788990011223344556677889900112233445566",
    verifiedBy: "Zilla Parishad Education Coordinator",
    notes: "Trained 45 village women self-help group leaders on daily chemical reagent testing and RFID ATM maintenance.",
  },
  {
    id: "VOL-005",
    volunteerName: "Er. Vikram Shinde (B.E., Solar)",
    volunteerRef: "SOLAR-MAHA-0091",
    category: "Engineering",
    skillTitle: "Solar Submersible Inverter Telemetry Calibration & PV Field Hookup",
    hours: 16,
    sessions: 2,
    status: "PLANNED",
    hourlyRateEstimate: 5000,
    estimatedValue: 80000,
    estimatedValueCurrency: "INR",
    purposeId: "water-wardha",
    purposeName: "Rural Water Infrastructure Fund (Maharashtra Cluster)",
    date: "2026-10-28",
    verificationHash: "0x99aabbccddeeff00112233445566778899aabbccddeeff001122334455667788",
    verifiedBy: "Scheduled Field Deployment",
    notes: "Staged integration of remote 4G telemetry sensors on 4x 5HP inverters for automated flow logging.",
  },
  {
    id: "VOL-006",
    volunteerName: "Dr. Arvind Joshi (MBBS, DPH)",
    volunteerRef: "MCI-REG-2018-77112",
    category: "Medical",
    skillTitle: "Post-Monsoon Waterborne Illness Monitoring & Clean Water Follow-up",
    hours: 20,
    sessions: 3,
    status: "PLANNED",
    hourlyRateEstimate: 5000,
    estimatedValue: 100000,
    estimatedValueCurrency: "INR",
    purposeId: "water-wardha",
    purposeName: "Rural Water Infrastructure Fund (Maharashtra Cluster)",
    date: "2026-10-30",
    verificationHash: "0x2233445566778899001122334455667788990011223344556677889900112233",
    verifiedBy: "Scheduled Clinic Roster",
    notes: "Baseline health survey on gastrointestinal incidence 30 days post-chlorination.",
  },
];

export const DEFAULT_VOLUNTEER_IMPACT: VolunteerImpactSummary = {
  totalHours: 176,
  completedHours: 140,
  plannedHours: 36,
  totalSessions: 29,
  totalVolunteers: 6,
  uniqueVolunteers: 6,
  estimatedEconomicValueInr: 816000,
  estimatedEconomicValueUsd: 9696.97,
  estimatedValueInr: 816000,
  estimatedValueUsd: 9697,
  hoursByCategory: {
    Medical: 68,
    Legal: 24,
    Teaching: 32,
    Engineering: 52,
    Other: 0,
  },
  sessionsByCategory: {
    Medical: 11,
    Legal: 4,
    Teaching: 6,
    Engineering: 8,
    Other: 0,
  },
  byCategory: {
    Medical: { hours: 68, sessions: 11, estimatedValueInr: 340000, estimatedValueUsd: 4040 },
    Engineering: { hours: 52, sessions: 8, estimatedValueInr: 260000, estimatedValueUsd: 3090 },
    Teaching: { hours: 32, sessions: 6, estimatedValueInr: 96000, estimatedValueUsd: 1141 },
    Legal: { hours: 24, sessions: 4, estimatedValueInr: 120000, estimatedValueUsd: 1426 },
    Other: { hours: 0, sessions: 0, estimatedValueInr: 0, estimatedValueUsd: 0 },
  },
  auditRule: "Anti-Inflation Guarantee: Pro-bono voluntary services are verified and tracked strictly by professional hours; estimated economic values are never inflated into cash or escrow totals.",
};

const STORAGE_KEY = "bhol_ledger_state_v4";

/* ────────────────────────────────────────────────────────────
   Initial Baseline Seed Transactions (Pre-populated 5-6 Realistic Entries)
──────────────────────────────────────────────────────────── */
const INITIAL_TRANSACTIONS: LedgerTransaction[] = [
  {
    id: "TX-401",
    donor: "PurposeBoundEscrow.sol",
    donorFull: "0x3Af19B02cD319985E1e012399F319114d5e56E1",
    amount: "10.00 ETH",
    amountEth: 10.0,
    amountUsd: 32000.0,
    amountInr: 2692800.0,
    rail: "CRYPTO",
    token: "ETH",
    purpose: "Tranche 1 Borewell Sourcing (Vidarbha Geological & Drilling)",
    txHash: "0x5e19f2bb0088aa9911cc22dd33445566778899aabbccddeeff00112233445566",
    status: "RELEASED",
    timestamp: "2026-10-24 14:20:00 UTC",
    block: 20491845,
    taxReceiptId: "80G-2026-401001",
  },
  {
    id: "TX-402",
    donor: "PurposeBoundEscrow.sol",
    donorFull: "0x3Af19B02cD319985E1e012399F319114d5e56E1",
    amount: "15.00 ETH",
    amountEth: 15.0,
    amountUsd: 48000.0,
    amountInr: 4039200.0,
    rail: "CRYPTO",
    token: "ETH",
    purpose: "Phase 2 Solar Pump Installation (SunPower Rural Tech Ltd)",
    txHash: "0x6f20a3cc1199bb0022dd33445566778899aabbccddeeff0011223344556677",
    status: "LOCKED_IN_ESCROW",
    timestamp: "2026-10-25 09:15:00 UTC",
    block: 20491850,
    taxReceiptId: "80G-2026-402002",
  },
  {
    id: "TX-403",
    donor: "PurposeBoundEscrow.sol",
    donorFull: "0x3Af19B02cD319985E1e012399F319114d5e56E1",
    amount: "12.00 ETH",
    amountEth: 12.0,
    amountUsd: 38400.0,
    amountInr: 3231360.0,
    rail: "CRYPTO",
    token: "ETH",
    purpose: "Water Tank Logistics & Storage (Mahalaxmi Poly & HDPE Tanks)",
    txHash: "0x7a31b4dd2200cc1133ee445566778899aabbccddeeff001122334455667788",
    status: "LOCKED_IN_ESCROW",
    timestamp: "2026-10-25 10:45:00 UTC",
    block: 20491858,
    taxReceiptId: "80G-2026-403003",
  },
  {
    id: "TX-404",
    donor: "PurposeBoundEscrow.sol",
    donorFull: "0x3Af19B02cD319985E1e012399F319114d5e56E1",
    amount: "3.00 ETH",
    amountEth: 3.0,
    amountUsd: 9600.0,
    amountInr: 807840.0,
    rail: "CRYPTO",
    token: "ETH",
    purpose: "Geological Hydro-Survey Mobilization (GeoGround Consultants)",
    txHash: "0x8b42c5ee3311dd2244ff5566778899aabbccddeeff00112233445566778899",
    status: "RELEASED",
    timestamp: "2026-10-24 11:30:00 UTC",
    block: 20491830,
    taxReceiptId: "80G-2026-404004",
  },
  {
    id: "TX-405",
    donor: "PurposeBoundEscrow.sol",
    donorFull: "0x3Af19B02cD319985E1e012399F319114d5e56E1",
    amount: "8.00 ETH",
    amountEth: 8.0,
    amountUsd: 25600.0,
    amountInr: 2154240.0,
    rail: "CRYPTO",
    token: "ETH",
    purpose: "Piping Network & Water ATM Handover (Nagpur PVC Hardware)",
    txHash: "0x9c53d6ff4422ee33550066778899aabbccddeeff00112233445566778899aa",
    status: "LOCKED_IN_ESCROW",
    timestamp: "2026-10-25 12:20:00 UTC",
    block: 20491872,
    taxReceiptId: "80G-2026-405005",
  },
  {
    id: "TX-406",
    donor: "PurposeBoundEscrow.sol",
    donorFull: "0x3Af19B02cD319985E1e012399F319114d5e56E1",
    amount: "2.00 ETH",
    amountEth: 2.0,
    amountUsd: 6400.0,
    amountInr: 538560.0,
    rail: "CRYPTO",
    token: "ETH",
    purpose: "Community Panchayat Verification Audit (Wardha Water Council)",
    txHash: "0xad64e7005533ff446611778899aabbccddeeff00112233445566778899aabb",
    status: "RELEASED",
    timestamp: "2026-10-25 13:00:00 UTC",
    block: 20491880,
    taxReceiptId: "80G-2026-406006",
  },
  {
    id: "DON-904",
    donor: "Rotary Global Health",
    donorFull: "rotary.international.relief@rotary.org",
    amount: "150 kits",
    amountEth: 5.86,
    amountUsd: 18750.0,
    amountInr: 1577812.0,
    rail: "IN_KIND_LOGISTICS",
    token: "KIT",
    purpose: "Emergency Rural Medical Clinics",
    txHash: "0x7a8b9c0d1e2f3a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3",
    status: "RECEIVED_IN_WAREHOUSE",
    timestamp: "2026-10-25 09:15:00 UTC",
    block: 20491845,
    taxReceiptId: "80G-2026-904001",
    contributionType: "MEDICAL",
    itemName: "Emergency Surgical & First-Aid Triage Kits",
    quantity: 150,
    unit: "kits",
    estimatedValue: 18750.0,
    inventory: {
      pledged: 150,
      received: 150,
      distributed: 120,
      damaged: 4,
      remaining: 26,
    },
  },
  {
    id: "DON-905",
    donor: "Kirloskar Clean Tech",
    donorFull: "csr.donations@kirloskar-water.com",
    amount: "40 units",
    amountEth: 7.5,
    amountUsd: 24000.0,
    amountInr: 2019600.0,
    rail: "IN_KIND_LOGISTICS",
    token: "UNIT",
    purpose: "Rural Water Infrastructure Fund (Maharashtra Cluster)",
    txHash: "0x5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b",
    status: "RECEIVED_IN_WAREHOUSE",
    timestamp: "2026-10-25 10:20:00 UTC",
    block: 20491852,
    taxReceiptId: "80G-2026-905002",
    contributionType: "GOODS",
    itemName: "Solar Submersible Borewell Pumps (5HP)",
    quantity: 40,
    unit: "units",
    estimatedValue: 24000.0,
    inventory: {
      pledged: 40,
      received: 40,
      distributed: 32,
      damaged: 1,
      remaining: 7,
    },
  },
  {
    id: "DON-901",
    donor: "Verified Escrow Contributor (HDFC •••• 4092)",
    donorFull: "Verified Escrow Contributor (HDFC Institutional Escrow 4092)",
    amount: "₹1,34,64,000",
    amountEth: 50.0,
    amountUsd: 160000.0,
    amountInr: 13464000.0,
    rail: "CRYPTO",
    token: "INR",
    purpose: seedData.campaign.name,
    txHash: "0x8a9f2c11d4e8b00192f3a1c55e67d89012b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7",
    status: "LOCKED_IN_ESCROW",
    timestamp: "2026-10-24 10:15:00 UTC",
    block: 20491823,
    taxReceiptId: "80G-2026-990142",
  },
];

const LedgerContext = createContext<LedgerContextValue | null>(null);

export function LedgerProvider({ children }: { children: React.ReactNode }) {
  // User Session & Authentication State
  const [session, setSession] = useState<UserSession | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);

  // Global Locked Interface Role (DONOR vs NGO)
  const [activeRole, setActiveRoleState] = useState<UserRole>("DONOR");

  // Backend & MongoDB Atlas Connectivity State
  const [apiSyncStatus, setApiSyncStatus] = useState<ApiSyncSnapshot>(() => getApiSyncSnapshot());
  const [backendHealth, setBackendHealth] = useState<{
    online: boolean;
    mongodbConnected: boolean;
    dbName?: string;
    mode?: string;
  }>({ online: false, mongodbConnected: false, mode: "checking" });

  useEffect(() => {
    const unsubscribe = subscribeApiSyncStatus((snapshot) => {
      setApiSyncStatus(snapshot);
      if (snapshot.backendOnline !== null) {
        setBackendHealth({
          online: snapshot.backendOnline,
          mongodbConnected: snapshot.mongodbConnected,
          dbName: snapshot.dbName || undefined,
          mode: snapshot.mode,
        });
      }
    });
    return unsubscribe;
  }, []);

  const retryBackendSync = useCallback(async () => {
    clearPersistenceWarning();
    const h = await checkBackendHealth();
    setBackendHealth(h);
    if (h.online) {
      const entries = await fetchHashLedger();
      if (entries && Array.isArray(entries) && entries.length > 0) {
        setHashLedgerEntries((prev) => {
          const existingIds = new Set(prev.map((e) => e.id));
          const newEntries = entries.filter((e: any) => !existingIds.has(e.id));
          if (newEntries.length === 0) return prev;
          return [...newEntries, ...prev];
        });
      }
    }
  }, []);

  const dismissPersistenceWarning = useCallback(() => {
    clearPersistenceWarning();
  }, []);

  useEffect(() => {
    checkBackendHealth().then((h) => {
      setBackendHealth(h);
    });
    const poll = setInterval(() => {
      checkBackendHealth().then((h) => setBackendHealth(h));
    }, 30000);
    return () => clearInterval(poll);
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        const savedSession = localStorage.getItem("bhl_session");
        if (savedSession) {
          const parsed: UserSession = JSON.parse(savedSession);
          if (parsed && parsed.userId && parsed.isAuthenticated) {
            setSession(parsed);
            setIsAuthenticated(true);
            setActiveRoleState(parsed.role || "DONOR");
            setIsUserVerified(true);
            setApiAuthSession({
              userId: parsed.userId,
              role: parsed.role || "DONOR",
            });
            return;
          }
        }
      } catch {}
      const saved = localStorage.getItem("bhl_user_role");
      if (saved === "DONOR" || saved === "NGO") {
        setActiveRoleState(saved as UserRole);
      }
    }
  }, []);

  const login = useCallback(
    async (params: {
      email: string;
      userId: string;
      role: UserRole;
      password?: string;
      mode?: "LOGIN" | "SIGNUP";
      fullName?: string;
      organizationName?: string;
    }): Promise<{ success: boolean; error?: string }> => {
      const trimmedUserId = params.userId.trim() || `USR-${params.role}-${Date.now().toString().slice(-4)}`;
      const trimmedEmail = params.email.trim();
      const computedFullName =
        params.fullName || (params.role === "DONOR" ? "Verified Contributor" : "Implementing Agency Officer");
      const computedOrgName =
        params.organizationName ||
        (params.role === "DONOR" ? "Individual Donors Consortium" : "Vidarbha Water Resilience Trust");

      // Validate credentials & locked role against FastAPI backend when online
      const apiRes = await syncLogin({
        userId: trimmedUserId,
        email: trimmedEmail,
        role: params.role,
        password: params.password,
        mode: params.mode,
        fullName: computedFullName,
        organizationName: computedOrgName,
      });

      const rawDetail = apiRes.data?.detail as unknown;
      const parsedDetail =
        typeof rawDetail === "string"
          ? rawDetail
          : Array.isArray(rawDetail)
          ? rawDetail
              .map((item: { msg?: string }) => item?.msg || "")
              .filter(Boolean)
              .join(", ")
          : null;

      if (apiRes.status && apiRes.status >= 400) {
        return {
          success: false,
          error: parsedDetail || apiRes.error || "Authentication rejected by server.",
        };
      }

      if (params.mode === "SIGNUP" && !apiRes.ok) {
        return {
          success: false,
          error:
            parsedDetail ||
            "Unable to reach verification engine to verify unique username and register your account. Please retry in a moment.",
        };
      }

      const resolvedRole: UserRole =
        apiRes.ok && apiRes.data?.user?.role ? (apiRes.data.user.role as UserRole) : params.role;

      const newSession: UserSession = {
        userId: apiRes.ok && apiRes.data?.user?.userId ? apiRes.data.user.userId : trimmedUserId,
        email: trimmedEmail,
        role: resolvedRole,
        fullName: computedFullName,
        organizationName: computedOrgName,
        isAuthenticated: true,
        isVerified: true,
        loggedInAt: new Date().toISOString(),
      };
      setSession(newSession);
      setIsAuthenticated(true);
      setActiveRoleState(resolvedRole);
      setIsUserVerified(true);
      setApiAuthSession({
        token: apiRes.ok ? apiRes.data?.token || null : null,
        userId: newSession.userId,
        role: resolvedRole,
      });

      if (typeof window !== "undefined") {
        try {
          localStorage.setItem("bhl_session", JSON.stringify(newSession));
          localStorage.setItem("bhl_user_role", resolvedRole);
          localStorage.setItem("bhl_user_verified", "true");
        } catch {}
      }

      return { success: true };
    },
    []
  );

  const logout = useCallback(() => {
    setSession(null);
    setIsAuthenticated(false);
    setIsUserVerified(false);
    clearApiAuthSession();
    if (typeof window !== "undefined") {
      try {
        localStorage.removeItem("bhl_session");
        localStorage.removeItem("bhl_user_role");
        localStorage.setItem("bhl_user_verified", "false");
      } catch {}
    }
  }, []);

  const setActiveRole = useCallback((role: UserRole) => {
    setActiveRoleState(role);
    if (typeof window !== "undefined") {
      localStorage.setItem("bhl_user_role", role);
    }
  }, []);

  const toggleRole = useCallback(() => {
    setActiveRoleState((prev) => {
      const next: UserRole = prev === "DONOR" ? "NGO" : "DONOR";
      if (typeof window !== "undefined") {
        localStorage.setItem("bhl_user_role", next);
      }
      return next;
    });
  }, []);

  // Core financial state directly initialized from seedData, clamped to TOTAL_BUDGET_TARGET_ETH
  const [totalDonated, setTotalDonated] = useState<number>(
    Math.min(seedData.financials.totalDepositedEth, TOTAL_BUDGET_TARGET_ETH)
  );
  const [releasedAmount, setReleasedAmount] = useState<number>(
    seedData.financials.totalReleasedEth
  );
  const [vaultBalance, setVaultBalance] = useState<number>(
    Math.max(
      0,
      Number(
        (
          Math.min(seedData.financials.totalDepositedEth, TOTAL_BUDGET_TARGET_ETH) -
          seedData.financials.totalReleasedEth
        ).toFixed(4)
      )
    )
  );
  const [escrowStatus, setEscrowStatus] = useState<"ACTIVE" | "FROZEN">(
    seedData.escrowState.status as "ACTIVE" | "FROZEN"
  );
  const [frozenReason, setFrozenReason] = useState<string | null>(
    seedData.escrowState.frozen_reason
  );
  const [recentTxs, setRecentTxs] =
    useState<LedgerTransaction[]>(INITIAL_TRANSACTIONS);
  const [latestDonorTx, setLatestDonorTx] = useState<LedgerTransaction | null>(null);
  const [tranches, setTranches] = useState<TrancheState[]>(() =>
    getCanonicalTranches()
  );
  const [trustScore, setTrustScore] = useState<number>(
    seedData.escrowState.status === "FROZEN" ? 32 : 98
  );
  const [statementFreshness, setStatementFreshness] = useState<BankStatementFreshness>(DEFAULT_STATEMENT_FRESHNESS);
  const [volunteerServices, setVolunteerServices] = useState<VolunteerServiceRecord[]>(DEFAULT_VOLUNTEER_SERVICES);
  const [volunteerImpact, setVolunteerImpact] = useState<VolunteerImpactSummary>(DEFAULT_VOLUNTEER_IMPACT);

  // Tranche proof upload, duplicate hash detection, and malpractice alert state
  const [trancheProofs, setTrancheProofs] = useState<TrancheProofRecord[]>(DEFAULT_TRANCHE_PROOFS);
  const [usedProofHashes, setUsedProofHashes] = useState<Record<string, UsedProofHashMeta>>(DEFAULT_USED_PROOF_HASHES);
  const [usedBillReferences, setUsedBillReferences] = useState<Record<string, UsedBillRefMeta>>(DEFAULT_USED_BILL_REFERENCES);
  const [malpracticeAlert, setMalpracticeAlert] = useState<MalpracticeAlert | null>(null);

  // Live Bank Hash Ledger entries
  const [hashLedgerEntries, setHashLedgerEntries] = useState<HashLedgerEntry[]>(DEFAULT_HASH_LEDGER_ENTRIES);

  // Blocked / Frozen tranche allocations, NGO appeals & token/escrow fund-flow audit transfers
  const [blockedTranches, setBlockedTranches] = useState<Record<string, BlockedTrancheAllocation>>({});
  const [trancheAppeals, setTrancheAppeals] = useState<Record<string, TrancheAppealRecord>>({});
  const [fundFlowTransfers, setFundFlowTransfers] = useState<FundFlowTransferRecord[]>([]);
  const [fundBlockedNotifications, setFundBlockedNotifications] = useState<FundBlockedNotification[]>([]);

  const recordFlowTransferLocal = useCallback((entry: Omit<FundFlowTransferRecord, "id" | "timestamp">) => {
    const full: FundFlowTransferRecord = {
      ...entry,
      id: `FLOW-${entry.tenderId}-${entry.trancheId}-${Date.now().toString().slice(-4)}`,
      timestamp: new Date().toISOString(),
    };
    setFundFlowTransfers((prev) => {
      const next = [full, ...prev].slice(0, 50);
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem("bhl_fund_flow_transfers", JSON.stringify(next));
        } catch {}
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        const savedBlocked = localStorage.getItem("bhl_blocked_tranches");
        if (savedBlocked) setBlockedTranches(JSON.parse(savedBlocked));
        const savedAppeals = localStorage.getItem("bhl_tranche_appeals");
        if (savedAppeals) setTrancheAppeals(JSON.parse(savedAppeals));
        const savedTransfers = localStorage.getItem("bhl_fund_flow_transfers");
        if (savedTransfers) setFundFlowTransfers(JSON.parse(savedTransfers));
        const savedFundBlockedNotifs = localStorage.getItem("bhl_fund_blocked_notifs");
        if (savedFundBlockedNotifs) setFundBlockedNotifications(JSON.parse(savedFundBlockedNotifs));
      } catch {}
    }

    fetchHashLedger().then((entries) => {
      if (entries && Array.isArray(entries) && entries.length > 0) {
        setHashLedgerEntries((prev) => {
          const existingIds = new Set(prev.map((e) => e.id));
          const newEntries = entries.filter((e: any) => !existingIds.has(e.id));
          if (newEntries.length === 0) return prev;
          return [...newEntries, ...prev];
        });
      }
    });

    fetchBlockedTranches().then((items) => {
      if (items && Array.isArray(items) && items.length > 0) {
        setBlockedTranches((prev) => {
          const next = { ...prev };
          items.forEach((b: any) => {
            if (b && b.tenderId !== undefined && b.trancheId !== undefined && (b.isFrozen === true || b.status === "BLOCKED" || b.status === "FROZEN")) {
              const key = b.key || `${b.tenderId}-${b.trancheId}`;
              const amt = Number(b.frozenAmount ?? b.blockedAmount ?? 0);
              const reason = String(b.freezeReason || b.blockReason || "Duplicate/fraud proof alert active");
              const when = String(b.frozenAt || b.blockedAt || new Date().toISOString());
              next[key] = {
                key,
                tenderId: Number(b.tenderId),
                trancheId: Number(b.trancheId),
                status: b.status === "BLOCKED" ? "BLOCKED" : "FROZEN",
                isFrozen: true,
                frozenAmount: amt,
                blockedAmount: amt,
                freezeReason: reason,
                blockReason: reason,
                flaggedHash: b.flaggedHash || b.attemptedHash,
                attemptedHash: b.attemptedHash || b.flaggedHash,
                invoiceNo: b.invoiceNo,
                frozenAt: when,
                blockedAt: when,
                appealStatus: b.appealStatus,
              };
            }
          });
          return next;
        });
      }
    });

    fetchTrancheAppeals().then((appeals) => {
      if (appeals && Array.isArray(appeals) && appeals.length > 0) {
        setTrancheAppeals((prev) => {
          const next = { ...prev };
          appeals.forEach((a: any) => {
            if (a && a.tenderId !== undefined && a.trancheId !== undefined) {
              const key = a.key || `${a.tenderId}-${a.trancheId}`;
              next[key] = {
                id: String(a.id || `APL-${key}`),
                key,
                tenderId: Number(a.tenderId),
                trancheId: Number(a.trancheId),
                status: a.status || "PENDING_DONOR_REVIEW",
                reason: String(a.reason || ""),
                hash: a.hash,
                invoiceNo: a.invoiceNo,
                frozenAmount: Number(a.frozenAmount || 0),
                submittedAt: String(a.submittedAt || new Date().toISOString()),
                resolvedAt: a.resolvedAt || undefined,
                resolutionNote: a.resolutionNote || undefined,
              };
            }
          });
          return next;
        });
      }
    });

    fetchNotifications().then((notifs) => {
      if (notifs && Array.isArray(notifs) && notifs.length > 0) {
        const relevantTypes = new Set(["FUND_BLOCKED", "TRANCHE_APPEAL", "APPEAL_RESOLVED"]);
        const hydratedNotifs: FundBlockedNotification[] = notifs
          .filter((n: any) => n && (relevantTypes.has(n.type) || relevantTypes.has(n.status)))
          .map((n: any) => ({
            id: String(n.id || `FUND-BLK-${n.tenderId}-${n.trancheId}`),
            type: (n.type === "TRANCHE_APPEAL" || n.type === "APPEAL_RESOLVED" ? n.type : "FUND_BLOCKED") as FundBlockedNotification["type"],
            tenderId: Number(n.tenderId || 1),
            trancheId: Number(n.trancheId || 1),
            amount: Number(n.amount ?? n.claimedAmountInr ?? 0),
            hash: String(n.hash || n.proofHash || ""),
            reason: String(n.description || n.title || "Duplicate proof/invoice detected"),
            timestamp: String(n.timestamp || new Date().toUTCString()),
            read: Boolean(n.read ?? n.isRead ?? false),
            appealStatus:
              n.status === "PENDING_DONOR_REVIEW" || n.status === "APPROVED_UNFROZEN" || n.status === "REJECTED_KEEP_FROZEN"
                ? n.status
                : undefined,
          }));
        if (hydratedNotifs.length > 0) {
          setFundBlockedNotifications((prev) => {
            const seen = new Set(prev.map((p) => p.id));
            const merged = [...prev];
            hydratedNotifs.forEach((item) => {
              if (!seen.has(item.id)) merged.push(item);
            });
            return merged;
          });
        }
      }
    });

    fetchFundFlow().then((flow) => {
      if (flow && Array.isArray(flow.transfers) && flow.transfers.length > 0) {
        setFundFlowTransfers((prev) => {
          const seen = new Set(prev.map((t) => t.id));
          const merged = [...prev];
          flow.transfers!.forEach((t: any) => {
            if (t && t.id && !seen.has(t.id)) {
              merged.push({
                id: String(t.id),
                tenderId: Number(t.tenderId || 1),
                trancheId: Number(t.trancheId || 1),
                amount: Number(t.amount || 0),
                flowBucket: (t.flowBucket || "BLOCKED") as FundFlowBucket,
                fromParty: String(t.fromParty || "Donor Escrow Vault"),
                toParty: String(t.toParty || "Blocked Hold Pool"),
                hash: t.hash ? String(t.hash) : undefined,
                note: t.note ? String(t.note) : undefined,
                timestamp: String(t.timestamp || new Date().toISOString()),
              });
            }
          });
          return merged.slice(0, 50);
        });
      }
    });
  }, []);

  const recordHashLedgerEntry = useCallback(
    (
      entry: Omit<HashLedgerEntry, "id" | "timestamp"> & {
        id?: string;
        timestamp?: string;
      }
    ): HashLedgerEntry => {
      const nowStr = new Date().toISOString().replace("T", " ").slice(0, 19) + " UTC";
      const dateStr = entry.date || (entry.timestamp ? entry.timestamp.split(" ")[0] : new Date().toISOString().split("T")[0]);
      const purposeStr = entry.purpose || (entry.tenderLabel ? (entry.tenderLabel.includes(":") ? entry.tenderLabel.split(":")[1]?.trim() : entry.tenderLabel) : entry.title || "Rural Water Infrastructure");
      const ngoNameStr = entry.ngoName || "Vidarbha Water Resilience Trust";
      const fullEntry: HashLedgerEntry = {
        ...entry,
        id: entry.id || `HL-TX-${Date.now().toString().slice(-4)}`,
        timestamp: entry.timestamp || nowStr,
        date: dateStr,
        purpose: purposeStr,
        ngoName: ngoNameStr,
      };
      setHashLedgerEntries((prev) => [fullEntry, ...prev]);
      syncHashLedgerEntry(fullEntry);
      return fullEntry;
    },
    []
  );

  // Tranche-specific donor contributions tracking (keyed by `${tenderId}-${trancheId}`)
  const [userTrancheContributions, setUserTrancheContributions] = useState<Record<string, number>>(DEFAULT_USER_TRANCHE_CONTRIBUTIONS);

  // Tranche donor notifications
  const [trancheNotifications, setTrancheNotifications] = useState<TrancheDonorNotification[]>(DEFAULT_TRANCHE_NOTIFICATIONS);

  const getUserTrancheContribution = useCallback((tenderId: number, trancheId: number): number => {
    return userTrancheContributions[`${tenderId}-${trancheId}`] || 0;
  }, [userTrancheContributions]);

  const hasContributedToTranche = useCallback((tenderId: number, trancheId: number): boolean => {
    return (userTrancheContributions[`${tenderId}-${trancheId}`] || 0) > 0;
  }, [userTrancheContributions]);

  const recordTrancheContribution = useCallback((tenderId: number, trancheId: number, amountInr: number) => {
    setUserTrancheContributions((prev) => {
      const key = `${tenderId}-${trancheId}`;
      const next = {
        ...prev,
        [key]: (prev[key] || 0) + amountInr,
      };
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem("bhl_user_tranche_contributions", JSON.stringify(next));
        } catch {}
      }
      return next;
    });
  }, []);

  // Dynamic user / donor account profile state (defaults to unlinked / guest)
  const [userProfile, setUserProfile] = useState<UserProfile>({
    name: "",
    upiId: "",
    bankName: "",
    accountNumber: "",
    ifscCode: "",
    isLinked: false,
    isSaved: false,
  });

  // Verified user status and read notifications state
  const [isUserVerified, setIsUserVerified] = useState<boolean>(true);
  const [readNotificationIds, setReadNotificationIds] = useState<string[]>([]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        const savedVerified = localStorage.getItem("bhl_user_verified");
        if (savedVerified !== null) {
          setIsUserVerified(savedVerified === "true");
        }
        const savedRead = localStorage.getItem("bhl_read_notifications");
        if (savedRead) {
          setReadNotificationIds(JSON.parse(savedRead));
        }
      } catch {}
    }
  }, []);

  const [isBankModalOpen, setIsBankModalOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);

  // ── WATCHLIST (VIEWED PROJECTS) - TRUE EMPTY BY DEFAULT ──────
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("bhl_watchlist");
        if (saved) return JSON.parse(saved);
      } catch {}
    }
    return [];
  });

  // Sync user activity (watchlist & funded) from MongoDB / verifier-api on active session
  useEffect(() => {
    if (session?.userId) {
      fetchUserActivity(session.userId).then((act) => {
        if (act) {
          if (act.watchlist && Array.isArray(act.watchlist) && act.watchlist.length > 0) {
            setWatchlist(act.watchlist);
          }
          if (act.funded && Array.isArray(act.funded) && act.funded.length > 0) {
            setFundedProjects(act.funded);
          }
        }
      });
    }
  }, [session?.userId]);

  const viewedProjectIds = useMemo(() => {
    return watchlist.map((w) => w.tenderId);
  }, [watchlist]);

  const addToWatchlist = useCallback(
    (item: {
      tenderId: number;
      title: string;
      category?: string;
      targetInr: number;
      remainingInr: number;
      percentage?: number;
    }) => {
      setWatchlist((prev) => {
        if (prev.some((w) => w.tenderId === item.tenderId)) {
          const updated = prev.map((w) =>
            w.tenderId === item.tenderId
              ? {
                  ...w,
                  remainingInr: item.remainingInr,
                  percentage: item.percentage ?? w.percentage,
                  viewedAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
                }
              : w
          );
          if (typeof window !== "undefined") {
            try {
              localStorage.setItem("bhl_watchlist", JSON.stringify(updated));
            } catch {}
          }
          if (session?.userId) {
            syncUserActivity(session.userId, { watchlist: updated });
          }
          return updated;
        }

        const newItem: WatchlistItem = {
          tenderId: item.tenderId,
          title: item.title,
          category: item.category || "Rural Water Infrastructure",
          targetInr: item.targetInr,
          remainingInr: item.remainingInr,
          percentage:
            item.percentage ??
            Math.max(
              0,
              Math.min(
                100,
                Math.round(((item.targetInr - item.remainingInr) / (item.targetInr || 1)) * 100)
              )
            ),
          viewedAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        };
        const updated = [newItem, ...prev];
        if (typeof window !== "undefined") {
          try {
            localStorage.setItem("bhl_watchlist", JSON.stringify(updated));
          } catch {}
        }
        if (session?.userId) {
          syncUserActivity(session.userId, { watchlist: updated });
        }
        return updated;
      });
    },
    [session?.userId]
  );

  const removeFromWatchlist = useCallback((tenderId: number) => {
    setWatchlist((prev) => {
      const updated = prev.filter((w) => w.tenderId !== tenderId);
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem("bhl_watchlist", JSON.stringify(updated));
        } catch {}
      }
      if (session?.userId) {
        syncUserActivity(session.userId, { watchlist: updated });
      }
      return updated;
    });
  }, [session?.userId]);

  const clearWatchlist = useCallback(() => {
    setWatchlist([]);
    if (typeof window !== "undefined") {
      try {
        localStorage.removeItem("bhl_watchlist");
      } catch {}
    }
    if (session?.userId) {
      syncUserActivity(session.userId, { watchlist: [] });
    }
  }, [session?.userId]);

  // ── FUNDED PROJECTS (DASHBOARD) - TRUE EMPTY BY DEFAULT ──────
  const [fundedProjects, setFundedProjects] = useState<FundedProjectRecord[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("bhl_funded_projects");
        if (saved) return JSON.parse(saved);
      } catch {}
    }
    return [];
  });

  const recordFundedProject = useCallback(
    (
      record: Omit<FundedProjectRecord, "id" | "fundedAt"> & {
        id?: string;
        fundedAt?: string;
      }
    ) => {
      const fullRecord: FundedProjectRecord = {
        id: record.id || `FUND-${Date.now().toString().slice(-6)}`,
        tenderId: record.tenderId,
        tenderTitle: record.tenderTitle,
        trancheId: record.trancheId,
        trancheName: record.trancheName || `Tranche #${record.trancheId || 1}`,
        amountInr: record.amountInr,
        amountEth: record.amountEth,
        rail: record.rail,
        txHash: record.txHash,
        utrNumber: record.utrNumber,
        fundedAt: record.fundedAt || new Date().toLocaleString(),
        donorName: record.donorName,
        status: record.status || "LOCKED_IN_ESCROW",
      };

      setFundedProjects((prev) => {
        const updated = [fullRecord, ...prev];
        if (typeof window !== "undefined") {
          try {
            localStorage.setItem("bhl_funded_projects", JSON.stringify(updated));
          } catch {}
        }
        if (session?.userId) {
          syncUserActivity(session.userId, { funded: updated });
        }
        return updated;
      });

      // Ensure this tender is also in watchlist
      addToWatchlist({
        tenderId: record.tenderId,
        title: record.tenderTitle,
        targetInr: record.amountInr * 2,
        remainingInr: 0,
        percentage: 100,
      });

      return fullRecord;
    },
    [session?.userId, addToWatchlist]
  );

  // ── COLLECTION CAMPAIGNS (CREATED ON /campaigns/new) ────────
  const [collectionCampaigns, setCollectionCampaigns] = useState<CollectionCampaignRecord[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("bhl_collection_campaigns");
        if (saved) return JSON.parse(saved);
      } catch {}
    }
    return [];
  });

  const createCollectionCampaign = useCallback(
    (params: {
      title: string;
      earmarkCategory: string;
      targetBudgetEth: number;
      ngoTaxId: string;
    }): CollectionCampaignRecord => {
      const safeEth = Math.max(0.1, Number(params.targetBudgetEth) || 50);
      const targetBudgetInr = Math.round(safeEth * (seedData.financials.exchangeRates.ethInr || 269280));
      const suffix = Array.from({ length: 56 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
      const txHash = `0xcamp${suffix}`;
      const newCampaign: CollectionCampaignRecord = {
        id: `camp-${Date.now().toString(36)}`,
        title: params.title.trim(),
        earmarkCategory: params.earmarkCategory,
        targetBudgetEth: safeEth,
        targetBudgetInr,
        ngoTaxId: params.ngoTaxId.trim(),
        txHash,
        createdAt: new Date().toLocaleString(),
      };

      setCollectionCampaigns((prev) => {
        const updated = [newCampaign, ...prev];
        if (typeof window !== "undefined") {
          try {
            localStorage.setItem("bhl_collection_campaigns", JSON.stringify(updated));
          } catch {}
        }
        return updated;
      });

      recordHashLedgerEntry({
        type: "TRANCHE_RELEASE",
        title: `Collection Campaign Anchored • ${newCampaign.title}`,
        tenderLabel: `Campaign: ${newCampaign.title}`,
        trancheLabel: `Earmark: ${newCampaign.earmarkCategory}`,
        counterparty: `${newCampaign.ngoTaxId} (${session?.userId || "NGO Officer"})`,
        amountInr: targetBudgetInr,
        hash: txHash,
        status: "SETTLED",
        note: `Purpose-bound collection campaign anchored for ${newCampaign.earmarkCategory} (Target: ${safeEth} ETH / ₹${targetBudgetInr.toLocaleString("en-IN")}).`,
        purpose: newCampaign.earmarkCategory,
        ngoName: newCampaign.ngoTaxId,
      });

      return newCampaign;
    },
    [recordHashLedgerEntry, session?.userId]
  );

  const clearFundedProjects = useCallback(() => {
    setFundedProjects([]);
    if (typeof window !== "undefined") {
      try {
        localStorage.removeItem("bhl_funded_projects");
      } catch {}
    }
    if (session?.userId) {
      syncUserActivity(session.userId, { funded: [] });
    }
  }, [session?.userId]);

  const toggleUserVerification = useCallback(() => {
    setIsUserVerified((prev) => {
      const next = !prev;
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem("bhl_user_verified", String(next));
        } catch {}
      }
      return next;
    });
  }, []);

  const setUserVerifiedState = useCallback((verified: boolean) => {
    setIsUserVerified(verified);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("bhl_user_verified", String(verified));
      } catch {}
    }
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setReadNotificationIds((prev) => {
      const allIds = [
        ...trancheNotifications.map((n) => n.id),
        ...fundBlockedNotifications.map((n) => n.id),
        "notif-malpractice-001",
        "notif-release-t1-001",
        "notif-tender4-t2-alert",
      ];
      const updated = Array.from(new Set([...prev, ...allIds]));
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem("bhl_read_notifications", JSON.stringify(updated));
        } catch {}
      }
      return updated;
    });
    setFundBlockedNotifications((prev) => {
      const updated = prev.map((n) => {
        if (!n.read) syncReadNotification(n.id);
        return { ...n, read: true };
      });
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem("bhl_fund_blocked_notifs", JSON.stringify(updated));
        } catch {}
      }
      return updated;
    });
  }, [trancheNotifications, fundBlockedNotifications]);

  const markNotificationRead = useCallback((id: string) => {
    setReadNotificationIds((prev) => {
      if (prev.includes(id)) return prev;
      const updated = [...prev, id];
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem("bhl_read_notifications", JSON.stringify(updated));
        } catch {}
      }
      return updated;
    });
    setFundBlockedNotifications((prev) => {
      let changed = false;
      const updated = prev.map((n) => {
        if (n.id === id && !n.read) {
          changed = true;
          syncReadNotification(id);
          return { ...n, read: true };
        }
        return n;
      });
      if (changed && typeof window !== "undefined") {
        try {
          localStorage.setItem("bhl_fund_blocked_notifs", JSON.stringify(updated));
        } catch {}
      }
      return changed ? updated : prev;
    });
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        const savedProfile = localStorage.getItem("bhl_user_profile");
        if (savedProfile) {
          const parsed = JSON.parse(savedProfile);
          if (parsed && typeof parsed.name === "string" && (parsed.isLinked || parsed.isSaved)) {
            setUserProfile(parsed);
          }
        }
      } catch {}
    }
  }, []);

  const saveUserProfile = useCallback((profile: Partial<UserProfile>) => {
    setUserProfile((prev) => {
      const updated: UserProfile = {
        name: profile.name !== undefined ? profile.name : prev.name,
        upiId: profile.upiId !== undefined ? profile.upiId : prev.upiId,
        bankName: profile.bankName !== undefined ? profile.bankName : (prev.bankName || "HDFC Bank Institutional Escrow"),
        accountNumber: profile.accountNumber !== undefined ? profile.accountNumber : (prev.accountNumber || "4092"),
        ifscCode: profile.ifscCode !== undefined ? profile.ifscCode : (prev.ifscCode || "HDFC0001234"),
        isLinked: false, // Explicitly saved locally, unlinked
        isSaved: true,
      };
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem("bhl_user_profile", JSON.stringify(updated));
        } catch {}
      }
      if (session?.userId) {
        syncBankProfile(session.userId, {
          name: updated.name,
          upiId: updated.upiId,
          bankName: updated.bankName,
          accountNumber: updated.accountNumber,
          ifscCode: updated.ifscCode,
          isLinked: false,
        });
      }
      return updated;
    });
  }, [session?.userId]);

  const linkUserProfile = useCallback((profile: Partial<UserProfile>) => {
    setUserProfile((prev) => {
      const updated: UserProfile = {
        name: profile.name !== undefined ? profile.name : prev.name,
        upiId: profile.upiId !== undefined ? profile.upiId : prev.upiId,
        bankName: profile.bankName !== undefined ? profile.bankName : (prev.bankName || "HDFC Bank Institutional Escrow"),
        accountNumber: profile.accountNumber !== undefined ? profile.accountNumber : (prev.accountNumber || "4092"),
        ifscCode: profile.ifscCode !== undefined ? profile.ifscCode : (prev.ifscCode || "HDFC0001234"),
        isLinked: true,
        isSaved: true,
      };
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem("bhl_user_profile", JSON.stringify(updated));
        } catch {}
      }
      if (session?.userId) {
        syncBankProfile(session.userId, {
          name: updated.name,
          upiId: updated.upiId,
          bankName: updated.bankName,
          accountNumber: updated.accountNumber,
          ifscCode: updated.ifscCode,
          isLinked: true,
        });
      }
      return updated;
    });
  }, [session?.userId]);

  const unlinkUserProfile = useCallback(() => {
    setUserProfile({
      name: "",
      upiId: "",
      bankName: "",
      accountNumber: "",
      ifscCode: "",
      isLinked: false,
      isSaved: false,
    });
    if (typeof window !== "undefined") {
      try {
        localStorage.removeItem("bhl_user_profile");
      } catch {}
    }
  }, []);

  // Recompute volunteer impact whenever volunteer services change
  useEffect(() => {
    const totalHours = volunteerServices.reduce((sum, v) => sum + v.hours, 0);
    const completedHours = volunteerServices.filter((v) => v.status === "COMPLETED").reduce((sum, v) => sum + v.hours, 0);
    const plannedHours = volunteerServices.filter((v) => v.status === "PLANNED").reduce((sum, v) => sum + v.hours, 0);
    const totalSessions = volunteerServices.reduce((sum, v) => sum + v.sessions, 0);
    const totalVolunteers = new Set(volunteerServices.map((v) => v.volunteerName)).size;
    const valInr = volunteerServices.reduce((sum, v) => sum + v.estimatedValue, 0);
    const valUsd = Number((valInr / 84.15).toFixed(2));

    const hoursByCategory: Record<VolunteerCategory, number> = {
      Medical: 0,
      Legal: 0,
      Teaching: 0,
      Engineering: 0,
      Other: 0,
    };
    const sessionsByCategory: Record<VolunteerCategory, number> = {
      Medical: 0,
      Legal: 0,
      Teaching: 0,
      Engineering: 0,
      Other: 0,
    };

    volunteerServices.forEach((v) => {
      const cat: VolunteerCategory = v.category in hoursByCategory ? v.category : "Other";
      hoursByCategory[cat] = (hoursByCategory[cat] || 0) + v.hours;
      sessionsByCategory[cat] = (sessionsByCategory[cat] || 0) + v.sessions;
    });

    setVolunteerImpact({
      totalHours,
      completedHours,
      plannedHours,
      totalSessions,
      totalVolunteers,
      uniqueVolunteers: totalVolunteers,
      estimatedEconomicValueInr: valInr,
      estimatedEconomicValueUsd: valUsd,
      estimatedValueInr: valInr,
      estimatedValueUsd: Math.round(valUsd),
      hoursByCategory,
      sessionsByCategory,
      byCategory: {
        Medical: {
          hours: hoursByCategory.Medical || 0,
          sessions: sessionsByCategory.Medical || 0,
          estimatedValueInr: (hoursByCategory.Medical || 0) * 5000,
          estimatedValueUsd: Math.round(((hoursByCategory.Medical || 0) * 5000) / 84.15),
        },
        Engineering: {
          hours: hoursByCategory.Engineering || 0,
          sessions: sessionsByCategory.Engineering || 0,
          estimatedValueInr: (hoursByCategory.Engineering || 0) * 5000,
          estimatedValueUsd: Math.round(((hoursByCategory.Engineering || 0) * 5000) / 84.15),
        },
        Teaching: {
          hours: hoursByCategory.Teaching || 0,
          sessions: sessionsByCategory.Teaching || 0,
          estimatedValueInr: (hoursByCategory.Teaching || 0) * 3000,
          estimatedValueUsd: Math.round(((hoursByCategory.Teaching || 0) * 3000) / 84.15),
        },
        Legal: {
          hours: hoursByCategory.Legal || 0,
          sessions: sessionsByCategory.Legal || 0,
          estimatedValueInr: (hoursByCategory.Legal || 0) * 5000,
          estimatedValueUsd: Math.round(((hoursByCategory.Legal || 0) * 5000) / 84.15),
        },
        Other: {
          hours: hoursByCategory.Other || 0,
          sessions: sessionsByCategory.Other || 0,
          estimatedValueInr: (hoursByCategory.Other || 0) * 2500,
          estimatedValueUsd: Math.round(((hoursByCategory.Other || 0) * 2500) / 84.15),
        },
      },
      auditRule: "Anti-Inflation Guarantee: Pro-bono voluntary services are verified and tracked strictly by professional hours; estimated economic values are never inflated into cash or escrow totals.",
    });
  }, [volunteerServices]);

  const logVolunteerService = useCallback(async (record: {
    volunteerName: string;
    category: VolunteerCategory;
    skillTitle: string;
    hours: number;
    sessions?: number;
    status?: VolunteerServiceStatus;
    volunteerRef?: string;
    hourlyRateEstimate?: number;
    estimatedHourlyRateInr?: number;
    estimatedValue?: number;
    estimatedTotalValueInr?: number;
    estimatedTotalValueUsd?: number;
    purposeId?: string;
    purposeName?: string;
    notes?: string;
  }): Promise<VolunteerServiceRecord> => {
    try {
      const res = await verifierFetch<{ record?: VolunteerServiceRecord; summary?: VolunteerImpactSummary }>(
        "/api/donate/log-volunteer-service",
        {
          method: "POST",
          body: JSON.stringify(record),
        },
        { isWrite: true }
      );
      if (res.ok && res.data?.record) {
        const data = res.data;
        setVolunteerServices((prev) => [data.record!, ...prev]);
        if (data.summary) {
          setVolunteerImpact(data.summary);
        }
        return data.record!;
      }
    } catch {
      // Local fallback
    }

    const volId = `VOL-${Date.now().toString().slice(-3)}`;
    const randomHex = Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
    const hourlyRate = record.hourlyRateEstimate || record.estimatedHourlyRateInr || (record.category === "Teaching" ? 3000 : 5000);
    const estVal = record.estimatedValue || record.estimatedTotalValueInr || (record.hours * hourlyRate);

    const newRec: VolunteerServiceRecord = {
      id: volId,
      volunteerName: record.volunteerName,
      volunteerRef: record.volunteerRef || `REG-${Math.floor(10000 + Math.random() * 90000)}`,
      category: record.category,
      skillTitle: record.skillTitle,
      hours: record.hours,
      sessions: record.sessions || 1,
      status: record.status || "COMPLETED",
      hourlyRateEstimate: hourlyRate,
      estimatedHourlyRateInr: hourlyRate,
      estimatedValue: estVal,
      estimatedTotalValueInr: estVal,
      estimatedTotalValueUsd: record.estimatedTotalValueUsd || Math.round(estVal / 84.15),
      estimatedValueCurrency: "INR",
      purposeId: record.purposeId || "water-wardha",
      purposeName: seedData.campaign.name,
      date: new Date().toISOString().slice(0, 10),
      verificationHash: `0x${randomHex}`,
      verifiedBy: "Panchayat Secretary & Project Coordinator",
      notes: record.notes,
    };

    setVolunteerServices((prev) => [newRec, ...prev]);
    return newRec;
  }, []);

  // Fetch initial volunteer services from backend if online
  useEffect(() => {
    async function fetchVolunteers() {
      try {
        const res = await verifierFetch<{ records?: VolunteerServiceRecord[]; summary?: VolunteerImpactSummary }>(
          "/api/donate/volunteer-services"
        );
        if (res.ok && res.data) {
          const data = res.data;
          if (data.records && data.records.length > 0) {
            setVolunteerServices(data.records);
          }
          if (data.summary) {
            setVolunteerImpact(data.summary);
          }
        }
      } catch {
        // use default state
      }
    }
    fetchVolunteers();
  }, []);

  const [isLoadedFromStorage, setIsLoadedFromStorage] = useState(false);

  // Load persisted state from localStorage on client mount (strictly clamped to 100% budget cap)
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed.totalDonated === "number") {
          const clamped = Math.min(parsed.totalDonated, TOTAL_BUDGET_TARGET_ETH);
          const rawRel = typeof parsed.releasedAmount === "number" ? parsed.releasedAmount : INITIAL_DISBURSED_ETH;
          const clampedRel = Math.min(clamped, Math.max(0, rawRel));
          setTotalDonated(clamped);
          setReleasedAmount(clampedRel);
          setVaultBalance(Math.max(0, Number((clamped - clampedRel).toFixed(4))));
        }
        if (parsed.escrowStatus === "ACTIVE" || parsed.escrowStatus === "FROZEN") {
          setEscrowStatus(parsed.escrowStatus);
        }
        if (parsed.frozenReason !== undefined) setFrozenReason(parsed.frozenReason);
        if (Array.isArray(parsed.recentTxs) && parsed.recentTxs.length > 0) {
          setRecentTxs(parsed.recentTxs);
        }
        if (Array.isArray(parsed.tranches) && parsed.tranches.length > 0) {
          const canonical = getCanonicalTranches();
          const normalized = canonical.map((c) => {
            const m = parsed.tranches.find((t: any) => t.trancheId === c.trancheId);
            if (m) {
              return {
                ...c,
                status: m.status || c.status,
                badge: m.badge || c.badge,
                recipientVendor: m.recipientVendor || c.recipientVendor,
                verifiedNullifier: m.verifiedNullifier ?? c.verifiedNullifier,
                releaseTxHash: m.releaseTxHash ?? c.releaseTxHash,
                releasedAt: m.releasedAt ?? c.releasedAt,
              };
            }
            return c;
          });
          setTranches(normalized);
        } else {
          setTranches(getCanonicalTranches());
        }
        if (Array.isArray(parsed.hashLedgerEntries) && parsed.hashLedgerEntries.length > 0) {
          setHashLedgerEntries(parsed.hashLedgerEntries);
        }
        if (typeof parsed.trustScore === "number") {
          setTrustScore(parsed.trustScore);
        } else if (parsed.escrowStatus === "FROZEN") {
          setTrustScore(32);
        }
      }

      const savedLatest = localStorage.getItem("LATEST_DONOR_TX");
      if (savedLatest) {
        setLatestDonorTx(JSON.parse(savedLatest));
      }
    } catch {
      // Ignore parse errors, fallback to seed
    } finally {
      setIsLoadedFromStorage(true);
    }

    // Cross-tab synchronization
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === "LATEST_DONOR_TX" && e.newValue) {
        try {
          setLatestDonorTx(JSON.parse(e.newValue));
        } catch {}
      }
      if (e.key === STORAGE_KEY && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (typeof parsed.totalDonated === "number") {
            const clamped = Math.min(parsed.totalDonated, TOTAL_BUDGET_TARGET_ETH);
            const rawRel = typeof parsed.releasedAmount === "number" ? parsed.releasedAmount : INITIAL_DISBURSED_ETH;
            const clampedRel = Math.min(clamped, Math.max(0, rawRel));
            setTotalDonated(clamped);
            setReleasedAmount(clampedRel);
            setVaultBalance(Math.max(0, Number((clamped - clampedRel).toFixed(4))));
          }
          if (parsed.escrowStatus) setEscrowStatus(parsed.escrowStatus);
          if (parsed.frozenReason !== undefined) setFrozenReason(parsed.frozenReason);
          if (Array.isArray(parsed.recentTxs)) setRecentTxs(parsed.recentTxs);
          if (Array.isArray(parsed.hashLedgerEntries)) setHashLedgerEntries(parsed.hashLedgerEntries);
          if (Array.isArray(parsed.tranches) && parsed.tranches.length > 0) {
            const canonical = getCanonicalTranches();
            const normalized = canonical.map((c) => {
              const m = parsed.tranches.find((t: any) => t.trancheId === c.trancheId);
              if (m) {
                return {
                  ...c,
                  status: m.status || c.status,
                  badge: m.badge || c.badge,
                  recipientVendor: m.recipientVendor || c.recipientVendor,
                  verifiedNullifier: m.verifiedNullifier ?? c.verifiedNullifier,
                  releaseTxHash: m.releaseTxHash ?? c.releaseTxHash,
                  releasedAt: m.releasedAt ?? c.releasedAt,
                };
              }
              return c;
            });
            setTranches(normalized);
          } else {
            setTranches(getCanonicalTranches());
          }
          if (typeof parsed.trustScore === "number") setTrustScore(parsed.trustScore);
          else if (parsed.escrowStatus === "FROZEN") setTrustScore(32);
        } catch {
          // Ignore
        }
      }
    };

    window.addEventListener("storage", handleStorageChange);
    return () => window.removeEventListener("storage", handleStorageChange);
  }, []);

  // Save state to localStorage whenever it changes (only after mounting and initial loading)
  useEffect(() => {
    if (!isLoadedFromStorage) return;
    try {
      const clamped = Math.min(totalDonated, TOTAL_BUDGET_TARGET_ETH);
      const stateToSave = {
        totalDonated: clamped,
        vaultBalance: Math.max(0, Number((clamped - releasedAmount).toFixed(4))),
        releasedAmount,
        escrowStatus,
        frozenReason,
        recentTxs,
        tranches,
        trustScore,
        hashLedgerEntries,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stateToSave));
    } catch {
      // Storage unavailable or full
    }
  }, [isLoadedFromStorage, totalDonated, vaultBalance, releasedAmount, escrowStatus, frozenReason, recentTxs, tranches, trustScore, hashLedgerEntries]);

  // 1. Add Donation Action (Wiring Donate ➔ Escrow ➔ DAG ➔ Feed)
  const addDonation = useCallback(
    (params: {
      donorIdentifier?: string;
      donorName?: string;
      amount: number;
      rail: "CRYPTO" | "UPI" | "CARD" | "NET_BANKING" | "WIRE" | "BANK_TRANSFER" | "IN_KIND_LOGISTICS" | "VOLUNTEER_SERVICE";
      token: string;
      purposeName?: string;
      utrNumber?: string | null;
      donorEmail?: string;
      donorTaxId?: string;
      contributionType?: "MONEY" | "GOODS" | "FOOD" | "MEDICAL" | "VOLUNTEER_SERVICE" | "OTHER";
      itemName?: string;
      quantity?: number;
      unit?: string;
      estimatedValue?: number;
      inventory?: {
        pledged: number;
        received: number;
        distributed: number;
        damaged: number;
        remaining: number;
      };
      volunteerCategory?: VolunteerCategory;
      volunteerName?: string;
      volunteerRef?: string;
      skillTitle?: string;
      hours?: number;
      sessions?: number;
      volunteerStatus?: VolunteerServiceStatus;
    }): LedgerTransaction => {
      const ethRate = seedData.financials.exchangeRates.ethUsd; // $3,200
      const inrRate = seedData.financials.exchangeRates.usdInr; // ₹84.15

      const isVolunteer = params.contributionType === "VOLUNTEER_SERVICE";
      const isNonCash = (!isVolunteer) && params.contributionType && ["GOODS", "FOOD", "MEDICAL", "OTHER"].includes(params.contributionType);

      let amountEth = 0;
      let amountUsd = 0;
      let amountInr = 0;
      let displayAmount = "";

      if (isVolunteer) {
        // ZERO CASH INFLATION: Pro-bono hours do not add to liquid cash escrow
        amountEth = 0;
        amountUsd = 0;
        amountInr = 0;
        const vHours = params.hours || params.amount || 8;
        const vCat = params.volunteerCategory || "Engineering";
        displayAmount = `${vHours} hrs (${vCat})`;

        const hourlyRate = (vCat === "Teaching" ? 3000 : 5000);
        const estValInr = params.estimatedValue || (vHours * hourlyRate);

        const newVolRecord: VolunteerServiceRecord = {
          id: `VOL-${Date.now().toString().slice(-3)}`,
          volunteerName: params.volunteerName || params.donorName || "Er. Specialized Consultant",
          volunteerRef: params.volunteerRef || `REG-${Math.floor(10000 + Math.random() * 90000)}`,
          category: vCat,
          skillTitle: params.skillTitle || params.itemName || `${vCat} Pro-Bono Services`,
          hours: vHours,
          sessions: params.sessions || 1,
          status: params.volunteerStatus || "COMPLETED",
          hourlyRateEstimate: hourlyRate,
          estimatedValue: estValInr,
          estimatedValueCurrency: "INR",
          purposeId: "water-wardha",
          purposeName: params.purposeName || seedData.campaign.name,
          date: new Date().toISOString().slice(0, 10),
          verificationHash: `0x${Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join("")}`,
          verifiedBy: "Panchayat Secretary & Project Coordinator",
          notes: `Voluntary pro-bono contribution of ${vHours} hrs in ${vCat}.`,
        };
        setVolunteerServices((prev) => [newVolRecord, ...prev]);
      } else if (isNonCash) {
        const qty = params.quantity || params.amount || 1;
        const unitLabel = params.unit || "units";
        displayAmount = `${qty} ${unitLabel}`;
        amountUsd = params.estimatedValue || (qty * 75);
        amountInr = amountUsd * inrRate;
        amountEth = amountUsd / ethRate;
      } else if (params.rail === "CRYPTO") {
        if (params.token === "ETH") {
          amountEth = params.amount;
          amountUsd = params.amount * ethRate;
          amountInr = amountUsd * inrRate;
          displayAmount = `${params.amount.toFixed(2)} ETH`;
        } else {
          // USDC
          amountUsd = params.amount;
          amountEth = params.amount / ethRate;
          amountInr = amountUsd * inrRate;
          displayAmount = `${params.amount.toLocaleString()} USDC`;
        }
      } else {
        // Fiat rails (INR, USD, EUR, GBP)
        const tok = (params.token || "INR").toUpperCase();
        if (tok === "USD") {
          amountUsd = params.amount;
          amountInr = amountUsd * inrRate;
          amountEth = amountUsd / ethRate;
          displayAmount = `$${params.amount.toLocaleString("en-US", { minimumFractionDigits: 2 })} USD`;
        } else if (tok === "EUR") {
          amountUsd = params.amount * 1.08;
          amountInr = amountUsd * inrRate;
          amountEth = amountUsd / ethRate;
          displayAmount = `€${params.amount.toLocaleString("en-EU", { minimumFractionDigits: 2 })} EUR`;
        } else if (tok === "GBP") {
          amountUsd = params.amount * 1.28;
          amountInr = amountUsd * inrRate;
          amountEth = amountUsd / ethRate;
          displayAmount = `£${params.amount.toLocaleString("en-GB", { minimumFractionDigits: 2 })} GBP`;
        } else {
          // Default INR
          amountInr = params.amount;
          amountUsd = params.amount / inrRate;
          amountEth = amountUsd / ethRate;
          displayAmount = `₹${params.amount.toLocaleString("en-IN")} INR`;
        }
      }

      // Generate realistic deterministic hash
      const randomHex = Array.from({ length: 64 }, () =>
        Math.floor(Math.random() * 16).toString(16)
      ).join("");
      const newTxHash = `0x${randomHex}`;
      const newId = `DON-${Date.now().toString().slice(-4)}`;
      const donorLabel =
        params.donorIdentifier ||
        params.donorName ||
        (userProfile.isLinked
          ? `${userProfile.name} • ${userProfile.upiId || userProfile.bankName}`
          : "Verified Contributor • Escrow Settlement");

      const finalInventory = params.inventory || (isNonCash ? {
        pledged: params.quantity || params.amount,
        received: params.quantity || params.amount,
        distributed: 0,
        damaged: 0,
        remaining: params.quantity || params.amount,
      } : null);

      const newTx: LedgerTransaction = {
        id: newId,
        donor: donorLabel.includes("@")
          ? donorLabel
          : `${donorLabel.slice(0, 6)}...${donorLabel.slice(-4)}`,
        donorFull: donorLabel,
        amount: displayAmount,
        amountEth: Number(amountEth.toFixed(4)),
        amountUsd: Number(amountUsd.toFixed(2)),
        amountInr: Number(amountInr.toFixed(2)),
        rail: isVolunteer ? "VOLUNTEER_SERVICE" : (isNonCash ? "IN_KIND_LOGISTICS" : params.rail),
        token: isVolunteer ? "HOURS" : (isNonCash ? (params.unit || "ITEM").toUpperCase() : params.token),
        purpose: params.purposeName || seedData.campaign.name,
        txHash: newTxHash,
        status: isVolunteer ? "LOGGED_IN_REGISTRY" : (isNonCash ? "RECEIVED_IN_WAREHOUSE" : "LOCKED_IN_ESCROW"),
        timestamp: "Just now (Synced)",
        block: 20491892 + Math.floor(Math.random() * 5),
        utrNumber: params.utrNumber || null,
        donorTaxId: params.donorTaxId || null,
        taxReceiptId: `80G-2026-${Math.floor(100000 + Math.random() * 900000)}`,
        contributionType: params.contributionType || "MONEY",
        itemName: params.itemName || null,
        quantity: params.quantity || (isNonCash ? params.amount : (isVolunteer ? (params.hours || params.amount) : null)),
        unit: isVolunteer ? "hours" : (params.unit || null),
        estimatedValue: params.estimatedValue || (isNonCash ? amountUsd : null),
        inventory: finalInventory,
        volunteerCategory: params.volunteerCategory || null,
        volunteerName: params.volunteerName || null,
        volunteerRef: params.volunteerRef || null,
        hours: params.hours || null,
        sessions: params.sessions || null,
        volunteerStatus: params.volunteerStatus || null,
      };

      // State updates:
      // If Cash donation, scale liquid vault and milestone tranches (strictly capped at TOTAL_BUDGET_TARGET_ETH)
      // If Non-Cash in-kind donation or Volunteer Service, record in live transaction feed without diluting liquid cash escrow
      if (!isNonCash && !isVolunteer) {
        setTotalDonated((prev) => {
          const clampedPrev = Math.min(prev, TOTAL_BUDGET_TARGET_ETH);
          const headroom = Math.max(0, Number((TOTAL_BUDGET_TARGET_ETH - clampedPrev).toFixed(4)));
          const finalEth = Math.min(Number(amountEth.toFixed(4)), headroom);
          const newDonated = Math.min(Number((clampedPrev + finalEth).toFixed(4)), TOTAL_BUDGET_TARGET_ETH);
          setVaultBalance(Math.max(0, Number((newDonated - (releasedAmount || 10.0)).toFixed(4))));
          return newDonated;
        });

        const t_splits = [0.20, 0.30, 0.30, 0.20];
        setTranches((prev) => {
          const totalPool = Math.min(TOTAL_BUDGET_TARGET_ETH, (totalDonated || 50.0) + amountEth);
          return prev.map((t, idx) => {
            const pct = t_splits[idx] ?? 0.25;
            const tEth = Number((totalPool * pct).toFixed(4));
            const tUsd = Number((tEth * ethRate).toFixed(2));
            const tInr = Number((tUsd * inrRate).toFixed(2));
            return {
              ...t,
              percentage: Math.round(pct * 100),
              amountEth: tEth,
              amountUsd: tUsd,
              amountInr: tInr,
            };
          });
        });
      }

      setLatestDonorTx(newTx);
      try {
        localStorage.setItem("LATEST_DONOR_TX", JSON.stringify(newTx));
      } catch {}

      const hlDonationEntry: HashLedgerEntry = {
        id: `HL-${newId}`,
        timestamp: new Date().toISOString().replace("T", " ").slice(0, 19) + " UTC",
        date: new Date().toISOString().split("T")[0],
        purpose: params.purposeName || "Rural Water Infrastructure",
        ngoName: "Vidarbha Water Resilience Trust",
        type: "DONOR_PAYMENT",
        title: isVolunteer
          ? `Pro-Bono Volunteer Service (${displayAmount})`
          : isNonCash
          ? `In-Kind Logistics Inflow (${displayAmount})`
          : `Donor Escrow Inflow • ${params.purposeName || seedData.campaign.name}`,
        tenderLabel: "General Escrow Allocation",
        trancheLabel: "Direct Liquidity Vault",
        counterparty: donorLabel,
        amountInr: Math.round(amountInr),
        hash: newTxHash,
        status: "SETTLED",
        note: isVolunteer
          ? "Pro-bono professional contribution logged to registry."
          : isNonCash
          ? "Goods received in escrow warehouse."
          : "Escrow settlement confirmed. Earmarked for water infrastructure.",
        rail: isVolunteer ? "VOLUNTEER_SERVICE" : isNonCash ? "IN_KIND_LOGISTICS" : params.rail,
        utrNumber: params.utrNumber || null,
      };
      setHashLedgerEntries((prev) => [hlDonationEntry, ...prev]);
      syncHashLedgerEntry(hlDonationEntry);
      recordTrancheContribution(4, 2, Math.round(amountInr));

      setRecentTxs((prev) => [newTx, ...prev]);
      return newTx;
    },
    []
  );

  // 1b. Fund Vendor Tender Action (Dynamic Flow into Purpose-Bound Tender)
  const fundTender = useCallback(
    (params: {
      tenderId: number;
      tenderTitle: string;
      amountEth: number;
      rail: "CRYPTO" | "UPI" | "CARD" | "NET_BANKING" | "WIRE" | "BANK_TRANSFER" | "IN_KIND_LOGISTICS" | "VOLUNTEER_SERVICE";
      token?: string;
      donorIdentifier?: string;
      donorName?: string;
      utrNumber?: string | null;
      txHash?: string;
    }): LedgerTransaction => {
      const ethRate = seedData.financials.exchangeRates.ethUsd;
      const inrRate = seedData.financials.exchangeRates.usdInr;
      const finalEth = Number(params.amountEth.toFixed(4));
      const amountUsd = Number((finalEth * ethRate).toFixed(2));
      const amountInr = Number((amountUsd * inrRate).toFixed(2));

      let displayAmount = `${finalEth.toFixed(2)} ETH`;
      if (params.rail === "UPI" || params.rail === "CARD" || params.rail === "NET_BANKING" || params.rail === "BANK_TRANSFER" || params.rail === "WIRE") {
        displayAmount = `₹${amountInr.toLocaleString("en-IN")} INR`;
      }

      setTotalDonated((prev) => {
        const clampedPrev = Math.min(prev, TOTAL_BUDGET_TARGET_ETH);
        const headroom = Math.max(0, Number((TOTAL_BUDGET_TARGET_ETH - clampedPrev).toFixed(4)));
        const allowedEth = Math.min(finalEth, headroom);
        const newDonated = Math.min(Number((clampedPrev + allowedEth).toFixed(4)), TOTAL_BUDGET_TARGET_ETH);
        setVaultBalance(Math.max(0, Number((newDonated - (releasedAmount || 10.0)).toFixed(4))));
        return newDonated;
      });

      const txHash =
        params.txHash ||
        "0x" + Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
      const newId = `TND-${params.tenderId}-${Date.now().toString().slice(-4)}`;
      const donorLabel =
        params.donorIdentifier ||
        params.donorName ||
        (userProfile.isLinked
          ? `${userProfile.name} • ${userProfile.upiId || userProfile.bankName}`
          : "Verified Contributor • Escrow Settlement");

      const newTx: LedgerTransaction = {
        id: newId,
        donor: donorLabel.includes("@")
          ? donorLabel
          : `${donorLabel.slice(0, 6)}...${donorLabel.slice(-4)}`,
        donorFull: donorLabel,
        amount: displayAmount,
        amountEth: finalEth,
        amountUsd: amountUsd,
        amountInr: amountInr,
        rail: params.rail === "WIRE" ? "BANK_TRANSFER" : params.rail,
        token: params.token || (params.rail === "CRYPTO" ? "ETH" : "INR"),
        purpose: `Tender #${params.tenderId}: ${params.tenderTitle}`,
        txHash,
        status: "LOCKED_IN_ESCROW",
        timestamp: "Just now (Tender Funded)",
        block: 20491892 + Math.floor(Math.random() * 5),
        utrNumber: params.utrNumber || null,
        donorTaxId: "ABCDE1234F",
        taxReceiptId: `80G-2026-${Math.floor(100000 + Math.random() * 900000)}`,
        contributionType: "MONEY",
      };

      setLatestDonorTx(newTx);
      try {
        localStorage.setItem("LATEST_DONOR_TX", JSON.stringify(newTx));
      } catch {}

      const hlTenderEntry: HashLedgerEntry = {
        id: `HL-${newId}`,
        timestamp: new Date().toISOString().replace("T", " ").slice(0, 19) + " UTC",
        date: new Date().toISOString().split("T")[0],
        purpose: params.tenderTitle || "Rural Water Infrastructure",
        ngoName: "Vidarbha Water Resilience Trust",
        type: "DONOR_PAYMENT",
        title: `Donor Tender Settlement • ${params.tenderTitle}`,
        tenderLabel: `Tender #${params.tenderId}: ${params.tenderTitle}`,
        trancheLabel: "Tender Contingency / Escrow Pool",
        counterparty: donorLabel,
        amountInr: Math.round(amountInr),
        hash: txHash,
        status: "SETTLED",
        note: `Earmarked direct contribution to Tender #${params.tenderId}. 0% direct NGO withdrawal.`,
        rail: params.rail === "WIRE" ? "BANK_TRANSFER" : params.rail,
        utrNumber: params.utrNumber || null,
      };
      setHashLedgerEntries((prev) => [hlTenderEntry, ...prev]);
      syncHashLedgerEntry(hlTenderEntry);
      recordTrancheContribution(params.tenderId, 2, Math.round(amountInr));

      setRecentTxs((prev) => [newTx, ...prev]);
      return newTx;
    },
    []
  );

  // 2. Release Tranche Action (frozen/blocked tranches cannot disburse funds)
  const releaseTranche = useCallback(
    (trancheId: number, amountEth?: number, vendorName?: string) => {
      const isAnyBlockedForTranche = Object.values(blockedTranches).some(
        (b) => b.trancheId === trancheId && (b.isFrozen || b.status === "BLOCKED" || b.status === "FROZEN")
      );
      if (isAnyBlockedForTranche) {
        return;
      }
      setTranches((prev) =>
        prev.map((t) => {
          if (t.trancheId === trancheId) {
            if (t.status === "BLOCKED" || t.status === "FROZEN") {
              return t;
            }
            const releaseAmount = amountEth || t.amountEth;
            setReleasedAmount((r) => {
              const nextRel = Math.min(TOTAL_BUDGET_TARGET_ETH, Number((r + releaseAmount).toFixed(4)));
              setVaultBalance(Math.max(0, Number((TOTAL_BUDGET_TARGET_ETH - nextRel).toFixed(4))));
              return nextRel;
            });

            const releaseTx: LedgerTransaction = {
              id: `DISB-${t.trancheId}`,
              donor: "PurposeBoundEscrow.sol",
              donorFull: seedData.campaign.contractAddress,
              amount: `${releaseAmount.toFixed(2)} ETH`,
              amountEth: releaseAmount,
              amountUsd: releaseAmount * 3200,
              amountInr: releaseAmount * 269280,
              rail: "CRYPTO",
              token: "ETH",
              purpose: `${t.name} (Disbursed to ${vendorName || t.recipientVendor || "Verified Vendor"})`,
              txHash: `0x${Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join("")}`,
              status: "RELEASED",
              timestamp: "Just now (Released)",
              block: 20491910,
            };

            setRecentTxs((txs) => [releaseTx, ...txs]);

            const hlReleaseEntry: HashLedgerEntry = {
              id: `HL-REL-${t.trancheId}-${Date.now().toString().slice(-4)}`,
              timestamp: new Date().toISOString().replace("T", " ").slice(0, 19) + " UTC",
              date: new Date().toISOString().split("T")[0],
              purpose: t.name || "Borewell Drilling & Casing Installation",
              ngoName: "Vidarbha Water Resilience Trust",
              type: "TRANCHE_RELEASE",
              title: `Tranche ${t.trancheId} Vendor Disbursement Release`,
              tenderLabel: "Tender #1: Wardha Deep Borewell Drilling",
              trancheLabel: t.name,
              counterparty: vendorName || t.recipientVendor || "Maharashtra Certified Infrastructure Vendor",
              amountInr: Math.round(releaseAmount * 269280),
              hash: releaseTx.txHash,
              status: "DISBURSED",
              note: `Milestone verification & proof signoffs cleared. Payout released to locked vendor account.`,
              rail: "BANK_TRANSFER",
            };
            setHashLedgerEntries((prev) => [hlReleaseEntry, ...prev]);
            syncHashLedgerEntry(hlReleaseEntry);
            recordFlowTransferLocal({
              tenderId: 1,
              trancheId: t.trancheId,
              amount: Math.round(releaseAmount * 269280),
              flowBucket: "DISBURSED",
              fromParty: "Donor -> Escrow Vault (AVAILABLE)",
              toParty: `NGO/Vendor (${(vendorName || t.recipientVendor || "Verified Vendor").slice(0, 28)})`,
              hash: releaseTx.txHash,
              note: "Milestone tranche released after verification gate.",
            });

            return {
              ...t,
              status: "COMPLETED_VERIFIED",
              badge: "RELEASED",
              releasedAt: new Date().toUTCString(),
            };
          }
          return t;
        })
      );
      setTrustScore(99);
    },
    [blockedTranches]
  );

  // 2b. Acknowledge Tranche Release (Tranche-Scoped Contributing Donor Governance)
  const acknowledgeTrancheRelease = useCallback(
    (notificationId: string, tenderId: number, trancheId: number) => {
      const blockKey = `${tenderId}-${trancheId}`;
      const blockedEntry = blockedTranches[blockKey];
      const targetTrancheState = tranches.find((t) => t.trancheId === trancheId);
      if (
        blockedEntry?.isFrozen ||
        blockedEntry?.status === "FROZEN" ||
        blockedEntry?.status === "BLOCKED" ||
        targetTrancheState?.status === "FROZEN" ||
        targetTrancheState?.status === "BLOCKED"
      ) {
        return {
          success: false,
          txHash: "",
          blocked: true,
          error:
            blockedEntry?.freezeReason ||
            blockedEntry?.blockReason ||
            `Fund release frozen: Tranche #${trancheId} allocation is FROZEN due to duplicate/integrity alert.`,
        };
      }

      const ackTime = new Date().toUTCString();
      const ackTxHash =
        "0x" + Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join("");

      let updatedNotif: TrancheDonorNotification | undefined;

      setTrancheNotifications((prev) =>
        prev.map((n) => {
          if (n.id === notificationId || (n.tenderId === tenderId && n.trancheId === trancheId)) {
            updatedNotif = {
              ...n,
              status: "ACKNOWLEDGED",
              acknowledgedAt: ackTime,
              acknowledgedByDonorId: userProfile.name || "Verified Contributing Donor",
              acknowledgedTxHash: ackTxHash,
            };
            return updatedNotif;
          }
          return n;
        })
      );

      const targetTranche = tranches.find((t) => t.trancheId === trancheId);
      const releaseEth = targetTranche?.amountEth || 15.0;
      const vendorName =
        updatedNotif?.vendorName ||
        targetTranche?.recipientVendor ||
        "Maharashtra Borewell & PVC Supply Co.";

      // Record acknowledgment in Hash Ledger
      const hlAckEntry: HashLedgerEntry = {
        id: `HL-ACK-${tenderId}-TR${trancheId}-${Date.now().toString().slice(-4)}`,
        timestamp: new Date().toISOString().replace("T", " ").slice(0, 19) + " UTC",
        date: new Date().toISOString().split("T")[0],
        purpose: targetTranche?.name || `Tranche #${trancheId}`,
        ngoName: "Vidarbha Water Resilience Trust",
        type: "TRANCHE_RELEASE",
        title: `Donor Acknowledgment & Milestone Release: Tender #${tenderId} Tranche #${trancheId}`,
        tenderLabel: `Tender #${tenderId}`,
        trancheLabel: targetTranche?.name || `Tranche #${trancheId}`,
        counterparty: vendorName,
        amountInr: updatedNotif?.claimedAmountInr || Math.round(releaseEth * 269280),
        hash: ackTxHash,
        status: "DISBURSED",
        note: `Contributing donor verified field proof and authorized on-chain escrow payment release to vendor.`,
        rail: "BANK_TRANSFER",
      };
      setHashLedgerEntries((prev) => [hlAckEntry, ...prev]);
      syncHashLedgerEntry(hlAckEntry);

      // Validate release with backend (enforces DONOR role + verified proof/duplicate gate when proof is anchored)
      if (updatedNotif?.proofHash) {
        releaseTrancheWithBackend({
          workProofHash: updatedNotif.proofHash,
          tenderId,
          trancheId,
          expectedAmountInr: updatedNotif.claimedAmountInr,
        });
      }

      // Release tranche in ledger state
      releaseTranche(trancheId, releaseEth, vendorName);

      return {
        success: true,
        txHash: ackTxHash,
        notification: updatedNotif,
      };
    },
    [tranches, userProfile.name, releaseTranche, blockedTranches]
  );

  // 3. Freeze Escrow Action (Red-Team Circuit Breaker)
  const freezeEscrow = useCallback(
    (reason: string, offendingTxHash?: string) => {
      setEscrowStatus("FROZEN");
      setFrozenReason(reason);
      setTrustScore(32);

      const freezeTx: LedgerTransaction = {
        id: `FREEZE-${Date.now().toString().slice(-4)}`,
        donor: "CircuitBreaker.sol",
        donorFull: seedData.campaign.contractAddress,
        amount: "0.00 ETH (LOCKED)",
        amountEth: 0,
        amountUsd: 0,
        amountInr: 0,
        rail: "CRYPTO",
        token: "ETH",
        purpose: `[EMERGENCY AUTO-FREEZE]: ${reason}`,
        txHash:
          offendingTxHash ||
          "0xdead000199f2b4c8e1a33d77f9081c2b3a4d5e6f708192a3b4c5d6e7f8091a2b",
        status: "FROZEN",
        timestamp: "Just now (Circuit Breaker)",
        block: 20491892,
      };

      setRecentTxs((prev) => [freezeTx, ...prev]);

      const hlFreezeEntry: HashLedgerEntry = {
        id: `HL-FRZ-${Date.now().toString().slice(-4)}`,
        timestamp: new Date().toISOString().replace("T", " ").slice(0, 19) + " UTC",
        date: new Date().toISOString().split("T")[0],
        purpose: "Emergency Circuit Breaker Halt",
        ngoName: "Vidarbha Water Resilience Trust",
        type: "BLOCKED_MALPRACTICE",
        title: "Circuit Breaker Emergency Freeze Triggered",
        tenderLabel: "Cross-Tender Escrow Vault",
        trancheLabel: "All Milestone Tranches",
        counterparty: "Smart Contract Circuit Breaker (0xCircuitBreaker)",
        amountInr: 0,
        hash: freezeTx.txHash,
        status: "BLOCKED_FROZEN",
        note: `[EMERGENCY FREEZE]: ${reason}`,
      };
      setHashLedgerEntries((prev) => [hlFreezeEntry, ...prev]);
      syncHashLedgerEntry(hlFreezeEntry);
    },
    []
  );

  // 4. Unfreeze Escrow Action
  const unfreezeEscrow = useCallback(() => {
    setEscrowStatus("ACTIVE");
    setFrozenReason(null);
    setTrustScore(98);
  }, []);

  // 5. Dismiss Malpractice Alert
  const dismissMalpracticeAlert = useCallback(() => {
    setMalpracticeAlert(null);
  }, []);

  // 6. Submit Tranche Proof with Duplicate SHA-256 Hash & Bill Blocker
  const submitTrancheProof = useCallback(
    (params: {
      tenderId: number;
      trancheId: number;
      stageName?: string;
      proofType: "PROGRESS_IMAGE" | "BILL_INVOICE" | "COMPOSITE";
      fileName: string;
      fileSizeBytes: number;
      sha256Hash: string;
      billReference?: string;
      claimedAmountInr: number;
      vendorName: string;
      previewUrl?: string;
    }) => {
      const normHash = params.sha256Hash.toLowerCase().trim();
      const normBill = params.billReference ? params.billReference.toUpperCase().trim() : undefined;

      const existingHashMatch = usedProofHashes[normHash];
      const existingBillMatch = normBill ? usedBillReferences[normBill] : undefined;
      const hasMatch = Boolean(existingHashMatch || existingBillMatch);

      if (hasMatch) {
        const hashMatchesCurrentScope =
          !existingHashMatch ||
          (existingHashMatch.tenderId === params.tenderId &&
            existingHashMatch.trancheId === params.trancheId);
        const billMatchesCurrentScope =
          !existingBillMatch ||
          (existingBillMatch.tenderId === params.tenderId &&
            existingBillMatch.trancheId === params.trancheId);

        if (hashMatchesCurrentScope && billMatchesCurrentScope) {
          const existingRecord =
            trancheProofs.find(
              (p) =>
                p.tenderId === params.tenderId &&
                p.trancheId === params.trancheId &&
                (p.sha256Hash.toLowerCase() === normHash ||
                  (normBill && p.billReference?.toUpperCase() === normBill))
            ) || {
              id: `PRF-IDEMPOTENT-${Date.now()}`,
              tenderId: params.tenderId,
              trancheId: params.trancheId,
              stageName: params.stageName || `Tranche ${params.trancheId}`,
              proofType: params.proofType,
              fileName: existingHashMatch?.fileName || params.fileName,
              fileSizeBytes: params.fileSizeBytes,
              sha256Hash: normHash,
              billReference: normBill,
              claimedAmountInr: params.claimedAmountInr,
              claimedAmountEth: params.claimedAmountInr / 269280,
              vendorName: params.vendorName,
              timestamp: existingHashMatch?.timestamp || new Date().toUTCString(),
              status: "VERIFIED" as const,
              previewUrl: params.previewUrl,
            };

          setMalpracticeAlert(null);

          // Idempotent backend verification call (200 OK, no duplicate fund disbursement)
          anchorProofHashWithBackend({
            hash: normHash,
            tenderId: params.tenderId,
            trancheId: params.trancheId,
            trancheIndex: params.trancheId,
            vendorName: params.vendorName,
            invoiceNo: normBill || params.fileName,
            invoicedAmountInr: params.claimedAmountInr,
            verdict: "APPROVED",
            isTampered: false,
          });

          return {
            success: true,
            duplicate: false,
            idempotentSameTranche: true,
            message: `Already verified under this tranche — no fault (Tender #${params.tenderId}, Tranche #${params.trancheId}).`,
            record: existingRecord,
          };
        }

        const crossMatch =
          !hashMatchesCurrentScope && existingHashMatch
            ? existingHashMatch
            : existingBillMatch;
        const reusedTender = crossMatch?.tenderId ?? 4;
        const reusedTranche = crossMatch?.trancheId ?? 1;
        const originalFile =
          (!hashMatchesCurrentScope ? existingHashMatch?.fileName : undefined) ||
          "Previously Settled Milestone Invoice/Proof";
        const originalTime = crossMatch?.timestamp || "2024-03-14 10:45:22 UTC";

        const reason =
          existingHashMatch && !hashMatchesCurrentScope
            ? `Cross-Tranche Duplicate SHA-256 Hash (${normHash.slice(0, 10)}...${normHash.slice(-6)}) detected! This exact proof document was previously anchored under Tender #${reusedTender}, Tranche #${reusedTranche}.`
            : `Cross-Tranche Duplicate Bill / Invoice Reference (${normBill}) detected! This invoice number was already anchored under Tender #${reusedTender}, Tranche #${reusedTranche}.`;

        const alert: MalpracticeAlert = {
          id: `MALPRACTICE-${Date.now()}`,
          tenderId: params.tenderId,
          trancheId: params.trancheId,
          attemptedHash: normHash,
          attemptedBillRef: normBill,
          reusedFromTenderId: reusedTender,
          reusedFromTrancheId: reusedTranche,
          originalFileName: originalFile,
          originalTimestamp: originalTime,
          blockedTimestamp: new Date().toUTCString(),
          reason,
          claimedAmountInr: params.claimedAmountInr,
        };

        setMalpracticeAlert(alert);

        const rejectedRecord: TrancheProofRecord = {
          id: `REJ-${Date.now()}`,
          tenderId: params.tenderId,
          trancheId: params.trancheId,
          stageName: params.stageName || `Tranche ${params.trancheId}`,
          proofType: params.proofType,
          fileName: params.fileName,
          fileSizeBytes: params.fileSizeBytes,
          sha256Hash: normHash,
          billReference: normBill,
          claimedAmountInr: params.claimedAmountInr,
          claimedAmountEth: params.claimedAmountInr / 269280,
          vendorName: params.vendorName,
          timestamp: new Date().toUTCString(),
          status: "REJECTED_DUPLICATE_MALPRACTICE",
          rejectionReason: reason,
          previewUrl: params.previewUrl,
        };

        setTrancheProofs((prev) => [rejectedRecord, ...prev]);

        const hlBlockEntry: HashLedgerEntry = {
          id: `HL-BLK-${Date.now().toString().slice(-4)}`,
          timestamp: new Date().toISOString().replace("T", " ").slice(0, 19) + " UTC",
          date: new Date().toISOString().split("T")[0],
          purpose: params.stageName || "Malpractice Intercept & Duplicate Block",
          ngoName: "Vidarbha Water Resilience Trust",
          type: "BLOCKED_MALPRACTICE",
          title: `Malpractice Intercept: ${params.proofType === "BILL_INVOICE" ? "Duplicate Bill Reference" : "Duplicate Proof Hash"} Blocked`,
          tenderLabel: `Tender #${params.tenderId}`,
          trancheLabel: params.stageName || `Tranche ${params.trancheId}`,
          counterparty: `${params.vendorName} (Blocked Attempt)`,
          amountInr: params.claimedAmountInr,
          hash: normHash,
          status: "REJECTED_DUPLICATE",
          note: reason,
        };
        setHashLedgerEntries((prev) => [hlBlockEntry, ...prev]);
        syncHashLedgerEntry(hlBlockEntry);

        // 1. Automatically mark affected tranche/escrow allocation as BLOCKED/FROZEN & prevent release
        const blockKey = `${params.tenderId}-${params.trancheId}`;
        const blockedAtIso = new Date().toISOString();
        const blockedAllocation: BlockedTrancheAllocation = {
          key: blockKey,
          tenderId: params.tenderId,
          trancheId: params.trancheId,
          status: "BLOCKED",
          flowBucket: "BLOCKED",
          isFrozen: true,
          frozenAmount: params.claimedAmountInr,
          blockedAmount: params.claimedAmountInr,
          freezeReason: reason,
          blockReason: reason,
          flaggedHash: normHash,
          attemptedHash: normHash,
          invoiceNo: normBill,
          frozenAt: blockedAtIso,
          blockedAt: blockedAtIso,
        };
        recordFlowTransferLocal({
          tenderId: params.tenderId,
          trancheId: params.trancheId,
          amount: params.claimedAmountInr,
          flowBucket: "BLOCKED",
          fromParty: "Donor Escrow Allocation (AVAILABLE)",
          toParty: "Blocked Hold Pool (FROZEN)",
          hash: normHash,
          note: reason,
        });
        setBlockedTranches((prev) => {
          const next = { ...prev, [blockKey]: blockedAllocation };
          if (typeof window !== "undefined") {
            try {
              localStorage.setItem("bhl_blocked_tranches", JSON.stringify(next));
            } catch {}
          }
          return next;
        });
        setTranches((prev) =>
          prev.map((t) =>
            t.trancheId === params.trancheId
              ? { ...t, status: "FROZEN", badge: "FROZEN" }
              : t
          )
        );
        setTrustScore(32);

        // 2. Create donor notification record informing donors that the tranche is automatically frozen and why
        const blockedNotif: FundBlockedNotification = {
          id: `FUND-BLK-${params.tenderId}-${params.trancheId}-${Date.now().toString().slice(-4)}`,
          type: "FUND_BLOCKED",
          tenderId: params.tenderId,
          trancheId: params.trancheId,
          amount: params.claimedAmountInr,
          hash: normHash,
          reason,
          timestamp: new Date().toUTCString(),
          read: false,
        };
        setFundBlockedNotifications((prev) => {
          const next = [blockedNotif, ...prev];
          if (typeof window !== "undefined") {
            try {
              localStorage.setItem("bhl_fund_blocked_notifs", JSON.stringify(next));
            } catch {}
          }
          return next;
        });

        // 3. Persist FROZEN tranche allocation + FUND_BLOCKED notification to MongoDB Atlas
        blockTrancheWithBackend({
          tenderId: params.tenderId,
          trancheId: params.trancheId,
          blockedAmount: params.claimedAmountInr,
          blockReason: reason,
          attemptedHash: normHash,
          invoiceNo: normBill,
          vendorName: params.vendorName,
        });

        return {
          success: false,
          duplicate: true,
          error: reason,
          alert,
          record: rejectedRecord,
        };
      }

      // Valid new proof
      const record: TrancheProofRecord = {
        id: `PRF-${Date.now()}`,
        tenderId: params.tenderId,
        trancheId: params.trancheId,
        stageName: params.stageName || `Tranche ${params.trancheId}`,
        proofType: params.proofType,
        fileName: params.fileName,
        fileSizeBytes: params.fileSizeBytes,
        sha256Hash: normHash,
        billReference: normBill,
        claimedAmountInr: params.claimedAmountInr,
        claimedAmountEth: params.claimedAmountInr / 269280,
        vendorName: params.vendorName,
        timestamp: new Date().toUTCString(),
        status: "VERIFIED",
        previewUrl: params.previewUrl,
      };

      setUsedProofHashes((prev) => ({
        ...prev,
        [normHash]: {
          tenderId: params.tenderId,
          trancheId: params.trancheId,
          fileName: params.fileName,
          timestamp: record.timestamp,
          billReference: normBill,
        },
      }));

      if (normBill) {
        setUsedBillReferences((prev) => ({
          ...prev,
          [normBill]: {
            tenderId: params.tenderId,
            trancheId: params.trancheId,
            hash: normHash,
            timestamp: record.timestamp,
          },
        }));
      }

      // Record proof hash in backend registry (enforces NGO role + duplicate check)
      anchorProofHashWithBackend({
        hash: normHash,
        tenderId: params.tenderId,
        trancheId: params.trancheId,
        trancheIndex: params.trancheId,
        vendorName: params.vendorName,
        invoiceNo: normBill || params.fileName,
        invoicedAmountInr: params.claimedAmountInr,
        verdict: "APPROVED",
        isTampered: false,
      });

      setTrancheProofs((prev) => [record, ...prev]);

      // Emit Tranche-scoped Donor Notification for verified progress work / bill
      const newNotif: TrancheDonorNotification = {
        id: `NOTIF-${params.tenderId}-${params.trancheId}-${Date.now().toString().slice(-4)}`,
        tenderId: params.tenderId,
        trancheId: params.trancheId,
        trancheTitle: params.stageName || `Tranche #${params.trancheId}`,
        proofHash: normHash,
        fileName: params.fileName,
        timestamp: new Date().toUTCString(),
        status: "PENDING_DONOR_ACK",
        claimedAmountInr: params.claimedAmountInr,
        vendorName: params.vendorName,
        previewUrl: params.previewUrl,
      };
      setTrancheNotifications((prev) => [newNotif, ...prev]);

      return {
        success: true,
        duplicate: false,
        idempotentSameTranche: false,
        record,
      };
    },
    [usedProofHashes, usedBillReferences, trancheProofs]
  );

  // 7. Reset to Baseline Seed State
  const resetToBaseline = useCallback(() => {
    const clampedDonated = Math.min(seedData.financials.totalDepositedEth, TOTAL_BUDGET_TARGET_ETH);
    setTotalDonated(clampedDonated);
    setVaultBalance(seedData.financials.vaultBalanceEth); // 40.0
    setReleasedAmount(seedData.financials.totalReleasedEth); // 10.0
    setEscrowStatus(seedData.escrowState.status as "ACTIVE" | "FROZEN");
    setFrozenReason(null);
    setTrustScore(98);
    setRecentTxs(INITIAL_TRANSACTIONS);
    setTranches(getCanonicalTranches());
    setStatementFreshness(DEFAULT_STATEMENT_FRESHNESS);
    setVolunteerServices(DEFAULT_VOLUNTEER_SERVICES);
    setVolunteerImpact(DEFAULT_VOLUNTEER_IMPACT);
    setTrancheProofs(DEFAULT_TRANCHE_PROOFS);
    setUsedProofHashes(DEFAULT_USED_PROOF_HASHES);
    setUsedBillReferences(DEFAULT_USED_BILL_REFERENCES);
    setMalpracticeAlert(null);
    setHashLedgerEntries(DEFAULT_HASH_LEDGER_ENTRIES);
    setUserTrancheContributions(DEFAULT_USER_TRANCHE_CONTRIBUTIONS);
    setTrancheNotifications(DEFAULT_TRANCHE_NOTIFICATIONS);
    setIsUserVerified(true);
    setReadNotificationIds([]);
    setBlockedTranches({});
    setTrancheAppeals({});
    setFundBlockedNotifications([]);

    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem("bhl_user_verified");
      localStorage.removeItem("bhl_read_notifications");
      localStorage.removeItem("bhl_blocked_tranches");
      localStorage.removeItem("bhl_tranche_appeals");
      localStorage.removeItem("bhl_fund_blocked_notifs");
    } catch {
      // Ignore
    }
  }, []);

  // 8. NGO "REPORT" Appeal Submission for Frozen Tranche
  const submitTrancheAppeal = useCallback(
    async (params: {
      tenderId: number;
      trancheId: number;
      reason: string;
      flaggedHash?: string;
      invoiceNo?: string;
      frozenAmount?: number;
      vendorName?: string;
    }) => {
      const cleanReason = params.reason.trim();
      if (cleanReason.length < 8) {
        return {
          success: false,
          error: "Please write a formal appeal explanation (at least 8 characters).",
        };
      }

      const key = `${params.tenderId}-${params.trancheId}`;
      const existingFreeze = blockedTranches[key];
      const effAmount = params.frozenAmount ?? existingFreeze?.frozenAmount ?? existingFreeze?.blockedAmount ?? 0;
      const effHash = params.flaggedHash || existingFreeze?.flaggedHash || existingFreeze?.attemptedHash || "";
      const submittedAt = new Date().toISOString();

      const appealRecord: TrancheAppealRecord = {
        id: `APL-${key}-${Date.now().toString().slice(-4)}`,
        key,
        tenderId: params.tenderId,
        trancheId: params.trancheId,
        status: "APPEAL_PENDING",
        flowBucket: "APPEAL_PENDING",
        reason: cleanReason,
        appealReason: cleanReason,
        hash: effHash,
        invoiceNo: params.invoiceNo || existingFreeze?.invoiceNo,
        frozenAmount: effAmount,
        submittedAt,
      };

      setTrancheAppeals((prev) => {
        const next = { ...prev, [key]: appealRecord };
        if (typeof window !== "undefined") {
          try {
            localStorage.setItem("bhl_tranche_appeals", JSON.stringify(next));
          } catch {}
        }
        return next;
      });

      setBlockedTranches((prev) => {
        const curr = prev[key];
        if (!curr) return prev;
        const next = {
          ...prev,
          [key]: {
            ...curr,
            status: "APPEAL_PENDING" as const,
            flowBucket: "APPEAL_PENDING" as const,
            appealStatus: "APPEAL_PENDING" as const,
          },
        };
        if (typeof window !== "undefined") {
          try {
            localStorage.setItem("bhl_blocked_tranches", JSON.stringify(next));
          } catch {}
        }
        return next;
      });

      recordFlowTransferLocal({
        tenderId: params.tenderId,
        trancheId: params.trancheId,
        amount: effAmount,
        flowBucket: "APPEAL_PENDING",
        fromParty: "Blocked Hold Pool",
        toParty: "Donor Governance Review (APPEAL_PENDING)",
        hash: effHash,
        note: cleanReason,
      });

      setTranches((prev) =>
        prev.map((t) =>
          t.trancheId === params.trancheId
            ? { ...t, badge: "APPEAL SUBMITTED" }
            : t
        )
      );

      const appealNotif: FundBlockedNotification = {
        id: `APL-NOTIF-${key}-${Date.now().toString().slice(-4)}`,
        type: "TRANCHE_APPEAL",
        tenderId: params.tenderId,
        trancheId: params.trancheId,
        amount: effAmount,
        hash: effHash,
        reason: cleanReason,
        timestamp: new Date().toUTCString(),
        read: false,
        appealStatus: "PENDING_DONOR_REVIEW",
      };
      setFundBlockedNotifications((prev) => {
        const next = [appealNotif, ...prev];
        if (typeof window !== "undefined") {
          try {
            localStorage.setItem("bhl_fund_blocked_notifs", JSON.stringify(next));
          } catch {}
        }
        return next;
      });

      await submitTrancheAppealWithBackend({
        tenderId: params.tenderId,
        trancheId: params.trancheId,
        reason: cleanReason,
        hash: effHash,
        invoiceNo: params.invoiceNo || existingFreeze?.invoiceNo,
        frozenAmount: effAmount,
        vendorName: params.vendorName,
      });

      return { success: true, appeal: appealRecord };
    },
    [blockedTranches]
  );

  // 9. Donor Appeal Resolution: Approve & Unfreeze OR Reject & Keep Frozen
  const resolveTrancheAppeal = useCallback(
    async (params: {
      tenderId: number;
      trancheId: number;
      decision: "APPROVE" | "REJECT";
      resolutionNote?: string;
    }) => {
      const key = `${params.tenderId}-${params.trancheId}`;
      const isApprove = params.decision === "APPROVE";
      const resolvedAt = new Date().toISOString();
      const nextAppealStatus: TrancheAppealRecord["status"] = isApprove
        ? "APPROVED_UNFROZEN"
        : "REJECTED_KEEP_FROZEN";

      setTrancheAppeals((prev) => {
        const existing = prev[key];
        const nextRecord: TrancheAppealRecord = {
          ...(existing || {
            id: `APL-${key}`,
            key,
            tenderId: params.tenderId,
            trancheId: params.trancheId,
            reason: "NGO appeal reviewed by donor",
            frozenAmount: blockedTranches[key]?.frozenAmount || 0,
            submittedAt: resolvedAt,
          }),
          status: nextAppealStatus,
          resolvedAt,
          resolutionNote:
            params.resolutionNote ||
            (isApprove
              ? "Donor approved appeal and unfroze tranche allocation."
              : "Donor rejected appeal — tranche remains frozen."),
        };
        const next = { ...prev, [key]: nextRecord };
        if (typeof window !== "undefined") {
          try {
            localStorage.setItem("bhl_tranche_appeals", JSON.stringify(next));
          } catch {}
        }
        return next;
      });

      setBlockedTranches((prev) => {
        const next = { ...prev };
        if (isApprove) {
          delete next[key];
        } else if (next[key]) {
          next[key] = {
            ...next[key],
            isFrozen: true,
            status: "BLOCKED",
            flowBucket: "BLOCKED",
            appealStatus: "REJECTED_KEEP_FROZEN",
          };
        }
        if (typeof window !== "undefined") {
          try {
            localStorage.setItem("bhl_blocked_tranches", JSON.stringify(next));
          } catch {}
        }
        return next;
      });

      const resolvedAmt = blockedTranches[key]?.frozenAmount || trancheAppeals[key]?.frozenAmount || 0;
      const resolvedHash = blockedTranches[key]?.flaggedHash || trancheAppeals[key]?.hash;
      recordFlowTransferLocal({
        tenderId: params.tenderId,
        trancheId: params.trancheId,
        amount: resolvedAmt,
        flowBucket: isApprove ? "AVAILABLE" : "BLOCKED",
        fromParty: "Donor Governance Review (APPEAL_PENDING)",
        toParty: isApprove ? "Tranche Allocation (AVAILABLE)" : "Blocked Hold Pool (KEEP BLOCKED)",
        hash: resolvedHash,
        note:
          params.resolutionNote ||
          (isApprove
            ? "Donor approved appeal — tranche returned to AVAILABLE."
            : "Donor kept tranche allocation BLOCKED."),
      });

      setTranches((prev) =>
        prev.map((t) => {
          if (t.trancheId !== params.trancheId) return t;
          if (isApprove) {
            return {
              ...t,
              status: "PENDING_VERIFICATION",
              badge: "UNFROZEN · READY",
            };
          }
          return {
            ...t,
            status: "FROZEN",
            badge: "FROZEN",
          };
        })
      );

      if (isApprove) {
        if (
          malpracticeAlert &&
          malpracticeAlert.tenderId === params.tenderId &&
          malpracticeAlert.trancheId === params.trancheId
        ) {
          setMalpracticeAlert(null);
        }
        setTrustScore(98);
      }

      setFundBlockedNotifications((prev) => {
        const updated = prev.map((n) =>
          n.tenderId === params.tenderId && n.trancheId === params.trancheId && n.type === "TRANCHE_APPEAL"
            ? { ...n, appealStatus: nextAppealStatus, read: true }
            : n
        );
        if (typeof window !== "undefined") {
          try {
            localStorage.setItem("bhl_fund_blocked_notifs", JSON.stringify(updated));
          } catch {}
        }
        return updated;
      });

      await resolveTrancheAppealWithBackend({
        tenderId: params.tenderId,
        trancheId: params.trancheId,
        decision: params.decision,
        resolutionNote: params.resolutionNote,
      });

      return { success: true, decision: params.decision };
    },
    [blockedTranches, malpracticeAlert]
  );

  const getTrancheFlowBucket = useCallback(
    (tenderId: number, trancheId: number, defaultReleased: boolean = false): FundFlowBucket => {
      const key = `${tenderId}-${trancheId}`;
      const appeal = trancheAppeals[key];
      const blocked = blockedTranches[key];
      if (appeal && (appeal.status === "APPEAL_PENDING" || appeal.status === "PENDING_DONOR_REVIEW")) {
        return "APPEAL_PENDING";
      }
      if (blocked && (blocked.isFrozen || blocked.status === "BLOCKED" || blocked.status === "FROZEN")) {
        return "BLOCKED";
      }
      const trancheObj = tranches.find((t) => t.trancheId === trancheId);
      if (defaultReleased || trancheObj?.status === "COMPLETED_VERIFIED" || trancheObj?.status === "RELEASED") {
        return "DISBURSED";
      }
      return "AVAILABLE";
    },
    [blockedTranches, trancheAppeals, tranches]
  );

  const clampedDonated = Math.min(totalDonated, TOTAL_BUDGET_TARGET_ETH);
  const totalCommitted = clampedDonated;
  const totalBudgetTarget = TOTAL_BUDGET_TARGET_ETH;
  const totalBudgetTargetInr = TOTAL_BUDGET_TARGET_INR;
  const clampedReleased = Math.min(clampedDonated, Math.max(0, releasedAmount || INITIAL_DISBURSED_ETH));
  const derivedVault = Math.max(0, Number((clampedDonated - clampedReleased).toFixed(4)));
  const remainingToFund = Math.max(0, Number((TOTAL_BUDGET_TARGET_ETH - clampedDonated).toFixed(4)));
  const remainingToFundInr = Math.max(0, Math.round(TOTAL_BUDGET_TARGET_INR - clampedDonated * 269280));
  const fundingPercentage = Math.min(100, Math.round((clampedDonated / TOTAL_BUDGET_TARGET_ETH) * 100));
  const isFullyFunded = clampedDonated >= TOTAL_BUDGET_TARGET_ETH - 0.0001;

  const value: LedgerContextValue = {
    session,
    isAuthenticated,
    login,
    logout,
    activeRole,
    isNgoView: activeRole === "NGO",
    isDonorView: activeRole === "DONOR",
    setActiveRole,
    toggleRole,
    totalDonated: clampedDonated,
    totalCommitted,
    totalBudgetTarget,
    totalBudgetTargetInr,
    remainingToFund,
    remainingToFundInr,
    fundingPercentage,
    isFullyFunded,
    vaultBalance: derivedVault,
    releasedAmount: clampedReleased,
    escrowStatus,
    frozenReason,
    recentTxs,
    tranches,
    campaign: seedData.campaign,
    collectionCampaigns,
    createCollectionCampaign,
    exchangeRates: seedData.financials.exchangeRates,
    liveSyncConnected: true,
    addDonation,
    fundTender,
    releaseTranche,
    freezeEscrow,
    unfreezeEscrow,
    resetToBaseline,
    trustScore,
    setTrustScore,
    statementFreshness,
    volunteerServices,
    volunteerImpact,
    logVolunteerService,
    latestDonorTx,
    setLatestDonorTx,
    userProfile,
    setUserProfile,
    linkUserProfile,
    saveUserProfile,
    unlinkUserProfile,
    trancheProofs,
    usedProofHashes,
    usedBillReferences,
    malpracticeAlert,
    submitTrancheProof,
    dismissMalpracticeAlert,
    hashLedgerEntries,
    recordHashLedgerEntry,
    userTrancheContributions,
    trancheNotifications,
    getUserTrancheContribution,
    hasContributedToTranche,
    recordTrancheContribution,
    acknowledgeTrancheRelease,
    isUserVerified,
    setIsUserVerified: setUserVerifiedState,
    toggleUserVerification,
    readNotificationIds,
    markAllNotificationsRead,
    markNotificationRead,
    blockedTranches,
    trancheAppeals,
    fundFlowTransfers,
    fundBlockedNotifications,
    getTrancheFlowBucket,
    submitTrancheAppeal,
    resolveTrancheAppeal,
    isBankModalOpen,
    setIsBankModalOpen,
    isSettingsModalOpen,
    setIsSettingsModalOpen,
    watchlist,
    viewedProjectIds,
    addToWatchlist,
    removeFromWatchlist,
    clearWatchlist,
    fundedProjects,
    recordFundedProject,
    clearFundedProjects,
    backendHealth,
    apiSyncStatus,
    retryBackendSync,
    dismissPersistenceWarning,
  };

  return (
    <LedgerContext.Provider value={value}>{children}</LedgerContext.Provider>
  );
}

export function useLedger(): LedgerContextValue {
  const context = useContext(LedgerContext);
  if (!context) {
    throw new Error("useLedger must be used within a LedgerProvider");
  }
  return context;
}
