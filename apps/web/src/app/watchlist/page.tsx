"use client";

import React from "react";
import Link from "next/link";
import { useLedger } from "@/context/ledger-context";
import {
  Bookmark,
  FolderKanban,
  ArrowRight,
  ArrowLeft,
  Trash2,
  Activity,
} from "lucide-react";

export default function WatchlistPage() {
  const ledger = useLedger();
  const { watchlist, removeFromWatchlist, clearWatchlist, isNgoView } = ledger;

  return (
    <div className="w-full bg-dot-pattern min-h-screen text-black pb-20">
      <div className="w-full px-4 sm:px-6 lg:px-8 pt-5 sm:pt-8 flex flex-col gap-6 sm:gap-8">
        
        {/* Header Section */}
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="inline-flex items-center gap-2 bg-charcoal text-white border-2 border-black px-3 py-1.5 rounded-lg shadow-brutal-sm font-mono text-[10px] sm:text-xs font-bold uppercase max-w-full">
              <Bookmark className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="truncate">PROJECT WATCHLIST // TRACKED VIEWED INITIATIVES</span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <Link
                href="/dashboard"
                className="btn-brutal px-3 py-1.5 rounded-lg border-2 border-black bg-white hover:bg-neutral-100 text-black font-heading font-black text-[11px] uppercase shadow-brutal-2xs inline-flex items-center gap-1.5 transition-all"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Dashboard</span>
              </Link>
              <Link
                href="/projects?view=TESTBED"
                className="btn-brutal px-3 py-1.5 rounded-lg border-2 border-black bg-primary hover:bg-primary-hover text-black font-heading font-black text-[11px] uppercase shadow-brutal-2xs inline-flex items-center gap-1.5 transition-all"
              >
                <FolderKanban className="w-3.5 h-3.5" />
                <span>{isNgoView ? "Upload Proofs" : "Projects & Tenders"}</span>
              </Link>
              <Link
                href="/flow-tracer"
                className="btn-brutal px-3 py-1.5 rounded-lg border-2 border-black bg-neutral-100 hover:bg-neutral-200 text-black font-heading font-black text-[11px] uppercase shadow-brutal-2xs inline-flex items-center gap-1.5 transition-all"
              >
                <Activity className="w-3.5 h-3.5" />
                <span>Flow Tracer</span>
              </Link>
              {watchlist.length > 0 && (
                <button
                  type="button"
                  onClick={clearWatchlist}
                  className="btn-brutal px-3 py-1.5 rounded-lg border-2 border-black bg-white hover:bg-red-50 text-red-900 font-mono text-xs font-bold uppercase shadow-brutal-2xs cursor-pointer flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5 text-red-700" />
                  <span>Clear</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-4">
            <div>
              <h1 className="font-heading font-black text-2xl sm:text-4xl md:text-5xl uppercase tracking-tighter text-black">
                PROJECT WATCHLIST
              </h1>
              <p className="font-mono text-xs sm:text-sm text-black/70 max-w-xl pt-1">
                A personal register of project tenders you have viewed or inspected in this active session.
              </p>
            </div>

            <div className="card-brutal px-4 py-2 rounded-xl border-2 border-black bg-white shadow-brutal-sm font-mono text-xs flex items-center justify-between sm:justify-start gap-2 w-full sm:w-auto">
              <span className="font-bold text-black/60">TRACKED ITEMS:</span>
              <span className="font-black text-black bg-primary px-2 py-0.5 rounded border border-black text-sm">
                {watchlist.length}
              </span>
            </div>
          </div>
        </div>

        {/* ── Main Watchlist Content: Empty vs Populated State ── */}
        {watchlist.length === 0 ? (
          /* True Empty-By-Default State */
          <div className="card-brutal p-6 sm:p-14 rounded-2xl border-2 border-black bg-white shadow-brutal flex flex-col items-center text-center gap-5 max-w-2xl mx-auto my-4 sm:my-8 font-mono w-full">
            <div className="w-16 h-16 rounded-2xl border-2 border-black bg-neutral-100 flex items-center justify-center shadow-brutal-sm">
              <Bookmark className="w-8 h-8 text-black/40" />
            </div>

            <div className="flex flex-col gap-2">
              <h2 className="font-heading font-black text-xl sm:text-2xl uppercase tracking-tight text-black">
                Your Watchlist is empty — no projects viewed yet
              </h2>
              <p className="font-body text-xs sm:text-sm text-black/70 max-w-md leading-relaxed">
                Browse through our active tenders and project clusters in Projects &amp; Funding. As you view and inspect
                tenders, they will be automatically tracked here for quick reference and monitoring.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/projects#tenders"
                className="btn-brutal px-5 py-3 rounded-xl border-2 border-black bg-primary hover:bg-primary-hover text-black font-heading font-black text-xs uppercase shadow-brutal flex items-center gap-2 hover:translate-x-[1px] hover:translate-y-[1px] transition-all cursor-pointer"
              >
                <FolderKanban className="w-4 h-4 text-black" />
                <span>Browse Projects &amp; Tenders</span>
                <ArrowRight className="w-4 h-4 text-black" />
              </Link>
              <Link
                href="/dashboard"
                className="btn-brutal px-4 py-3 rounded-xl border-2 border-black bg-white hover:bg-neutral-100 text-black font-heading font-black text-xs uppercase shadow-brutal-sm flex items-center gap-2 transition-all"
              >
                <ArrowLeft className="w-4 h-4 text-black" />
                <span>Back to Dashboard</span>
              </Link>
            </div>
          </div>
        ) : (
          /* Populated Watchlist Grid */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 font-mono">
            {watchlist.map((item) => (
              <div
                key={item.tenderId}
                className="card-brutal p-5 rounded-2xl border-2 border-black bg-white shadow-brutal flex flex-col justify-between gap-4 transition-all hover:translate-x-[1px] hover:translate-y-[1px]"
              >
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-black text-xs bg-charcoal text-white px-2 py-0.5 rounded border border-black uppercase">
                      TENDER #{item.tenderId}
                    </span>
                    <span className="text-[10px] text-black/50 font-bold">
                      Viewed {item.viewedAt}
                    </span>
                  </div>

                  <h3 className="font-heading font-black text-base text-black leading-snug">
                    {item.title}
                  </h3>

                  <span className="text-[11px] text-black/70 font-semibold">
                    {item.category}
                  </span>

                  {/* Progress Bar */}
                  <div className="flex flex-col gap-1 pt-1">
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span>Funded: {item.percentage}%</span>
                      <span>Target: ₹{item.targetInr.toLocaleString("en-IN")}</span>
                    </div>
                    <div className="w-full h-3 rounded-full border-2 border-black bg-neutral-100 overflow-hidden">
                      <div
                        className="h-full bg-primary border-r border-black"
                        style={{ width: `${Math.min(100, Math.max(0, item.percentage))}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t-2 border-black gap-2">
                  <button
                    type="button"
                    onClick={() => removeFromWatchlist(item.tenderId)}
                    className="p-2 rounded-lg border-2 border-black bg-neutral-100 hover:bg-red-100 text-black/70 hover:text-red-900 shadow-brutal-2xs cursor-pointer transition-all"
                    title="Remove from watchlist"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>

                  <Link
                    href={`/flow-tracer?tender=${item.tenderId}`}
                    className="btn-brutal py-2 px-3 rounded-lg border-2 border-black bg-neutral-100 hover:bg-neutral-200 text-black font-heading font-black text-xs uppercase shadow-brutal-2xs flex items-center justify-center gap-1 transition-all"
                    title="Trace Escrow Flow"
                  >
                    <Activity className="w-3.5 h-3.5 text-black" />
                    <span>Trace</span>
                  </Link>

                  <Link
                    href={`/projects?tender=${item.tenderId}&view=TESTBED`}
                    className="btn-brutal flex-1 py-2 px-3 rounded-lg border-2 border-black bg-primary hover:bg-primary-hover text-black font-heading font-black text-xs uppercase shadow-brutal-xs flex items-center justify-center gap-1.5 transition-all text-center"
                  >
                    <span>{isNgoView ? "Submit Proof" : "Fund & Review"}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-black" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}

      </div>
    </div>
  );
}
