"use client";

import React, { useState, useMemo } from "react";
import { useLedger, HashLedgerEntry, HashLedgerEntryType } from "@/context/ledger-context";
import { formatInr } from "@/lib/currency";
import {
  FileText,
  Download,
  Copy,
  Check,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  ShieldAlert,
  Search,
  Filter,
  ArrowUpRight,
  ArrowDownRight,
  Lock,
  Unlock,
  Printer,
  Building,
  Calendar,
  ExternalLink,
  X,
  RefreshCw,
} from "lucide-react";

interface BankHashLedgerModalProps {
  isOpen: boolean;
  onClose: () => void;
  embedded?: boolean;
}

/**
 * Pure client-side PDF 1.4 Generator
 * Generates an official, strictly valid PDF binary byte stream without external dependencies.
 */
function generateBankStatementPdf(
  entries: HashLedgerEntry[],
  summary: {
    totalInflow: number;
    totalOutflow: number;
    totalBlocked: number;
    blockedCount: number;
    vaultBalance: number;
    isAuthorized: boolean;
    authRole: string;
  }
): Blob {
  const sanitize = (text: string) => {
    return text
      .replace(/₹/g, "INR ")
      .replace(/•/g, "-")
      .replace(/—/g, "-")
      .replace(/–/g, "-")
      .replace(/[^\x20-\x7E]/g, " ")
      .replace(/\\/g, "\\\\")
      .replace(/\(/g, "\\(")
      .replace(/\)/g, "\\)");
  };

  const pages: string[] = [];
  const rowsPerPageFirst = 9;
  const rowsPerPageSubsequent = 12;

  // Split entries across pages
  let currentStart = 0;
  let pageIndex = 0;

  while (currentStart < entries.length || pageIndex === 0) {
    const isFirstPage = pageIndex === 0;
    const batchSize = isFirstPage ? rowsPerPageFirst : rowsPerPageSubsequent;
    const pageEntries = entries.slice(currentStart, currentStart + batchSize);
    currentStart += batchSize;
    pageIndex++;

    const lines: string[] = [];

    // Background A4 Border Box
    lines.push("0 0 0 RG 1.5 w");
    lines.push("25 25 545.28 791.89 re S");

    if (isFirstPage) {
      // ── Header Box ──
      lines.push("0.96 0.96 0.94 rg 35 735 525.28 70 re f");
      lines.push("0 0 0 RG 1.5 w 35 735 525.28 70 re S");

      lines.push("BT");
      lines.push("/F2 14 Tf 45 780 Td (THE BLACK HOLE LEDGER - ESCROW TRANSACTION STATEMENT) Tj");
      lines.push("/F1 8 Tf 0 -13 Td (INSTITUTIONAL ESCROW BANK ACCOUNT // PURPOSE-BOUND ZERO-LEAKAGE SETTLEMENT) Tj");
      lines.push("/F1 8 Tf 0 -12 Td (BANK: ICICI Bank Ltd  |  BRANCH: Nariman Point FCRA Branch  |  A/C: **** **** **** 9012  |  IFSC: ICIC0000045) Tj");
      lines.push("/F1 7.5 Tf 0 -11 Td (" + sanitize(`GENERATED: ${new Date().toUTCString()}  |  MERKLE ROOT: 0x856c30affcf0560c...135370`) + ") Tj");
      lines.push("ET");

      // ── Summary Box ──
      lines.push("1 1 1 rg 35 650 525.28 75 re f");
      lines.push("0 0 0 RG 1 w 35 650 525.28 75 re S");

      lines.push("BT");
      lines.push("/F2 9 Tf 45 710 Td (OFFICIAL ESCROW RECONCILIATION SUMMARY) Tj");
      lines.push("/F1 8.5 Tf 0 -15 Td (" + sanitize(`TOTAL DONOR DEPOSITS (CR):       INR ${formatInr(summary.totalInflow)}`) + ") Tj");
      lines.push("/F1 8.5 Tf 0 -12 Td (" + sanitize(`TOTAL VENDOR RELEASES (DR):      INR ${formatInr(summary.totalOutflow)}`) + ") Tj");
      lines.push("/F1 8.5 Tf 0 -12 Td (" + sanitize(`MALPRACTICE INTERCEPTS (BLOCKED): ${summary.blockedCount} Events  |  INR ${formatInr(summary.totalBlocked)} Protected`) + ") Tj");
      lines.push("/F2 8.5 Tf 0 -12 Td (" + sanitize(`CURRENT ESCROW VAULT HEADROOM:   INR ${formatInr(summary.vaultBalance)}`) + ") Tj");
      lines.push("ET");

      // Table Header
      lines.push("0.9 0.9 0.9 rg 35 625 525.28 20 re f");
      lines.push("0 0 0 RG 1 w 35 625 525.28 20 re S");

      lines.push("BT");
      lines.push("/F2 8 Tf");
      lines.push("42 631 Td (DATE / TIME) Tj");
      lines.push("115 0 Td (TYPE / STATUS) Tj");
      lines.push("105 0 Td (EARMARK / COUNTERPARTY) Tj");
      lines.push("160 0 Td (AMOUNT (INR)) Tj");
      lines.push("60 0 Td (HASH CODE) Tj");
      lines.push("ET");

      let currentY = 605;
      for (const entry of pageEntries) {
        // Draw row separator
        lines.push(`0.85 0.85 0.85 RG 0.5 w 35 ${currentY - 26} 525.28 0 re S`);

        // Type color badge indicator
        const isCredit = entry.type === "DONOR_PAYMENT";
        const isBlocked = entry.type === "BLOCKED_MALPRACTICE";
        const typeStr = isCredit ? "[CR] DONOR" : isBlocked ? "[BLOCKED] FRAUD" : "[DR] VENDOR";
        const amtPrefix = isCredit ? "+ INR " : isBlocked ? "[BLK] INR " : "- INR ";

        lines.push("BT");
        lines.push(`/F1 7.5 Tf 42 ${currentY - 8} Td (${sanitize(entry.timestamp.slice(0, 16))}) Tj`);
        lines.push(`/F2 7.5 Tf 115 0 Td (${sanitize(typeStr)}) Tj`);
        lines.push(`/F2 7.5 Tf 105 0 Td (${sanitize(entry.title.slice(0, 32))}) Tj`);
        lines.push(`/F2 8 Tf 160 0 Td (${sanitize(amtPrefix + formatInr(entry.amountInr))}) Tj`);
        lines.push(`/F3 7 Tf 60 0 Td (${sanitize(entry.hash.slice(0, 10) + "...")}) Tj`);
        lines.push("ET");

        // Subline: counterparty and note
        lines.push("BT");
        lines.push(`/F1 6.5 Tf 157 ${currentY - 19} Td (${sanitize((entry.counterparty + " | " + entry.note).slice(0, 75))}) Tj`);
        lines.push("ET");

        currentY -= 32;
      }
    } else {
      // Subsequent Pages
      lines.push("0.96 0.96 0.94 rg 35 770 525.28 35 re f");
      lines.push("0 0 0 RG 1 w 35 770 525.28 35 re S");

      lines.push("BT");
      lines.push(`/F2 10 Tf 45 785 Td (THE BLACK HOLE LEDGER - ESCROW STATEMENT (CONTINUED - PAGE ${pageIndex})) Tj`);
      lines.push("ET");

      // Table Header
      lines.push("0.9 0.9 0.9 rg 35 745 525.28 20 re f");
      lines.push("0 0 0 RG 1 w 35 745 525.28 20 re S");

      lines.push("BT");
      lines.push("/F2 8 Tf");
      lines.push("42 751 Td (DATE / TIME) Tj");
      lines.push("115 0 Td (TYPE / STATUS) Tj");
      lines.push("105 0 Td (EARMARK / COUNTERPARTY) Tj");
      lines.push("160 0 Td (AMOUNT (INR)) Tj");
      lines.push("60 0 Td (HASH CODE) Tj");
      lines.push("ET");

      let currentY = 725;
      for (const entry of pageEntries) {
        lines.push(`0.85 0.85 0.85 RG 0.5 w 35 ${currentY - 26} 525.28 0 re S`);

        const isCredit = entry.type === "DONOR_PAYMENT";
        const isBlocked = entry.type === "BLOCKED_MALPRACTICE";
        const typeStr = isCredit ? "[CR] DONOR" : isBlocked ? "[BLOCKED] FRAUD" : "[DR] VENDOR";
        const amtPrefix = isCredit ? "+ INR " : isBlocked ? "[BLK] INR " : "- INR ";

        lines.push("BT");
        lines.push(`/F1 7.5 Tf 42 ${currentY - 8} Td (${sanitize(entry.timestamp.slice(0, 16))}) Tj`);
        lines.push(`/F2 7.5 Tf 115 0 Td (${sanitize(typeStr)}) Tj`);
        lines.push(`/F2 7.5 Tf 105 0 Td (${sanitize(entry.title.slice(0, 32))}) Tj`);
        lines.push(`/F2 8 Tf 160 0 Td (${sanitize(amtPrefix + formatInr(entry.amountInr))}) Tj`);
        lines.push(`/F3 7 Tf 60 0 Td (${sanitize(entry.hash.slice(0, 10) + "...")}) Tj`);
        lines.push("ET");

        lines.push("BT");
        lines.push(`/F1 6.5 Tf 157 ${currentY - 19} Td (${sanitize((entry.counterparty + " | " + entry.note).slice(0, 75))}) Tj`);
        lines.push("ET");

        currentY -= 32;
      }
    }

    // Page Footer with Auditor Seal
    lines.push("BT");
    lines.push("/F1 7 Tf 45 42 Td (" + sanitize(`OFFICIALLY CERTIFIED BY: ${summary.authRole}  |  STATUS: AUDITOR-VERIFIED IMMUTABLE HASH LEDGER`) + ") Tj");
    lines.push(`/F1 7 Tf 420 0 Td (PAGE ${pageIndex}) Tj`);
    lines.push("ET");

    pages.push(lines.join("\n"));
  }

  // Assemble Valid PDF 1.4 File
  const objects: string[] = [];
  const numPages = pages.length;

  // Obj 1: Catalog
  objects.push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj");

  // Obj 2: Pages container
  const pageKidsRefs = Array.from({ length: numPages }, (_, i) => `${6 + i * 2} 0 R`).join(" ");
  objects.push(`2 0 obj\n<< /Type /Pages /Kids [${pageKidsRefs}] /Count ${numPages} >>\nendobj`);

  // Obj 3: Font Helvetica
  objects.push("3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj");

  // Obj 4: Font Helvetica-Bold
  objects.push("4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj");

  // Obj 5: Font Courier
  objects.push("5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\nendobj");

  // For each page, create Page obj and Content Stream obj
  pages.forEach((pageContent, idx) => {
    const pageObjNum = 6 + idx * 2;
    const contentObjNum = pageObjNum + 1;

    const pageObj = `${pageObjNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Contents ${contentObjNum} 0 R /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> >>\nendobj`;
    const contentObj = `${contentObjNum} 0 obj\n<< /Length ${pageContent.length} >>\nstream\n${pageContent}\nendstream\nendobj`;

    objects.push(pageObj);
    objects.push(contentObj);
  });

  // Calculate xref table
  let pdfString = "%PDF-1.4\n";
  const offsets: number[] = [];

  objects.forEach((obj) => {
    offsets.push(pdfString.length);
    pdfString += obj + "\n";
  });

  const xrefOffset = pdfString.length;
  pdfString += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;

  offsets.forEach((offset) => {
    pdfString += String(offset).padStart(10, "0") + " 00000 n \n";
  });

  pdfString += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return new Blob([pdfString], { type: "application/pdf" });
}

