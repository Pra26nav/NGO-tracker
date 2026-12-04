"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLedger, UserRole } from "@/context/ledger-context";
import {
  validateEmailDomain,
  validateUsernameIdentifier,
  evaluatePasswordStrength,
} from "@/lib/auth-validation";
import {
  ShieldCheck,
  LogIn,
  UserPlus,
  CheckCircle2,
  Building2,
  HeartHandshake,
  Lock,
  Mail,
  User,
  AlertCircle,
  RefreshCw,
  ArrowRight,
  Sparkles,
  Check,
  X,
} from "lucide-react";

type AuthMode = "LOGIN" | "SIGNUP";

export default function AuthPage() {
  const router = useRouter();
  const ledger = useLedger();

  const [mode, setMode] = useState<AuthMode>("LOGIN");
  const [role, setRole] = useState<UserRole>("DONOR");

  // Core Required Form Fields
  const [userId, setUserId] = useState("USR-DONOR-8821");
  const [email, setEmail] = useState("donor@blackholeledger.org");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [organizationName, setOrganizationName] = useState("");

  // Status & Feedback
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const passwordStrength = evaluatePasswordStrength(password);

  // One-click demo presets
  const handleApplyPreset = (presetRole: UserRole, presetEmail: string, presetUserId: string, presetOrg: string) => {
    setRole(presetRole);
    setEmail(presetEmail);
    setUserId(presetUserId);
    setPassword("DemoSecurePass#2026");
    setConfirmPassword("DemoSecurePass#2026");
    setFullName(presetRole === "DONOR" ? "Priya Sharma (Verified Donor)" : "Vidarbha Water Resilience Trust Ops");
    setOrganizationName(presetOrg);
    setErrorMessage(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    // Validation
    const cleanUserId = userId.trim();
    const cleanEmail = email.trim();

    if (!cleanUserId) {
      setErrorMessage("Please enter your User ID or Unique Identifier.");
      return;
    }

    if (mode === "SIGNUP") {
      const uidCheck = validateUsernameIdentifier(cleanUserId);
      if (!uidCheck.valid) {
        setErrorMessage(uidCheck.error || "Invalid username or email-style identifier.");
        return;
      }

      const emailCheck = validateEmailDomain(cleanEmail);
      if (!emailCheck.valid) {
        setErrorMessage(
          emailCheck.error ||
            "Only legitimate email domains (such as @gmail.com, @outlook.com, .org, .in, .edu) are accepted."
        );
        return;
      }

      if (!passwordStrength.isValid) {
        setErrorMessage(
          passwordStrength.error ||
            "Password must be at least 8 characters and include uppercase, lowercase, number, and special character."
        );
        return;
      }

      if (password !== confirmPassword) {
        setErrorMessage("Passwords do not match. Please re-enter.");
        return;
      }
    } else {
      if (!cleanEmail || !cleanEmail.includes("@")) {
        setErrorMessage("Please enter a valid email address.");
        return;
      }
      if (!password || password.length < 6) {
        setErrorMessage("Password must be at least 6 characters in length.");
        return;
      }
    }

    setIsSubmitting(true);

    // Lock user session in ledger context and validate role/credentials against FastAPI backend
    const res = await ledger.login({
      userId: cleanUserId,
      email: cleanEmail,
      role,
      password,
      mode,
      fullName: fullName || (role === "DONOR" ? "Institutional Contributor" : "Implementing Agency Officer"),
      organizationName: organizationName || (role === "DONOR" ? "Individual Donors Consortium" : "Vidarbha Water Resilience Trust"),
    });

    setIsSubmitting(false);

    if (!res.success) {
      setErrorMessage(res.error || "Authentication failed. Please check credentials and locked role.");
      return;
    }

    setSuccessMessage(
      `Session locked as ${role === "DONOR" ? "Donor View" : "NGO Portal"} (${cleanUserId}). Entering workspace...`
    );

    setTimeout(() => {
      router.push("/projects");
    }, 500);
  };

  return (
    <div className="min-h-screen bg-dot-pattern flex flex-col justify-center items-center py-8 px-4 sm:px-6">
      
      {/* Centered Single-Column Container */}
      <div className="max-w-md w-full flex flex-col gap-5">
        
        {/* Brand & Aperture Header */}
        <div className="flex flex-col items-center text-center gap-2">
          <div className="w-12 h-12 bg-primary border-2 border-black rounded-xl flex items-center justify-center shadow-brutal">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="8" stroke="#000000" strokeWidth="2.5" />
              <circle cx="12" cy="12" r="3" fill="#000000" />
              <path d="M12 2V6M12 18V22M2 12H6M18 12H22" stroke="#000000" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </div>

          <div>
            <h1 className="font-heading font-black text-2xl sm:text-3xl uppercase tracking-tight text-black">
              THE BLACK HOLE LEDGER
            </h1>
            <p className="font-mono text-xs text-black/70 font-bold uppercase tracking-wide pt-0.5">
              Purpose-Bound Escrow &amp; Milestone Gateway
            </p>
          </div>
        </div>

        {/* Focused Brutalist Card */}
        <div className="card-brutal p-4 sm:p-7 rounded-2xl border-2 border-black bg-white flex flex-col gap-4 sm:gap-5 shadow-brutal">
          
          {/* Tab Selector: Log In vs Sign Up */}
          <div className="grid grid-cols-2 p-1 rounded-xl bg-neutral-100 border-2 border-black shadow-brutal-xs font-heading font-black text-xs uppercase">
            <button
              type="button"
              onClick={() => {
                setMode("LOGIN");
                setErrorMessage(null);
              }}
              className={`min-h-[44px] py-2 px-3 rounded-lg border-2 transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                mode === "LOGIN"
                  ? "bg-black text-white border-black shadow-brutal-2xs"
                  : "border-transparent text-black/60 hover:text-black"
              }`}
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>LOG IN</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMode("SIGNUP");
                setErrorMessage(null);
              }}
              className={`min-h-[44px] py-2 px-3 rounded-lg border-2 transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                mode === "SIGNUP"
                  ? "bg-black text-white border-black shadow-brutal-2xs"
                  : "border-transparent text-black/60 hover:text-black"
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>SIGN UP</span>
            </button>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="flex flex-col gap-3.5 font-mono text-xs">
            
            {/* Required Input 1: User ID */}
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-bold uppercase text-black/80 flex items-center justify-between">
                <span>USER ID / IDENTIFIER:</span>
                <span className="text-[10px] text-black/50 font-normal">Required</span>
              </label>
              <div className="relative">
                <input
                  type="text"
                  required
                  value={userId}
                  onChange={(e) => setUserId(e.target.value)}
                  placeholder="e.g. USR-DONOR-8821 or NGO-VIDARBHA-04"
                  className="input-brutal min-h-[44px] pr-8 font-black"
                />
                <User className="w-4 h-4 text-black/40 absolute right-3 top-3.5 pointer-events-none" />
              </div>
            </div>

            {/* Required Input 2: Email Address */}
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-bold uppercase text-black/80 flex items-center justify-between">
                <span>EMAIL ADDRESS:</span>
                <span className="text-[10px] text-black/50 font-normal">
                  {mode === "SIGNUP" ? "Verified domain required" : "Required"}
                </span>
              </label>
              <div className="relative">
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="officer@organization.org"
                  className="input-brutal min-h-[44px] pr-8 font-semibold"
                />
                <Mail className="w-4 h-4 text-black/40 absolute right-3 top-3.5 pointer-events-none" />
              </div>
              {mode === "SIGNUP" && (
                <p className="text-[10px] text-black/60 leading-snug">
                  Accepted domains: @gmail.com, @outlook.com, @yahoo.com, @proton.me, .org, .in, .edu, .ac.in, .gov.in
                </p>
              )}
            </div>

            {/* Required Input 3: Password */}
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-bold uppercase text-black/80 flex items-center justify-between">
                <span>PASSWORD:</span>
                <span className="text-[10px] text-black/50 font-normal">
                  {mode === "SIGNUP" ? "8+ chars, Aa1!" : "Min. 6 chars"}
                </span>
              </label>
              <div className="relative">
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="input-brutal min-h-[44px] pr-8 font-mono"
                />
                <Lock className="w-4 h-4 text-black/40 absolute right-3 top-3.5 pointer-events-none" />
              </div>

              {/* Live Password Strength Meter & Rules Checklist on Signup */}
              {mode === "SIGNUP" && (
                <div className="mt-1.5 p-2.5 rounded-xl border-2 border-black bg-neutral-50 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase">
                    <span className="text-black/70">PASSWORD STRENGTH:</span>
                    <span
                      className={`px-1.5 py-0.5 rounded border border-black font-black ${
                        passwordStrength.label === "STRONG"
                          ? "bg-emerald-200 text-emerald-950"
                          : passwordStrength.label === "GOOD"
                          ? "bg-amber-200 text-amber-950"
                          : passwordStrength.label === "FAIR"
                          ? "bg-orange-200 text-orange-950"
                          : "bg-red-200 text-red-950"
                      }`}
                    >
                      {passwordStrength.label} ({passwordStrength.score}/5)
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-black/10 rounded-full overflow-hidden border border-black/20">
                    <div
                      className={`h-full transition-all duration-200 ${
                        passwordStrength.label === "STRONG"
                          ? "bg-emerald-500"
                          : passwordStrength.label === "GOOD"
                          ? "bg-amber-400"
                          : passwordStrength.label === "FAIR"
                          ? "bg-orange-500"
                          : "bg-red-500"
                      }`}
                      style={{ width: `${(passwordStrength.score / 5) * 100}%` }}
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-1 pt-0.5">
                    {passwordStrength.rules.map((rule) => (
                      <div
                        key={rule.id}
                        className={`flex items-center gap-1.5 text-[10px] font-mono ${
                          rule.met ? "text-emerald-900 font-bold" : "text-black/60"
                        }`}
                      >
                        {rule.met ? (
                          <Check className="w-3 h-3 text-emerald-700 shrink-0" />
                        ) : (
                          <X className="w-3 h-3 text-red-600 shrink-0" />
                        )}
                        <span>{rule.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Sign Up Additional Fields */}
            {mode === "SIGNUP" && (
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-bold uppercase text-black/80">
                  CONFIRM PASSWORD:
                </label>
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="input-brutal min-h-[44px] font-mono"
                />
              </div>
            )}

            {/* Required Role Selector: View as Donor vs. View as NGO */}
            <div className="flex flex-col gap-1.5 pt-1">
              <label className="text-[11px] font-bold uppercase text-black/80 flex items-center justify-between flex-wrap gap-1">
                <span>LOCK SESSION ROLE:</span>
                <span className="text-[10px] text-black/50">Locked for active session</span>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setRole("DONOR");
                    if (userId.startsWith("NGO-")) setUserId("USR-DONOR-8821");
                  }}
                  className={`min-h-[44px] p-3.5 rounded-xl border-2 text-left flex flex-col gap-1 cursor-pointer transition-all w-full ${
                    role === "DONOR"
                      ? "bg-sage/40 border-black ring-2 ring-black shadow-brutal-sm"
                      : "bg-white border-black/30 hover:border-black text-black/70"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <HeartHandshake className="w-4 h-4 text-emerald-800" />
                    {role === "DONOR" && (
                      <span className="bg-black text-white text-[9px] font-black px-1.5 py-0.2 rounded uppercase">
                        ACTIVE
                      </span>
                    )}
                  </div>
                  <span className="font-heading font-black text-xs text-black uppercase">
                    VIEW AS DONOR
                  </span>
                  <span className="text-[10px] text-black/60 leading-tight">
                    Fund &amp; Authorize Releases
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setRole("NGO");
                    if (userId.startsWith("USR-")) setUserId("NGO-VIDARBHA-04");
                  }}
                  className={`min-h-[44px] p-3.5 rounded-xl border-2 text-left flex flex-col gap-1 cursor-pointer transition-all w-full ${
                    role === "NGO"
                      ? "bg-primary/40 border-black ring-2 ring-black shadow-brutal-sm"
                      : "bg-white border-black/30 hover:border-black text-black/70"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <Building2 className="w-4 h-4 text-amber-800" />
                    {role === "NGO" && (
                      <span className="bg-black text-white text-[9px] font-black px-1.5 py-0.2 rounded uppercase">
                        ACTIVE
                      </span>
                    )}
                  </div>
                  <span className="font-heading font-black text-xs text-black uppercase">
                    VIEW AS NGO
                  </span>
                  <span className="text-[10px] text-black/60 leading-tight">
                    Submit Field Work &amp; Proofs
                  </span>
                </button>
              </div>
            </div>

            {/* Error & Success Feedback Banners */}
            {errorMessage && (
              <div className="p-3 rounded-xl border-2 border-red-600 bg-red-50 text-red-950 flex items-center gap-2 font-mono text-xs animate-in fade-in duration-150">
                <AlertCircle className="w-4 h-4 text-red-700 shrink-0" />
                <span className="font-bold">{errorMessage}</span>
              </div>
            )}

            {successMessage && (
              <div className="p-3.5 rounded-xl border-2 border-emerald-600 bg-emerald-50 text-emerald-950 flex items-center gap-2 font-mono text-xs animate-in fade-in duration-150">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span className="font-bold">{successMessage}</span>
              </div>
            )}

            {/* Submit Action Button */}
            <button
              type="submit"
              disabled={isSubmitting}
              className="btn-brutal w-full min-h-[44px] py-3.5 mt-2 rounded-xl border-2 border-black bg-primary hover:bg-yellow-400 text-black font-heading font-black text-sm uppercase flex items-center justify-center gap-2 shadow-brutal-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin text-black" />
                  <span>AUTHENTICATING SESSION...</span>
                </>
              ) : mode === "LOGIN" ? (
                <>
                  <span>SIGN IN AS {role} →</span>
                  <ArrowRight className="w-4 h-4 text-black" />
                </>
              ) : (
                <>
                  <span>REGISTER {role} ACCOUNT →</span>
                  <ArrowRight className="w-4 h-4 text-black" />
                </>
              )}
            </button>
          </form>

          {/* One-Click Fast Demo Presets */}
          <div className="pt-2 border-t-2 border-black/15 flex flex-col gap-2 font-mono text-xs">
            <span className="text-[10px] uppercase font-black text-black/60 text-center">
              ⚡ ONE-CLICK DEMO FILL &amp; TEST:
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleApplyPreset("DONOR", "donor@blackholeledger.org", "USR-DONOR-8821", "Public Donors Syndicate")}
                className="btn-brutal min-h-[44px] w-full px-2.5 py-2 rounded-lg border border-black bg-white hover:bg-sage/40 text-[11px] font-bold text-center cursor-pointer"
              >
                👤 Donor Demo
              </button>
              <button
                type="button"
                onClick={() => handleApplyPreset("NGO", "ops@vidarbhawater.org", "NGO-VIDARBHA-04", "Vidarbha Water Resilience Trust")}
                className="btn-brutal min-h-[44px] w-full px-2.5 py-2 rounded-lg border border-black bg-white hover:bg-primary/40 text-[11px] font-bold text-center cursor-pointer"
              >
                🏛️ NGO Demo
              </button>
            </div>
          </div>

        </div>

        {/* Security & Purpose-Bound Guarantee Note */}
        <div className="flex items-center justify-between text-center font-mono text-[10px] text-black/60 px-2">
          <span>Zero Advance Leakage Guarantee</span>
          <span>100% Locked Milestone Escrow</span>
        </div>

      </div>
    </div>
  );
}
