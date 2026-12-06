"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useLedger } from "@/context/ledger-context";
import { formatInr } from "@/lib/currency";
import { VERIFIER_API_BASE } from "@/lib/api-sync";
import { ConnectWalletButton } from "@/components/ConnectWalletButton";
import {
  ShieldCheck,
  ShieldAlert,
  LogIn,
  LogOut,
  User,
  Bell,
  Lock,
  CheckCircle2,
  X,
  ArrowRight,
  ExternalLink,
  Menu,
  Settings,
  Landmark,
  FolderKanban,
  ChevronDown,
  ChevronRight,
  Activity,
  Check,
  CreditCard,
  QrCode,
  Building2,
  HeartHandshake,
  AlertCircle,
  RefreshCw,
  Home,
  Bookmark,
  LayoutDashboard,
  ReceiptText,
} from "lucide-react";

export function GlobalNavbar({ children }: { children?: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const ledger = useLedger();
  const { activeRole, apiSyncStatus, backendHealth } = ledger;

  const isAuth = pathname === "/auth" || pathname === "/login";

  // Navigation & Drawer State
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [projectsExpanded, setProjectsExpanded] = useState(true);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  // Hydrate persisted desktop sidebar collapsed preference
  useEffect(() => {
    try {
      const saved = localStorage.getItem("bhl_sidebar_collapsed");
      if (saved === "true") {
        setSidebarCollapsed(true);
      }
    } catch {}
  }, []);

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("bhl_sidebar_collapsed", String(next));
      } catch {}
      return next;
    });
  };

  // Notification Popover State
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  // Bank & UPI Modal Form State
  const [bankHolderName, setBankHolderName] = useState(ledger.userProfile.name || "Priya Sharma");
  const [bankUpiId, setBankUpiId] = useState(ledger.userProfile.upiId || "priya@okhdfcbank");
  const [bankName, setBankName] = useState(ledger.userProfile.bankName || "HDFC Bank Institutional Escrow");
  const [bankAccountNumber, setBankAccountNumber] = useState(ledger.userProfile.accountNumber || "50100482910245");
  const [bankIfsc, setBankIfsc] = useState(ledger.userProfile.ifscCode || "HDFC0001234");
  const [bankFeedback, setBankFeedback] = useState<string | null>(null);

  // Sync profile when opened
  useEffect(() => {
    if (ledger.userProfile) {
      if (ledger.userProfile.name) setBankHolderName(ledger.userProfile.name);
      if (ledger.userProfile.upiId) setBankUpiId(ledger.userProfile.upiId);
      if (ledger.userProfile.bankName) setBankName(ledger.userProfile.bankName);
      if (ledger.userProfile.accountNumber) setBankAccountNumber(ledger.userProfile.accountNumber);
      if (ledger.userProfile.ifscCode) setBankIfsc(ledger.userProfile.ifscCode);
    }
  }, [ledger.userProfile, ledger.isBankModalOpen]);

  // Close notifications popover on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setIsNotifOpen(false);
      }
    };
    if (isNotifOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isNotifOpen]);

  // Aggregate verified notifications
  const notifications = useMemo(() => {
    const list: {
      id: string;
      type: "WORK_PROOF" | "MALPRACTICE" | "RELEASE" | "DONATION" | "APPEAL";
      title: string;
      description: string;
      timestamp: string;
      trancheTag?: string;
      hash?: string;
      amountInr?: number;
      actionUrl?: string;
      isUnread: boolean;
      tenderId?: number;
      trancheId?: number;
      appealStatus?: string;
    }[] = [];

    // 1. Tranche donor work-proof notifications
    ledger.trancheNotifications.forEach((n) => {
      list.push({
        id: n.id,
        type: "WORK_PROOF",
        title: n.status === "PENDING_DONOR_ACK" ? "Work Proof Review Required" : "Tranche Work Released",
        description:
          n.status === "PENDING_DONOR_ACK"
            ? `${n.evidenceTitle || n.fileName || "Contractor Progress Proof"}: Completed work photos uploaded for review.`
            : `Release authorized for ${n.vendorName}.`,
        timestamp: n.timestamp || "Recently",
        trancheTag: `Tender #${n.tenderId} · Tranche #${n.trancheId}`,
        hash: n.proofHash,
        amountInr: n.claimedAmountInr || n.amountInr,
        actionUrl: "/projects",
        isUnread: !ledger.readNotificationIds.includes(n.id) && n.status === "PENDING_DONOR_ACK",
      });
    });

    // 2. Persisted FUND_BLOCKED, TRANCHE_APPEAL & APPEAL_RESOLVED notifications (MongoDB Atlas / local)
    ledger.fundBlockedNotifications.forEach((n) => {
      const liveAppeal = ledger.trancheAppeals?.[`${n.tenderId}-${n.trancheId}`];
      const effAppealStatus = liveAppeal?.status || n.appealStatus;
      if (n.type === "TRANCHE_APPEAL") {
        list.push({
          id: n.id,
          type: "APPEAL",
          title: `📩 NGO Appeal Submitted: Tranche #${n.trancheId} (${formatInr(n.amount)})`,
          description: `Appeal Reason: "${n.reason}"`,
          timestamp: n.timestamp || "Just now",
          trancheTag: `Tender #${n.tenderId} · Tranche #${n.trancheId} · ${
            effAppealStatus === "APPROVED_UNFROZEN"
              ? "UNFROZEN"
              : effAppealStatus === "REJECTED_KEEP_FROZEN"
              ? "REJECTED (FROZEN)"
              : "APPEAL SUBMITTED"
          }`,
          hash: n.hash,
          amountInr: n.amount,
          actionUrl: "/projects",
          isUnread: !n.read && !ledger.readNotificationIds.includes(n.id),
          tenderId: n.tenderId,
          trancheId: n.trancheId,
          appealStatus: effAppealStatus,
        });
      } else if (n.type === "APPEAL_RESOLVED") {
        list.push({
          id: n.id,
          type: effAppealStatus === "APPROVED_UNFROZEN" ? "RELEASE" : "MALPRACTICE",
          title:
            effAppealStatus === "APPROVED_UNFROZEN"
              ? `✅ Tranche #${n.trancheId} Unfrozen by Donor`
              : `❄️ Tranche #${n.trancheId} Remains Frozen`,
          description: n.reason,
          timestamp: n.timestamp || "Just now",
          trancheTag: `Tender #${n.tenderId} · Tranche #${n.trancheId}`,
          hash: n.hash,
          amountInr: n.amount,
          actionUrl: "/projects",
          isUnread: !n.read && !ledger.readNotificationIds.includes(n.id),
        });
      } else {
        list.push({
          id: n.id,
          type: "MALPRACTICE",
          title: `❄️ TRANCHE FROZEN: Tranche #${n.trancheId} Frozen (${formatInr(n.amount)})`,
          description: n.reason,
          timestamp: n.timestamp || "Just now",
          trancheTag: `Tender #${n.tenderId} · Tranche #${n.trancheId} · FROZEN`,
          hash: n.hash,
          amountInr: n.amount,
          actionUrl: "/projects",
          isUnread: !n.read && !ledger.readNotificationIds.includes(n.id),
          tenderId: n.tenderId,
          trancheId: n.trancheId,
        });
      }
    });

    // 2b. Active in-session malpractice alert (if not already represented by FUND_BLOCKED)
    if (
      ledger.malpracticeAlert &&
      !ledger.fundBlockedNotifications.some(
        (fn) =>
          fn.tenderId === ledger.malpracticeAlert?.tenderId &&
          fn.trancheId === ledger.malpracticeAlert?.trancheId &&
          fn.hash === ledger.malpracticeAlert?.attemptedHash
      )
    ) {
      list.push({
        id: ledger.malpracticeAlert.id || "notif-malpractice-001",
        type: "MALPRACTICE",
        title: `🚨 FUND_BLOCKED: Tranche #${ledger.malpracticeAlert.trancheId} (${formatInr(ledger.malpracticeAlert.claimedAmountInr)})`,
        description: ledger.malpracticeAlert.reason,
        timestamp: ledger.malpracticeAlert.blockedTimestamp || "Just now",
        trancheTag: `Tender #${ledger.malpracticeAlert.tenderId} · Tranche #${ledger.malpracticeAlert.trancheId}`,
        hash: ledger.malpracticeAlert.attemptedHash,
        amountInr: ledger.malpracticeAlert.claimedAmountInr,
        actionUrl: "/projects",
        isUnread: !ledger.readNotificationIds.includes(ledger.malpracticeAlert.id || "notif-malpractice-001"),
      });
    }

    // 3. Hash Ledger settled releases & events
    ledger.hashLedgerEntries.slice(0, 4).forEach((entry) => {
      const notifId = `notif-hl-${entry.id}`;
      if (!list.some((existing) => existing.hash === entry.hash)) {
        list.push({
          id: notifId,
          type:
            entry.type === "BLOCKED_MALPRACTICE"
              ? "MALPRACTICE"
              : entry.type === "TRANCHE_RELEASE"
              ? "RELEASE"
              : "DONATION",
          title: entry.title,
          description: entry.note || `${entry.counterparty} · ${entry.tenderLabel}`,
          timestamp: entry.timestamp,
          trancheTag: `${entry.tenderLabel} · ${entry.trancheLabel}`,
          hash: entry.hash,
          amountInr: entry.amountInr,
          actionUrl: "/flow-tracer",
          isUnread: !ledger.readNotificationIds.includes(notifId),
        });
      }
    });

    return list;
  }, [
    ledger.trancheNotifications,
    ledger.fundBlockedNotifications,
    ledger.trancheAppeals,
    ledger.malpracticeAlert,
    ledger.hashLedgerEntries,
    ledger.readNotificationIds,
  ]);

  const unreadCount = useMemo(() => {
    return notifications.filter((n) => n.isUnread).length;
  }, [notifications]);

  // Active navigation link checkers
  const isHomeActive = pathname === "/";
  const isProjectsActive = pathname?.startsWith("/projects") || pathname?.startsWith("/donate");
  const isWatchlistActive = pathname === "/watchlist";
  const isDashboardActive = pathname === "/dashboard";
  const isTxHistoryActive = pathname === "/transactions";
  const isFlowActive = pathname?.startsWith("/flow-tracer");
  const isAuditActive = pathname === "/audit" || pathname?.startsWith("/reconciliation");

  const handleSaveBankAndUpi = (e: React.FormEvent) => {
    e.preventDefault();
    ledger.linkUserProfile({
      name: bankHolderName,
      upiId: bankUpiId,
      bankName: bankName,
      accountNumber: bankAccountNumber,
      ifscCode: bankIfsc,
    });
    if (backendHealth.online && backendHealth.mongodbConnected) {
      setBankFeedback("✓ Bank Account & UPI VPA Linked & Synced to MongoDB Atlas!");
    } else if (backendHealth.online) {
      setBankFeedback("✓ Linked locally & in API memory (MongoDB Atlas disconnected).");
    } else {
      setBankFeedback("✓ Saved in browser only (Backend offline — not yet saved to MongoDB Atlas).");
    }
    setTimeout(() => {
      setBankFeedback(null);
      ledger.setIsBankModalOpen(false);
    }, 1500);
  };

  const handleUnlinkBank = () => {
    ledger.unlinkUserProfile();
    setBankFeedback("Account unlinked.");
    setTimeout(() => {
      setBankFeedback(null);
      ledger.setIsBankModalOpen(false);
    }, 800);
  };

  // Reusable Sidebar Content Component (supports expanded ~250px vs collapsed ~68px icon rail)
  const renderSidebarContent = (collapsed = false) => (
    <div className="flex flex-col justify-between h-full font-mono text-xs select-none">
      {/* Upper Navigation Cluster */}
      <div className={`flex flex-col ${collapsed ? "gap-2 items-center" : "gap-2.5"}`}>
        {/* Section Label (hidden when collapsed) */}
        {!collapsed && (
          <div className="px-2 pt-1">
            <span className="text-[10px] font-black uppercase text-black/50 tracking-wider">
              WORKSPACE NAVIGATION
            </span>
          </div>
        )}

        {/* 1. Home */}
        <Link
          href="/"
          onClick={() => setMobileMenuOpen(false)}
          title="Home"
          aria-label="Home"
          className={`flex items-center rounded-lg border-2 border-black font-heading font-black text-xs uppercase tracking-tight transition-all shadow-brutal-xs hover:translate-x-[1px] hover:translate-y-[1px] ${
            collapsed ? "w-11 h-11 justify-center p-0" : "w-full gap-2.5 px-3 py-2"
          } ${
            isHomeActive
              ? "bg-black text-white"
              : "bg-white text-black hover:bg-neutral-100"
          }`}
        >
          <Home className={`w-4 h-4 shrink-0 ${isHomeActive ? "text-primary" : "text-black"}`} />
          {!collapsed && <span className="truncate">HOME</span>}
        </Link>

        {/* 2. Projects & Funding Group */}
        <div className={`flex flex-col gap-1 ${collapsed ? "items-center" : "w-full"}`}>
          <div className={`flex items-center gap-1 ${collapsed ? "justify-center" : "w-full"}`}>
            <Link
              href="/projects"
              onClick={() => setMobileMenuOpen(false)}
              title="Projects & Funding"
              aria-label="Projects & Funding"
              className={`flex items-center rounded-lg border-2 border-black font-heading font-black text-xs uppercase tracking-tight transition-all shadow-brutal-xs hover:translate-x-[1px] hover:translate-y-[1px] ${
                collapsed ? "w-11 h-11 justify-center p-0" : "flex-1 gap-2.5 px-3 py-2"
              } ${
                isProjectsActive
                  ? "bg-black text-white"
                  : "bg-white text-black hover:bg-neutral-100"
              }`}
            >
              <FolderKanban className={`w-4 h-4 shrink-0 ${isProjectsActive ? "text-primary" : "text-black"}`} />
              {!collapsed && <span className="truncate">PROJECTS &amp; FUNDING</span>}
            </Link>
            {!collapsed && (
              <button
                type="button"
                onClick={() => setProjectsExpanded((prev) => !prev)}
                className="p-2 rounded-lg border-2 border-black bg-white hover:bg-neutral-100 shadow-brutal-2xs cursor-pointer shrink-0"
                title="Toggle Sub-Links"
                aria-label="Toggle Sub-Links"
              >
                {projectsExpanded ? <ChevronDown className="w-3.5 h-3.5 text-black" /> : <ChevronRight className="w-3.5 h-3.5 text-black" />}
              </button>
            )}
          </div>

          {/* Sub-links for Projects and Tenders (expanded mode only) */}
          {!collapsed && projectsExpanded && (
            <div className="flex flex-col gap-1 pl-3.5 border-l-2 border-black/20 ml-3 pt-1">
              <Link
                href="/projects#projects"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-md border border-black/20 hover:border-black font-mono text-[11px] font-bold text-black/80 hover:text-black hover:bg-neutral-50 transition-all"
              >
                <span className="w-2 h-2 rounded-full bg-emerald-500 border border-black shrink-0" />
                <span>Projects Overview</span>
              </Link>
              <Link
                href="/projects#tenders"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-md border border-black/20 hover:border-black font-mono text-[11px] font-bold text-black/80 hover:text-black hover:bg-neutral-50 transition-all"
              >
                <span className="w-2 h-2 rounded-full bg-primary border border-black shrink-0" />
                <span>Tenders Directory</span>
              </Link>
            </div>
          )}
        </div>

        {/* 3. Watchlist */}
        <Link
          href="/watchlist"
          onClick={() => setMobileMenuOpen(false)}
          title={`Watchlist (${ledger.watchlist.length})`}
          aria-label="Watchlist"
          className={`flex items-center rounded-lg border-2 border-black font-heading font-black text-xs uppercase tracking-tight transition-all shadow-brutal-xs hover:translate-x-[1px] hover:translate-y-[1px] ${
            collapsed ? "w-11 h-11 justify-center p-0" : "w-full justify-between gap-2 px-3 py-2"
          } ${
            isWatchlistActive
              ? "bg-black text-white"
              : "bg-white text-black hover:bg-neutral-100"
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Bookmark className={`w-4 h-4 shrink-0 ${isWatchlistActive ? "text-primary" : "text-emerald-700"}`} />
            {!collapsed && <span className="truncate">WATCHLIST</span>}
          </div>
          {!collapsed && ledger.watchlist.length > 0 && (
            <span
              className={`text-[9px] font-mono font-black px-1.5 py-0.5 rounded border border-black uppercase shrink-0 ${
                isWatchlistActive ? "bg-primary text-black" : "bg-neutral-200 text-black"
              }`}
            >
              {ledger.watchlist.length}
            </span>
          )}
        </Link>

        {/* 4. Dashboard */}
        <Link
          href="/dashboard"
          onClick={() => setMobileMenuOpen(false)}
          title={`Dashboard (${ledger.fundedProjects.length})`}
          aria-label="Dashboard"
          className={`flex items-center rounded-lg border-2 border-black font-heading font-black text-xs uppercase tracking-tight transition-all shadow-brutal-xs hover:translate-x-[1px] hover:translate-y-[1px] ${
            collapsed ? "w-11 h-11 justify-center p-0" : "w-full justify-between gap-2 px-3 py-2"
          } ${
            isDashboardActive
              ? "bg-black text-white"
              : "bg-white text-black hover:bg-neutral-100"
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <LayoutDashboard className={`w-4 h-4 shrink-0 ${isDashboardActive ? "text-primary" : "text-amber-700"}`} />
            {!collapsed && <span className="truncate">DASHBOARD</span>}
          </div>
          {!collapsed && ledger.fundedProjects.length > 0 && (
            <span
              className={`text-[9px] font-mono font-black px-1.5 py-0.5 rounded border border-black uppercase shrink-0 ${
                isDashboardActive ? "bg-primary text-black" : "bg-emerald-300 text-black"
              }`}
            >
              {ledger.fundedProjects.length}
            </span>
          )}
        </Link>

        {/* 5. Transaction History */}
        <Link
          href="/transactions"
          onClick={() => setMobileMenuOpen(false)}
          title="Transaction History"
          aria-label="Transaction History"
          className={`flex items-center rounded-lg border-2 border-black font-heading font-black text-xs uppercase tracking-tight transition-all shadow-brutal-xs hover:translate-x-[1px] hover:translate-y-[1px] ${
            collapsed ? "w-11 h-11 justify-center p-0" : "w-full gap-2.5 px-3 py-2"
          } ${
            isTxHistoryActive
              ? "bg-black text-white"
              : "bg-white text-black hover:bg-neutral-100"
          }`}
        >
          <ReceiptText className={`w-4 h-4 shrink-0 ${isTxHistoryActive ? "text-primary" : "text-black"}`} />
          {!collapsed && <span className="truncate">TRANSACTION HISTORY</span>}
        </Link>

        {/* 6. Live Fund Flow */}
        <Link
          href="/flow-tracer"
          onClick={() => setMobileMenuOpen(false)}
          title="Live Fund Flow"
          aria-label="Live Fund Flow"
          className={`flex items-center rounded-lg border-2 border-black font-heading font-black text-xs uppercase tracking-tight transition-all shadow-brutal-xs hover:translate-x-[1px] hover:translate-y-[1px] ${
            collapsed ? "w-11 h-11 justify-center p-0" : "w-full gap-2.5 px-3 py-2"
          } ${
            isFlowActive
              ? "bg-black text-white"
              : "bg-white text-black hover:bg-neutral-100"
          }`}
        >
          <Activity className={`w-4 h-4 shrink-0 ${isFlowActive ? "text-primary" : "text-black"}`} />
          {!collapsed && <span className="truncate">LIVE FUND FLOW</span>}
        </Link>

        {/* 7. Audit & Compliance */}
        <Link
          href="/audit"
          onClick={() => setMobileMenuOpen(false)}
          title="Audit & Compliance"
          aria-label="Audit & Compliance"
          className={`flex items-center rounded-lg border-2 border-black font-heading font-black text-xs uppercase tracking-tight transition-all shadow-brutal-xs hover:translate-x-[1px] hover:translate-y-[1px] ${
            collapsed ? "w-11 h-11 justify-center p-0" : "w-full gap-2.5 px-3 py-2"
          } ${
            isAuditActive
              ? "bg-black text-white"
              : "bg-white text-black hover:bg-neutral-100"
          }`}
        >
          <ShieldCheck className={`w-4 h-4 shrink-0 ${isAuditActive ? "text-primary" : "text-black"}`} />
          {!collapsed && <span className="truncate">AUDIT &amp; COMPLIANCE</span>}
        </Link>

        {/* 8. Link Bank & UPI */}
        <button
          type="button"
          onClick={() => {
            ledger.setIsBankModalOpen(true);
            setMobileMenuOpen(false);
          }}
          title={ledger.userProfile.isLinked || ledger.userProfile.isSaved ? "Bank & UPI Linked" : "Link Bank & UPI"}
          aria-label="Link Bank & UPI"
          className={`flex items-center rounded-lg border-2 border-black font-heading font-black text-xs uppercase tracking-tight bg-sage/30 hover:bg-sage text-black shadow-brutal-xs hover:translate-x-[1px] hover:translate-y-[1px] transition-all cursor-pointer ${
            collapsed ? "w-11 h-11 justify-center p-0" : "w-full justify-between gap-2 px-3 py-2 text-left"
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Landmark className="w-4 h-4 text-emerald-800 shrink-0" />
            {!collapsed && <span className="truncate">LINK BANK &amp; UPI</span>}
          </div>
          {!collapsed && (
            <span
              className={`text-[9px] font-mono font-black px-1.5 py-0.5 rounded border border-black uppercase shrink-0 ${
                ledger.userProfile.isLinked || ledger.userProfile.isSaved
                  ? "bg-emerald-400 text-black"
                  : "bg-neutral-200 text-black/70"
              }`}
            >
              {ledger.userProfile.isLinked || ledger.userProfile.isSaved ? "LINKED" : "SETUP"}
            </span>
          )}
        </button>
      </div>

      {/* Bottom Pinned Controls: Session (expanded only), Settings & Logout */}
      <div className={`pt-3 border-t-2 border-black flex flex-col gap-2 ${collapsed ? "items-center" : "w-full"}`}>
        {/* Compact Active Session Pill (hidden when collapsed, no DB ENGINE badge) */}
        {!collapsed && (
          <div className="p-2.5 rounded-lg border-2 border-black bg-neutral-100 flex flex-col gap-1 text-[10px] font-mono">
            {ledger.isAuthenticated && ledger.session ? (
              <>
                <div className="flex items-center justify-between">
                  <span className="font-bold text-black/60 uppercase">ACTIVE SESSION</span>
                  <span
                    className={`px-1.5 py-0.2 rounded border border-black font-black text-[9px] uppercase ${
                      ledger.session.role === "DONOR" ? "bg-emerald-200 text-emerald-950" : "bg-primary text-black"
                    }`}
                  >
                    {ledger.session.role}
                  </span>
                </div>
                <span className="font-black text-black truncate">{ledger.session.userId}</span>
              </>
            ) : (
              <div className="flex items-center justify-between">
                <span className="font-bold text-black/60 uppercase">SESSION</span>
                <span className="px-1.5 py-0.2 rounded border border-black font-black text-[9px] uppercase bg-white text-black/70">
                  GUEST
                </span>
              </div>
            )}
          </div>
        )}

        {/* Settings Action Button */}
        <button
          type="button"
          onClick={() => {
            ledger.setIsSettingsModalOpen(true);
            setMobileMenuOpen(false);
          }}
          title="Settings"
          aria-label="Settings"
          className={`flex items-center rounded-lg border-2 border-black font-heading font-black text-xs uppercase tracking-tight bg-white hover:bg-neutral-100 text-black shadow-brutal-xs hover:translate-x-[1px] hover:translate-y-[1px] transition-all cursor-pointer ${
            collapsed ? "w-11 h-11 justify-center p-0" : "w-full gap-2.5 px-3 py-2"
          }`}
        >
          <Settings className="w-4 h-4 text-black shrink-0" />
          {!collapsed && <span>SETTINGS</span>}
        </button>

        {/* Logout / Login Action Button */}
        {ledger.isAuthenticated ? (
          <button
            type="button"
            onClick={() => {
              ledger.logout();
              setMobileMenuOpen(false);
              router.push("/auth");
            }}
            title="Logout"
            aria-label="Logout"
            className={`flex items-center rounded-lg border-2 border-black font-heading font-black text-xs uppercase tracking-tight bg-red-100 hover:bg-red-200 text-red-950 shadow-brutal-xs hover:translate-x-[1px] hover:translate-y-[1px] transition-all cursor-pointer ${
              collapsed ? "w-11 h-11 justify-center p-0" : "w-full gap-2.5 px-3 py-2"
            }`}
          >
            <LogOut className="w-4 h-4 text-red-700 shrink-0" />
            {!collapsed && <span>LOGOUT</span>}
          </button>
        ) : (
          <Link
            href="/auth"
            onClick={() => setMobileMenuOpen(false)}
            title="Login / Signup"
            aria-label="Login / Signup"
            className={`flex items-center rounded-lg border-2 border-black font-heading font-black text-xs uppercase tracking-tight bg-black text-white hover:bg-neutral-800 shadow-brutal-xs hover:translate-x-[1px] hover:translate-y-[1px] transition-all justify-center ${
              collapsed ? "w-11 h-11 p-0" : "w-full gap-2.5 px-3 py-2 text-center"
            }`}
          >
            <LogIn className="w-4 h-4 text-primary shrink-0" />
            {!collapsed && <span>LOGIN / SIGNUP</span>}
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col w-full max-w-full overflow-x-clip">
      {/* ── Top Bar Header (Hidden on /auth for Minimal Logo Header) ── */}
      {!isAuth && (
        <header className="sticky top-0 z-40 w-full bg-primary border-b-2 border-black">
        <div className="w-full px-4 sm:px-6 lg:px-8 py-2 sm:py-2.5">
          <div className="flex items-center justify-between gap-2 md:gap-4 flex-wrap sm:flex-nowrap w-full">
            
            {/* Left: Sidebar Toggle + Mobile Drawer Trigger + Brand Logo & Title */}
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 shrink">
              {/* Mobile Menu Hamburger (Visible on small screens) */}
              {!isAuth && (
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen((prev) => !prev)}
                  className="md:hidden min-h-[40px] min-w-[40px] p-2 rounded-lg border-2 border-black bg-white hover:bg-neutral-100 shadow-brutal-xs flex items-center justify-center cursor-pointer shrink-0"
                  title="Toggle Navigation Menu"
                  aria-label="Toggle Navigation Menu"
                >
                  {mobileMenuOpen ? <X className="w-4 h-4 text-black" /> : <Menu className="w-4 h-4 text-black" />}
                </button>
              )}

              {/* Desktop Collapsible Sidebar Toggle (≡) */}
              {!isAuth && (
                <button
                  type="button"
                  onClick={toggleSidebarCollapsed}
                  className="hidden md:flex min-h-[38px] min-w-[38px] p-2 rounded-lg border-2 border-black bg-white hover:bg-neutral-100 shadow-brutal-xs items-center justify-center cursor-pointer shrink-0 hover:translate-x-[1px] hover:translate-y-[1px] transition-all"
                  title={sidebarCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
                  aria-label="Toggle Sidebar"
                  aria-expanded={!sidebarCollapsed}
                >
                  <Menu className="w-4 h-4 text-black" />
                </button>
              )}

              {/* Aperture / Escrow Glyph */}
              <div className="hidden sm:flex w-9 h-9 bg-primary border-2 border-black rounded-lg items-center justify-center shadow-brutal-sm shrink-0">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                  <circle cx="12" cy="12" r="8" stroke="#000000" strokeWidth="2.5" />
                  <circle cx="12" cy="12" r="3" fill="#000000" />
                  <path d="M12 2V6M12 18V22M2 12H6M18 12H22" stroke="#000000" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </div>

              <Link
                href="/"
                className="bg-white border-2 border-black px-2 sm:px-3 py-1.5 rounded-lg shadow-brutal-sm flex items-center gap-1.5 sm:gap-2 hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-none transition-all min-w-0"
              >
                <span className="font-heading font-black text-xs sm:text-base tracking-tight text-black whitespace-nowrap truncate">
                  BLACK HOLE LEDGER
                </span>
                <span className="hidden sm:inline-block bg-charcoal text-primary text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border border-black uppercase shrink-0">
                  ESCROW
                </span>
              </Link>
            </div>

            {/* Right Identity Badge, Wallet, & Notifications */}
            <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap justify-end shrink-0">
              {/* Locked User Identity Badge */}
              {ledger.isAuthenticated && ledger.session ? (
                <div
                  className={`hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg border-2 border-black font-heading font-black text-xs uppercase tracking-tight shadow-brutal-sm ${
                    ledger.session.role === "DONOR"
                      ? "bg-white text-black"
                      : "bg-charcoal text-white"
                  }`}
                  title={`Session locked to ${ledger.session.role} mode.`}
                >
                  <span
                    className={`w-2 h-2 rounded-full border border-black shrink-0 ${
                      ledger.session.role === "DONOR" ? "bg-emerald-500" : "bg-primary animate-pulse"
                    }`}
                  />
                  <div className="flex flex-col text-left leading-none">
                    <span className={`text-[8px] font-mono font-bold uppercase ${
                      ledger.session.role === "DONOR" ? "text-black/60" : "text-white/60"
                    }`}>
                      {ledger.session.userId}
                    </span>
                    <span className="text-[11px] font-black">
                      {ledger.session.role === "DONOR" ? "DONOR (LOCKED)" : "NGO (LOCKED)"}
                    </span>
                  </div>
                </div>
              ) : null}

              {/* Connect Wallet Tactile Button */}
              <ConnectWalletButton />

              {/* Notification Bell Icon & Popover */}
              <div className="relative" ref={notifRef}>
                <button
                  type="button"
                  onClick={() => setIsNotifOpen((prev) => !prev)}
                  className={`relative p-2 rounded-lg border-2 border-black font-heading font-black transition-all cursor-pointer shadow-brutal-sm hover:translate-x-[1px] hover:translate-y-[1px] flex items-center justify-center ${
                    isNotifOpen
                      ? "bg-black text-white shadow-none"
                      : "bg-white text-black hover:bg-neutral-100"
                  }`}
                  title={ledger.isUserVerified ? `Notifications (${unreadCount} unread)` : "Notifications (Verification Required)"}
                  aria-label="Notifications"
                >
                  <Bell className={`w-4 h-4 ${isNotifOpen ? "text-primary" : "text-black"}`} />
                  {ledger.isUserVerified && unreadCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 bg-red-600 text-white font-mono text-[9px] font-black w-4 h-4 rounded-full border border-black flex items-center justify-center animate-bounce shadow-brutal-2xs">
                      {unreadCount}
                    </span>
                  )}
                  {!ledger.isUserVerified && (
                    <span
                      className="absolute -top-1 -right-1 bg-amber-400 text-black font-mono text-[8px] font-black w-3.5 h-3.5 rounded-full border border-black flex items-center justify-center shadow-brutal-2xs"
                      title="Verification Required"
                    >
                      !
                    </span>
                  )}
                </button>

                {/* Notification Dropdown Popover */}
                {isNotifOpen && (
                  <div className="fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 top-14 sm:top-full mt-1 sm:mt-2 w-auto sm:w-96 bg-white border-2 border-black rounded-xl shadow-brutal-lg z-50 overflow-hidden font-mono text-xs animate-in fade-in zoom-in-95 duration-150">
                    <div className="p-3 bg-neutral-900 text-white flex items-center justify-between border-b-2 border-black">
                      <div className="flex items-center gap-2">
                        <Bell className="w-4 h-4 text-primary" />
                        <span className="font-heading font-black text-xs uppercase tracking-tight">
                          {ledger.isUserVerified
                            ? `NOTIFICATIONS (${notifications.length})`
                            : "RESTRICTED AUDIT FEED"}
                        </span>
                      </div>
                      {ledger.isUserVerified && unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={ledger.markAllNotificationsRead}
                          className="text-[10px] text-primary hover:underline cursor-pointer"
                        >
                          Mark all read
                        </button>
                      )}
                    </div>

                    {!ledger.isUserVerified ? (
                      <div className="p-4 bg-amber-50 flex flex-col gap-3">
                        <div className="flex items-start gap-2.5">
                          <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                          <div>
                            <h4 className="font-heading font-black text-xs text-amber-950 uppercase">
                              Verification Required
                            </h4>
                            <p className="text-[11px] text-amber-900 mt-1 leading-relaxed">
                              Detailed tranche evidence, donor alerts, and release sign-offs are restricted to verified contributors.
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            ledger.setIsUserVerified(true);
                            setIsNotifOpen(false);
                          }}
                          className="btn-brutal w-full py-2 px-3 rounded-lg border-2 border-black bg-primary text-black font-heading font-black text-xs uppercase tracking-tight hover:bg-black hover:text-white transition-all shadow-brutal-xs"
                        >
                          Verify Account &amp; Unlock Feed
                        </button>
                      </div>
                    ) : (
                      <div className="max-h-[380px] overflow-y-auto divide-y-2 divide-neutral-200">
                        {notifications.length === 0 ? (
                          <div className="p-6 text-center text-black/60 font-body">
                            No active notifications. Escrow pipeline operating normally.
                          </div>
                        ) : (
                          notifications.map((item) => (
                            <div
                              key={item.id}
                              onClick={() => {
                                ledger.markNotificationRead(item.id);
                                if (item.actionUrl) {
                                  setIsNotifOpen(false);
                                  router.push(item.actionUrl);
                                }
                              }}
                              className={`p-3 flex flex-col gap-1.5 hover:bg-neutral-50 transition-all cursor-pointer ${
                                item.isUnread ? "bg-amber-50/60" : "bg-white"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5">
                                  {item.isUnread && (
                                    <span className="w-2 h-2 rounded-full bg-red-600 shrink-0" title="Unread" />
                                  )}
                                  <span
                                    className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border border-black uppercase ${
                                      item.type === "MALPRACTICE"
                                        ? "bg-red-600 text-white"
                                        : item.type === "APPEAL"
                                        ? "bg-amber-300 text-black"
                                        : item.type === "WORK_PROOF"
                                        ? "bg-primary text-black"
                                        : "bg-emerald-200 text-emerald-950"
                                    }`}
                                  >
                                    {item.type === "MALPRACTICE"
                                      ? "FROZEN"
                                      : item.type === "APPEAL"
                                      ? "APPEAL"
                                      : item.type === "WORK_PROOF"
                                      ? "ACTION REQ"
                                      : "RELEASED"}
                                  </span>
                                  {item.trancheTag && (
                                    <span className="text-[10px] font-bold text-black/70 truncate max-w-[170px]">
                                      {item.trancheTag}
                                    </span>
                                  )}
                                </div>
                                <span className="text-[9px] text-black/50 font-mono shrink-0">
                                  {item.timestamp}
                                </span>
                              </div>

                              <h4 className="font-heading font-black text-xs text-black leading-tight pt-0.5">
                                {item.title}
                              </h4>
                              <p className="font-body text-[11px] text-black/80 line-clamp-2 leading-relaxed">
                                {item.description}
                              </p>
                              {item.amountInr && (
                                <div className="pt-1 text-[10px] font-black text-black">
                                  ₹{item.amountInr.toLocaleString("en-IN")}
                                </div>
                              )}
                              {item.type === "APPEAL" &&
                                ledger.isDonorView &&
                                (item.appealStatus === "APPEAL_PENDING" || item.appealStatus === "PENDING_DONOR_REVIEW") &&
                                item.tenderId !== undefined &&
                                item.trancheId !== undefined && (
                                  <div
                                    className="flex items-center gap-1.5 pt-1.5"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => {
                                        void ledger.resolveTrancheAppeal({
                                          tenderId: item.tenderId!,
                                          trancheId: item.trancheId!,
                                          decision: "APPROVE",
                                        });
                                      }}
                                      className="px-2 py-1 rounded border border-black bg-emerald-400 hover:bg-emerald-300 text-black font-heading font-black text-[9px] uppercase cursor-pointer"
                                    >
                                      Approve &amp; Unfreeze
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        void ledger.resolveTrancheAppeal({
                                          tenderId: item.tenderId!,
                                          trancheId: item.trancheId!,
                                          decision: "REJECT",
                                        });
                                      }}
                                      className="px-2 py-1 rounded border border-black bg-red-600 hover:bg-red-500 text-white font-heading font-black text-[9px] uppercase cursor-pointer"
                                    >
                                      Keep Blocked
                                    </button>
                                  </div>
                                )}
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Login / Signup Action if Unauthenticated */}
              {!ledger.isAuthenticated && (
                <Link
                  href="/auth"
                  className={`flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 min-h-[38px] rounded-lg border-2 border-black font-heading font-black text-[11px] sm:text-xs uppercase tracking-tight shadow-brutal-sm hover:translate-x-[1px] hover:translate-y-[1px] transition-all cursor-pointer whitespace-nowrap ${
                    isAuth ? "bg-black text-white shadow-none" : "bg-white text-black hover:bg-neutral-100"
                  }`}
                  title="Log In or Create an Account"
                >
                  <LogIn className="w-3.5 h-3.5 shrink-0" />
                  <span className="sm:hidden">LOGIN</span>
                  <span className="hidden sm:inline">LOGIN / SIGNUP</span>
                </Link>
              )}
            </div>

          </div>
        </div>
        </header>
      )}

      {/* ── Main Workspace Architecture: Left Sidebar + Content Area ── */}
      <div className="flex-1 flex w-full">
        {/* Desktop Left-Hand Navigation Sidebar (Expanded ~250px vs Collapsed ~68px icon rail) */}
        {!isAuth && (
          <aside
            className={`bg-white border-r-2 border-black hidden md:flex flex-col shrink-0 h-[calc(100vh-57px)] sticky top-[57px] z-30 justify-between select-none shadow-brutal-sm overflow-y-auto transition-all duration-200 ${
              sidebarCollapsed ? "w-[68px] p-2 items-center" : "w-[250px] p-3.5"
            }`}
          >
            {renderSidebarContent(sidebarCollapsed)}
          </aside>
        )}

        {/* Main Content Area */}
        <div className="flex-1 min-w-0 w-full flex flex-col">
          {children}
        </div>
      </div>

      {/* ── Mobile Sidebar Drawer Overlay ───────────────────────── */}
      {mobileMenuOpen && !isAuth && (
        <div className="fixed inset-0 z-50 md:hidden flex animate-in fade-in duration-150">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-white border-r-2 border-black z-50 p-4 flex flex-col justify-between h-full overflow-y-auto shadow-brutal-lg">
            <div className="flex items-center justify-between pb-3 border-b-2 border-black mb-3">
              <span className="font-heading font-black text-sm uppercase">MENU NAVIGATION</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1 rounded-lg border-2 border-black bg-neutral-100 hover:bg-neutral-200 cursor-pointer"
              >
                <X className="w-4 h-4 text-black" />
              </button>
            </div>
            {renderSidebarContent(false)}
          </aside>
        </div>
      )}

      {/* ── Link Bank & UPI Modal ───────────────────────────────── */}
      {ledger.isBankModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4 backdrop-blur-xs animate-in fade-in duration-150 font-mono text-xs">
          <div className="w-full max-w-lg bg-white border-2 border-black rounded-2xl shadow-brutal p-4 sm:p-6 flex flex-col gap-4 sm:gap-5 max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-start justify-between pb-3 border-b-2 border-black">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-emerald-100 rounded-lg border-2 border-black">
                  <Landmark className="w-5 h-5 text-emerald-800" />
                </div>
                <div>
                  <h3 className="font-heading font-black text-base uppercase text-black">
                    LINK BANK &amp; UPI ACCOUNT
                  </h3>
                  <p className="text-[11px] text-black/60 font-medium">
                    Verified settlement gateway for direct fiat releases &amp; 80G tax receipts.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => ledger.setIsBankModalOpen(false)}
                className="p-1.5 rounded-lg border-2 border-black bg-white hover:bg-neutral-100 cursor-pointer"
              >
                <X className="w-4 h-4 text-black" />
              </button>
            </div>

            {/* Bank Form */}
            <form onSubmit={handleSaveBankAndUpi} className="flex flex-col gap-3.5">
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-black uppercase text-black/80">
                  Account Holder / Entity Name:
                </label>
                <input
                  type="text"
                  required
                  value={bankHolderName}
                  onChange={(e) => setBankHolderName(e.target.value)}
                  placeholder="e.g. Priya Sharma or Vidarbha Trust"
                  className="input-brutal font-semibold text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-black uppercase text-black/80 flex items-center gap-1">
                    <QrCode className="w-3.5 h-3.5 text-black" />
                    <span>UPI VPA / Handle:</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={bankUpiId}
                    onChange={(e) => setBankUpiId(e.target.value)}
                    placeholder="e.g. name@okhdfcbank"
                    className="input-brutal font-semibold text-xs"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-black uppercase text-black/80 flex items-center gap-1">
                    <Building2 className="w-3.5 h-3.5 text-black" />
                    <span>Bank Name:</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="HDFC Bank / SBI / ICICI"
                    className="input-brutal font-semibold text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-black uppercase text-black/80 flex items-center gap-1">
                    <CreditCard className="w-3.5 h-3.5 text-black" />
                    <span>Account Number:</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={bankAccountNumber}
                    onChange={(e) => setBankAccountNumber(e.target.value)}
                    placeholder="50100482910245"
                    className="input-brutal font-mono text-xs"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-black uppercase text-black/80">
                    IFSC Code:
                  </label>
                  <input
                    type="text"
                    required
                    value={bankIfsc}
                    onChange={(e) => setBankIfsc(e.target.value.toUpperCase())}
                    placeholder="HDFC0001234"
                    className="input-brutal font-mono text-xs uppercase"
                  />
                </div>
              </div>

              {/* Status pill */}
              <div className="p-3 rounded-xl border-2 border-black bg-neutral-50 flex items-center justify-between text-[11px]">
                <span className="font-bold text-black/70">Gateway Verification:</span>
                <span className="bg-emerald-100 text-emerald-950 font-black px-2 py-0.5 rounded border border-black uppercase text-[10px]">
                  ✓ NPCI / IMPS Relayer Connected
                </span>
              </div>

              {bankFeedback && (
                <div className="p-2.5 rounded-lg border-2 border-emerald-600 bg-emerald-50 text-emerald-950 font-bold text-xs">
                  {bankFeedback}
                </div>
              )}

              {/* Modal Actions */}
              <div className="flex items-center justify-between gap-3 pt-2">
                {ledger.userProfile.isLinked || ledger.userProfile.isSaved ? (
                  <button
                    type="button"
                    onClick={handleUnlinkBank}
                    className="btn-brutal px-3 py-2 rounded-lg border-2 border-black bg-red-100 hover:bg-red-200 text-red-950 font-heading font-black text-xs uppercase cursor-pointer"
                  >
                    Unlink
                  </button>
                ) : <div />}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => ledger.setIsBankModalOpen(false)}
                    className="btn-brutal px-3 py-2 rounded-lg border-2 border-black bg-neutral-100 hover:bg-neutral-200 font-heading font-black text-xs uppercase cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn-brutal px-4 py-2 rounded-lg border-2 border-black bg-primary hover:bg-primary-hover text-black font-heading font-black text-xs uppercase shadow-brutal-xs cursor-pointer"
                  >
                    Save &amp; Link Account
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Settings Drawer / Modal ─────────────────────────────── */}
      {ledger.isSettingsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-in fade-in duration-150 font-mono text-xs">
          <div className="w-full max-w-lg bg-white border-2 border-black rounded-2xl shadow-brutal p-6 flex flex-col gap-5 max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-start justify-between pb-3 border-b-2 border-black">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-primary rounded-lg border-2 border-black">
                  <Settings className="w-5 h-5 text-black" />
                </div>
                <div>
                  <h3 className="font-heading font-black text-base uppercase text-black">
                    WORKSPACE SETTINGS
                  </h3>
                  <p className="text-[11px] text-black/60 font-medium">
                    Active session identity, currency standards &amp; relayer parameters.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => ledger.setIsSettingsModalOpen(false)}
                className="p-1.5 rounded-lg border-2 border-black bg-white hover:bg-neutral-100 cursor-pointer"
              >
                <X className="w-4 h-4 text-black" />
              </button>
            </div>

            {/* Section 1: Active Session Identity */}
            <div className="flex flex-col gap-2 p-3.5 rounded-xl border-2 border-black bg-neutral-50">
              <span className="font-heading font-black text-xs uppercase text-black">
                1. SESSION IDENTITY &amp; ACCESS
              </span>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-black/60">User ID / Identifier:</span>
                <span className="font-black text-black">{ledger.session?.userId || "USR-DONOR-8821"}</span>
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-black/60">Verified Email:</span>
                <span className="font-semibold text-black">{ledger.session?.email || "donor@blackholeledger.org"}</span>
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-black/60">Locked Session Mode:</span>
                <span className={`px-2 py-0.5 rounded border border-black font-black uppercase text-[10px] ${
                  (ledger.session?.role || activeRole) === "DONOR" ? "bg-emerald-200 text-emerald-950" : "bg-primary text-black"
                }`}>
                  {(ledger.session?.role || activeRole) === "DONOR" ? "DONOR VIEW (LOCKED)" : "NGO OPERATIONS (LOCKED)"}
                </span>
              </div>
            </div>

            {/* Section 2: Currency & Governance Standard */}
            <div className="flex flex-col gap-2 p-3.5 rounded-xl border-2 border-black bg-neutral-50">
              <span className="font-heading font-black text-xs uppercase text-black">
                2. CURRENCY &amp; FISCAL GOVERNANCE
              </span>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-black/60">Display Currency:</span>
                <span className="font-black text-black bg-primary px-1.5 py-0.5 rounded border border-black">
                  ₹ INR (Indian Rupee Standard)
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-black/60">Escrow Exchange Multiplier:</span>
                <span className="font-black text-black">1 ETH = ₹2,69,280</span>
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-black/60">Total Budget Target Cap:</span>
                <span className="font-black text-black">₹1,34,64,000 (100% Bound)</span>
              </div>
            </div>

            {/* Section 3: Escrow Contract Spec & Signer Quorum */}
            <div className="flex flex-col gap-2 p-3.5 rounded-xl border-2 border-black bg-neutral-50">
              <span className="font-heading font-black text-xs uppercase text-black">
                3. HYBRID ESCROW ARCHITECTURE &amp; QUORUM
              </span>
              <div className="flex items-center justify-between text-[11px] gap-2">
                <span className="text-black/60 shrink-0">Contract Blueprint:</span>
                <span className="font-bold text-black text-right">PurposeBoundEscrow.sol (Testnet-Ready)</span>
              </div>
              <div className="flex items-center justify-between text-[11px] gap-2">
                <span className="text-black/60 shrink-0">Proof &amp; Role Gate:</span>
                <span className="font-bold text-black text-right">FastAPI Verifier + SHA-256 / bytes32</span>
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-black/60">Verification Status:</span>
                <button
                  type="button"
                  onClick={ledger.toggleUserVerification}
                  className={`px-2 py-0.5 rounded border border-black font-black uppercase text-[10px] cursor-pointer ${
                    ledger.isUserVerified ? "bg-emerald-300 text-emerald-950" : "bg-amber-300 text-amber-950"
                  }`}
                  title="Click to toggle simulated verification"
                >
                  {ledger.isUserVerified ? "✓ Entity Verified" : "⚠ Simulated Unverified"}
                </button>
              </div>
            </div>

            {/* Section 4: Database & Persistence Engine */}
            <div className="flex flex-col gap-2 p-3.5 rounded-xl border-2 border-black bg-neutral-50">
              <div className="flex items-center justify-between gap-2">
                <span className="font-heading font-black text-xs uppercase text-black">
                  4. DATABASE &amp; PERSISTENCE ENGINE
                </span>
                <button
                  type="button"
                  onClick={() => ledger.retryBackendSync()}
                  className="px-2 py-0.5 rounded border border-black bg-white hover:bg-neutral-100 font-mono text-[9px] font-black uppercase flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className={`w-2.5 h-2.5 ${apiSyncStatus.isWaking ? "animate-spin" : ""}`} />
                  <span>SYNC</span>
                </button>
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="text-black/60 shrink-0">Verifier API URL:</span>
                <span className="font-mono font-bold text-black truncate text-right" title={VERIFIER_API_BASE}>
                  {VERIFIER_API_BASE}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="text-black/60 shrink-0">Cluster Target:</span>
                <span className="font-mono font-bold text-black text-right">
                  {apiSyncStatus.isWaking || apiSyncStatus.mode === "checking"
                    ? "Waking Cloud DB..."
                    : backendHealth.online && backendHealth.mongodbConnected
                    ? "MongoDB Atlas (Blackholeledger)"
                    : backendHealth.online
                    ? "In-Memory Fallback (Atlas Disconnected)"
                    : "Offline (Browser Local Storage Only)"}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-black/60">Target Database:</span>
                <span className="font-mono font-bold text-black">
                  {backendHealth.dbName || "black_hole_ledger"}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-black/60">Engine Status:</span>
                <span
                  className={`px-2 py-0.5 rounded border border-black font-mono text-[9px] font-black uppercase ${
                    apiSyncStatus.isWaking || apiSyncStatus.mode === "checking"
                      ? "bg-amber-300 text-black animate-pulse"
                      : backendHealth.online && backendHealth.mongodbConnected
                      ? "bg-emerald-300 text-emerald-950"
                      : backendHealth.online
                      ? "bg-amber-200 text-amber-950"
                      : "bg-rose-200 text-rose-950"
                  }`}
                >
                  {apiSyncStatus.isWaking || apiSyncStatus.mode === "checking"
                    ? "⏳ WAKING CLOUD DB..."
                    : backendHealth.online && backendHealth.mongodbConnected
                    ? "● MONGODB ATLAS"
                    : backendHealth.online
                    ? "● IN-MEMORY FALLBACK"
                    : "● OFFLINE (LOCAL)"}
                </span>
              </div>
            </div>

            {/* Settings Modal Actions */}
            <div className="flex items-center justify-between gap-3 pt-2 border-t-2 border-black">
              {ledger.isAuthenticated && (
                <button
                  type="button"
                  onClick={() => {
                    ledger.logout();
                    ledger.setIsSettingsModalOpen(false);
                    router.push("/auth");
                  }}
                  className="btn-brutal px-3.5 py-2 rounded-lg border-2 border-black bg-red-100 hover:bg-red-200 text-red-950 font-heading font-black text-xs uppercase flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5 text-red-700" />
                  <span>LOGOUT</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => ledger.setIsSettingsModalOpen(false)}
                className="btn-brutal ml-auto px-4 py-2 rounded-lg border-2 border-black bg-black text-white hover:bg-neutral-800 font-heading font-black text-xs uppercase shadow-brutal-xs cursor-pointer"
              >
                Close Settings
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