export function BankHashLedgerModal({ isOpen, onClose, embedded = false }: BankHashLedgerModalProps) {
  const ledger = useLedger();

  const [activeFilter, setActiveFilter] = useState<"ALL" | HashLedgerEntryType>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedHash, setCopiedHash] = useState<string | null>(null);
  const [isAuditorAuthorized, setIsAuditorAuthorized] = useState<boolean>(ledger.isNgoView);
  const [authPinInput, setAuthPinInput] = useState("");
  const [showPinInput, setShowPinInput] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState(false);

  // Sync authorization with role if user switches role
  React.useEffect(() => {
    if (ledger.isNgoView) {
      setIsAuditorAuthorized(true);
    }
  }, [ledger.isNgoView]);

  const handleCopy = (text: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedHash(text);
      setTimeout(() => setCopiedHash(null), 2000);
    }
  };

  // Summaries
  const summaryTotals = useMemo(() => {
    let inflow = 0;
    let outflow = 0;
    let blocked = 0;
    let blockedCount = 0;

    ledger.hashLedgerEntries.forEach((e) => {
      if (e.type === "DONOR_PAYMENT") inflow += e.amountInr;
      else if (e.type === "TRANCHE_RELEASE") outflow += e.amountInr;
      else if (e.type === "BLOCKED_MALPRACTICE") {
        blocked += e.amountInr;
        blockedCount++;
      }
    });

    const vault = Math.max(0, 13464000 - outflow);

    return {
      totalInflow: inflow,
      totalOutflow: outflow,
      totalBlocked: blocked,
      blockedCount,
      vaultBalance: vault,
    };
  }, [ledger.hashLedgerEntries]);

  // Filtered Entries
  const filteredEntries = useMemo(() => {
    return ledger.hashLedgerEntries.filter((entry) => {
      if (activeFilter !== "ALL" && entry.type !== activeFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matches =
          entry.title.toLowerCase().includes(q) ||
          entry.counterparty.toLowerCase().includes(q) ||
          entry.hash.toLowerCase().includes(q) ||
          entry.tenderLabel.toLowerCase().includes(q) ||
          entry.trancheLabel.toLowerCase().includes(q) ||
          (entry.utrNumber && entry.utrNumber.toLowerCase().includes(q)) ||
          entry.id.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [ledger.hashLedgerEntries, activeFilter, searchQuery]);

  const handleAuthorizeWithPin = () => {
    if (authPinInput.trim() === "AUDIT2026" || authPinInput.trim() === "1234" || authPinInput.trim() === "FINOPS") {
      setIsAuditorAuthorized(true);
      setShowPinInput(false);
      setAuthError(null);
    } else {
      setAuthError("Invalid Auditor PIN. Hint: AUDIT2026 or click 'Authorize As NGO Operations'");
    }
  };

  const handleDownloadPdf = () => {
    if (!isAuditorAuthorized) {
      setShowPinInput(true);
      return;
    }

    setIsDownloading(true);
    try {
      const blob = generateBankStatementPdf(filteredEntries, {
        totalInflow: summaryTotals.totalInflow,
        totalOutflow: summaryTotals.totalOutflow,
        totalBlocked: summaryTotals.totalBlocked,
        blockedCount: summaryTotals.blockedCount,
        vaultBalance: summaryTotals.vaultBalance,
        isAuthorized: true,
        authRole: ledger.isNgoView ? "FinOps Officer & FCRA Compliance Auditor" : "Independent Verifier (Auditor Key AUDIT2026)",
      });

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `BHL_Bank_Hash_Statement_${new Date().toISOString().slice(0, 10)}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setDownloadSuccess(true);
      setTimeout(() => setDownloadSuccess(false), 3000);
    } catch (e) {
      console.error("PDF generation failed:", e);
    } finally {
      setIsDownloading(false);
    }
  };

  const handlePrint = () => {
    if (typeof window !== "undefined") {
      window.print();
    }
  };

  if (!isOpen && !embedded) return null;

  const content = (
    <div className={`w-full flex flex-col gap-5 ${embedded ? "bg-white p-4 sm:p-5 rounded-2xl border-2 border-black shadow-brutal" : "bg-white p-4 sm:p-6 rounded-2xl border-2 border-black shadow-brutal-lg max-w-6xl w-full mx-auto max-h-[92vh] overflow-y-auto"}`}>
      
      {/* ── Statement Header & Passbook Badge ── */}
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b-2 border-black">
        <div className="flex flex-col gap-1.5">
          <div className="inline-flex items-center gap-2 bg-charcoal text-white border-2 border-black px-3 py-1 rounded-md text-[11px] font-mono font-bold w-fit shadow-brutal-xs">
            <Building className="w-3.5 h-3.5 text-primary" />
            <span>ICICI BANK FCRA ESCROW // THE BLACK HOLE LEDGER</span>
            <span className="bg-emerald-400 text-black px-1.5 py-0.2 rounded text-[10px] font-black">LIVE SYNCED</span>
          </div>

          <h2 className="font-heading font-black text-2xl sm:text-3xl uppercase tracking-tight text-black flex items-center gap-2">
            <span>LIVE BANK HASH STATEMENT</span>
          </h2>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono text-black/75">
            <span>A/C: <strong className="text-black font-black">•••• •••• •••• 9012</strong> (ICICI Institutional Escrow)</span>
            <span>IFSC: <strong className="text-black font-black">ICIC0000045</strong></span>
            <span>FCRA REG: <strong className="text-black font-black">083781294</strong></span>
            <span>ROOT ANCHOR: <strong className="text-black font-black">0x856c30...135370</strong></span>
          </div>
        </div>

        {/* Modal Controls / Actions */}
        <div className="flex items-center gap-2">
          <button
            onClick={handlePrint}
            className="btn-brutal bg-white hover:bg-sage text-black font-heading font-black text-xs px-3 py-1.5 rounded-lg border-2 border-black uppercase flex items-center gap-1.5 shadow-brutal-xs"
            title="Print or Save via Browser"
          >
            <Printer className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">PRINT</span>
          </button>

          {!embedded && (
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-lg bg-white hover:bg-brutal-red hover:text-white border-2 border-black flex items-center justify-center font-black transition-colors"
              aria-label="Close modal"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* ── Bank Passbook Summary Bar (INR Totals) ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-emerald-50 border-2 border-black p-3.5 rounded-xl shadow-brutal-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs font-mono font-bold text-emerald-900 uppercase">
            <span>Total Inflows (CR)</span>
            <ArrowDownRight className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="mt-1 font-heading font-black text-2xl text-emerald-950">
            ₹{formatInr(summaryTotals.totalInflow)}
          </div>
          <div className="text-[10px] font-mono text-emerald-800 mt-0.5">
            100% Locked in Smart Escrow
          </div>
        </div>

        <div className="bg-blue-50 border-2 border-black p-3.5 rounded-xl shadow-brutal-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs font-mono font-bold text-blue-900 uppercase">
            <span>Disbursed to Vendors (DR)</span>
            <ArrowUpRight className="w-4 h-4 text-blue-700" />
          </div>
          <div className="mt-1 font-heading font-black text-2xl text-blue-950">
            ₹{formatInr(summaryTotals.totalOutflow)}
          </div>
          <div className="text-[10px] font-mono text-blue-800 mt-0.5">
            Verified Milestone Payouts
          </div>
        </div>

        <div className="bg-rose-50 border-2 border-black p-3.5 rounded-xl shadow-brutal-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs font-mono font-bold text-rose-900 uppercase">
            <span>Malpractice Blocked</span>
            <ShieldAlert className="w-4 h-4 text-rose-700" />
          </div>
          <div className="mt-1 font-heading font-black text-2xl text-rose-950">
            {summaryTotals.blockedCount} Intercepts
          </div>
          <div className="text-[10px] font-mono text-rose-800 mt-0.5">
            ₹{formatInr(summaryTotals.totalBlocked)} Fraud Halted
          </div>
        </div>

        <div className="bg-amber-50 border-2 border-black p-3.5 rounded-xl shadow-brutal-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs font-mono font-bold text-amber-900 uppercase">
            <span>Current Vault Balance</span>
            <Lock className="w-4 h-4 text-amber-700" />
          </div>
          <div className="mt-1 font-heading font-black text-2xl text-amber-950">
            ₹{formatInr(summaryTotals.vaultBalance)}
          </div>
          <div className="text-[10px] font-mono text-amber-800 mt-0.5">
            Available for Tranches 2-4
          </div>
        </div>
      </div>

      {/* ── Authorization & Download PDF Action Panel ── */}
      <div className={`p-4 rounded-xl border-2 border-black shadow-brutal-sm flex flex-wrap items-center justify-between gap-4 ${isAuditorAuthorized ? "bg-emerald-500/10" : "bg-amber-500/10"}`}>
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-lg border-2 border-black flex items-center justify-center font-black ${isAuditorAuthorized ? "bg-emerald-400 text-black" : "bg-amber-400 text-black"}`}>
            {isAuditorAuthorized ? <ShieldCheck className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-heading font-black text-sm uppercase">
                {isAuditorAuthorized ? "OFFICIAL STATEMENT EXPORT: AUTHORIZED" : "AUDITOR AUTHORIZATION REQUIRED FOR PDF"}
              </span>
              <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border border-black ${isAuditorAuthorized ? "bg-emerald-300 text-black" : "bg-amber-300 text-black"}`}>
                {isAuditorAuthorized ? (ledger.isNgoView ? "PORTAL: NGO VIEW" : "VERIFIED AUDITOR") : "READ-ONLY DONOR VIEW"}
              </span>
            </div>
            <p className="text-xs font-mono text-black/75 mt-0.5">
              {isAuditorAuthorized
                ? "Official export ready. Generates cryptographic bank PDF with Merkle roots and SHA-256 hashes."
                : "Public donors have read-only access. Switch to NGO Operations or enter Auditor PIN (AUDIT2026) to export."}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {!isAuditorAuthorized ? (
            <div className="flex items-center gap-2">
              {showPinInput ? (
                <div className="flex items-center gap-1.5">
                  <input
                    type="password"
                    placeholder="Enter AUDIT2026"
                    value={authPinInput}
                    onChange={(e) => setAuthPinInput(e.target.value)}
                    className="border-2 border-black rounded-lg px-2.5 py-1 text-xs font-mono w-32 focus:outline-none"
                  />
                  <button
                    onClick={handleAuthorizeWithPin}
                    className="btn-brutal bg-black text-white text-xs font-heading font-black px-2.5 py-1 rounded-lg border-2 border-black uppercase"
                  >
                    VERIFY
                  </button>
                  <button
                    onClick={() => setShowPinInput(false)}
                    className="text-xs font-mono text-black/60 hover:text-black"
                  >
                    ✕
                  </button>
                </div>
              ) : (
                <>
                  <button
                    onClick={() => {
                      ledger.setActiveRole("NGO");
                      setIsAuditorAuthorized(true);
                    }}
                    className="btn-brutal bg-white hover:bg-sage text-black font-heading font-black text-xs px-3 py-1.5 rounded-lg border-2 border-black uppercase shadow-brutal-xs"
                  >
                    1-CLICK NGO AUTH
                  </button>
                  <button
                    onClick={() => setShowPinInput(true)}
                    className="btn-brutal bg-white hover:bg-sage text-black font-heading font-black text-xs px-3 py-1.5 rounded-lg border-2 border-black uppercase shadow-brutal-xs"
                  >
                    PIN VERIFY
                  </button>
                </>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                onClick={handleDownloadPdf}
                disabled={isDownloading}
                className="btn-brutal bg-primary hover:bg-yellow-400 text-black font-heading font-black text-xs sm:text-sm px-4 py-2 rounded-lg border-2 border-black uppercase flex items-center gap-2 shadow-brutal transition-all"
              >
                {isDownloading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>BUILDING PDF...</span>
                  </>
                ) : downloadSuccess ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                    <span>DOWNLOADED!</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    <span>DOWNLOAD PDF STATEMENT</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </div>

      {authError && (
        <div className="bg-rose-100 border-2 border-rose-900 text-rose-900 px-3 py-1.5 rounded-lg text-xs font-mono font-bold">
          {authError}
        </div>
      )}

      {/* ── Filter Pills & Fast Search Toolbar ── */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        {/* Filter Pills */}
        <div className="inline-flex items-center gap-1.5 p-1 bg-white border-2 border-black rounded-xl shadow-brutal-xs flex-wrap">
          <button
            onClick={() => setActiveFilter("ALL")}
            className={`px-3 py-1 rounded-lg font-heading font-black text-xs uppercase tracking-tight transition-all ${
              activeFilter === "ALL" ? "bg-charcoal text-white shadow-brutal-xs" : "text-black hover:bg-sage/40"
            }`}
          >
            ALL ENTRIES ({ledger.hashLedgerEntries.length})
          </button>

          <button
            onClick={() => setActiveFilter("DONOR_PAYMENT")}
            className={`px-3 py-1 rounded-lg font-heading font-black text-xs uppercase tracking-tight flex items-center gap-1.5 transition-all ${
              activeFilter === "DONOR_PAYMENT" ? "bg-charcoal text-white shadow-brutal-xs" : "text-black hover:bg-sage/40"
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>DONOR PAYMENTS ({ledger.hashLedgerEntries.filter((e) => e.type === "DONOR_PAYMENT").length})</span>
          </button>

          <button
            onClick={() => setActiveFilter("TRANCHE_RELEASE")}
            className={`px-3 py-1 rounded-lg font-heading font-black text-xs uppercase tracking-tight flex items-center gap-1.5 transition-all ${
              activeFilter === "TRANCHE_RELEASE" ? "bg-charcoal text-white shadow-brutal-xs" : "text-black hover:bg-sage/40"
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-blue-500" />
            <span>VENDOR RELEASES ({ledger.hashLedgerEntries.filter((e) => e.type === "TRANCHE_RELEASE").length})</span>
          </button>

          <button
            onClick={() => setActiveFilter("BLOCKED_MALPRACTICE")}
            className={`px-3 py-1 rounded-lg font-heading font-black text-xs uppercase tracking-tight flex items-center gap-1.5 transition-all ${
              activeFilter === "BLOCKED_MALPRACTICE" ? "bg-charcoal text-white shadow-brutal-xs" : "text-black hover:bg-sage/40"
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-rose-500" />
            <span>BLOCKED / MALPRACTICE ({ledger.hashLedgerEntries.filter((e) => e.type === "BLOCKED_MALPRACTICE").length})</span>
          </button>
        </div>

        {/* Search Input */}
        <div className="relative min-w-[220px]">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-black/50" />
          <input
            type="text"
            placeholder="Search hash, UTR, vendor..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-white border-2 border-black rounded-lg pl-8 pr-3 py-1.5 text-xs font-mono font-medium focus:outline-none shadow-brutal-xs"
          />
        </div>
      </div>

      {/* ── Bank Transaction Ledger Table / Feed ── */}
      <div className="border-2 border-black rounded-xl overflow-hidden shadow-brutal-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-charcoal text-white text-[11px] font-mono font-bold uppercase tracking-wider border-b-2 border-black">
                <th className="p-3">DATE / TX ID</th>
                <th className="p-3">TYPE / STATUS</th>
                <th className="p-3">DESCRIPTION / EARMARK</th>
                <th className="p-3">COUNTERPARTY</th>
                <th className="p-3 text-right">AMOUNT (INR)</th>
                <th className="p-3 text-right">SHA-256 / TX HASH</th>
              </tr>
            </thead>
            <tbody className="divide-y-2 divide-black/10 text-xs font-mono">
              {filteredEntries.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-black/60 font-mono">
                    No matching ledger transactions found.
                  </td>
                </tr>
              ) : (
                filteredEntries.map((entry) => {
                  const isCredit = entry.type === "DONOR_PAYMENT";
                  const isBlocked = entry.type === "BLOCKED_MALPRACTICE";

                  return (
                    <tr
                      key={entry.id}
                      className={`hover:bg-sand/30 transition-colors ${
                        isBlocked ? "bg-rose-50/50" : ""
                      }`}
                    >
                      {/* Date & ID */}
                      <td className="p-3 align-top">
                        <div className="font-bold text-black">{entry.timestamp.slice(0, 10)}</div>
                        <div className="text-[10px] text-black/60">{entry.timestamp.slice(11, 19)} UTC</div>
                        <div className="text-[10px] text-black/40 mt-0.5">{entry.id}</div>
                      </td>

                      {/* Type & Status */}
                      <td className="p-3 align-top">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-heading font-black border border-black ${
                            isCredit
                              ? "bg-emerald-400 text-black"
                              : isBlocked
                              ? "bg-rose-500 text-white"
                              : "bg-blue-400 text-black"
                          }`}
                        >
                          {isCredit ? "CR • DONOR" : isBlocked ? "BLOCKED" : "DR • VENDOR"}
                        </span>
                        <div className="text-[10px] font-bold text-black/70 mt-1 uppercase">
                          {entry.status}
                        </div>
                      </td>

                      {/* Earmark & Description */}
                      <td className="p-3 align-top max-w-xs">
                        <div className="font-bold text-black leading-tight">{entry.title}</div>
                        <div className="text-[10px] text-black/70 mt-0.5 font-sans">
                          {entry.tenderLabel} • {entry.trancheLabel}
                        </div>
                        <div className="text-[10px] text-black/50 mt-1 italic leading-tight">
                          {entry.note}
                        </div>
                      </td>

                      {/* Counterparty */}
                      <td className="p-3 align-top">
                        <div className="font-bold text-black">{entry.counterparty}</div>
                        {entry.utrNumber && (
                          <div className="text-[10px] text-emerald-800 font-bold mt-0.5">
                            UTR: {entry.utrNumber}
                          </div>
                        )}
                        {entry.rail && (
                          <div className="text-[10px] text-black/50 mt-0.5">
                            Rail: {entry.rail}
                          </div>
                        )}
                      </td>

                      {/* Amount */}
                      <td className="p-3 align-top text-right">
                        <div
                          className={`font-heading font-black text-sm sm:text-base ${
                            isCredit
                              ? "text-emerald-700"
                              : isBlocked
                              ? "text-rose-700 line-through"
                              : "text-blue-800"
                          }`}
                        >
                          {isCredit ? "+ " : isBlocked ? "[BLOCKED] " : "- "}
                          ₹{formatInr(entry.amountInr)}
                        </div>
                        <div className="text-[10px] text-black/60">
                          {isCredit ? "Escrow Inflow" : isBlocked ? "Fraud Thwarted" : "Direct Release"}
                        </div>
                      </td>

                      {/* Hash Code & Copy Action */}
                      <td className="p-3 align-top text-right">
                        <button
                          onClick={() => handleCopy(entry.hash)}
                          className="inline-flex items-center gap-1.5 bg-white hover:bg-sage border border-black px-2 py-1 rounded text-[11px] font-mono font-bold shadow-brutal-xs transition-colors"
                          title="Click to copy full hash"
                        >
                          <span>
                            {entry.hash.slice(0, 8)}...{entry.hash.slice(-6)}
                          </span>
                          {copiedHash === entry.hash ? (
                            <Check className="w-3 h-3 text-emerald-600" />
                          ) : (
                            <Copy className="w-3 h-3 text-black/50" />
                          )}
                        </button>
                        <div className="text-[9px] text-black/40 mt-1">
                          {copiedHash === entry.hash ? "COPIED TO CLIPBOARD" : "SHA-256 IMMUTABLE"}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Footer / Legal Note ── */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-[11px] font-mono text-black/60 border-t border-black/10">
        <div>
          Official cryptographic statement audited under Section 80G & FCRA Indian Philanthropic Compliance.
        </div>
        <div className="font-bold text-black">
          THE BLACK HOLE LEDGER • ZERO INTERMEDIARY LEAKAGE GUARANTEE
        </div>
      </div>

    </div>
  );

  if (embedded) {
    return content;
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-200">
      {content}
    </div>
  );
}

export default BankHashLedgerModal;
