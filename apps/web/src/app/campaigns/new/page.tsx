"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLedger } from "@/context/ledger-context";
import { formatInr } from "@/lib/currency";
import {
  ArrowLeft,
  PlusCircle,
  CheckCircle2,
  ShieldCheck,
  Building2,
  Coins,
  AlertTriangle,
} from "lucide-react";

export default function NewCampaignPage() {
  const router = useRouter();
  const ledger = useLedger();

  const [campaignTitle, setCampaignTitle] = useState(
    "Rural Water Infrastructure Fund (Cluster 4)"
  );
  const [earmarkCategory, setEarmarkCategory] = useState("Water Infrastructure");
  const [targetBudgetEth, setTargetBudgetEth] = useState<number>(50.0);
  const [ngoTaxId, setNgoTaxId] = useState("NGO-REG-MH-2024-8841");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedSuccess, setSavedSuccess] = useState<boolean>(false);

  useEffect(() => {
    if (!ledger.isAuthenticated) {
      router.replace("/auth");
    }
  }, [ledger.isAuthenticated, router]);

  const targetBudgetInr = Math.round(
    (Number.isFinite(targetBudgetEth) ? Math.max(0, targetBudgetEth) : 0) * 269280
  );

  const handleSaveCampaign = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!campaignTitle.trim()) {
      setErrorMsg("Please enter a clear Campaign Title.");
      return;
    }
    if (!Number.isFinite(targetBudgetEth) || targetBudgetEth <= 0) {
      setErrorMsg("Target Budget must be greater than 0 ETH.");
      return;
    }
    if (!ngoTaxId.trim()) {
      setErrorMsg("Please provide a valid NGO FCRA Reg / Tax ID.");
      return;
    }

    ledger.createCollectionCampaign({
      title: campaignTitle,
      earmarkCategory,
      targetBudgetEth,
      ngoTaxId,
    });

    setSavedSuccess(true);
    setTimeout(() => {
      router.push("/projects");
    }, 650);
  };

  return (
    <div className="w-full bg-dot-pattern min-h-screen text-black pb-20">
      <div className="w-full max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-10 flex flex-col gap-6">
        {/* Top Back Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/projects"
            className="btn-brutal px-4 py-2 rounded-lg border-2 border-black bg-white hover:bg-sage text-black font-heading font-black text-xs uppercase inline-flex items-center gap-1.5 shadow-brutal-xs"
          >
            <ArrowLeft className="w-4 h-4 text-black" />
            <span>← Back to Projects</span>
          </Link>

          <div className="inline-flex items-center gap-2 bg-charcoal text-white border-2 border-black px-3 py-1.5 rounded-lg shadow-brutal-sm font-mono text-[10px] sm:text-xs font-bold uppercase">
            <Building2 className="w-4 h-4 text-primary shrink-0" />
            <span>
              {ledger.isNgoView
                ? "NGO OPERATIONS // CAMPAIGN ANCHORING"
                : "COLLECTION CAMPAIGN CONFIGURATION"}
            </span>
          </div>
        </div>

        {/* Focused Configure New Collection Campaign Card */}
        <div className="card-brutal p-6 sm:p-8 rounded-2xl flex flex-col gap-6 border-2 border-black shadow-brutal-lg bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b-2 border-black">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary border-2 border-black flex items-center justify-center shadow-brutal-sm shrink-0">
                <PlusCircle className="w-5 h-5 text-black" />
              </div>
              <div>
                <h1 className="font-heading font-black text-xl sm:text-2xl text-black uppercase tracking-tight">
                  CONFIGURE NEW COLLECTION CAMPAIGN
                </h1>
                <p className="font-mono text-xs text-black/70 pt-0.5">
                  Set target budget, purpose earmark, and compliance ID to anchor a new campaign into escrow.
                </p>
              </div>
            </div>
            <span className="bg-emerald-100 text-emerald-950 font-mono text-[10px] font-black px-2.5 py-1 rounded border border-emerald-700 uppercase">
              Smart Escrow Linked
            </span>
          </div>

          <form
            onSubmit={handleSaveCampaign}
            className="grid grid-cols-1 md:grid-cols-2 gap-5 font-mono text-xs"
          >
            <div className="flex flex-col gap-1.5">
              <label className="text-[10px] uppercase font-black text-black/70">
                Campaign Title:
              </label>
              <input
                type="text"
                required
                value={campaignTitle}
                onChange={(e) => setCampaignTitle(e.target.value)}
                placeholder="Enter campaign title..."
                className="px-3.5 py-2.5 rounded-lg border-2 border-black font-bold text-xs bg-white shadow-brutal-sm focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-[10px] uppercase font-black text-black/70">
                Purpose Earmark:
              </label>
              <select
                value={earmarkCategory}
                onChange={(e) => setEarmarkCategory(e.target.value)}
                className="px-3.5 py-2.5 rounded-lg border-2 border-black font-bold text-xs bg-white shadow-brutal-sm focus:outline-none cursor-pointer"
              >
                <option value="Water Infrastructure">Water Infrastructure</option>
                <option value="Healthcare & Triage">Healthcare &amp; Triage</option>
                <option value="Rural Education">Rural Education</option>
                <option value="Disaster Relief">Disaster Relief</option>
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[10px] uppercase font-black text-black/70">
                  Target Budget (ETH):
                </label>
                <span className="text-[10px] font-black text-amber-900 bg-amber-100 px-2 py-0.5 rounded border border-amber-700">
                  ≈ {formatInr(targetBudgetInr)}
                </span>
              </div>
              <input
                type="number"
                required
                min="0.1"
                step="0.5"
                value={targetBudgetEth}
                onChange={(e) => setTargetBudgetEth(parseFloat(e.target.value))}
                className="px-3.5 py-2.5 rounded-lg border-2 border-black font-bold text-xs bg-white shadow-brutal-sm focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-[10px] uppercase font-black text-black/70">
                NGO FCRA Reg / Tax ID:
              </label>
              <input
                type="text"
                required
                value={ngoTaxId}
                onChange={(e) => setNgoTaxId(e.target.value)}
                placeholder="e.g. NGO-REG-MH-2024-8841"
                className="px-3.5 py-2.5 rounded-lg border-2 border-black font-bold text-xs bg-white shadow-brutal-sm focus:outline-none"
              />
            </div>

            {errorMsg && (
              <div className="col-span-full p-3 rounded-lg bg-red-100 border-2 border-red-700 text-red-950 font-bold text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="col-span-full p-3.5 rounded-xl border-2 border-black bg-amber-50 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-amber-950">
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                <span className="text-[11px] font-bold">
                  Parameters enforce on-chain cryptographic earmark verification (
                  <code className="font-mono font-black">keccak256(category)</code>).
                </span>
              </div>
              <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase bg-white px-2.5 py-1 rounded border border-black">
                <Coins className="w-3.5 h-3.5 text-amber-700" />
                <span>{formatInr(targetBudgetInr)} Escrow Cap</span>
              </span>
            </div>

            <div className="col-span-full flex flex-wrap items-center justify-between gap-3 pt-2 border-t-2 border-black">
              {savedSuccess ? (
                <div className="flex items-center gap-1.5 text-emerald-800 font-extrabold text-xs">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>
                    ✓ Campaign Parameters Anchored! Redirecting to Projects...
                  </span>
                </div>
              ) : (
                <Link
                  href="/projects"
                  className="btn-brutal bg-white hover:bg-neutral-100 text-black font-heading font-black text-xs px-4 py-2.5 rounded-lg border-2 border-black uppercase"
                >
                  Cancel
                </Link>
              )}

              <button
                type="submit"
                disabled={savedSuccess}
                className="btn-brutal bg-primary hover:bg-yellow-400 text-black font-heading font-black text-xs px-6 py-3 rounded-xl border-2 border-black uppercase tracking-tight shadow-brutal-sm cursor-pointer disabled:opacity-60"
              >
                {savedSuccess ? "ANCHORING CAMPAIGN..." : "SAVE & ANCHOR CAMPAIGN"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
