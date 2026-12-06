"use client";

import React, { useState, useEffect, useMemo, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useLedger, LedgerTransaction } from "@/context/ledger-context";
import { ethToInr, formatInr } from "@/lib/currency";
import { BankHashLedgerModal } from "@/components/BankHashLedgerModal";
import {
  SEMANTIC_BADGE_CLASSES,
  SEMANTIC_SOFT_BADGE_CLASSES,
  SEMANTIC_BUTTON_CLASSES,
} from "@/lib/semantic-colors";
import {
  ShieldAlert,
  ShieldCheck,
  Lock,
  ArrowRight,
  ArrowLeft,
  ExternalLink,
  Search,
  Check,
  CheckCircle2,
  Copy,
  Layers,
  Activity,
  AlertTriangle,
  Eye,
  RefreshCw,
  SlidersHorizontal,
  Wallet,
  ArrowUpRight,
  Box,
  FileText,
  AlertOctagon,
  Clock,
  Sparkles,
  Hash,
  FolderKanban,
  Scale,
} from "lucide-react";

interface ProofDetail {
  label: string;
  value: string;
}

interface ShadowWalletInfo {
  address: string;
  label: string;
  siphonedUsdc: number;
  siphonedInr: number;
  siphonedPct: number;
  txHash: string;
  destinationBank: string;
}

interface DiscrepancyInfo {
  expectedUsdc: number;
  reportedUsdc: number;
  discrepancyUsdc: number;
  discrepancyPct: number;
  allowedTolerancePct: number;
  ngoClaimedReason: string;
  oracleTruth: string;
  auditVerdict: string;
}

interface DagHop {
  hopNumber: number;
  id: string;
  title: string;
  subtitle: string;
  status: "VERIFIED" | "FLAGGED_SKIMMING" | "DEFICIT_WARNING" | "FROZEN_TRUNCATED";
  badge: string;
  protocol: string;
  primaryValue: string;
  secondaryValue: string;
  source: string;
  destination: string;
  txHash: string;
  blockNumber: number;
  timestamp: string;
  shadowWallet?: ShadowWalletInfo | null;
  discrepancy?: DiscrepancyInfo | null;
  bankUtr?: string;
  vendorTaxId?: string;
  invoiceNo?: string;
  merkleRoot?: string;
  proofDetails: ProofDetail[];
}

interface Beneficiary {
  index: number;
  householdId: string;
  maskedName: string;
  maskedAadhaar: string;
  maskedPhone: string;
  ward: string;
  salt: string;
  leafHash: string;
  biometricTimestamp: string;
  isRedacted: boolean;
  signatureStatus: string;
}

interface MilestoneCheckpoint {
  id: string;
  name: string;
  stage: string;
  timestamp: string;
  quorum: string;
  txCount: number;
  capInr: number;
  status: "VERIFIED" | "PENDING" | "FROZEN";
  hash: string;
  tenderName: string;
  vendorName: string;
  blockNumber: number;
}

interface FundMovement {
  id: string;
  hash: string;
  displayHash: string;
  timestamp: string;
  from: string;
  to: string;
  amountInr: number;
  type: "VERIFIED_RELEASE" | "VERIFIED_DEPOSIT" | "MISUSE_ATTEMPT";
  statusBadge: string;
  isMisuse: boolean;
  reasonTag?: string;
  ocrClaimedAmountInr?: number;
  milestoneCapInr?: number;
  varianceInr?: number;
  variancePct?: number;
  elaScore?: number;
  pHashDistance?: number;
  nullifier?: string;
  blockNumber: number;
  details: string;
  auditorQuorum: string;
  contractStatus: string;
}

const GLOBAL_ROOT_CONSTANT = "0x856c30affcf0560c9a992bfbeb4f8691fd1cc00cc943390101fddcd734135370";

const VILLAGE_NAMES_OFFLINE = [
  "Sunita Patil", "Rameshwar Shinde", "Asha Jadhav", "Tukaram More",
  "Gita Gawande", "Vishnu Chavan", "Anusaya Rathod", "Kailas Deshmukh",
  "Sharda Wagh", "Baburao Kulkarni", "Meena Pawar", "Namdeo Bhosale",
  "Lata Suryavanshi", "Pandurang Gaikwad", "Suman Kale", "Dattatraya Shinde",
  "Radha Shelar", "Santosh Kadam", "Kavita Salunkhe", "Maruti Kharat"
];

function generateOfflineBeneficiaries(count = 142): Beneficiary[] {
  return Array.from({ length: count }, (_, i) => {
    const rawName = VILLAGE_NAMES_OFFLINE[i % VILLAGE_NAMES_OFFLINE.length] + ` (Cluster #${Math.floor(i / VILLAGE_NAMES_OFFLINE.length) + 1})`;
    const parts = rawName.split(" ");
    const masked = parts.map(p => p.length <= 2 ? p[0] + "*" : p[0] + "*".repeat(p.length - 2) + p[p.length - 1]).join(" ");
    const aadhaarSuffix = String((4100 + (i + 1) * 17) % 10000).padStart(4, "0");
    const phoneSuffix = String((7200 + (i + 1) * 29) % 10000).padStart(4, "0");
    const salt = `0x${((i + 1) * 0x9e3779b9).toString(16).padEnd(16, "a").slice(0, 16)}`;
    const leafHash = `0x${((i + 1) * 0x85ebca6b).toString(16).padEnd(64, "b").slice(0, 64)}`;
    return {
      index: i,
      householdId: `HH-${String(i + 1).padStart(3, "0")}`,
      maskedName: masked,
      maskedAadhaar: `XXXX-XXXX-${aadhaarSuffix}`,
      maskedPhone: `+91 98231 ${phoneSuffix}`,
      ward: "Ward 4 — Rameshwar Grampanchayat",
      salt,
      leafHash,
      biometricTimestamp: `2026-10-24 11:${String(10 + (i % 45)).padStart(2, "0")} IST`,
      isRedacted: true,
      signatureStatus: "ECDSA_VERIFIED_ON_DEVICE",
    };
  });
}

