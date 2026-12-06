"use client";

import React, { useState } from "react";
import { usePathname } from "next/navigation";
import { useLedger } from "@/context/ledger-context";
import {
  Lock,
  RefreshCw,
  AlertTriangle,
  X,
} from "lucide-react";

export function LiveSyncBanner() {
  const pathname = usePathname();
  const isAuthPage = pathname === "/auth" || pathname === "/login";
  const {
    escrowStatus,
    frozenReason,
    unfreezeEscrow,
    apiSyncStatus,
    retryBackendSync,
    dismissPersistenceWarning,
  } = useLedger();

  const [isRetrying, setIsRetrying] = useState(false);
  const isFrozen = escrowStatus === "FROZEN";

  if (isAuthPage) {
    return null;
  }

  const hasAlert = isFrozen || apiSyncStatus.isWaking || Boolean(apiSyncStatus.persistenceWarning);
  if (!hasAlert) {
    return null;
  }

  const handleRetrySync = async () => {
    setIsRetrying(true);
    await retryBackendSync();
    setIsRetrying(false);
  };

  return (
    <div className="w-full relative z-30 flex flex-col">
      {/* Critical Escrow Freeze Alert Strip (Shown only when Frozen) */}
      {isFrozen && (
        <div className="w-full border-b-2 border-black bg-brutal-red text-white py-2 px-4 sm:px-6 lg:px-8 text-[11px] sm:text-xs font-mono">
          <div className="w-full flex flex-wrap items-center justify-between gap-2 sm:gap-3">
            <div className="flex items-center gap-2 flex-wrap min-w-0">
              <span className="font-heading font-black text-xs sm:text-sm text-white flex items-center gap-1.5 uppercase tracking-tight bg-black/40 px-2 py-0.5 rounded border border-white/40">
                <Lock className="w-3.5 h-3.5 text-yellow-300 shrink-0" />
                <span>ESCROW FROZEN</span>
              </span>
              <span className="font-mono font-bold text-white/95 break-words max-w-full sm:max-w-2xl">
                {frozenReason || "Escrow locked on integrity breach."}
              </span>
            </div>

            <button
              onClick={unfreezeEscrow}
              className="btn-brutal bg-white hover:bg-primary text-black font-heading font-black text-[11px] px-3 py-1 rounded-lg border border-black cursor-pointer shadow-brutal-xs uppercase shrink-0"
            >
              UNFREEZE ESCROW
            </button>
          </div>
        </div>
      )}

      {/* Cold-Start Slow-Response (>3s) Banner */}
      {apiSyncStatus.isWaking && (
        <div
          role="status"
          aria-live="polite"
          className="w-full bg-primary border-b-2 border-black py-1.5 px-4 sm:px-6 lg:px-8 text-xs font-mono text-black animate-in fade-in duration-150"
        >
          <div className="w-full flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold">
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-black shrink-0" />
              <span>Waking verification engine...</span>
            </div>
            <span className="text-[10px] font-black uppercase bg-white px-2 py-0.5 rounded border border-black">
              SYNCING ({apiSyncStatus.slowRequests})
            </span>
          </div>
        </div>
      )}

      {/* Honest Persistence Fallback Warning Strip */}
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
