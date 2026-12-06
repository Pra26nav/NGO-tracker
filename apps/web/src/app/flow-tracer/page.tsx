"use client";

import React, { useState, useMemo, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useLedger } from "@/context/ledger-context";
import { ethToInrRaw, formatInr } from "@/lib/currency";
import {
  SEMANTIC_BADGE_CLASSES,
  SEMANTIC_SOFT_BADGE_CLASSES,
  SEMANTIC_BUTTON_CLASSES,
} from "@/lib/semantic-colors";
import {
  ShieldAlert,
  ArrowRight,
  Copy,
  Check,
  Activity,
  FileText,
  AlertOctagon,
  Hash,
  FolderKanban,
  Flag,
  Coins,
} from "lucide-react";

type MilestoneUiStatus = "VERIFIED" | "DISBURSED" | "ACTIVE" | "FROZEN" | "APPEAL_PENDING";
type MovementType = "DEPOSIT" | "DISBURSED" | "FROZEN" | "APPEAL";

interface MilestoneCheckpoint {
  id: string;
  tenderId: number;
  trancheId: number;
  name: string;
  tenderName: string;
  vendorName: string;
  timestamp: string;
  capInr: number;
  status: MilestoneUiStatus;
  statusLabel: string;
  hash: string;
  summary: string;
}

interface FundMovement {
  id: string;
  hash: string;
  displayRef: string;
  timestamp: string;
  from: string;
  to: string;
  amountInr: number;
  milestoneCapInr?: number;
  type: MovementType;
  statusLabel: string;
  reasonTag?: string;
  tenderId?: number;
  trancheId?: number;
  details: string;
}

