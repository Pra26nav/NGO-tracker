"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useLedger } from "@/context/ledger-context";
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
} from "lucide-react";

export default function DashboardPage() {
  const ledger = useLedger();
  const { fundedProjects } = ledger;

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
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 pt-8 flex flex-col gap-8">
        
        {/* Header Section */}
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="inline-flex items-center gap-2 bg-charcoal text-white border-2 border-black px-3.5 py-1.5 rounded-lg shadow-brutal-sm font-mono text-xs font-bold uppercase">
              <LayoutDashboard className="w-4 h-4 text-primary" />
              <span>FUNDED PROJECTS DASHBOARD // ACTIVE ESCROW ALLOCATIONS</span>
            </div>

            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold text-black/70">Escrow Standard:</span>
              <span className="bg-sage/40 text-black border-2 border-black px-3 py-1 rounded-lg font-mono text-xs font-black uppercase shadow-brutal-2xs">
                100% Bound &amp; Verified
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-baseline justify-between gap-4">
            <div>
              <h1 className="font-heading font-black text-3xl sm:text-4xl md:text-5xl uppercase tracking-tighter text-black">
                FUNDED DASHBOARD
              </h1>
              <p className="font-mono text-xs sm:text-sm text-black/70 max-w-xl pt-1">
                A verified ledger of all capital contributions committed by your account into purpose-bound smart contract escrow.
              </p>
            </div>

            {/* Metrics Counter Card */}
            <div className="card-brutal p-4 rounded-xl border-2 border-black bg-white shadow-brutal-sm font-mono text-xs flex items-center gap-4">
              <div className="flex flex-col">
                <span className="text-[10px] text-black/60 font-bold uppercase">TOTAL COMMITTED:</span>
                <span className="font-heading font-black text-xl text-black">
                  ₹{totalFundedInr.toLocaleString("en-IN")}
                </span>
              </div>
              <div className="h-8 w-0.5 bg-black/20" />
              <div className="flex flex-col">
                <span className="text-[10px] text-black/60 font-bold uppercase">TENDERS FUNDED:</span>
                <span className="font-heading font-black text-xl text-black">
                  {fundedProjects.length}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* ── Main Dashboard Content: Empty vs Populated State ───── */}
        {fundedProjects.length === 0 ? (
          /* True Empty-By-Default State */
          <div className="card-brutal p-8 sm:p-14 rounded-2xl border-2 border-black bg-white shadow-brutal flex flex-col items-center text-center gap-5 max-w-2xl mx-auto my-8 font-mono">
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

            <Link
              href="/projects"
              className="btn-brutal px-5 py-3 rounded-xl border-2 border-black bg-primary hover:bg-primary-hover text-black font-heading font-black text-xs uppercase shadow-brutal flex items-center gap-2 hover:translate-x-[1px] hover:translate-y-[1px] transition-all cursor-pointer"
            >
              <FolderKanban className="w-4 h-4 text-black" />
              <span>Fund a Project Tender</span>
              <ArrowRight className="w-4 h-4 text-black" />
            </Link>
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
                      <span className="text-[10px] text-emerald-800 bg-emerald-100 font-bold px-2 py-0.5 rounded border border-black uppercase">
                        {item.status.replace(/_/g, " ")}
                      </span>
                    </div>

                    <h3 className="font-heading font-black text-base text-black">
                      {item.tenderTitle}
                    </h3>

                    <div className="p-3 rounded-xl border-2 border-black bg-neutral-50 flex items-center justify-between">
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
                    <div className="flex items-center justify-between gap-2 bg-neutral-100 border border-black/30 p-2 rounded-lg text-[10px]">
                      <span className="font-mono truncate max-w-[260px] text-black/70">
                        {item.txHash}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(item.txHash, item.id)}
                        className="p-1 rounded bg-white border border-black/40 hover:bg-neutral-200 cursor-pointer shrink-0"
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

                  <div className="flex items-center justify-between pt-3 border-t-2 border-black gap-2">
                    <Link
                      href="/flow-tracer"
                      className="btn-brutal flex-1 py-2 px-3 rounded-lg border-2 border-black bg-neutral-100 hover:bg-neutral-200 text-black font-heading font-black text-xs uppercase shadow-brutal-2xs flex items-center justify-center gap-1.5 transition-all text-center"
                    >
                      <Activity className="w-3.5 h-3.5 text-black" />
                      <span>Trace Escrow Flow</span>
                    </Link>

                    <Link
                      href="/projects"
                      className="btn-brutal flex-1 py-2 px-3 rounded-lg border-2 border-black bg-primary hover:bg-primary-hover text-black font-heading font-black text-xs uppercase shadow-brutal-2xs flex items-center justify-center gap-1.5 transition-all text-center"
                    >
                      <span>View Tender</span>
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
