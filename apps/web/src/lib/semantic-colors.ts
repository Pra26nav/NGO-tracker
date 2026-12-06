/**
 * Standardized Semantic Financial State Palette for The Black Hole Ledger.
 * Ensures visual consistency across /dashboard, /projects, /flow-tracer, and /transactions
 * while preserving the warm cream/yellow neo-brutalist canvas and black offset shadows.
 */

export type SemanticFinancialState =
  | "VERIFIED_FLOW" // Emerald / Mint: Donor deposits, verified proofs, completed NGO/vendor disbursements
  | "ACTIVE_ESCROW" // Amber / Gold: Active escrow vault balances and unflagged milestone tranches
  | "BLOCKED_ALERT" // Coral / Crimson Red: Duplicate/integrity alerts, automatically frozen/blocked tranches
  | "APPEAL_REVIEW"; // Cobalt / Electric Blue: NGO REPORT appeals, appeal modals, APPEAL_PENDING donor review

export const SEMANTIC_BADGE_CLASSES: Record<SemanticFinancialState, string> = {
  VERIFIED_FLOW: "bg-emerald-200 text-emerald-950 border-emerald-800",
  ACTIVE_ESCROW: "bg-amber-200 text-amber-950 border-amber-800",
  BLOCKED_ALERT: "bg-red-700 text-white border-red-950",
  APPEAL_REVIEW: "bg-blue-600 text-white border-blue-950",
};

export const SEMANTIC_SOFT_BADGE_CLASSES: Record<SemanticFinancialState, string> = {
  VERIFIED_FLOW: "bg-emerald-100 text-emerald-950 border-emerald-700",
  ACTIVE_ESCROW: "bg-amber-100 text-amber-950 border-amber-700",
  BLOCKED_ALERT: "bg-red-100 text-red-950 border-red-700",
  APPEAL_REVIEW: "bg-blue-100 text-blue-950 border-blue-700",
};

export const SEMANTIC_PANEL_CLASSES: Record<SemanticFinancialState, string> = {
  VERIFIED_FLOW: "bg-emerald-50 border-emerald-700 text-emerald-950",
  ACTIVE_ESCROW: "bg-amber-50 border-amber-600 text-amber-950",
  BLOCKED_ALERT: "bg-red-50 border-red-700 text-red-950",
  APPEAL_REVIEW: "bg-blue-50 border-blue-700 text-blue-950",
};

export const SEMANTIC_BUTTON_CLASSES: Record<SemanticFinancialState, string> = {
  VERIFIED_FLOW: "bg-emerald-400 hover:bg-emerald-300 text-black border-black",
  ACTIVE_ESCROW: "bg-amber-300 hover:bg-amber-200 text-black border-black",
  BLOCKED_ALERT: "bg-red-700 hover:bg-red-800 text-white border-black",
  APPEAL_REVIEW: "bg-blue-600 hover:bg-blue-700 text-white border-black",
};

export function getLedgerStatusSemanticState(status: string): SemanticFinancialState {
  const s = (status || "").toUpperCase();
  if (
    s.includes("APPEAL") ||
    s === "PENDING_DONOR_REVIEW" ||
    s === "REPORT"
  ) {
    return "APPEAL_REVIEW";
  }
  if (
    s.includes("BLOCKED") ||
    s.includes("FROZEN") ||
    s.includes("REJECTED") ||
    s.includes("MISUSE") ||
    s.includes("FLAGGED") ||
    s.includes("DEFICIT")
  ) {
    return "BLOCKED_ALERT";
  }
  if (
    s === "SETTLED" ||
    s === "DISBURSED" ||
    s === "RELEASED" ||
    s.includes("VERIFIED")
  ) {
    return "VERIFIED_FLOW";
  }
  return "ACTIVE_ESCROW";
}