function FlowTracerInner() {
  const ledger = useLedger();
  const searchParams = useSearchParams();
  const txQuery = searchParams.get("tx");
  const tenderParam = searchParams.get("tender");
  const trancheParam = searchParams.get("tranche");
  const hashParam = searchParams.get("hash");

  const hasContextFilter = Boolean(tenderParam || trancheParam || hashParam || txQuery);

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

  const [movementFilter, setMovementFilter] = useState<"ALL" | "DEPOSITS" | "DISBURSED" | "FROZEN">("ALL");
  const [selectedMovement, setSelectedMovement] = useState<FundMovement | null>(null);
  const [selectedCheckpoint, setSelectedCheckpoint] = useState<MilestoneCheckpoint | null>(null);
  const [copiedRef, setCopiedRef] = useState<string | null>(null);

  const handleCopy = (text: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedRef(text);
      setTimeout(() => setCopiedRef(null), 1800);
    }
  };

  // ── Zone 2: Active Contribution Summary ───────────────────────────
  const activeContribution = useMemo(() => {
    const matchedTx = txQuery
      ? ledger.recentTxs.find(
          (t) =>
            t.txHash.toLowerCase() === txQuery.toLowerCase() ||
            t.id.toLowerCase() === txQuery.toLowerCase() ||
            (t.utrNumber && t.utrNumber.toLowerCase() === txQuery.toLowerCase())
        )
      : null;

    const tx = matchedTx || ledger.latestDonorTx || ledger.recentTxs.find((t) => (t.amountInr || 0) > 0);
    const amountInr = tx
      ? tx.amountInr && tx.amountInr > 0
        ? tx.amountInr
        : ethToInrRaw(tx.amountEth || 0)
      : 1000000;
    const reference = tx?.utrNumber || tx?.txHash || "ICICI90231998";
    const fullHash = tx?.txHash || "0x4f7088c2419a4e21b8f0471c9d648210375a004b901a8df9e874100c82fbcddf";

    return {
      amountInr: amountInr > 0 ? amountInr : 1000000,
      rail: tx?.rail || "Instant UPI / QR",
      purpose: tx?.purpose || "Clean Water Infrastructure",
      reference,
      fullHash,
      donor: tx?.donor || "Verified Donor Contribution",
      timestamp: tx?.timestamp || "Active Escrow Pool",
    };
  }, [txQuery, ledger.recentTxs, ledger.latestDonorTx]);

  // ── Zone 3 Left: Milestone Status List ────────────────────────────
  const milestoneCheckpoints = useMemo<MilestoneCheckpoint[]>(() => {
    const base: Array<{
      id: string;
      tenderId: number;
      trancheId: number;
      name: string;
      tenderName: string;
      vendorName: string;
      timestamp: string;
      capInr: number;
      defaultStatus: MilestoneUiStatus;
      hash: string;
      summary: string;
    }> = [
      {
        id: "T4-M1",
        tenderId: 4,
        trancheId: 1,
        name: "Deep Borewell Drilling & PVC Casing",
        tenderName: "Clean Water Infrastructure (Tender #4)",
        vendorName: "Maharashtra Borewell & PVC Supply Co.",
        timestamp: "12 mins ago",
        capInr: 1000000,
        defaultStatus: "DISBURSED",
        hash: "0x7fa281c900e5ba3322119944aaccbb887766554433221100ffeeddccbbaa9988",
        summary: "Site photos and GST invoice matched the milestone limit and funds were released to the vendor.",
      },
      {
        id: "T4-M2",
        tenderId: 4,
        trancheId: 2,
        name: "Solar Submersible Pump & Inverter Setup",
        tenderName: "Clean Water Infrastructure (Tender #4)",
        vendorName: "SunVolt Rural Electrification Pvt Ltd",
        timestamp: "Active Tranche",
        capInr: 1245000,
        defaultStatus: "ACTIVE",
        hash: "0x6a11bb22cc33dd44ee55ff6600112233445566778899aabbccddeeff00112233",
        summary: "Escrow funds are reserved in this milestone tranche pending final delivery bill verification.",
      },
      {
        id: "T3-M1",
        tenderId: 3,
        trancheId: 1,
        name: "Maternal Health Diagnostic Equipment",
        tenderName: "Maternal Health Clinic (Tender #3)",
        vendorName: "Apex Medical Systems Ltd",
        timestamp: "2 hrs ago",
        capInr: 3366000,
        defaultStatus: "VERIFIED",
        hash: "0x55aa66bb77cc88dd99ee00ff112233445566778899aabbccddeeff0011223344",
        summary: "Vendor equipment invoice passed integrity checks and is approved for scheduled payout.",
      },
      {
        id: "T2-M2",
        tenderId: 2,
        trancheId: 2,
        name: "School Solar Microgrid Battery Storage",
        tenderName: "Off-Grid Solar Microgrid (Tender #2)",
        vendorName: "Tata Power Solar Systems",
        timestamp: "Active Tranche",
        capInr: 4039200,
        defaultStatus: "ACTIVE",
        hash: "0x44bb55cc66dd77ee88ff9900112233445566778899aabbccddeeff0011223344",
        summary: "Milestone budget locked in escrow and ready for work proof submission.",
      },
      {
        id: "T1-M3",
        tenderId: 1,
        trancheId: 3,
        name: "Rural Digital Classroom Tablets & Routers",
        tenderName: "Digital Literacy Center (Tender #1)",
        vendorName: "EdTech Rural Distribution Hub",
        timestamp: "5 hrs ago",
        capInr: 2692800,
        defaultStatus: "DISBURSED",
        hash: "0x33cc44dd55ee66ff77aa88bb9900112233445566778899aabbccddeeff001122",
        summary: "Delivery receipts verified cleanly and settlement completed to the designated vendor.",
      },
    ];

    const resolved = base.map((item) => {
      const key = `${item.tenderId}-${item.trancheId}`;
      const blocked = ledger.blockedTranches?.[key];
      const appeal = ledger.trancheAppeals?.[key];

      let status: MilestoneUiStatus = item.defaultStatus;
      let statusLabel =
        status === "DISBURSED"
          ? "Disbursed"
          : status === "VERIFIED"
          ? "Verified"
          : "Active Escrow";
      let summary = item.summary;

      if (appeal?.status === "APPEAL_PENDING" || appeal?.status === "PENDING_DONOR_REVIEW") {
        status = "APPEAL_PENDING";
        statusLabel = "Appeal Pending";
        summary = `NGO appeal submitted for donor review: ${appeal.reason}`;
      } else if (blocked?.isFrozen || blocked?.status === "FROZEN" || blocked?.status === "BLOCKED") {
        status = "FROZEN";
        statusLabel = "Auto-Frozen";
        summary = blocked.blockReason || "Automatically frozen due to a flagged proof or cap alert.";
      }

      return {
        ...item,
        status,
        statusLabel,
        summary,
      };
    });

    if (tenderParam) {
      const tid = Number(tenderParam);
      const scoped = resolved.filter((cp) => cp.tenderId === tid);
      if (scoped.length > 0) return scoped;
    }
    return resolved;
  }, [ledger.blockedTranches, ledger.trancheAppeals, tenderParam]);

  // ── Zone 3 Right: Recent Money & Freeze Alerts ────────────────────
  const fundMovements = useMemo<FundMovement[]>(() => {
    const list: FundMovement[] = [];

    // 1. Live Blocked Tranches & Appeals from Ledger Context
    Object.values(ledger.blockedTranches || {}).forEach((blocked) => {
      const key = `${blocked.tenderId}-${blocked.trancheId}`;
      const appeal = ledger.trancheAppeals?.[key];
      const isAppealPending =
        appeal?.status === "APPEAL_PENDING" || appeal?.status === "PENDING_DONOR_REVIEW";
      const amount = blocked.frozenAmount || blocked.blockedAmount || 1500000;
      const hash = blocked.flaggedHash || blocked.attemptedHash || "0xdead0044b1c2d3e4f5";

      if (isAppealPending) {
        list.push({
          id: `appeal-${key}`,
          hash,
          displayRef: blocked.invoiceNo || `Tender #${blocked.tenderId} · T#${blocked.trancheId}`,
          timestamp: "Appeal Pending",
          from: `Tender #${blocked.tenderId}, Tranche #${blocked.trancheId}`,
          to: "Donor Review Queue",
          amountInr: amount,
          milestoneCapInr: amount,
          type: "APPEAL",
          statusLabel: "Appeal Pending",
          reasonTag: "NGO Report Submitted",
          tenderId: blocked.tenderId,
          trancheId: blocked.trancheId,
          details: appeal?.reason || "NGO submitted an appeal requesting donor review of this hold.",
        });
      } else if (blocked.isFrozen || blocked.status === "FROZEN" || blocked.status === "BLOCKED") {
        list.push({
          id: `blocked-${key}`,
          hash,
          displayRef: blocked.invoiceNo || `Tender #${blocked.tenderId} · T#${blocked.trancheId}`,
          timestamp: "Blocked Now",
          from: `Escrow Vault (Tender #${blocked.tenderId})`,
          to: `Tranche #${blocked.trancheId} Hold`,
          amountInr: amount,
          milestoneCapInr: amount,
          type: "FROZEN",
          statusLabel: "Auto-Frozen",
          reasonTag: "Proof / Duplicate Alert",
          tenderId: blocked.tenderId,
          trancheId: blocked.trancheId,
          details: blocked.blockReason || "Fund release was blocked automatically to protect escrow funds.",
        });
      }
    });

    // 2. Active Contribution Highlight (if user donated)
    if (ledger.latestDonorTx) {
      const tx = ledger.latestDonorTx;
      const amt = tx.amountInr && tx.amountInr > 0 ? tx.amountInr : ethToInrRaw(tx.amountEth || 0);
      list.push({
        id: `user-${tx.id}`,
        hash: tx.txHash,
        displayRef: tx.utrNumber || `${tx.txHash.slice(0, 10)}...`,
        timestamp: tx.timestamp || "Just now",
        from: tx.donor || "You (Verified Donor)",
        to: tx.purpose || "Water Infrastructure Escrow",
        amountInr: amt,
        milestoneCapInr: amt,
        type: "DEPOSIT",
        statusLabel: "Deposit Verified",
        reasonTag: tx.rail || "Instant UPI",
        details: `Verified contribution received via ${tx.rail || "UPI"} and locked to ${tx.purpose || "milestone escrow"}.`,
      });
    }

    // 3. Authoritative Baseline Financial & Alert Events
    list.push(
      {
        id: "mov-overbudget-1",
        hash: "0xdead00112233445566778899aabbccddeeff00112233445566778899aabbccdd",
        displayRef: "INV-2026-OVERBUDGET-99",
        timestamp: "4 mins ago",
        from: "Water Infrastructure Escrow",
        to: "Vendor Demand (₹15L Claim)",
        amountInr: 1500000,
        milestoneCapInr: 1000000,
        type: "FROZEN",
        statusLabel: "Auto-Frozen",
        reasonTag: "Over-Budget Claim (+50%)",
        tenderId: 2,
        trancheId: 1,
        details:
          "Invoice claimed ₹15,00,000 against a ₹10,00,000 milestone limit. Payout was halted automatically with ₹0 released.",
      },
      {
        id: "mov-release-m1",
        hash: "0x3f9e8a002b11cd88a1e4599023ffaa12bb33445566778899aabbccddeeff0011",
        displayRef: "INV-2026-9001",
        timestamp: "11 mins ago",
        from: "Clean Water Escrow",
        to: "Maharashtra Borewell & PVC Co.",
        amountInr: 2692800,
        milestoneCapInr: 2692800,
        type: "DISBURSED",
        statusLabel: "Disbursed",
        reasonTag: "Milestone 1 Completed",
        tenderId: 4,
        trancheId: 1,
        details:
          "Milestone delivery photos and invoice passed integrity checks and settled directly to the verified vendor.",
      },
      {
        id: "mov-dup-block",
        hash: "0x91df44a2b901cc339811223344556677889900112233445566778899aabb77cc",
        displayRef: "INV-2024-GSDA-001",
        timestamp: "35 mins ago",
        from: "Health Clinic Escrow",
        to: "MedEquip Supplies Ltd.",
        amountInr: 650000,
        milestoneCapInr: 650000,
        type: "FROZEN",
        statusLabel: "Auto-Frozen",
        reasonTag: "Duplicate Invoice Reuse",
        tenderId: 3,
        trancheId: 2,
        details:
          "This invoice was already used on an earlier tranche claim. The duplicate claim was blocked automatically.",
      },
      {
        id: "mov-deposit-upi",
        hash: "0x8a9f2c11d4e8b00192f3a1c55e67d89012b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7",
        displayRef: "ICICI88492011",
        timestamp: "1 hr ago",
        from: "Donor UPI (ananya@okhdfcbank)",
        to: "Maternal Health Clinic Escrow",
        amountInr: 250000,
        milestoneCapInr: 250000,
        type: "DEPOSIT",
        statusLabel: "Deposit Verified",
        reasonTag: "Instant UPI",
        details:
          "Contribution settled in ₹ INR and earmarked strictly for Maternal Health Clinic procurement.",
      }
    );

    if (tenderParam) {
      const tid = Number(tenderParam);
      const scoped = list.filter((m) => m.tenderId === tid || m.type === "DEPOSIT");
      if (scoped.length > 0) return scoped;
    }

    return list;
  }, [ledger.blockedTranches, ledger.trancheAppeals, ledger.latestDonorTx, tenderParam]);

  const filteredMovements = useMemo(() => {
    return fundMovements.filter((m) => {
      if (movementFilter === "DEPOSITS") return m.type === "DEPOSIT";
      if (movementFilter === "DISBURSED") return m.type === "DISBURSED";
      if (movementFilter === "FROZEN") return m.type === "FROZEN" || m.type === "APPEAL";
      return true;
    });
  }, [fundMovements, movementFilter]);

  const frozenCount = useMemo(
    () => fundMovements.filter((m) => m.type === "FROZEN").length,
    [fundMovements]
  );

  const getBadgeStyle = (status: MilestoneUiStatus) => {
    if (status === "VERIFIED" || status === "DISBURSED") return SEMANTIC_SOFT_BADGE_CLASSES.VERIFIED_FLOW;
    if (status === "APPEAL_PENDING") return SEMANTIC_BADGE_CLASSES.APPEAL_REVIEW;
    if (status === "FROZEN") return SEMANTIC_BADGE_CLASSES.BLOCKED_ALERT;
    return SEMANTIC_SOFT_BADGE_CLASSES.ACTIVE_ESCROW;
  };

  return (
    <div className="w-full bg-dot-pattern min-h-screen text-black pb-20">
      <div className="w-full px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 flex flex-col gap-6">
        {/* ══════════════════════════════════════════════════════════════
            ZONE 1: HEADER & PRIMARY ACTIONS
           ══════════════════════════════════════════════════════════════ */}
        <div className="flex flex-col gap-4 border-b-4 border-black pb-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-heading font-black text-3xl sm:text-5xl uppercase tracking-tighter text-black">
                LIVE FUND FLOW
              </h1>
              <p className="font-mono text-xs sm:text-sm text-black/75 mt-1">
                Track donor deposits, milestone disbursements, and automatic fund freezes in ₹ INR.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={
                  tenderParam
                    ? `/projects?tender=${tenderParam}&view=PROOF_UPLOAD${trancheParam ? `&tranche=${trancheParam}` : ""}`
                    : "/projects?view=PROOF_UPLOAD"
                }
                className={`btn-brutal px-4 py-2 rounded-xl border-2 font-heading font-black text-xs uppercase inline-flex items-center gap-1.5 shadow-brutal-xs ${SEMANTIC_BUTTON_CLASSES.ACTIVE_ESCROW}`}
              >
                <FolderKanban className="w-4 h-4" />
                <span>Manage Tranche Proof →</span>
              </Link>

              <Link
                href={hashParam ? `/transactions?hash=${encodeURIComponent(hashParam)}` : "/transactions"}
                className="btn-brutal px-4 py-2 rounded-xl border-2 border-black bg-white hover:bg-neutral-100 text-black font-heading font-black text-xs uppercase inline-flex items-center gap-1.5 shadow-brutal-xs"
              >
                <Hash className="w-4 h-4" />
                <span>Live Hashing Window →</span>
              </Link>

              {hasContextFilter && (
                <Link
                  href="/flow-tracer"
                  className="btn-brutal px-3.5 py-2 rounded-xl border-2 border-black bg-charcoal hover:bg-black text-white font-heading font-black text-xs uppercase shadow-brutal-xs"
                >
                  Reset Context
                </Link>
              )}
            </div>
          </div>

          {hasContextFilter && (
            <div
              className={`p-3 rounded-xl border-2 flex flex-wrap items-center justify-between gap-2 font-mono text-xs ${
                activeBlockedContext
                  ? activeAppealContext
                    ? "bg-blue-50 border-blue-700 text-blue-950"
                    : "bg-red-50 border-red-700 text-red-950"
                  : "bg-amber-50 border-amber-700 text-amber-950"
              }`}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="bg-black text-white px-2 py-0.5 rounded font-black text-[10px] uppercase">
                  FILTERED VIEW
                </span>
                {tenderParam && (
                  <span className="px-2 py-0.5 rounded border border-black bg-white font-black text-[10px] uppercase">
                    Tender #{tenderParam}
                  </span>
                )}
                {trancheParam && (
                  <span className="px-2 py-0.5 rounded border border-black bg-white font-black text-[10px] uppercase">
                    Tranche #{trancheParam}
                  </span>
                )}
                {activeBlockedContext && (
                  <span
                    className={`px-2 py-0.5 rounded border font-black text-[10px] uppercase ${
                      activeAppealContext
                        ? SEMANTIC_BADGE_CLASSES.APPEAL_REVIEW
                        : SEMANTIC_BADGE_CLASSES.BLOCKED_ALERT
                    }`}
                  >
                    {activeAppealContext ? "Appeal Pending" : "Auto-Frozen"} ·{" "}
                    {formatInr(activeBlockedContext.frozenAmount || activeBlockedContext.blockedAmount || 0)}
                  </span>
                )}
                {activeBlockedContext?.blockReason && (
                  <span className="font-semibold text-[11px]">{activeBlockedContext.blockReason}</span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* ══════════════════════════════════════════════════════════════
            ZONE 2: ACTIVE CONTRIBUTION CARD
           ══════════════════════════════════════════════════════════════ */}
        <div className="card-brutal-yellow p-5 sm:p-6 rounded-2xl border-2 border-black shadow-brutal flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b-2 border-black">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500 border-2 border-black flex items-center justify-center shadow-brutal-xs shrink-0">
                <Coins className="w-5 h-5 text-black" />
              </div>
              <div>
                <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-black/70">
                  ACTIVE CONTRIBUTION
                </div>
                <h2 className="font-heading font-black text-xl sm:text-2xl uppercase tracking-tight text-black">
                  {formatInr(activeContribution.amountInr)} · {activeContribution.purpose}
                </h2>
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                setSelectedMovement({
                  id: "active-contribution-trace",
                  hash: activeContribution.fullHash,
                  displayRef: activeContribution.reference,
                  timestamp: activeContribution.timestamp,
                  from: activeContribution.donor,
                  to: `${activeContribution.purpose} Escrow Vault`,
                  amountInr: activeContribution.amountInr,
                  milestoneCapInr: activeContribution.amountInr,
                  type: "DEPOSIT",
                  statusLabel: "Deposit Verified",
                  reasonTag: activeContribution.rail,
                  details: `Contribution of ${formatInr(activeContribution.amountInr)} settled via ${activeContribution.rail} (Ref: ${activeContribution.reference}) and earmarked strictly for ${activeContribution.purpose}.`,
                })
              }
              className="btn-brutal bg-charcoal hover:bg-black text-white font-heading font-black text-xs px-4 py-2.5 rounded-xl border-2 border-black uppercase inline-flex items-center gap-1.5 shadow-brutal-xs cursor-pointer"
            >
              <Activity className="w-4 h-4 text-primary" />
              <span>Trace Contribution →</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs font-mono">
            <div className="bg-white border-2 border-black p-3 rounded-xl shadow-brutal-2xs">
              <span className="text-[10px] text-black/60 font-bold uppercase block">Settled Amount</span>
              <span className="font-heading font-black text-base text-black">
                {formatInr(activeContribution.amountInr)}
              </span>
            </div>

            <div className="bg-white border-2 border-black p-3 rounded-xl shadow-brutal-2xs">
              <span className="text-[10px] text-black/60 font-bold uppercase block">Payment Rail</span>
              <span className="font-black text-sm text-black">{activeContribution.rail}</span>
            </div>

            <div className="bg-white border-2 border-black p-3 rounded-xl shadow-brutal-2xs">
              <span className="text-[10px] text-black/60 font-bold uppercase block">Earmarked Purpose</span>
              <span className="font-bold text-sm text-black truncate block">{activeContribution.purpose}</span>
            </div>

            <div className="bg-white border-2 border-black p-3 rounded-xl shadow-brutal-2xs flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="text-[10px] text-black/60 font-bold uppercase block">Transaction / UTR Ref</span>
                <span className="font-bold text-black truncate block">{activeContribution.reference}</span>
              </div>
              <button
                type="button"
                onClick={() => handleCopy(activeContribution.reference)}
                className="p-1.5 rounded border border-black bg-neutral-100 hover:bg-primary cursor-pointer shrink-0"
                title="Copy reference"
              >
                {copiedRef === activeContribution.reference ? (
                  <Check className="w-3.5 h-3.5 text-emerald-700" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-black" />
                )}
              </button>
            </div>
          </div>
        </div>

        {/* ══════════════════════════════════════════════════════════════
            ZONE 3: TWO SIDE-BY-SIDE FEEDS
           ══════════════════════════════════════════════════════════════ */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* LEFT CARD: MILESTONE STATUSES */}
          <div className="card-brutal p-5 rounded-2xl flex flex-col justify-between bg-white border-2 border-black shadow-brutal">
            <div>
              <div className="flex items-center justify-between gap-2 pb-3.5 border-b-2 border-black">
                <div>
                  <h2 className="font-heading font-black text-base sm:text-lg text-black uppercase tracking-tight">
                    MILESTONE STATUSES
                  </h2>
                  <p className="font-mono text-[11px] text-black/65">
                    Click any milestone to inspect vendor payout or escrow hold details.
                  </p>
                </div>
                <span className="font-mono text-[11px] font-black bg-amber-100 text-amber-950 border border-amber-700 px-2.5 py-1 rounded-lg uppercase shrink-0">
                  {milestoneCheckpoints.length} Milestones
                </span>
              </div>

              <div className="divide-y-2 divide-black/10 mt-1">
                {milestoneCheckpoints.map((cp) => (
                  <button
                    key={cp.id}
                    type="button"
                    onClick={() => setSelectedCheckpoint(cp)}
                    className="w-full text-left py-3.5 px-2.5 flex items-center justify-between gap-3 hover:bg-primary/15 transition-colors cursor-pointer rounded-xl"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-heading font-black text-xs uppercase text-black">
                          Tender #{cp.tenderId} · Tranche #{cp.trancheId}
                        </span>
                        <span className="text-[10px] font-mono text-black/55">{cp.timestamp}</span>
                      </div>
                      <div className="font-body font-semibold text-xs text-black truncate mt-0.5">
                        {cp.name}
                      </div>
                      <div className="font-mono text-[10px] text-black/60 truncate">
                        Vendor: {cp.vendorName}
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span className="font-heading font-black text-xs text-black">
                        {formatInr(cp.capInr)}
                      </span>
                      <span
                        className={`font-mono font-black text-[10px] px-2 py-0.5 rounded border uppercase ${getBadgeStyle(
                          cp.status
                        )}`}
                      >
                        {cp.statusLabel}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t-2 border-black mt-3 flex items-center justify-between text-xs font-mono">
              <span className="text-black/60 font-bold text-[11px]">
                All payouts locked until bill verification passes
              </span>
              <Link
                href="/projects"
                className="font-heading font-black text-[11px] text-black hover:underline uppercase inline-flex items-center gap-1"
              >
                <span>Open Projects</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* RIGHT CARD: RECENT MONEY & FREEZE ALERTS */}
          <div className="card-brutal p-5 rounded-2xl flex flex-col justify-between bg-white border-2 border-black shadow-brutal">
            <div>
              <div className="flex flex-col gap-3 pb-3.5 border-b-2 border-black">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-heading font-black text-base sm:text-lg text-black uppercase tracking-tight">
                      RECENT MONEY &amp; FREEZE ALERTS
                    </h2>
                    <p className="font-mono text-[11px] text-black/65">
                      Verified deposits, vendor payouts, automatic freezes, and appeals.
                    </p>
                  </div>
                  <span className="font-mono text-[10px] font-black flex items-center gap-1.5 bg-white border border-black px-2 py-1 rounded uppercase shrink-0">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    <span>Live Feed</span>
                  </span>
                </div>

                {/* Filter Buttons: All, Deposits, Disbursed, Frozen */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  {(
                    [
                      { key: "ALL", label: "All" },
                      { key: "DEPOSITS", label: "Deposits" },
                      { key: "DISBURSED", label: "Disbursed" },
                      { key: "FROZEN", label: "Frozen" },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setMovementFilter(tab.key)}
                      className={`px-3 py-1 rounded-lg text-[11px] font-heading font-black border-2 border-black uppercase transition-all cursor-pointer ${
                        movementFilter === tab.key
                          ? "bg-black text-white shadow-brutal-2xs"
                          : "bg-white text-black hover:bg-primary"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="divide-y-2 divide-black/10 mt-1">
                {filteredMovements.map((m) => {
                  const isFrozen = m.type === "FROZEN";
                  const isAppeal = m.type === "APPEAL";
                  const badgeClass = isFrozen
                    ? SEMANTIC_BADGE_CLASSES.BLOCKED_ALERT
                    : isAppeal
                    ? SEMANTIC_BADGE_CLASSES.APPEAL_REVIEW
                    : SEMANTIC_SOFT_BADGE_CLASSES.VERIFIED_FLOW;
                  const iconBoxClass = isFrozen
                    ? "bg-red-700 text-white"
                    : isAppeal
                    ? "bg-blue-600 text-white"
                    : "bg-emerald-200 text-emerald-950";

                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSelectedMovement(m)}
                      className={`w-full text-left py-3.5 px-2.5 flex items-center justify-between gap-3 transition-colors cursor-pointer rounded-xl ${
                        isFrozen
                          ? "hover:bg-red-50"
                          : isAppeal
                          ? "hover:bg-blue-50"
                          : "hover:bg-emerald-50/70"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-lg border-2 border-black flex items-center justify-center shrink-0 ${iconBoxClass}`}
                        >
                          {isFrozen ? (
                            <AlertOctagon className="w-4 h-4" />
                          ) : isAppeal ? (
                            <Flag className="w-4 h-4" />
                          ) : (
                            <FileText className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono font-bold text-xs text-black">
                              {m.displayRef}
                            </span>
                            <span className="text-[10px] font-mono text-black/55">
                              {m.timestamp}
                            </span>
                          </div>
                          <div className="font-mono text-[11px] text-black/75 truncate mt-0.5">
                            {m.from} → {m.to}
                          </div>
                          {m.reasonTag && (
                            <div
                              className={`text-[10px] font-mono font-bold mt-0.5 ${
                                isFrozen
                                  ? "text-red-700"
                                  : isAppeal
                                  ? "text-blue-700"
                                  : "text-emerald-800"
                              }`}
                            >
                              {m.reasonTag}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span className="font-heading font-black text-xs text-black">
                          {formatInr(m.amountInr)}
                        </span>
                        <span
                          className={`font-mono font-black text-[10px] px-2 py-0.5 rounded border uppercase whitespace-nowrap ${badgeClass}`}
                        >
                          {m.statusLabel}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-3 border-t-2 border-black mt-3 flex items-center justify-between text-xs font-mono">
              <span className="text-black/60 font-bold text-[11px]">
                Click any item for plain-English audit details
              </span>
              <span className="inline-flex items-center gap-1.5 font-bold text-[11px] text-red-700">
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>{frozenCount} Blocked</span>
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ── MOVEMENT / ALERT DETAIL MODAL ───────────────────────────── */}
      {selectedMovement && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="card-brutal-lg max-w-xl w-full p-6 rounded-2xl flex flex-col gap-4 bg-white border-2 border-black shadow-brutal">
            <div className="flex items-center justify-between pb-3 border-b-2 border-black">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`px-2.5 py-1 rounded border font-heading font-black text-[10px] uppercase shrink-0 ${
                    selectedMovement.type === "FROZEN"
                      ? SEMANTIC_BADGE_CLASSES.BLOCKED_ALERT
                      : selectedMovement.type === "APPEAL"
                      ? SEMANTIC_BADGE_CLASSES.APPEAL_REVIEW
                      : SEMANTIC_SOFT_BADGE_CLASSES.VERIFIED_FLOW
                  }`}
                >
                  {selectedMovement.statusLabel}
                </span>
                <h3 className="font-heading font-black text-base sm:text-lg uppercase text-black truncate">
                  {selectedMovement.displayRef}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMovement(null)}
                className="w-8 h-8 rounded-lg bg-charcoal text-white font-mono text-sm font-black border-2 border-black cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono text-xs">
              <div className="bg-[#faf8f4] border-2 border-black p-3 rounded-xl">
                <span className="text-[10px] text-black/60 font-bold uppercase block">Amount</span>
                <span className="font-heading font-black text-lg text-black">
                  {formatInr(selectedMovement.amountInr)}
                </span>
              </div>
              <div className="bg-[#faf8f4] border-2 border-black p-3 rounded-xl">
                <span className="text-[10px] text-black/60 font-bold uppercase block">Milestone Limit</span>
                <span className="font-heading font-black text-lg text-black">
                  {formatInr(selectedMovement.milestoneCapInr || selectedMovement.amountInr)}
                </span>
              </div>
              <div className="bg-white border-2 border-black p-3 rounded-xl">
                <span className="text-[10px] text-black/60 font-bold uppercase block">From</span>
                <span className="font-bold text-black">{selectedMovement.from}</span>
              </div>
              <div className="bg-white border-2 border-black p-3 rounded-xl">
                <span className="text-[10px] text-black/60 font-bold uppercase block">To</span>
                <span className="font-bold text-black">{selectedMovement.to}</span>
              </div>
            </div>

            <p className="font-body text-xs sm:text-sm text-black bg-[#faf8f4] border-2 border-black p-3.5 rounded-xl leading-relaxed font-medium">
              {selectedMovement.details}
            </p>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                {selectedMovement.tenderId && (
                  <Link
                    href={`/projects?tender=${selectedMovement.tenderId}&view=PROOF_UPLOAD${
                      selectedMovement.trancheId ? `&tranche=${selectedMovement.trancheId}` : ""
                    }`}
                    className={`btn-brutal px-3.5 py-2 rounded-lg border-2 font-heading font-black text-xs uppercase ${
                      selectedMovement.type === "FROZEN"
                        ? SEMANTIC_BUTTON_CLASSES.APPEAL_REVIEW
                        : SEMANTIC_BUTTON_CLASSES.ACTIVE_ESCROW
                    }`}
                  >
                    {selectedMovement.type === "FROZEN" ? "Open Tranche & Appeal →" : "Open Tranche →"}
                  </Link>
                )}
                <Link
                  href={`/transactions?hash=${encodeURIComponent(selectedMovement.hash)}`}
                  className="btn-brutal px-3.5 py-2 rounded-lg border-2 border-black bg-white hover:bg-neutral-100 text-black font-heading font-black text-xs uppercase"
                >
                  Inspect Hash Ledger →
                </Link>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMovement(null)}
                className="btn-brutal bg-charcoal text-white font-heading font-black text-xs px-4 py-2 rounded-lg uppercase cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MILESTONE DETAIL MODAL ──────────────────────────────────── */}
      {selectedCheckpoint && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="card-brutal-lg max-w-lg w-full p-6 rounded-2xl flex flex-col gap-4 bg-white border-2 border-black shadow-brutal">
            <div className="flex items-center justify-between pb-3 border-b-2 border-black">
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded border font-heading font-black text-[10px] uppercase ${getBadgeStyle(
                      selectedCheckpoint.status
                    )}`}
                  >
                    {selectedCheckpoint.statusLabel}
                  </span>
                  <span className="font-mono text-xs font-bold text-black/70">
                    Tender #{selectedCheckpoint.tenderId} · Tranche #{selectedCheckpoint.trancheId}
                  </span>
                </div>
                <h3 className="font-heading font-black text-lg uppercase text-black mt-1">
                  {selectedCheckpoint.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCheckpoint(null)}
                className="w-8 h-8 rounded-lg bg-charcoal text-white font-mono text-sm font-black border-2 border-black cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono text-xs">
              <div className="bg-[#faf8f4] border-2 border-black p-3 rounded-xl">
                <span className="text-[10px] text-black/60 font-bold uppercase block">Milestone Allocation</span>
                <span className="font-heading font-black text-lg text-black">
                  {formatInr(selectedCheckpoint.capInr)}
                </span>
              </div>
              <div className="bg-[#faf8f4] border-2 border-black p-3 rounded-xl">
                <span className="text-[10px] text-black/60 font-bold uppercase block">Designated Vendor</span>
                <span className="font-black text-black">{selectedCheckpoint.vendorName}</span>
              </div>
            </div>

            <p className="font-body text-xs sm:text-sm text-black bg-[#faf8f4] border-2 border-black p-3.5 rounded-xl leading-relaxed font-medium">
              {selectedCheckpoint.summary}
            </p>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <Link
                href={`/projects?tender=${selectedCheckpoint.tenderId}&view=TRANCHES&tranche=${selectedCheckpoint.trancheId}`}
                className={`btn-brutal px-4 py-2 rounded-lg border-2 font-heading font-black text-xs uppercase ${SEMANTIC_BUTTON_CLASSES.ACTIVE_ESCROW}`}
              >
                View Tender Tranches →
              </Link>
              <button
                type="button"
                onClick={() => setSelectedCheckpoint(null)}
                className="btn-brutal bg-charcoal text-white font-heading font-black text-xs px-4 py-2 rounded-lg uppercase cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function FlowTracerPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-dot-pattern flex items-center justify-center font-mono font-bold text-sm">
          LOADING LIVE FUND FLOW...
        </div>
      }
    >
      <FlowTracerInner />
    </Suspense>
  );
}
