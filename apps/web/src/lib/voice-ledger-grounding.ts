import { LedgerContextValue } from "@/context/ledger-context";
import { ethToInrRaw, formatInr } from "@/lib/currency";

export const OUT_OF_SCOPE_RESPONSE =
  "I only have access to The Black Hole Ledger records and workflows, and that information is not in your ledger.";

export function buildWatchlistToolData(ledger: LedgerContextValue) {
  const items = (ledger.watchlist || []).map((item) => {
    const trancheSummary = (ledger.tranches || []).map((t) => ({
      trancheId: t.trancheId,
      stage: t.stage,
      status: t.status,
      amountInr: t.amountInr,
    }));

    return {
      tenderId: item.tenderId,
      title: item.title,
      category: item.category,
      targetInr: item.targetInr,
      remainingInr: item.remainingInr,
      fundedPercentage: item.percentage,
      viewedAt: item.viewedAt,
      trancheSummary,
    };
  });

  return {
    watchlistCount: items.length,
    projects: items,
    fundedProjectsCount: (ledger.fundedProjects || []).length,
  };
}

export function buildTranchesAndHashesToolData(ledger: LedgerContextValue) {
  const duplicateBlockedFromProofs = (ledger.trancheProofs || []).filter(
    (p) => p.status === "REJECTED_DUPLICATE_MALPRACTICE"
  ).length;
  const duplicateBlockedFromHashLedger = (ledger.hashLedgerEntries || []).filter(
    (h) => h.type === "BLOCKED_MALPRACTICE" || h.status === "REJECTED_DUPLICATE" || h.status === "BLOCKED_FROZEN"
  ).length;

  return {
    escrowStatus: ledger.escrowStatus,
    frozenReason: ledger.frozenReason || null,
    vaultBalanceInr: ethToInrRaw(ledger.vaultBalance),
    totalDonatedInr: ethToInrRaw(ledger.totalDonated),
    releasedAmountInr: ethToInrRaw(ledger.releasedAmount),
    totalTranches: (ledger.tranches || []).length,
    duplicateBlockCount: Math.max(duplicateBlockedFromProofs, duplicateBlockedFromHashLedger),
    anchoredUniqueProofCount: Object.keys(ledger.usedProofHashes || {}).length,
    tranches: (ledger.tranches || []).map((t) => ({
      trancheId: t.trancheId,
      name: t.name,
      stage: t.stage,
      amountInr: t.amountInr,
      status: t.status,
      badge: t.badge,
      recipientVendor: t.recipientVendor || null,
      verifiedNullifier: t.verifiedNullifier || null,
      releaseTxHash: t.releaseTxHash || null,
    })),
    recentLedgerHashes: (ledger.hashLedgerEntries || []).slice(0, 6).map((h) => ({
      id: h.id,
      type: h.type,
      title: h.title,
      amountInr: h.amountInr,
      hash: h.hash,
      status: h.status,
      timestamp: h.timestamp,
    })),
    proofRecords: (ledger.trancheProofs || []).slice(0, 6).map((p) => ({
      id: p.id,
      tenderId: p.tenderId,
      trancheId: p.trancheId,
      vendorName: p.vendorName,
      billReference: p.billReference || null,
      sha256Hash: p.sha256Hash,
      claimedAmountInr: p.claimedAmountInr,
      status: p.status,
    })),
  };
}

export function buildRoleAndSystemToolData(ledger: LedgerContextValue, pathname: string) {
  return {
    activeRole: ledger.isNgoView ? "ngo" : "donor",
    isAuthenticated: Boolean(ledger.isAuthenticated),
    userId: ledger.session?.userId || null,
    organizationName: ledger.session?.organizationName || null,
    currentRoute: pathname || "/",
    backendOnline: Boolean(ledger.backendHealth?.online),
    mongodbConnected: Boolean(ledger.backendHealth?.mongodbConnected),
    dbEngineMode: ledger.apiSyncStatus?.mode || "checking",
    dbName: ledger.backendHealth?.dbName || "black_hole_ledger",
  };
}

const OUT_OF_SCOPE_PATTERNS = [
  /\b(weather|forecast|temperature|rain|humidity)\b/i,
  /\b(cricket|football|soccer|nba|nfl|match score|world cup|ipl|olympics)\b/i,
  /\b(stock price|bitcoin price|sensex|nifty|nasdaq|forex)\b/i,
  /\b(joke|poem|recipe|movie|song|lyrics|president|prime minister|capital of)\b/i,
];

/**
 * Deterministic zero-guessing answer generator for the free Web Speech API fallback.
 * Answers strictly from live LedgerContext state and verified workflow behavior.
 */
