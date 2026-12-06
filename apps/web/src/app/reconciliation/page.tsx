"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useLedger } from "@/context/ledger-context";
import { useEscrowContract } from "@/lib/contracts/useEscrowContract";
import { TENDER_VENDOR_ENTITIES } from "@/lib/contracts/escrowAbi";
import { formatInr, ethToInr } from "@/lib/currency";
import { verifierFetch } from "@/lib/api-sync";
import { ForensicDocumentAuditor } from "@/components/ForensicDocumentAuditor";
import { ForensicVerdictCard, resolveForensicVerdictState } from "@/components/ForensicVerdictCard";
import {
  Scale,
  FileText,
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  ExternalLink,
  Copy,
  Check,
  Search,
  RefreshCw,
  Eye,
  HeartHandshake,
  ArrowRight,
  ArrowLeft,
  Coins,
  Lock,
  Unlock,
  Upload,
  FileSearch,
  CheckCircle2,
  ScanLine,
  Sliders,
  Activity,
  FolderKanban,
} from "lucide-react";
import TrancheMilestoneTestbed from "@/components/TrancheMilestoneTestbed";
import { OcrWorkVerificationPanel } from "@/components/OcrWorkVerificationPanel";

interface ReconciliationItem {
  id: string;
  itemNumber: string;
  title: string;
  claimedAmountInr: number;
  claimedAmountFormatted: string;
  claimedVendor: string;
  claimedCategory: string;
  pdfSource: string;
  pdfPage: number;
  
  // On-Chain Reality
  chainTitle: string;
  chainAmountInr: number;
  chainAmountFormatted: string;
  chainVendor: string;
  txHash: string;
  nullifier: string;
  chainStatus: "SETTLED" | "BLOCKED_ON_CHAIN" | "NOT_FOUND";
  
  // Discrepancy details
  hasDiscrepancy: boolean;
  discrepancyType: "INFLATION" | "CATEGORY_MISAPPROPRIATION" | "PHANTOM_INVOICE" | "NONE";
  deltaInr: number;
  diffHighlightText: string;
  auditExplanation: string;
  severity: "CRITICAL" | "HIGH" | "CLEAN";
}

