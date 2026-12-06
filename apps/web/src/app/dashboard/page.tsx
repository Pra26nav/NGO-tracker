"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useLedger } from "@/context/ledger-context";
import {
  SEMANTIC_BADGE_CLASSES,
  SEMANTIC_SOFT_BADGE_CLASSES,
  SEMANTIC_BUTTON_CLASSES,
} from "@/lib/semantic-colors";
import {
  LayoutDashboard,
  FolderKanban,
  Coins,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  Copy,
  Check,
  ExternalLink,
  Activity,
  Lock,
  Bookmark,
  FileSearch,
  AlertTriangle,
  PlusCircle,
} from "lucide-react";

export default function DashboardPage() {
  const ledger = useLedger();
  const {
    fundedProjects,
    blockedTranches,
    trancheAppeals,
    watchlist,
    hashLedgerEntries,
    isNgoView,
  } = ledger;
  const blockedList = Object.values(blockedTranches || {});
  const pendingAppealsCount = Object.values(trancheAppeals || {}).filter(
    (a) => a.status === "APPEAL_PENDING" || a.status === "PENDING_DONOR_REVIEW"
  ).length;

  const [copiedHash, setCopiedHash] = useState<string | null>(null);

  const handleCopy = (text: string, id: string) => {
    if (typeof navigator !== "undefined") {
      navigator.clipboard.writeText(text);
      setCopiedHash(id);
      setTimeout(() => setCopiedHash(null), 2000);
    }
  };

  const totalFundedInr = useMemo(() => {
    return fundedProjects.reduce((sum, item) => sum + (item.amountInr || 0), 0);
  }, [fundedProjects]);

  return (
    <div className="w-full bg-dot-pattern min-h-screen text-black pb-20">
      <div className="w-full px-4 sm:px-6 lg:px-8 pt-5 sm:pt-8 flex flex-col gap-6 sm:gap-8">
        
        {/* Header Section */}
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="inline-flex items-center gap-2 bg-charcoal text-white border-2 border-black px-3 py-1.5 rounded-lg shadow-brutal-sm font-mono text-[10px] sm:text-xs font-bold uppercase max-w-full">
              <LayoutDashboard className="w-4 h-4 text-primary shrink-0" />
              <span className="truncate">FUNDED PROJECTS DASHBOARD // ACTIVE ESCROW ALLOCATIONS</span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {isNgoView && (
                <Link
                  href="/campaigns/new"
                  className="btn-brutal bg-primary hover:bg-yellow-400 text-black border-2 border-black px-3 py-1.5 rounded-lg font-heading font-black text-xs uppercase shadow-brutal-2xs inline-flex items-center gap-1.5"
                >
                  <PlusCircle className="w-3.5 h-3.5 text-black" />
                  <span>+ Create New Campaign →</span>
                </Link>
              )}
              <span className="font-mono text-xs font-bold text-black/70">Escrow Standard:</span>
              <span className={`border-2 px-3 py-1 rounded-lg font-mono text-xs font-black uppercase shadow-brutal-2xs ${SEMANTIC_SOFT_BADGE_CLASSES.VERIFIED_FLOW}`}>
                100% Bound &amp; Verified
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-4">
            <div>
              <h1 className="font-heading font-black text-2xl sm:text-4xl md:text-5xl uppercase tracking-tighter text-black">
                FUNDED DASHBOARD
              </h1>
              <p className="font-mono text-xs sm:text-sm text-black/70 max-w-xl pt-1">
                A verified ledger of all capital contributions committed by your account into purpose-bound smart contract escrow.
              </p>
            </div>

            {/* Metrics Counter Card */}
            <div className="card-brutal p-3.5 sm:p-4 rounded-xl border-2 border-black bg-white shadow-brutal-sm font-mono text-xs flex items-center justify-between sm:justify-start gap-4 w-full sm:w-auto">
              <div className="flex flex-col">
                <span className="text-[10px] text-black/60 font-bold uppercase">TOTAL COMMITTED:</span>
                <span className="font-heading font-black text-lg sm:text-xl text-black">
                  ₹{totalFundedInr.toLocaleString("en-IN")}
                </span>
              </div>
              <div className="h-8 w-0.5 bg-black/20" />
              <div className="flex flex-col">
                <span className="text-[10px] text-black/60 font-bold uppercase">TENDERS FUNDED:</span>
                <span className="font-heading font-black text-lg sm:text-xl text-black">
                  {fundedProjects.length}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* ── Quick Workflow Action Hub (3 Focused Cards) ──────── */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 font-mono">
          {/* Card 1: Projects & Tranche Testbed */}
          <div className="card-brutal p-4 sm:p-5 rounded-2xl border-2 border-black bg-white shadow-brutal-sm flex flex-col justify-between gap-3">
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border font-black text-[10px] uppercase ${SEMANTIC_SOFT_BADGE_CLASSES.ACTIVE_ESCROW}`}>
                  <FolderKanban className="w-3 h-3" />
                  {isNgoView ? "NGO PROOF DESK" : "DONOR ESCROW DESK"}
                </span>
                <span
                  className={`text-[10px] font-black uppercase px-2 py-0.5 rounded border ${
                    pendingAppealsCount > 0
                      ? SEMANTIC_BADGE_CLASSES.APPEAL_REVIEW
                      : SEMANTIC_SOFT_BADGE_CLASSES.ACTIVE_ESCROW
                  }`}
                >
                  {pendingAppealsCount > 0 ? `${pendingAppealsCount} APPEAL PENDING` : "LIVE TESTBED"}
                </span>
              </div>
              <h2 className="font-heading font-black text-base uppercase text-black">
                Manage Tranches &amp; Proofs
              </h2>
              <p className="text-[11px] text-black/70 leading-relaxed">
                {isNgoView
                  ? "Upload vendor bills, verify milestone hashes, or submit REPORT appeals for frozen tranches."
                  : "Allocate capital to tenders, review NGO proof hashes, and unfreeze or keep blocked tranches."}
              </p>
            </div>
            <div className="flex items-center gap-2 pt-2 border-t border-black/15">
              <Link
                href="/projects?view=TESTBED"
                className="btn-brutal flex-1 py-2 px-3 rounded-lg border-2 border-black bg-primary hover:bg-primary-hover text-black font-heading font-black text-[11px] uppercase shadow-brutal-2xs flex items-center justify-center gap-1.5 transition-all"
              >
                <span>Open Testbed</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              </Link>
              <Link
                href="/projects#tenders"
                className="py-2 px-3 rounded-lg border-2 border-black bg-neutral-100 hover:bg-neutral-200 text-black font-heading font-black text-[11px] uppercase transition-all"
              >
                Directory
              </Link>
            </div>
          </div>

          {/* Card 2: Flow Tracer & Frozen Funds */}
          <div className="card-brutal p-4 sm:p-5 rounded-2xl border-2 border-black bg-white shadow-brutal-sm flex flex-col justify-between gap-3">
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border font-black text-[10px] uppercase ${
                    blockedList.length > 0
                      ? SEMANTIC_SOFT_BADGE_CLASSES.BLOCKED_ALERT
                      : SEMANTIC_SOFT_BADGE_CLASSES.ACTIVE_ESCROW
                  }`}
                >
                  <Activity className="w-3 h-3" />
                  {blockedList.length > 0 ? `${blockedList.length} FROZEN` : "ESCROW ACTIVE"}
                </span>
                <span className="text-[10px] font-bold text-black/60 uppercase">
                  5-HOP DAG
                </span>
              </div>
              <h2 className="font-heading font-black text-base uppercase text-black">
                Trace Escrow &amp; Frozen Funds
              </h2>
              <p className="text-[11px] text-black/70 leading-relaxed">
                Inspect token movement from Donor → Escrow Vault → NGO/Vendor, including blocked amounts and hashes.
              </p>
            </div>
            <div className="flex items-center gap-2 pt-2 border-t border-black/15">
              <Link
                href={
                  blockedList.length > 0
                    ? `/flow-tracer?tender=${blockedList[0].tenderId}&tranche=${blockedList[0].trancheId}`
                    : "/flow-tracer"
                }
                className="btn-brutal flex-1 py-2 px-3 rounded-lg border-2 border-black bg-charcoal hover:bg-black text-primary font-heading font-black text-[11px] uppercase shadow-brutal-2xs flex items-center justify-center gap-1.5 transition-all"
              >
                <span>Open Flow Tracer</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              </Link>
              <Link
                href="/reconciliation"
                className="py-2 px-3 rounded-lg border-2 border-black bg-neutral-100 hover:bg-neutral-200 text-black font-heading font-black text-[11px] uppercase transition-all"
              >
                Audit
              </Link>
            </div>
          </div>

          {/* Card 3: Saved Projects & Hashes */}
          <div className="card-brutal p-4 sm:p-5 rounded-2xl border-2 border-black bg-white shadow-brutal-sm flex flex-col justify-between gap-3">
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border font-black text-[10px] uppercase ${SEMANTIC_SOFT_BADGE_CLASSES.ACTIVE_ESCROW}`}>
                  <Bookmark className="w-3 h-3" />
                  {watchlist.length} SAVED
                </span>
                <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded border ${SEMANTIC_SOFT_BADGE_CLASSES.VERIFIED_FLOW}`}>
                  {hashLedgerEntries.length} HASH LOGS
                </span>
              </div>
              <h2 className="font-heading font-black text-base uppercase text-black">
                Saved Projects &amp; Alerts
              </h2>
              <p className="text-[11px] text-black/70 leading-relaxed">
                Jump back into watchlisted tenders or audit every anchored SHA-256 proof hash and donor freeze alert.
              </p>
            </div>
            <div className="flex items-center gap-2 pt-2 border-t border-black/15">
              <Link
                href="/watchlist"
                className="btn-brutal flex-1 py-2 px-3 rounded-lg border-2 border-black bg-white hover:bg-neutral-100 text-black font-heading font-black text-[11px] uppercase shadow-brutal-2xs flex items-center justify-center gap-1.5 transition-all"
              >
                <span>Saved Projects</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              </Link>
              <Link
                href="/transactions"
                className="py-2 px-3 rounded-lg border-2 border-black bg-neutral-100 hover:bg-neutral-200 text-black font-heading font-black text-[11px] uppercase flex items-center gap-1 transition-all"
              >
                <FileSearch className="w-3.5 h-3.5 shrink-0" />
                <span>Hashes</span>
              </Link>
            </div>
          </div>
        </div>

        {/* ── Blocked Tranche Allocations Alert (if any) ─────────── */}
        {blockedList.length > 0 && (
          <div className="card-brutal p-4 sm:p-5 rounded-2xl border-2 border-red-700 bg-red-50 text-red-950 shadow-brutal flex flex-col gap-3 font-mono text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-heading font-black text-sm uppercase text-red-950 inline-flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-red-700" />
                BLOCKED ESCROW ALLOCATIONS ({blockedList.length})
              </span>
              <span className="px-2 py-0.5 rounded border border-red-800 bg-red-700 text-white text-[10px] font-black uppercase">
                TOTAL BLOCKED: ₹
                {blockedList
                  .reduce((sum, b) => sum + (b.blockedAmount || 0), 0)
                  .toLocaleString("en-IN")}
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {blockedList.map((b) => {
                const appeal = trancheAppeals?.[b.key];
                const isAppealPending =
                  appeal?.status === "APPEAL_PENDING" ||
                  appeal?.status === "PENDING_DONOR_REVIEW";
                return (
                  <div
                    key={b.key}
                    className={`p-3 rounded-xl border-2 flex flex-col justify-between gap-2 ${
                      isAppealPending
                        ? "border-blue-700 bg-blue-50/70"
                        : "border-red-600 bg-white"
                    }`}
                  >
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-black text-red-950">
                          Tender #{b.tenderId} · Tranche #{b.trancheId}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded border font-black text-[10px] uppercase ${
                            isAppealPending
                              ? SEMANTIC_BADGE_CLASSES.APPEAL_REVIEW
                              : SEMANTIC_SOFT_BADGE_CLASSES.BLOCKED_ALERT
                          }`}
                        >
                          {isAppealPending ? "APPEAL_PENDING" : "BLOCKED"} · ₹
                          {(b.blockedAmount || 0).toLocaleString("en-IN")}
                        </span>
                      </div>
                      <span className="text-[11px] text-red-900">{b.blockReason}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-red-200">
                      <Link
                        href={`/projects?tender=${b.tenderId}&view=TESTBED&tranche=${b.trancheId}`}
                        className={`px-2.5 py-1 rounded border font-heading font-black text-[10px] uppercase inline-flex items-center gap-1 transition-all ${SEMANTIC_BUTTON_CLASSES.APPEAL_REVIEW}`}
                      >
                        <span>
                          {isAppealPending
                            ? isNgoView
                              ? "View Pending Appeal"
                              : "Review & Unfreeze"
                            : isNgoView
                            ? "REPORT Appeal"
                            : "Inspect & Unfreeze"}
                        </span>
                        <ArrowRight className="w-3 h-3" />
                      </Link>
                      <Link
                        href={`/flow-tracer?tender=${b.tenderId}&tranche=${b.trancheId}`}
                        className="px-2.5 py-1 rounded border border-black bg-neutral-100 hover:bg-neutral-200 text-black font-heading font-black text-[10px] uppercase inline-flex items-center gap-1 transition-all"
                      >
                        <span>Trace Frozen Bucket</span>
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── Main Dashboard Content: Empty vs Populated State ───── */}
        {fundedProjects.length === 0 ? (
          /* True Empty-By-Default State */
          <div className="card-brutal p-6 sm:p-14 rounded-2xl border-2 border-black bg-white shadow-brutal flex flex-col items-center text-center gap-5 max-w-2xl mx-auto my-4 sm:my-8 font-mono w-full">
            <div className="w-16 h-16 rounded-2xl border-2 border-black bg-neutral-100 flex items-center justify-center shadow-brutal-sm">
              <Coins className="w-8 h-8 text-black/40" />
            </div>

            <div className="flex flex-col gap-2">
              <h2 className="font-heading font-black text-xl sm:text-2xl uppercase tracking-tight text-black">
                Your Funded Dashboard is empty — no projects funded yet
              </h2>
              <p className="font-body text-xs sm:text-sm text-black/70 max-w-md leading-relaxed">
                You have not funded any project tenders in this active session. Explore active tenders to allocate
                purpose-bound capital with milestone-based release protection and forensic bill verification.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/projects?view=TESTBED"
                className="btn-brutal px-5 py-3 rounded-xl border-2 border-black bg-primary hover:bg-primary-hover text-black font-heading font-black text-xs uppercase shadow-brutal flex items-center gap-2 hover:translate-x-[1px] hover:translate-y-[1px] transition-all cursor-pointer"
              >
                <FolderKanban className="w-4 h-4 text-black" />
                <span>{isNgoView ? "Open Proof & Tranche Testbed" : "Fund a Project Tender"}</span>
                <ArrowRight className="w-4 h-4 text-black" />
              </Link>
              <Link
                href="/watchlist"
                className="btn-brutal px-4 py-3 rounded-xl border-2 border-black bg-white hover:bg-neutral-100 text-black font-heading font-black text-xs uppercase shadow-brutal-sm flex items-center gap-2 transition-all"
              >
                <Bookmark className="w-4 h-4 text-black" />
                <span>Saved Projects ({watchlist.length})</span>
              </Link>
            </div>
          </div>
        ) : (
          /* Populated Funded Projects Stream */
          <div className="flex flex-col gap-4 font-mono">
            <div className="flex items-center justify-between">
              <h2 className="font-heading font-black text-lg uppercase text-black">
                YOUR ALLOCATED TRANCHES ({fundedProjects.length})
              </h2>
              <Link
                href="/flow-tracer"
                className="text-xs font-bold text-black hover:underline flex items-center gap-1"
              >
                <span>Open Full Flow Tracer</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {fundedProjects.map((item) => (
                <div
                  key={item.id}
                  className="card-brutal p-5 rounded-2xl border-2 border-black bg-white shadow-brutal flex flex-col justify-between gap-4"
                >
                  <div className="flex flex-col gap-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-black text-xs bg-charcoal text-primary px-2.5 py-0.5 rounded border border-black uppercase">
                        TENDER #{item.tenderId}
                      </span>
                      <span className={`text-[10px] font-black px-2 py-0.5 rounded border uppercase ${SEMANTIC_SOFT_BADGE_CLASSES.VERIFIED_FLOW}`}>
                        {item.status.replace(/_/g, " ")}
                      </span>
                    </div>

                    <h3 className="font-heading font-black text-base text-black">
                      {item.tenderTitle}
                    </h3>

                    <div className="p-3 rounded-xl border-2 border-black bg-amber-50 flex items-center justify-between">
                      <div className="flex flex-col">
                        <span className="text-[10px] text-black/60 font-bold uppercase">COMMITTED AMOUNT:</span>
                        <span className="font-heading font-black text-lg text-black">
                          ₹{item.amountInr.toLocaleString("en-IN")}
                        </span>
                      </div>
                      <div className="flex flex-col text-right">
                        <span className="text-[10px] text-black/60 font-bold uppercase">PAYMENT RAIL:</span>
                        <span className="font-bold text-black uppercase text-xs">
                          {item.rail}
                        </span>
                      </div>
                    </div>

                    {item.trancheName && (
                      <div className="text-[11px] font-bold text-black/80">
                        Target: <span className="font-black text-black">{item.trancheName}</span>
                      </div>
                    )}

                    <div className="flex items-center justify-between text-[10px] text-black/60 pt-1 border-t border-black/10">
                      <span>Funded: {item.fundedAt}</span>
                      {item.utrNumber && <span>UTR: {item.utrNumber}</span>}
                    </div>

                    {/* Tx Hash with Copy */}
                    <div className="flex items-center justify-between gap-2 bg-neutral-100 border border-black/30 p-2 rounded-lg text-[10px] min-w-0">
                      <span className="font-mono break-all sm:truncate flex-1 min-w-0 text-black/70">
                        {item.txHash}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(item.txHash, item.id)}
                        className="p-1.5 rounded bg-white border border-black/40 hover:bg-neutral-200 cursor-pointer shrink-0"
                        title="Copy Tx Hash"
                      >
                        {copiedHash === item.id ? (
                          <Check className="w-3 h-3 text-emerald-600" />
                        ) : (
                          <Copy className="w-3 h-3 text-black" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between pt-3 border-t-2 border-black gap-2">
                    <Link
                      href={`/flow-tracer?tender=${item.tenderId}&hash=${encodeURIComponent(item.txHash)}`}
                      className="btn-brutal flex-1 min-h-[40px] py-2 px-3 rounded-lg border-2 border-black bg-neutral-100 hover:bg-neutral-200 text-black font-heading font-black text-xs uppercase shadow-brutal-2xs flex items-center justify-center gap-1.5 transition-all text-center"
                    >
                      <Activity className="w-3.5 h-3.5 text-black" />
                      <span>Trace Escrow</span>
                    </Link>

                    <Link
                      href={`/transactions?hash=${encodeURIComponent(item.txHash)}`}
                      className="btn-brutal min-h-[40px] py-2 px-3 rounded-lg border-2 border-black bg-white hover:bg-neutral-100 text-black font-heading font-black text-xs uppercase shadow-brutal-2xs flex items-center justify-center gap-1.5 transition-all text-center"
                    >
                      <FileSearch className="w-3.5 h-3.5 text-black" />
                      <span>Hash Log</span>
                    </Link>

                    <Link
                      href={`/projects?tender=${item.tenderId}&view=TESTBED`}
                      className="btn-brutal flex-1 min-h-[40px] py-2 px-3 rounded-lg border-2 border-black bg-primary hover:bg-primary-hover text-black font-heading font-black text-xs uppercase shadow-brutal-2xs flex items-center justify-center gap-1.5 transition-all text-center"
                    >
                      <span>{isNgoView ? "Manage Proofs" : "View Tender"}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-black" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
