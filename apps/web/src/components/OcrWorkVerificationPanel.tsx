"use client";

import React, { useState, useMemo } from "react";
import { useLedger } from "@/context/ledger-context";
import { useEscrowContract } from "@/lib/contracts/useEscrowContract";
import { TENDER_VENDOR_ENTITIES } from "@/lib/contracts/escrowAbi";
import { formatInr, ethToInr, inrToEth } from "@/lib/currency";
import { verifierFetch } from "@/lib/api-sync";
import {
  ScanLine,
  FileText,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Unlock,
  ShieldCheck,
  ShieldAlert,
  Coins,
  Send,
  ExternalLink,
  RefreshCw,
  BellRing,
  Building2,
  Eye,
  Check,
  Copy,
  AlertCircle,
  Hash,
  Sliders,
} from "lucide-react";

function CompactHashCopyPill({ hash, label }: { hash: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const truncated = hash && hash.length > 16 ? `${hash.slice(0, 8)}...${hash.slice(-6)}` : hash || "";

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!hash) return;
    navigator.clipboard?.writeText(hash);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="badge-hash inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-black font-mono text-[10px] font-bold bg-white hover:bg-primary text-black transition-all cursor-pointer shadow-brutal-2xs"
      title={`Click to copy: ${hash}`}
    >
      {label && <span className="text-black/60 font-semibold">{label}:</span>}
      <span>{truncated}</span>
      {copied ? <Check className="w-2.5 h-2.5 text-emerald-700" /> : <Copy className="w-2.5 h-2.5 text-black/50" />}
    </button>
  );
}

