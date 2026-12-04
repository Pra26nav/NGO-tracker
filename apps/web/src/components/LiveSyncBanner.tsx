"use client";

import React, { useState, useEffect } from "react";
import { useLedger } from "@/context/ledger-context";
import { isDemoSafeMode } from "@/lib/demo-safe";
import { ethToInr } from "@/lib/currency";
import { Lock, RefreshCw, Zap, Coins, ShieldAlert, AlertTriangle } from "lucide-react";

export function LiveSyncBanner() {
  const {
    totalDonated,
    vaultBalance,
    escrowStatus,
    frozenReason,
    recentTxs,
    resetToBaseline,
    unfreezeEscrow,
  } = useLedger();

  const [isResetting, setIsResetting] = useState(false);
  const [demoSafeActive, setDemoSafeActive] = useState(false);
  const isFrozen = escrowStatus === "FROZEN";

  useEffect(() => {
    setDemoSafeActive(isDemoSafeMode());
  }, []);

  const handleReset = () => {
    setIsResetting(true);
    resetToBaseline();
    setTimeout(() => setIsResetting(false), 500);
  };

  return (
    <div
      className={`w-full border-b-2 border-black transition-colors py-2 px-3 sm:px-6 text-[11px] sm:text-xs font-mono relative z-30 ${
        isFrozen
          ? "bg-brutal-red text-white"
          : "bg-sage text-black"
      }`}
    >
      <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-2 sm:gap-3">
        {/* Left Narrative Status */}
        <div className="flex items-center gap-2 flex-wrap min-w-0">
          {isFrozen ? (
            <div className="flex items-center gap-2 flex-wrap min-w-0">
              <span className="w-2.5 h-2.5 sm:w-3 sm:h-3 bg-white rounded-full border border-black animate-ping shrink-0" />
              <span className="font-heading font-black text-xs sm:text-sm text-white flex items-center gap-1.5 uppercase tracking-tight bg-black/40 px-2 py-0.5 rounded border border-white/40 animate-pulse">
                <Lock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-yellow-300 shrink-0" />
                <span>
                  {frozenReason?.includes("OVER-BUDGET") || frozenReason?.includes("Auto-Freeze") || frozenReason?.includes("exceeds tranche cap")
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
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-brutal-green border border-black shrink-0" />
              <span className="font-heading font-extrabold text-black tracking-tight leading-snug">
                <span className="sm:hidden">LIVE SYNC: PurposeBoundEscrow.sol</span>
                <span className="hidden sm:inline">LIVE SYNC: Connected to PurposeBoundEscrow.sol &amp; Multi-Hop Banking Settlement DAG</span>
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

        {/* Right Metric Pills & Tactile Reset Button */}
        <div className="flex items-center gap-2 flex-wrap ml-auto">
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
  );
}
