"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useLedger } from "@/context/ledger-context";
import { useEscrowContract } from "@/lib/contracts/useEscrowContract";
import { ethToInr } from "@/lib/currency";
import { ConnectWalletButton } from "@/components/ConnectWalletButton";
import { ShieldCheck, ShieldAlert } from "lucide-react";

export function GlobalNavbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);
  const ledger = useLedger();
  const { activeRole, toggleRole } = ledger;
  const { vaultBalanceEth, isFrozen } = useEscrowContract();

  useEffect(() => {
    let isMounted = true;
    const checkState = async () => {
      try {
        const res = await fetch("http://127.0.0.1:8000/api/health", {
          signal: AbortSignal.timeout(2000),
        });
        if (isMounted) setApiOnline(res.ok);
      } catch {
        if (isMounted) setApiOnline(false);
      }
    };
    checkState();
    const interval = setInterval(checkState, 10000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, []);

  // Exactly 3 Primary Navigation Views (Production-Ready)
  const navLinks = [
    { href: "/projects", label: "PROJECTS & FUNDING" },
    { href: "/flow-tracer", label: "LIVE FUND FLOW" },
    { href: "/reconciliation", label: "AUDIT & COMPLIANCE" },
  ];

  return (
    <header className="sticky top-0 z-50 w-full bg-primary border-b-2 border-black">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-2.5">
        <div className="flex items-center justify-between gap-2 md:gap-4 flex-nowrap w-full">
          
          {/* Brand Logo & Title */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Aperture / Escrow Glyph */}
            <div className="w-9 h-9 bg-primary border-2 border-black rounded-lg flex items-center justify-center shadow-brutal-sm">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="12" r="8" stroke="#000000" strokeWidth="2.5" />
                <circle cx="12" cy="12" r="3" fill="#000000" />
                <path d="M12 2V6M12 18V22M2 12H6M18 12H22" stroke="#000000" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </div>

            <Link
              href="/projects"
              className="bg-white border-2 border-black px-3 py-1.5 rounded-lg shadow-brutal-sm flex items-center gap-2 hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-none transition-all"
            >
              <span className="font-heading font-black text-sm sm:text-base tracking-tight text-black whitespace-nowrap">
                BLACK HOLE LEDGER
              </span>
              <span className="bg-charcoal text-primary text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border border-black uppercase">
                ESCROW
              </span>
            </Link>
          </div>

          {/* Exactly 3 Primary Navigation Links Bar on Single Horizontal Line */}
          <nav className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto py-1 no-scrollbar shrink-0">
            {navLinks.map((link) => {
              const isActive =
                link.href === "/projects"
                  ? pathname === "/" || pathname?.startsWith("/projects") || pathname?.startsWith("/donate")
                  : pathname?.startsWith(link.href) || (link.href === "/reconciliation" && pathname?.startsWith("/audit"));

              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`text-xs font-heading font-extrabold tracking-tight px-3.5 py-1.5 rounded-lg border-2 border-black transition-all whitespace-nowrap ${
                    isActive
                      ? "bg-white text-black shadow-brutal"
                      : "bg-transparent text-charcoal hover:bg-white/80 hover:shadow-brutal-sm hover:translate-x-[1px] hover:translate-y-[1px]"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>

          {/* Right Status Pill, Role Switcher & Connect Wallet */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Global Role Switcher Toggle */}
            <button
              onClick={toggleRole}
              title={`Active Mode: ${activeRole === "DONOR" ? "Public Donor" : "NGO Operations"}. Click to switch role.`}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border-2 border-black font-heading font-black text-xs uppercase tracking-tight shadow-brutal-sm hover:translate-x-[1px] hover:translate-y-[1px] transition-all cursor-pointer ${
                activeRole === "DONOR"
                  ? "bg-white text-black hover:bg-sage/40"
                  : "bg-charcoal text-white hover:bg-black"
              }`}
            >
              <span
                className={`w-2.5 h-2.5 rounded-full border border-black shrink-0 ${
                  activeRole === "DONOR" ? "bg-emerald-500" : "bg-primary animate-pulse"
                }`}
              />
              <div className="flex flex-col text-left leading-none">
                <span className={`text-[8px] font-mono font-bold uppercase ${
                  activeRole === "DONOR" ? "text-black/60" : "text-white/60"
                }`}>
                  {activeRole === "DONOR" ? "VIEW:" : "PORTAL:"}
                </span>
                <span className="text-xs font-black">
                  {activeRole === "DONOR" ? "DONOR" : "NGO"}
                </span>
              </div>
              <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded border border-black font-extrabold hidden md:inline uppercase ${
                activeRole === "DONOR" ? "bg-sage text-black" : "bg-primary text-black"
              }`}>
                {activeRole === "DONOR" ? "DONATE & VERIFY" : "COLLECT & MANAGE"}
              </span>
              <span className="font-mono text-xs opacity-60 pl-0.5">⇄</span>
            </button>

            {/* Live Network & Escrow Status Pill */}
            <div className="hidden sm:flex items-center gap-2 bg-white border-2 border-black px-3 py-1.5 rounded-lg shadow-brutal-sm text-xs font-mono font-bold">
              <span
                className={`w-2.5 h-2.5 rounded-full border border-black shrink-0 ${
                  isFrozen
                    ? "bg-brutal-red animate-pulse"
                    : "bg-brutal-green"
                }`}
              />
              <div className="flex flex-col text-left leading-none">
                <span className="text-[11px] font-black text-black">
                  {isFrozen ? "ESCROW FROZEN" : ethToInr(vaultBalanceEth)}
                </span>
                <span className="text-[9px] text-black/60 font-mono">
                  {isFrozen ? "Circuit Breaker Active" : "Institutional Escrow Vault"}
                </span>
              </div>
            </div>

            {/* Connect Wallet Tactile Button */}
            <ConnectWalletButton />
          </div>

        </div>
      </div>
    </header>
  );
}