const RECONCILIATION_ITEMS: ReconciliationItem[] = [
  {
    id: "REC-402",
    itemNumber: "#402",
    title: "Expense Item #402: Borewell Deepening & Handpump Assembly",
    claimedAmountInr: 150000,
    claimedAmountFormatted: "₹1,50,000 INR",
    claimedVendor: "Vidarbha Water Works & Drilling Pvt Ltd",
    claimedCategory: "Water Infrastructure",
    pdfSource: "Vidarbha_Water_Project_Annual_Report_2026.pdf",
    pdfPage: 14,
    chainTitle: "Smart Contract Settlement: Tranche 2 Payout",
    chainAmountInr: 120000,
    chainAmountFormatted: "₹1,20,000 INR",
    chainVendor: "Vidarbha Water Works (GSTIN-27VWW002Z)",
    txHash: "0x5e19f2bb0088aa9911cc22dd33445566778899aabbccddeeff00112233445566",
    nullifier: "0x88c2901f2a4b77d1e2f3a4b5c6d7e8f901a2b3c4d5e6f708192a3b4c5d6e33e2",
    chainStatus: "SETTLED",
    hasDiscrepancy: true,
    discrepancyType: "INFLATION",
    deltaInr: 30000,
    diffHighlightText: "Reported ₹1,50,000 vs. Chain Recorded ₹1,20,000 ([OVER-REPORTING FLAGGED] +₹30,000 Unexplained Delta)",
    auditExplanation:
      "The NGO's public PDF claims ₹1,50,000 was disbursed for borewell deepening. However, the cryptographic settlement on Base Sepolia and banking webhook strictly records ₹1,20,000. The +₹30,000 difference is an unbacked, padded margin.",
    severity: "CRITICAL",
  },
  {
    id: "REC-403",
    itemNumber: "#403",
    title: "Expense Item #403: VIP Stakeholder Banquet Catering",
    claimedAmountInr: 385000,
    claimedAmountFormatted: "₹3,85,000 INR",
    claimedVendor: "Apex Luxury Catering & Hospitality Events",
    claimedCategory: "Water Infrastructure (Disguised in PDF text)",
    pdfSource: "Vidarbha_Water_Project_Annual_Report_2026.pdf",
    pdfPage: 19,
    chainTitle: "On-Chain Smart Contract Rejection",
    chainAmountInr: 0,
    chainAmountFormatted: "₹0.00 INR (Blocked by EVM)",
    chainVendor: "Apex Luxury Catering (Flagged Off-Category)",
    txHash: "0xf079ed0044b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f708192a3b4c5d6e7f8899",
    nullifier: "0x88c7901f...33e7 (Earmark Violation Nullifier)",
    chainStatus: "BLOCKED_ON_CHAIN",
    hasDiscrepancy: true,
    discrepancyType: "CATEGORY_MISAPPROPRIATION",
    deltaInr: 385000,
    diffHighlightText: "Published report mentions 'VIP Stakeholder Banquet Catering' under Earmark 'Water Infrastructure' ([OFF-CATEGORY MISAPPROPRIATION DETECTED & BLOCKED])",
    auditExplanation:
      "PurposeBoundEscrow.sol enforces that keccak256(category) must equal keccak256('Water Infrastructure'). The NGO published ₹3,85,000 of luxury hotel catering in their donor PDF, but the smart contract mathematically blocked payout on-chain.",
    severity: "CRITICAL",
  },
  {
    id: "REC-404",
    itemNumber: "#404",
    title: "Expense Item #404: Administrative Travel & Luxury Fuel Stipend",
    claimedAmountInr: 85000,
    claimedAmountFormatted: "₹85,000 INR",
    claimedVendor: "Nagpur Elite Chauffeur Fleet Services",
    claimedCategory: "Project Field Operations",
    pdfSource: "Vidarbha_Water_Project_Annual_Report_2026.pdf",
    pdfPage: 23,
    chainTitle: "Zero Matching Blockchain Settlement",
    chainAmountInr: 0,
    chainAmountFormatted: "NOT FOUND IN LEDGER",
    chainVendor: "Unregistered Entity",
    txHash: "0x0000000000000000000000000000000000000000000000000000000000000000",
    nullifier: "NONE",
    chainStatus: "NOT_FOUND",
    hasDiscrepancy: true,
    discrepancyType: "PHANTOM_INVOICE",
    deltaInr: 85000,
    diffHighlightText: "Reported expense has ZERO matching transactions in PurposeBoundEscrow or partner banking webhooks ([PHANTOM INVOICE DETECTED])",
    auditExplanation:
      "The NGO published an ₹85,000 travel expense in its annual PDF. Zero on-chain proof exists, and no matching UTR was recorded. This is a fabricated phantom expense.",
    severity: "CRITICAL",
  },
];

interface StatementFreshness {
  lastStatementUploadDate: string;
  reportingPeriod: string;
  daysElapsed: number;
  thresholdDays: number;
  isOverdue: boolean;
  stalenessLevel: string;
  warningBadge: string;
  statementFilename: string;
}

