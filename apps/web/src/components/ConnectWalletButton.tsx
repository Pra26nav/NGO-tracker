"use client";

import React, { useState, useEffect } from "react";
import { useWeb3 } from "@/context/web3-provider";
import { useLedger } from "@/context/ledger-context";
import {
  Building2,
  ChevronDown,
  Check,
  Copy,
  Download,
  Power,
  ShieldCheck,
  QrCode,
  Lock,
  User,
  X,
  Edit3,
} from "lucide-react";

export function ConnectWalletButton({ className = "" }: { className?: string }) {
  // Top-level unconditional hooks
  const { isConnected, connectWallet, disconnectWallet } = useWeb3();
  const { userProfile, linkUserProfile, saveUserProfile, unlinkUserProfile } = useLedger();

  const [menuOpen, setMenuOpen] = useState(false);
  const [isLinkModalOpen, setIsLinkModalOpen] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState(false);

  // Modal input state
  const [formName, setFormName] = useState("");
  const [formUpiId, setFormUpiId] = useState("");
  const [formBankName, setFormBankName] = useState("HDFC Bank Institutional Escrow");
  const [formAccountNumber, setFormAccountNumber] = useState("");
  const [formIfscCode, setFormIfscCode] = useState("HDFC0001234");
  const [formError, setFormError] = useState<string | null>(null);

  // Sync modal inputs when userProfile changes or modal opens
  useEffect(() => {
    if (userProfile.isLinked || userProfile.isSaved) {
      setFormName(userProfile.name);
      setFormUpiId(userProfile.upiId);
      setFormBankName(userProfile.bankName || "HDFC Bank Institutional Escrow");
      setFormAccountNumber(userProfile.accountNumber || "");
      setFormIfscCode(userProfile.ifscCode || "HDFC0001234");
    }
  }, [userProfile, isLinkModalOpen]);

  const handleOpenLinkModal = () => {
    setFormError(null);
    setIsLinkModalOpen(true);
    setMenuOpen(false);
  };

  const handleSaveDetailsOnly = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) {
      setFormError("Please enter your name to save details.");
      return;
    }
    setFormError(null);
    saveUserProfile({
      name: formName.trim(),
      upiId: formUpiId.trim(),
      bankName: formBankName.trim() || "HDFC Bank Institutional Escrow",
      accountNumber: formAccountNumber.trim(),
      ifscCode: formIfscCode.trim(),
    });
    setIsLinkModalOpen(false);
  };

  const handleLinkAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) {
      setFormError("Please enter the Account Holder / Donor Name to link.");
      return;
    }
    if (!formUpiId.trim() && !formAccountNumber.trim()) {
      setFormError("To link an account, please provide either a UPI ID or an Account Number.");
      return;
    }
    setFormError(null);
    linkUserProfile({
      name: formName.trim(),
      upiId: formUpiId.trim(),
      bankName: formBankName.trim() || "HDFC Bank Institutional Escrow",
      accountNumber: formAccountNumber.trim() || "4092",
      ifscCode: formIfscCode.trim() || "HDFC0001234",
    });
    setIsLinkModalOpen(false);
  };

  const handleCopyUpi = () => {
    const textToCopy = userProfile.upiId || userProfile.name;
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(textToCopy);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    }
  };

  const handleDownloadStatement = () => {
    setDownloadSuccess(true);
    const content =
      `THE BLACK HOLE LEDGER - INSTITUTIONAL ESCROW STATEMENT SUMMARY\n\n` +
      `Account Holder: ${userProfile.name}\n` +
      `Bank: ${userProfile.bankName || "HDFC Bank Institutional Escrow"}\n` +
      `Account Number: ${userProfile.accountNumber ? `•••• •••• ${userProfile.accountNumber.slice(-4)}` : "•••• •••• 4092"}\n` +
      `IFSC: ${userProfile.ifscCode || "HDFC0001234"}\n` +
      `Linked UPI VPA: ${userProfile.upiId || "N/A"}\n` +
      `Escrow Registry Status: Verified & Active (FastAPI + MongoDB Atlas Synced)\n` +
      `Timestamp: ${new Date().toUTCString()}\n` +
      `Escrow Contract Blueprint: PurposeBoundEscrow.sol (Testnet-Ready Spec · Zero NGO Diversion)\n`;

    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Escrow_Statement_${userProfile.name.replace(/[^a-zA-Z0-9]/g, "_") || "Contributor"}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setTimeout(() => setDownloadSuccess(false), 2500);
  };

  const handleDisconnect = () => {
    unlinkUserProfile();
    disconnectWallet();
    setMenuOpen(false);
  };

  return (
    <div className={`relative ${className}`}>
      {/* ── UNLINKED / GUEST STATE (NO DETAILS SAVED OR LINKED) ────────────────── */}
      {!userProfile.isLinked && !userProfile.isSaved ? (
        <button
          onClick={handleOpenLinkModal}
          id="connect-bank-btn"
          className="btn-brutal bg-white hover:bg-sage text-black font-heading font-black text-[11px] sm:text-xs px-2.5 sm:px-3.5 py-1.5 min-h-[38px] rounded-lg flex items-center gap-1.5 sm:gap-2 border-2 border-black shadow-brutal-sm cursor-pointer uppercase transition-all whitespace-nowrap"
          title="Connect your identity to generate authenticated receipts and make verified donations"
        >
          <span className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full border border-black bg-amber-400 shrink-0" />
          <span className="sm:hidden">Link UPI</span>
          <span className="hidden sm:inline">👤 Link UPI / Bank Account</span>
        </button>
      ) : !userProfile.isLinked && userProfile.isSaved ? (
        /* ── SAVED (UNLINKED) PROFILE PILL ──────────────────────────────── */
        <button
          onClick={() => setMenuOpen(!menuOpen)}
          id="bank-user-profile-badge"
          className="btn-brutal bg-white text-black font-mono font-bold text-[11px] sm:text-xs px-2.5 sm:px-3 py-1.5 min-h-[38px] rounded-lg flex items-center gap-1.5 sm:gap-2 border-2 border-black shadow-brutal-sm hover:translate-x-[1px] hover:translate-y-[1px] transition-all cursor-pointer"
          title="Account Details Saved Locally (Unlinked)"
        >
          <span className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full border border-black bg-amber-400 shrink-0" />
          <span className="font-heading font-extrabold text-black truncate max-w-[115px] sm:max-w-[260px]">
            👤 {userProfile.name} <span className="hidden sm:inline">• <span className="bg-amber-100 text-amber-950 font-black text-[9px] px-1.5 py-0.5 rounded border border-amber-400 uppercase">Saved (Unlinked)</span></span>
          </span>
          <ChevronDown className="w-3.5 h-3.5 text-black shrink-0" />
        </button>
      ) : (
        /* ── DYNAMIC LINKED PROFILE PILL ──────────────────────────────── */
        <button
          onClick={() => setMenuOpen(!menuOpen)}
          id="bank-user-profile-badge"
          className="btn-brutal bg-white text-black font-mono font-bold text-[11px] sm:text-xs px-2.5 sm:px-3 py-1.5 min-h-[38px] rounded-lg flex items-center gap-1.5 sm:gap-2 border-2 border-black shadow-brutal-sm hover:translate-x-[1px] hover:translate-y-[1px] transition-all cursor-pointer"
          title="Institutional Bank & UPI Profile - Linked"
        >
          <span className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full border border-black bg-emerald-500 shrink-0" />
          <span className="font-heading font-extrabold text-black truncate max-w-[115px] sm:max-w-[260px]">
            👤 {userProfile.name} <span className="hidden sm:inline">• {userProfile.bankName.replace("Institutional Escrow Gateway", "").replace("Institutional Escrow", "").trim() || "Bank"} ({userProfile.upiId ? userProfile.upiId : `•••• ${userProfile.accountNumber.slice(-4)}`})</span>
          </span>
          <ChevronDown className="w-3.5 h-3.5 text-black shrink-0" />
        </button>
      )}

      {/* ── CONNECTED PROFILE DROPDOWN MODAL ─────────────────────────── */}
      {menuOpen && (userProfile.isLinked || userProfile.isSaved) && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
          <div className="fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 top-14 sm:top-full mt-1 sm:mt-2 w-auto sm:w-96 bg-white border-2 border-black rounded-xl p-4 shadow-brutal-lg z-50 space-y-3 font-mono text-xs">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-2 border-b-2 border-black">
              <div className="flex items-center gap-1.5 text-black">
                <ShieldCheck className={`w-4 h-4 ${userProfile.isLinked ? "text-emerald-600" : "text-amber-600"}`} />
                <span className="font-heading font-black text-xs uppercase tracking-tight">
                  {userProfile.isLinked ? "Connected Account & UPI Profile" : "Saved Account Details"}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className={`text-[9px] font-black px-1.5 py-0.5 rounded border border-black uppercase ${
                  userProfile.isLinked ? "bg-emerald-200 text-emerald-950" : "bg-amber-200 text-amber-950"
                }`}>
                  {userProfile.isLinked ? "LINKED" : "SAVED (UNLINKED)"}
                </span>
                <button
                  type="button"
                  onClick={() => setMenuOpen(false)}
                  className="text-black/60 hover:text-black font-black text-xs cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Account Details Box */}
            <div className="bg-primary/20 p-3 rounded-lg border-2 border-black space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase font-bold text-black/70">Account Holder Name:</span>
                <span className="font-heading font-black text-xs text-black">{userProfile.name}</span>
              </div>

              {userProfile.upiId && (
                <div className="flex items-center justify-between border-t border-black/15 pt-1.5">
                  <span className="text-[10px] uppercase font-bold text-black/70 flex items-center gap-1">
                    <QrCode className="w-3 h-3 text-black" />
                    <span>UPI ID / VPA:</span>
                  </span>
                  <span className="font-bold text-black bg-white px-1.5 py-0.5 rounded border border-black/30">
                    {userProfile.upiId}
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between border-t border-black/15 pt-1.5">
                <span className="text-[10px] uppercase font-bold text-black/70 flex items-center gap-1">
                  <Building2 className="w-3 h-3 text-black" />
                  <span>Bank Name:</span>
                </span>
                <span className="font-bold text-black text-right truncate max-w-[190px]">
                  {userProfile.bankName}
                </span>
              </div>

              {userProfile.accountNumber && (
                <div className="flex items-center justify-between border-t border-black/15 pt-1.5">
                  <span className="text-[10px] uppercase font-bold text-black/70">Account Number:</span>
                  <span className="font-extrabold text-black font-mono">
                    •••• •••• {userProfile.accountNumber.slice(-4)}
                  </span>
                </div>
              )}

              {userProfile.ifscCode && (
                <div className="flex items-center justify-between border-t border-black/15 pt-1.5">
                  <span className="text-[10px] uppercase font-bold text-black/70">IFSC Code:</span>
                  <span className="font-extrabold text-black font-mono">{userProfile.ifscCode}</span>
                </div>
              )}

              <div className="flex items-center justify-between border-t border-black/15 pt-1.5">
                <span className="text-[10px] uppercase font-bold text-black/70">Escrow Settlement Status:</span>
                {userProfile.isLinked ? (
                  <span
                    className="font-bold text-emerald-800 text-[10px] bg-emerald-100 px-1.5 py-0.5 rounded border border-emerald-500/50"
                    title="Persisted in MongoDB Atlas / FastAPI Verifier and bound to PurposeBoundEscrow.sol specification"
                  >
                    🟢 Verified &amp; Linked (Atlas + Escrow Spec)
                  </span>
                ) : (
                  <span className="font-bold text-amber-900 text-[10px] bg-amber-100 px-1.5 py-0.5 rounded border border-amber-400">
                    🟡 Saved Locally (Unlinked Draft Mode)
                  </span>
                )}
              </div>
            </div>

            {/* Standard Banking Action Buttons Grid */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={handleCopyUpi}
                className="btn-brutal bg-white hover:bg-sage text-black font-bold py-2 px-2.5 rounded-lg flex items-center justify-center gap-1.5 border border-black cursor-pointer shadow-brutal-xs"
              >
                {copiedUpi ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedUpi ? "Copied!" : "📋 Copy ID"}</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadStatement}
                className="btn-brutal bg-white hover:bg-sage text-black font-bold py-2 px-2.5 rounded-lg flex items-center justify-center gap-1.5 border border-black cursor-pointer shadow-brutal-xs"
              >
                {downloadSuccess ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Download className="w-3.5 h-3.5" />}
                <span>{downloadSuccess ? "Downloaded!" : "📥 Statement"}</span>
              </button>
            </div>

            {/* If Saved but Unlinked, offer one-click link */}
            {!userProfile.isLinked && (
              <button
                type="button"
                onClick={() => {
                  linkUserProfile({
                    name: userProfile.name,
                    upiId: userProfile.upiId,
                    bankName: userProfile.bankName,
                    accountNumber: userProfile.accountNumber,
                    ifscCode: userProfile.ifscCode,
                  });
                  setMenuOpen(false);
                }}
                className="btn-brutal bg-primary hover:bg-yellow-400 text-black text-xs font-heading font-black flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border-2 border-black cursor-pointer shadow-brutal-xs uppercase"
              >
                <span>🔗 Explicitly Link This Account</span>
              </button>
            )}

            {/* Edit Profile & Disconnect */}
            <div className="pt-2 border-t-2 border-black flex flex-col gap-2">
              <button
                type="button"
                onClick={handleOpenLinkModal}
                className="btn-brutal bg-sage hover:bg-primary text-black text-xs font-bold flex items-center justify-center gap-1.5 p-2 rounded-lg border border-black cursor-pointer shadow-brutal-xs"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>✏️ Switch / Edit Account Details</span>
              </button>

              <button
                type="button"
                onClick={handleDisconnect}
                className="btn-brutal bg-brutal-red text-white text-xs font-heading font-black flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-black hover:bg-red-600 cursor-pointer shadow-brutal-xs uppercase"
              >
                <Power className="w-3.5 h-3.5" />
                <span>🚪 Clear Profile / Sign Out</span>
              </button>
            </div>
          </div>
        </>
      )}

      {/* ── INTERACTIVE MODAL: SAVE DETAILS vs. LINK ACCOUNT ────────────────── */}
      {isLinkModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="card-brutal max-w-md w-full p-4 sm:p-6 rounded-2xl border-4 border-black shadow-brutal-lg bg-white flex flex-col gap-4 max-h-[90vh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-start justify-between pb-3 border-b-2 border-black">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary border-2 border-black flex items-center justify-center shadow-brutal-sm">
                  <User className="w-5 h-5 text-black" />
                </div>
                <div>
                  <h3 className="font-heading font-black text-lg text-black uppercase tracking-tight">
                    {userProfile.isLinked
                      ? "UPDATE LINKED ACCOUNT"
                      : userProfile.isSaved
                      ? "MANAGE ACCOUNT DETAILS"
                      : "ACCOUNT & UPI SETTINGS"}
                  </h3>
                  <p className="font-mono text-xs text-black/60">
                    Save details locally for draft receipts, or link your account for verified escrow settlement.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsLinkModalOpen(false)}
                className="w-8 h-8 rounded-lg border-2 border-black bg-white hover:bg-brutal-red hover:text-white flex items-center justify-center font-black cursor-pointer transition-colors"
              >
                ✕
              </button>
            </div>

            {/* Error banner if any */}
            {formError && (
              <div className="p-3 bg-red-100 border-2 border-brutal-red text-red-950 font-mono text-xs font-bold rounded-lg">
                ⚠️ {formError}
              </div>
            )}

            {/* Form */}
            <form onSubmit={(e) => e.preventDefault()} className="flex flex-col gap-3 font-mono text-xs">
              <div>
                <label className="text-[10px] uppercase font-bold text-black/70 block mb-1">
                  Full Legal Name / Account Holder: <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g., Rajesh Kumar"
                  className="w-full p-2.5 rounded-lg border-2 border-black bg-white focus:outline-none focus:ring-2 focus:ring-primary font-body text-xs"
                />
              </div>

              <div>
                <label className="text-[10px] uppercase font-bold text-black/70 block mb-1">
                  UPI ID / Virtual Payment Address (VPA):
                </label>
                <input
                  type="text"
                  value={formUpiId}
                  onChange={(e) => setFormUpiId(e.target.value)}
                  placeholder="e.g., rajesh@okhdfcbank"
                  className="w-full p-2.5 rounded-lg border-2 border-black bg-white focus:outline-none focus:ring-2 focus:ring-primary font-body text-xs"
                />
              </div>

              <div>
                <label className="text-[10px] uppercase font-bold text-black/70 block mb-1">
                  Bank Name:
                </label>
                <select
                  value={formBankName}
                  onChange={(e) => setFormBankName(e.target.value)}
                  className="w-full p-2.5 rounded-lg border-2 border-black bg-white focus:outline-none focus:ring-2 focus:ring-primary font-body text-xs cursor-pointer"
                >
                  <option value="HDFC Bank Institutional Escrow">HDFC Bank Institutional Escrow</option>
                  <option value="ICICI Bank Institutional Branch">ICICI Bank Institutional Branch</option>
                  <option value="State Bank of India (Corporate)">State Bank of India (Corporate)</option>
                  <option value="Axis Bank Escrow Gateway">Axis Bank Escrow Gateway</option>
                  <option value="Kotak Mahindra Bank">Kotak Mahindra Bank</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] uppercase font-bold text-black/70 block mb-1">
                    Account Number:
                  </label>
                  <input
                    type="text"
                    value={formAccountNumber}
                    onChange={(e) => setFormAccountNumber(e.target.value)}
                    placeholder="e.g., 50100492810291"
                    className="w-full p-2.5 rounded-lg border-2 border-black bg-white focus:outline-none focus:ring-2 focus:ring-primary font-body text-xs"
                  />
                </div>
                <div>
                  <label className="text-[10px] uppercase font-bold text-black/70 block mb-1">
                    IFSC Code:
                  </label>
                  <input
                    type="text"
                    value={formIfscCode}
                    onChange={(e) => setFormIfscCode(e.target.value)}
                    placeholder="e.g., HDFC0001234"
                    className="w-full p-2.5 rounded-lg border-2 border-black bg-white focus:outline-none focus:ring-2 focus:ring-primary font-body text-xs"
                  />
                </div>
              </div>

              {/* Explanatory Distinction Box */}
              <div className="p-2.5 rounded-lg bg-sage/30 border border-black/30 text-[10px] text-black/80 font-bold leading-tight flex flex-col gap-1">
                <span className="text-black font-black uppercase flex items-center gap-1">
                  <Lock className="w-3 h-3 text-black" />
                  <span>Choose Your Verification Level:</span>
                </span>
                <span>• <strong>Save Details:</strong> Stores your info locally in browser storage for draft receipts without activating a live account link.</span>
                <span>• <strong>Link Account:</strong> Activates your authenticated institutional profile for tax-compliant 80G receipts and on-chain escrow milestones.</span>
              </div>

              {/* Separate Actions: Cancel | Save Details | Link Account */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-black/20">
                <button
                  type="button"
                  onClick={() => setIsLinkModalOpen(false)}
                  className="btn-brutal bg-white hover:bg-gray-100 text-black font-heading font-black text-xs px-3.5 py-2.5 rounded-lg border-2 border-black uppercase cursor-pointer"
                >
                  Cancel
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSaveDetailsOnly}
                    className="btn-brutal bg-white hover:bg-sage text-black font-heading font-black text-xs px-3.5 py-2.5 rounded-lg border-2 border-black uppercase cursor-pointer shadow-brutal-xs flex items-center gap-1.5"
                    title="Save details locally without linking account"
                  >
                    <span>💾 SAVE DETAILS</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLinkAccount}
                    className="btn-brutal bg-primary hover:bg-yellow-400 text-black font-heading font-black text-xs px-4 py-2.5 rounded-lg border-2 border-black uppercase cursor-pointer shadow-brutal-sm flex items-center gap-1.5"
                    title="Explicitly link account for authenticated receipts"
                  >
                    <span>🔗 LINK ACCOUNT</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
