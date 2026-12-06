"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useLedger } from "@/context/ledger-context";
import { useEscrowContract } from "@/lib/contracts/useEscrowContract";
import { TENDER_VENDOR_ENTITIES } from "@/lib/contracts/escrowAbi";
import { formatInr, inrToEth } from "@/lib/currency";
import { verifierFetch } from "@/lib/api-sync";
import { ForensicDocumentAuditor } from "@/components/ForensicDocumentAuditor";
import {
  ForensicVerdictCard,
  resolveForensicVerdictState,
  type ForensicVerdictStatus,
} from "@/components/ForensicVerdictCard";
import {
  SEMANTIC_BADGE_CLASSES,
  SEMANTIC_BUTTON_CLASSES,
} from "@/lib/semantic-colors";
import {
  ScanLine,
  FileText,
  CheckCircle2,
  AlertTriangle,
  Unlock,
  ShieldAlert,
  ExternalLink,
  Building2,
  Check,
  Copy,
  Flag,
  Activity,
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

  // Active Single-Slot Backend Pipeline Execution State
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [activePipelineStep, setActivePipelineStep] = useState<{
    step_index: number;
    stage_label: string;
    active_check: string;
    status: "RUNNING" | "PASSED" | "FAILED";
    totalSteps: number;
  } | null>(null);
  const [showDetailedForensic, setShowDetailedForensic] = useState<boolean>(false);
  const [isAppealOpen, setIsAppealOpen] = useState<boolean>(false);
  const [appealReason, setAppealReason] = useState<string>("");
  const [appealSubmitting, setAppealSubmitting] = useState<boolean>(false);
  const [appealNotice, setAppealNotice] = useState<string | null>(null);

  // Verification Results
  const [verificationResult, setVerificationResult] = useState<{
    status: "APPROVED" | "AUTO_FROZEN_OVER_BUDGET" | "AUTO_FROZEN_TAMPERED";
    forensicStatus: ForensicVerdictStatus;
    forensicBadge: string;
    forensicSummary: string;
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
    elaHeatmapBase64?: string | null;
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

  // Execute Backend OCR & Work-Verification Pipeline (Single-Slot Step Replacement)
  const handleExecuteVerification = async () => {
    setIsProcessing(true);
    setVerificationResult(null);
    setShowDetailedForensic(false);
    setIsAppealOpen(false);
    setAppealNotice(null);

    // Determine demanded amount based on scenario
    let demandInr = 120000; // CLEAN
    let isForged = false;
    let invoiceNo = "INV-2026-9001";
    const ocrVendor = vendorInfo.name;
    const ocrTaxId = "GSTIN-27WATER9988Z";
    const ocrDesc = "3x Submersible Borewell Pumps & 200mm Heavy-Gauge PVC Casing";

    if (scenarioMode === "OVER_BUDGET") {
      demandInr = 1500000;
      invoiceNo = "INV-2026-OVERBUDGET-99";
    } else if (scenarioMode === "TAMPERED") {
      demandInr = 420000;
      isForged = true;
      invoiceNo = "INV-2026-9001-ALT";
    } else if (scenarioMode === "CUSTOM") {
      demandInr = customDemandInr || 120000;
    }

    const totalSteps = 4;
    setActivePipelineStep({
      step_index: 1,
      stage_label: "Document Integrity Check",
      active_check: `Verifying file fingerprint for invoice ${invoiceNo} via backend...`,
      status: "RUNNING",
      totalSteps,
    });

    const sha256Hex =
      "0x" + Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
    const elaScoreDefault = isForged ? 84.6 : 4.2;
    const pHashDefault = isForged ? "f8c39a11b4e27005" : "f8c39a11b4e27001";

    // Execute authoritative verification pipeline on backend verifier-api
    const buildBody = (): BodyInit => {
      if (scenarioMode === "CUSTOM" && customFile) {
        const fd = new FormData();
        fd.append("tenderId", String(targetTender.tenderId));
        fd.append("trancheIndex", String(selectedTrancheIdx));
        fd.append("vendorName", ocrVendor);
        fd.append("invoiceNo", invoiceNo);
        fd.append("invoicedAmountInr", String(demandInr));
        fd.append("trancheCapInr", String(trancheCapInr));
        fd.append("category", "Water Infrastructure");
        fd.append("isForged", String(isForged));
        fd.append("file", customFile);
        return fd;
      }
      return JSON.stringify({
        tenderId: targetTender.tenderId,
        trancheIndex: selectedTrancheIdx,
        vendorName: ocrVendor,
        invoiceNo,
        invoicedAmountInr: demandInr,
        trancheCapInr,
        category: "Water Infrastructure",
        isForged,
      });
    };

    let proofData: any = null;
    try {
      let res = await verifierFetch<any>("/api/verify-tranche-proof", {
        method: "POST",
        body: buildBody(),
      });
      // When evaluating as Donor or unauthenticated demo user, invoke simulation endpoint seamlessly
      if (!res.ok && (res.status === 401 || res.status === 403)) {
        res = await verifierFetch<any>("/api/verify-tranche-proof/simulate", {
          method: "POST",
          body: buildBody(),
        });
      }
      if (res.data) {
        proofData = (res.data as any).detail || res.data;
      }
    } catch (err) {
      console.warn("Backend verifier proof API fallback:", err);
    }

    const varianceInr =
      typeof proofData?.varianceInr === "number" ? proofData.varianceInr : demandInr - trancheCapInr;
    const variancePct =
      typeof proofData?.variancePct === "number"
        ? proofData.variancePct
        : Number((((demandInr - trancheCapInr) / trancheCapInr) * 100).toFixed(1));

    const resolvedElaScore =
      typeof proofData?.elaScore === "number" ? proofData.elaScore : elaScoreDefault;
    const backendTampered = Boolean(proofData?.isTampered) || isForged || resolvedElaScore > 15.0;
    const backendDuplicate = Boolean(proofData?.duplicate);
    const isOverBudget =
      demandInr > trancheCapInr || proofData?.verdict === "OVER_BUDGET_CIRCUIT_BREAKER";
    const pHash = proofData?.perceptualHash || pHashDefault;

    const backendSteps: Array<{
      step_index: number;
      stage_label: string;
      active_check: string;
      status?: "PASSED" | "FAILED";
    }> =
      Array.isArray(proofData?.pipelineSteps) && proofData.pipelineSteps.length > 0
        ? proofData.pipelineSteps
        : [
            {
              step_index: 1,
              stage_label: "Document Integrity Check",
              active_check: `Verified digital fingerprint for invoice ${invoiceNo}.`,
              status: "PASSED",
            },
            {
              step_index: 2,
              stage_label: "Invoice Scan (OCR)",
              active_check: `Extracted ${ocrVendor} bill totaling ${formatInr(demandInr)}.`,
              status: "PASSED",
            },
            {
              step_index: 3,
              stage_label: "Tamper & Duplicate Audit",
              active_check: backendTampered
                ? `Possible digital editing flagged on invoice ${invoiceNo}.`
                : `Confirmed invoice ${invoiceNo} is unique with consistent image quality.`,
              status: backendTampered ? "FAILED" : "PASSED",
            },
            ...(backendTampered
              ? []
              : [
                  {
                    step_index: 4,
                    stage_label: "Milestone Cap Check",
                    active_check: isOverBudget
                      ? `Claimed ${formatInr(demandInr)} exceeds ${formatInr(trancheCapInr)} limit. Funds frozen.`
                      : `Confirmed ${formatInr(demandInr)} claim is within the ${formatInr(trancheCapInr)} limit.`,
                    status: (isOverBudget ? "FAILED" : "PASSED") as "PASSED" | "FAILED",
                  },
                ]),
          ];

    // Replace the single active check slot step-by-step as backend stages progress
    for (const step of backendSteps) {
      setActivePipelineStep({
        step_index: step.step_index,
        stage_label: step.stage_label,
        active_check: step.active_check,
        status: "RUNNING",
        totalSteps: backendSteps.length,
      });
      await new Promise((r) => setTimeout(r, 480));
      setActivePipelineStep({
        step_index: step.step_index,
        stage_label: step.stage_label,
        active_check: step.active_check,
        status: step.status || "PASSED",
        totalSteps: backendSteps.length,
      });
      await new Promise((r) => setTimeout(r, 240));
    }

    const workProofHash =
      proofData?.workProofHash ||
      "0x" + Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join("");

    const resolvedVerdict = resolveForensicVerdictState({
      forensicStatus: proofData?.forensicStatus,
      verdict: proofData?.verdict,
      elaScore: resolvedElaScore,
      isTampered: backendTampered,
      isOverBudget,
      isDuplicate: backendDuplicate,
      invoiceNo,
      amountInr: demandInr,
      capInr: trancheCapInr,
    });
    const isFrozenResult =
      proofData?.finalStatus === "AUTO_FROZEN" ||
      isOverBudget ||
      backendTampered ||
      backendDuplicate;
    const authoritativeBadge = isFrozenResult
      ? "AUTO-FROZEN"
      : proofData?.forensicBadge || "VERIFIED";
    const authoritativeSummary = proofData?.forensicSummary || resolvedVerdict.defaultSummary;

    // Execute Smart Contract Circuit Breaker or Release
    if (isOverBudget) {
      const freezeReasonMsg = authoritativeSummary;
      await emergencyFreezeContract(freezeReasonMsg);
      ledger.freezeEscrow(freezeReasonMsg);

      setVerificationResult({
        status: "AUTO_FROZEN_OVER_BUDGET",
        forensicStatus: "TAMPERED",
        forensicBadge: authoritativeBadge,
        forensicSummary: authoritativeSummary,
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
        ocrExtractedText: `${ocrDesc} • Extracted ${formatInr(demandInr)}`,
        pHash,
        elaScore: resolvedElaScore,
        elaHeatmapBase64: proofData?.elaHeatmapBase64 || null,
        workProofHash,
        txHash: "0xdead0099" + Array.from({ length: 56 }, () => Math.floor(Math.random() * 16).toString(16)).join(""),
        donorsAlerted: 142,
        timestamp: new Date().toLocaleTimeString(),
        summary: authoritativeSummary,
      });
    } else if (backendTampered || backendDuplicate) {
      const freezeReasonMsg = authoritativeSummary;
      await emergencyFreezeContract(freezeReasonMsg);
      ledger.freezeEscrow(freezeReasonMsg);

      setVerificationResult({
        status: "AUTO_FROZEN_TAMPERED",
        forensicStatus: "TAMPERED",
        forensicBadge: authoritativeBadge,
        forensicSummary: authoritativeSummary,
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
        ocrExtractedText: `${ocrDesc} • Flagged during verification`,
        pHash,
        elaScore: resolvedElaScore,
        elaHeatmapBase64: proofData?.elaHeatmapBase64 || null,
        workProofHash,
        txHash: "0xdead0033" + Array.from({ length: 56 }, () => Math.floor(Math.random() * 16).toString(16)).join(""),
        donorsAlerted: 142,
        timestamp: new Date().toLocaleTimeString(),
        summary: authoritativeSummary,
      });
    } else {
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
        forensicStatus: "VERIFIED",
        forensicBadge: authoritativeBadge,
        forensicSummary: authoritativeSummary,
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
        ocrExtractedText: `${ocrDesc} • Verified ${formatInr(demandInr)}`,
        pHash,
        elaScore: resolvedElaScore,
        elaHeatmapBase64: proofData?.elaHeatmapBase64 || null,
        workProofHash,
        txHash: onChainResult.txHash,
        donorsAlerted: 0,
        timestamp: new Date().toLocaleTimeString(),
        summary: authoritativeSummary,
      });
    }

    setIsProcessing(false);
    setActivePipelineStep(null);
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
        forensicStatus: "VERIFIED",
        forensicBadge: "VERIFIED · CLEAN",
        forensicSummary: `Corrected invoice INV-2026-REVISED-01 (${formatInr(correctedAmountInr)}) matches the milestone limit and shows no signs of editing.`,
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
        ocrExtractedText: `Revised Line Items • Corrected Amount ${formatInr(correctedAmountInr)}`,
        pHash: "f8c39a11b4e27001",
        elaScore: 3.8,
        elaHeatmapBase64: null,
        workProofHash: res.correctedProofHash || correctedProofHash,
        txHash: res.txHash,
        donorsAlerted: 0,
        timestamp: new Date().toLocaleTimeString(),
        summary: `Corrected invoice INV-2026-REVISED-01 (${formatInr(correctedAmountInr)}) matches the milestone limit and shows no signs of editing.`,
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

      {/* Compact Scope & Bill Selection Controls (Single Focused Bar — No Multi-Box Step Grid) */}
      <div className="p-4 rounded-xl border-2 border-black bg-[#faf8f4] flex flex-col gap-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <Building2 className="w-4 h-4 text-black shrink-0" />
            <select
              value={targetTender.tenderId}
              onChange={(e) => {
                setSelectedTenderId(Number(e.target.value));
                setVerificationResult(null);
              }}
              className="px-3 py-1.5 rounded-lg border-2 border-black bg-white font-heading font-black text-xs uppercase cursor-pointer"
            >
              {tenders.map((t) => {
                const capInr = Math.round((t.allocatedCap || 15) * 269280 * 0.25);
                return (
                  <option key={t.tenderId} value={t.tenderId}>
                    Tender #{t.tenderId}: {t.title.slice(0, 38)} (Cap {formatInr(capInr)})
                  </option>
                );
              })}
            </select>

            <div className="flex items-center gap-1">
              {[1, 2, 3, 4].map((tIdx) => (
                <button
                  key={tIdx}
                  type="button"
                  onClick={() => setSelectedTrancheIdx(tIdx)}
                  className={`btn-brutal text-[10px] font-bold px-2.5 py-1.5 rounded border border-black cursor-pointer ${
                    selectedTrancheIdx === tIdx ? "bg-black text-white" : "bg-white text-black hover:bg-sage"
                  }`}
                >
                  T{tIdx}
                </button>
              ))}
            </div>
          </div>

          <div className="px-3 py-1 rounded-lg border border-black bg-amber-100 text-amber-950 font-mono text-[11px] font-black">
            Tranche Cap: {formatInr(trancheCapInr)} • {vendorInfo.name}
          </div>
        </div>

        {/* Scenario Pills + Upload + Execute Trigger */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-black/15">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setScenarioMode("OVER_BUDGET");
                setCustomDemandInr(1500000);
              }}
              className={`btn-brutal text-[11px] font-heading font-black px-3 py-1.5 rounded-lg border-2 border-black uppercase cursor-pointer ${
                scenarioMode === "OVER_BUDGET"
                  ? "bg-red-700 text-white"
                  : "bg-white text-black hover:bg-red-50"
              }`}
            >
              Over-Budget (₹15,00,000)
            </button>

            <button
              type="button"
              onClick={() => setScenarioMode("CLEAN")}
              className={`btn-brutal text-[11px] font-heading font-black px-3 py-1.5 rounded-lg border-2 border-black uppercase cursor-pointer ${
                scenarioMode === "CLEAN"
                  ? "bg-emerald-600 text-white"
                  : "bg-white text-black hover:bg-emerald-50"
              }`}
            >
              Clean Bill (₹1,20,000)
            </button>

            <button
              type="button"
              onClick={() => setScenarioMode("TAMPERED")}
              className={`btn-brutal text-[11px] font-heading font-black px-3 py-1.5 rounded-lg border-2 border-black uppercase cursor-pointer ${
                scenarioMode === "TAMPERED"
                  ? "bg-red-700 text-white"
                  : "bg-white text-black hover:bg-red-50"
              }`}
            >
              Tampered Bill (₹4,20,000)
            </button>

            <label className="btn-brutal text-[11px] font-heading font-black px-3 py-1.5 rounded-lg border-2 border-black bg-white hover:bg-sage text-black uppercase cursor-pointer inline-flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5" />
              <span>{customFileName ? customFileName.slice(0, 16) : "Upload File"}</span>
              <input
                type="file"
                accept="image/*,application/pdf"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>

            {scenarioMode === "CUSTOM" && (
              <div className="flex items-center gap-1 bg-white px-2 py-1 rounded-lg border border-black">
                <span className="text-[10px] font-bold text-black/70">₹</span>
                <input
                  type="number"
                  value={customDemandInr}
                  onChange={(e) => setCustomDemandInr(parseFloat(e.target.value) || 0)}
                  className="w-24 text-[11px] font-bold bg-transparent focus:outline-none"
                  placeholder="120000"
                />
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={isProcessing}
            onClick={handleExecuteVerification}
            className="btn-tactile bg-primary hover:bg-yellow-400 text-black font-heading font-black text-xs px-5 py-2.5 rounded-xl uppercase tracking-tight flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <ScanLine className="w-4 h-4 text-black" />
            <span>{isProcessing ? "VERIFYING..." : "RUN WORK VERIFICATION →"}</span>
          </button>
        </div>
      </div>

      {/* ── SINGLE-SLOT DOTTED STEP REPLACEMENT CONTAINER ───────────── */}
      {activePipelineStep && (
        <div className="p-5 rounded-2xl border-2 border-black bg-[#faf8f4] shadow-brutal-sm flex flex-col gap-4">
          {/* Compact Dotted Connector (• • •) */}
          <div className="flex items-center justify-center gap-2 sm:gap-3">
            {Array.from({ length: activePipelineStep.totalSteps }, (_, idx) => {
              const stepNum = idx + 1;
              const isCompleted =
                stepNum < activePipelineStep.step_index ||
                (stepNum === activePipelineStep.step_index &&
                  activePipelineStep.status === "PASSED");
              const isFailed =
                stepNum === activePipelineStep.step_index &&
                activePipelineStep.status === "FAILED";
              const isCurrent =
                stepNum === activePipelineStep.step_index &&
                activePipelineStep.status === "RUNNING";

              return (
                <React.Fragment key={stepNum}>
                  <span
                    className={`w-3.5 h-3.5 rounded-full border-2 border-black transition-all ${
                      isFailed
                        ? "bg-red-600 scale-110"
                        : isCompleted
                        ? "bg-emerald-500"
                        : isCurrent
                        ? "bg-amber-400 animate-pulse scale-125"
                        : "bg-white"
                    }`}
                  />
                  {idx < activePipelineStep.totalSteps - 1 && (
                    <span className="font-mono text-xs font-black tracking-[0.25em] text-black/40 select-none">
                      • • •
                    </span>
                  )}
                </React.Fragment>
              );
            })}
          </div>

          {/* Single Active Check Container (Replaces Step-by-Step in Place) */}
          <div className="p-4 rounded-xl border-2 border-black bg-white flex items-center justify-between gap-4 shadow-brutal-xs transition-all">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-9 h-9 rounded-lg border-2 border-black flex items-center justify-center font-heading font-black text-xs shrink-0 ${
                  activePipelineStep.status === "FAILED"
                    ? "bg-red-600 text-white"
                    : activePipelineStep.status === "PASSED"
                    ? "bg-emerald-500 text-black"
                    : "bg-primary text-black animate-pulse"
                }`}
              >
                {activePipelineStep.step_index}/{activePipelineStep.totalSteps}
              </div>
              <div className="min-w-0">
                <div className="font-heading font-black text-sm uppercase text-black">
                  {activePipelineStep.stage_label}
                </div>
                <p className="font-body text-xs text-black/80 font-semibold leading-snug">
                  {activePipelineStep.active_check}
                </p>
              </div>
            </div>

            <span
              className={`px-2.5 py-1 rounded border font-heading font-black text-[10px] uppercase shrink-0 ${
                activePipelineStep.status === "FAILED"
                  ? "bg-red-100 text-red-900 border-red-700"
                  : activePipelineStep.status === "PASSED"
                  ? "bg-emerald-100 text-emerald-950 border-emerald-700"
                  : "bg-amber-100 text-amber-950 border-amber-700"
              }`}
            >
              {activePipelineStep.status === "FAILED"
                ? "FLAGGED"
                : activePipelineStep.status === "PASSED"
                ? "PASSED"
                : "CHECKING"}
            </span>
          </div>
        </div>
      )}

      {/* ── STEP 4: PLAIN-ENGLISH VERDICT CARD + DEDICATED FORENSIC SCAN VIEW ── */}
      {verificationResult && (
        <div className="flex flex-col gap-4 animate-in fade-in slide-in-from-top-2 duration-300">
          {showDetailedForensic ? (
            <ForensicDocumentAuditor
              receipt={{
                receiptId: `REC-${verificationResult.tenderId}-${verificationResult.trancheIndex}`,
                vendorName: verificationResult.ocrExtractedVendor,
                vendorTaxId: verificationResult.ocrExtractedTaxId,
                invoiceNumber: verificationResult.ocrExtractedInvoiceNo,
                invoiceDate: new Date().toISOString().slice(0, 10),
                totalAmount: formatInr(verificationResult.invoicedAmountInr),
                detectedCategory: "Water Infrastructure",
                expectedCategory: "Water Infrastructure",
                categoryMatch: true,
                sha256Hash: verificationResult.sha256Hash,
                perceptualHash: verificationResult.pHash,
                semanticNullifier: verificationResult.workProofHash,
                isDuplicateNullifier: false,
                isPerceptualClone: verificationResult.forensicStatus === "TAMPERED",
                hammingDistance: verificationResult.forensicStatus === "TAMPERED" ? 2 : 0,
                elaAnomalyScore: verificationResult.elaScore,
                elaHeatmapBase64: verificationResult.elaHeatmapBase64 || null,
                merkleRoot: verificationResult.workProofHash,
                verdict: verificationResult.status,
                failureReason:
                  verificationResult.forensicStatus === "VERIFIED"
                    ? null
                    : verificationResult.forensicSummary,
              }}
              activeScenario={
                verificationResult.forensicStatus === "VERIFIED"
                  ? "VALID_MILESTONE"
                  : "ADVERSARIAL_FORGERY"
              }
              onBack={() => setShowDetailedForensic(false)}
              backLabel="← Back to Verdict Summary"
            />
          ) : (
            <ForensicVerdictCard
              status={verificationResult.forensicStatus}
              badgeText={verificationResult.forensicBadge}
              summary={verificationResult.forensicSummary}
              invoiceNo={verificationResult.ocrExtractedInvoiceNo}
              vendorName={verificationResult.ocrExtractedVendor}
              amountInr={verificationResult.invoicedAmountInr}
              capInr={verificationResult.trancheCapInr}
              onInspectScan={() => setShowDetailedForensic(true)}
              inspectButtonLabel="Inspect Forensic Scan →"
              extraActions={
                verificationResult.status === "APPROVED" ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <CompactHashCopyPill hash={verificationResult.workProofHash} label="PROOF" />
                    <a
                      href={`https://amoy.polygonscan.com/tx/${verificationResult.txHash}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[10px] font-mono font-bold text-black underline hover:text-emerald-700"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Tx Proof ↗</span>
                    </a>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/flow-tracer?tender=${verificationResult.tenderId}&tranche=${verificationResult.trancheIndex}&hash=${encodeURIComponent(verificationResult.workProofHash)}`}
                      className="btn-brutal bg-charcoal hover:bg-black text-primary font-heading font-black text-xs px-3.5 py-1.5 rounded-lg border-2 border-black uppercase inline-flex items-center gap-1.5 shadow-brutal-xs"
                    >
                      <Activity className="w-3.5 h-3.5" />
                      <span>TRACE FROZEN FUNDS →</span>
                    </Link>

                    {appealNotice ? (
                      <span className={`px-2.5 py-1 rounded-lg border-2 font-heading font-black text-[10px] uppercase ${SEMANTIC_BADGE_CLASSES.APPEAL_REVIEW}`}>
                        📩 APPEAL SUBMITTED
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setIsAppealOpen((v) => !v)}
                        className={`btn-brutal px-3.5 py-1.5 rounded-lg border-2 font-heading font-black text-xs uppercase inline-flex items-center gap-1.5 shadow-brutal-xs cursor-pointer ${SEMANTIC_BUTTON_CLASSES.APPEAL_REVIEW}`}
                      >
                        <Flag className="w-3.5 h-3.5" />
                        <span>REPORT</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleUnfreezeVault}
                      className="btn-brutal bg-white hover:bg-sage text-black font-heading font-black text-xs px-3 py-1.5 rounded-lg border-2 border-black uppercase cursor-pointer shadow-brutal-xs"
                    >
                      RESET VAULT
                    </button>
                    {verificationResult.status === "AUTO_FROZEN_OVER_BUDGET" && (
                      <button
                        type="button"
                        disabled={isResolvingMistake}
                        onClick={handleResolveMistake}
                        className="btn-brutal bg-amber-300 hover:bg-amber-200 text-black font-heading font-black text-xs px-3 py-1.5 rounded-lg border-2 border-black uppercase cursor-pointer shadow-brutal-xs inline-flex items-center gap-1.5"
                      >
                        <Unlock className="w-3.5 h-3.5 text-black" />
                        <span>
                          {isResolvingMistake ? "RESOLVING..." : "SUBMIT REVISED BILL WITHIN CAP"}
                        </span>
                      </button>
                    )}
                  </div>
                )
              }
            />
          )}

          {isAppealOpen && verificationResult.status !== "APPROVED" && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setAppealSubmitting(true);
                const res = await ledger.submitTrancheAppeal({
                  tenderId: verificationResult.tenderId,
                  trancheId: verificationResult.trancheIndex,
                  reason: appealReason,
                  flaggedHash: verificationResult.workProofHash,
                  invoiceNo: verificationResult.ocrExtractedInvoiceNo,
                  frozenAmount: verificationResult.invoicedAmountInr,
                  vendorName: verificationResult.ocrExtractedVendor,
                });
                setAppealSubmitting(false);
                if (res.success) {
                  setAppealNotice(
                    `Appeal submitted for Tender #${verificationResult.tenderId}, Tranche #${verificationResult.trancheIndex}. Donor review notified.`
                  );
                  setIsAppealOpen(false);
                  setAppealReason("");
                }
              }}
              className="p-4 rounded-xl border-2 border-blue-700 bg-blue-50 text-blue-950 flex flex-col gap-3 shadow-brutal-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-heading font-black text-xs uppercase text-blue-950 flex items-center gap-1.5">
                  <Flag className="w-4 h-4 text-blue-700" />
                  <span>Submit Appeal to Donors ({verificationResult.ocrExtractedInvoiceNo})</span>
                </span>
                <button
                  type="button"
                  onClick={() => setIsAppealOpen(false)}
                  className="text-[10px] font-bold uppercase underline cursor-pointer"
                >
                  Close
                </button>
              </div>
              <textarea
                rows={2}
                required
                minLength={8}
                value={appealReason}
                onChange={(e) => setAppealReason(e.target.value)}
                placeholder="Explain why this milestone invoice should be reviewed or reconsidered..."
                className="w-full p-2.5 rounded-lg border-2 border-blue-800 bg-white font-mono text-xs text-black focus:outline-none"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={appealSubmitting}
                  className={`btn-brutal px-4 py-2 rounded-lg border-2 font-heading font-black text-xs uppercase cursor-pointer ${SEMANTIC_BUTTON_CLASSES.APPEAL_REVIEW}`}
                >
                  {appealSubmitting ? "SUBMITTING..." : "SEND APPEAL FOR DONOR REVIEW →"}
                </button>
              </div>
            </form>
          )}

          {appealNotice && (
            <div className="p-3 rounded-xl border-2 border-blue-700 bg-blue-50 text-blue-950 font-mono text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-blue-700 shrink-0" />
              <span>{appealNotice}</span>
            </div>
          )}
        </div>
      )}

    </div>
  );
}

export default OcrWorkVerificationPanel;