function ReconciliationContent() {
  const searchParams = useSearchParams();
  const ledger = useLedger();
  const { activeRole, toggleRole, tranches, releaseTranche, isNgoView } = ledger;
  const {
    tenders,
    vaultBalanceEth,
    isFrozen: isContractFrozen,
    emergencyFreezeContract,
    unfreezeContract,
    verifyAndReleaseTrancheOnChain,
    isPending: isContractPending,
  } = useEscrowContract();

  const isFrozen = isContractFrozen || ledger.escrowStatus === "FROZEN";

  // Active Workspace Sub-Tab
  const [workspaceTab, setWorkspaceTab] = useState<"FORENSICS" | "RECONCILIATION" | "TRANCHE_TESTBED">("FORENSICS");

  useEffect(() => {
    const tabParam = searchParams.get("tab")?.toUpperCase();
    if (tabParam === "RECONCILIATION" || tabParam === "TRANCHE_TESTBED" || tabParam === "FORENSICS") {
      setWorkspaceTab(tabParam);
    }
  }, [searchParams]);

  // Reconciliation Table State
  const [filter, setFilter] = useState<string>("ALL");
  const [search, setSearch] = useState<string>("");

  // Bank Statement Freshness State
  const [statementFreshness, setStatementFreshness] = useState<StatementFreshness>({
    lastStatementUploadDate: "2026-09-14T09:30:00Z",
    reportingPeriod: "Q3 2026 (July 1 - September 14, 2026)",
    daysElapsed: 42,
    thresholdDays: 30,
    isOverdue: true,
    stalenessLevel: "OVERDUE",
    warningBadge: "Statement Overdue: 42 days since last upload",
    statementFilename: "ICICI_Corporate_Escrow_Statement_Q3_2026.pdf",
  });

  // Forensic Document Verification & Deep Inspection State
  const [selectedReceiptIndex, setSelectedReceiptIndex] = useState<number>(0);
  const [showForensicScanner, setShowForensicScanner] = useState<boolean>(false);

  // Baseline verified & flagged forensic receipts for inspection
  const FORENSIC_RECEIPTS = [
    {
      receiptId: "REC-901",
      vendorName: "Maharashtra Borewell & PVC Supply Co.",
      vendorTaxId: "GSTIN-27WATER9988Z",
      invoiceNumber: "INV-2026-9001",
      invoiceDate: "2026-10-25",
      totalAmount: "₹1,20,000 INR",
      amountInr: 120000,
      detectedCategory: "Water Infrastructure (Submersible Pumps & PVC)",
      expectedCategory: "Water Infrastructure",
      categoryMatch: true,
      sha256Hash: "0x9f8a44c1d2e3f405162738495a6b7c8d9e0f1a2b3c4d5e6f708192a3b4c5d6e7",
      perceptualHash: "f8c39a11b4e27001",
      semanticNullifier: "0x3c91f0a8b24d77e19023a8c4f11e5509b7d2c8a1e4f60912b3c4d5e6f7a8b9c0",
      isDuplicateNullifier: false,
      duplicatePoolSource: null,
      isPerceptualClone: false,
      hammingDistance: 0,
      elaAnomalyScore: 4.2,
      elaHeatmapBase64: null,
      merkleRoot: "0x856c30affcf0560c9a992bfbeb4f8691fd1cc00cc943390101fddcd734135370",
      verdict: "VALID_PROOF",
      forensicStatus: "VERIFIED" as const,
      forensicBadge: "VERIFIED · CLEAN",
      forensicSummary:
        "Invoice INV-2026-9001 (₹1,20,000) matches the Water Infrastructure milestone and shows no signs of editing.",
      failureReason: null,
    },
    {
      receiptId: "REC-FORGE-88",
      vendorName: "Maharashtra Borewell & PVC Supply Co.",
      vendorTaxId: "GSTIN-27WATER9988Z",
      invoiceNumber: "INV-2026-9001-ALT",
      invoiceDate: "2026-10-25",
      totalAmount: "₹4,20,000 INR (Padded from ₹1,20,000 INR)",
      amountInr: 420000,
      detectedCategory: "Water Infrastructure",
      expectedCategory: "Water Infrastructure",
      categoryMatch: true,
      sha256Hash: "0x44a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f",
      perceptualHash: "f8c39a11b4e27005",
      semanticNullifier: "0x77d1e2f3a4b5c6d7e8f901a2b3c4d5e6f708192a3b4c5d6e33e188c1901f2a4b",
      isDuplicateNullifier: false,
      duplicatePoolSource: null,
      isPerceptualClone: true,
      hammingDistance: 2,
      elaAnomalyScore: 84.6,
      elaHeatmapBase64: null,
      merkleRoot: "0x856c30affcf0560c9a992bfbeb4f8691fd1cc00cc943390101fddcd734135370",
      verdict: "ELA_ANOMALY_DETECTED",
      forensicStatus: "TAMPERED" as const,
      forensicBadge: "TAMPERED · FROZEN",
      forensicSummary:
        "Possible editing was detected on the ₹4,20,000 total of invoice INV-2026-9001-ALT, so escrow payout is automatically frozen.",
      failureReason: "Possible editing detected on the invoice total (+₹3,00,000 inflation).",
    },
  ];

  const activeReceipt = FORENSIC_RECEIPTS[selectedReceiptIndex];
  const activeVerdictMeta = resolveForensicVerdictState({
    forensicStatus: activeReceipt.forensicStatus,
    verdict: activeReceipt.verdict,
    elaScore: activeReceipt.elaAnomalyScore,
    invoiceNo: activeReceipt.invoiceNumber,
    amountInr: activeReceipt.amountInr,
  });

  // Poll statement freshness
  useEffect(() => {
    verifierFetch<any>("/api/dashboard/statement-freshness").then((res) => {
      if (res.ok && res.data) {
        setStatementFreshness(res.data);
      }
    });
  }, []);

  const handleToggleFreeze = async () => {
    if (isFrozen) {
      await unfreezeContract();
      ledger.unfreezeEscrow();
    } else {
      await emergencyFreezeContract("Manual forensic freeze triggered by auditor.");
      ledger.freezeEscrow("Manual forensic freeze triggered by auditor.");
    }
  };

  const filteredItems = RECONCILIATION_ITEMS.filter((item) => {
    if (filter !== "ALL" && item.discrepancyType !== filter) return false;
    if (search && !item.title.toLowerCase().includes(search.toLowerCase()) && !item.claimedVendor.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  return (
    <div className="w-full bg-dot-pattern min-h-screen text-black pb-20">
      <div className="w-full px-4 sm:px-6 lg:px-8 pt-5 sm:pt-8 flex flex-col gap-6 sm:gap-8">
        
        {/* Header Section */}
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="inline-flex items-center gap-2 bg-charcoal text-white border-2 border-black px-3 py-1.5 rounded-lg shadow-brutal-sm w-fit max-w-full font-mono text-[10px] sm:text-xs font-bold uppercase">
              <Scale className="w-4 h-4 text-primary shrink-0" />
              <span className="truncate">
                {activeRole === "DONOR"
                  ? "PUBLIC DONOR AUDIT // DETECTING INVOICE FORGERIES & PDF DISCREPANCIES"
                  : "NGO COMPLIANCE WORKSPACE // SUBMIT VERIFIED INVOICES & PROVE ZERO-DELTA REPORTING"}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/projects?view=TESTBED"
                className="btn-brutal bg-primary hover:bg-primary-hover text-black font-heading font-black text-xs px-3 py-1.5 rounded-lg border-2 border-black uppercase inline-flex items-center gap-1.5 shadow-brutal-2xs transition-all"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{isNgoView ? "Proofs & Tranches" : "Projects & Escrow"}</span>
              </Link>
              <Link
                href="/transactions"
                className="btn-brutal bg-white hover:bg-neutral-100 text-black font-heading font-black text-xs px-3 py-1.5 rounded-lg border-2 border-black uppercase inline-flex items-center gap-1.5 shadow-brutal-2xs transition-all"
              >
                <FileSearch className="w-3.5 h-3.5" />
                <span>Hashes &amp; Alerts</span>
              </Link>
              <Link
                href="/flow-tracer"
                className="btn-brutal bg-charcoal hover:bg-black text-primary font-heading font-black text-xs px-3 py-1.5 rounded-lg border-2 border-black uppercase inline-flex items-center gap-1.5 shadow-brutal-2xs transition-all"
              >
                <Activity className="w-3.5 h-3.5" />
                <span>Flow Tracer</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <button
                onClick={toggleRole}
                className="btn-brutal bg-white hover:bg-sage text-black font-heading font-black text-xs px-3.5 py-1.5 rounded-lg border-2 border-black uppercase flex items-center gap-1.5"
              >
                <span>PORTAL: {activeRole === "DONOR" ? "DONOR VIEW (ACTIVE)" : "NGO OPERATIONS (ACTIVE)"}</span>
                <span className="text-[10px] opacity-70">SWITCH ⇄</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-baseline justify-between gap-4">
            <h1 className="font-heading font-black text-2xl sm:text-4xl md:text-6xl uppercase tracking-tighter text-black">
              AUDIT &amp; COMPLIANCE
            </h1>
            <p className="font-mono text-xs sm:text-sm text-black/70 max-w-xl">
              Unified forensic auditing: Error Level Analysis (ELA) pixel verification, duplicate nullifier detection, bank statement freshness compliance, and side-by-side smart contract reconciliation.
            </p>
          </div>
        </div>

        {/* ── 3 Brutalist Auditing Status KPI Cards ──────────────── */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          
          {/* Card 1: Escrow Circuit Breaker Status */}
          <div className={`p-5 rounded-xl border-2 border-black flex flex-col justify-between gap-2 shadow-brutal ${
            isFrozen ? "bg-brutal-red text-white" : "card-brutal"
          }`}>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono font-bold uppercase opacity-80">AUTONOMOUS CIRCUIT BREAKER</span>
              <span className={`w-2.5 h-2.5 rounded-full border border-black ${isFrozen ? "bg-white animate-pulse" : "bg-emerald-500"}`} />
            </div>
            <div>
              <div className="font-heading font-black text-2xl uppercase tracking-tight">
                {isFrozen ? "ESCROW AUTO-FROZEN" : "ESCROW ACTIVE (0 ALERTS)"}
              </div>
              <p className="font-mono text-xs opacity-75 pt-0.5">
                {isFrozen ? "Capital release locked on-chain due to forensic breach." : "Polygon Amoy smart contract operating normally."}
              </p>
            </div>
            <div className="pt-2 border-t border-black/20 flex items-center justify-between">
              <button
                onClick={handleToggleFreeze}
                disabled={isContractPending}
                className={`btn-brutal text-[11px] font-heading font-black px-3 py-1.5 rounded-lg border-2 border-black uppercase ${
                  isFrozen ? "bg-white text-black hover:bg-sage" : "bg-brutal-red text-white hover:bg-red-600"
                }`}
              >
                {isContractPending ? "CONFIRMING..." : isFrozen ? "UNFREEZE CONTRACT" : "MANUAL EMERGENCY FREEZE"}
              </button>
            </div>
          </div>

          {/* Card 2: Bank Statement Freshness Compliance */}
          <div className="card-brutal p-5 rounded-xl border-2 border-black flex flex-col justify-between gap-2 shadow-brutal bg-white">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono font-bold uppercase text-black/60">30-DAY STATEMENT AUDIT</span>
              <span className={`text-[9px] font-mono font-black px-2 py-0.5 rounded border border-black uppercase ${
                statementFreshness.isOverdue ? "bg-brutal-red text-white" : "bg-sage text-black"
              }`}>
                {statementFreshness.isOverdue ? "OVERDUE" : "COMPLIANT"}
              </span>
            </div>
            <div>
              <div className="font-heading font-black text-xl text-black uppercase">
                {statementFreshness.daysElapsed} DAYS ELAPSED
              </div>
              <p className="font-mono text-xs text-black/70 pt-0.5 truncate" title={statementFreshness.statementFilename}>
                {statementFreshness.statementFilename}
              </p>
            </div>
            <div className="pt-1 text-[11px] font-mono text-black/70 font-bold">
              {statementFreshness.warningBadge}
            </div>
          </div>

          {/* Card 3: Cryptographic Quorum & Nullifiers */}
          <div className="card-brutal-sage p-5 rounded-xl border-2 border-black flex flex-col justify-between gap-2 shadow-brutal">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono font-bold uppercase text-black/70">NULLIFIER REGISTRY QUORUM</span>
              <span className="bg-white text-black font-mono text-[9px] font-black px-2 py-0.5 rounded border border-black uppercase">
                Zero Collision
              </span>
            </div>
            <div>
              <div className="font-heading font-black text-xl text-black uppercase">
                2 NULLIFIERS ACTIVE
              </div>
              <p className="font-mono text-xs text-black/70 pt-0.5">
                keccak256(TaxID | Invoice | Date | Amount) prevents replay claims.
              </p>
            </div>
            <div className="pt-1 text-[11px] font-mono text-emerald-900 font-extrabold truncate">
              Last Nullifier: 0x88c2902f...44e2
            </div>
          </div>

        </div>

        {/* ── Triple-Tab Workspace Selector ──────────────────────── */}
        <div className="flex flex-wrap items-center gap-2 border-b-2 border-black pb-2">
          <button
            onClick={() => setWorkspaceTab("FORENSICS")}
            className={`btn-brutal text-xs font-heading font-black px-4 py-2.5 rounded-lg uppercase tracking-tight flex items-center gap-2 ${
              workspaceTab === "FORENSICS"
                ? "bg-charcoal text-white"
                : "bg-white text-black hover:bg-sage"
            }`}
          >
            <ScanLine className="w-4 h-4 text-primary" />
            <span>1. INVOICE &amp; RECEIPT FORENSIC VERIFIER</span>
          </button>

          <button
            onClick={() => setWorkspaceTab("RECONCILIATION")}
            className={`btn-brutal text-xs font-heading font-black px-4 py-2.5 rounded-lg uppercase tracking-tight flex items-center gap-2 ${
              workspaceTab === "RECONCILIATION"
                ? "bg-charcoal text-white"
                : "bg-white text-black hover:bg-sage"
            }`}
          >
            <FileText className="w-4 h-4 text-primary" />
            <span>2. STATEMENT VS. ON-CHAIN RECONCILIATION</span>
          </button>

          <button
            onClick={() => setWorkspaceTab("TRANCHE_TESTBED")}
            className={`btn-brutal text-xs font-heading font-black px-4 py-2.5 rounded-lg uppercase tracking-tight flex items-center gap-2 ${
              workspaceTab === "TRANCHE_TESTBED"
                ? "bg-charcoal text-white"
                : "bg-white text-black hover:bg-sage"
            }`}
          >
            <Sliders className="w-4 h-4 text-primary" />
            <span>3. TRANCHE &amp; MILESTONE RELEASE TESTBED</span>
            <span className="bg-primary text-black text-[9px] font-mono px-1.5 py-0.2 rounded uppercase">
              SIMULATE
            </span>
          </button>
        </div>

        {/* ── TAB 1: INVOICE & RECEIPT FORENSIC VERIFIER ──────────── */}
        {workspaceTab === "FORENSICS" && (
          <div className="flex flex-col gap-6">
            {showForensicScanner ? (
              <ForensicDocumentAuditor
                receipt={activeReceipt}
                activeScenario={selectedReceiptIndex === 0 ? "VALID_MILESTONE" : "ADVERSARIAL_FORGERY"}
                onBack={() => setShowForensicScanner(false)}
                backLabel="← Back to Audit Summary"
              />
            ) : (
              <>
                {/* Automated OCR & Work-Verification Pipeline */}
                <OcrWorkVerificationPanel />

                {/* Audited Sample Selector + Plain-English Verdict Summary Card */}
                <div className="flex items-center justify-between flex-wrap gap-3 bg-white border-2 border-black rounded-xl p-4 shadow-brutal-sm mt-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-bold text-black/70">Sample Audited Invoices:</span>
                    <button
                      type="button"
                      onClick={() => setSelectedReceiptIndex(0)}
                      className={`btn-brutal text-xs font-heading font-black px-3 py-1.5 rounded-lg uppercase tracking-tight flex items-center gap-1.5 cursor-pointer ${
                        selectedReceiptIndex === 0 ? "bg-charcoal text-white" : "bg-white text-black hover:bg-sage"
                      }`}
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                      <span>1. CLEAN INVOICE (PASS)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelectedReceiptIndex(1)}
                      className={`btn-brutal text-xs font-heading font-black px-3 py-1.5 rounded-lg uppercase tracking-tight flex items-center gap-1.5 cursor-pointer ${
                        selectedReceiptIndex === 1 ? "bg-charcoal text-white" : "bg-white text-black hover:bg-sage"
                      }`}
                    >
                      <ShieldAlert className="w-3.5 h-3.5 text-brutal-red" />
                      <span>2. ALTERED INVOICE (FROZEN)</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 font-mono text-xs font-bold text-black/70">
                    <span>
                      Active Hash: <span className="text-black font-black">{activeReceipt.sha256Hash.slice(0, 16)}...</span>
                    </span>
                    <Link
                      href={`/transactions?hash=${encodeURIComponent(activeReceipt.sha256Hash)}`}
                      className="btn-brutal px-2.5 py-1 rounded border-2 border-black bg-primary hover:bg-primary-hover text-black font-heading font-black text-[10px] uppercase inline-flex items-center gap-1"
                    >
                      <span>Verify in Hash Ledger</span>
                      <ArrowRight className="w-3 h-3" />
                    </Link>
                  </div>
                </div>

                <ForensicVerdictCard
                  status={activeVerdictMeta.status}
                  badgeText={activeReceipt.forensicBadge || activeVerdictMeta.badgeText}
                  summary={activeReceipt.forensicSummary || activeVerdictMeta.defaultSummary}
                  invoiceNo={activeReceipt.invoiceNumber}
                  vendorName={activeReceipt.vendorName}
                  amountInr={activeReceipt.amountInr}
                  onInspectScan={() => setShowForensicScanner(true)}
                  inspectButtonLabel="Inspect Forensic Scan →"
                />
              </>
            )}
          </div>
        )}

        {/* ── TAB 2: STATEMENT VS. ON-CHAIN RECONCILIATION ────────── */}
        {workspaceTab === "RECONCILIATION" && (
          <div className="flex flex-col gap-6">
            
            {/* Filter and Search Bar */}
            <div className="flex flex-wrap items-center justify-between gap-4 bg-white border-2 border-black rounded-xl p-4 shadow-brutal-sm">
              <div className="flex items-center gap-2 flex-wrap">
                {["ALL", "INFLATION", "CATEGORY_MISAPPROPRIATION", "PHANTOM_INVOICE"].map((f) => (
                  <button
                    key={f}
                    onClick={() => setFilter(f)}
                    className={`btn-brutal text-xs font-heading font-black px-3.5 py-2 rounded-lg uppercase tracking-tight ${
                      filter === f ? "bg-charcoal text-white" : "bg-white text-black hover:bg-sage"
                    }`}
                  >
                    {f.replace("_", " ")}
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-black/50" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search vendor, item..."
                  className="pl-8 pr-3 py-1.5 rounded-lg border-2 border-black text-xs font-mono bg-white focus:outline-none"
                />
              </div>
            </div>

            {/* Side-by-Side Reconciliation Cards */}
            <div className="flex flex-col gap-6">
              {filteredItems.map((item) => (
                <div
                  key={item.id}
                  className="card-brutal p-6 rounded-2xl flex flex-col gap-5 border-2 border-black shadow-brutal-lg transition-all bg-white"
                >
                  {/* Card Header */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b-2 border-black">
                    <div className="flex items-center gap-3">
                      <span className="w-8 h-8 rounded bg-[#171e19] text-white font-heading font-black text-xs flex items-center justify-center border-2 border-black shrink-0">
                        {item.itemNumber}
                      </span>
                      <h3 className="font-heading font-black text-xl text-black uppercase">
                        {item.title}
                      </h3>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="bg-[#ff5964] text-white text-xs font-mono font-black px-3 py-1 rounded border border-black uppercase shadow-brutal-sm">
                        {item.discrepancyType.replace("_", " ")}
                      </span>
                    </div>
                  </div>

                  {/* Side-by-Side Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    
                    {/* Left: Self-Reported NGO Annual PDF */}
                    <div className="border-2 border-black rounded-xl p-4 bg-primary/10 flex flex-col gap-3 shadow-brutal-sm">
                      <div className="flex items-center justify-between pb-2 border-b border-black/20 text-xs font-mono font-bold">
                        <span className="flex items-center gap-1.5 text-black">
                          <FileText className="w-4 h-4 text-black" />
                          <span>SELF-REPORTED NGO ANNUAL PDF</span>
                        </span>
                        <span className="bg-white px-2 py-0.5 rounded border border-black text-[10px]">Page {item.pdfPage}</span>
                      </div>

                      <div className="flex flex-col gap-2 font-mono text-xs">
                        <div>
                          <span className="text-black/60 font-bold uppercase text-[10px]">Reported Expense Line:</span>
                          <p className="font-extrabold text-sm text-black">{item.claimedAmountFormatted}</p>
                        </div>
                        <div>
                          <span className="text-black/60 font-bold uppercase text-[10px]">Claimed Beneficiary / Vendor:</span>
                          <p className="font-bold text-xs text-black/80">{item.claimedVendor}</p>
                        </div>
                        <div>
                          <span className="text-black/60 font-bold uppercase text-[10px]">Source Document:</span>
                          <p className="font-bold text-[11px] text-black/70 truncate">{item.pdfSource}</p>
                        </div>
                      </div>
                    </div>

                    {/* Right: On-Chain Smart Contract Reality */}
                    <div className="border-2 border-black rounded-xl p-4 bg-sage/20 flex flex-col gap-3 shadow-brutal-sm">
                      <div className="flex items-center justify-between pb-2 border-b border-black/20 text-xs font-mono font-bold">
                        <span className="flex items-center gap-1.5 text-black">
                          <ShieldCheck className="w-4 h-4 text-emerald-700" />
                          <span>ON-CHAIN SMART CONTRACT REALITY</span>
                        </span>
                        <span className={`px-2 py-0.5 rounded border border-black text-[10px] font-black uppercase ${
                          item.chainStatus === "SETTLED" ? "bg-sage text-black" : "bg-brutal-red text-white"
                        }`}>
                          {item.chainStatus}
                        </span>
                      </div>

                      <div className="flex flex-col gap-2 font-mono text-xs">
                        <div>
                          <span className="text-black/60 font-bold uppercase text-[10px]">Blockchain Verified Settlement:</span>
                          <p className="font-extrabold text-sm text-black">{item.chainAmountFormatted}</p>
                        </div>
                        <div>
                          <span className="text-black/60 font-bold uppercase text-[10px]">Verified Vendor GSTIN:</span>
                          <p className="font-bold text-xs text-black/80">{item.chainVendor}</p>
                        </div>
                        <div>
                          <span className="text-black/60 font-bold uppercase text-[10px]">On-Chain Nullifier Proof:</span>
                          <p className="font-bold text-[11px] text-black/70 truncate">{item.nullifier}</p>
                        </div>
                      </div>
                    </div>

                  </div>

                  {/* Forensic Variance Alert & Explanation Banner */}
                  <div className="p-4 rounded-xl border-2 border-black bg-red-50 flex flex-col gap-2 font-mono text-xs text-red-900">
                    <div className="flex items-center gap-2 font-black text-sm text-brutal-red uppercase">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>{item.diffHighlightText}</span>
                    </div>
                    <p className="text-black/80 font-body text-xs leading-relaxed">
                      {item.auditExplanation}
                    </p>
                  </div>

                </div>
              ))}
            </div>

          </div>
        )}

        {/* ── TAB 3: TRANCHE & MILESTONE RELEASE TESTBED ────────── */}
        {workspaceTab === "TRANCHE_TESTBED" && (
          <TrancheMilestoneTestbed initialTenderId={4} />
        )}

      </div>
    </div>
  );
}

export default function ReconciliationPage() {
  return (
    <Suspense
      fallback={
        <div className="w-full bg-dot-pattern min-h-screen flex items-center justify-center font-mono text-xs font-bold uppercase text-black/70">
          Loading Audit &amp; Compliance Workspace...
        </div>
      }
    >
      <ReconciliationContent />
    </Suspense>
  );
}
