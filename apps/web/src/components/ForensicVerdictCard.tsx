"use client";

import React from "react";
import { ShieldCheck, ShieldAlert, AlertTriangle, ArrowRight } from "lucide-react";
import { formatInr } from "@/lib/currency";
import {
  SEMANTIC_BADGE_CLASSES,
  SEMANTIC_PANEL_CLASSES,
  type SemanticFinancialState,
} from "@/lib/semantic-colors";

export type ForensicVerdictStatus = "VERIFIED" | "REVIEW" | "TAMPERED";

export interface ForensicReceiptShape {
  receiptId: string;
  vendorName: string;
  vendorTaxId: string;
  invoiceNumber: string;
  invoiceDate: string;
  totalAmount: string;
  detectedCategory: string;
  expectedCategory: string;
  categoryMatch: boolean;
  sha256Hash: string;
  perceptualHash: string;
  semanticNullifier: string;
  isDuplicateNullifier: boolean;
  duplicatePoolSource?: string | null;
  isPerceptualClone: boolean;
  hammingDistance: number;
  elaAnomalyScore: number;
  elaHeatmapBase64?: string | null;
  merkleRoot: string;
  verdict?: string;
  forensicStatus?: ForensicVerdictStatus;
  forensicBadge?: string;
  forensicSummary?: string;
  failureReason?: string | null;
}

export function resolveForensicVerdictState(params: {
  forensicStatus?: string | null;
  verdict?: string | null;
  elaScore?: number;
  isTampered?: boolean;
  isOverBudget?: boolean;
  isDuplicate?: boolean;
  invoiceNo?: string;
  amountInr?: number;
  capInr?: number;
}): {
  status: ForensicVerdictStatus;
  semanticState: SemanticFinancialState;
  badgeText: string;
  defaultSummary: string;
} {
  const rawStatus = (params.forensicStatus || "").toUpperCase();
  const rawVerdict = (params.verdict || "").toUpperCase();
  const score = Number(params.elaScore ?? 4.2);
  const amountText = formatInr(Number(params.amountInr || 0));
  const inv = params.invoiceNo || "this invoice";

  let status: ForensicVerdictStatus = "VERIFIED";
  if (rawStatus === "TAMPERED" || rawStatus === "FROZEN") {
    status = "TAMPERED";
  } else if (rawStatus === "REVIEW") {
    status = "REVIEW";
  } else if (rawStatus === "VERIFIED" || rawStatus === "CLEAN") {
    status = "VERIFIED";
  } else if (
    params.isTampered ||
    params.isOverBudget ||
    params.isDuplicate ||
    score > 15.0 ||
    rawVerdict.includes("FROZEN") ||
    rawVerdict.includes("TAMPERED") ||
    rawVerdict.includes("REJECTED") ||
    rawVerdict.includes("BLOCKED") ||
    rawVerdict.includes("OVER_BUDGET") ||
    rawVerdict.includes("ANOMALY")
  ) {
    status = "TAMPERED";
  } else if (score >= 8.0) {
    status = "REVIEW";
  }

  if (status === "TAMPERED") {
    const defaultSummary = params.isDuplicate
      ? `Invoice ${inv} (${amountText}) was already submitted under another tranche, so payout is blocked.`
      : params.isOverBudget && params.capInr
      ? `Claimed ${amountText} exceeds the ${formatInr(params.capInr)} milestone limit, so payout is frozen.`
      : `Possible editing was detected on invoice ${inv} (${amountText}), so escrow funds are frozen.`;

    return {
      status,
      semanticState: "BLOCKED_ALERT",
      badgeText: params.isDuplicate
        ? "BLOCKED · DUPLICATE"
        : params.isOverBudget
        ? "FROZEN · OVER BUDGET"
        : "TAMPERED · FROZEN",
      defaultSummary,
    };
  }

  if (status === "REVIEW") {
    return {
      status,
      semanticState: "ACTIVE_ESCROW",
      badgeText: "REVIEW RECOMMENDED",
      defaultSummary: `Invoice ${inv} (${amountText}) passed automated checks, though minor image compression differences should be reviewed.`,
    };
  }

  return {
    status: "VERIFIED",
    semanticState: "VERIFIED_FLOW",
    badgeText: "VERIFIED · CLEAN",
    defaultSummary: `Invoice ${inv} (${amountText}) matches the milestone budget and shows no signs of editing.`,
  };
}

