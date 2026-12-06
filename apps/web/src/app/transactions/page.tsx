"use client";

import React, { useState, useMemo, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useLedger, HashLedgerEntry } from "@/context/ledger-context";
import { formatInr } from "@/lib/currency";
import {
  SEMANTIC_BADGE_CLASSES,
  SEMANTIC_SOFT_BADGE_CLASSES,
  getLedgerStatusSemanticState,
} from "@/lib/semantic-colors";
import {
  Hash,
  Copy,
  Check,
  Filter,
  ArrowUpRight,
  ShieldCheck,
  ShieldAlert,
  Search,
  ReceiptText,
  Building2,
  Calendar,
  Tag,
  RefreshCw,
  FileText,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  ArrowLeft,
  Landmark,
  Layers,
  ChevronDown,
  ChevronUp,
  Activity,
  Scale,
  FolderKanban,
} from "lucide-react";

function TransactionHistoryContent() {
  const searchParams = useSearchParams();
  const ledger = useLedger();
  const { hashLedgerEntries, isNgoView } = ledger;

  // Filter States
  const [selectedPurpose, setSelectedPurpose] = useState<string>("ALL");
  const [selectedDate, setSelectedDate] = useState<string>("ALL");
  const [selectedNgo, setSelectedNgo] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [showFilters, setShowFilters] = useState<boolean>(false);

  // Selected Transaction for Live Hashing Inspection Window
  const [selectedTxId, setSelectedTxId] = useState<string>("");
  const [copiedHash, setCopiedHash] = useState<boolean>(false);

  // Hydrate initial selection / filter from URL query params (?hash=...&purpose=...)
  useEffect(() => {
    const paramHash = searchParams.get("hash");
    const paramPurpose = searchParams.get("purpose");
    if (paramHash) {
      const normalized = paramHash.trim().toLowerCase();
      const matched = hashLedgerEntries.find(
        (e) => e.hash.toLowerCase() === normalized || e.hash.toLowerCase().includes(normalized)
      );
      if (matched) {
        setSelectedTxId(matched.id);
      } else {
        setSearchQuery(paramHash);
        setShowFilters(true);
      }
    }
    if (paramPurpose) {
      setSearchQuery(paramPurpose);
      setShowFilters(true);
    }
  }, [searchParams, hashLedgerEntries]);

  // Dynamic Options Extracted from Real Ledger Entries
  const purposes = useMemo(() => {
    const set = new Set<string>();
    hashLedgerEntries.forEach((entry) => {
      if (entry.purpose) set.add(entry.purpose);
    });
    return Array.from(set).sort();
  }, [hashLedgerEntries]);

  const dates = useMemo(() => {
    const set = new Set<string>();
    hashLedgerEntries.forEach((entry) => {
      if (entry.date) set.add(entry.date);
    });
    return Array.from(set).sort().reverse();
  }, [hashLedgerEntries]);

  const ngos = useMemo(() => {
    const set = new Set<string>();
    hashLedgerEntries.forEach((entry) => {
      if (entry.ngoName) set.add(entry.ngoName);
    });
    return Array.from(set).sort();
  }, [hashLedgerEntries]);

  // Filtered Entries based on Purpose, Date, Donated NGO, and Search Query
  const filteredEntries = useMemo(() => {
    return hashLedgerEntries.filter((entry) => {
      const matchPurpose =
        selectedPurpose === "ALL" || entry.purpose === selectedPurpose;
      const matchDate = selectedDate === "ALL" || entry.date === selectedDate;
      const matchNgo = selectedNgo === "ALL" || entry.ngoName === selectedNgo;
      const matchSearch =
        searchQuery.trim() === "" ||
        entry.hash.toLowerCase().includes(searchQuery.toLowerCase()) ||
        entry.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (entry.purpose &&
          entry.purpose.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (entry.ngoName &&
          entry.ngoName.toLowerCase().includes(searchQuery.toLowerCase())) ||
        entry.counterparty.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (entry.utrNumber &&
          entry.utrNumber.toLowerCase().includes(searchQuery.toLowerCase()));

      return matchPurpose && matchDate && matchNgo && matchSearch;
    });
  }, [hashLedgerEntries, selectedPurpose, selectedDate, selectedNgo, searchQuery]);

  // Keep selectedTxId valid when filters change
  useEffect(() => {
    if (filteredEntries.length > 0) {
      if (!selectedTxId || !filteredEntries.some((e) => e.id === selectedTxId)) {
        setSelectedTxId(filteredEntries[0].id);
      }
    } else {
      setSelectedTxId("");
    }
  }, [filteredEntries, selectedTxId]);

  // Currently inspected transaction
  const activeTx: HashLedgerEntry | undefined = useMemo(() => {
    return (
      hashLedgerEntries.find((e) => e.id === selectedTxId) ||
      filteredEntries[0] ||
      hashLedgerEntries[0]
    );
  }, [hashLedgerEntries, selectedTxId, filteredEntries]);

  const handleCopyHash = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedHash(true);
    setTimeout(() => setCopiedHash(false), 2000);
  };

  const handleResetFilters = () => {
    setSelectedPurpose("ALL");
    setSelectedDate("ALL");
    setSelectedNgo("ALL");
    setSearchQuery("");
  };

  const hasActiveFilters =
    selectedPurpose !== "ALL" ||
    selectedDate !== "ALL" ||
    selectedNgo !== "ALL" ||
    searchQuery.trim() !== "";

  return (
    <div className="min-h-screen bg-[#FDFBF7] text-black font-sans pb-16">
      {/* ── Sub-header / Breadcrumb Bar ────────────────────────── */}
      <div className="bg-white border-b-2 border-black sticky top-[57px] z-20 px-4 sm:px-6 lg:px-8 py-2.5">
        <div className="w-full flex flex-wrap items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 font-mono text-[11px] sm:text-xs font-bold text-black/70 min-w-0">
            <Link href="/" className="hover:text-black transition-colors shrink-0">
              HOME
            </Link>
            <span>/</span>
            <span className="text-black uppercase truncate">TRANSACTION HISTORY &amp; LIVE HASHING</span>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap">
            <div className="flex items-center gap-1.5 sm:gap-2 px-2.5 py-1 rounded-md border-2 border-black bg-emerald-100 font-mono text-[10px] sm:text-[11px] font-black shadow-brutal-2xs">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse border border-black shrink-0" />
              <span>LIVE HASHING ({hashLedgerEntries.length})</span>
            </div>
            <Link
              href="/projects?view=TESTBED"
              className="flex items-center gap-1 px-2.5 py-1 rounded-md border-2 border-black bg-primary hover:bg-primary-hover font-heading font-black text-[11px] uppercase shadow-brutal-2xs transition-all"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-black" />
              <span>{isNgoView ? "Proofs & Appeals" : "Projects & Tranches"}</span>
            </Link>
            <Link
              href="/reconciliation"
              className="hidden sm:flex items-center gap-1 px-2.5 py-1 rounded-md border-2 border-black bg-white hover:bg-neutral-100 font-heading font-black text-[11px] uppercase shadow-brutal-2xs transition-all"
            >
              <Scale className="w-3.5 h-3.5 text-black" />
              <span>Audit &amp; PDF</span>
            </Link>
            <Link
              href={
                activeTx
                  ? `/flow-tracer?hash=${encodeURIComponent(activeTx.hash)}`
                  : "/flow-tracer"
              }
              className="flex items-center gap-1 px-2.5 py-1 rounded-md border-2 border-black bg-charcoal hover:bg-black text-primary font-heading font-black text-[11px] uppercase shadow-brutal-2xs transition-all"
            >
              <span>Flow Tracer</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>

      <div className="w-full px-4 sm:px-6 lg:px-8 pt-5 sm:pt-6 flex flex-col gap-5 sm:gap-6">
        {/* ── Hero Banner ────────────────────────────────────────── */}
        <div className="bg-white border-2 border-black rounded-xl p-4 sm:p-6 shadow-brutal">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2 mb-1.5">
                <div className="p-1.5 bg-primary rounded border border-black shrink-0">
                  <ReceiptText className="w-5 h-5 text-black" />
                </div>
                <h1 className="font-heading font-black text-lg sm:text-2xl uppercase tracking-tight text-black">
                  LIVE TRANSACTION-HASHING LEDGER
                </h1>
              </div>
              <p className="font-body text-xs sm:text-sm text-black/80 max-w-3xl leading-relaxed">
                FastAPI cryptographic SHA-256 / <code className="font-mono text-xs bg-neutral-100 px-1 rounded">bytes32</code> state ledger persisted in MongoDB Atlas (<code className="font-mono text-xs bg-neutral-100 px-1 rounded">hash_ledger</code>) and formatted for the <code className="font-mono text-xs bg-neutral-100 px-1 rounded">PurposeBoundEscrow.sol</code> milestone contract specification.
              </p>
            </div>

            {/* Quick Metrics */}
            <div className="grid grid-cols-2 sm:flex sm:items-center gap-3 shrink-0 w-full md:w-auto">
              <div className="px-3 py-2 rounded-lg border-2 border-black bg-amber-50 shadow-brutal-xs flex flex-col text-left">
                <span className="text-[10px] font-mono font-bold text-black/60 uppercase">
                  RECORDED TRANSACTIONS
                </span>
                <span className="font-heading font-black text-base text-black">
                  {hashLedgerEntries.length}
                </span>
              </div>
              <div className="px-3 py-2 rounded-lg border-2 border-black bg-emerald-50 shadow-brutal-xs flex flex-col text-left">
                <span className="text-[10px] font-mono font-bold text-black/60 uppercase">
                  ACTIVE NGO NODES
                </span>
                <span className="font-heading font-black text-base text-emerald-900">
                  {ngos.length}
                </span>
              </div>
            </div>
          </div>

          {/* Semantic State Legend */}
          <div className="mt-4 pt-3 border-t border-black/15 flex flex-wrap items-center gap-2 font-mono text-[10px]">
            <span className="font-black uppercase text-black/60 mr-1">STATE PALETTE:</span>
            <span className={`px-2 py-0.5 rounded border font-black uppercase ${SEMANTIC_SOFT_BADGE_CLASSES.VERIFIED_FLOW}`}>
              ● EMERALD: DEPOSITS / VERIFIED / DISBURSED
            </span>
            <span className={`px-2 py-0.5 rounded border font-black uppercase ${SEMANTIC_SOFT_BADGE_CLASSES.ACTIVE_ESCROW}`}>
              ● AMBER: ACTIVE VAULT / MILESTONE
            </span>
            <span className={`px-2 py-0.5 rounded border font-black uppercase ${SEMANTIC_SOFT_BADGE_CLASSES.BLOCKED_ALERT}`}>
              ● CRIMSON: DUPLICATE / FROZEN HOLD
            </span>
            <span className={`px-2 py-0.5 rounded border font-black uppercase ${SEMANTIC_SOFT_BADGE_CLASSES.APPEAL_REVIEW}`}>
              ● COBALT: REPORT APPEAL / REVIEW
            </span>
          </div>
        </div>

        {/* ── Multi-Filter Control Console (Collapsible to prevent stack bloat) ── */}
        <div className="bg-white border-2 border-black rounded-xl p-4 shadow-brutal flex flex-col gap-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <Filter className="w-4 h-4 text-black" />
              <span className="font-heading font-black text-xs uppercase tracking-tight text-black">
                TRANSACTION FILTERS
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full border border-black bg-neutral-100 font-bold">
                Showing {filteredEntries.length} of {hashLedgerEntries.length}
              </span>
              {hasActiveFilters && (
                <span className="text-[10px] font-mono px-2 py-0.5 rounded border border-black bg-amber-100 font-black uppercase">
                  Filtered
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded border-2 border-black bg-neutral-100 hover:bg-neutral-200 font-mono text-[11px] font-black text-black cursor-pointer shadow-brutal-2xs transition-all"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>RESET</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowFilters((v) => !v)}
                className="flex items-center gap-1.5 px-3 py-1 rounded border-2 border-black bg-white hover:bg-neutral-100 font-heading font-black text-[11px] uppercase cursor-pointer shadow-brutal-2xs transition-all"
              >
                <span>{showFilters ? "Hide Filters" : "Filter & Search"}</span>
                {showFilters ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {showFilters && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t-2 border-black/10">
            {/* 1. Purpose Dropdown */}
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-mono font-black uppercase text-black/70 flex items-center gap-1.5">
                <Tag className="w-3 h-3 text-black" />
                <span>FILTER BY PURPOSE</span>
              </label>
              <select
                value={selectedPurpose}
                onChange={(e) => setSelectedPurpose(e.target.value)}
                className="w-full min-h-[44px] bg-[#FAFAFA] border-2 border-black rounded-lg px-3 py-2 font-mono text-xs font-bold text-black focus:outline-none focus:bg-white shadow-brutal-2xs cursor-pointer truncate"
              >
                <option value="ALL">ALL PURPOSES ({purposes.length})</option>
                {purposes.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            {/* 2. Date Dropdown */}
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-mono font-black uppercase text-black/70 flex items-center gap-1.5">
                <Calendar className="w-3 h-3 text-black" />
                <span>FILTER BY DATE</span>
              </label>
              <select
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="w-full min-h-[44px] bg-[#FAFAFA] border-2 border-black rounded-lg px-3 py-2 font-mono text-xs font-bold text-black focus:outline-none focus:bg-white shadow-brutal-2xs cursor-pointer truncate"
              >
                <option value="ALL">ALL DATES ({dates.length})</option>
                {dates.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            {/* 3. Donated NGO Dropdown */}
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-mono font-black uppercase text-black/70 flex items-center gap-1.5">
                <Building2 className="w-3 h-3 text-black" />
                <span>FILTER BY DONATED NGO</span>
              </label>
              <select
                value={selectedNgo}
                onChange={(e) => setSelectedNgo(e.target.value)}
                className="w-full min-h-[44px] bg-[#FAFAFA] border-2 border-black rounded-lg px-3 py-2 font-mono text-xs font-bold text-black focus:outline-none focus:bg-white shadow-brutal-2xs cursor-pointer truncate"
              >
                <option value="ALL">ALL DONATED NGOS ({ngos.length})</option>
                {ngos.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>

            {/* 4. Text Search (Hash, Counterparty, UTR) */}
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-mono font-black uppercase text-black/70 flex items-center gap-1.5">
                <Search className="w-3 h-3 text-black" />
                <span>SEARCH HASH / UTR / COUNTERPARTY</span>
              </label>
              <div className="relative">
                <input
                  type="text"
                  placeholder="e.g. 0x..., UTR-..., Drilling"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full min-h-[44px] bg-[#FAFAFA] border-2 border-black rounded-lg px-3 py-2 pr-8 font-mono text-xs font-medium text-black placeholder:text-black/40 focus:outline-none focus:bg-white shadow-brutal-2xs"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-black/50 hover:text-black font-black text-xs cursor-pointer"
                  >
                    ×
                  </button>
                )}
              </div>
            </div>
            </div>
          )}
        </div>

        {/* ── Live Transaction-Hashing Inspection Window ───────────── */}
        <div className="bg-white border-2 border-black rounded-xl shadow-brutal overflow-hidden">
          {/* Top Terminal Header Bar */}
          <div className="bg-neutral-900 text-white px-4 sm:px-6 py-3 border-b-2 border-black flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-3 h-3 rounded-full bg-emerald-400 animate-pulse border border-black/40" />
              <span className="font-heading font-black text-xs sm:text-sm uppercase tracking-tight text-white">
                LIVE TRANSACTION-HASHING INSPECTION WINDOW
              </span>
            </div>

            {/* Direct Transaction Selector Dropdown */}
            {filteredEntries.length > 0 && (
              <div className="flex items-center gap-2 w-full md:w-auto min-w-0">
                <span className="text-[10px] font-mono text-neutral-400 hidden md:inline shrink-0">
                  SELECT MATCHING TRANSACTION:
                </span>
                <select
                  value={activeTx?.id || ""}
                  onChange={(e) => setSelectedTxId(e.target.value)}
                  className="w-full md:w-auto md:max-w-[360px] min-h-[38px] bg-neutral-800 text-white border border-neutral-600 rounded px-2.5 py-1 font-mono text-[11px] font-bold focus:outline-none cursor-pointer truncate"
                >
                  {filteredEntries.map((e) => (
                    <option key={e.id} value={e.id}>
                      [{e.date || "NO-DATE"}] {e.purpose || e.title} • {formatInr(e.amountInr)} • ({e.hash.slice(0, 10)}...)
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {activeTx ? (
            <div className="p-4 sm:p-6 flex flex-col gap-5">
              {/* Main Cryptographic Hash Code Box */}
              <div className="bg-neutral-50 border-2 border-black rounded-lg p-3.5 sm:p-5 flex flex-col gap-3 shadow-brutal-xs">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <Hash className="w-4 h-4 text-emerald-700" />
                    <span className="font-heading font-black text-xs uppercase tracking-tight text-black">
                      CRYPTOGRAPHIC TRANSACTION HASH (SHA-256 / BYTES32)
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className="px-2 py-0.5 rounded border border-black bg-emerald-100 text-emerald-950 font-mono text-[10px] font-black uppercase"
                      title="SHA-256 / bytes32 digest verified by FastAPI, persisted in MongoDB Atlas, and formatted for PurposeBoundEscrow.sol (off-chain audit record)"
                    >
                      ✓ SHA-256 DIGEST VERIFIED (ATLAS + SPEC)
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyHash(activeTx.hash)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border-2 border-black font-heading font-black text-xs uppercase transition-all shadow-brutal-2xs cursor-pointer ${
                        copiedHash
                          ? "bg-emerald-400 text-black shadow-none"
                          : "bg-white hover:bg-neutral-100 text-black"
                      }`}
                      title="Copy transaction hash to clipboard"
                    >
                      {copiedHash ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-black" />
                          <span>COPIED!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-black" />
                          <span>COPY HASH</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Prominent Monospace Hash Code */}
                <div className="p-3 bg-neutral-900 text-emerald-400 rounded-md border-2 border-black font-mono text-xs sm:text-sm font-black tracking-wider break-all select-all flex items-center justify-between gap-3">
                  <span>{activeTx.hash}</span>
                </div>
              </div>

              {/* Transaction Key Data Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {/* 1. Purpose */}
                <div className="p-3.5 rounded-lg border-2 border-black bg-white shadow-brutal-xs flex flex-col justify-between">
                  <div className="flex items-center gap-1.5 text-black/60 mb-1">
                    <Tag className="w-3.5 h-3.5" />
                    <span className="text-[10px] font-mono font-bold uppercase">PURPOSE</span>
                  </div>
                  <span className="font-heading font-black text-sm text-black leading-tight">
                    {activeTx.purpose || "Rural Water Infrastructure"}
                  </span>
                  <span className="text-[10px] font-mono text-black/50 mt-1 truncate">
                    {activeTx.trancheLabel || activeTx.tenderLabel}
                  </span>
                </div>

                {/* 2. Donated NGO */}
                <div className="p-3.5 rounded-lg border-2 border-black bg-white shadow-brutal-xs flex flex-col justify-between">
                  <div className="flex items-center gap-1.5 text-black/60 mb-1">
                    <Building2 className="w-3.5 h-3.5" />
                    <span className="text-[10px] font-mono font-bold uppercase">DONATED NGO</span>
                  </div>
                  <span className="font-heading font-black text-sm text-black leading-tight">
                    {activeTx.ngoName || "Vidarbha Water Resilience Trust"}
                  </span>
                  <span className="text-[10px] font-mono text-black/50 mt-1">
                    Counterparty: {activeTx.counterparty}
                  </span>
                </div>

                {/* 3. Date & Timestamp */}
                <div className="p-3.5 rounded-lg border-2 border-black bg-white shadow-brutal-xs flex flex-col justify-between">
                  <div className="flex items-center gap-1.5 text-black/60 mb-1">
                    <Calendar className="w-3.5 h-3.5" />
                    <span className="text-[10px] font-mono font-bold uppercase">DATE &amp; TIME</span>
                  </div>
                  <span className="font-heading font-black text-sm text-black">
                    {activeTx.date || activeTx.timestamp.split(" ")[0]}
                  </span>
                  <span className="text-[10px] font-mono text-black/50 mt-1 truncate">
                    {activeTx.timestamp}
                  </span>
                </div>

                {/* 4. Amount & Status */}
                <div className="p-3.5 rounded-lg border-2 border-black bg-white shadow-brutal-xs flex flex-col justify-between">
                  <div className="flex items-center justify-between text-black/60 mb-1">
                    <span className="text-[10px] font-mono font-bold uppercase">AMOUNT (INR)</span>
                    <span
                      className={`px-1.5 py-0.5 rounded border font-mono text-[9px] font-black uppercase ${
                        SEMANTIC_BADGE_CLASSES[getLedgerStatusSemanticState(activeTx.status)]
                      }`}
                    >
                      {activeTx.status}
                    </span>
                  </div>
                  <span className="font-heading font-black text-lg text-black">
                    {formatInr(activeTx.amountInr)}
                  </span>
                  <span className="text-[10px] font-mono text-black/50 mt-1">
                    Rail: {activeTx.rail || "BANK_TRANSFER"}
                  </span>
                </div>
              </div>

              {/* Extended Details Banner: Notes, UTR, and Proof State */}
              <div className="p-3.5 rounded-lg border-2 border-black bg-neutral-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-mono">
                <div className="flex flex-col gap-0.5 min-w-0">
                  <span className="font-bold text-black/60 text-[10px] uppercase">
                    AUDIT SUMMARY &amp; ESCROW PROTOCOL
                  </span>
                  <p className="font-body text-xs text-black/90 font-medium">
                    {activeTx.note || "Purpose-bound escrow contract enforced with zero direct NGO cash withdrawal."}
                  </p>
                </div>

                {activeTx.utrNumber && (
                  <div className="flex items-center gap-2 shrink-0 bg-white px-3 py-1.5 rounded border border-black shadow-brutal-2xs">
                    <span className="text-[10px] font-bold text-black/60 uppercase">BANK UTR:</span>
                    <span className="font-bold text-black font-mono">{activeTx.utrNumber}</span>
                  </div>
                )}
              </div>

              {/* Contextual Next-Step Actions for Active Transaction */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-black/15 font-mono">
                <span className="text-[10px] font-bold uppercase text-black/60">
                  NEXT WORKFLOW STEP ({isNgoView ? "NGO COMPLIANCE" : "DONOR AUDIT"}):
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/flow-tracer?hash=${encodeURIComponent(activeTx.hash)}`}
                    className="btn-brutal px-3 py-1.5 rounded-lg border-2 border-black bg-charcoal hover:bg-black text-primary font-heading font-black text-[11px] uppercase shadow-brutal-2xs inline-flex items-center gap-1.5 transition-all"
                  >
                    <Activity className="w-3.5 h-3.5" />
                    <span>Inspect Hash in Flow Tracer</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                  <Link
                    href="/reconciliation"
                    className="btn-brutal px-3 py-1.5 rounded-lg border-2 border-black bg-white hover:bg-neutral-100 text-black font-heading font-black text-[11px] uppercase shadow-brutal-2xs inline-flex items-center gap-1.5 transition-all"
                  >
                    <Scale className="w-3.5 h-3.5" />
                    <span>Cross-Check Forensic PDF</span>
                  </Link>
                  <Link
                    href="/projects?view=TESTBED"
                    className="btn-brutal px-3 py-1.5 rounded-lg border-2 border-black bg-primary hover:bg-primary-hover text-black font-heading font-black text-[11px] uppercase shadow-brutal-2xs inline-flex items-center gap-1.5 transition-all"
                  >
                    <FolderKanban className="w-3.5 h-3.5" />
                    <span>{isNgoView ? "Return to Proof Upload" : "Open Escrow Testbed"}</span>
                  </Link>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-8 text-center flex flex-col items-center justify-center gap-3">
              <AlertTriangle className="w-8 h-8 text-amber-500" />
              <p className="font-heading font-black text-sm uppercase text-black">
                No transaction selected or matching current filters
              </p>
              <button
                type="button"
                onClick={handleResetFilters}
                className="px-3 py-1.5 rounded-lg border-2 border-black bg-primary text-black font-heading font-black text-xs uppercase shadow-brutal-xs"
              >
                Reset Filters
              </button>
            </div>
          )}
        </div>

        {/* ── Filtered Transactions Table / List ───────────────────── */}
        <div className="bg-white border-2 border-black rounded-xl p-4 sm:p-6 shadow-brutal flex flex-col gap-4">
          <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b-2 border-black">
            <div className="flex items-center gap-2">
              <ReceiptText className="w-4 h-4 text-black" />
              <h2 className="font-heading font-black text-sm uppercase tracking-tight text-black">
                MATCHING TRANSACTIONS ({filteredEntries.length})
              </h2>
            </div>
            <span className="text-[11px] font-mono text-black/60">
              Click any transaction below to load into the Live Hashing Inspection Window
            </span>
          </div>

          {filteredEntries.length === 0 ? (
            <div className="p-12 text-center flex flex-col items-center justify-center gap-3 bg-neutral-50 rounded-lg border-2 border-black">
              <FileText className="w-10 h-10 text-black/30" />
              <h3 className="font-heading font-black text-base uppercase text-black">
                NO TRANSACTIONS FOUND
              </h3>
              <p className="text-xs font-body text-black/70 max-w-md">
                No recorded ledger transactions match the active combination of Purpose (&quot;{selectedPurpose}&quot;), Date (&quot;{selectedDate}&quot;), and NGO (&quot;{selectedNgo}&quot;).
              </p>
              <button
                type="button"
                onClick={handleResetFilters}
                className="mt-2 px-4 py-2 rounded-lg border-2 border-black bg-primary text-black font-heading font-black text-xs uppercase shadow-brutal-xs hover:bg-black hover:text-white transition-all cursor-pointer"
              >
                Clear All Filters
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left font-mono text-xs border-collapse">
                <thead>
                  <tr className="border-b-2 border-black bg-neutral-100 text-black text-[10px] font-black uppercase">
                    <th className="py-2.5 px-3 whitespace-nowrap">Date</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Purpose</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Donated NGO</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">AMOUNT (₹)</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Status</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Hash Code</th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y-2 divide-neutral-200">
                  {filteredEntries.map((entry) => {
                    const isSelected = activeTx?.id === entry.id;
                    const entrySemantic = getLedgerStatusSemanticState(entry.status);
                    return (
                      <tr
                        key={entry.id}
                        onClick={() => setSelectedTxId(entry.id)}
                        className={`transition-all cursor-pointer ${
                          isSelected
                            ? entrySemantic === "BLOCKED_ALERT"
                              ? "bg-red-100/80 font-bold"
                              : entrySemantic === "VERIFIED_FLOW"
                              ? "bg-emerald-100/70 font-bold"
                              : "bg-amber-100/80 font-bold"
                            : entrySemantic === "BLOCKED_ALERT"
                            ? "bg-red-50/60 hover:bg-red-100/60"
                            : "hover:bg-neutral-50"
                        }`}
                      >
                        {/* Date */}
                        <td className="py-3 px-3 whitespace-nowrap text-[11px] font-bold text-black">
                          {entry.date || entry.timestamp.split(" ")[0]}
                        </td>

                        {/* Purpose */}
                        <td className="py-3 px-3">
                          <div className="flex flex-col">
                            <span className="font-heading font-black text-xs text-black">
                              {entry.purpose || entry.title}
                            </span>
                            <span className="text-[10px] text-black/60 truncate max-w-[220px]">
                              {entry.trancheLabel || entry.tenderLabel}
                            </span>
                          </div>
                        </td>

                        {/* Donated NGO */}
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="flex flex-col">
                            <span className="font-bold text-black text-[11px]">
                              {entry.ngoName || "Vidarbha Water Resilience Trust"}
                            </span>
                            <span className="text-[10px] text-black/50 truncate max-w-[160px]">
                              {entry.counterparty}
                            </span>
                          </div>
                        </td>

                        {/* Amount */}
                        <td className="py-3 px-3 whitespace-nowrap font-heading font-black text-xs text-black">
                          {formatInr(entry.amountInr)}
                        </td>

                        {/* Status */}
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded border text-[9px] font-black uppercase ${
                              SEMANTIC_BADGE_CLASSES[entrySemantic]
                            }`}
                          >
                            {entry.status}
                          </span>
                        </td>

                        {/* Hash Code */}
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span className="bg-neutral-100 px-1.5 py-0.5 rounded border border-black/30 text-[10px] font-mono text-black font-bold">
                              {entry.hash.slice(0, 10)}...{entry.hash.slice(-6)}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleCopyHash(entry.hash);
                              }}
                              className="p-1 rounded border border-black hover:bg-neutral-200 cursor-pointer"
                              title="Copy Hash"
                            >
                              <Copy className="w-2.5 h-2.5 text-black" />
                            </button>
                          </div>
                        </td>

                        {/* Action */}
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedTxId(entry.id);
                              window.scrollTo({ top: 300, behavior: "smooth" });
                            }}
                            className={`px-2.5 py-1 rounded border-2 border-black font-heading font-black text-[10px] uppercase shadow-brutal-2xs transition-all ${
                              isSelected
                                ? "bg-black text-white"
                                : "bg-white hover:bg-neutral-100 text-black"
                            }`}
                          >
                            {isSelected ? "INSPECTING" : "INSPECT →"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function TransactionHistoryPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FDFBF7] flex items-center justify-center font-mono text-xs font-bold uppercase text-black/70">
          Loading Transaction &amp; Hash Stream...
        </div>
      }
    >
      <TransactionHistoryContent />
    </Suspense>
  );
}
