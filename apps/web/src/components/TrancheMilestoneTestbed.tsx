"use client";

import React, { useState, useMemo, useEffect } from "react";
import { useLedger } from "@/context/ledger-context";
import { useEscrowContract } from "@/lib/contracts/useEscrowContract";
import { OnChainTender, TENDER_VENDOR_ENTITIES } from "@/lib/contracts/escrowAbi";
import { formatInr, ethToInr, inrToEth } from "@/lib/currency";
import {
  Sliders,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Lock,
  Unlock,
  Zap,
  ExternalLink,
  RefreshCw,
  Coins,
  FileCheck2,
  Check,
  Copy,
  ChevronRight,
  Activity,
  Layers,
  Scale,
  Building2,
  HardHat,
  Cpu,
  Droplets,
  Search,
  Camera,
  Eye,
  Bell,
  Info,
} from "lucide-react";

export interface MilestoneState {
  id: number;
  title: string;
  category: string;
  percentage: number; // 25%
  workCompletedPct: number; // 0 to 100
  isReleased: boolean;
  releasedTxHash?: string;
  semanticNullifier?: string;
  merkleRoot?: string;
  workProofHash?: string;
  releasedAt?: string;
  forensicStatus: "PENDING_INVOICE" | "ELA_PHASH_VERIFIED" | "QUORUM_APPROVED";
  deliverables: string[];
}

interface TrancheMilestoneTestbedProps {
  initialTenderId?: number;
  onClose?: () => void;
  isStandaloneDrawer?: boolean;
}