export interface ForensicVerdictCardProps {
  status: ForensicVerdictStatus;
  badgeText?: string;
  summary: string;
  invoiceNo?: string;
  vendorName?: string;
  amountInr?: number;
  amountLabel?: string;
  capInr?: number;
  onInspectScan?: () => void;
  inspectButtonLabel?: string;
  extraActions?: React.ReactNode;
}

export function ForensicVerdictCard({
  status,
  badgeText,
  summary,
  invoiceNo,
  vendorName,
  amountInr,
  amountLabel,
  capInr,
  onInspectScan,
  inspectButtonLabel = "Inspect Forensic Scan →",
  extraActions,
}: ForensicVerdictCardProps) {
  const semanticState: SemanticFinancialState =
    status === "VERIFIED"
      ? "VERIFIED_FLOW"
      : status === "REVIEW"
      ? "ACTIVE_ESCROW"
      : "BLOCKED_ALERT";

  const defaultBadge =
    status === "VERIFIED"
      ? "VERIFIED · CLEAN"
      : status === "REVIEW"
      ? "REVIEW RECOMMENDED"
      : "TAMPERED · FROZEN";

  const iconBgClass =
    status === "VERIFIED"
      ? "bg-emerald-500 text-black"
      : status === "REVIEW"
      ? "bg-amber-400 text-black"
      : "bg-red-700 text-white";

  const formattedAmount =
    amountLabel || (amountInr !== undefined ? formatInr(amountInr) : "₹0 INR");

  return (
    <div
      className={`p-4 sm:p-5 rounded-2xl border-2 shadow-brutal flex flex-col gap-3.5 font-mono text-xs ${SEMANTIC_PANEL_CLASSES[semanticState]}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-9 h-9 rounded-xl border-2 border-black flex items-center justify-center shrink-0 shadow-brutal-2xs ${iconBgClass}`}
          >
            {status === "VERIFIED" ? (
              <ShieldCheck className="w-5 h-5" />
            ) : status === "REVIEW" ? (
              <AlertTriangle className="w-5 h-5" />
            ) : (
              <ShieldAlert className="w-5 h-5" />
            )}
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-2.5 py-0.5 rounded border font-heading font-black text-[10px] uppercase tracking-wide ${SEMANTIC_BADGE_CLASSES[semanticState]}`}
              >
                {badgeText || defaultBadge}
              </span>
              {invoiceNo && (
                <span className="font-bold text-black/80 text-[11px]">
                  {invoiceNo}
                </span>
              )}
            </div>
            {vendorName && (
              <div className="text-[11px] font-bold text-black/75 truncate mt-0.5">
                {vendorName}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="bg-white px-3 py-1.5 rounded-lg border-2 border-black text-right shadow-brutal-2xs">
            <span className="block text-[9px] font-bold uppercase text-black/60">
              Invoice Amount
            </span>
            <span className="font-heading font-black text-sm text-black">
              {formattedAmount}
            </span>
          </div>
          {capInr !== undefined && capInr > 0 && (
            <div className="bg-white/80 px-3 py-1.5 rounded-lg border border-black/40 text-right hidden sm:block">
              <span className="block text-[9px] font-bold uppercase text-black/60">
                Milestone Cap
              </span>
              <span className="font-heading font-black text-sm text-black">
                {formatInr(capInr)}
              </span>
            </div>
          )}
        </div>
      </div>

      <p className="font-body text-xs sm:text-sm font-semibold text-black leading-relaxed bg-white/85 px-3.5 py-2.5 rounded-xl border border-black/25">
        {summary}
      </p>

      {(onInspectScan || extraActions) && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex flex-wrap items-center gap-2">{extraActions}</div>
          {onInspectScan && (
            <button
              type="button"
              onClick={onInspectScan}
              className="btn-brutal px-4 py-2 rounded-xl border-2 border-black bg-white hover:bg-primary text-black font-heading font-black text-xs uppercase inline-flex items-center gap-1.5 shadow-brutal-xs cursor-pointer ml-auto"
            >
              <span>{inspectButtonLabel}</span>
              {!inspectButtonLabel.includes("→") && <ArrowRight className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