function FlowTracerInner() {
  const ledger = useLedger();
  const searchParams = useSearchParams();
  const txQuery = searchParams.get("tx");
  const tenderParam = searchParams.get("tender");
  const trancheParam = searchParams.get("tranche");
  const hashParam = searchParams.get("hash");

  const activeBlockedContext = useMemo(() => {
    if (!tenderParam || !trancheParam) return null;
    const key = `${tenderParam}-${trancheParam}`;
    return ledger.blockedTranches?.[key] || null;
  }, [tenderParam, trancheParam, ledger.blockedTranches]);

  const activeAppealContext = useMemo(() => {
    if (!tenderParam || !trancheParam) return null;
    const key = `${tenderParam}-${trancheParam}`;
    return ledger.trancheAppeals?.[key] || null;
  }, [tenderParam, trancheParam, ledger.trancheAppeals]);

  const [isSkimming, setIsSkimming] = useState<boolean>(false);
  const [selectedHop, setSelectedHop] = useState<number>(1);
  const [searchHousehold, setSearchHousehold] = useState<string>("");
  const [verifiedBeneficiary, setVerifiedBeneficiary] = useState<Beneficiary | null>(null);
  const [proofModalOpen, setProofModalOpen] = useState<boolean>(false);
  const [statementModalOpen, setStatementModalOpen] = useState<boolean>(false);

  // View Navigation: "EXPLORER" (Etherscan split cards) | "DAG" (5-Hop pipeline) | "ZK" (Beneficiary shield) | "COMBINED" (All) | "STATEMENT" (Bank Hash Ledger)
  const [activeViewTab, setActiveViewTab] = useState<"EXPLORER" | "DAG" | "ZK" | "COMBINED" | "STATEMENT">("EXPLORER");

  // Interactive Inspectors
  const [movementFilter, setMovementFilter] = useState<"ALL" | "DEPOSITS" | "DISBURSEMENTS" | "ALERTS">("ALL");
  const [selectedMovement, setSelectedMovement] = useState<FundMovement | null>(null);
  const [selectedCheckpoint, setSelectedCheckpoint] = useState<MilestoneCheckpoint | null>(null);
  const [copiedHash, setCopiedHash] = useState<string | null>(null);

  // Locate the specific donor transaction if present
  const userDonationTx = useMemo<LedgerTransaction | null>(() => {
    if (txQuery) {
      const match = ledger.recentTxs.find(
        (t) =>
          t.txHash.toLowerCase() === txQuery.toLowerCase() ||
          t.id.toLowerCase() === txQuery.toLowerCase() ||
          (t.utrNumber && t.utrNumber.toLowerCase() === txQuery.toLowerCase())
      );
      if (match) return match;
    }
    if (ledger.latestDonorTx) return ledger.latestDonorTx;
    const userTx = ledger.recentTxs.find((t) => t.id.startsWith("tx-") || t.id.startsWith("TX-") || t.id.startsWith("TND-") || t.id.startsWith("DON-") || t.id.startsWith("UPI-") || t.id.startsWith("INR-") || t.id.startsWith("USD-") || t.id.startsWith("EUR-") || t.id.startsWith("GBP-"));
    return userTx || null;
  }, [txQuery, ledger.recentTxs, ledger.latestDonorTx]);

  // Mode: "USER_DONATION" or "AGGREGATE_POOL"
  const [viewMode, setViewMode] = useState<"USER_DONATION" | "AGGREGATE_POOL">("AGGREGATE_POOL");

  // Automatically enable user donation view when a donation exists or tx query param is set
  useEffect(() => {
    if (userDonationTx) {
      setViewMode("USER_DONATION");
    }
  }, [userDonationTx]);

  const beneficiaries = useMemo(() => generateOfflineBeneficiaries(142), []);

  const handleCopy = (text: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedHash(text);
      setTimeout(() => setCopiedHash(null), 2000);
    }
  };

  // ── Two-Column Explorer Data: Left Card (Milestones) ──
  const milestoneCheckpoints = useMemo<MilestoneCheckpoint[]>(() => {
    return [
      {
        id: "TRANCHE #4-M1",
        name: "Cluster 4 Deep Borewell Drilling & PVC Casing",
        stage: "Groundwater Extraction",
        timestamp: "12 secs ago",
        quorum: "Verifier Quorum: 2/3 Approved",
        txCount: 4,
        capInr: 982872,
        status: "VERIFIED",
        hash: "0x7fa281c900e5ba3322119944aaccbb887766554433221100ffeeddccbbaa9988",
        tenderName: "Water Infrastructure (Cluster 4)",
        vendorName: "Maharashtra Borewell & PVC Supply Co.",
        blockNumber: 20491862,
      },
      {
        id: "TRANCHE #4-M2",
        name: "Solar Submersible Inverter & Pump Array",
        stage: "Renewable Power Integration",
        timestamp: "3 mins ago",
        quorum: "Verifier Quorum: 2/3 Approved",
        txCount: 3,
        capInr: 1245000,
        status: "VERIFIED",
        hash: "0x6a11bb22cc33dd44ee55ff6600112233445566778899aabbccddeeff00112233",
        tenderName: "Water Infrastructure (Cluster 4)",
        vendorName: "SunVolt Rural Electrification Pvt Ltd",
        blockNumber: 20491855,
      },
      {
        id: "TRANCHE #3-M1",
        name: "Maternal Health Center Diagnostic Imaging Core",
        stage: "Medical Equipment Installation",
        timestamp: "18 mins ago",
        quorum: "Verifier Quorum: 3/3 Approved",
        txCount: 6,
        capInr: 3366000,
        status: "VERIFIED",
        hash: "0x55aa66bb77cc88dd99ee00ff112233445566778899aabbccddeeff0011223344",
        tenderName: "Maternal Health Clinic & Emergency Care",
        vendorName: "Apex Medical Systems Ltd",
        blockNumber: 20491840,
      },
      {
        id: "TRANCHE #2-M2",
        name: "Solar Microgrid Battery Storage Vaults",
        stage: "Grid Storage Commissioning",
        timestamp: "1 hr ago",
        quorum: "Verifier Quorum: 2/3 Approved",
        txCount: 5,
        capInr: 4039200,
        status: "VERIFIED",
        hash: "0x44bb55cc66dd77ee88ff9900112233445566778899aabbccddeeff0011223344",
        tenderName: "Off-Grid Solar Microgrid for Schools",
        vendorName: "Tata Power Solar Systems",
        blockNumber: 20491812,
      },
      {
        id: "TRANCHE #1-M3",
        name: "Smart Classroom Tablets & Connectivity Hubs",
        stage: "Digital Hardware Delivery",
        timestamp: "3 hrs ago",
        quorum: "Verifier Quorum: 2/3 Approved",
        txCount: 2,
        capInr: 2692800,
        status: "VERIFIED",
        hash: "0x33cc44dd55ee66ff77aa88bb9900112233445566778899aabbccddeeff001122",
        tenderName: "Rural Digital Literacy Center",
        vendorName: "EdTech Rural Distribution Hub",
        blockNumber: 20491780,
      },
    ];
  }, []);

  // ── Two-Column Explorer Data: Right Card (Movements & Alerts) ──
  const fundMovements = useMemo<FundMovement[]>(() => {
    const list: FundMovement[] = [];

    // 1. Live Simulated Attack if active
    if (isSkimming) {
      list.push({
        id: "mov-skimming-attack",
        hash: "0xdead00334499ff118822ee33aa44bb556677889900112233445566778899aabb",
        displayHash: "0xdead00...aabb",
        timestamp: "Just now",
        from: "PurposeBoundEscrow (Zero Leakage Vault)",
        to: "Offshore Shadow Entity (0x9b31...6318)",
        amountInr: 1990679,
        type: "MISUSE_ATTEMPT",
        statusBadge: "₹19,90,679 • AUTO-FROZEN",
        isMisuse: true,
        reasonTag: "+14.8% Skimming Breached",
        ocrClaimedAmountInr: 1990679,
        milestoneCapInr: 0,
        varianceInr: 1990679,
        variancePct: 100,
        elaScore: 84.6,
        pHashDistance: 2,
        nullifier: "0xdead00334499ff118822ee33aa44bb556677889900112233445566778899aabb",
        blockNumber: 20491862,
        details: "FastAPI Forensic Vision Engine flagged an 84.6% pixel resaving anomaly and inflated bridge fee. $23,656.32 diversion halted by EVM circuit breaker.",
        auditorQuorum: "Consensus: REJECTED BY QUORUM (0/3)",
        contractStatus: "CIRCUIT BREAKER TRIPPED: ALL VAULT DISBURSEMENTS HALTED",
      });
    }

    // 2. Active User Donation (if present)
    if (userDonationTx) {
      const uInr = Math.max(84, userDonationTx.amountInr || 1000000);
      list.push({
        id: `mov-user-${userDonationTx.id}`,
        hash: userDonationTx.txHash || "0x4f70a0e2819cd7921a48c902ffaa78901234567890abcdef1234fe91cddf",
        displayHash: `${(userDonationTx.txHash || "0x4f70a0e2819cd7921a48c902ffaa78901234567890abcdef1234fe91cddf").slice(0, 10)}...${(userDonationTx.txHash || "0x4f70a0e2819cd7921a48c902ffaa78901234567890abcdef1234fe91cddf").slice(-4)}`,
        timestamp: "14 secs ago",
        from: userDonationTx.donor || "Donor (Verified Account)",
        to: `PurposeBoundEscrow (${userDonationTx.purpose || "Earmarked Purpose"})`,
        amountInr: uInr,
        type: "VERIFIED_DEPOSIT",
        statusBadge: `₹${formatInr(uInr)} • VERIFIED`,
        isMisuse: false,
        reasonTag: "Direct Multi-Rail Inflow",
        ocrClaimedAmountInr: uInr,
        milestoneCapInr: uInr,
        varianceInr: 0,
        variancePct: 0,
        elaScore: 12.4,
        pHashDistance: 0,
        nullifier: `0x${userDonationTx.txHash ? userDonationTx.txHash.slice(2, 66) : "85ebca6b9e3779b985ebca6b9e3779b985ebca6b9e3779b985ebca6b9e3779b9"}`,
        blockNumber: userDonationTx.block || 20491862,
        details: "Instant institutional inflow locked directly to PurposeBoundEscrow.sol. Zero intermediary NGO routing.",
        auditorQuorum: "Consensus: 3/3 Independent Auditors Verified",
        contractStatus: "VERIFIED & LOCKED IN PURPOSEBOUNDESCROW.SOL",
      });
    } else {
      list.push({
        id: "mov-inflow-hdfc",
        hash: "0x4f70a0e2819cd7921a48c902ffaa78901234567890abcdef1234fe91cddf",
        displayHash: "0x4f70a0...cddf",
        timestamp: "14 secs ago",
        from: "Donor HDFC Bank (•••• 4092)",
        to: "PurposeBoundEscrow (Water Infra)",
        amountInr: 1000000,
        type: "VERIFIED_DEPOSIT",
        statusBadge: "₹10,00,000 • VERIFIED",
        isMisuse: false,
        reasonTag: "Direct Multi-Rail Inflow",
        ocrClaimedAmountInr: 1000000,
        milestoneCapInr: 1000000,
        varianceInr: 0,
        variancePct: 0,
        elaScore: 12.4,
        pHashDistance: 0,
        nullifier: "0x85ebca6b9e3779b985ebca6b9e3779b985ebca6b9e3779b985ebca6b9e3779b9",
        blockNumber: 20491862,
        details: "Institutional Escrow Deposit via instant multi-rail settlement. Earmarked for Tranche #4 Borewell installation.",
        auditorQuorum: "Consensus: 3/3 Independent Auditors Verified",
        contractStatus: "VERIFIED & LOCKED IN PURPOSEBOUNDESCROW.SOL",
      });
    }

    // 3. MISUSE ATTEMPT 1: Over-Budget Attempt (+50% Over Cap)
    list.push({
      id: "mov-misuse-overbudget",
      hash: "0xbc881920ee4189acdf01234567890abcdef1234567890abcdef12345678e01a",
      displayHash: "0xbc8819...e01a",
      timestamp: "2 mins ago",
      from: "PurposeBoundEscrow.sol",
      to: "Unverified Piping Subcontractor",
      amountInr: 1500000,
      type: "MISUSE_ATTEMPT",
      statusBadge: "₹15,00,000 • AUTO-FROZEN",
      isMisuse: true,
      reasonTag: "+50% Over Cap",
      ocrClaimedAmountInr: 1500000,
      milestoneCapInr: 1000000,
      varianceInr: 500000,
      variancePct: 50.0,
      elaScore: 14.1,
      pHashDistance: 0,
      nullifier: "0xbc881920ee4189acdf01234567890abcdef1234567890abcdef12345678e01a",
      blockNumber: 20491858,
      details: "Vendor invoice OCR parsed ₹15,00,000 against a strictly approved ₹10,00,000 milestone cap. Exceeds max allocated budget by ₹5,00,000 (+50%). EVM circuit breaker reverted transaction.",
      auditorQuorum: "Consensus: REJECTED (Variance Breached)",
      contractStatus: "EVM REVERT: TRANCHE_CAP_EXCEEDED (AUTO-FROZEN)",
    });

    // 4. VERIFIED VENDOR RELEASE: Milestone 1
    list.push({
      id: "mov-vendor-release-maha",
      hash: "0x3f9e8a002b11cd88a1e4599023ffaa12bb33445566778899aabbccddeeff0011",
      displayHash: "0x3f9e8a...0011",
      timestamp: "11 mins ago",
      from: "PurposeBoundEscrow.sol",
      to: "Maharashtra Borewell & PVC (Vendor)",
      amountInr: 2692800,
      type: "VERIFIED_RELEASE",
      statusBadge: "₹26,92,800 • VERIFIED",
      isMisuse: false,
      reasonTag: "Milestone 1 Completion",
      ocrClaimedAmountInr: 2692800,
      milestoneCapInr: 2692800,
      varianceInr: 0,
      variancePct: 0,
      elaScore: 11.8,
      pHashDistance: 0,
      nullifier: "0x3f9e8a002b11cd88a1e4599023ffaa12bb33445566778899aabbccddeeff0011",
      blockNumber: 20491845,
      details: "Direct vendor settlement for Tranche #1 completion. 2/3 Auditor Quorum verified GPS borehole tags and zero-leakage Merkle tree.",
      auditorQuorum: "Consensus: 2/3 Independent Auditors Signed",
      contractStatus: "SETTLED VIA ICICI/HDFC RTGS & EVM BINDING",
    });

    // 5. MISUSE ATTEMPT 2: Duplicate Invoice Hash
    list.push({
      id: "mov-misuse-duplicate",
      hash: "0x91df44a2b901cc339811223344556677889900112233445566778899aabb77cc",
      displayHash: "0x91df44...77cc",
      timestamp: "35 mins ago",
      from: "PurposeBoundEscrow (Health Clinic)",
      to: "MedEquip Supplies Ltd.",
      amountInr: 650000,
      type: "MISUSE_ATTEMPT",
      statusBadge: "₹6,50,000 • AUTO-FROZEN",
      isMisuse: true,
      reasonTag: "Duplicate Invoice Hash",
      ocrClaimedAmountInr: 650000,
      milestoneCapInr: 650000,
      varianceInr: 0,
      variancePct: 0,
      elaScore: 68.2,
      pHashDistance: 2,
      nullifier: "0x91df44a2b901cc339811223344556677889900112233445566778899aabb77cc",
      blockNumber: 20491820,
      details: "Invoice nullifier keccak256(GSTIN|Invoice|Date|Amount) collided with a previously processed claim in Cluster 2. Replay attack blocked on-chain.",
      auditorQuorum: "Consensus: REJECTED (Duplicate Nullifier Collision)",
      contractStatus: "CIRCUIT BREAKER TRIGGERED: DUPLICATE_INVOICE_HASH",
    });

    // 6. VERIFIED DONATION INFLOW: UPI
    list.push({
      id: "mov-inflow-upi",
      hash: "0x8a9f2c11d4e8b00192f3a1c55e67d89012b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7",
      displayHash: "0x8a9f2c...c6d7",
      timestamp: "1 hr ago",
      from: "Donor UPI (ananya@okhdfcbank)",
      to: "PurposeBoundEscrow (Health Clinic)",
      amountInr: 250000,
      type: "VERIFIED_DEPOSIT",
      statusBadge: "₹2,50,000 • VERIFIED",
      isMisuse: false,
      reasonTag: "Zero Gas Relayer Inflow",
      ocrClaimedAmountInr: 250000,
      milestoneCapInr: 250000,
      varianceInr: 0,
      variancePct: 0,
      elaScore: 9.5,
      pHashDistance: 0,
      nullifier: "0x8a9f2c11d4e8b00192f3a1c55e67d89012b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7",
      blockNumber: 20491800,
      details: "UPI QR instant contribution locked directly to Maternal Health Clinic tender. 0% NGO intermediary leakage.",
      auditorQuorum: "Consensus: 3/3 Independent Auditors Verified",
      contractStatus: "VERIFIED & LOCKED IN PURPOSEBOUNDESCROW.SOL",
    });

    return list;
  }, [isSkimming, userDonationTx]);

  const filteredMovements = useMemo(() => {
    return fundMovements.filter((m) => {
      if (movementFilter === "DEPOSITS") return m.type === "VERIFIED_DEPOSIT";
      if (movementFilter === "DISBURSEMENTS") return m.type === "VERIFIED_RELEASE" && !m.isMisuse;
      if (movementFilter === "ALERTS") return m.isMisuse;
      return true;
    });
  }, [fundMovements, movementFilter]);

  // ── Existing 5-Hop DAG Data (Preserved & Enhanced) ──
  const hops: DagHop[] = useMemo(() => {
    if (viewMode === "USER_DONATION" && userDonationTx) {
      const dAmt = userDonationTx.amount;
      const dToken = userDonationTx.token;
      const dUsd = Math.max(1, userDonationTx.amountUsd || 100);
      const dInr = Math.max(84, userDonationTx.amountInr || dUsd * 84.15);
      const dHash = userDonationTx.txHash;
      const dDonor = userDonationTx.donor;
      const dPurpose = userDonationTx.purpose;
      const dTime = userDonationTx.timestamp || "Just now";

      return [
        {
          hopNumber: 1,
          id: "hop-1",
          title: "Multi-Rail Inflow",
          subtitle: `${dToken} / UPI / Bank Wire deposit in ₹ INR into Escrow`,
          status: "VERIFIED",
          badge: userDonationTx.rail === "UPI" ? "UPI INSTANT" : (userDonationTx.rail === "WIRE" || userDonationTx.rail === "BANK_TRANSFER") ? "BANK NEFT" : "INSTITUTIONAL WIRE",
          protocol: "Multi-Rail Inflow Gateway (Zero Gas UPI & EVM)",
          primaryValue: `${formatInr(dInr)} INR`,
          secondaryValue: "Cryptographic Proof Verified in Escrow",
          source: `Donor: ${dDonor}`,
          destination: "PurposeBoundEscrow 0x3Af1...56E1",
          txHash: dHash,
          blockNumber: userDonationTx.block || 20491823,
          timestamp: dTime,
          proofDetails: [
            { label: "Inflow Channel", value: userDonationTx.rail === "UPI" ? "Instant UPI QR (Zero Gas Relayer)" : (userDonationTx.rail === "WIRE" || userDonationTx.rail === "BANK_TRANSFER") ? "Bank Wire / NEFT (80G Tax ID)" : "Institutional Escrow Deposit" },
            { label: "Primary Currency", value: `${formatInr(dInr)} INR` },
            { label: "Cryptographic Settlement", value: "Verified & Locked in PurposeBoundEscrow.sol" },
            { label: "Earmarked Purpose", value: dPurpose },
          ],
        },
        {
          hopNumber: 2,
          id: "hop-2",
          title: "On-Chain Escrow Lock",
          subtitle: "PurposeBoundEscrow.sol Cap Allocation & Vendor Binding",
          status: "VERIFIED",
          badge: "ESCROW ALLOCATION",
          protocol: "PurposeBoundEscrow.sol (Polygon Amoy / Base Sepolia)",
          primaryValue: `${formatInr(dInr)} Cap Locked`,
          secondaryValue: "Directly locked to Tender; 0% direct NGO withdrawal",
          source: "PurposeBoundEscrow 0x3Af1...56E1",
          destination: "Vendor Tender Cap Sub-Registry",
          txHash: `0x${dHash.slice(2, 34)}cd88a1e4599023ffaa12bb334455`,
          blockNumber: (userDonationTx.block || 20491823) + 7,
          timestamp: dTime,
          proofDetails: [
            { label: "Smart Contract Lock", value: "PurposeBoundEscrow.sol Post-Deposit Usage Lock" },
            { label: "Direct NGO Withdrawal", value: "STRICTLY BLOCKED BY EVM (Zero-Leakage Vault)" },
            { label: "Milestone Drip Rule", value: "20% / 30% / 30% / 20% Drip against verified bills" },
            { label: "Vendor Binding", value: "Payouts locked to verified vendor addresses only" },
          ],
        },
        {
          hopNumber: 3,
          id: "hop-3",
          title: "Forensic Gatekeeper",
          subtitle: isSkimming ? "Tampered Invoice Detected (+14.8% Padding Breached)" : "ELA + pHash + OCR Invoice Verification",
          status: isSkimming ? "FLAGGED_SKIMMING" : "VERIFIED",
          badge: isSkimming ? "ELA BREACH FLAGGED" : "FORENSIC GATEKEEPER",
          protocol: "FastAPI Forensic Vision Engine (ELA & pHash)",
          primaryValue: isSkimming
            ? "ELA Anomaly: 84.6% (FORGED)"
            : "ELA Score: 12.4% (CLEAN)",
          secondaryValue: isSkimming
            ? `DEFICIT: -₹${(dInr * 0.148).toLocaleString("en-IN", { maximumFractionDigits: 0 })} SIPHONED`
            : "Perceptual Hash & Semantic Nullifier Novel",
          source: "Vendor Invoice Ingestion",
          destination: isSkimming ? "Offshore Shadow Wallet (0x9b31...6318)" : "PurposeBoundEscrow Gatekeeper",
          txHash: isSkimming
            ? "0xdead00334499ff118822ee33aa44bb556677889900112233445566778899aabb"
            : `0x${dHash.slice(2, 28)}1234567890abcdef1234567890abcdef1234fe91`,
          blockNumber: (userDonationTx.block || 20491823) + 39,
          timestamp: dTime,
          shadowWallet: isSkimming
            ? {
                address: "0x9b318C82B0058b76D63E666C2c502b4e8996318",
                label: "Undeclared Cayman Shadow Entity",
                siphonedUsdc: +(dUsd * 0.148).toFixed(2),
                siphonedInr: +(dInr * 0.148).toFixed(2),
                siphonedPct: 14.8,
                txHash: "0xdead0033...8899aabb",
                destinationBank: "Cayman Offshore Branch",
              }
            : null,
          proofDetails: [
            { label: "Error Level Analysis", value: isSkimming ? "84.6% Anomaly (High-frequency pixel resaving)" : "12.4% (Within <15.0% Clean Threshold)" },
            { label: "Perceptual Hash (pHash)", value: isSkimming ? "Hamming Distance: 2 (Duplicate Clone Detected)" : "Hamming Distance: 0 (Unique Novel Receipt)" },
            { label: "Semantic Nullifier", value: isSkimming ? "Collision with prior claims (Replay Alert)" : "keccak256(GSTIN|Invoice|Date|Amount) Novel" },
          ],
        },
        {
          hopNumber: 4,
          id: "hop-4",
          title: "Quorum & Circuit Breaker",
          subtitle: isSkimming ? "Autonomous Circuit Breaker Tripped! Escrow Frozen" : "2/3 Verifier Consensus • Zero Variance Check",
          status: isSkimming ? "DEFICIT_WARNING" : "VERIFIED",
          badge: isSkimming ? "CIRCUIT BREAKER TRIPPED" : "QUORUM 2/3 REACHED",
          protocol: "Consensus Quorum Node Network (Zero Variance)",
          primaryValue: isSkimming
            ? "ESCROW AUTO-FROZEN"
            : "Consensus Signed (2/3)",
          secondaryValue: isSkimming
            ? `DEFICIT: ₹${(dInr * 0.148).toLocaleString("en-IN", { maximumFractionDigits: 0 })} SIPHONED`
            : "Variance vs Bank Statement: ₹0 (Zero-Delta)",
          source: "Verifier Node Network",
          destination: isSkimming ? "Emergency Freezable Vault" : "Amoy/Base Execution Engine",
          txHash: `0x${dHash.slice(2, 30)}aabbccddeeff00112233445566778899aabbccddeeff`,
          blockNumber: 58190212,
          timestamp: dTime,
          proofDetails: [
            { label: "Auditor Quorum", value: isSkimming ? "REJECTED (Forensic Discrepancy Flagged)" : "2 of 3 Independent Auditors Signed" },
            { label: "Statement Variance", value: isSkimming ? `₹${(dInr * 0.148).toLocaleString("en-IN", { maximumFractionDigits: 0 })} Unexplained Delta` : "₹0.00 Variance (Clean Reconciliation)" },
            { label: "Circuit Breaker State", value: isSkimming ? "TRIPPED: ALL VAULT DISBURSEMENTS HALTED" : "ARMED & ACTIVE (Zero Breaches)" },
          ],
        },
        {
          hopNumber: 5,
          id: "hop-5",
          title: "Direct Vendor Settlement",
          subtitle: isSkimming ? "Disbursement Blocked by Smart Contract" : "Payout Released to Locked Vendor + Salted Merkle Proof",
          status: isSkimming ? "FROZEN_TRUNCATED" : "VERIFIED",
          badge: isSkimming ? "PAYOUT BLOCKED" : "DIRECT VENDOR SETTLEMENT",
          protocol: "Direct Vendor Settlement (ICICI/HDFC NEFT & Escrow)",
          primaryValue: isSkimming
            ? "₹0.00 Released (BLOCKED)"
            : `₹${(dInr * 0.20).toLocaleString("en-IN", { maximumFractionDigits: 0 })} Released`,
          secondaryValue: isSkimming
            ? "Halted before vendor disbursement"
            : `Direct to Locked Vendor + ~${Math.max(2, Math.round(dUsd / 20))} Households in Ward 4`,
          source: "PurposeBoundEscrow (Zero NGO Intermediary)",
          destination: isSkimming ? "BLOCKED ON-CHAIN" : "Maharashtra Borewell Supply Co.",
          txHash: `0x${dHash.slice(2, 26)}00112233445566778899aabbccddeeff00`,
          blockNumber: 58190340,
          timestamp: dTime,
          vendorTaxId: "GSTIN-27WATER9988Z",
          merkleRoot: GLOBAL_ROOT_CONSTANT,
          proofDetails: [
            { label: "Locked Winning Vendor", value: "Maharashtra Borewell & PVC (0x27WATER9988Z)" },
            { label: "Vendor Bank Settle ID", value: "ICICI-VPA-SETTLE-MH9988" },
            { label: "Tangible Aid Impact", value: `${Math.max(1, Math.round(dUsd / 50))} Solar Submersible Pumps Installed` },
            { label: "Physical GPS Ward", value: "19.8762° N, 75.3433° E (Ward 4)" },
            { label: "PII Leaked", value: "0 Bytes (142 Households Salted Merkle Tree)" },
          ],
        },
      ];
    }

    // Default canonical aggregate pool
    return [
      {
        hopNumber: 1,
        id: "hop-1",
        title: "Multi-Rail Inflow",
        subtitle: "UPI / Bank / Crypto Deposit in ₹ INR into Escrow",
        status: "VERIFIED",
        badge: "MULTI-RAIL INFLOW",
        protocol: "Instant UPI / NEFT Banking / EVM Gateway",
        primaryValue: "₹1,34,64,000 INR",
        secondaryValue: "₹1,34,64,000 Total Institutional Inflow (Zero Leakage)",
        source: "Institutional Donors (HDFC / ICICI / Pranav Sharma)",
        destination: "PurposeBoundEscrow.sol 0x3Af1...56E1",
        txHash: "0x8a9f2c11d4e8b00192f3a1c55e67d89012b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7",
        blockNumber: 20491823,
        timestamp: "2026-10-24 10:15:00 UTC",
        proofDetails: [
          { label: "Inflow Rails", value: "Instant UPI QR (Zero Gas), NEFT/RTGS Bank Settlement, Institutional Wire" },
          { label: "Earmarked Purpose", value: "Water Infrastructure (Cluster 4)" },
          { label: "Deposit Value", value: "₹1,34,64,000 INR (100% Locked to Tender Caps)" },
          { label: "Milestones Committed", value: "4 Tranches (20/30/30/20 Drip)" },
        ],
      },
      {
        hopNumber: 2,
        id: "hop-2",
        title: "On-Chain Escrow Lock",
        subtitle: "PurposeBoundEscrow.sol Cap Allocation & Vendor Binding",
        status: "VERIFIED",
        badge: "PURPOSE-BOUND ESCROW",
        protocol: "PurposeBoundEscrow.sol (Base Sepolia / Polygon Amoy)",
        primaryValue: "₹1,34,64,000 INR Cap Locked",
        secondaryValue: "4 Tenders Bound • Zero NGO Direct Withdrawal",
        source: "PurposeBoundEscrow 0x3Af1...56E1",
        destination: "Vendor Tender Cap Sub-Registry",
        txHash: "0x3f9e8a002b11cd88a1e4599023ffaa12bb33445566778899aabbccddeeff0011",
        blockNumber: 20491830,
        timestamp: "2026-10-24 10:22:15 UTC",
        proofDetails: [
          { label: "Tender Cap Registry", value: "4 Active Tenders Bound On-Chain" },
          { label: "Direct NGO Withdrawal", value: "STRICTLY BLOCKED BY EVM (Zero-Leakage Vault)" },
          { label: "Milestone Release Rule", value: "20% / 30% / 30% / 20% Drip against verified bills" },
          { label: "Vendor Binding", value: "Payouts restricted to winning vendor addresses" },
        ],
      },
      {
        hopNumber: 3,
        id: "hop-3",
        title: "Forensic Gatekeeper",
        subtitle: isSkimming ? "Tampered Invoice Detected (+14.8% Padding Breached)" : "ELA + pHash + OCR Invoice Verification",
        status: isSkimming ? "FLAGGED_SKIMMING" : "VERIFIED",
        badge: isSkimming ? "ELA BREACH FLAGGED" : "FORENSIC GATEKEEPER",
        protocol: "FastAPI Forensic Vision Engine (ELA & pHash)",
        primaryValue: isSkimming ? "ELA Anomaly: 84.6% (FORGED)" : "ELA Score: 12.4% (CLEAN)",
        secondaryValue: isSkimming ? "DEFICIT: ₹19,90,679.33 SIPHONED" : "Pixel Anomaly Score: 12.4% (Threshold <15%)",
        source: "Vendor Invoice Ingestion",
        destination: isSkimming ? "Offshore Shadow Wallet (0x9b31...6318)" : "Base Sepolia Escrow Gatekeeper",
        txHash: isSkimming
          ? "0xdead00334499ff118822ee33aa44bb556677889900112233445566778899aabb"
          : "0x77ba9012cd34567890abcdef1234567890abcdef1234567890abcdef1234fe91",
        blockNumber: 20491862,
        timestamp: "2026-10-25 09:41:05 UTC",
        shadowWallet: isSkimming
          ? {
              address: "0x9b318C82B0058b76D63E666C2c502b4e8996318",
              label: "Undeclared Cayman Shadow Entity",
              siphonedUsdc: 23656.32,
              siphonedInr: 1990679.33,
              siphonedPct: 14.8,
              txHash: "0xdead0033...8899aabb",
              destinationBank: "Cayman Offshore Branch",
            }
          : null,
        proofDetails: [
          { label: "Error Level Analysis", value: isSkimming ? "84.6% Anomaly (High-frequency pixel resaving)" : "12.4% (Within <15.0% Clean Threshold)" },
          { label: "Semantic Nullifier", value: isSkimming ? "Collision with prior claims (Replay Alert)" : "keccak256(GSTIN|Invoice|Date|Amount) Novel" },
          { label: "Forensic Discrepancy", value: isSkimming ? "CRITICAL: ₹19,90,679 Siphoned to Shadow Wallet!" : "Zero Skimming Detected" },
        ],
      },
      {
        hopNumber: 4,
        id: "hop-4",
        title: "Quorum & Circuit Breaker",
        subtitle: isSkimming ? "Autonomous Circuit Breaker Tripped! Escrow Frozen" : "2/3 Verifier Consensus • Zero Variance Check",
        status: isSkimming ? "DEFICIT_WARNING" : "VERIFIED",
        badge: isSkimming ? "CIRCUIT BREAKER TRIPPED" : "QUORUM 2/3 REACHED",
        protocol: "Consensus Quorum Node Network (Zero Variance)",
        primaryValue: isSkimming ? "ESCROW AUTO-FROZEN" : "Consensus Signed (2/3)",
        secondaryValue: isSkimming ? "DEFICIT: ₹19,90,679.33 SIPHONED" : "Variance vs Bank Statement: ₹0 (Zero-Delta)",
        source: "Verifier Node Network",
        destination: isSkimming ? "Emergency Freezable Vault" : "Amoy/Base Execution Engine",
        txHash: "0xfa112233445566778899aabbccddeeff00112233445566778899aabbccddeeff",
        blockNumber: 58190212,
        timestamp: "2026-10-25 10:15:30 IST",
        proofDetails: [
          { label: "Auditor Quorum", value: isSkimming ? "REJECTED (Forensic Discrepancy Flagged)" : "2 of 3 Independent Auditors Signed" },
          { label: "Statement Variance", value: isSkimming ? "₹19,90,679.33 Unexplained Delta ([FLAGGED])" : "₹0.00 Variance (Clean Reconciliation)" },
          { label: "Circuit Breaker State", value: isSkimming ? "TRIPPED: ALL VAULT DISBURSEMENTS HALTED" : "ARMED & ACTIVE (Zero Breaches)" },
        ],
      },
      {
        hopNumber: 5,
        id: "hop-5",
        title: "Direct Vendor Settlement",
        subtitle: isSkimming ? "Disbursement Blocked by Smart Contract" : "Payout Released to Locked Vendor + Salted Merkle Proof",
        status: isSkimming ? "FROZEN_TRUNCATED" : "VERIFIED",
        badge: isSkimming ? "PAYOUT BLOCKED" : "DIRECT VENDOR SETTLEMENT",
        protocol: "Direct Vendor Settlement (ICICI/HDFC NEFT & Escrow)",
        primaryValue: isSkimming ? "₹0.00 Released (BLOCKED)" : "₹26,92,800.00 INR (Tranche 1 Released)",
        secondaryValue: isSkimming ? "Halted before vendor disbursement" : "Direct to Winning Vendor + 142 Households",
        source: "PurposeBoundEscrow (Zero NGO Intermediary)",
        destination: isSkimming ? "BLOCKED ON-CHAIN" : "Maharashtra Borewell & PVC Supply Co.",
        txHash: "0x112233445566778899aabbccddeeff00112233445566778899aabbccddeeff00",
        blockNumber: 58190340,
        timestamp: "2026-10-25 11:45:00 IST",
        vendorTaxId: "GSTIN-27WATER9988Z",
        merkleRoot: GLOBAL_ROOT_CONSTANT,
        proofDetails: [
          { label: "Locked Winning Vendor", value: "Maharashtra Borewell & PVC Supply Co. (0x27WATER9988Z)" },
          { label: "Vendor Bank Settle ID", value: "ICICI-VPA-SETTLE-MH9988" },
          { label: "Bank Transfer UTR", value: "UTR-HDFC-20261025-00918234" },
          { label: "Physical GPS Coordinates", value: "19.8762° N, 75.3433° E (Ward 4)" },
          { label: "PII Leaked", value: "0 Bytes (142 Households Salted Merkle Tree)" },
        ],
      },
    ];
  }, [viewMode, userDonationTx, isSkimming]);

  const activeHopData = hops[selectedHop - 1] || hops[0];

  const filteredBeneficiaries = beneficiaries.filter(
    (b) =>
      b.householdId.toLowerCase().includes(searchHousehold.toLowerCase()) ||
      b.maskedName.toLowerCase().includes(searchHousehold.toLowerCase()) ||
      b.maskedAadhaar.includes(searchHousehold)
  );

  const handleVerify = (b: Beneficiary) => {
    setVerifiedBeneficiary(b);
    setProofModalOpen(true);
  };

  return (
    <div className="w-full bg-dot-pattern min-h-screen text-black pb-16">
      <div className="w-full px-4 sm:px-6 lg:px-8 pt-5 sm:pt-8 flex flex-col gap-5 sm:gap-6">
        
        {/* Header Section */}
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="inline-flex items-center gap-2 bg-white border-2 border-black px-3 py-1.5 rounded-lg shadow-brutal-sm w-fit max-w-full">
              <span className={`w-2.5 h-2.5 rounded-full border border-black shrink-0 ${ledger.activeRole === "DONOR" ? "bg-emerald-500" : "bg-primary animate-pulse"}`} />
              <span className="font-heading font-black text-[10px] sm:text-xs uppercase tracking-tight truncate">
                {ledger.activeRole === "DONOR"
                  ? "PUBLIC DONOR AUDIT // LIVE ESCROW EXPLORER & 5-STAGE FOLLOW-THE-MONEY DAG"
                  : "NGO OPERATIONS // ESCROW SETTLEMENT RECONCILIATION & FORENSIC AUDITING"}
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <Link
                href={
                  tenderParam
                    ? `/projects?tender=${tenderParam}&view=TESTBED${trancheParam ? `&tranche=${trancheParam}` : ""}`
                    : "/projects?view=TESTBED"
                }
                className="btn-brutal bg-white hover:bg-neutral-100 text-black font-heading font-black text-xs px-3 py-1.5 rounded-lg border-2 border-black uppercase flex items-center gap-1.5 shadow-brutal-2xs"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{ledger.isNgoView ? "Projects & Proofs" : "Projects & Tranches"}</span>
              </Link>

              <Link
                href={hashParam ? `/transactions?hash=${encodeURIComponent(hashParam)}` : "/transactions"}
                className="btn-brutal bg-white hover:bg-neutral-100 text-black font-heading font-black text-xs px-3 py-1.5 rounded-lg border-2 border-black uppercase flex items-center gap-1.5 shadow-brutal-2xs"
              >
                <Hash className="w-3.5 h-3.5" />
                <span>Hashes &amp; Alerts</span>
              </Link>

              <Link
                href="/reconciliation"
                className="btn-brutal bg-white hover:bg-neutral-100 text-black font-heading font-black text-xs px-3 py-1.5 rounded-lg border-2 border-black uppercase hidden sm:flex items-center gap-1.5 shadow-brutal-2xs"
              >
                <Scale className="w-3.5 h-3.5" />
                <span>Audit PDF</span>
              </Link>

              <button
                onClick={() => setStatementModalOpen(true)}
                className="btn-brutal bg-primary hover:bg-yellow-400 text-black font-heading font-black text-xs px-3.5 py-1.5 rounded-lg border-2 border-black uppercase flex items-center gap-1.5 shadow-brutal-xs"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>BANK HASH STATEMENT</span>
              </button>

              <button
                onClick={ledger.toggleRole}
                className="btn-brutal bg-white hover:bg-sage text-black font-heading font-black text-xs px-3.5 py-1.5 rounded-lg border-2 border-black uppercase flex items-center gap-1.5"
              >
                <span>PORTAL: {ledger.activeRole === "DONOR" ? "DONOR VIEW (ACTIVE)" : "NGO OPERATIONS (ACTIVE)"}</span>
                <span className="text-[10px] opacity-70">SWITCH ⇄</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-baseline justify-between gap-4">
            <h1 className="font-heading font-black text-2xl sm:text-4xl md:text-6xl uppercase tracking-tighter text-black">
              LIVE FUND FLOW
            </h1>
            <p className="font-mono text-xs sm:text-sm text-black/70 max-w-xl">
              Real-time Escrow Ledger Explorer & 5-Stage Verification DAG. Trace multi-rail inflows, milestone caps, and instant visual alerts for any caught misuse.
            </p>
          </div>
        </div>

        {/* ── CONTEXTUAL ROUTE HANDOFF BANNER (WHEN LINKED FROM PROJECTS / DASHBOARD / TRANSACTIONS) ── */}
        {(tenderParam || trancheParam || hashParam) && (() => {
          const isAppealPendingCtx =
            activeAppealContext?.status === "APPEAL_PENDING" ||
            activeAppealContext?.status === "PENDING_DONOR_REVIEW";
          const bannerTone = activeBlockedContext
            ? isAppealPendingCtx
              ? "border-blue-700 bg-blue-50"
              : "border-red-700 bg-red-50"
            : "border-amber-600 bg-amber-50";
          return (
          <div className={`card-brutal p-4 rounded-xl border-2 shadow-brutal-sm flex flex-wrap items-center justify-between gap-3 font-mono text-xs ${bannerTone}`}>
            <div className="flex flex-col gap-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="bg-charcoal text-primary px-2 py-0.5 rounded border border-black font-black text-[10px] uppercase">
                  FILTERED ESCROW CONTEXT
                </span>
                {tenderParam && (
                  <span className="px-2 py-0.5 rounded border border-black bg-white font-black text-[10px] uppercase">
                    TENDER #{tenderParam}
                  </span>
                )}
                {trancheParam && (
                  <span className="px-2 py-0.5 rounded border border-black bg-white font-black text-[10px] uppercase">
                    TRANCHE #{trancheParam}
                  </span>
                )}
                {activeBlockedContext && (
                  <span
                    className={`px-2 py-0.5 rounded border font-black text-[10px] uppercase ${
                      isAppealPendingCtx
                        ? SEMANTIC_BADGE_CLASSES.APPEAL_REVIEW
                        : SEMANTIC_BADGE_CLASSES.BLOCKED_ALERT
                    }`}
                  >
                    {isAppealPendingCtx ? "APPEAL_PENDING" : "FROZEN"} · ₹
                    {(activeBlockedContext.frozenAmount || activeBlockedContext.blockedAmount || 0).toLocaleString("en-IN")}
                  </span>
                )}
              </div>
              {hashParam && (
                <span className="text-[11px] font-bold text-black/80 truncate max-w-2xl">
                  Linked Hash: <span className="font-black text-black">{hashParam}</span>
                </span>
              )}
              {activeBlockedContext?.blockReason && (
                <span className="text-[11px] text-red-900 font-semibold">
                  Hold Reason: {activeBlockedContext.blockReason}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={
                  tenderParam
                    ? `/projects?tender=${tenderParam}&view=TESTBED${trancheParam ? `&tranche=${trancheParam}` : ""}`
                    : "/projects?view=TESTBED"
                }
                className={`btn-brutal px-3 py-1.5 rounded-lg border-2 font-heading font-black text-[11px] uppercase inline-flex items-center gap-1 shadow-brutal-2xs ${
                  activeBlockedContext
                    ? SEMANTIC_BUTTON_CLASSES.APPEAL_REVIEW
                    : SEMANTIC_BUTTON_CLASSES.ACTIVE_ESCROW
                }`}
              >
                <FolderKanban className="w-3.5 h-3.5" />
                <span>
                  {ledger.isNgoView
                    ? activeBlockedContext
                      ? isAppealPendingCtx
                        ? "View Pending Appeal"
                        : "Open Tranche & REPORT Appeal"
                      : "Manage Tranche Proof"
                    : activeBlockedContext
                    ? "Review & Unfreeze Tranche"
                    : "Inspect Tender Tranches"}
                </span>
              </Link>
              <Link
                href={hashParam ? `/transactions?hash=${encodeURIComponent(hashParam)}` : "/transactions"}
                className="btn-brutal px-3 py-1.5 rounded-lg border-2 border-black bg-white hover:bg-neutral-100 text-black font-heading font-black text-[11px] uppercase inline-flex items-center gap-1 shadow-brutal-2xs"
              >
                <Hash className="w-3.5 h-3.5" />
                <span>Verify Hash</span>
              </Link>
              <Link
                href="/flow-tracer"
                className="px-2.5 py-1.5 rounded-lg border border-black bg-white/80 hover:bg-white text-black font-bold text-[10px] uppercase"
              >
                Reset Context
              </Link>
            </div>
          </div>
          );
        })()}

        {/* ── USER CONTRIBUTION LIVE TRACER BANNER (WHEN ACTIVE) ── */}
        {userDonationTx && (
          <div className="card-brutal-yellow p-5 rounded-2xl flex flex-col gap-3 border-2 border-black shadow-brutal animate-in fade-in slide-in-from-top-3 duration-300">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b-2 border-black">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-lg bg-charcoal text-primary flex items-center justify-center font-heading font-black text-sm border-2 border-black">
                  ✓
                </span>
                <div>
                  <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-black/70">
                    Live Contributor Stream Detected
                  </div>
                  <h2 className="font-heading font-black text-xl sm:text-2xl uppercase tracking-tight text-black">
                    TRACING CONTRIBUTION: {formatInr(userDonationTx.amountInr || 1000000)}
                  </h2>
                </div>
              </div>

              {/* View Mode Toggle Buttons */}
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setViewMode("USER_DONATION")}
                  className={`btn-brutal text-xs font-heading font-black px-3.5 py-1.5 rounded-lg uppercase tracking-tight transition-all ${
                    viewMode === "USER_DONATION"
                      ? "bg-charcoal text-white shadow-brutal-sm"
                      : "bg-white text-black hover:bg-sage"
                  }`}
                >
                  TRACE YOUR CONTRIBUTION ({formatInr(userDonationTx.amountInr || 1000000)})
                </button>
                <button
                  onClick={() => setViewMode("AGGREGATE_POOL")}
                  className={`btn-brutal text-xs font-heading font-black px-3.5 py-1.5 rounded-lg uppercase tracking-tight transition-all ${
                    viewMode === "AGGREGATE_POOL"
                      ? "bg-charcoal text-white shadow-brutal-sm"
                      : "bg-white text-black hover:bg-sage"
                  }`}
                >
                  AGGREGATE ₹1.34 CR POOL
                </button>
              </div>
            </div>

            {/* Donation Quick Meta Bar */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs font-mono">
              <div className="bg-white border-2 border-black p-2.5 rounded-lg shadow-brutal-sm">
                <span className="text-[10px] text-black/60 font-bold uppercase">Settled INR Amount:</span>
                <div className="font-black text-black">
                  {formatInr(userDonationTx.amountInr || 1000000)}
                </div>
              </div>

              <div className="bg-white border-2 border-black p-2.5 rounded-lg shadow-brutal-sm">
                <span className="text-[10px] text-black/60 font-bold uppercase">Inflow Rail:</span>
                <div className="font-black text-black">
                  {userDonationTx.rail || "Instant UPI / Bank Wire"}
                </div>
              </div>

              <div className="bg-white border-2 border-black p-2.5 rounded-lg shadow-brutal-sm">
                <span className="text-[10px] text-black/60 font-bold uppercase">Earmarked Purpose:</span>
                <div className="font-bold text-black truncate">{userDonationTx.purpose || "Water Infrastructure"}</div>
              </div>

              <div className="bg-white border-2 border-black p-2.5 rounded-lg shadow-brutal-sm">
                <span className="text-[10px] text-black/60 font-bold uppercase">Transaction Hash / UTR:</span>
                <div className="font-bold text-black truncate">{userDonationTx.txHash || userDonationTx.utrNumber || "0x4f70...cddf"}</div>
              </div>
            </div>
          </div>
        )}

        {/* ── Top Attack Toggle & Oracle Price Bar ────────────── */}
        <div className="flex flex-wrap items-center justify-between gap-4 bg-white border-2 border-black rounded-xl p-4 shadow-brutal-sm">
          {/* Skimming Toggle Button */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                const next = !isSkimming;
                setIsSkimming(next);
                if (next) {
                  ledger.freezeEscrow("14.8% Bridge Slippage Skimming Discrepancy Flagged. ₹19,90,679 diverted to shadow wallet.");
                } else {
                  ledger.unfreezeEscrow();
                }
              }}
              className={`btn-brutal text-xs font-heading font-black px-4 py-2 rounded-lg flex items-center gap-2 uppercase tracking-tight ${
                isSkimming ? "bg-brutal-red text-white" : "bg-sage text-black"
              }`}
            >
              <AlertTriangle className="w-4 h-4" />
              <span>{isSkimming ? "SIMULATING SKIMMING ATTACK (ACTIVE)" : "SIMULATE 14.8% BRIDGE SKIMMING"}</span>
            </button>

            <span className="text-xs font-mono font-bold text-black/60 hidden sm:inline">
              {isSkimming ? "[FLAGGED] Slippage diverted into offshore shadow wallet" : "[VERIFIED] Normal operation within 0.10% tolerance"}
            </span>
          </div>

          {/* Live Price Oracle Pills */}
          <div className="flex items-center gap-2 font-mono text-xs font-bold flex-wrap">
            <div className="bg-primary/20 border-2 border-black px-2.5 py-1 rounded">
              USDC: <span className="font-black">$1.0001</span>
            </div>
            <div className="bg-primary/20 border-2 border-black px-2.5 py-1 rounded">
              RBI USD/INR: <span className="font-black">₹84.15</span>
            </div>
            <div className="bg-emerald-50 border-2 border-black px-2.5 py-1 rounded text-emerald-900">
              LEDGER: <span className="font-black">₹1,34,64,000 INR (100%)</span>
            </div>
          </div>
        </div>

        {/* ── View Switcher Navigation Tabs ─────────────────── */}
        <div className="flex items-center justify-between flex-wrap gap-3 pb-1">
          <div className="inline-flex items-center gap-1.5 p-1 bg-white border-2 border-black rounded-xl shadow-brutal-sm">
            <button
              onClick={() => setActiveViewTab("EXPLORER")}
              className={`px-3.5 py-1.5 rounded-lg font-heading font-black text-xs uppercase tracking-tight flex items-center gap-2 transition-all ${
                activeViewTab === "EXPLORER"
                  ? "bg-charcoal text-white shadow-brutal-xs"
                  : "text-black hover:bg-sage/40"
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>ESCROW LEDGER EXPLORER</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded font-mono bg-emerald-400 text-black font-extrabold">LIVE</span>
            </button>

            <button
              onClick={() => setActiveViewTab("DAG")}
              className={`px-3.5 py-1.5 rounded-lg font-heading font-black text-xs uppercase tracking-tight flex items-center gap-2 transition-all ${
                activeViewTab === "DAG"
                  ? "bg-charcoal text-white shadow-brutal-xs"
                  : "text-black hover:bg-sage/40"
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>5-STAGE PIPELINE DAG</span>
            </button>

            <button
              onClick={() => setActiveViewTab("ZK")}
              className={`px-3.5 py-1.5 rounded-lg font-heading font-black text-xs uppercase tracking-tight flex items-center gap-2 transition-all ${
                activeViewTab === "ZK"
                  ? "bg-charcoal text-white shadow-brutal-xs"
                  : "text-black hover:bg-sage/40"
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>ZK BENEFICIARY SHIELD</span>
            </button>

            <button
              onClick={() => setActiveViewTab("STATEMENT")}
              className={`px-3.5 py-1.5 rounded-lg font-heading font-black text-xs uppercase tracking-tight flex items-center gap-2 transition-all ${
                activeViewTab === "STATEMENT"
                  ? "bg-charcoal text-white shadow-brutal-xs"
                  : "text-black hover:bg-sage/40"
              }`}
            >
              <FileText className="w-3.5 h-3.5 text-primary" />
              <span>BANK HASH STATEMENT</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded font-mono bg-yellow-400 text-black font-extrabold">PDF</span>
            </button>

            <button
              onClick={() => setActiveViewTab("COMBINED")}
              className={`px-3 py-1.5 rounded-lg font-heading font-black text-xs uppercase tracking-tight flex items-center gap-1.5 transition-all ${
                activeViewTab === "COMBINED"
                  ? "bg-charcoal text-white shadow-brutal-xs"
                  : "text-black/70 hover:bg-sage/40"
              }`}
            >
              <span>SHOW ALL</span>
            </button>

            <Link
              href="/transactions"
              className="px-3.5 py-1.5 rounded-lg font-heading font-black text-xs uppercase tracking-tight flex items-center gap-1.5 transition-all bg-primary hover:bg-black hover:text-white text-black border-2 border-black shadow-brutal-2xs"
            >
              <Hash className="w-3.5 h-3.5" />
              <span>LIVE HASHING WINDOW →</span>
            </Link>
          </div>

          <div className="flex items-center gap-2 font-mono text-[11px] font-bold">
            <span className="flex items-center gap-1.5 bg-white border-2 border-black px-2.5 py-1 rounded-lg shadow-brutal-xs">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>CONSENSUS: 2/3 ORACLE QUORUM</span>
            </span>
            <span className="hidden sm:inline bg-white border-2 border-black px-2.5 py-1 rounded-lg shadow-brutal-xs text-black/70">
              NETWORK: BASE SEPOLIA & POLYGON AMOY
            </span>
          </div>
        </div>

        {/* ── DEDICATED BANK HASH STATEMENT & PDF SECTION (WHEN SELECTED) ── */}
        {activeViewTab === "STATEMENT" && (
          <div className="w-full animate-in fade-in duration-200">
            <BankHashLedgerModal
              isOpen={true}
              onClose={() => setActiveViewTab("EXPLORER")}
              embedded={true}
            />
          </div>
        )}

        {/* ── TWO-COLUMN ESCROW LEDGER EXPLORER (ETHERSCAN-STYLE SPLIT CARDS) ── */}
        {(activeViewTab === "EXPLORER" || activeViewTab === "COMBINED") && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 animate-in fade-in duration-200">
            
            {/* Left Card: LATEST MILESTONE CHECKPOINTS */}
            <div className="card-brutal p-5 rounded-2xl flex flex-col justify-between bg-white border-2 border-black shadow-brutal min-h-[460px]">
              <div>
                {/* Header */}
                <div className="flex items-center justify-between pb-3.5 border-b-2 border-black">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-charcoal text-primary border-2 border-black flex items-center justify-center shadow-brutal-xs">
                      <Box className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="font-heading font-black text-base sm:text-lg text-black uppercase tracking-tight">
                        LATEST MILESTONE CHECKPOINTS
                      </h2>
                      <p className="font-mono text-[10px] text-black/60">
                        Verified Tranche Releases & Verifier Quorum State
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] font-extrabold bg-sage px-2.5 py-1 rounded border border-black">
                    5 CHECKPOINTS
                  </span>
                </div>

                {/* Row list */}
                <div className="divide-y-2 divide-black/10 mt-1">
                  {milestoneCheckpoints.map((cp) => (
                    <div
                      key={cp.id}
                      onClick={() => setSelectedCheckpoint(cp)}
                      className="py-3 px-2 flex items-center justify-between gap-3 hover:bg-primary/10 transition-colors cursor-pointer rounded-lg group"
                    >
                      {/* Left: Icon + ID + timestamp */}
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-primary/20 border-2 border-black flex items-center justify-center shrink-0 group-hover:bg-primary transition-colors">
                          <Box className="w-4 h-4 text-black" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-heading font-black text-xs uppercase tracking-tight text-black group-hover:underline">
                              {cp.id}
                            </span>
                            <span className="text-[10px] font-mono text-black/50">
                              {cp.timestamp}
                            </span>
                          </div>
                          <div className="text-[11px] font-mono text-black/70 truncate max-w-[190px] sm:max-w-[250px]">
                            {cp.name}
                          </div>
                        </div>
                      </div>

                      {/* Middle / Right: Quorum & INR Cap Badge */}
                      <div className="flex items-center gap-2.5 shrink-0">
                        <div className="text-right hidden sm:block">
                          <div className="text-[10px] font-mono font-bold text-black/80">
                            {cp.quorum}
                          </div>
                          <div className="text-[10px] font-mono text-black/50">
                            {cp.txCount} txns • {cp.stage}
                          </div>
                        </div>

                        <span className={`font-mono font-black text-[9px] px-1.5 py-0.5 rounded border uppercase hidden md:inline ${SEMANTIC_SOFT_BADGE_CLASSES.VERIFIED_FLOW}`}>
                          {cp.status}
                        </span>

                        <div className="font-mono font-black text-xs bg-emerald-50 border-2 border-emerald-700 px-2.5 py-1 rounded-lg shadow-brutal-xs text-emerald-950 whitespace-nowrap">
                          {formatInr(cp.capInr)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Footer */}
              <div className="pt-3 border-t-2 border-black mt-2 flex items-center justify-between text-xs font-mono">
                <span className="text-black/60 font-bold text-[11px]">
                  ALL MILESTONES GOVERNED BY PURPOSEBOUNDESCROW.SOL
                </span>
                <button
                  onClick={() => setActiveViewTab("DAG")}
                  className="font-heading font-black text-[11px] text-black hover:underline uppercase flex items-center gap-1"
                >
                  <span>INSPECT 5-HOP DAG</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Right Card: LATEST FUND MOVEMENTS & MISUSE ALERTS */}
            <div className="card-brutal p-5 rounded-2xl flex flex-col justify-between bg-white border-2 border-black shadow-brutal min-h-[460px]">
              <div>
                {/* Header */}
                <div className="flex flex-col gap-3 pb-3.5 border-b-2 border-black">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-charcoal text-primary border-2 border-black flex items-center justify-center shadow-brutal-xs">
                        <Activity className="w-4 h-4" />
                      </div>
                      <div>
                        <h2 className="font-heading font-black text-base sm:text-lg text-black uppercase tracking-tight">
                          LATEST FUND MOVEMENTS & MISUSE ALERTS
                        </h2>
                        <p className="font-mono text-[10px] text-black/60">
                          Real-Time Escrow Inflow, Outflow &amp; Circuit Breaker Triggers
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-[11px] font-extrabold flex items-center gap-1.5 bg-white border border-black px-2 py-0.5 rounded">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                      <span>LIVE EVENT FEED</span>
                    </span>
                  </div>

                  {/* Tactile Filter Pills */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {(["ALL", "DEPOSITS", "DISBURSEMENTS", "ALERTS"] as const).map((filter) => (
                      <button
                        key={filter}
                        type="button"
                        onClick={() => setMovementFilter(filter)}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-black border-2 border-black transition-all cursor-pointer ${
                          movementFilter === filter
                            ? "bg-black text-white shadow-brutal-2xs"
                            : "bg-white text-black hover:bg-primary shadow-none"
                        }`}
                      >
                        {filter === "ALL" ? "ALL EVENTS" : filter === "ALERTS" ? "FROZEN / ALERTS" : filter}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Row list */}
                <div className="divide-y-2 divide-black/10 mt-1">
                  {filteredMovements.map((m) => (
                    <div
                      key={m.id}
                      onClick={() => setSelectedMovement(m)}
                      className={`py-3 px-2 flex items-center justify-between gap-3 transition-all cursor-pointer rounded-xl group hover:-translate-y-0.5 hover:shadow-brutal-xs ${
                        m.isMisuse ? "hover:bg-red-50" : "hover:bg-primary/20"
                      }`}
                    >
                      {/* Left: Document icon + Truncated Hash + Timestamp */}
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-lg border-2 border-black flex items-center justify-center shrink-0 transition-colors ${
                            m.isMisuse
                              ? "bg-brutal-red text-white"
                              : "bg-sage/40 text-black group-hover:bg-sage"
                          }`}
                        >
                          {m.isMisuse ? (
                            <AlertOctagon className="w-4 h-4 text-white" />
                          ) : (
                            <FileText className="w-4 h-4 text-black" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-xs text-black group-hover:underline">
                              {m.displayHash}
                            </span>
                            <span className="text-[10px] font-mono text-black/50">
                              {m.timestamp}
                            </span>
                          </div>
                          <div className="text-[11px] font-mono text-black/70 truncate max-w-[170px] sm:max-w-[230px]">
                            From: <span className="font-semibold text-black">{m.from}</span> → To: <span className="font-semibold text-black">{m.to}</span>
                          </div>
                        </div>
                      </div>

                      {/* Right: Badge (Verified pill vs High-contrast red misuse badge) */}
                      <div className="flex flex-col items-end gap-0.5 shrink-0">
                        {m.isMisuse ? (
                          <div className="flex flex-col items-end">
                            <span className={`font-mono font-black text-xs border-2 border-black px-2.5 py-1 rounded-lg shadow-brutal-xs whitespace-nowrap animate-pulse ${SEMANTIC_BADGE_CLASSES.BLOCKED_ALERT}`}>
                              {formatInr(m.amountInr)} • AUTO-FROZEN
                            </span>
                            {m.reasonTag && (
                              <span className="text-[10px] font-mono font-extrabold text-red-700 tracking-tight mt-0.5">
                                ⚠️ {m.reasonTag}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className={`font-mono font-black text-xs border-2 px-2.5 py-1 rounded-lg shadow-brutal-xs whitespace-nowrap flex items-center gap-1.5 ${SEMANTIC_SOFT_BADGE_CLASSES.VERIFIED_FLOW}`}>
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                            <span>
                              {formatInr(m.amountInr)} •{" "}
                              {m.type === "VERIFIED_DEPOSIT" ? "DEPOSIT VERIFIED" : "DISBURSED"}
                            </span>
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Footer */}
              <div className="pt-3 border-t-2 border-black mt-2 flex items-center justify-between text-xs font-mono">
                <span className="text-black/60 font-bold text-[11px]">
                  CLICK ANY ROW FOR FORENSIC & OCR BREAKDOWN
                </span>
                <div className="flex items-center gap-1.5 font-bold text-[11px] text-black">
                  <ShieldAlert className="w-3.5 h-3.5 text-brutal-red" />
                  <span>MISUSE DETECTED: {fundMovements.filter(f => f.isMisuse).length} ATTEMPTS BLOCKED</span>
                </div>
              </div>
            </div>

          </div>
        )}

        {/* ── 5-HOP HORIZONTAL PIPELINE DAG ─────────────────── */}
        {(activeViewTab === "DAG" || activeViewTab === "COMBINED") && (
          <div className="flex flex-col gap-6 animate-in fade-in duration-200">
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <h2 className="font-heading font-black text-xl text-black uppercase tracking-tight">
                  5-STAGE CANONICAL FLOW PIPELINE {viewMode === "USER_DONATION" ? "(LIVE DONOR ROUTE)" : "(AGGREGATE ESCROW POOL)"}
                </h2>
                <span className="text-xs font-mono font-bold text-black/60">
                  CLICK ANY HOP TO INSPECT PROOFS
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
                {hops.map((hop, idx) => {
                  const isSelected = selectedHop === hop.hopNumber;
                  const isFlagged =
                    hop.status === "FLAGGED_SKIMMING" ||
                    hop.status === "DEFICIT_WARNING" ||
                    hop.status === "FROZEN_TRUNCATED";
                  const isEscrowVaultHop = !isFlagged && (hop.hopNumber === 2 || hop.hopNumber === 4);

                  return (
                    <div key={hop.id} className="relative flex flex-col">
                      {idx < hops.length - 1 && (
                        <div
                          className={`hidden md:flex items-center justify-center absolute -right-3 top-1/2 -translate-y-1/2 z-10 w-5 h-5 rounded-full border-2 border-black text-[10px] font-black shadow-brutal-2xs ${
                            isFlagged
                              ? "bg-red-700 text-white"
                              : isEscrowVaultHop
                              ? "bg-amber-300 text-black"
                              : "bg-emerald-300 text-emerald-950"
                          }`}
                          aria-hidden="true"
                        >
                          →
                        </div>
                      )}
                      <div
                        onClick={() => setSelectedHop(hop.hopNumber)}
                        className={`h-full border-2 border-black rounded-xl p-4 flex flex-col justify-between gap-3 cursor-pointer transition-all shadow-brutal-sm hover:translate-x-[2px] hover:translate-y-[2px] ${
                          isFlagged
                            ? "bg-brutal-red text-white"
                            : isSelected
                            ? isEscrowVaultHop
                              ? "bg-amber-200 text-black"
                              : "bg-emerald-100 text-emerald-950"
                            : isEscrowVaultHop
                            ? "bg-amber-50/70 text-black"
                            : "bg-emerald-50/60 text-black"
                        }`}
                      >
                        <div className="flex items-center justify-between text-[10px] font-mono font-bold">
                          <span className="bg-charcoal text-white px-2 py-0.5 rounded border border-black">
                            HOP 0{hop.hopNumber}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded border font-extrabold ${
                              isFlagged
                                ? "bg-white text-brutal-red border-black"
                                : isEscrowVaultHop
                                ? SEMANTIC_BADGE_CLASSES.ACTIVE_ESCROW
                                : SEMANTIC_BADGE_CLASSES.VERIFIED_FLOW
                            }`}
                          >
                            {hop.badge}
                          </span>
                        </div>

                        <div className="flex flex-col gap-1">
                          <div className="font-heading font-black text-sm uppercase leading-tight">
                            {hop.title}
                          </div>
                          <div className="font-heading font-black text-lg pt-1">
                            {hop.primaryValue}
                          </div>
                          <div className="font-mono text-[11px] opacity-80 leading-tight">
                            {hop.secondaryValue}
                          </div>
                        </div>

                        <div className="border-t border-black/20 pt-2 flex items-center justify-between text-[10px] font-mono font-bold">
                          <span>{isSelected ? "● SELECTED" : "CLICK TO VIEW"}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Active Hop Detail Card */}
            <div className="card-brutal p-6 rounded-2xl flex flex-col gap-5">
              <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b-2 border-black">
                <div className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded bg-charcoal text-white font-heading font-black text-sm flex items-center justify-center border-2 border-black shadow-brutal-sm">
                    0{activeHopData.hopNumber}
                  </span>
                  <div>
                    <h3 className="font-heading font-black text-2xl uppercase tracking-tight text-black">
                      {activeHopData.title}
                    </h3>
                    <p className="font-mono text-xs text-black/60">
                      Protocol: {activeHopData.protocol}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="bg-sage text-black font-mono font-bold text-xs px-3 py-1 rounded border border-black">
                    Block #{activeHopData.blockNumber}
                  </span>
                  <span className="bg-primary text-black font-mono font-bold text-xs px-3 py-1 rounded border border-black">
                    {activeHopData.timestamp}
                  </span>
                </div>
              </div>

              {/* Skimming Shadow Wallet Callout if Flagged */}
              {activeHopData.shadowWallet && (
                <div className="border-2 border-black rounded-xl p-4 bg-brutal-red text-white flex flex-col gap-2 shadow-brutal-sm">
                  <div className="font-heading font-black text-lg uppercase flex items-center gap-2">
                    <ShieldAlert className="w-5 h-5 text-white" />
                    <span>FORENSIC DISCREPANCY: 14.8% SLIPPAGE SIPHONED</span>
                  </div>
                  <p className="font-mono text-xs leading-relaxed text-white/95">
                    The protocol reported an inflated bridge fee. Chainlink L2 Gas Oracle proved true gas was negligible.
                    The remaining <span className="font-extrabold bg-white text-brutal-red px-1 rounded">₹{activeHopData.shadowWallet.siphonedInr.toLocaleString()} INR (${activeHopData.shadowWallet.siphonedUsdc.toLocaleString()} USDC)</span> was
                    diverted into undeclared shadow wallet: <span className="underline font-bold">{activeHopData.shadowWallet.address}</span>.
                  </p>
                </div>
              )}

              {/* Proof Details Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {activeHopData.proofDetails.map((detail, idx) => (
                  <div key={idx} className="border-2 border-black rounded-xl p-3.5 bg-primary/10 flex flex-col gap-1 shadow-brutal-sm">
                    <span className="text-[10px] font-mono font-bold text-black/60 uppercase">{detail.label}</span>
                    <span className="font-mono text-xs font-black text-black">{detail.value}</span>
                  </div>
                ))}
              </div>

              <div className="bg-white border-2 border-black rounded-xl p-3 flex items-center justify-between text-xs font-mono font-bold truncate">
                <span className="text-black/60">TRANSACTION HASH:</span>
                <span className="text-black truncate max-w-xl">{activeHopData.txHash}</span>
              </div>
            </div>
          </div>
        )}

        {/* ── 142-HOUSEHOLD ZK BENEFICIARY PRIVACY SHIELD ─────── */}
        {(activeViewTab === "ZK" || activeViewTab === "COMBINED") && (
          <div className="card-brutal p-6 rounded-2xl flex flex-col gap-5 animate-in fade-in duration-200">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b-2 border-black">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 bg-sage border-2 border-black rounded-lg flex items-center justify-center shadow-brutal-sm">
                  <ShieldCheck className="w-5 h-5 text-black" />
                </div>
                <div>
                  <h3 className="font-heading font-black text-xl sm:text-2xl text-black uppercase tracking-tight">
                    ZK BENEFICIARY PRIVACY SHIELD (142 HOUSEHOLDS)
                  </h3>
                  <p className="font-mono text-xs text-black/60">
                    Ward 4, Rameshwar Grampanchayat • 100% Salted Merkle Tree • 0 Bytes PII Leaked
                  </p>
                </div>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-black/50" />
                <input
                  type="text"
                  value={searchHousehold}
                  onChange={(e) => setSearchHousehold(e.target.value)}
                  placeholder="Search Household ID, masked name..."
                  className="pl-8 pr-3 py-1.5 rounded-lg border-2 border-black text-xs font-mono bg-white focus:outline-none"
                />
              </div>
            </div>

            {/* Searchable Table */}
            <div className="border-2 border-black rounded-xl overflow-x-auto no-scrollbar bg-white shadow-brutal-sm">
              <table className="w-full text-left font-mono text-xs border-collapse">
                <thead className="bg-primary/20 border-b-2 border-black text-[11px] font-heading font-black uppercase">
                  <tr>
                    <th className="p-3">ID</th>
                    <th className="p-3">Masked Name</th>
                    <th className="p-3">Aadhaar (Redacted)</th>
                    <th className="p-3">GPS Ward</th>
                    <th className="p-3">Salted Leaf Hash</th>
                    <th className="p-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y-2 divide-black">
                  {filteredBeneficiaries.slice(0, 10).map((b) => (
                    <tr key={b.index} className="hover:bg-primary/10">
                      <td className="p-3 font-bold">{b.householdId}</td>
                      <td className="p-3 font-bold text-black">{b.maskedName}</td>
                      <td className="p-3">{b.maskedAadhaar}</td>
                      <td className="p-3">{b.ward}</td>
                      <td className="p-3 truncate max-w-[160px] text-black/70">{b.leafHash}</td>
                      <td className="p-3">
                        <button
                          onClick={() => handleVerify(b)}
                          className="btn-brutal bg-white hover:bg-sage text-black font-heading font-black text-[10px] px-2.5 py-1 rounded uppercase tracking-tight"
                        >
                          VERIFY MERKLE INCLUSION
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between text-xs font-mono text-black/70 pt-1">
              <span>Showing 10 of 142 rural households in Ward 4</span>
              <span className="font-bold">On-Chain Root: {GLOBAL_ROOT_CONSTANT.slice(0, 22)}...</span>
            </div>
          </div>
        )}

      </div>

      {/* ── INTERACTIVE HASH & MOVEMENT DETAIL MODAL ────────── */}
      {selectedMovement && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="card-brutal-lg max-w-2xl w-full p-6 rounded-2xl flex flex-col gap-4 bg-white border-2 border-black shadow-brutal animate-in fade-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto no-scrollbar">
            
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b-2 border-black">
              <div className="flex items-center gap-2.5">
                <div className={`w-9 h-9 rounded-lg border-2 border-black flex items-center justify-center ${
                  selectedMovement.isMisuse ? "bg-brutal-red text-white" : "bg-emerald-500 text-white"
                }`}>
                  {selectedMovement.isMisuse ? <ShieldAlert className="w-5 h-5" /> : <ShieldCheck className="w-5 h-5" />}
                </div>
                <div>
                  <h3 className="font-heading font-black text-lg sm:text-xl uppercase tracking-tight text-black">
                    {selectedMovement.isMisuse ? "INTERCEPTED MISUSE ALERT // CIRCUIT BREAKER" : "ESCROW TRANSACTION FORENSIC INSPECTOR"}
                  </h3>
                  <p className="font-mono text-xs text-black/60">
                    FastAPI Forensic Record • MongoDB Atlas Synced • PurposeBoundEscrow.sol Spec
                  </p>
                </div>
              </div>

              <button
                onClick={() => setSelectedMovement(null)}
                className="w-8 h-8 rounded-lg bg-charcoal text-white font-mono text-sm font-black flex items-center justify-center border-2 border-black hover:bg-black transition-colors"
              >
                ✕
              </button>
            </div>

            {/* Immutable Hash Box */}
            <div className="bg-primary/10 border-2 border-black p-3.5 rounded-xl flex flex-col gap-2 shadow-brutal-xs">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="font-mono font-bold text-[10px] text-black/60 uppercase">
                  IMMUTABLE TRANSACTION / RECEIPT HASH (BYTES32)
                </span>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] font-black bg-charcoal text-white px-2 py-0.5 rounded border border-black">
                    BLOCK #{selectedMovement.blockNumber}
                  </span>
                  <span className="font-mono text-[10px] font-black bg-white text-emerald-800 px-2 py-0.5 rounded border border-black">
                    IMMUTABLE • CANNOT BE ERASED
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 bg-white border border-black p-2 rounded-lg font-mono text-xs">
                <span className="truncate font-bold text-black select-all">
                  {selectedMovement.hash}
                </span>
                <button
                  onClick={() => handleCopy(selectedMovement.hash)}
                  className="btn-brutal bg-sage hover:bg-white text-black px-2.5 py-1 rounded text-[10px] font-heading font-black flex items-center gap-1 shrink-0"
                >
                  {copiedHash === selectedMovement.hash ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-700" />
                      <span>COPIED!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>COPY</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Routing & Transfer Flow */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono text-xs">
              <div className="bg-white border-2 border-black p-3 rounded-xl shadow-brutal-xs">
                <span className="text-[10px] text-black/50 font-bold uppercase">From (Source Entity):</span>
                <div className="font-black text-black mt-0.5 truncate">{selectedMovement.from}</div>
              </div>
              <div className="bg-white border-2 border-black p-3 rounded-xl shadow-brutal-xs">
                <span className="text-[10px] text-black/50 font-bold uppercase">To (Destination / Tender):</span>
                <div className="font-black text-black mt-0.5 truncate">{selectedMovement.to}</div>
              </div>
            </div>

            {/* OCR vs Milestone Cap Breakdown */}
            <div className="border-2 border-black rounded-xl p-4 bg-white shadow-brutal-xs flex flex-col gap-3">
              <div className="flex items-center justify-between border-b border-black/10 pb-2">
                <span className="font-heading font-black text-xs uppercase tracking-tight text-black">
                  FORENSIC OCR & CAP COMPLIANCE BREAKDOWN
                </span>
                <span className={`font-mono text-[11px] font-black px-2 py-0.5 rounded border border-black ${
                  selectedMovement.isMisuse ? "bg-brutal-red text-white" : "bg-emerald-100 text-emerald-900"
                }`}>
                  {selectedMovement.statusBadge}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs">
                <div className="bg-sage/20 border border-black p-2 rounded">
                  <span className="text-[10px] text-black/60 font-bold block">INVOICE / AMOUNT:</span>
                  <span className="font-black text-black">{formatInr(selectedMovement.ocrClaimedAmountInr || selectedMovement.amountInr)}</span>
                </div>
                <div className="bg-sage/20 border border-black p-2 rounded">
                  <span className="text-[10px] text-black/60 font-bold block">AUTHORIZED CAP:</span>
                  <span className="font-black text-black">{formatInr(selectedMovement.milestoneCapInr || selectedMovement.amountInr)}</span>
                </div>
                <div className="bg-sage/20 border border-black p-2 rounded">
                  <span className="text-[10px] text-black/60 font-bold block">VARIANCE / DELTA:</span>
                  <span className={`font-black ${selectedMovement.isMisuse ? "text-brutal-red font-black" : "text-black"}`}>
                    {selectedMovement.varianceInr && selectedMovement.varianceInr > 0
                      ? `+${formatInr(selectedMovement.varianceInr)} (+${selectedMovement.variancePct}%)`
                      : "₹0.00 (Zero-Delta)"}
                  </span>
                </div>
                <div className="bg-sage/20 border border-black p-2 rounded">
                  <span className="text-[10px] text-black/60 font-bold block">FORENSIC ELA:</span>
                  <span className={`font-black ${(selectedMovement.elaScore || 0) > 20 ? "text-brutal-red" : "text-emerald-700"}`}>
                    {selectedMovement.elaScore ? `${selectedMovement.elaScore}%` : "12.4% (Clean)"}
                  </span>
                </div>
              </div>

              <div className="font-mono text-[11px] bg-primary/10 border border-black p-2.5 rounded-lg text-black/90 leading-relaxed">
                <span className="font-bold">Audit Description: </span>
                {selectedMovement.details}
              </div>
            </div>

            {/* Consensus & On-Chain State */}
            <div className={`border-2 border-black rounded-xl p-3 flex items-center justify-between text-xs font-mono font-bold ${
              selectedMovement.isMisuse ? "bg-red-50 text-red-900" : "bg-emerald-50 text-emerald-900"
            }`}>
              <div className="flex items-center gap-2">
                {selectedMovement.isMisuse ? (
                  <AlertOctagon className="w-4 h-4 text-brutal-red shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                )}
                <span>{selectedMovement.contractStatus}</span>
              </div>
              <span className="text-[10px] bg-white border border-black px-2 py-0.5 rounded text-black shrink-0">
                {selectedMovement.auditorQuorum}
              </span>
            </div>

            {/* Close Button */}
            <button
              onClick={() => setSelectedMovement(null)}
              className="btn-brutal bg-charcoal text-white font-heading font-black text-xs py-2.5 rounded-lg uppercase tracking-tight mt-1"
            >
              CLOSE INSPECTOR WINDOW
            </button>
          </div>
        </div>
      )}

      {/* ── INTERACTIVE CHECKPOINT DETAIL MODAL ──────────────── */}
      {selectedCheckpoint && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="card-brutal-lg max-w-xl w-full p-6 rounded-2xl flex flex-col gap-4 bg-white border-2 border-black shadow-brutal animate-in fade-in zoom-in-95 duration-200">
            
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b-2 border-black">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-charcoal text-primary border-2 border-black flex items-center justify-center">
                  <Box className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-heading font-black text-lg sm:text-xl uppercase tracking-tight text-black">
                    CHECKPOINT {selectedCheckpoint.id}
                  </h3>
                  <p className="font-mono text-xs text-black/60">
                    {selectedCheckpoint.name}
                  </p>
                </div>
              </div>

              <button
                onClick={() => setSelectedCheckpoint(null)}
                className="w-8 h-8 rounded-lg bg-charcoal text-white font-mono text-sm font-black flex items-center justify-center border-2 border-black hover:bg-black transition-colors"
              >
                ✕
              </button>
            </div>

            {/* Checkpoint Meta */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono text-xs">
              <div className="bg-primary/10 border-2 border-black p-3 rounded-xl shadow-brutal-xs">
                <span className="text-[10px] text-black/50 font-bold uppercase">Authorized Tranche Cap:</span>
                <div className="font-heading font-black text-lg text-black mt-0.5">
                  {formatInr(selectedCheckpoint.capInr)}
                </div>
              </div>
              <div className="bg-sage/20 border-2 border-black p-3 rounded-xl shadow-brutal-xs">
                <span className="text-[10px] text-black/50 font-bold uppercase">Verifier Consensus:</span>
                <div className="font-black text-emerald-800 text-sm mt-0.5">
                  {selectedCheckpoint.quorum}
                </div>
              </div>
            </div>

            <div className="bg-white border-2 border-black p-3 rounded-xl font-mono text-xs flex flex-col gap-1.5 shadow-brutal-xs">
              <div className="flex justify-between">
                <span className="text-black/60 font-bold">Bound Tender:</span>
                <span className="font-black text-black">{selectedCheckpoint.tenderName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-black/60 font-bold">Designated Vendor:</span>
                <span className="font-black text-black">{selectedCheckpoint.vendorName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-black/60 font-bold">Settlement Block:</span>
                <span className="font-bold text-black">Block #{selectedCheckpoint.blockNumber}</span>
              </div>
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1 pt-1 border-t border-black/10">
                <span className="text-black/60 font-bold shrink-0">Immutable Root:</span>
                <span className="font-bold text-black break-all sm:truncate sm:max-w-[240px]">{selectedCheckpoint.hash}</span>
              </div>
            </div>

            <div className="border-2 border-black rounded-lg p-3 bg-emerald-50 font-mono text-xs text-emerald-950 leading-relaxed">
              ✓ <span className="font-bold">Cryptographically Verified (Hybrid Architecture):</span> 100% of funds for this milestone are tracked against the tender cap in MongoDB Atlas, verified via FastAPI SHA-256 / <code className="font-mono">bytes32</code> proof checks, and bound to <code className="font-mono">PurposeBoundEscrow.sol</code> release rules.
            </div>

            <button
              onClick={() => setSelectedCheckpoint(null)}
              className="btn-brutal bg-charcoal text-white font-heading font-black text-xs py-2.5 rounded-lg uppercase tracking-tight"
            >
              CLOSE CHECKPOINT WINDOW
            </button>
          </div>
        </div>
      )}

      {/* ── Interactive Proof Verification Modal ───────────── */}
      {proofModalOpen && verifiedBeneficiary && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="card-brutal-lg max-w-xl w-full p-6 rounded-2xl flex flex-col gap-4 bg-white">
            <div className="flex items-center justify-between pb-3 border-b-2 border-black">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-brutal-green" />
                <h4 className="font-heading font-black text-lg text-black uppercase">
                  MERKLE INCLUSION PROOF VERIFIED
                </h4>
              </div>
              <button
                onClick={() => setProofModalOpen(false)}
                className="font-mono text-sm font-bold px-2 py-1 bg-charcoal text-white rounded border border-black"
              >
                ✕
              </button>
            </div>

            <div className="flex flex-col gap-2 font-mono text-xs">
              <div className="p-2.5 rounded bg-sage/30 border border-black flex justify-between">
                <span className="text-black/60 font-bold">Household ID:</span>
                <span className="font-extrabold text-black">{verifiedBeneficiary.householdId}</span>
              </div>
              <div className="p-2.5 rounded bg-sage/30 border border-black flex justify-between">
                <span className="text-black/60 font-bold">Masked Beneficiary:</span>
                <span className="font-extrabold text-black">{verifiedBeneficiary.maskedName}</span>
              </div>
              <div className="p-2.5 rounded bg-white border border-black flex justify-between">
                <span className="text-black/60 font-bold">Salted Leaf:</span>
                <span className="truncate max-w-xs">{verifiedBeneficiary.leafHash}</span>
              </div>
              <div className="p-2.5 rounded bg-white border border-black flex justify-between">
                <span className="text-black/60 font-bold">On-Chain Root:</span>
                <span className="truncate max-w-xs">{GLOBAL_ROOT_CONSTANT}</span>
              </div>
            </div>

            <div className="border-2 border-black rounded-lg p-3 bg-primary/20 font-mono text-xs text-black leading-relaxed">
              ✓ <span className="font-bold">Cryptographic assertion satisfied:</span> Recomputed sibling path mathematically equates to on-chain Merkle root with <span className="font-extrabold underline">ZERO bytes of sensitive PII exposed</span>.
            </div>

            <button
              onClick={() => setProofModalOpen(false)}
              className="btn-brutal bg-charcoal text-white font-heading font-black text-xs py-2.5 rounded-lg uppercase tracking-tight"
            >
              CLOSE VERIFICATION WINDOW
            </button>
          </div>
        </div>
      )}

      {/* ── Bank Hash Ledger Statement Modal Window ── */}
      <BankHashLedgerModal
        isOpen={statementModalOpen}
        onClose={() => setStatementModalOpen(false)}
      />
    </div>
  );
}

export default function FlowTracerPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-dot-pattern flex items-center justify-center font-mono font-bold text-sm">
          INITIALIZING FLOW TRACER DAG...
        </div>
      }
    >
      <FlowTracerInner />
    </Suspense>
  );
}