export function answerFromLedgerOnly(
  rawQuery: string,
  ledger: LedgerContextValue,
  pathname: string
): string {
  const q = (rawQuery || "").trim().toLowerCase();
  if (!q) {
    return OUT_OF_SCOPE_RESPONSE;
  }

  for (const pattern of OUT_OF_SCOPE_PATTERNS) {
    if (pattern.test(q)) {
      return OUT_OF_SCOPE_RESPONSE;
    }
  }

  // 1. Watchlist intent
  if (/\b(watchlist|watching|saved project|bookmarked|bookmark)\b/i.test(q)) {
    const wl = buildWatchlistToolData(ledger);
    if (wl.watchlistCount === 0) {
      return `Your watchlist currently has 0 saved projects. You have funded ${wl.fundedProjectsCount} project(s), and you can star any procurement tender from the Projects page to track it here.`;
    }
    const preview = wl.projects
      .slice(0, 3)
      .map(
        (p) =>
          `${p.title} (Target ${formatInr(p.targetInr)}, Remaining ${formatInr(p.remainingInr)}, ${p.fundedPercentage}% funded)`
      )
      .join("; ");
    return `Your watchlist currently has ${wl.watchlistCount} project(s): ${preview}. Each tracked project locks funds across ${ledger.tranches.length} milestone tranches.`;
  }

  // 2. Duplicate invoice / malpractice / SHA-256 protection workflow intent
  if (
    /\b(duplicate|double[- ]?spend|invoice|nullifier|malpractice|tamper|ela|fraud|cheat|circuit breaker|protection|protect|how does)\b/i.test(
      q
    ) &&
    !/\b(weather|stock|crypto market)\b/i.test(q)
  ) {
    const th = buildTranchesAndHashesToolData(ledger);
    return (
      `Duplicate invoice protection hashes every uploaded bill into a bytes32 SHA-256 fingerprint plus a semantic nullifier computed from vendor GSTIN, invoice number, date, and amount. ` +
      `Before any tranche can unlock, FastAPI checks MongoDB Atlas and returns HTTP 409 if that hash or bill reference was already anchored. ` +
      `Currently ${th.anchoredUniqueProofCount} unique proof hash(es) are anchored, ${th.duplicateBlockCount} duplicate or malpractice attempt(s) are flagged, and escrow status is ${th.escrowStatus}.`
    );
  }

  // 3. Escrow tranches, hashes, vault balance, or transactions intent
  if (
    /\b(tranche|tranches|hash|hashes|escrow|vault|release|released|milestone|utr|balance|fund|donat|transaction|transactions)\b/i.test(
      q
    )
  ) {
    const th = buildTranchesAndHashesToolData(ledger);
    const completed = th.tranches.filter(
      (t) => t.status === "COMPLETED_VERIFIED" || t.status === "RELEASED"
    ).length;
    const pending = th.tranches.find((t) => t.status === "PENDING_VERIFICATION");
    const lockedCount = th.tranches.filter((t) => t.status === "LOCKED").length;
    const latestHash = th.recentLedgerHashes[0]?.hash
      ? `${th.recentLedgerHashes[0].hash.slice(0, 14)}...`
      : "none recorded yet";

    const freezeNote =
      th.escrowStatus === "FROZEN"
        ? ` Warning: escrow is currently FROZEN (${th.frozenReason || "circuit breaker triggered"}).`
        : "";

    return (
      `Escrow is ${th.escrowStatus} with ${formatInr(th.vaultBalanceInr)} held in vault and ${formatInr(th.totalDonatedInr)} total committed. ` +
      `Across ${th.totalTranches} tranches: ${completed} released/verified, ${lockedCount} locked in vault` +
      `${pending ? `, and Tranche ${pending.trancheId} (${pending.stage}, ${formatInr(pending.amountInr)}) is pending verification` : ""}. ` +
      `There are ${th.recentLedgerHashes.length} recent ledger hash records (latest ${latestHash}) and ${th.duplicateBlockCount} blocked duplicate/malpractice event(s).${freezeNote}`
    );
  }

  // 4. Role, session, route, and MongoDB Atlas / system status intent
  if (
    /\b(role|donor|ngo|session|account|user|who am i|mongo|mongodb|atlas|database|db|backend|sync|status|page|route|help|what can you)\b/i.test(
      q
    )
  ) {
    const sys = buildRoleAndSystemToolData(ledger, pathname);
    const dbText = sys.mongodbConnected
      ? `MongoDB Atlas (${sys.dbName}) is connected live`
      : sys.backendOnline
      ? "FastAPI backend is online in in-memory fallback mode (Atlas disconnected)"
      : "Verifier API is currently offline (local browser state only)";
    const roleRule =
      sys.activeRole === "ngo"
        ? "As an NGO session, you can submit field proofs and upload bank statements, while donor fund releases are restricted with HTTP 403."
        : "As a DONOR session, you can fund projects and authorize milestone tranche releases, while NGO proof uploads are restricted with HTTP 403.";
    const authText = sys.isAuthenticated
      ? `Signed in as ${sys.userId} (${sys.activeRole.toUpperCase()})`
      : `Viewing in guest mode (${sys.activeRole.toUpperCase()} preview)`;

    return `${authText} on route ${sys.currentRoute}. ${roleRule} Storage status: ${dbText}.`;
  }

  return OUT_OF_SCOPE_RESPONSE;
}
