"use client";

import React, { useState, useEffect } from "react";
import { usePathname } from "next/navigation";
import { useLedger } from "@/context/ledger-context";
import { isDemoSafeMode } from "@/lib/demo-safe";
import { ethToInr } from "@/lib/currency";
import {
  Lock,
  RefreshCw,
  Zap,
  Coins,
  AlertTriangle,
  Database,
  WifiOff,
  X,
} from "lucide-react";

export function LiveSyncBanner() {
  const pathname = usePathname();
  const isAuthPage = pathname === "/auth" || pathname === "/login";
  const {
    totalDonated,
    vaultBalance,
    escrowStatus,
    frozenReason,
    unfreezeEscrow,
    apiSyncStatus,
    backendHealth,
    retryBackendSync,
    dismissPersistenceWarning,
  } = useLedger();

  const [demoSafeActive, setDemoSafeActive] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const isFrozen = escrowStatus === "FROZEN";

  useEffect(() => {
    setDemoSafeActive(isDemoSafeMode());
  }, []);

  if (isAuthPage) {
    return null;
  }

  const handleRetrySync = async () => {
    setIsRetrying(true);
    await retryBackendSync();
    setIsRetrying(false);
  };

  const renderDbBadge = () => {
    if (apiSyncStatus.isWaking || apiSyncStatus.mode === "checking") {
      return (
        <span className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded bg-amber-200 border-2 border-black text-black font-mono font-black shadow-brutal-sm text-[10px] sm:text-xs">
          <RefreshCw className="w-3 h-3 animate-spin shrink-0" />
          <span className="hidden sm:inline">Waking Cloud DB...</span>
          <span className="sm:hidden">Waking</span>
        </span>
      );
    }
    if (backendHealth.online && backendHealth.mongodbConnected) {
      return (
        <span
          className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded bg-emerald-200 border-2 border-black text-emerald-950 font-mono font-black shadow-brutal-sm text-[10px] sm:text-xs"
          title={`Live Verifier API + MongoDB Atlas (${backendHealth.dbName || "black_hole_ledger"})`}
        >
          <Database className="w-3 h-3 shrink-0 text-emerald-800" />
          <span className="hidden sm:inline">MongoDB Atlas</span>
          <span className="sm:hidden">Atlas</span>
        </span>
      );
    }
    if (backendHealth.online && !backendHealth.mongodbConnected) {
      return (
        <span
          className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded bg-amber-200 border-2 border-black text-amber-950 font-mono font-black shadow-brutal-sm text-[10px] sm:text-xs"
          title="Verifier API online, but MongoDB Atlas is disconnected (in-memory fallback active)"
        >
          <AlertTriangle className="w-3 h-3 shrink-0 text-amber-800" />
          <span className="hidden sm:inline">In-Memory Fallback</span>
          <span className="sm:hidden">Memory</span>
        </span>
      );
    }
    return (
      <span
        className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded bg-rose-200 border-2 border-black text-rose-950 font-mono font-black shadow-brutal-sm text-[10px] sm:text-xs"
        title="Backend API unreachable — changes saved locally in browser only"
      >
        <WifiOff className="w-3 h-3 shrink-0 text-rose-800" />
        <span className="hidden sm:inline">Offline (Local)</span>
        <span className="sm:hidden">Offline</span>
      </span>
    );
  };

  return (
    <div className="w-full relative z-30 flex flex-col">
      {/* Main Live Escrow Sync Strip */}
      <div
        className={`w-full border-b-2 border-black transition-colors py-2 px-4 sm:px-6 lg:px-8 text-[11px] sm:text-xs font-mono ${
          isFrozen ? "bg-brutal-red text-white" : "bg-sage text-black"
        }`}
      >
        <div className="w-full flex flex-wrap items-center justify-between gap-2 sm:gap-3">
          {/* Left Narrative Status */}
          <div className="flex items-center gap-2 flex-wrap min-w-0">
            {isFrozen ? (
              <div className="flex items-center gap-2 flex-wrap min-w-0">
                <span className="w-2.5 h-2.5 sm:w-3 sm:h-3 bg-white rounded-full border border-black animate-ping shrink-0" />
                <span className="font-heading font-black text-xs sm:text-sm text-white flex items-center gap-1.5 uppercase tracking-tight bg-black/40 px-2 py-0.5 rounded border border-white/40 animate-pulse">
                  <Lock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-yellow-300 shrink-0" />
                  <span>
                    {frozenReason?.includes("OVER-BUDGET") ||
                    frozenReason?.includes("Auto-Freeze") ||
                    frozenReason?.includes("exceeds tranche cap")
                      ? "AUTO-FROZE: OVER-BUDGET DEMAND DETECTED"
                      : "AUTONOMOUS CIRCUIT BREAKER TRIPPED: ESCROW FROZEN"}
                  </span>
                </span>
                <span className="hidden md:inline font-bold">•</span>
                <span className="font-mono font-bold text-white/95 break-words max-w-full sm:max-w-2xl">
                  {frozenReason || "Smart contract escrow locked. Capital preserved on-chain."}
                </span>
              </div>
            ) : (
              <div
                className="flex items-center gap-2 min-w-0"
                title="Hybrid Architecture: FastAPI verifies SHA-256 / bytes32 proofs and role locks, MongoDB Atlas persists ledger records, paired with the PurposeBoundEscrow.sol contract specification (no unverified mainnet settlement)."
              >
                <span className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-brutal-green border border-black shrink-0" />
                <span className="font-heading font-extrabold text-black tracking-tight leading-snug">
                  <span className="sm:hidden">HYBRID SYNC: FastAPI + Atlas · Escrow Spec</span>
                  <span className="hidden sm:inline">
                    HYBRID SYNC: FastAPI Verifier + MongoDB Atlas · PurposeBoundEscrow.sol Design
                  </span>
                </span>
              </div>
            )}

            {demoSafeActive && (
              <span className="px-2 py-0.5 rounded bg-white text-black border border-black text-[10px] font-mono font-bold flex items-center gap-1 shrink-0">
                <Zap className="w-3 h-3 text-black" />
                <span>DEMO SAFE MODE</span>
              </span>
            )}
          </div>

          {/* Right Metric Pills & Live API/Atlas Pill */}
          <div className="flex items-center gap-2 flex-wrap ml-auto">
            {renderDbBadge()}

            {/* Vault Balance Pill */}
            <div className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded bg-white border-2 border-black text-black font-mono font-bold shadow-brutal-sm text-[10px] sm:text-xs">
              <Coins className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
              <span className="text-black/60">Vault:</span>
              <span>{ethToInr(vaultBalance)}</span>
            </div>

            {/* Total Donated Pill */}
            <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded bg-white border-2 border-black text-black font-mono font-bold shadow-brutal-sm">
              <span className="text-black/60">Committed:</span>
              <span>{ethToInr(totalDonated)}</span>
            </div>

            {/* Unfreeze Action if Frozen */}
            {isFrozen && (
              <button
                onClick={unfreezeEscrow}
                className="btn-brutal bg-white hover:bg-primary text-black font-heading font-black text-[11px] px-3 py-1 rounded-lg border border-black cursor-pointer shadow-brutal-xs uppercase"
              >
                UNFREEZE ESCROW
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Cold-Start Slow-Response (>3s) Banner */}
      {apiSyncStatus.isWaking && (
        <div
          role="status"
          aria-live="polite"
          className="w-full bg-primary border-b-2 border-black py-2 px-4 sm:px-6 lg:px-8 text-xs font-mono text-black animate-in fade-in duration-150"
        >
          <div className="w-full flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold">
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-black shrink-0" />
              <span>
                Waking verification engine &amp; syncing with MongoDB Atlas...
              </span>
            </div>
            <span className="text-[10px] font-black uppercase bg-white px-2 py-0.5 rounded border border-black">
              WAKING CLOUD DB... ({apiSyncStatus.slowRequests} PENDING)
            </span>
          </div>
        </div>
      )}

      {/* Honest Persistence Fallback Warning Strip (Only shown if a DB write could not persist to Atlas) */}
      {!apiSyncStatus.isWaking && apiSyncStatus.persistenceWarning && (
        <div
          role="alert"
          className="w-full bg-amber-100 border-b-2 border-black py-1.5 px-4 sm:px-6 lg:px-8 text-[11px] sm:text-xs font-mono text-amber-950"
        >
          <div className="w-full flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold min-w-0">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
              <span className="break-words">{apiSyncStatus.persistenceWarning}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0 ml-auto">
              <button
                type="button"
                onClick={handleRetrySync}
                disabled={isRetrying}
                className="px-2.5 py-0.5 rounded border border-black bg-white hover:bg-neutral-100 text-black font-black text-[10px] uppercase cursor-pointer flex items-center gap-1"
              >
                <RefreshCw className={`w-3 h-3 ${isRetrying ? "animate-spin" : ""}`} />
                <span>{isRetrying ? "Checking..." : "Retry Sync"}</span>
              </button>
              <button
                type="button"
                onClick={dismissPersistenceWarning}
                className="p-0.5 rounded border border-black bg-white hover:bg-neutral-100 text-black cursor-pointer"
                aria-label="Dismiss sync notice"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
