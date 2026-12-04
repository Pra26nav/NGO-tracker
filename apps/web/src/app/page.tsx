"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLedger } from "@/context/ledger-context";
import {
  ShieldCheck,
  FolderKanban,
  Bookmark,
  LayoutDashboard,
  Activity,
  ArrowRight,
  Lock,
  Layers,
  FileCheck2,
  CheckCircle2,
  Building2,
  HeartHandshake,
  AlertTriangle,
  Sparkles,
  Landmark,
} from "lucide-react";

export default function HomePage() {
  const router = useRouter();
  const ledger = useLedger();

  useEffect(() => {
    if (!ledger.isAuthenticated) {
      router.replace("/auth");
    }
  }, [ledger.isAuthenticated, router]);

  if (!ledger.isAuthenticated) {
    return (
      <div className="min-h-screen bg-dot-pattern flex items-center justify-center p-4">
        <div className="p-4 bg-white border-2 border-black rounded-xl font-mono text-xs font-bold shadow-brutal flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-primary animate-pulse" />
          <span>CHECKING AUTHENTICATED SESSION...</span>
        </div>
      </div>
    );
  }

  const role = ledger.session?.role || ledger.activeRole;
  const userId = ledger.session?.userId || "USR-DONOR-8821";

  return (
    <div className="w-full bg-dot-pattern min-h-screen text-black pb-20">
      <div className="w-full px-4 sm:px-6 lg:px-8 pt-5 sm:pt-8 flex flex-col gap-6 sm:gap-8">
        
        {/* ── Hero Section with Active Session Summary ────────────── */}
        <div className="card-brutal p-4 sm:p-8 rounded-2xl border-2 border-black bg-white shadow-brutal flex flex-col gap-5 sm:gap-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b-2 border-black">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 sm:w-12 sm:h-12 bg-primary border-2 border-black rounded-xl flex items-center justify-center shadow-brutal-sm shrink-0">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                  <circle cx="12" cy="12" r="8" stroke="#000000" strokeWidth="2.5" />
                  <circle cx="12" cy="12" r="3" fill="#000000" />
                  <path d="M12 2V6M12 18V22M2 12H6M18 12H22" stroke="#000000" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </div>
              <div className="min-w-0">
                <span className="inline-block bg-charcoal text-primary text-[9px] sm:text-[10px] font-mono font-black px-2 py-0.5 rounded border border-black uppercase tracking-wider">
                  PURPOSE-BOUND PHILANTHROPIC ESCROW
                </span>
                <h1 className="font-heading font-black text-xl sm:text-3xl md:text-4xl uppercase tracking-tight text-black mt-0.5 break-words">
                  THE BLACK HOLE LEDGER
                </h1>
              </div>
            </div>

            {/* User Session Identity Card */}
            <div className="flex items-center gap-3 bg-neutral-100 border-2 border-black p-3 rounded-xl shadow-brutal-xs font-mono text-xs w-full md:w-auto">
              <div className="w-9 h-9 rounded-lg border-2 border-black bg-white flex items-center justify-center shrink-0">
                {role === "DONOR" ? (
                  <HeartHandshake className="w-5 h-5 text-emerald-700" />
                ) : (
                  <Building2 className="w-5 h-5 text-amber-700" />
                )}
              </div>
              <div className="flex flex-col text-left leading-tight min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-bold text-black/60 uppercase text-[10px]">ACTIVE ACCOUNT:</span>
                  <span className="font-black text-black truncate">{userId}</span>
                </div>
                <div className="flex items-center gap-1.5 pt-0.5 flex-wrap">
                  <span
                    className={`px-1.5 py-0.2 rounded border border-black font-black text-[9px] uppercase ${
                      role === "DONOR" ? "bg-emerald-200 text-emerald-950" : "bg-primary text-black"
                    }`}
                  >
                    {role === "DONOR" ? "DONOR VIEW (LOCKED)" : "NGO OPERATIONS (LOCKED)"}
                  </span>
                  <span className="text-[10px] text-emerald-800 font-bold flex items-center gap-0.5">
                    <CheckCircle2 className="w-3 h-3 text-emerald-700" />
                    <span>Verified</span>
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <p className="font-body text-sm sm:text-base text-black/80 max-w-2xl leading-relaxed">
              Welcome to the hybrid philanthropic escrow clearinghouse for verifiable rural development. FastAPI computes
              deterministic SHA-256 / <code className="font-mono text-xs bg-neutral-100 px-1 rounded">bytes32</code> proofs
              and enforces role locks, MongoDB Atlas persists the immutable-style audit ledger, and{" "}
              <code className="font-mono text-xs bg-neutral-100 px-1 rounded">PurposeBoundEscrow.sol</code> defines the
              milestone release specification.
            </p>

            <Link
              href="/projects"
              className="btn-brutal w-full md:w-auto justify-center min-h-[44px] px-5 py-3 rounded-xl border-2 border-black bg-primary hover:bg-primary-hover text-black font-heading font-black text-sm uppercase shadow-brutal flex items-center gap-2 hover:translate-x-[1px] hover:translate-y-[1px] transition-all whitespace-nowrap shrink-0"
            >
              <span>Explore Active Tenders</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

        {/* ── Quick Actions Grid ─────────────────────────────────── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 font-mono">
          {/* Action 1: Projects & Tenders */}
          <Link
            href="/projects"
            className="card-brutal p-5 rounded-xl border-2 border-black bg-white hover:bg-neutral-50 shadow-brutal flex flex-col justify-between gap-4 transition-all hover:translate-x-[1px] hover:translate-y-[1px]"
          >
            <div className="flex flex-col gap-2">
              <div className="w-10 h-10 rounded-lg border-2 border-black bg-primary flex items-center justify-center shadow-brutal-2xs">
                <FolderKanban className="w-5 h-5 text-black" />
              </div>
              <h3 className="font-heading font-black text-sm uppercase text-black">
                Projects &amp; Tenders
              </h3>
              <p className="font-body text-xs text-black/70 leading-relaxed">
                Browse all 4 Wardha Cluster tenders, view milestone progress, and allocate funding directly.
              </p>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-black/10 text-xs font-black text-black">
              <span>EXPLORE DIRECTORY</span>
              <ArrowRight className="w-3.5 h-3.5 text-black" />
            </div>
          </Link>

          {/* Action 2: My Watchlist */}
          <Link
            href="/watchlist"
            className="card-brutal p-5 rounded-xl border-2 border-black bg-white hover:bg-neutral-50 shadow-brutal flex flex-col justify-between gap-4 transition-all hover:translate-x-[1px] hover:translate-y-[1px]"
          >
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-lg border-2 border-black bg-emerald-100 flex items-center justify-center shadow-brutal-2xs">
                  <Bookmark className="w-5 h-5 text-emerald-800" />
                </div>
                <span className="text-[10px] font-black px-2 py-0.5 rounded border border-black bg-neutral-100">
                  {ledger.watchlist.length} VIEWED
                </span>
              </div>
              <h3 className="font-heading font-black text-sm uppercase text-black">
                Project Watchlist
              </h3>
              <p className="font-body text-xs text-black/70 leading-relaxed">
                Tracked project tenders you have viewed during your active session.
              </p>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-black/10 text-xs font-black text-black">
              <span>VIEW WATCHLIST</span>
              <ArrowRight className="w-3.5 h-3.5 text-black" />
            </div>
          </Link>

          {/* Action 3: Funded Dashboard */}
          <Link
            href="/dashboard"
            className="card-brutal p-5 rounded-xl border-2 border-black bg-white hover:bg-neutral-50 shadow-brutal flex flex-col justify-between gap-4 transition-all hover:translate-x-[1px] hover:translate-y-[1px]"
          >
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-lg border-2 border-black bg-amber-100 flex items-center justify-center shadow-brutal-2xs">
                  <LayoutDashboard className="w-5 h-5 text-amber-800" />
                </div>
                <span className="text-[10px] font-black px-2 py-0.5 rounded border border-black bg-neutral-100">
                  {ledger.fundedProjects.length} FUNDED
                </span>
              </div>
              <h3 className="font-heading font-black text-sm uppercase text-black">
                Funded Dashboard
              </h3>
              <p className="font-body text-xs text-black/70 leading-relaxed">
                Audit every rupee you have purpose-bound into escrow with live milestone tracking.
              </p>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-black/10 text-xs font-black text-black">
              <span>OPEN DASHBOARD</span>
              <ArrowRight className="w-3.5 h-3.5 text-black" />
            </div>
          </Link>

          {/* Action 4: Live Fund Flow */}
          <Link
            href="/flow-tracer"
            className="card-brutal p-5 rounded-xl border-2 border-black bg-white hover:bg-neutral-50 shadow-brutal flex flex-col justify-between gap-4 transition-all hover:translate-x-[1px] hover:translate-y-[1px]"
          >
            <div className="flex flex-col gap-2">
              <div className="w-10 h-10 rounded-lg border-2 border-black bg-cyan-100 flex items-center justify-center shadow-brutal-2xs">
                <Activity className="w-5 h-5 text-cyan-800" />
              </div>
              <h3 className="font-heading font-black text-sm uppercase text-black">
                Live Fund Flow
              </h3>
              <p className="font-body text-xs text-black/70 leading-relaxed">
                Interactive bank statement ledger, Merkle hash trees, and zero-gas transaction relayer.
              </p>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-black/10 text-xs font-black text-black">
              <span>TRACE RELEASES</span>
              <ArrowRight className="w-3.5 h-3.5 text-black" />
            </div>
          </Link>
        </div>

        {/* ── Protocol Architecture Highlights (4 Concise Cards) ─── */}
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="font-heading font-black text-lg sm:text-xl uppercase tracking-tight text-black flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-primary" />
              <span>CORE ESCROW PROTOCOL MECHANISMS</span>
            </h2>
            <span className="font-mono text-xs font-bold text-black/60 hidden sm:inline">
              AUDIT COMPLIANCE STANDARDS
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 font-mono">
            {/* Card 1: Purpose-Bound Escrow Vault */}
            <div className="card-brutal p-4 sm:p-6 rounded-xl border-2 border-black bg-white shadow-brutal flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-primary rounded-lg border-2 border-black shrink-0">
                  <Lock className="w-5 h-5 text-black" />
                </div>
                <div>
                  <span className="text-[10px] font-black text-black/60 uppercase">MECHANISM 01</span>
                  <h3 className="font-heading font-black text-sm uppercase text-black">
                    Purpose-Bound Escrow Vault (100% Locked)
                  </h3>
                </div>
              </div>
              <p className="font-body text-xs text-black/80 leading-relaxed">
                Donor contributions (INR UPI &amp; bank transfers) are validated by the FastAPI verifier, persisted in
                MongoDB Atlas (<code className="font-mono text-[11px]">hash_ledger</code>), and governed by the{" "}
                <code className="font-mono text-[11px]">PurposeBoundEscrow.sol</code> contract specification (testnet-ready)
                with a hard cluster cap of <strong>₹1,34,64,000</strong>.
              </p>
              <div className="p-2.5 rounded-lg border border-black/20 bg-neutral-50 text-[11px] font-bold text-black/70 flex flex-wrap items-center justify-between gap-1">
                <span>Vault Enforcement:</span>
                <span className="text-black font-black uppercase">Zero NGO Liquidity Leakage</span>
              </div>
            </div>

            {/* Card 2: Tranche Milestone Weighting (20/30/30/20) */}
            <div className="card-brutal p-4 sm:p-6 rounded-xl border-2 border-black bg-white shadow-brutal flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-sage rounded-lg border-2 border-black shrink-0">
                  <Layers className="w-5 h-5 text-black" />
                </div>
                <div>
                  <span className="text-[10px] font-black text-black/60 uppercase">MECHANISM 02</span>
                  <h3 className="font-heading font-black text-sm uppercase text-black">
                    Tranche Milestone Weighting (20/30/30/20)
                  </h3>
                </div>
              </div>
              <p className="font-body text-xs text-black/80 leading-relaxed">
                Disbursements are partitioned mathematically into 4 discrete tranches: Tranche 1 Mobilization (20% · ₹26,92,800),
                Tranche 2 Heavy Materials &amp; Drilling (30% · ₹40,39,200), Tranche 3 Solar Storage (30% · ₹40,39,200), and
                Tranche 4 Commissioning (20% · ₹26,92,800). Each tranche unlocks only upon satisfactory proof verification.
              </p>
              <div className="p-2.5 rounded-lg border border-black/20 bg-neutral-50 text-[11px] font-bold text-black/70 flex flex-wrap items-center justify-between gap-1">
                <span>Tranche Formula:</span>
                <span className="text-black font-black uppercase">₹26.9L + ₹40.4L + ₹40.4L + ₹26.9L</span>
              </div>
            </div>

            {/* Card 3: SHA-256 Anti-Malpractice & Duplicate Bill Gate */}
            <div className="card-brutal p-4 sm:p-6 rounded-xl border-2 border-black bg-white shadow-brutal flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-red-100 rounded-lg border-2 border-black shrink-0">
                  <FileCheck2 className="w-5 h-5 text-red-700" />
                </div>
                <div>
                  <span className="text-[10px] font-black text-black/60 uppercase">MECHANISM 03</span>
                  <h3 className="font-heading font-black text-sm uppercase text-black">
                    SHA-256 Duplicate Bill &amp; Proof Intercept
                  </h3>
                </div>
              </div>
              <p className="font-body text-xs text-black/80 leading-relaxed">
                NGO officers upload invoice PDFs and geotagged field progress photos. FastAPI generates a deterministic
                SHA-256 / <code className="font-mono text-[11px]">bytes32</code> digest and semantic nullifier persisted in
                MongoDB Atlas (<code className="font-mono text-[11px]">proof_hashes</code>). Duplicate bills or hash
                mismatches return <code className="font-mono text-[11px]">HTTP 409</code> and freeze the tranche.
              </p>
              <div className="p-2.5 rounded-lg border border-black/20 bg-neutral-50 text-[11px] font-bold text-black/70 flex flex-wrap items-center justify-between gap-1">
                <span>Collision Protection:</span>
                <span className="text-black font-black uppercase">Cryptographic Nullifier Intercept</span>
              </div>
            </div>

            {/* Card 4: Tranche-Scoped Donor Release Acknowledgment */}
            <div className="card-brutal p-4 sm:p-6 rounded-xl border-2 border-black bg-white shadow-brutal flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-emerald-100 rounded-lg border-2 border-black shrink-0">
                  <ShieldCheck className="w-5 h-5 text-emerald-800" />
                </div>
                <div>
                  <span className="text-[10px] font-black text-black/60 uppercase">MECHANISM 04</span>
                  <h3 className="font-heading font-black text-sm uppercase text-black">
                    Tranche-Scoped Donor Release Acknowledgment
                  </h3>
                </div>
              </div>
              <p className="font-body text-xs text-black/80 leading-relaxed">
                Democratized release authority: When field evidence is anchored for a milestone, only donors who contributed
                capital directly to that specific tranche receive an interactive notification to review geotagged field photos
                and authorize payout to the vendor's verified bank account.
              </p>
              <div className="p-2.5 rounded-lg border border-black/20 bg-neutral-50 text-[11px] font-bold text-black/70 flex flex-wrap items-center justify-between gap-1">
                <span>Signoff Quorum:</span>
                <span className="text-black font-black uppercase">Verified Contributor Consent</span>
              </div>
            </div>
          </div>
        </div>

        {/* ── Live Protocol Status Strip ─────────────────────────── */}
        <div className="card-brutal p-4 rounded-xl border-2 border-black bg-charcoal text-white shadow-brutal flex flex-wrap items-center justify-between gap-4 font-mono text-xs">
          <div className="flex items-center gap-3">
            <span className="w-3 h-3 rounded-full bg-emerald-400 animate-pulse border border-black" />
            <span className="font-bold">LIVE PROTOCOL STATUS:</span>
            <span className="text-emerald-400 font-black">ALL ESCROW CONTRACTS OPERATING NORMALLY</span>
          </div>

          <div className="flex items-center gap-4 text-xs font-bold flex-wrap">
            <span>TOTAL POOL: ₹1,34,64,000</span>
            <span className="text-white/40">|</span>
            <span>SETTLED: ₹26,92,800</span>
            <span className="text-white/40">|</span>
            <span>VAULT HOLDINGS: ₹1,07,71,200</span>
          </div>
        </div>

      </div>
    </div>
  );
}