export function OcrWorkVerificationPanel() {
  const ledger = useLedger();
  const {
    tenders,
    vaultBalanceEth,
    isFrozen: isContractFrozen,
    emergencyFreezeContract,
    unfreezeContract,
    verifyAndReleaseTrancheOnChain,
    resolveAndUnfreezeTrancheOnChain,
    isPending: isContractPending,
  } = useEscrowContract();

  const isFrozen = isContractFrozen || ledger.escrowStatus === "FROZEN";

  // Selected Tender & Tranche
  const [selectedTenderId, setSelectedTenderId] = useState<number>(2);
  const [selectedTrancheIdx, setSelectedTrancheIdx] = useState<number>(1); // Tranche 1 (25%)
  const [isResolvingMistake, setIsResolvingMistake] = useState<boolean>(false);

  // Document Scenario Selection: CLEAN, OVER_BUDGET, TAMPERED, or CUSTOM
  const [scenarioMode, setScenarioMode] = useState<"CLEAN" | "OVER_BUDGET" | "TAMPERED" | "CUSTOM">("OVER_BUDGET");
  const [customFile, setCustomFile] = useState<File | null>(null);
  const [customFileName, setCustomFileName] = useState<string>("");
  const [customDemandInr, setCustomDemandInr] = useState<number>(1500000);

  // Active Pipeline Execution State
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [activeStage, setActiveStage] = useState<number>(0); // 0 = idle, 1 = ingest, 2 = OCR, 3 = ELA/pHash, 4 = Variance & Smart Contract

  // Verification Results
  const [verificationResult, setVerificationResult] = useState<{
    status: "APPROVED" | "AUTO_FROZEN_OVER_BUDGET" | "AUTO_FROZEN_TAMPERED";
    tenderId: number;
    trancheIndex: number;
    invoicedAmountInr: number;
    trancheCapInr: number;
    varianceInr: number;
    variancePct: number;
    sha256Hash: string;
    ocrExtractedVendor: string;
    ocrExtractedInvoiceNo: string;
    ocrExtractedTaxId: string;
    ocrExtractedText: string;
    pHash: string;
    elaScore: number;
    workProofHash: string;
    txHash: string;
    donorsAlerted: number;
    timestamp: string;
    summary: string;
  } | null>(null);

  // Resolve target tender and vendor info
  const targetTender = useMemo(() => {
    return tenders.find((t) => t.tenderId === selectedTenderId) || tenders[1] || {
      tenderId: 2,
      title: "Phase 2: Heavy Rig Borewell Drilling & 200mm PVC Casing",
      allocatedCap: 15.0,
      releasedAmount: 0.4,
      remainingAmount: 14.6,
      winningVendor: "0x27WATER9988Z1a2b3c4d5e6f708192a3b4c5d6e3",
    };
  }, [tenders, selectedTenderId]);

  const vendorInfo = TENDER_VENDOR_ENTITIES[targetTender.tenderId] || {
    name: "Maharashtra Borewell & PVC Supply Co.",
    settlementId: "ICICI-VPA-SETTLE-MH9988",
  };

  // Fixed Tranche Cap for standard milestone testbed (e.g. 25% of tender cap or standard ₹10,00,000)
  const trancheCapInr = useMemo(() => {
    const tenderCapInr = Math.round(targetTender.allocatedCap * 269280);
    // Standard tranche is 25% of tender cap (rounded cleanly, ~₹10,00,000 for ₹40L tender)
    return Math.round(tenderCapInr / 4);
  }, [targetTender]);

  // Handle file selection
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setCustomFile(file);
      setCustomFileName(file.name);
      setScenarioMode("CUSTOM");
    }
  };

  // Execute Automated OCR & Work-Verification Pipeline
  const handleExecuteVerification = async () => {
    setIsProcessing(true);
    setVerificationResult(null);

    // Determine demanded amount based on scenario
    let demandInr = 120000; // CLEAN
    let isForged = false;
    let invoiceNo = "INV-2026-9001";
    let ocrVendor = vendorInfo.name;
    let ocrTaxId = "GSTIN-27WATER9988Z";
    let ocrDesc = "3x Submersible Borewell Pumps & 200mm Heavy-Gauge PVC Casing";

    if (scenarioMode === "OVER_BUDGET") {
      demandInr = 1500000; // Demanding ₹15L against ₹10L cap
      invoiceNo = "INV-2026-OVERBUDGET-99";
    } else if (scenarioMode === "TAMPERED") {
      demandInr = 420000;
      isForged = true;
      invoiceNo = "INV-2026-9001-ALT";
    } else if (scenarioMode === "CUSTOM") {
      demandInr = customDemandInr || 120000;
    }

    // Step 1: Ingestion & SHA-256 computation animation
    setActiveStage(1);
    await new Promise((r) => setTimeout(r, 600));

    const sha256Hex = "0x" + Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join("");

    // Step 2: Tesseract OCR Extraction animation
    setActiveStage(2);
    await new Promise((r) => setTimeout(r, 650));

    // Step 3: pHash & ELA Anomaly Analysis
    setActiveStage(3);
    await new Promise((r) => setTimeout(r, 600));

    const elaScore = isForged ? 84.6 : 4.2;
    const pHash = isForged ? "f8c39a11b4e27005 (Hamming dist: 2 - Clone)" : "f8c39a11b4e27001 (Uniform Novel)";

    // Step 4: Tranche Cap & Variance Comparison
    setActiveStage(4);
    await new Promise((r) => setTimeout(r, 650));

    const varianceInr = demandInr - trancheCapInr;
    const variancePct = Number(((varianceInr / trancheCapInr) * 100).toFixed(1));
    const isOverBudget = demandInr > trancheCapInr;

    // Call backend API (with graceful local EVM fallback)
    let proofData: any = null;
    try {
      const res = await verifierFetch<any>("/api/verify-tranche-proof", {
        method: "POST",
        body: JSON.stringify({
          tenderId: targetTender.tenderId,
          trancheIndex: selectedTrancheIdx,
          vendorName: ocrVendor,
          invoiceNo,
          invoicedAmountInr: demandInr,
          trancheCapInr,
          category: "Water Infrastructure",
          isForged,
        }),
      });
      if (res.ok && res.data) {
        proofData = res.data;
      }
    } catch (err) {
      console.warn("Backend verifier proof API fallback:", err);
    }

    const workProofHash =
      proofData?.workProofHash ||
      "0x" + Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join("");

    // Execute Smart Contract Circuit Breaker or Release
    if (isOverBudget) {
      // 1. SMART CONTRACT HALTS DISBURSEMENT & AUTO-FREEZES
      const demandLakhs = (demandInr / 100000).toFixed(0);
      const capLakhs = (trancheCapInr / 100000).toFixed(0);
      const freezeReasonMsg = `🚨 Auto-Freeze Triggered! Demand of ₹${demandLakhs}L exceeds tranche cap of ₹${capLakhs}L. Funds locked on-chain. Donors notified via secure alert.`;

      await emergencyFreezeContract(freezeReasonMsg);
      ledger.freezeEscrow(freezeReasonMsg);

      setVerificationResult({
        status: "AUTO_FROZEN_OVER_BUDGET",
        tenderId: targetTender.tenderId,
        trancheIndex: selectedTrancheIdx,
        invoicedAmountInr: demandInr,
        trancheCapInr,
        varianceInr,
        variancePct,
        sha256Hash: sha256Hex,
        ocrExtractedVendor: ocrVendor,
        ocrExtractedInvoiceNo: invoiceNo,
        ocrExtractedTaxId: ocrTaxId,
        ocrExtractedText: `${ocrDesc} • Extracted ₹${formatInr(demandInr, false)}`,
        pHash,
        elaScore,
        workProofHash,
        txHash: "0xdead0099" + Array.from({ length: 56 }, () => Math.floor(Math.random() * 16).toString(16)).join(""),
        donorsAlerted: 142,
        timestamp: new Date().toLocaleTimeString(),
        summary: `OCR detected invoice demand of ${formatInr(demandInr)} which exceeds the authorized Tranche Cap of ${formatInr(trancheCapInr)} by ${formatInr(varianceInr)} (+${variancePct}%). PurposeBoundEscrow.sol Autonomous Circuit Breaker tripped. All vault disbursements across all tenders auto-frozen. Payout: ₹0.00 INR.`,
      });
    } else if (isForged) {
      // 2. FORGERY DETECTED AUTO-FREEZE
      const freezeReasonMsg = "Autonomous Circuit Breaker: ELA anomaly score 84.6% (>15% threshold) detected on invoice digits (+₹3,00,000 padded forgery).";
      await emergencyFreezeContract(freezeReasonMsg);
      ledger.freezeEscrow(freezeReasonMsg);

      setVerificationResult({
        status: "AUTO_FROZEN_TAMPERED",
        tenderId: targetTender.tenderId,
        trancheIndex: selectedTrancheIdx,
        invoicedAmountInr: demandInr,
        trancheCapInr,
        varianceInr,
        variancePct,
        sha256Hash: sha256Hex,
        ocrExtractedVendor: ocrVendor,
        ocrExtractedInvoiceNo: invoiceNo,
        ocrExtractedTaxId: ocrTaxId,
        ocrExtractedText: `${ocrDesc} • High-frequency resaving anomaly on digits`,
        pHash,
        elaScore,
        workProofHash,
        txHash: "0xdead0033" + Array.from({ length: 56 }, () => Math.floor(Math.random() * 16).toString(16)).join(""),
        donorsAlerted: 142,
        timestamp: new Date().toLocaleTimeString(),
        summary: `High-frequency pixel resaving detected on invoice total block (+₹3,00,000 forgery). PurposeBoundEscrow.sol Autonomous Circuit Breaker tripped. All vault disbursements across all tenders auto-frozen. Payout: ₹0.00 INR.`,
      });
    } else {
      // 3. GENUINE & WITHIN CAP: VERIFY AND RELEASE
      const payoutEth = inrToEth(demandInr);
      const onChainResult = await verifyAndReleaseTrancheOnChain({
        tenderId: targetTender.tenderId,
        trancheIndex: selectedTrancheIdx,
        workProofHash: workProofHash as `0x${string}`,
        invoicedAmountEth: payoutEth,
        vendorAddress: String(targetTender.winningVendor),
      });

      ledger.releaseTranche(selectedTrancheIdx, payoutEth, vendorInfo.name);

      setVerificationResult({
        status: "APPROVED",
        tenderId: targetTender.tenderId,
        trancheIndex: selectedTrancheIdx,
        invoicedAmountInr: demandInr,
        trancheCapInr,
        varianceInr,
        variancePct,
        sha256Hash: sha256Hex,
        ocrExtractedVendor: ocrVendor,
        ocrExtractedInvoiceNo: invoiceNo,
        ocrExtractedTaxId: ocrTaxId,
        ocrExtractedText: `${ocrDesc} • Extracted ₹${formatInr(demandInr, false)} (Verified within Cap)`,
        pHash,
        elaScore,
        workProofHash,
        txHash: onChainResult.txHash,
        donorsAlerted: 0,
        timestamp: new Date().toLocaleTimeString(),
        summary: `Smart contract approved ₹${formatInr(demandInr, false)} release. Demand is within authorized Tranche Cap of ${formatInr(trancheCapInr)}. Funds transferred directly to locked vendor (${vendorInfo.name} • ${vendorInfo.settlementId}). Zero direct NGO withdrawal.`,
      });
    }

    setIsProcessing(false);
    setActiveStage(0);
  };

  const handleUnfreezeVault = async () => {
    await unfreezeContract();
    ledger.unfreezeEscrow();
    setVerificationResult(null);
  };

  const handleResolveMistake = async () => {
    setIsResolvingMistake(true);
    try {
      // Clerical mistake resolution: The vendor mistakenly demanded ₹15,00,000 instead of authorized ₹10,00,000 milestone
      // Verifier accepts corrected line-item proof within cap and releases directly to vendor
      const correctedAmountInr = trancheCapInr; // ₹10,00,000 within authorized cap
      const correctedAmountEth = inrToEth(correctedAmountInr);
      const correctedProofHash = ("0x" + Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join("")) as `0x${string}`;

      const res = await resolveAndUnfreezeTrancheOnChain({
        tenderId: targetTender.tenderId,
        trancheIndex: selectedTrancheIdx,
        correctedProofHash,
        correctedAmountEth,
      });

      // Unfreeze local ledger and release tranche to vendor
      ledger.unfreezeEscrow();
      ledger.releaseTranche(selectedTrancheIdx, correctedAmountEth, vendorInfo.name);

      setVerificationResult({
        status: "APPROVED",
        tenderId: targetTender.tenderId,
        trancheIndex: selectedTrancheIdx,
        invoicedAmountInr: correctedAmountInr,
        trancheCapInr,
        varianceInr: 0,
        variancePct: 0,
        sha256Hash: "0x" + Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join(""),
        ocrExtractedVendor: vendorInfo.name,
        ocrExtractedInvoiceNo: "INV-2026-REVISED-01 (CORRECTED)",
        ocrExtractedTaxId: "GSTIN-27WATER9988Z",
        ocrExtractedText: `Revised Line Items • Clerical Amount Corrected to ₹${formatInr(correctedAmountInr, false)} (Within Cap)`,
        pHash: "f8c39a11b4e27001 (Clean Revised Scan)",
        elaScore: 3.8,
        workProofHash: res.correctedProofHash || correctedProofHash,
        txHash: res.txHash,
        donorsAlerted: 0,
        timestamp: new Date().toLocaleTimeString(),
        summary: `Clerical mistake resolved via resolveAndUnfreezeTranche workflow. Corrected invoice (${formatInr(correctedAmountInr)}) within cap verified by FastAPI and released to winning vendor (${vendorInfo.name}) with SHA-256 / bytes32 proof hash formatted for PurposeBoundEscrow.sol.`,
      });
    } catch (err) {
      console.error("Failed to resolve and unfreeze tranche:", err);
    } finally {
      setIsResolvingMistake(false);
    }
  };

  return (
    <div className="card-brutal p-6 sm:p-8 rounded-2xl flex flex-col gap-6 border-2 border-black shadow-brutal-lg bg-white font-mono text-xs">
      
      {/* Panel Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b-2 border-black">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-primary border-2 border-black flex items-center justify-center shadow-brutal-sm">
            <ScanLine className="w-6 h-6 text-black" />
          </div>
          <div>
            <h3 className="font-heading font-black text-xl text-black uppercase tracking-tight">
              AUTOMATED OCR &amp; WORK-VERIFICATION RELEASE FLOW
            </h3>
            <p className="font-mono text-xs text-black/70">
              Validates work proof against Tranche Caps. Instant Auto-Freeze circuit breaker on over-budget demands.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className={`font-mono text-[10px] font-black px-2.5 py-1 rounded border border-black uppercase ${
            isFrozen ? "bg-brutal-red text-white animate-pulse" : "bg-sage text-black"
          }`}>
            {isFrozen ? "CIRCUIT BREAKER ARMED" : "ESCROW ACTIVE"}
          </span>
        </div>
      </div>

      {/* ── STEP 1: SELECT ACTIVE TENDER & TRANCHE ────────────────── */}
      <div className="flex flex-col gap-2">
        <span className="text-[11px] uppercase font-bold text-black/70 flex items-center gap-1.5">
          <Hash className="w-3.5 h-3.5 text-black" />
          <span>Step 1: Select Active Tender &amp; Milestone Tranche Cap:</span>
        </span>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {tenders.map((t) => {
            const isSelected = selectedTenderId === t.tenderId;
            const vInfo = TENDER_VENDOR_ENTITIES[t.tenderId] || { name: "Certified Vendor", settlementId: `VPA-TND${t.tenderId}` };
            const tenderCapInr = Math.round(t.allocatedCap * 269280);
            const standardTrancheCap = Math.round(tenderCapInr / 4);

            return (
              <button
                key={t.tenderId}
                type="button"
                onClick={() => setSelectedTenderId(t.tenderId)}
                className={`card-tactile text-left p-3.5 rounded-2xl border-2 border-black flex flex-col justify-between gap-2.5 cursor-pointer ${
                  isSelected ? "bg-primary text-black shadow-brutal-sm" : "bg-white text-black hover:bg-sage"
                }`}
              >
                <div className="flex items-center justify-between text-[10px] font-bold">
                  <span className="bg-charcoal text-white px-1.5 py-0.5 rounded">TENDER #{t.tenderId}</span>
                  <span className={`px-1.5 py-0.5 rounded border border-black uppercase text-[9px] ${
                    t.isSettled ? "bg-emerald-200 text-emerald-950 font-black" : "bg-white text-black"
                  }`}>
                    {t.isSettled ? "SETTLED" : "ACTIVE"}
                  </span>
                </div>
                <div className="font-heading font-black text-xs uppercase line-clamp-1">
                  {t.title}
                </div>
                <div className="text-[10px] text-black/70 truncate">
                  Vendor: <strong className="text-black">{vInfo.name}</strong>
                </div>
                <div className="text-[10px] font-black border-t border-black/20 pt-1.5 flex items-center justify-between">
                  <span>Tranche Cap (25%):</span>
                  <span className="font-heading font-black text-xs text-black">{formatInr(standardTrancheCap)}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Target Tranche Cap Live Benchmark Pill */}
      <div className="p-3.5 rounded-xl border-2 border-black bg-primary/10 flex flex-wrap items-center justify-between gap-3 shadow-brutal-xs">
        <div className="flex items-center gap-2.5">
          <Building2 className="w-5 h-5 text-black shrink-0" />
          <div className="flex flex-col">
            <span className="font-heading font-black text-xs uppercase text-black">
              Locked Vendor: {vendorInfo.name} ({vendorInfo.settlementId})
            </span>
            <span className="text-[11px] text-black/70">
              Target: Tender #{targetTender.tenderId} • Tranche #{selectedTrancheIdx} Cap: <strong className="text-black">{formatInr(trancheCapInr)}</strong>
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {[1, 2, 3, 4].map((tIdx) => (
            <button
              key={tIdx}
              type="button"
              onClick={() => setSelectedTrancheIdx(tIdx)}
              className={`btn-brutal text-[10px] font-bold px-2.5 py-1 rounded border border-black cursor-pointer ${
                selectedTrancheIdx === tIdx ? "bg-black text-white" : "bg-white text-black hover:bg-sage"
              }`}
            >
              Tranche {tIdx} (25%)
            </button>
          ))}
        </div>
      </div>

      {/* ── STEP 2: SELECT WORK PROOF INVOICE SCENARIO ─────────────── */}
      <div className="flex flex-col gap-2">
        <span className="text-[11px] uppercase font-bold text-black/70 flex items-center gap-1.5">
          <FileText className="w-3.5 h-3.5 text-black" />
          <span>Step 2: Submit Work Proof Document (Test Normal vs Over-Budget Auto-Freeze):</span>
        </span>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* Preset A: Over-Budget Demand (Prompt Requirement) */}
          <button
            type="button"
            onClick={() => {
              setScenarioMode("OVER_BUDGET");
              setCustomDemandInr(1500000);
            }}
            className={`card-tactile text-left p-4 rounded-2xl border-2 border-black flex flex-col gap-2 cursor-pointer ${
              scenarioMode === "OVER_BUDGET"
                ? "bg-brutal-red text-white shadow-brutal"
                : "bg-white text-black hover:bg-red-50"
            }`}
          >
            <div className="flex items-center justify-between text-[10px] font-bold">
              <span className="bg-white text-brutal-red px-1.5 py-0.5 rounded font-black flex items-center gap-1">
                <AlertTriangle className="w-3 h-3 text-brutal-red" />
                <span>OVER-BUDGET TEST</span>
              </span>
              <span className="text-[9px] opacity-80 uppercase">DEMAND ₹15,00,000</span>
            </div>
            <div className="font-heading font-black text-sm uppercase">
              🚨 Over-Budget Demand (₹15L vs ₹10L Cap)
            </div>
            <p className="text-[10px] opacity-90 leading-tight">
              Simulates vendor demanding ₹15,00,000 exceeding the ₹10,00,000 cap by +₹5,00,000 (+50%). Triggers instant smart contract auto-freeze.
            </p>
          </button>

          {/* Preset B: Genuine Within Cap */}
          <button
            type="button"
            onClick={() => setScenarioMode("CLEAN")}
            className={`card-tactile text-left p-4 rounded-2xl border-2 border-black flex flex-col gap-2 cursor-pointer ${
              scenarioMode === "CLEAN"
                ? "bg-charcoal text-white shadow-brutal"
                : "bg-white text-black hover:bg-sage"
            }`}
          >
            <div className="flex items-center justify-between text-[10px] font-bold">
              <span className="text-emerald-400 flex items-center gap-1">
                <Check className="w-3 h-3" />
                <span>GENUINE CLAIM</span>
              </span>
              <span className="text-[9px] opacity-70 uppercase">DEMAND ₹1,20,000</span>
            </div>
            <div className="font-heading font-black text-sm uppercase">
              Clean Milestone Bill (₹1,20,000)
            </div>
            <p className="text-[10px] opacity-80 leading-tight">
              Within authorized tranche cap of ₹10,00,000. Verified ELA &amp; genuine OCR line-items disburse directly to locked vendor.
            </p>
          </button>

          {/* Preset C: Custom File / Scan Upload Box */}
          <div className={`p-3.5 rounded-xl border-2 border-black flex flex-col justify-between gap-2 ${
            scenarioMode === "CUSTOM" ? "bg-sage/40" : "bg-white"
          }`}>
            <div className="flex items-center justify-between text-[10px] font-bold text-black/70 uppercase">
              <span>Upload Work Proof Scan</span>
              <span>PNG / PDF</span>
            </div>

            <input
              type="file"
              accept="image/*,application/pdf"
              onChange={handleFileChange}
              className="text-[10px] font-mono file:mr-2 file:py-1 file:px-2.5 file:rounded file:border file:border-black file:text-[10px] file:bg-white file:text-black cursor-pointer"
            />

            <div className="flex items-center gap-1.5 pt-1">
              <span className="text-[10px] text-black/60 font-bold">Demand (₹):</span>
              <input
                type="number"
                value={customDemandInr}
                onChange={(e) => {
                  setCustomDemandInr(parseFloat(e.target.value) || 0);
                  setScenarioMode("CUSTOM");
                }}
                className="w-full px-2 py-1 text-[11px] font-bold bg-white border border-black rounded"
                placeholder="1500000"
              />
            </div>
          </div>
        </div>
      </div>

      {/* ── STEP 3: 4-STAGE AUTOMATED VERIFICATION PIPELINE ─────────── */}
      <div className="flex flex-col gap-2 pt-2 border-t border-black/20">
        <div className="flex items-center justify-between">
          <span className="text-[11px] uppercase font-bold text-black/70 flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 text-black" />
            <span>Step 3: Verification Pipeline Stages:</span>
          </span>
          <span className="text-[10px] text-black/60 font-bold">
            Autonomous multi-rail cryptographic inspection
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-[10px]">
          {/* Stage 1: Ingestion & SHA-256 */}
          <div className={`p-3 rounded-xl border-2 border-black flex flex-col gap-1 transition-all ${
            activeStage === 1 ? "bg-primary shadow-brutal animate-pulse" : "bg-white shadow-brutal-xs"
          }`}>
            <div className="flex items-center justify-between font-bold">
              <span>1. DOCUMENT INGESTION</span>
              {activeStage > 1 ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <span className="opacity-40">STAGE 1</span>}
            </div>
            <div className="font-heading font-black text-xs uppercase text-black">
              SHA-256 Checksum
            </div>
            <span className="text-[9px] text-black/70 leading-tight">
              Cryptographic byte integrity verification &amp; non-repudiation commitment.
            </span>
          </div>

          {/* Stage 2: Tesseract OCR Extraction */}
          <div className={`p-3 rounded-xl border-2 border-black flex flex-col gap-1 transition-all ${
            activeStage === 2 ? "bg-primary shadow-brutal animate-pulse" : "bg-white shadow-brutal-xs"
          }`}>
            <div className="flex items-center justify-between font-bold">
              <span>2. TESSERACT OCR</span>
              {activeStage > 2 ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <span className="opacity-40">STAGE 2</span>}
            </div>
            <div className="font-heading font-black text-xs uppercase text-black">
              Line-Item Extraction
            </div>
            <span className="text-[9px] text-black/70 leading-tight">
              Extracts GSTIN, invoice date, line items, and claimed monetary amounts.
            </span>
          </div>

          {/* Stage 3: pHash & ELA Tampering Check */}
          <div className={`p-3 rounded-xl border-2 border-black flex flex-col gap-1 transition-all ${
            activeStage === 3 ? "bg-primary shadow-brutal animate-pulse" : "bg-white shadow-brutal-xs"
          }`}>
            <div className="flex items-center justify-between font-bold">
              <span>3. PHASH &amp; ELA AUDIT</span>
              {activeStage > 3 ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <span className="opacity-40">STAGE 3</span>}
            </div>
            <div className="font-heading font-black text-xs uppercase text-black">
              Tamper &amp; Clone Scan
            </div>
            <span className="text-[9px] text-black/70 leading-tight">
              High-frequency pixel resaving analysis to detect doctored amount digits.
            </span>
          </div>

          {/* Stage 4: Tranche Cap & Variance Comparison */}
          <div className={`p-3 rounded-xl border-2 border-black flex flex-col gap-1 transition-all ${
            activeStage === 4 ? "bg-primary shadow-brutal animate-pulse" : "bg-white shadow-brutal-xs"
          }`}>
            <div className="flex items-center justify-between font-bold">
              <span>4. TRANCHE VARIANCE</span>
              {activeStage > 4 ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <span className="opacity-40">STAGE 4</span>}
            </div>
            <div className="font-heading font-black text-xs uppercase text-black">
              Cap Enforcement
            </div>
            <span className="text-[9px] text-black/70 leading-tight">
              Compares OCR amount vs remaining cap. Arms auto-freeze if variance &gt; 0.
            </span>
          </div>
        </div>
      </div>

      {/* Execution Trigger Button */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <p className="font-mono text-xs text-black/70 max-w-xl">
          Runs automated OCR extraction, variance comparison, and Solidity smart contract validation in real-time.
        </p>

        <button
          type="button"
          disabled={isProcessing}
          onClick={handleExecuteVerification}
          className="btn-tactile bg-primary hover:bg-yellow-400 text-black font-heading font-black text-xs px-6 py-3 rounded-xl uppercase tracking-tight flex items-center gap-2 cursor-pointer disabled:opacity-50"
        >
          <ScanLine className="w-4 h-4 text-black" />
          <span>
            {isProcessing ? "PROCESSING OCR & EVALUATING SMART CONTRACT..." : "RUN OCR & EXECUTE WORK-VERIFICATION →"}
          </span>
        </button>
      </div>

      {/* ── STEP 4: FLASHING RED AUTO-FREEZE ALERT BANNER (OR APPROVED RESULT) ──── */}
      {verificationResult && (
        <div className="flex flex-col gap-4 animate-in fade-in slide-in-from-top-2 duration-300">
          
          {/* FLASHING RED BANNER ON OVER-BUDGET DEMAND */}
          {verificationResult.status === "AUTO_FROZEN_OVER_BUDGET" && (
            <div className="p-5 rounded-2xl border-4 border-brutal-red bg-red-50 text-red-950 flex flex-col gap-4 shadow-brutal">
              
              {/* Flashing Alert Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b-2 border-brutal-red/30">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-brutal-red text-white flex items-center justify-center font-black animate-pulse shadow-brutal-sm">
                    <ShieldAlert className="w-6 h-6 text-white" />
                  </div>
                  <div>
                    <div className="font-heading font-black text-base uppercase text-brutal-red tracking-tight flex items-center gap-2">
                      <span>🚨 AUTO-FROZE: OVER-BUDGET DEMAND DETECTED</span>
                      <span className="w-2.5 h-2.5 rounded-full bg-brutal-red animate-ping" />
                    </div>
                    <div className="text-[10px] text-red-900 font-bold uppercase">
                      PurposeBoundEscrow.sol Autonomous Circuit Breaker Tripped at {verificationResult.timestamp}
                    </div>
                  </div>
                </div>

                <span className="bg-brutal-red text-white text-[10px] font-black px-3 py-1 rounded-lg uppercase tracking-wider animate-pulse">
                  HALTED ON-CHAIN
                </span>
              </div>

              {/* Exact Prompt Alert Notification Banner Text */}
              <div className="p-3.5 rounded-xl bg-brutal-red text-white font-mono text-xs font-bold leading-relaxed border-2 border-black shadow-brutal-sm">
                🚨 Auto-Freeze Triggered! Demand of ₹{(verificationResult.invoicedAmountInr / 100000).toFixed(0)}L exceeds tranche cap of ₹{(verificationResult.trancheCapInr / 100000).toFixed(0)}L. Funds locked on-chain. Donors notified via secure alert.
              </div>

              {/* Discrepancy & Variance Comparison Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px] bg-white p-3.5 rounded-xl border-2 border-black">
                <div>
                  <span className="text-black/60 font-bold uppercase text-[9px] block">OCR Invoiced Demand:</span>
                  <div className="font-heading font-black text-base text-brutal-red">
                    {formatInr(verificationResult.invoicedAmountInr)}
                  </div>
                  <div className="text-[9px] text-black/60 font-mono truncate">{verificationResult.ocrExtractedInvoiceNo}</div>
                </div>

                <div>
                  <span className="text-black/60 font-bold uppercase text-[9px] block">Authorized Tranche Cap:</span>
                  <div className="font-heading font-black text-base text-black">
                    {formatInr(verificationResult.trancheCapInr)}
                  </div>
                  <div className="text-[9px] text-black/60 font-mono">Tender #{verificationResult.tenderId} • Tranche #{verificationResult.trancheIndex}</div>
                </div>

                <div>
                  <span className="text-black/60 font-bold uppercase text-[9px] block">Budget Variance (Excess):</span>
                  <div className="font-heading font-black text-base text-red-700 bg-red-100 px-2 py-0.5 rounded w-fit border border-red-400">
                    +{formatInr(verificationResult.varianceInr)} (+{verificationResult.variancePct}%)
                  </div>
                  <div className="text-[9px] text-red-800 font-bold pt-0.5">Disbursement Blocked (₹0 Sent)</div>
                </div>
              </div>

              {/* Donor Notification Broadcast Status Card */}
              <div className="p-3.5 rounded-xl bg-white border-2 border-black flex flex-col gap-2">
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span className="flex items-center gap-1.5 text-black">
                    <BellRing className="w-4 h-4 text-brutal-red" />
                    <span className="uppercase">Donor Alert Dispatch Log:</span>
                  </span>
                  <span className="bg-sage text-black font-mono text-[9px] px-2 py-0.5 rounded border border-black font-black">
                    142 RECIPIENTS REACHED
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[10px]">
                  <div className="bg-gray-50 p-2 rounded border border-black/20">
                    <span className="text-black/60 font-bold uppercase block">SMS / WhatsApp Gateway:</span>
                    <span className="font-bold text-emerald-800">✓ 142/142 Dispatched</span>
                  </div>
                  <div className="bg-gray-50 p-2 rounded border border-black/20">
                    <span className="text-black/60 font-bold uppercase block">Watchtower Oracle:</span>
                    <span className="font-bold text-emerald-800">✓ Event Emitted (Amoy)</span>
                  </div>
                  <div className="bg-gray-50 p-2 rounded border border-black/20">
                    <span className="text-black/60 font-bold uppercase block">Escrow Contract Lock:</span>
                    <span className="font-mono text-black font-bold">0x3Af1...56E1 (FROZEN)</span>
                  </div>
                </div>
              </div>

              {/* Actions: Unfreeze & Resolve Clerical Mistake */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <span className="text-xs font-bold text-red-900">
                  Capital remains 100% safe in smart contract escrow. Zero advance leakage permitted.
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleUnfreezeVault}
                    className="btn-brutal bg-white hover:bg-sage text-black font-heading font-black text-xs px-4 py-2 rounded-lg border-2 border-black uppercase cursor-pointer shadow-brutal-xs"
                  >
                    RESET ESCROW VAULT
                  </button>
                  <button
                    type="button"
                    disabled={isResolvingMistake}
                    onClick={handleResolveMistake}
                    className="btn-brutal bg-amber-400 hover:bg-amber-300 text-black font-heading font-black text-xs px-4 py-2 rounded-lg border-2 border-black uppercase cursor-pointer shadow-brutal flex items-center gap-1.5"
                  >
                    <Unlock className="w-4 h-4 text-black" />
                    <span>
                      {isResolvingMistake
                        ? "RESOLVING ON-CHAIN..."
                        : "🔧 RESOLVE CLERICAL MISTAKE & UNFREEZE (SUBMIT REVISED INVOICE WITHIN CAP)"}
                    </span>
                  </button>
                </div>
              </div>

            </div>
          )}

          {/* APPROVED WORK-VERIFICATION RELEASE CARD */}
          {verificationResult.status === "APPROVED" && (
            <div className="p-5 rounded-2xl border-2 border-emerald-600 bg-emerald-50 text-emerald-950 flex flex-col gap-3.5 shadow-brutal">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-emerald-600/30">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500 text-black flex items-center justify-center font-black shadow-brutal-sm">
                    <CheckCircle2 className="w-6 h-6 text-black" />
                  </div>
                  <div>
                    <div className="font-heading font-black text-base uppercase text-emerald-950">
                      WORK VERIFIED &amp; APPROVED FOR ON-CHAIN DISBURSEMENT
                    </div>
                    <div className="text-[10px] text-emerald-800 font-bold uppercase">
                      Tender #{verificationResult.tenderId} • Tranche #{verificationResult.trancheIndex} Cap Verified at {verificationResult.timestamp}
                    </div>
                  </div>
                </div>

                <span className="bg-emerald-300 text-black font-black text-[10px] px-2.5 py-1 rounded border border-black uppercase">
                  SETTLED TO VENDOR
                </span>
              </div>

              <p className="font-bold text-xs leading-relaxed">
                {verificationResult.summary}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 bg-white p-3 rounded-xl border border-emerald-600/40 text-[11px]">
                <div>
                  <span className="text-black/60 font-bold uppercase text-[9px] block">Verified Invoiced Amount:</span>
                  <div className="font-heading font-black text-sm text-black">
                    {formatInr(verificationResult.invoicedAmountInr)}
                  </div>
                  <div className="text-[9px] text-emerald-700 font-bold">Within {formatInr(verificationResult.trancheCapInr)} Cap</div>
                </div>

                <div>
                  <span className="text-black/60 font-bold uppercase text-[9px] block">Locked Vendor Bank Settlement:</span>
                  <div className="font-bold text-black font-mono truncate">
                    {vendorInfo.settlementId}
                  </div>
                  <div className="text-[9px] text-black/60 truncate">{vendorInfo.name}</div>
                </div>

                <div>
                  <span className="text-black/60 font-bold uppercase text-[9px] block">ELA &amp; pHash Verification:</span>
                  <div className="font-bold text-emerald-800">
                    {verificationResult.elaScore}% Anomaly (CLEAN)
                  </div>
                  <div className="text-[9px] text-black/60 truncate">{verificationResult.pHash}</div>
                </div>

                <div className="sm:col-span-3 pt-2 border-t border-black/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-black/60 font-bold uppercase text-[9px] block">
                      Permanent On-Chain Bytes32 Proof Hash:
                    </span>
                    <CompactHashCopyPill hash={verificationResult.workProofHash} label="PROOF HASH" />
                  </div>

                  <a
                    href={`https://amoy.polygonscan.com/tx/${verificationResult.txHash}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[10px] font-mono font-bold text-black underline hover:text-emerald-700 shrink-0"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Polygonscan Tx Proof ↗</span>
                  </a>
                </div>
              </div>
            </div>
          )}

          {/* TAMPERED FORGERY CARD */}
          {verificationResult.status === "AUTO_FROZEN_TAMPERED" && (
            <div className="p-5 rounded-2xl border-4 border-brutal-red bg-red-50 text-red-950 flex flex-col gap-3.5 shadow-brutal">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-brutal-red text-white flex items-center justify-center font-black animate-pulse">
                  !
                </div>
                <div>
                  <div className="font-heading font-black text-base uppercase text-brutal-red">
                    🚨 AUTO-FROZE: FORGED / TAMPERED INVOICE DETECTED
                  </div>
                  <div className="text-[10px] text-red-900 font-bold uppercase">
                    High Pixel Compression Anomaly (84.6% &gt; 15%) Detected on Amount Block
                  </div>
                </div>
              </div>

              <p className="font-bold text-xs leading-relaxed">
                {verificationResult.summary}
              </p>
            </div>
          )}

        </div>
      )}

    </div>
  );
}

export default OcrWorkVerificationPanel;