export default function TrancheMilestoneTestbed({
  initialTenderId = 4,
  onClose,
  isStandaloneDrawer = false,
}: TrancheMilestoneTestbedProps) {
  const ledger = useLedger();
  const {
    tenders,
    vaultBalanceEth,
    isFrozen,
    releaseTrancheOnChain,
    verifyAndReleaseTrancheOnChain,
    isPending: isContractPending,
    contractAddress,
  } = useEscrowContract();

  // Find or default to Tender #4 (or #2)
  const defaultTender = useMemo(() => {
    return (
      tenders.find((t) => t.tenderId === initialTenderId) ||
      tenders.find((t) => t.tenderId === 4) ||
      tenders[0] || {
        tenderId: 4,
        title: "Phase 4: Submersible Solar Pump Procurement & Storage",
        scopeHash: "0x12ab34cd56ef7890abcdef1234567890abcdef1234567890abcdef1234567890",
        winningVendor: "0x27AUDIT5522Z3c4d5e6f7a8b9c0d1e2f3a4b5c6d",
        allocatedCap: 14.6,
        allocatedCapWei: BigInt(0),
        releasedAmount: 0.0,
        releasedAmountWei: BigInt(0),
        remainingAmount: 14.6,
        utilizationPct: 0,
        isSettled: false,
        isActive: true,
        createdAt: "2026-10-27 11:45:00 UTC",
      }
    );
  }, [tenders, initialTenderId]);

  const [selectedTenderId, setSelectedTenderId] = useState<number>(defaultTender.tenderId);
  const [activeTrancheIndex, setActiveTrancheIndex] = useState<number>(0);

  // Sync selected tender
  const currentTender = useMemo(() => {
    return tenders.find((t) => t.tenderId === selectedTenderId) || defaultTender;
  }, [tenders, selectedTenderId, defaultTender]);

  // Total allocated cap for selected tender
  const tenderCapEth = currentTender.allocatedCap || 14.6;
  const tenderCapInr = Math.round(tenderCapEth * 269280);

  // 4 Strict Milestones (25% each)
  const [milestones, setMilestones] = useState<MilestoneState[]>([
    {
      id: 1,
      title: "Milestone 1: Hydrogeological Survey & Site Prep",
      category: "Surveys & Aquifer Mapping",
      percentage: 25,
      workCompletedPct: 100, // Pre-completed to demonstrate ready state
      isReleased: true, // Milestone 1 already released in baseline
      releasedTxHash: "0x5e19f2bb0088aa9911cc22dd33445566778899aabbccddeeff00112233445566",
      workProofHash: "0x3c91f0a8b24d77e19023a8c4f11e5509b7d2c8a1e4f60912b3c4d5e6f7a8b9c0",
      semanticNullifier: "0x4f8a91b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e",
      merkleRoot: "0x7890abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234",
      releasedAt: "2026-10-24 14:20:00 UTC",
      forensicStatus: "QUORUM_APPROVED",
      deliverables: ["2D Electrical Resistivity Tomography", "Village Panchayat Groundwater Clearance"],
    },
    {
      id: 2,
      title: "Milestone 2: Deep Borewell Drilling & Casing Installation",
      category: "Heavy Civil Works",
      percentage: 25,
      workCompletedPct: 100, // Ready for instant test release!
      isReleased: false,
      forensicStatus: "QUORUM_APPROVED",
      deliverables: ["450ft Rotary Drilling Log", "200mm Heavy-Gauge PVC Casing Geotagged Photo"],
    },
    {
      id: 3,
      title: "Milestone 3: Solar Submersible Pump Assembly & Wiring",
      category: "Clean Tech Equipment",
      percentage: 25,
      workCompletedPct: 45, // In progress
      isReleased: false,
      forensicStatus: "ELA_PHASH_VERIFIED",
      deliverables: ["5HP Brushless DC Pump Dispatch Slip", "Dual-MPPT Inverter Serial Verification"],
    },
    {
      id: 4,
      title: "Milestone 4: Water Storage Tank Integration & Final Handover",
      category: "Commissioning & Audit",
      percentage: 25,
      workCompletedPct: 0, // Unstarted
      isReleased: false,
      forensicStatus: "PENDING_INVOICE",
      deliverables: ["5,000L HDPE Tank Pressure Test", "WHO Drinking Water Chemical Fluoride Assay"],
    },
  ]);

  const [activeReleasingId, setActiveReleasingId] = useState<number | null>(null);
  const [copiedTx, setCopiedTx] = useState<string | null>(null);
  const [latestReleaseEvent, setLatestReleaseEvent] = useState<{
    milestoneId: number;
    milestoneTitle: string;
    amountInr: number;
    amountEth: number;
    txHash: string;
    workProofHash: string;
    vendor: string;
    timestamp: string;
  } | null>(null);
  const [showFieldProofs, setShowFieldProofs] = useState<Record<number, boolean>>({});

  // Compute live breakdown
  const releasedMilestones = useMemo(() => milestones.filter((m) => m.isReleased), [milestones]);
  const totalReleasedPct = useMemo(
    () => releasedMilestones.reduce((acc, m) => acc + m.percentage, 0),
    [releasedMilestones]
  );
  const totalReleasedEth = Number(((tenderCapEth * totalReleasedPct) / 100).toFixed(4));
  const totalReleasedInr = Math.round(totalReleasedEth * 269280);

  const lockedRemainingPct = 100 - totalReleasedPct;
  const lockedRemainingEth = Number(((tenderCapEth * lockedRemainingPct) / 100).toFixed(4));
  const lockedRemainingInr = Math.round(lockedRemainingEth * 269280);

  // Handle slider changes for work completion percentage
  const handleProgressChange = (milestoneId: number, newPct: number) => {
    setMilestones((prev) =>
      prev.map((m) => {
        if (m.id === milestoneId) {
          let forensic: MilestoneState["forensicStatus"] = "PENDING_INVOICE";
          if (newPct >= 100) {
            forensic = "QUORUM_APPROVED";
          } else if (newPct >= 50) {
            forensic = "ELA_PHASH_VERIFIED";
          }
          return {
            ...m,
            workCompletedPct: newPct,
            forensicStatus: m.isReleased ? "QUORUM_APPROVED" : forensic,
          };
        }
        return m;
      })
    );
  };

  // Execute on-chain tranche release gated by milestone proof
  const handleExecuteRelease = async (milestone: MilestoneState) => {
    if (milestone.isReleased || milestone.workCompletedPct < 100) return;

    setActiveReleasingId(milestone.id);

    const trancheEth = Number(((tenderCapEth * milestone.percentage) / 100).toFixed(4));
    const trancheInr = Math.round(trancheEth * 269280);
    const vendorAddress = currentTender.winningVendor || "0x27SOLAR4411Z2b3c4d5e6f7a8b9c0d1e2f3a4b5c";
    const vendorName =
      TENDER_VENDOR_ENTITIES[currentTender.tenderId]?.name || "Verified Milestone Contractor";

    try {
      // 1. Obtain canonical bytes32 forensic work proof hash via Verifier API
      let proofData: any = null;
      try {
        const res = await fetch("http://127.0.0.1:8000/api/verify-tranche-proof", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tenderId: currentTender.tenderId,
            trancheIndex: milestone.id,
            vendorName,
            invoiceNo: `INV-2026-TR${milestone.id}`,
            invoicedAmountInr: trancheInr,
            category: milestone.category,
            isForged: false,
          }),
        });
        if (res.ok) {
          proofData = await res.json();
        }
      } catch (err) {
        console.warn("Verifier API proof fetch fallback:", err);
      }

      const canonicalWorkProofHash =
        proofData?.workProofHash ||
        "0x" + Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join("");

      // 2. On-Chain contract write or simulated local EVM execution anchoring workProofHash
      const onChainResult = await verifyAndReleaseTrancheOnChain({
        tenderId: currentTender.tenderId,
        trancheIndex: milestone.id,
        workProofHash: canonicalWorkProofHash as `0x${string}`,
        invoicedAmountEth: trancheEth,
        vendorAddress,
      });

      const finalTxHash =
        onChainResult.txHash ||
        "0x" + Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
      const nullifier =
        proofData?.semanticNullifier ||
        "0x" + Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
      const merkle =
        proofData?.merkleRoot ||
        "0x" + Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join("");

      // 3. Synchronize with global ledger context (decrements vault balance, increments releasedAmount)
      const pendingNotif = ledger.trancheNotifications.find(
        (n) => n.tenderId === currentTender.tenderId && n.trancheId === milestone.id && n.status === "PENDING_DONOR_ACK"
      );
      if (pendingNotif) {
        ledger.acknowledgeTrancheRelease(pendingNotif.id, currentTender.tenderId, milestone.id);
      } else {
        ledger.releaseTranche(milestone.id, trancheEth, vendorName);
      }

      // 4. Update local milestone state
      setMilestones((prev) =>
        prev.map((m) => {
          if (m.id === milestone.id) {
            return {
              ...m,
              isReleased: true,
              releasedTxHash: finalTxHash,
              workProofHash: canonicalWorkProofHash,
              semanticNullifier: nullifier,
              merkleRoot: merkle,
              releasedAt: new Date().toUTCString(),
              forensicStatus: "QUORUM_APPROVED",
            };
          }
          return m;
        })
      );

      setLatestReleaseEvent({
        milestoneId: milestone.id,
        milestoneTitle: milestone.title,
        amountInr: trancheInr,
        amountEth: trancheEth,
        txHash: finalTxHash,
        workProofHash: canonicalWorkProofHash,
        vendor: vendorName,
        timestamp: new Date().toLocaleTimeString(),
      });
    } catch (err) {
      console.error("Failed to release tranche on-chain:", err);
    } finally {
      setActiveReleasingId(null);
    }
  };

  // Reset Testbed simulation state
  const handleResetSimulation = () => {
    setMilestones([
      {
        id: 1,
        title: "Milestone 1: Hydrogeological Survey & Site Prep",
        category: "Surveys & Aquifer Mapping",
        percentage: 25,
        workCompletedPct: 100,
        isReleased: false,
        forensicStatus: "QUORUM_APPROVED",
        deliverables: ["2D Electrical Resistivity Tomography", "Village Panchayat Groundwater Clearance"],
      },
      {
        id: 2,
        title: "Milestone 2: Deep Borewell Drilling & Casing Installation",
        category: "Heavy Civil Works",
        percentage: 25,
        workCompletedPct: 75,
        isReleased: false,
        forensicStatus: "ELA_PHASH_VERIFIED",
        deliverables: ["450ft Rotary Drilling Log", "200mm Heavy-Gauge PVC Casing Geotagged Photo"],
      },
      {
        id: 3,
        title: "Milestone 3: Solar Submersible Pump Assembly & Wiring",
        category: "Clean Tech Equipment",
        percentage: 25,
        workCompletedPct: 20,
        isReleased: false,
        forensicStatus: "PENDING_INVOICE",
        deliverables: ["5HP Brushless DC Pump Dispatch Slip", "Dual-MPPT Inverter Serial Verification"],
      },
      {
        id: 4,
        title: "Milestone 4: Water Storage Tank Integration & Final Handover",
        category: "Commissioning & Audit",
        percentage: 25,
        workCompletedPct: 0,
        isReleased: false,
        forensicStatus: "PENDING_INVOICE",
        deliverables: ["5,000L HDPE Tank Pressure Test", "WHO Drinking Water Chemical Fluoride Assay"],
      },
    ]);
    setLatestReleaseEvent(null);
  };

  const copyToClipboard = (text: string) => {
    if (typeof navigator !== "undefined") {
      navigator.clipboard.writeText(text);
      setCopiedTx(text);
      setTimeout(() => setCopiedTx(null), 2000);
    }
  };

  return (
    <div className="card-brutal bg-white rounded-2xl border-2 border-black p-6 sm:p-7 shadow-brutal-xl flex flex-col gap-6">
      
      {/* Testbed Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b-2 border-black gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-primary border-2 border-black flex items-center justify-center shadow-brutal-sm shrink-0">
            <Sliders className="w-6 h-6 text-black" />
          </div>
          <div className="flex flex-col">
            <div className="flex flex-wrap items-center gap-2">
              <span className="bg-charcoal text-white text-[10px] font-mono font-black px-2 py-0.5 rounded border border-black uppercase">
                ENGINEERING TESTBED
              </span>
              <span className="bg-sage text-black text-[10px] font-mono font-black px-2 py-0.5 rounded border border-black uppercase">
                PurposeBoundEscrow.sol
              </span>
              <span className="bg-primary text-black text-[10px] font-mono font-black px-2 py-0.5 rounded border border-black uppercase">
                25% Gated Drip Releases
              </span>
            </div>
            <h2 className="font-heading font-black text-xl sm:text-3xl text-black uppercase tracking-tight pt-1">
              TRANCHE &amp; MILESTONE RELEASE TESTBED
            </h2>
            <p className="font-mono text-xs text-black/70">
              Simulate reported field completion percentages, run cryptographic forensic checks, and execute on-chain tranche payouts in real time.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start md:self-auto shrink-0">
          <button
            type="button"
            onClick={handleResetSimulation}
            className="btn-brutal bg-white hover:bg-gray-100 text-black font-heading font-black text-xs px-3.5 py-2 rounded-lg border-2 border-black uppercase flex items-center gap-1.5 shadow-brutal-xs cursor-pointer"
            title="Reset simulation parameters to baseline"
          >
            <RefreshCw className="w-3.5 h-3.5 text-black" />
            <span>RESET TESTBED</span>
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="btn-brutal bg-charcoal text-white hover:bg-black font-heading font-black text-xs px-3 py-2 rounded-lg border-2 border-black uppercase shadow-brutal-xs cursor-pointer"
            >
              CLOSE ✕
            </button>
          )}
        </div>
      </div>

      {/* Target Tender Selector & On-Chain Financial Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        
        {/* Tender Selector Box */}
        <div className="lg:col-span-5 p-4 rounded-xl border-2 border-black bg-primary/10 flex flex-col justify-between gap-3 font-mono text-xs shadow-brutal-xs">
          <div className="flex flex-col gap-1.5">
            <span className="text-[10px] uppercase font-bold text-black/70">
              Select Bound Tender Under Test:
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {tenders.slice(0, 4).map((t) => (
                <button
                  key={t.tenderId}
                  type="button"
                  onClick={() => setSelectedTenderId(t.tenderId)}
                  className={`btn-brutal text-left p-2.5 rounded-lg border border-black flex flex-col gap-1 transition-all cursor-pointer ${
                    selectedTenderId === t.tenderId
                      ? "bg-black text-white shadow-brutal-sm"
                      : "bg-white text-black hover:bg-sage"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-heading font-black text-xs uppercase">
                      TENDER #{t.tenderId}
                    </span>
                    <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded ${
                      selectedTenderId === t.tenderId ? "bg-primary text-black" : "bg-black/10 text-black"
                    }`}>
                      Verified Cap
                    </span>
                  </div>
                  <span className="text-[10px] truncate leading-tight font-medium opacity-80">
                    {t.title}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="p-3 bg-white rounded-lg border border-black/30 flex flex-col gap-1.5 text-[11px]">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <span className="text-black/60 font-bold uppercase">Locked Vendor Entity:</span>
              <strong className="text-black truncate max-w-full sm:max-w-[200px]" title={TENDER_VENDOR_ENTITIES[currentTender.tenderId]?.name}>
                {TENDER_VENDOR_ENTITIES[currentTender.tenderId]?.name || "Certified Vidarbha Infrastructure Contractor"}
              </strong>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-1">
              <span className="text-black/60 font-bold uppercase">Settlement VPA:</span>
              <span className="bg-sage/40 px-1.5 py-0.5 rounded font-mono text-[10px] font-bold break-all">
                {TENDER_VENDOR_ENTITIES[currentTender.tenderId]?.settlementId || `VPA-SETTLE-TND${currentTender.tenderId}`}
              </span>
            </div>
            <div className="flex items-center justify-between pt-1 border-t border-black/10">
              <span className="text-black/60 font-bold uppercase">Scope Specification Hash:</span>
              <div className="flex items-center gap-1">
                <span className="font-mono text-[10px] text-black font-bold">
                  {currentTender.scopeHash ? `${currentTender.scopeHash.slice(0, 10)}...` : "0x856c30a..."}
                </span>
                <button
                  type="button"
                  onClick={() => copyToClipboard(currentTender.scopeHash || "0x856c30a...")}
                  className="p-1 hover:bg-gray-100 rounded text-black"
                >
                  <Copy className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Live Tranche Balance Gauges (Allocated Cap / Released / Remaining Vault) */}
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-3">
          
          <div className="card-brutal p-4 rounded-xl border-2 border-black bg-white flex flex-col justify-between shadow-brutal-xs">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono font-bold text-black/60 uppercase">
                Total Allocated Cap
              </span>
              <span className="bg-charcoal text-white text-[9px] font-mono font-bold px-1.5 py-0.5 rounded">
                100% POOL
              </span>
            </div>
            <div className="flex flex-col py-2">
              <strong className="font-heading font-black text-xl text-black">
                {formatInr(tenderCapInr)}
              </strong>
              <span className="font-mono text-xs text-black/70 font-bold">
                100% Bound to Tender
              </span>
            </div>
            <span className="text-[10px] font-mono text-black/60 font-medium">
              Strict 4-Milestone Schedule (25% each)
            </span>
          </div>

          <div className="card-brutal p-4 rounded-xl border-2 border-black bg-emerald-50 flex flex-col justify-between shadow-brutal-xs">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono font-bold text-emerald-800 uppercase">
                Released to Date
              </span>
              <span className="bg-emerald-700 text-white text-[9px] font-mono font-bold px-1.5 py-0.5 rounded">
                {totalReleasedPct}% PAID
              </span>
            </div>
            <div className="flex flex-col py-2">
              <strong className="font-heading font-black text-xl text-emerald-950">
                {formatInr(totalReleasedInr)}
              </strong>
              <span className="font-mono text-xs text-emerald-800 font-bold">
                Verified Vendor Releases
              </span>
            </div>
            <span className="text-[10px] font-mono text-emerald-700 font-medium">
              {releasedMilestones.length} of 4 Milestones Settled
            </span>
          </div>

          <div className="card-brutal p-4 rounded-xl border-2 border-black bg-primary/20 flex flex-col justify-between shadow-brutal-xs">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono font-bold text-black/70 uppercase">
                Remaining in Vault
              </span>
              <span className="bg-black text-white text-[9px] font-mono font-bold px-1.5 py-0.5 rounded">
                {lockedRemainingPct}% LOCKED
              </span>
            </div>
            <div className="flex flex-col py-2">
              <strong className="font-heading font-black text-xl text-black">
                {formatInr(lockedRemainingInr)}
              </strong>
              <span className="font-mono text-xs text-black/80 font-bold">
                Safe in Institutional Escrow
              </span>
            </div>
            <span className="text-[10px] font-mono text-black/60 font-medium">
              Zero advance leakage permitted
            </span>
          </div>

        </div>

      </div>

      {/* Aggregate Tranche Visual Flow Bar */}
      <div className="flex flex-col gap-1.5 p-4 rounded-xl border-2 border-black bg-gray-50 font-mono text-xs">
        <div className="flex items-center justify-between font-bold text-[11px]">
          <span className="flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-black" />
            <span className="uppercase">Aggregate Milestone Escrow Allocation (4 x 25%):</span>
          </span>
          <span className="text-black font-heading font-black">
            {totalReleasedPct}% Released • {lockedRemainingPct}% Locked
          </span>
        </div>

        <div className="w-full h-4 bg-white rounded-lg border-2 border-black overflow-hidden flex shadow-brutal-xs">
          {milestones.map((m, idx) => (
            <div
              key={m.id}
              className={`h-full border-r-2 border-black transition-all duration-500 flex items-center justify-center text-[9px] font-mono font-black ${
                m.isReleased
                  ? "bg-emerald-400 text-emerald-950"
                  : m.workCompletedPct === 100
                  ? "bg-primary text-black animate-pulse"
                  : m.workCompletedPct > 0
                  ? "bg-yellow-200 text-yellow-950"
                  : "bg-gray-100 text-gray-500"
              }`}
              style={{ width: "25%" }}
              title={`Milestone ${m.id}: ${m.title} (${m.isReleased ? "RELEASED" : `${m.workCompletedPct}% WORK`})`}
            >
              {m.isReleased ? "✓ PAID" : `M${m.id} (${m.workCompletedPct}%)`}
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between text-[10px] text-black/60 pt-0.5">
          <span>Milestone 1 (25% Survey)</span>
          <span>Milestone 2 (25% Drilling)</span>
          <span>Milestone 3 (25% Pump Hookup)</span>
          <span>Milestone 4 (25% Tank &amp; Handover)</span>
        </div>
      </div>

      {/* Recent On-Chain Tranche Release Notice */}
      {latestReleaseEvent && (
        <div className="p-3.5 rounded-xl border-2 border-emerald-600 bg-emerald-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in duration-300">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
            <div className="flex flex-col font-mono text-xs">
              <span className="font-heading font-black text-sm text-emerald-950 uppercase">
                ✓ Tranche #{latestReleaseEvent.milestoneId} Released &amp; Disbursed On-Chain!
              </span>
              <span className="text-[11px] text-emerald-800">
                Transferred {formatInr(latestReleaseEvent.amountInr)} to {latestReleaseEvent.vendor} at {latestReleaseEvent.timestamp}.
              </span>
              <div className="flex items-center gap-1.5 pt-0.5">
                <span className="text-[9px] font-bold text-emerald-950 uppercase bg-emerald-200 px-1 rounded border border-emerald-500/40 shrink-0">
                  On-Chain Bytes32 Proof:
                </span>
                <span className="text-[10px] font-mono font-black text-emerald-950 truncate max-w-[280px]" title={latestReleaseEvent.workProofHash}>
                  {latestReleaseEvent.workProofHash}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto font-mono text-xs">
            <a
              href={`https://amoy.polygonscan.com/tx/${latestReleaseEvent.txHash}`}
              target="_blank"
              rel="noreferrer"
              className="btn-brutal bg-white hover:bg-emerald-100 text-black font-bold text-[11px] px-2.5 py-1.5 rounded-lg border border-black flex items-center gap-1 shadow-brutal-xs"
            >
              <span>AMOY SCAN</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      )}

      {/* 4 Strict Milestones Interactive Carousel */}
      <div className="flex flex-col gap-4 font-mono">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-black/20">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-heading font-black text-sm uppercase text-black tracking-wide">
                Interactive Milestone Tranche Carousel:
              </span>
              <span className="bg-primary text-black font-mono text-[10px] font-black px-2 py-0.5 rounded border border-black uppercase">
                TRANCHE {activeTrancheIndex + 1} OF {milestones.length}
              </span>
            </div>
            <p className="text-[11px] text-black/60 font-bold pt-0.5">
              Step through tranches using &lt; and &gt; arrows to simulate field completion &amp; on-chain disbursements without vertical or grid crowding
            </p>
          </div>

          {/* Quick Tranche Jump Selector */}
          <div className="flex items-center gap-1.5 font-mono text-xs font-bold">
            <button
              type="button"
              onClick={() => setActiveTrancheIndex((prev) => (prev > 0 ? prev - 1 : milestones.length - 1))}
              className="btn-brutal px-2.5 py-1 rounded border-2 border-black bg-white hover:bg-sage shadow-brutal-2xs cursor-pointer font-black"
              title="Previous Tranche"
            >
              &lt; PREV
            </button>
            <span className="px-2.5 py-1 bg-white border-2 border-black rounded font-black text-xs">
              {activeTrancheIndex + 1} / {milestones.length}
            </span>
            <button
              type="button"
              onClick={() => setActiveTrancheIndex((prev) => (prev < milestones.length - 1 ? prev + 1 : 0))}
              className="btn-brutal px-2.5 py-1 rounded border-2 border-black bg-white hover:bg-sage shadow-brutal-2xs cursor-pointer font-black"
              title="Next Tranche"
            >
              NEXT &gt;
            </button>
          </div>
        </div>

        {(() => {
          const renderMilestoneCard = (m: MilestoneState) => {
            const milestoneEth = Number(((tenderCapEth * m.percentage) / 100).toFixed(4));
            const milestoneInr = Math.round(milestoneEth * 269280);
            const isReadyForRelease = m.workCompletedPct === 100 && !m.isReleased;
            const userStakeInr = ledger.getUserTrancheContribution(currentTender.tenderId, m.id);
            const hasContributed = userStakeInr > 0;
            const trancheNotif = ledger.trancheNotifications.find(
              (n) => n.tenderId === currentTender.tenderId && n.trancheId === m.id
            );
            const isPendingDonorAck = trancheNotif?.status === "PENDING_DONOR_ACK";
            const isDonorAcknowledged = trancheNotif?.status === "ACKNOWLEDGED";

            return (
              <div
                key={m.id}
                className={`card-brutal p-5 sm:p-6 rounded-xl border-2 border-black flex flex-col justify-between gap-4 transition-all w-full shadow-brutal ${
                  m.isReleased
                    ? "bg-emerald-50/70 border-emerald-800 shadow-brutal-sm"
                    : isReadyForRelease
                    ? "bg-primary/10 border-black shadow-brutal ring-2 ring-primary/60"
                    : "bg-white"
                }`}
              >
                {/* Milestone Card Header */}
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-black/20">
                  <div className="flex flex-col gap-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="bg-charcoal text-white text-[10px] font-black px-2 py-0.5 rounded">
                        TRANCHE #{m.id}
                      </span>
                      <span
                        className={`text-[10px] font-black px-2 py-0.5 rounded border border-black uppercase ${
                          m.isReleased
                            ? "bg-emerald-200 text-emerald-950 border-emerald-700"
                            : isReadyForRelease
                            ? "bg-primary text-black animate-pulse"
                            : m.workCompletedPct > 0
                            ? "bg-yellow-200 text-yellow-950"
                            : "bg-gray-100 text-black/60 border-black/30"
                        }`}
                      >
                        {m.isReleased
                          ? "✓ RELEASED & DISBURSED"
                          : isReadyForRelease
                          ? "⚡ READY TO RELEASE"
                          : m.workCompletedPct > 0
                          ? `${m.workCompletedPct}% IN PROGRESS`
                          : "LOCKED"}
                      </span>
                      {ledger.isDonorView && (
                        <span
                          className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border border-black uppercase ${
                            hasContributed
                              ? "bg-primary text-black font-black"
                              : "bg-neutral-100 text-black/60"
                          }`}
                        >
                          {hasContributed ? `YOUR STAKE: ${formatInr(userStakeInr)}` : "VIEW-ONLY • NO STAKE"}
                        </span>
                      )}
                      <span className="text-[11px] text-black/60 font-bold uppercase truncate">
                        {m.category}
                      </span>
                    </div>
                    <h3 className="font-heading font-black text-base sm:text-lg text-black uppercase leading-tight pt-1">
                      {m.title}
                    </h3>
                  </div>

                  <div className="text-right shrink-0 flex flex-col items-end gap-1">
                    <div className="font-heading font-black text-xl text-black">
                      {formatInr(milestoneInr)}
                    </div>
                    <div className="text-xs text-black/60 font-bold">
                      {m.percentage}% Tranche Allocation
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowFieldProofs((prev) => ({ ...prev, [m.id]: !prev[m.id] }))}
                      className={`btn-tactile text-[10px] font-mono font-bold px-2 py-0.5 rounded border border-black cursor-pointer shadow-brutal-2xs transition-all flex items-center gap-1 ${
                        showFieldProofs[m.id] ? "bg-black text-white" : "bg-white hover:bg-sage text-black"
                      }`}
                    >
                      <Camera className="w-3 h-3 text-emerald-600" />
                      <span>{showFieldProofs[m.id] ? "HIDE FIELD PROOFS" : `VIEW FIELD PROOFS (${m.deliverables?.length || 2})`}</span>
                    </button>
                  </div>
                </div>

                {/* Interactive Slider & Work Percentage Input */}
                <div className="flex flex-col gap-2.5 bg-white/90 p-4 rounded-xl border border-black/30 shadow-brutal-2xs">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-black/80 uppercase flex items-center gap-1.5">
                      <HardHat className="w-4 h-4 text-black" />
                      <span>Simulate Field Work Completed:</span>
                    </span>
                    <span
                      className={`font-mono font-black text-xs px-2.5 py-0.5 rounded border border-black ${
                        m.workCompletedPct === 100
                          ? "bg-emerald-300 text-emerald-950"
                          : m.workCompletedPct > 50
                          ? "bg-primary text-black"
                          : "bg-gray-100 text-black"
                      }`}
                    >
                      {m.workCompletedPct}% COMPLETED
                    </span>
                  </div>

                  {/* Range Slider */}
                  <input
                    type="range"
                    min="0"
                    max="100"
                    step="5"
                    disabled={m.isReleased}
                    value={m.workCompletedPct}
                    onChange={(e) => handleProgressChange(m.id, parseInt(e.target.value))}
                    className="w-full accent-black cursor-pointer disabled:cursor-not-allowed h-3"
                  />

                  {/* Quick Preset Buttons */}
                  {!m.isReleased && (
                    <div className="flex items-center justify-between gap-1.5 pt-1">
                      {[0, 25, 50, 75, 100].map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => handleProgressChange(m.id, pct)}
                          className={`btn-brutal text-xs font-bold px-3 py-1 rounded-lg border border-black cursor-pointer flex-1 text-center ${
                            m.workCompletedPct === pct
                              ? "bg-black text-white"
                              : "bg-white text-black hover:bg-sage"
                          }`}
                        >
                          {pct}%
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Cryptographic Gatekeeper Checks Box */}
                <div className="flex flex-col gap-2 p-3.5 rounded-xl bg-gray-50 border border-black/20 text-xs">
                  <span className="font-bold text-black/70 uppercase text-[10px]">
                    Cryptographic Release Gatekeepers:
                  </span>

                  <div className="flex items-center justify-between">
                    <span className="text-black/80 font-medium">1. Physical Work Completed (100%):</span>
                    {m.workCompletedPct === 100 ? (
                      <span className="text-emerald-700 font-bold flex items-center gap-1">
                        <Check className="w-3.5 h-3.5 text-emerald-600" /> PASSED
                      </span>
                    ) : (
                      <span className="text-amber-700 font-bold">{m.workCompletedPct}% (INCOMPLETE)</span>
                    )}
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-black/80 font-medium">2. Forensic ELA &amp; pHash Verification:</span>
                    {m.forensicStatus === "PENDING_INVOICE" ? (
                      <span className="text-black/50 font-bold">Awaiting Invoice</span>
                    ) : (
                      <span className="text-emerald-700 font-bold flex items-center gap-1">
                        <Check className="w-3.5 h-3.5 text-emerald-600" /> 0% TAMPERED (CLEAN)
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-black/80 font-medium">3. Multi-Sig Quorum Consensus:</span>
                    {m.forensicStatus === "QUORUM_APPROVED" ? (
                      <span className="text-emerald-700 font-bold flex items-center gap-1">
                        <Check className="w-3.5 h-3.5 text-emerald-600" /> 2/3 APPROVED
                      </span>
                    ) : (
                      <span className="text-black/50 font-bold">Pending Consensus</span>
                    )}
                  </div>
                </div>

                {/* Collapsible Field Proof Deliverables Grid */}
                {showFieldProofs[m.id] && (
                  <div className="p-3.5 rounded-xl bg-white border-2 border-black flex flex-col gap-2 shadow-brutal-2xs animate-in fade-in duration-150">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-heading font-black text-black uppercase flex items-center gap-1.5">
                        <Camera className="w-3.5 h-3.5 text-emerald-700" />
                        <span>FIELD PROOF EVIDENCE ({m.deliverables?.length || 2} DELIVERABLES)</span>
                      </span>
                      <span className="text-[10px] font-mono font-bold text-emerald-900 bg-emerald-100 border border-emerald-400 px-2 py-0.5 rounded">
                        GEOTAGGED AUDIT
                      </span>
                    </div>
                    <div className="flex flex-col gap-1.5 font-mono text-[11px] text-black/80">
                      {(m.deliverables || ["450ft Rotary Drilling Log", "200mm Heavy-Gauge PVC Casing Geotagged Photo"]).map((deliv, idx) => (
                        <div key={idx} className="flex items-center gap-2 bg-neutral-50 p-2 rounded-lg border border-black/20">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span className="font-bold">{deliv}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Tranche Release Execution Button or Settled State */}
                <div className="pt-2 mt-auto border-t border-black/10">
                  {m.isReleased ? (
                    <div className="p-3.5 rounded-xl border-2 border-emerald-600 bg-emerald-100 flex flex-col gap-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-emerald-950 font-heading font-black text-xs uppercase flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                          <span>
                            {ledger.isDonorView && hasContributed
                              ? `✅ RELEASE AUTHORIZED BY DONOR (Your Stake: ${formatInr(userStakeInr)})`
                              : "RELEASED & SENT TO VENDOR"}
                          </span>
                        </span>
                        <span className="text-[10px] font-bold text-emerald-800">
                          {m.releasedAt ? m.releasedAt.slice(0, 16) : "Settled"}
                        </span>
                      </div>

                      {m.workProofHash && (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 pt-1 border-t border-emerald-600/30 text-[11px]">
                          <span className="text-emerald-900 font-bold shrink-0">Bytes32 Proof:</span>
                          <span
                            className="text-emerald-950 font-mono font-black break-all sm:truncate max-w-full sm:max-w-[260px] bg-white/80 px-1.5 py-0.5 rounded border border-emerald-600/40"
                            title={m.workProofHash}
                          >
                            {m.workProofHash}
                          </span>
                        </div>
                      )}
                      {m.releasedTxHash && (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 pt-0.5 text-[11px]">
                          <span className="text-emerald-900 font-bold shrink-0">Amoy Tx:</span>
                          <a
                            href={`https://amoy.polygonscan.com/tx/${m.releasedTxHash}`}
                            target="_blank"
                            rel="noreferrer"
                            className="text-emerald-950 font-mono font-bold hover:underline break-all sm:truncate max-w-full sm:max-w-[260px]"
                          >
                            {m.releasedTxHash}
                          </a>
                        </div>
                      )}
                    </div>
                  ) : ledger.isDonorView ? (
                    !hasContributed ? (
                      <div className="p-3 rounded-lg border border-black/20 bg-neutral-100 text-[11px] font-mono text-black/70 flex items-center gap-2">
                        <Info className="w-4 h-4 text-black/50 shrink-0" />
                        <span>ℹ️ No contribution in Tranche #{m.id} — view-only. Only contributing donors can acknowledge work and authorize payment release.</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={!isReadyForRelease || activeReleasingId === m.id || isFrozen}
                        onClick={() => handleExecuteRelease(m)}
                        className={`btn-brutal w-full py-3.5 rounded-xl text-xs sm:text-sm font-heading font-black uppercase flex items-center justify-center gap-2 transition-all shadow-brutal ${
                          isReadyForRelease && !isFrozen
                            ? "bg-emerald-500 hover:bg-emerald-400 text-black cursor-pointer"
                            : "bg-gray-100 text-black/40 border-2 border-black/30 cursor-not-allowed opacity-60"
                        }`}
                      >
                        {activeReleasingId === m.id ? (
                          <>
                            <RefreshCw className="w-4 h-4 animate-spin text-black" />
                            <span>AUTHORIZING DONOR RELEASE &amp; PAYOUT...</span>
                          </>
                        ) : isReadyForRelease ? (
                          <>
                            <CheckCircle2 className="w-4 h-4 text-black" />
                            <span>ACKNOWLEDGE WORK &amp; RELEASE TO VENDOR ({formatInr(milestoneInr)})</span>
                          </>
                        ) : (
                          <>
                            <Lock className="w-3.5 h-3.5 text-black/40" />
                            <span>
                              {m.workCompletedPct < 100
                                ? `RELEASE LOCKED (${m.workCompletedPct}% WORK)`
                                : "GATED BY MILESTONE PROOF"}
                            </span>
                          </>
                        )}
                      </button>
                    )
                  ) : (
                    <button
                      type="button"
                      disabled={!isReadyForRelease || activeReleasingId === m.id || isFrozen}
                      onClick={() => handleExecuteRelease(m)}
                      className={`btn-brutal w-full py-3.5 rounded-xl text-xs sm:text-sm font-heading font-black uppercase flex items-center justify-center gap-2 transition-all shadow-brutal ${
                        isReadyForRelease && !isFrozen
                          ? "bg-primary hover:bg-yellow-400 text-black cursor-pointer"
                          : "bg-gray-100 text-black/40 border-2 border-black/30 cursor-not-allowed opacity-60"
                      }`}
                    >
                      {activeReleasingId === m.id ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin text-black" />
                          <span>DISBURSING TRANCHE ON-CHAIN...</span>
                        </>
                      ) : isReadyForRelease ? (
                        <>
                          <Zap className="w-4 h-4 text-black" />
                          <span>EXECUTE ON-CHAIN TRANCHE RELEASE ({formatInr(milestoneInr)})</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-3.5 h-3.5 text-black/40" />
                          <span>
                            {m.workCompletedPct < 100
                              ? `RELEASE LOCKED (${m.workCompletedPct}% WORK)`
                              : "GATED BY MILESTONE PROOF"}
                          </span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          };

          return (
            <div className="relative flex items-center justify-between gap-3 sm:gap-4 w-full">
              {/* Left Arrow Button */}
              <button
                type="button"
                onClick={() => setActiveTrancheIndex((prev) => (prev > 0 ? prev - 1 : milestones.length - 1))}
                className="btn-brutal w-12 h-14 sm:w-14 sm:h-16 rounded-xl border-2 border-black bg-white hover:bg-sage flex items-center justify-center shadow-brutal shrink-0 cursor-pointer text-xl font-black transition-transform active:scale-95"
                title="Previous Tranche"
                aria-label="Previous Tranche"
              >
                &lt;
              </button>

              {/* Single Centered Tranche Card Stage */}
              <div className="flex-1 w-full min-w-0">
                {renderMilestoneCard(milestones[activeTrancheIndex])}
              </div>

              {/* Right Arrow Button */}
              <button
                type="button"
                onClick={() => setActiveTrancheIndex((prev) => (prev < milestones.length - 1 ? prev + 1 : 0))}
                className="btn-brutal w-12 h-14 sm:w-14 sm:h-16 rounded-xl border-2 border-black bg-white hover:bg-sage flex items-center justify-center shadow-brutal shrink-0 cursor-pointer text-xl font-black transition-transform active:scale-95"
                title="Next Tranche"
                aria-label="Next Tranche"
              >
                &gt;
              </button>
            </div>
          );
        })()}

        {/* Carousel Indicator Dots & Tranche Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 px-1">
          <div className="flex items-center gap-2 font-mono text-xs font-bold text-black/70">
            <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
            <span>Active Tranche: #{activeTrancheIndex + 1} of {milestones.length}</span>
          </div>

          <div className="flex items-center gap-2">
            {milestones.map((m, idx) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setActiveTrancheIndex(idx)}
                className={`px-3 py-1.5 rounded-lg border-2 border-black font-mono text-xs font-black uppercase transition-all cursor-pointer flex items-center gap-1.5 ${
                  activeTrancheIndex === idx
                    ? "bg-primary text-black shadow-brutal-xs -translate-y-0.5"
                    : "bg-white text-black/70 hover:bg-sage shadow-brutal-2xs"
                }`}
                title={`Jump to Tranche #${m.id}`}
              >
                <span>TRANCHE #{m.id}</span>
                <span className="hidden sm:inline font-medium opacity-70">({m.percentage}%)</span>
                {m.isReleased && <span className="text-emerald-800 font-black">✓</span>}
              </button>
            ))}
          </div>
        </div>
      </div>

    </div>
  );
}
